"""
trazabilidad_optica.py — Motor de cálculo y trazabilidad óptica (fachada — Fase 6C).

Re-exporta la API completa desde `app/domain/trazabilidad_optica_mod/` para
preservar compatibilidad con todos los endpoints y pruebas existentes.
"""
from app.domain.trazabilidad_optica_mod.calculos import (
    PERDIDA_CONECTOR,
    PERDIDA_EMPALME_FUSION,
    PERDIDA_FIBRA_NOMINAL,
    PERDIDA_PASO_ODF,
    SPLITTER_DESBALANCEADO_LOSS,
    SPLITTER_LOSS,
    TOLERANCIA_MEDICION_DB,
    TX_POR_DEFECTO,
    _calcular_perdida_cable_real,
    _dict,
    _nombre_contenedor,
    _puertos_de_empalme,
    formato_splitter_label,
    perdida_splitter,
)
from app.domain.trazabilidad_optica_mod.diagrama_traza import (
    _trazar_puerto_interno,
    enriquecer_diagrama_con_trazabilidad,
    trazar_hilo,
)
from app.domain.trazabilidad_optica_mod.continuidad_luz import (
    _vertice_extremo,
    trazar_continuidad_externa,
    trazar_luz_direccional,
)

__all__ = [
    "PERDIDA_CONECTOR",
    "PERDIDA_EMPALME_FUSION",
    "PERDIDA_FIBRA_NOMINAL",
    "PERDIDA_PASO_ODF",
    "SPLITTER_DESBALANCEADO_LOSS",
    "SPLITTER_LOSS",
    "TOLERANCIA_MEDICION_DB",
    "TX_POR_DEFECTO",
    "_calcular_perdida_cable_real",
    "_dict",
    "_nombre_contenedor",
    "_puertos_de_empalme",
    "_trazar_puerto_interno",
    "_vertice_extremo",
    "enriquecer_diagrama_con_trazabilidad",
    "formato_splitter_label",
    "perdida_splitter",
    "trazar_continuidad_externa",
    "trazar_hilo",
    "trazar_luz_direccional",
]
