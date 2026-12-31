"""Constantes y utilidades compartidas del router lógico FTTH."""
import math
from typing import Any, Dict, List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, or_, and_
from sqlalchemy.orm import Session

import app.models.ftth_models as fisicos
import app.models.ftth_logica as logica
import app.models.spatial as spatial
from app.auth import usuario_actual
from app.database import get_db
from app.tenant import elemento_del_tenant, proyecto_del_tenant
from app.domain import estados
from app.domain.trazabilidad_optica import enriquecer_diagrama_con_trazabilidad
from app.domain.topologia_cables import (
    LADO_ENTRADA,
    LADO_SALIDA,
    LADO_AMBOS,
    lado_de_cable as _lado_de_cable,
    lado_guardado as _lado_guardado,
    decision_division_cable as _decision_division,
)

# Límites de seguridad: evitan materializaciones accidentales enormes
MAX_TUBOS = 96
MAX_FIBRAS_POR_TUBO = 48
MAX_HILOS_TOTAL = 3456

FALLBACK_TUBOS = 12
FALLBACK_FIBRAS_POR_TUBO = 12

# Etiqueta del contenedor de un cable DROP: no es un buffer, es el hueco de las
# fibras sueltas que salen directas del jacket. Se guarda en el tubo para que la
# pestaña Hilos y el diagrama sepan que ahí no hay buffer que valga.
ETIQUETA_SIN_BUFFER = "SIN BUFFER"

CATEGORIAS_CON_HILOS = ("cables",)


# ── Utilidades ────────────────────────────────────────────────────────────────

def _to_int(valor: Any, default: Optional[int] = None) -> Optional[int]:
    if valor is None or valor == "":
        return default
    try:
        return int(float(valor))
    except (TypeError, ValueError):
        return default


def _to_float(valor: Any, default: Optional[float] = None) -> Optional[float]:
    if valor is None or valor == "":
        return default
    try:
        return float(valor)
    except (TypeError, ValueError):
        return default


def _propiedades_tipo(tipo) -> Dict[str, Any]:
    return dict(getattr(tipo, "propiedades", None) or {})


def _nombre_elemento(elemento, tipo) -> str:
    """Nombre visible de un elemento, sin depender de que la plantilla exista."""
    inst = dict(elemento.propiedades_instancia or {})
    props = _propiedades_tipo(tipo)
    return (
        inst.get("name")
        or inst.get("nombre")
        or props.get("codigo")
        or props.get("nombre")
        or getattr(tipo, "nombre_id", None)
        or f"Elemento #{elemento.id}"
    )


def _parametros_materializacion(tipo) -> Dict[str, Any]:
    """Lee los parámetros de contención desde la plantilla, con valores por defecto."""
    props = _propiedades_tipo(tipo)
    tubos = _to_int(props.get("looses"), FALLBACK_TUBOS)
    por_tubo = _to_int(props.get("fibrasLoose"), FALLBACK_FIBRAS_POR_TUBO)
    declarado = _to_int(props.get("fibras"), None)
    estructura = str(props.get("estructura") or "").strip().lower()
    es_drop = estructura == logica.ESTRUCTURA_DROP
    return {
        "tubos": tubos,
        "fibras_por_loose": por_tubo,
        "hilos_totales": (tubos or 0) * (por_tubo or 0),
        "fibras_declaradas": declarado,
        "perfil": props.get("perfil"),
        "atenuacion_km_db": props.get("atenuacion"),
        # Estructura de la plantilla: 'con_buffer' o 'drop' ('' en tipos antiguos)
        "estructura": estructura,
        "etiqueta_tubo": ETIQUETA_SIN_BUFFER if es_drop else None,
    }


def _validar_parametros(params: Dict[str, Any], forzar: bool) -> List[str]:
    """Devuelve advertencias; lanza HTTPException si hay error bloqueante (invariante I1)."""
    advertencias: List[str] = []
    tubos = params["tubos"] or 0
    por_tubo = params["fibras_por_loose"] or 0
    total = params["hilos_totales"] or 0
    declarado = params["fibras_declaradas"]

    if tubos < 1:
        raise HTTPException(400, "La plantilla no define tubos (looses) y no se pudo usar el valor por defecto.")
    if por_tubo < 1:
        raise HTTPException(400, "La plantilla no define fibras por loose y no se pudo usar el valor por defecto.")

    if tubos > MAX_TUBOS or por_tubo > MAX_FIBRAS_POR_TUBO or total > MAX_HILOS_TOTAL:
        raise HTTPException(
            400,
            f"Contención fuera de rango: {tubos} tubos × {por_tubo} fibras = {total} hilos "
            f"(máximo permitido {MAX_HILOS_TOTAL}). Revisa la plantilla.",
        )

    if declarado is not None and declarado != total:
        mensaje = (
            f"La plantilla declara {declarado} fibras pero {tubos} tubos × {por_tubo} fibras = {total}. "
            f"Corrige la plantilla, o usa forzar=true para materializar {total} hilos."
        )
        if not forzar:
            raise HTTPException(400, mensaje)
        advertencias.append(mensaje)

    if declarado is None:
        advertencias.append(
            "La plantilla no declara el total de fibras: se usaron los valores de tubos y fibras por loose."
        )

    return advertencias


# ── Materialización ───────────────────────────────────────────────────────────


# Categorías que NO conmutan hilos (ver docs/DISENO_CAPA_LOGICA.md §4.6, invariante I17)
CATEGORIAS_SIN_CONMUTAR = ("poste", "ducto", "luminaria", "switches", "cables")

# Categorías que sí actúan como nodo de interconexión
CATEGORIAS_NODO = ("cajanap", "manga", "odf", "armario", "olt", "splitter", "fusion")

TIPOS_BANDEJA = ("empalme", "paso", "splitter", "mixta")
TIPOS_DISPOSITIVO = ("splitter", "adaptador", "wdm", "pigtail", "switch", "olt", "fusion", "odf")
TIPOS_SIN_PUERTOS = ("fusion",)

# Pérdida típica de un manguito de fusión (dB)
ATENUACION_FUSION_DB = 0.1

# Atenuación nominal de splitters PLC balanceados (dB)
# El tope de tamaño de un splitter vive en el modelo (logica.MAX_SPLITTER_*), que
# es donde también lo consulta el catálogo de tipos.
ATENUACION_SPLITTER = {
    "1x2": 3.6, "1x4": 7.3, "1x8": 10.7, "1x16": 13.7, "1x32": 16.9, "1x64": 20.5,
    "2x2": 3.6, "2x4": 7.3, "2x8": 10.7, "2x16": 13.7, "2x32": 16.9,
}
ATENUACION_ADAPTADOR_DB = 0.3


def exigir_elemento_tenant(
    elem_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    elemento_del_tenant(db, elem_id, usuario)


def exigir_elemento_y_cable_tenant(
    elem_id: int,
    cable_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    elemento_del_tenant(db, elem_id, usuario)
    elemento_del_tenant(db, cable_id, usuario)


def exigir_cable_tenant(
    cable_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    elemento_del_tenant(db, cable_id, usuario)


def exigir_proyecto_tenant(
    proyecto_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    proyecto_del_tenant(db, proyecto_id, usuario)


def exigir_fibra_tenant(
    fibra_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    fibra = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fibra_id).first()
    if not fibra:
        raise HTTPException(404, f"El hilo #{fibra_id} no existe.")
    if fibra.elemento_id:
        elemento_del_tenant(db, fibra.elemento_id, usuario)
    else:
        proyecto_del_tenant(db, fibra.proyecto_id, usuario)



