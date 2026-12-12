"""Contexto de petición: request_id, logs y cabecera de respuesta."""
from __future__ import annotations

import logging
import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger("fibermap.http")


class ContextoMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        request_id = (request.headers.get("X-Request-ID") or "").strip() or uuid.uuid4().hex
        request.state.request_id = request_id
        inicio = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            logger.exception(
                "Error no controlado %s %s rid=%s",
                request.method, request.url.path, request_id,
            )
            raise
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
        if request.url.path.startswith("/api/"):
            ms = (time.perf_counter() - inicio) * 1000
            logger.info(
                "%s %s -> %s %.1fms rid=%s",
                request.method, request.url.path, response.status_code, ms, request_id,
            )
        return response
