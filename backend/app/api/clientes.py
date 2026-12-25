"""API de clientes, contratos y ONT/ONU (fachada modular — Fase 6B)."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.clientes_mod import (
    clientes_crud,
    contratos_onts,
    ctos_puertos,
)

router = APIRouter()
# Orden crítico: rutas estáticas (`/ctos`, `/viabilidad`) antes de `/{cliente_id}`.
router.include_router(ctos_puertos.router)
router.include_router(clientes_crud.router)
router.include_router(contratos_onts.router)

__all__ = ["router"]
