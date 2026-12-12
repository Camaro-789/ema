"""Claves de API por empresa (API pública, Fase E)."""
import asyncio
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Auditoria, Usuario
from app.models.ftth_models import FtthEtiqueta
from app.models.spatial import MapProject
from app.models.tenant import ApiKey, Tenant


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _crear_usuario(tenant_id: int):
    username = f"apiadm{tenant_id}_{uuid.uuid4().hex[:8]}"
    password = "secreto123"
    with SessionLocal() as db:
        usuario = Usuario(
            tenant_id=tenant_id,
            username=username,
            password_hash=hash_password(password),
            rol="admin",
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


def test_api_key_autentica_y_respeta_rol_y_revocacion(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    uid, username, password = _crear_usuario(1)
    key_id = None
    etiqueta_id = None
    try:
        headers = _login(username, password)

        creada = peticion("POST", "/api/api-keys", headers=headers, json={
            "nombre": "lectura e2e", "rol": "lectura",
        })
        assert creada.status_code == 200, creada.text
        datos = creada.json()
        key_id = datos["id"]
        clave = datos["clave"]
        assert clave.startswith("fmk_")

        # Lectura con API key.
        res = peticion("GET", "/api/tipos/olt?proyecto_id=1",
                       headers={"X-API-Key": clave})
        assert res.status_code == 200, res.text

        # La clave de lectura no escribe.
        res = peticion("POST", "/api/etiquetas", headers={"X-API-Key": clave},
                       json={"nombre": f"NO-{uuid.uuid4().hex[:6]}"})
        assert res.status_code == 403, res.text

        # Clave de escritura.
        creada = peticion("POST", "/api/api-keys", headers=headers, json={
            "nombre": "tecnico e2e", "rol": "tecnico",
        })
        assert creada.status_code == 200, creada.text
        clave_tec = creada.json()["clave"]
        nombre_et = f"API-{uuid.uuid4().hex[:8]}"
        res = peticion("POST", "/api/etiquetas", headers={"X-API-Key": clave_tec},
                       json={"nombre": nombre_et, "grupo": "general"})
        assert res.status_code == 200, res.text
        etiqueta_id = res.json()["id"]

        # Revocada deja de autenticar.
        res = peticion("DELETE", f"/api/api-keys/{datos['id']}", headers=headers)
        assert res.status_code == 200, res.text
        res = peticion("GET", "/api/tipos/olt?proyecto_id=1",
                       headers={"X-API-Key": clave})
        assert res.status_code == 401, res.text

        # Clave inexistente.
        res = peticion("GET", "/api/tipos/olt?proyecto_id=1",
                       headers={"X-API-Key": "fmk_nope_nope"})
        assert res.status_code == 401, res.text
    finally:
        with SessionLocal() as db:
            if etiqueta_id:
                db.query(FtthEtiqueta).filter(FtthEtiqueta.id == etiqueta_id).delete()
            db.query(ApiKey).filter(ApiKey.tenant_id == 1,
                                    ApiKey.nombre.in_(["lectura e2e", "tecnico e2e"])).delete(synchronize_session=False)
            db.query(Usuario).filter(Usuario.id == uid).delete()
            db.query(Auditoria).filter(Auditoria.usuario_id == uid).delete()
            db.commit()


def test_api_key_de_otra_empresa_no_ve_proyectos_ajenos(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    uid, username, password = _crear_usuario(1)
    with SessionLocal() as db:
        if not db.query(Tenant).filter(Tenant.id == 2).first():
            db.add(Tenant(id=2, nombre="Empresa API 2", activo=True))
            db.commit()
        proyecto = MapProject(
            tenant_id=2,
            name=f"Proyecto API {uuid.uuid4().hex[:6]}",
            center_lat=7.0,
            center_lon=-72.0,
            zoom=12,
        )
        db.add(proyecto)
        db.commit()
        db.refresh(proyecto)
        pid = int(proyecto.id)

    try:
        headers = _login(username, password)
        creada = peticion("POST", "/api/api-keys", headers=headers, json={
            "nombre": "empresa 2", "rol": "lectura", "tenant_id": 2,
        })
        assert creada.status_code == 200, creada.text
        clave = creada.json()["clave"]
        key_id = creada.json()["id"]

        res = peticion("GET", f"/api/elementos/todos?proyecto_id={pid}",
                       headers={"X-API-Key": clave})
        assert res.status_code == 200, res.text
        assert res.json().get("features") == []

        res = peticion("GET", "/api/elementos/todos?proyecto_id=1",
                       headers={"X-API-Key": clave})
        assert res.status_code == 404, res.text
    finally:
        with SessionLocal() as db:
            db.query(ApiKey).filter(ApiKey.nombre == "empresa 2",
                                    ApiKey.tenant_id == 2).delete(synchronize_session=False)
            db.query(MapProject).filter(MapProject.id == pid).delete()
            db.query(Usuario).filter(Usuario.id == uid).delete()
            db.query(Auditoria).filter(Auditoria.usuario_id == uid).delete()
            db.commit()
