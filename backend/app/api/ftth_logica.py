"""
Router de la CAPA LÓGICA FTTH (fachada modular — Fase 6).

Agrupa los sub-routers cohesivos en `app/api/ftth_logica_mod/` manteniendo
intactas las 111 rutas OpenAPI y todas las importaciones históricas.
"""
from fastapi import APIRouter

from app.api.ftth_logica_mod import (
    cables_hilos,
    dispositivos_nodo,
    division_cables,
    empalmes_trazas,
    trazas_opticas,
)
from app.api.ftth_logica_mod.comunes import (
    ATENUACION_ADAPTADOR_DB,
    ATENUACION_FUSION_DB,
    ATENUACION_SPLITTER,
    _decision_division,
    _lado_de_cable,
    _lado_guardado,
)
from app.api.ftth_logica_mod.cables_hilos import (
    sincronizar_extremos_cable,
)
from app.api.ftth_logica_mod.dispositivos_nodo import (
    _precargar_cables,
    auto_materializar_cable,
    sincronizar_cambio_tipo_cable,
    sincronizar_extremos_cable_a_hilos,
)

router = APIRouter()
router.include_router(cables_hilos.router)
router.include_router(dispositivos_nodo.router)
router.include_router(division_cables.router)
router.include_router(empalmes_trazas.router)
router.include_router(trazas_opticas.router)

__all__ = [
    "router",
    "ATENUACION_ADAPTADOR_DB",
    "ATENUACION_FUSION_DB",
    "ATENUACION_SPLITTER",
    "_decision_division",
    "_lado_de_cable",
    "_lado_guardado",
    "_precargar_cables",
    "auto_materializar_cable",
    "sincronizar_cambio_tipo_cable",
    "sincronizar_extremos_cable",
    "sincronizar_extremos_cable_a_hilos",
]
