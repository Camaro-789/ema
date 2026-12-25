"""Agregador de bandejas, dispositivos, DTO y mutaciones del nodo (Fase 6D)."""
from fastapi import APIRouter

from app.api.ftth_logica_mod import (
    bandejas_dispositivos,
    mutaciones_nodo,
    nodo_dto,
)
from app.api.ftth_logica_mod.bandejas_dispositivos import (
    _nodo_para_conmutar,
    _parsear_division,
)
from app.api.ftth_logica_mod.nodo_dto import (
    _ids_postes_de_cable,
    _nombre_cable,
    _precargar_cables,
)
from app.api.ftth_logica_mod.mutaciones_nodo import (
    auto_materializar_cable,
    sincronizar_cambio_tipo_cable,
    sincronizar_extremos_cable_a_hilos,
)

router = APIRouter()
router.include_router(bandejas_dispositivos.router)
router.include_router(nodo_dto.router)
router.include_router(mutaciones_nodo.router)

__all__ = [
    "router",
    "_ids_postes_de_cable",
    "_nodo_para_conmutar",
    "_nombre_cable",
    "_parsear_division",
    "_precargar_cables",
    "auto_materializar_cable",
    "sincronizar_cambio_tipo_cable",
    "sincronizar_extremos_cable_a_hilos",
]
