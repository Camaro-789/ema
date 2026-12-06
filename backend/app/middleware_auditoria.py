"""Middleware de auditoría de escrituras (Fase 1).

Registra cada POST/PUT/PATCH/DELETE autenticado en `auditoria`, con usuario,
ruta, entidad, id de entidad, estado HTTP y duración. No registra lecturas para
no llenar la tabla de ruido.

La escritura se hace en una sesión corta e independiente. En SQLite puede
coincidir con la sesión de la petición; se reintenta brevemente si está locked.
"""
from __future__ import annotations

import asyncio
import json
import time
from typing import Optional

from starlette.middleware.base import BaseHTTPMiddleware

from app import config
from app.auth import ip_de
from app.database import SessionLocal
from app.models.auth import Auditoria

_METODOS = {"POST", "PUT", "PATCH", "DELETE"}
_ACCION = {"POST": "crear", "PUT": "actualizar", "PATCH": "actualizar", "DELETE": "eliminar"}


def _entidad_de_ruta(path: str) -> tuple[Optional[str], Optional[str]]:
    partes = [p for p in (path or "").split("/") if p]
    if not partes or partes[0] != "api":
        return None, None
    partes = partes[1:]
    if partes and partes[0] == "v1":
        partes = partes[1:]
    if not partes:
        return None, None
    entidad = partes[0]
    # El contenedor y el elemento son la misma entidad de negocio.
    if entidad in ("contenedores", "elementos"):
        entidad = "elementos"
    entidad_id = next((p for p in partes[1:] if p.isdigit()), None)
    return entidad, entidad_id


def _guardar(fila: Auditoria) -> bool:
    for intento in range(3):
        db = SessionLocal()
        try:
            db.add(fila)
            db.commit()
            return True
        except Exception as exc:  # pragma: no cover - defensivo
            db.rollback()
            if intento == 2:
                print(f"[auditoria] no se pudo registrar: {exc}", flush=True)
                return False
            time.sleep(0.05)
        finally:
            db.close()
    return False


class AuditoriaMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        metodo = request.method.upper()
        ruta = request.url.path
        if (
            not config.AUDITORIA_ENABLED
            or metodo not in _METODOS
            or ruta.startswith("/api/auth/")
            # Las operaciones de puertos tienen auditoría explícita con detalle.
            or "/puertos" in ruta
        ):
            return await call_next(request)

        inicio = time.perf_counter()
        response = await call_next(request)

        datos = getattr(request.state, "auditoria_usuario", None)
        usuario_id = int((datos or {}).get("id", 0) or 0)
        # En modo desarrollo (AUTH_ENABLED=0) no hay usuario real que auditar.
        if not datos or usuario_id == 0:
            return response

        entidad, entidad_id = _entidad_de_ruta(ruta)
        if not entidad:
            return response

        duracion_ms = round((time.perf_counter() - inicio) * 1000, 1)
        detalle = json.dumps(
            {"metodo": metodo, "ruta": ruta, "estado": response.status_code, "ms": duracion_ms},
            ensure_ascii=False,
        )
        fila = Auditoria(
            tenant_id=int(datos.get("tenant_id", 1) or 1),
            usuario_id=usuario_id,
            usuario_nombre=datos.get("username"),
            accion=f"{_ACCION.get(metodo, metodo.lower())}_{entidad}"[:80],
            entidad=entidad,
            entidad_id=entidad_id,
            metodo=metodo,
            ruta=ruta[:300],
            estado=response.status_code,
            ip=ip_de(request),
            detalle=detalle,
        )
        # No bloquear la respuesta por una escritura de auditoría.
        await asyncio.to_thread(_guardar, fila)
        return response
