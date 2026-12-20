"""Webhooks por empresa (solo admin)."""
from __future__ import annotations

import json
import secrets
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.database import get_db
from app.domain.webhooks import EVENTOS, procesar_pendientes, validar_url_webhook
from app.models.webhooks import Webhook, WebhookEvento

router = APIRouter(prefix="/api/webhooks", tags=["webhooks"])


def _tenant(usuario) -> int:
    return int(getattr(usuario, "tenant_id", 1) or 1)


class WebhookCreate(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=120)
    url: str = Field(..., min_length=8, max_length=500)
    eventos: List[str] = Field(default_factory=list)


def _salida(hook: Webhook) -> dict:
    try:
        eventos = json.loads(hook.eventos or "[]")
    except (TypeError, ValueError):
        eventos = []
    return {
        "id": int(hook.id),
        "tenant_id": int(hook.tenant_id),
        "nombre": hook.nombre,
        "url": hook.url,
        "eventos": eventos,
        "activo": bool(hook.activo),
        "creado_en": str(hook.creado_en) if hook.creado_en else None,
    }


@router.get("", response_model=List[dict])
def listar_webhooks(
    response: Response,
    limite: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    usuario=Depends(require_roles("admin")),
):
    consulta = db.query(Webhook).filter(Webhook.tenant_id == _tenant(usuario))
    total = consulta.count()
    filas = (
        consulta.order_by(Webhook.id.asc())
        .offset(offset)
        .limit(limite)
        .all()
    )
    response.headers["X-Total-Count"] = str(total)
    response.headers["X-Limit"] = str(limite)
    response.headers["X-Offset"] = str(offset)
    return [_salida(h) for h in filas]


@router.post("", response_model=dict)
def crear_webhook(
    payload: WebhookCreate,
    db: Session = Depends(get_db),
    usuario=Depends(require_roles("admin")),
):
    url = payload.url.strip()
    permitida, motivo = validar_url_webhook(url)
    if not permitida:
        raise HTTPException(400, motivo)
    eventos = [e for e in (payload.eventos or []) if e]
    invalidos = [e for e in eventos if e not in EVENTOS]
    if invalidos:
        raise HTTPException(400, f"Eventos inválidos: {', '.join(invalidos)}")

    secreto = secrets.token_urlsafe(24)
    hook = Webhook(
        tenant_id=_tenant(usuario),
        nombre=payload.nombre.strip(),
        url=url,
        secreto=secreto,
        eventos=json.dumps(eventos),
        activo=True,
    )
    db.add(hook)
    db.commit()
    db.refresh(hook)
    salida = _salida(hook)
    salida["secreto"] = secreto  # para firmar; se muestra una sola vez
    return salida


@router.delete("/{webhook_id}")
def eliminar_webhook(
    webhook_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(require_roles("admin")),
):
    hook = (
        db.query(Webhook)
        .filter(Webhook.id == webhook_id, Webhook.tenant_id == _tenant(usuario))
        .first()
    )
    if not hook:
        raise HTTPException(404, "Webhook no encontrado.")
    db.delete(hook)
    db.commit()
    return {"status": "ok", "eliminado": webhook_id}


@router.get("/entregas", response_model=List[dict])
def listar_entregas(
    response: Response,
    limite: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    usuario=Depends(require_roles("admin")),
):
    consulta = db.query(WebhookEvento).filter(
        WebhookEvento.tenant_id == _tenant(usuario)
    )
    total = consulta.count()
    filas = (
        consulta.order_by(WebhookEvento.id.desc())
        .offset(offset)
        .limit(limite)
        .all()
    )
    response.headers["X-Total-Count"] = str(total)
    response.headers["X-Limit"] = str(limite)
    response.headers["X-Offset"] = str(offset)
    return [
        {
            "id": int(e.id),
            "webhook_id": int(e.webhook_id),
            "evento": e.evento,
            "estado": e.estado,
            "intentos": int(e.intentos or 0),
            "ultimo_error": e.ultimo_error,
            "creado_en": str(e.creado_en) if e.creado_en else None,
            "enviado_en": str(e.enviado_en) if e.enviado_en else None,
        }
        for e in filas
    ]


@router.post("/procesar", response_model=dict)
def procesar_ahora(
    limite: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
    usuario=Depends(require_roles("admin")),
):
    """Fuerza el envío de pendientes (útil en pruebas o cron manual)."""
    return procesar_pendientes(db, limite=limite)
