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

        # La lista no expone el secreto y soporta paginación con total.
        res = peticion("GET", "/api/webhooks?limite=1&offset=0", headers=headers)
        assert res.status_code == 200, res.text
        assert len(res.json()) <= 1
        assert int(res.headers["X-Total-Count"]) >= 1
        assert all("secreto" not in h for h in res.json())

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

        res = peticion("GET", "/api/webhooks/entregas?limite=1&offset=0", headers=headers)
        assert res.status_code == 200, res.text
        assert len(res.json()) <= 1
        assert int(res.headers["X-Total-Count"]) >= 1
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


def test_validacion_antissrf_de_webhooks():
    from app.domain.webhooks import validar_url_webhook

    assert validar_url_webhook("http://127.0.0.1/hook")[0] is False
    assert validar_url_webhook("http://localhost/hook")[0] is False
    assert validar_url_webhook("http://10.0.0.5/hook")[0] is False
    assert validar_url_webhook("ftp://example.com/hook")[0] is False
    assert validar_url_webhook("http://user:pass@example.com/hook")[0] is False
    assert validar_url_webhook("https://example.com/hook")[0] is True


def test_reintentos_y_dead_letter(monkeypatch):
    import uuid as _uuid

    from app.models.webhooks import Webhook, WebhookEvento

    nombre = f"Hook retry {_uuid.uuid4().hex[:6]}"
    with SessionLocal() as db:
        hook = Webhook(
            tenant_id=1, nombre=nombre, url="https://example.test/hook",
            secreto="s3creto", eventos='["elemento.creado"]', activo=True,
        )
        db.add(hook)
        db.commit()
        db.refresh(hook)
        entrega = WebhookEvento(
            tenant_id=1, webhook_id=hook.id, evento="elemento.creado",
            payload={"id": 1}, estado="pendiente",
        )
        db.add(entrega)
        db.commit()
        entrega_id = int(entrega.id)

        def falla(*args, **kwargs):
            raise RuntimeError("sin red")

        monkeypatch.setattr(dominio.httpx, "post", falla)
        resumen = dominio.procesar_pendientes(db)
        assert resumen["errores"] == 1

        assert dominio.reintentar_errores(db) == 1
        db.refresh(entrega)
        assert entrega.estado == "pendiente"

        entrega.estado = "error"
        entrega.intentos = dominio.MAX_INTENTOS
        db.commit()
        assert dominio.reintentar_errores(db) == 0
        db.refresh(entrega)
        assert entrega.estado == "muerto"

        db.query(WebhookEvento).filter(WebhookEvento.id == entrega_id).delete()
        db.query(Webhook).filter(Webhook.id == hook.id).delete()
        db.commit()


def test_elementos_encolan_webhooks():
    from pathlib import Path

    raiz = Path(__file__).resolve().parents[3]
    texto = (raiz / "backend" / "app" / "api" / "ftth_elementos.py").read_text(encoding="utf-8")
    for evento in ("elemento.creado", "elemento.actualizado", "elemento.eliminado"):
        assert evento in texto, f"Falta encolar {evento}"
    ops = (raiz / "backend" / "app" / "api" / "operaciones.py").read_text(encoding="utf-8")
    assert "orden.estado" in ops
