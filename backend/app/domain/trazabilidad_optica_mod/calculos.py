"""Constantes ópticas y helpers de cálculo de pérdidas / etiquetas."""
from typing import Optional, Dict, Any, List, Set, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.models.ftth_models import FtthElemento, FtthTipo
from app.models.ftth_logica import (
    FtthEmpalme, FtthPuerto, FtthDispositivo,
    FtthCableFibra, FtthCableTubo, FtthConexionMeta
)

import logging
import math

logger = logging.getLogger(__name__)

# Pérdidas ópticas estándar (dB) según normas ITU-T G.671 / TIA-598
PERDIDA_CONECTOR = 0.30
PERDIDA_EMPALME_FUSION = 0.10
PERDIDA_PASO_ODF = 0.10
PERDIDA_FIBRA_NOMINAL = 0.05  # Reserva de atenuación por tramo típico urbano (fallback si no hay tipo/longitud)


def _calcular_perdida_cable_real(fibra_id: Optional[int], db: Optional[Session]) -> float:
    """
    Calcula la atenuación óptica real de un tramo de cable según su tipo,
    su atenuación por km (dB/km) y su longitud física total (geodésica + reservas A y B).
    Si no hay datos de coordenadas o tipo, aplica con seguridad PERDIDA_FIBRA_NOMINAL (0.05 dB).
    """
    if not fibra_id or db is None:
        return PERDIDA_FIBRA_NOMINAL

    try:
        fib_obj = db.get(FtthCableFibra, fibra_id)
        if not fib_obj or not fib_obj.elemento_id:
            return PERDIDA_FIBRA_NOMINAL

        cable_elem = db.get(FtthElemento, fib_obj.elemento_id)
        if not cable_elem:
            return PERDIDA_FIBRA_NOMINAL

        # 1. Obtener atenuación por km del tipo de cable (o fallback 0.35 - 0.40 dB/km)
        tipo = db.get(FtthTipo, cable_elem.tipo_id) if cable_elem.tipo_id else None
        props_tipo = tipo.propiedades if (tipo and isinstance(tipo.propiedades, dict)) else {}
        props_elem = cable_elem.propiedades_instancia if isinstance(cable_elem.propiedades_instancia, dict) else {}

        atenuacion_raw = props_elem.get("atenuacion")
        if atenuacion_raw is None or atenuacion_raw == "":
            atenuacion_raw = props_tipo.get("atenuacion")
        try:
            atenuacion_km = float(atenuacion_raw) if (atenuacion_raw is not None and atenuacion_raw != "") else 0.40
        except (ValueError, TypeError):
            atenuacion_km = 0.40

        # 2. Calcular longitud física del tramo
        longitud_m = 0.0
        coords = cable_elem.coords_json
        if isinstance(coords, list) and len(coords) >= 2:
            # Sumar distancias geodésicas de todos los puntos
            for i in range(len(coords) - 1):
                p1, p2 = coords[i], coords[i+1]
                # coords_json almacena puntos GeoJSON en orden [lon, lat]
                lat1, lon1 = (p1[1], p1[0]) if isinstance(p1, (list, tuple)) else (p1.get("lat"), p1.get("lng") or p1.get("lon"))
                lat2, lon2 = (p2[1], p2[0]) if isinstance(p2, (list, tuple)) else (p2.get("lat"), p2.get("lng") or p2.get("lon"))
                if lat1 is not None and lon1 is not None and lat2 is not None and lon2 is not None:
                    # Fórmula Haversine
                    phi1, phi2 = math.radians(float(lat1)), math.radians(float(lat2))
                    dphi = math.radians(float(lat2) - float(lat1))
                    dlam = math.radians(float(lon2) - float(lon1))
                    a = math.sin(dphi / 2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2)**2
                    dist = 2 * 6371000 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
                    longitud_m += dist

        # 3. Sumar reservas A y B
        res_a = float(cable_elem.reserva_A_m or props_tipo.get("reserva_A_m") or 0.0)
        res_b = float(cable_elem.reserva_B_m or props_tipo.get("reserva_B_m") or 0.0)
        longitud_total_m = longitud_m + res_a + res_b

        if longitud_total_m > 1.0:
            perdida = (longitud_total_m / 1000.0) * atenuacion_km
            return round(max(0.01, perdida), 2)
        else:
            return PERDIDA_FIBRA_NOMINAL
    except Exception as exc:
        logger.warning(
            "Error calculando pérdida óptica real para fibra_id=%s; usando nominal %.2f dB: %s",
            fibra_id,
            PERDIDA_FIBRA_NOMINAL,
            exc,
        )
        return PERDIDA_FIBRA_NOMINAL

TX_POR_DEFECTO = {
    "OLT": 3.00,
    "PON": 3.00,
    "SFP": -2.00,
    "SWITCH": 0.00,
    "HILO": -2.00,
}

SPLITTER_LOSS = {
    "1x2": 3.70,
    "1x4": 7.30,
    "1x8": 10.70,
    "1x16": 14.00,
    "1x32": 17.50,
    "1x64": 21.00,
    "2x2": 4.00,
    "2x4": 7.60,
    "2x8": 11.00,
    "2x16": 14.50,
    "2x32": 18.00,
}

