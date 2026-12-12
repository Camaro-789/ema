"""Webhooks salientes: outbox, filtros, firma y envío (Fase E)."""
import asyncio
import hashlib
import hmac
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.domain import webhooks as dominio
from app.main import app
from app.models.auth import Auditoria, Usuario
from app.models.webhooks import Webhook, WebhookEvento


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _crear_usuario():
    username = f"hook{uuid.uuid4().hex[:8]}"
    password = "secreto123"
    with SessionLocal() as db:
        usuario = Usuario(
            tenant_id=1, username=username,
            password_hash=hash_password(password), rol="admin", activo=True,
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


class _Respuesta:
    status_code = 200


def test_webhook_outbox_filtra_firma_y_envia(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    uid, username, password = _crear_usuario()
    hook_id = None
    try:
        headers = _login(username, password)
        res = peticion("POST", "/api/webhooks", headers=headers, json={
            "nombre": "E2E hooks",
            "url": "https://example.test/hook",
            "eventos": ["elemento.creado"],
        })
        assert res.status_code == 200, res.text
        datos = res.json()
        hook_id = datos["id"]
        secreto = datos["secreto"]
        assert secreto

        # La lista no expone el secreto.
        res = peticion("GET", "/api/webhooks", headers=headers)
        assert res.status_code == 200, res.text
        assert all("secreto" not in h for h in res.json())

        with SessionLocal() as db:
            creadas = dominio.encolar_evento(db, 1, "elemento.creado", {"id": 1})
            db.commit()
            assert creadas == 1
            # Otro evento no suscrito no genera entrega.
            assert dominio.encolar_evento(db, 1, "elemento.eliminado", {"id": 1}) == 0
            assert dominio.encolar_evento(db, 2, "elemento.creado", {"id": 2}) == 0

        capturado = {}

        def falso_post(url, content=None, headers=None, timeout=None):
            capturado["url"] = url
            capturado["content"] = content
            capturado["headers"] = headers or {}
            return _Respuesta()

        monkeypatch.setattr(dominio.httpx, "post", falso_post)
        with SessionLocal() as db:
            resumen = dominio.procesar_pendientes(db)
        assert resumen["enviados"] == 1, resumen
        assert capturado["headers"]["X-FiberMap-Event"] == "elemento.creado"
        esperado = hmac.new(secreto.encode(), capturado["content"], hashlib.sha256).hexdigest()
        assert capturado["headers"]["X-FiberMap-Signature"] == esperado

        res = peticion("GET", "/api/webhooks/entregas", headers=headers)
        assert res.status_code == 200, res.text
        assert any(e["estado"] == "enviado" for e in res.json())

        res = peticion("DELETE", f"/api/webhooks/{hook_id}", headers=headers)
        assert res.status_code == 200, res.text
        hook_id = None
    finally:
        with SessionLocal() as db:
            if hook_id:
                db.query(Webhook).filter(Webhook.id == hook_id).delete()
            db.query(WebhookEvento).filter(WebhookEvento.tenant_id == 1).delete()
            db.query(Webhook).filter(Webhook.nombre == "E2E hooks").delete(synchronize_session=False)
            db.query(Usuario).filter(Usuario.id == uid).delete()
            db.query(Auditoria).filter(Auditoria.usuario_id == uid).delete()
            db.commit()


def test_elementos_encolan_webhooks():
    from pathlib import Path

    raiz = Path(__file__).resolve().parents[3]
    texto = (raiz / "backend" / "app" / "api" / "ftth_elementos.py").read_text(encoding="utf-8")
    for evento in ("elemento.creado", "elemento.actualizado", "elemento.eliminado"):
        assert evento in texto, f"Falta encolar {evento}"
    ops = (raiz / "backend" / "app" / "api" / "operaciones.py").read_text(encoding="utf-8")
    assert "orden.estado" in ops
