"""Pruebas de identidad, roles y auditoría (Fase 1)."""
import asyncio
import uuid

import httpx

from app import config
from app.auth import crear_token, decodificar_token, hash_password, verify_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Auditoria, Usuario


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _crear_usuario(rol: str = "admin", activo: bool = True) -> tuple[int, str, str]:
    username = f"test_{uuid.uuid4().hex[:10]}"
    password = "secreto123"
    with SessionLocal() as db:
        usuario = Usuario(
            tenant_id=1,
            username=username,
            nombre="Usuario de prueba",
            email=f"{username}@example.test",
            password_hash=hash_password(password),
            rol=rol,
            activo=activo,
        )
        db.add(usuario)
        db.commit()
        db.refresh(usuario)
        return int(usuario.id), username, password


def _borrar_usuario(usuario_id: int) -> None:
    with SessionLocal() as db:
        db.query(Usuario).filter(Usuario.id == usuario_id).delete()
        db.query(Auditoria).filter(Auditoria.usuario_id == usuario_id).delete()
        db.commit()


def test_hash_y_token():
    almacenado = hash_password("clave-segura")
    assert almacenado.startswith("scrypt$")
    assert verify_password("clave-segura", almacenado)
    assert not verify_password("otra-clave", almacenado)
    assert not verify_password("clave-segura", "basura")


def test_login_me_y_rutas_protegidas(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    usuario_id, username, password = _crear_usuario("admin")
    try:
        # Sin token: la ruta de negocio debe rechazar.
        sin_token = peticion("GET", "/api/elementos/todos?proyecto_id=1")
        assert sin_token.status_code == 401

        # Login correcto.
        login = peticion("POST", "/api/auth/login",
                         json={"username": username, "password": password})
        assert login.status_code == 200, login.text
        body = login.json()
        assert body["token_type"] == "bearer"
        assert body["usuario"]["username"] == username
        token = body["access_token"]

        # Token válido.
        me = peticion("GET", "/api/auth/me",
                      headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["username"] == username

        # Con token: la ruta de negocio responde.
        con_token = peticion("GET", "/api/elementos/todos?proyecto_id=1",
                             headers={"Authorization": f"Bearer {token}"})
        assert con_token.status_code == 200

        # Token manipulado.
        malo = peticion("GET", "/api/auth/me",
                        headers={"Authorization": "Bearer token.invalido"})
        assert malo.status_code == 401

        # El login se auditó.
        with SessionLocal() as db:
            filas = db.query(Auditoria).filter(Auditoria.usuario_id == usuario_id).all()
            assert any(f.accion == "login" for f in filas)
    finally:
        _borrar_usuario(usuario_id)


def test_login_fallido(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    usuario_id, username, _ = _crear_usuario("lectura")
    try:
        res = peticion("POST", "/api/auth/login",
                       json={"username": username, "password": "incorrecta"})
        assert res.status_code == 401
        with SessionLocal() as db:
            filas = db.query(Auditoria).filter(Auditoria.accion == "login_fallido").all()
            assert any(username == (f.usuario_nombre or "") for f in filas)
    finally:
        _borrar_usuario(usuario_id)


def test_rol_lectura_no_administra_usuarios(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    usuario_id, username, password = _crear_usuario("lectura")
    try:
        login = peticion("POST", "/api/auth/login",
                         json={"username": username, "password": password})
        token = login.json()["access_token"]
        res = peticion("GET", "/api/auth/usuarios",
                       headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 403

        # Pero sí puede leer la red.
        ok = peticion("GET", "/api/elementos/todos?proyecto_id=1",
                      headers={"Authorization": f"Bearer {token}"})
        assert ok.status_code == 200
    finally:
        _borrar_usuario(usuario_id)


def test_auditoria_de_escritura(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", True)

    usuario_id, username, password = _crear_usuario("admin")
    try:
        login = peticion("POST", "/api/auth/login",
                         json={"username": username, "password": password})
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        nombre = f"TAG_AUDIT_{uuid.uuid4().hex[:8]}"
        creada = peticion("POST", "/api/etiquetas", headers=headers,
                          json={"nombre": nombre, "color": "#0284c7",
                                "grupo": "general", "proyecto_id": 1})
        assert creada.status_code == 200, creada.text
        tag_id = creada.json()["id"]
        try:
            with SessionLocal() as db:
                filas = db.query(Auditoria).filter(
                    Auditoria.entidad == "etiquetas",
                    Auditoria.usuario_id == usuario_id,
                ).all()
                assert filas, "el middleware debió registrar el POST"
        finally:
            peticion("DELETE", f"/api/etiquetas/{tag_id}", headers=headers)
    finally:
        _borrar_usuario(usuario_id)


def test_historial_elemento_desde_auditoria():
    with SessionLocal() as db:
        from app.models.ftth_models import FtthElemento
        elemento = db.query(FtthElemento).first()
        assert elemento is not None
        fila = Auditoria(
            tenant_id=1,
            usuario_nombre="tester",
            accion="actualizar_elementos",
            entidad="elementos",
            entidad_id=str(elemento.id),
            metodo="PATCH",
            ruta=f"/api/elementos/{elemento.id}",
            estado=200,
            detalle="{\"campo\":\"prueba\"}",
        )
        db.add(fila)
        db.commit()
        elem_id = int(elemento.id)

    res = peticion("GET", f"/api/elementos/{elem_id}/historial")
    assert res.status_code == 200
    assert any(item["usuario"] == "tester" for item in res.json())
