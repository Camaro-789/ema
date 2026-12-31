"""Panel de empresas: solo el admin de la plataforma (Fase E)."""
import asyncio
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Auditoria, Usuario
from app.models.tenant import Tenant


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _crear_usuario(rol: str, tenant_id: int):
    username = f"adm{tenant_id}_{uuid.uuid4().hex[:8]}"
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


def test_solo_admin_plataforma_gestiona_empresas(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    id1, u1, p1 = _crear_usuario("admin", 1)
    id2, u2, p2 = _crear_usuario("admin", 2)
    creada_id = None
    try:
        h1 = _login(u1, p1)
        h2 = _login(u2, p2)

        res = peticion("GET", "/api/tenants", headers=h1)
        assert res.status_code == 200, res.text
        assert any(t["id"] == 1 for t in res.json())

        # Un admin de otra empresa no gestiona el panel.
        res = peticion("GET", "/api/tenants", headers=h2)
        assert res.status_code == 403, res.text

        nombre = f"Empresa E2E {uuid.uuid4().hex[:6]}"
        res = peticion("POST", "/api/tenants", headers=h1, json={"nombre": nombre})
        assert res.status_code == 200, res.text
        creada_id = res.json()["id"]
        assert res.json()["activo"] is True

        res = peticion("PATCH", f"/api/tenants/{creada_id}", headers=h1,
                       json={"nombre": nombre + " SAS"})
        assert res.status_code == 200, res.text
        assert res.json()["nombre"].endswith("SAS")

        res = peticion("PATCH", f"/api/tenants/{creada_id}", headers=h1,
                       json={"activo": False})
        assert res.status_code == 200, res.text
        assert res.json()["activo"] is False

        # La empresa principal no puede desactivarse.
        res = peticion("PATCH", "/api/tenants/1", headers=h1, json={"activo": False})
        assert res.status_code == 400, res.text
    finally:
        with SessionLocal() as db:
            if creada_id:
                db.query(Tenant).filter(Tenant.id == creada_id).delete(synchronize_session=False)
            db.query(Usuario).filter(Usuario.id.in_([id1, id2])).delete(synchronize_session=False)
            db.query(Auditoria).filter(Auditoria.usuario_id.in_([id1, id2])).delete(synchronize_session=False)
            db.commit()


def test_panel_empresas_esta_cableado():
    from pathlib import Path

    raiz = Path(__file__).resolve().parents[3]
    main = (raiz / "backend" / "app" / "main.py").read_text(encoding="utf-8")
    assert "tenants_api.router" in main
    ui = (raiz / "frontend" / "src" / "islands" / "UserAdminIsland.tsx").read_text(encoding="utf-8")
    assert "/api/tenants" in ui
    assert "Empresas (multiempresa)" in ui
