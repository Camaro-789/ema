"""Contexto de petición: request_id, logs, cabeceras, métricas y rate limit."""
from __future__ import annotations

import hashlib
import logging
import os
import threading
import time
import uuid

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app import metricas

logger = logging.getLogger("fibermap.http")

_lock = threading.Lock()
_ventanas: dict[str, tuple[float, int]] = {}
_VENTANA_S = 60.0
_redis_client = None
_redis_next_try = 0.0


def _cliente_redis():
    global _redis_client, _redis_next_try
    if _redis_client is not None:
        return _redis_client
    ahora = time.time()
    if ahora < _redis_next_try:
        return None
    _redis_next_try = ahora + 30.0
    url = (os.getenv("REDIS_URL") or "").strip()
    if not url:
        return None
    try:
        import redis  # dependencia opcional de produccion

        cliente = redis.Redis.from_url(url, decode_responses=True, socket_timeout=1)
        cliente.ping()
        _redis_client = cliente
    except Exception:
        _redis_client = None
    return _redis_client


def _permitir(identidad: str, limite: int) -> bool:
    """Ventana fija de 60 s por identidad. Redis si existe; si no, memoria."""
    cliente = _cliente_redis()
    if cliente is not None:
        try:
            clave = f"fibermap:rl:{identidad}:{int(time.time() // _VENTANA_S)}"
            cuenta = int(cliente.incr(clave))
            if cuenta == 1:
                cliente.expire(clave, int(_VENTANA_S))
            return cuenta <= limite
        except Exception:
            pass

    ahora = time.time()
    with _lock:
        inicio, cuenta = _ventanas.get(identidad, (ahora, 0))
        if ahora - inicio >= _VENTANA_S:
            _ventanas[identidad] = (ahora, 1)
            return True
        if cuenta >= limite:
            return False
        _ventanas[identidad] = (inicio, cuenta + 1)
        return True


def _identidad(request) -> str:
    clave = request.headers.get("X-API-Key") or request.headers.get("Authorization")
    if clave:
        return hashlib.sha256(clave.encode("utf-8")).hexdigest()[:24]
    host = request.client.host if request.client else "anon"
    return f"ip:{host}"


class ContextoMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        request_id = (request.headers.get("X-Request-ID") or "").strip() or uuid.uuid4().hex
        request.state.request_id = request_id
        inicio = time.perf_counter()

        ruta = request.url.path
        limite = 0
        try:
            limite = int((os.getenv("RATE_LIMIT_RPM") or "0").strip() or 0)
        except ValueError:
            limite = 0
        if (
            limite > 0
            and ruta.startswith("/api/")
            and ruta not in ("/api/health", "/api/ready", "/api/metrics")
        ):
            if not _permitir(_identidad(request), limite):
                logger.warning("Rate limit %s %s rid=%s", request.method, ruta, request_id)
                metricas.registrar(429, (time.perf_counter() - inicio) * 1000)
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": "Demasiadas peticiones. Intenta de nuevo en un minuto.",
                        "request_id": request_id,
                    },
                    headers={"Retry-After": "60", "X-Request-ID": request_id},
                )

        try:
            response = await call_next(request)
        except Exception:
            metricas.registrar(500, (time.perf_counter() - inicio) * 1000)
            logger.exception(
                "Error no controlado %s %s rid=%s",
                request.method, ruta, request_id,
            )
            raise

        ms = (time.perf_counter() - inicio) * 1000
        metricas.registrar(response.status_code, ms)
        response.headers["X-Request-ID"] = request_id
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "geolocation=(), camera=(), microphone=()"
        )
        if request.url.scheme == "https" and request.url.hostname not in ("127.0.0.1", "localhost"):
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        if ruta.startswith("/api/"):
            logger.info(
                "%s %s -> %s %.1fms rid=%s",
                request.method, ruta, response.status_code, ms, request_id,
            )
        return response
