"""Webhooks salientes: outbox, firma HMAC y envío.

- `encolar_evento` se llama dentro de la transacción de la mutación: si la
  mutación falla, la entrega tampoco queda.
- `procesar_pendientes` lo ejecuta un cron/CLI (`scripts/procesar_webhooks.py`).
  No se dispara automáticamente para no hacer red en cada request.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import ipaddress
import json
import os
import socket
from typing import Any
from urllib.parse import urlparse

import httpx
from sqlalchemy.orm import Session

from app.models.webhooks import Webhook, WebhookEvento

EVENTOS = (
    "elemento.creado",
    "elemento.actualizado",
    "elemento.eliminado",
    "orden.estado",
)

MAX_INTENTOS = int((os.getenv("WEBHOOK_MAX_INTENTOS") or "5").strip() or 5)


def _ip_privada(ip) -> bool:
    return bool(
        ip.is_private or ip.is_loopback or ip.is_link_local
        or ip.is_reserved or ip.is_multicast or ip.is_unspecified
    )


def validar_url_webhook(url: str) -> tuple[bool, str]:
    """Evita SSRF: solo http/https sin credenciales y sin IPs privadas/reservadas.

    Si el host no resuelve, se permite (no hay conexión posible); el envío
    fallará y quedará registrado en la entrega.
    """
    try:
        parsed = urlparse((url or "").strip())
    except ValueError:
        return False, "URL inválida."
    if parsed.scheme not in ("http", "https"):
        return False, "La URL debe usar http:// o https://."
    if parsed.username or parsed.password:
        return False, "La URL no debe incluir credenciales."
    host = parsed.hostname
    if not host:
        return False, "La URL no tiene host."

    if (os.getenv("WEBHOOKS_PERMITIR_PRIVADAS") or "0").strip() == "1":
        return True, ""

    puerto = parsed.port or (443 if parsed.scheme == "https" else 80)
    try:
        infos = socket.getaddrinfo(host, puerto, type=socket.SOCK_STREAM)
    except OSError:
        return True, ""
    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
        except ValueError:
            continue
        if _ip_privada(ip):
            return False, f"La URL apunta a una IP privada o reservada ({ip})."
    return True, ""


def _suscripciones(db: Session, tenant_id: int, evento: str):
    filas = (
        db.query(Webhook)
        .filter(Webhook.tenant_id == tenant_id, Webhook.activo.is_(True))
        .all()
    )
    for hook in filas:
        try:
            eventos = json.loads(hook.eventos or "[]")
        except (TypeError, ValueError):
            eventos = []
        if not eventos or evento in eventos:
            yield hook


def encolar_evento(db: Session, tenant_id: int, evento: str, payload: dict[str, Any]) -> int:
    """Crea una entrega por cada webhook suscrito. No hace commit."""
    if evento not in EVENTOS:
        raise ValueError(f"Evento no soportado: {evento}")
    if not db.query(Webhook).filter(
        Webhook.tenant_id == tenant_id, Webhook.activo.is_(True)
    ).first():
        return 0

    creadas = 0
    for hook in _suscripciones(db, tenant_id, evento):
        db.add(WebhookEvento(
            tenant_id=tenant_id,
            webhook_id=hook.id,
            evento=evento,
            payload=payload,
            estado="pendiente",
        ))
        creadas += 1
    return creadas


def _fallo(entrega: WebhookEvento, mensaje: str) -> None:
    entrega.estado = "error"
    entrega.intentos = int(entrega.intentos or 0) + 1
    entrega.ultimo_error = (mensaje or "")[:300]


def procesar_pendientes(db: Session, limite: int = 20, timeout: float = 5.0) -> dict:
    """Envía entregas pendientes. Devuelve contadores; no lanza por fallos de red."""
    entregas = (
        db.query(WebhookEvento)
        .filter(WebhookEvento.estado == "pendiente")
        .order_by(WebhookEvento.id.asc())
        .limit(limite)
        .all()
    )
    enviados = errores = cancelados = 0

    for entrega in entregas:
        hook = db.query(Webhook).filter(Webhook.id == entrega.webhook_id).first()
        if not hook or not hook.activo:
            entrega.estado = "cancelado"
            cancelados += 1
            continue

        permitida, motivo = validar_url_webhook(hook.url)
        if not permitida:
            _fallo(entrega, motivo)
            errores += 1
            continue

        cuerpo = json.dumps(entrega.payload or {}, ensure_ascii=False, default=str).encode("utf-8")
        cabeceras = {
            "Content-Type": "application/json",
            "X-FiberMap-Event": entrega.evento,
            "X-FiberMap-Delivery": str(entrega.id),
        }
        if hook.secreto:
            cabeceras["X-FiberMap-Signature"] = hmac.new(
                hook.secreto.encode("utf-8"), cuerpo, hashlib.sha256
            ).hexdigest()

        try:
            respuesta = httpx.post(hook.url, content=cuerpo, headers=cabeceras, timeout=timeout)
            if 200 <= respuesta.status_code < 300:
                entrega.estado = "enviado"
                entrega.enviado_en = dt.datetime.utcnow()
                entrega.ultimo_error = None
                enviados += 1
            else:
                _fallo(entrega, f"HTTP {respuesta.status_code}")
                errores += 1
        except Exception as error:  # noqa: BLE001 - se registra y sigue
            _fallo(entrega, str(error))
            errores += 1

    db.commit()
    return {
        "procesados": len(entregas),
        "enviados": enviados,
        "errores": errores,
        "cancelados": cancelados,
    }


def reintentar_errores(db: Session) -> int:
    """Reencola errores con intentos disponibles; los agotados pasan a 'muerto'."""
    filas = db.query(WebhookEvento).filter(WebhookEvento.estado == "error").all()
    reencoladas = 0
    for fila in filas:
        if int(fila.intentos or 0) >= MAX_INTENTOS:
            fila.estado = "muerto"
        else:
            fila.estado = "pendiente"
            reencoladas += 1
    db.commit()
    return reencoladas
