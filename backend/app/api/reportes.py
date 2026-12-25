"""Reportes y exportación real de la red (fachada modular — Fase 6D)."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.reportes_mod import exportacion, metricas, programados
from app.api.reportes_mod.programados import bucle_reportes, ejecutar_pendientes

router = APIRouter()
router.include_router(metricas.router)
router.include_router(exportacion.router)
router.include_router(programados.router)

__all__ = ["router", "ejecutar_pendientes", "bucle_reportes"]
