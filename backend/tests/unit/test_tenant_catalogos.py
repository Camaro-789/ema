"""Aislamiento multiempresa en etiquetas y colores (Fase E)."""
import asyncio
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Auditoria, Usuario
from app.models.ftth_models import FtthColor, FtthEtiqueta
from app.models.spatial import MapProject


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _crear_usuario(rol: str, tenant_id: int):
    username = f"t{tenant_id}_{uuid.uuid4().hex[:8]}"
    password = "secreto123"
    with SessionLocal() as db:
        usuario = Usuario(
            tenant_id=tenant_id,
            username=username,
            password_hash=hash_password(password),
            rol=rol,
            activo=True,
        )
        db.add(usuario)
        db.commit()
        db.refresh(usuario)
        return int(usuario.id), username, password


def _login(username: str, password: str) -> dict:
    res = peticion("POST", "/api/auth/login",
                   json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_etiquetas_y_colores_aisladas_por_tenant(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    sufijo = uuid.uuid4().hex[:8]
    usuario_id, username, password = _crear_usuario("admin", 2)
    usuario1_id, username1, password1 = _crear_usuario("admin", 1)
    with SessionLocal() as db:
        proyecto2 = MapProject(
            tenant_id=2,
            name=f"Proyecto tenant 2 {sufijo}",
            center_lat=7.0,
            center_lon=-72.0,
            zoom=12,
        )
        proyecto1 = MapProject(
            tenant_id=1,
            name=f"Proyecto tenant 1 {sufijo}",
            center_lat=7.1,
            center_lon=-72.1,
            zoom=12,
        )
        db.add_all([proyecto2, proyecto1])
        db.commit()
        db.refresh(proyecto2)
        db.refresh(proyecto1)
        pid2 = int(proyecto2.id)
        pid1 = int(proyecto1.id)

        etiqueta_t1 = FtthEtiqueta(
            tenant_id=1, proyecto_id=pid1,
            nombre=f"T1-{sufijo}", grupo="general", color="#111111",
        )
        etiqueta_t2 = FtthEtiqueta(
            tenant_id=2, proyecto_id=pid2,
            nombre=f"T2-{sufijo}", grupo="general", color="#222222",
        )
        color_t1 = FtthColor(
            tenant_id=1, proyecto_id=pid1,
            nombre=f"C1-{sufijo}", hex="#111111",
        )
        color_t2 = FtthColor(
            tenant_id=2, proyecto_id=pid2,
            nombre=f"C2-{sufijo}", hex="#222222",
        )
        db.add_all([etiqueta_t1, etiqueta_t2, color_t1, color_t2])
        db.commit()
        et1, et2 = int(etiqueta_t1.id), int(etiqueta_t2.id)
        co1, co2 = int(color_t1.id), int(color_t2.id)

    try:
        headers2 = _login(username, password)

        # El tenant 2 ve su proyecto y sus catálogos.
        res = peticion("GET", f"/api/etiquetas?proyecto_id={pid2}", headers=headers2)
        assert res.status_code == 200, res.text
        nombres = {e["nombre"] for e in res.json()}
        assert f"T2-{sufijo}" in nombres
        assert f"T1-{sufijo}" not in nombres

        res = peticion("GET", f"/api/colores?proyecto_id={pid2}", headers=headers2)
        assert res.status_code == 200, res.text
        assert f"C2-{sufijo}" in {c["nombre"] for c in res.json()}

        # No puede leer el proyecto del tenant 1 (404 antes de listar).
        res = peticion("GET", "/api/etiquetas?proyecto_id=1", headers=headers2)
        assert res.status_code == 404, res.text
        res = peticion("GET", "/api/colores?proyecto_id=1", headers=headers2)
        assert res.status_code == 404, res.text

        # No puede modificar ni borrar filas del tenant 1.
        res = peticion("PATCH", f"/api/etiquetas/{et1}", headers=headers2,
                       json={"nombre": "HACK"})
        assert res.status_code == 404, res.text
        res = peticion("DELETE", f"/api/etiquetas/{et1}", headers=headers2)
        assert res.status_code == 404, res.text
        res = peticion("PATCH", f"/api/colores/{co1}", headers=headers2,
                       json={"nombre": "HACK"})
        assert res.status_code == 404, res.text
        res = peticion("DELETE", f"/api/colores/{co1}", headers=headers2)
        assert res.status_code == 404, res.text

        # Crear guarda el tenant del usuario, no el proyecto enviado por nombre.
        res = peticion("POST", "/api/etiquetas", headers=headers2, json={
            "nombre": f"NUEVA-{sufijo}", "grupo": "general", "proyecto_id": pid2,
        })
        assert res.status_code == 200, res.text
        nueva_id = res.json()["id"]
        with SessionLocal() as db:
            fila = db.query(FtthEtiqueta).filter(FtthEtiqueta.id == nueva_id).first()
            assert fila and int(fila.tenant_id) == 2

        # El tenant 1 no ve ni modifica las filas del tenant 2.
        headers1 = _login(username1, password1)
        res = peticion("GET", f"/api/etiquetas?proyecto_id={pid2}", headers=headers1)
        assert res.status_code == 404, res.text
        res = peticion("PATCH", f"/api/etiquetas/{et2}", headers=headers1,
                       json={"nombre": "HACK"})
        assert res.status_code == 404, res.text

        # Limpieza de la etiqueta creada por API.
        peticion("DELETE", f"/api/etiquetas/{nueva_id}", headers=headers2)
    finally:
        with SessionLocal() as db:
            db.query(FtthEtiqueta).filter(FtthEtiqueta.id.in_([et1, et2])).delete(synchronize_session=False)
            db.query(FtthColor).filter(FtthColor.id.in_([co1, co2])).delete(synchronize_session=False)
            db.query(FtthEtiqueta).filter(FtthEtiqueta.nombre == f"NUEVA-{sufijo}").delete(synchronize_session=False)
            db.query(MapProject).filter(MapProject.id.in_([pid1, pid2])).delete(synchronize_session=False)
            db.query(Usuario).filter(Usuario.id.in_([usuario_id, usuario1_id])).delete(synchronize_session=False)
            db.query(Auditoria).filter(Auditoria.usuario_id.in_([usuario_id, usuario1_id])).delete(synchronize_session=False)
            db.commit()
