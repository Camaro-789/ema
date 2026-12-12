"""Permisos de escritura por rol (Fase C).

Regla global: cualquier usuario autenticado puede leer; solo admin, ingeniero,
supervisor o técnico pueden escribir. `lectura` recibe 403.
"""
import asyncio
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Auditoria, Usuario


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _crear_usuario(rol: str):
    username = f"{rol}_{uuid.uuid4().hex[:8]}"
    password = "secreto123"
    with SessionLocal() as db:
        usuario = Usuario(
            tenant_id=1,
            username=username,
            password_hash=hash_password(password),
            rol=rol,
            activo=True,
        )
        db.add(usuario)
        db.commit()
        db.refresh(usuario)
        return int(usuario.id), username, password


def _borrar_usuario(usuario_id: int):
    with SessionLocal() as db:
        db.query(Usuario).filter(Usuario.id == usuario_id).delete()
        db.query(Auditoria).filter(Auditoria.usuario_id == usuario_id).delete()
        db.commit()


def _login(username: str, password: str) -> dict:
    res = peticion("POST", "/api/auth/login",
                   json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_lectura_puede_leer_pero_no_escribir(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    usuario_id, username, password = _crear_usuario("lectura")
    try:
        headers = _login(username, password)

        # Lectura permitida.
        ok = peticion("GET", "/api/tipos/olt?proyecto_id=1", headers=headers)
        assert ok.status_code == 200

        # Escritura bloqueada tanto en tipos como en etiquetas (sin guardas locales).
        tipo = peticion("POST", "/api/tipos/", headers=headers, json={
            "proyecto_id": 1,
            "categoria": "poste",
            "nombre_id": f"NO-DEBE-{uuid.uuid4().hex[:6]}",
            "propiedades": {},
        })
        assert tipo.status_code == 403, tipo.text

        etiqueta = peticion("POST", "/api/etiquetas", headers=headers, json={
            "nombre": f"NO-DEBE-{uuid.uuid4().hex[:6]}",
        })
        assert etiqueta.status_code == 403, etiqueta.text
    finally:
        _borrar_usuario(usuario_id)


def test_tecnico_puede_escribir(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    usuario_id, username, password = _crear_usuario("tecnico")
    etiqueta_id = None
    try:
        headers = _login(username, password)
        nombre = f"TECNICO-{uuid.uuid4().hex[:8]}"
        res = peticion("POST", "/api/etiquetas", headers=headers,
                       json={"nombre": nombre, "grupo": "general"})
        assert res.status_code in (200, 201), res.text
        etiqueta_id = res.json().get("id")
        assert etiqueta_id
    finally:
        if etiqueta_id:
            with SessionLocal() as db:
                from app.models.ftth_models import FtthEtiqueta
                db.query(FtthEtiqueta).filter(FtthEtiqueta.id == etiqueta_id).delete()
                db.commit()
        _borrar_usuario(usuario_id)


def test_exportacion_post_cuenta_como_lectura(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    usuario_id, username, password = _crear_usuario("lectura")
    try:
        headers = _login(username, password)
        res = peticion("POST", "/api/v1/formats/export/geojson", headers=headers,
                       json={"features": []})
        assert res.status_code != 403, res.text
        assert res.status_code != 401, res.text
    finally:
        _borrar_usuario(usuario_id)