# Ratios estándar de splitters desbalanceados FBT (Tap loss / Thru loss) según ITU-T G.671
SPLITTER_DESBALANCEADO_LOSS = {
    "5/95": (14.60, 0.60),
    "10/90": (10.60, 0.80),
    "15/85": (8.80, 1.10),
    "20/80": (7.60, 1.30),
    "30/70": (5.70, 1.90),
    "40/60": (4.40, 2.60),
    "50/50": (3.70, 3.70),
}


def _dict(obj: Any) -> dict:
    if isinstance(obj, dict):
        return obj
    if hasattr(obj, "__dict__"):
        return {k: v for k, v in obj.__dict__.items() if not k.startswith("_")}
    return {}


# Margen máximo (dB) que una medición de campo puede quedar POR ENCIMA del valor
# teórico calculado (error del power meter / conectores). Un elemento pasivo nunca
# entrega más potencia de la que recibe.
TOLERANCIA_MEDICION_DB = 1.0


def perdida_splitter(
    division: Optional[str],
    puerto_no: Optional[int] = None,
    puerto_etiqueta: Optional[str] = None,
) -> float:
    if not division:
        return 10.70
    div = str(division).lower().replace(" ", "").replace(":", "x")
    if div in SPLITTER_LOSS:
        return SPLITTER_LOSS[div]
    label = str(puerto_etiqueta or "").upper()
    for ratio_key, (tap_loss, thru_loss) in SPLITTER_DESBALANCEADO_LOSS.items():
        if ratio_key in div or ratio_key.replace("/", "-") in div:
            if any(tok in label for tok in ("THRU", "PASS", "PASO", "TRONCAL")):
                return thru_loss
            if any(tok in label for tok in ("TAP", "DERIV", "DROP")):
                return tap_loss
            return thru_loss if puerto_no == 2 else tap_loss
    return SPLITTER_LOSS.get(div, 10.70)


def formato_splitter_label(d: FtthDispositivo, db: Optional[Session] = None, tipos_cache: Optional[Dict[int, Any]] = None) -> str:
    """
    Formato unificado y simplificado para splitters en la trazabilidad:
    'Splitter: [Nombre] · [Ratio] · [Clase AF/AC] · [Etiqueta]'
    """
    props = d.propiedades if isinstance(d.propiedades, dict) else {}
    clase = props.get("clase")
    if not clase and d.tipo_id:
        if tipos_cache is not None and d.tipo_id in tipos_cache:
            t = tipos_cache[d.tipo_id]
        elif db is not None:
            t = db.get(FtthTipo, d.tipo_id) if hasattr(db, "get") else None
        else:
            t = None
        if t and getattr(t, "propiedades", None) and isinstance(t.propiedades, dict):
            clase = t.propiedades.get("clase")
    if not clase:
        clase = "AC" if props.get("cliente") else "AF"

    ratio = d.division or props.get("relacion_division") or "1x8"
    etq = props.get("etiqueta") or (props.get("etiquetas")[0] if isinstance(props.get("etiquetas"), list) and props.get("etiquetas") else None)

    nom = (d.serie or f"Splitter #{d.id}").strip()
    prefix = "" if nom.lower().startswith("splitter") else "Splitter: "
    if prefix == "" and not nom.lower().startswith("splitter:"):
        prefix = "Splitter: "
        lbl = f"Splitter: {nom} · {ratio} · {str(clase).upper()}"
    else:
        lbl = f"{prefix}{nom} · {ratio} · {str(clase).upper()}"

    if etq:
        lbl += f" · {etq}"
    return lbl


def _nombre_contenedor(elem: Optional[FtthElemento]) -> Optional[str]:
    """Obtiene la etiqueta del contenedor exterior (Caja NAP, Manga) para la traza."""
    if not elem:
        return None
    cat = str(elem.categoria or "").lower().replace("_", "").replace("-", "").replace(" ", "")
    props = elem.propiedades_instancia if isinstance(elem.propiedades_instancia, dict) else {}
    num = props.get("numero") if props.get("numero") is not None else props.get("number")
    nom = (props.get("nombre") or props.get("name") or "").strip()

    if "cajanap" in cat or "nap" in cat or "caja" in cat:
        etq = f"CAJA NAP #{num}" if num is not None else (nom or f"CAJA NAP #{elem.id}")
        return f"{etq} ▼"
    elif "manga" in cat:
        etq = f"MANGA #{num}" if num is not None else (nom or f"MANGA #{elem.id}")
        return f"{etq} ▼"
    return None


def _puertos_de_empalme(emp: FtthEmpalme) -> List[int]:
    """Extrae todos los IDs de FtthPuerto involucrados en un empalme/jumper (sin importar dirección)."""
    props = emp.propiedades if isinstance(emp.propiedades, dict) else {}
    candidatos = [
        emp.puerto_id,
        props.get("puerto_id"),
        props.get("puerto_origen_id"),
        props.get("puerto_destino_id"),
        -emp.fibra_a_id if (emp.fibra_a_id and emp.fibra_a_id < 0) else None,
        -emp.fibra_b_id if (emp.fibra_b_id and emp.fibra_b_id < 0) else None,
    ]
    resultado: List[int] = []
    for c in candidatos:
        try:
            val = int(c)
            if val > 0 and val not in resultado:
                resultado.append(val)
        except (TypeError, ValueError):
            continue
    return resultado


