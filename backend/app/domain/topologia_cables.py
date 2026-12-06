"""
topologia_cables.py — Dominio puro (DDD) de topología y decisiones de cable en nodos.

Sin dependencias de FastAPI ni SQLAlchemy:
- Determina si un cable que pasa por un poste/nodo debe ofrecerse para
  ASIGNAR EXTREMO ('A' o 'B') o DIVIDIR / SANGRAR en ese contenedor.
- Resuelve el lado lógico (entrada / salida / ambos) en el diagrama del nodo.
"""
from typing import Any, List, Optional, Tuple, Dict
import math

ACCION_DIVIDIR = "dividir"
ACCION_ASIGNAR = "asignar_extremo"

LADO_ENTRADA = "entrada"
LADO_SALIDA = "salida"
LADO_AMBOS = "ambos"


def _to_int(valor: Any) -> Optional[int]:
    if valor is None or valor == "":
        return None
    try:
        return int(float(valor))
    except (TypeError, ValueError):
        return None


def lado_de_cable(accion: Optional[str], extremo: Optional[str]) -> str:
    """Lado del diagrama para un cable pendiente de incorporar (entrada/salida/ambos)."""
    if accion == ACCION_DIVIDIR:
        return LADO_AMBOS
    return LADO_ENTRADA if str(extremo or "").upper() == "B" else LADO_SALIDA


def lado_guardado(props_inst: Optional[dict], extremo: str) -> str:
    """
    Lado (entrada/salida) elegido por el usuario para ese extremo del cable.
    Si no se ha especificado en `propiedades_instancia.lado_A` / `lado_B`,
    usa la convención canónica (B -> entrada, A -> salida).
    """
    v = str((props_inst or {}).get("lado_" + str(extremo).upper()) or "").strip().lower()
    if v in (LADO_ENTRADA, LADO_SALIDA):
        return v
    return LADO_ENTRADA if str(extremo).upper() == "B" else LADO_SALIDA


def decision_division_cable(
    cable: Any,
    elem_id: Optional[int],
    poste_id: Optional[int],
    ids_ruta: List[int],
) -> Tuple[Optional[str], Optional[str]]:
    """
    Evalúa qué operación topológica corresponde a un cable respecto de un contenedor
    (`elem_id`, con soporte físico `poste_id`) a lo largo de su ruta `ids_ruta`:

    - Si el cable ya tiene `extremo_A_id == elem_id` o `extremo_B_id == elem_id`:
      retorna `(None, None)` (ya está anclado al contenedor).
    - Si `poste_id` es el primer punto de `ids_ruta` y el extremo A está libre o en el poste:
      retorna `(ACCION_ASIGNAR, "A")`.
    - Si `poste_id` es el último punto de `ids_ruta` y el extremo B está libre o en el poste:
      retorna `(ACCION_ASIGNAR, "B")`.
    - Si `poste_id` es un punto intermedio de `ids_ruta` y no coincide con un extremo ya asignado:
      retorna `(ACCION_DIVIDIR, None)`.
    """
    ext_a = _to_int(getattr(cable, "extremo_A_id", None))
    ext_b = _to_int(getattr(cable, "extremo_B_id", None))
    elem_int = _to_int(elem_id)
    poste_int = _to_int(poste_id)

    if elem_int is not None and (ext_a == elem_int or ext_b == elem_int):
        return None, None
    if not ids_ruta or not poste_int or poste_int not in ids_ruta:
        return None, None

    pos = ids_ruta.index(poste_int)
    es_primero = pos == 0
    es_ultimo = pos == len(ids_ruta) - 1

    if es_primero and ext_a in (None, poste_int):
        return ACCION_ASIGNAR, "A"
    if es_ultimo and ext_b in (None, poste_int):
        return ACCION_ASIGNAR, "B"
    if poste_int and (ext_a == poste_int or ext_b == poste_int):
        return None, None
    return ACCION_DIVIDIR, None


def distancia_haversine_m(p1: Tuple[float, float], p2: Tuple[float, float]) -> float:
    """Calcula la distancia geodésica entre dos puntos [lon, lat] en metros."""
    rad = math.pi / 180.0
    radio = 6371000.0
    lon1, lat1 = p1[0], p1[1]
    lon2, lat2 = p2[0], p2[1]
    dlat = (lat2 - lat1) * rad
    dlon = (lon2 - lon1) * rad
    a = (math.sin(dlat / 2) ** 2
         + math.cos(lat1 * rad) * math.cos(lat2 * rad) * math.sin(dlon / 2) ** 2)
    return radio * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def calcular_evento_otdr(
    coords: List[List[float]],
    distancia_m: float,
    direccion: str = "adelante",
    atenuacion_db_km: float = 0.35,
) -> dict:
    """
    Calcula la posición exacta [lon, lat], atenuación acumulada y segmento de un
    evento reflectométrico (OTDR) a una distancia dada a lo largo de un cable.
    """
    if not coords or len(coords) < 2:
        return {"error": "coordenadas_insuficientes"}

    ruta = [c for c in coords if isinstance(c, (list, tuple)) and len(c) >= 2]
    if len(ruta) < 2:
        return {"error": "coordenadas_invalidas"}

    if str(direccion).lower() in ("atras", "b", "izquierda", "left"):
        ruta = list(reversed(ruta))

    seg_dists = []
    total_m = 0.0
    for i in range(1, len(ruta)):
        d = distancia_haversine_m(ruta[i - 1], ruta[i])
        seg_dists.append(d)
        total_m += d

    dist_obj = max(0.0, float(distancia_m))
    acumulado = 0.0
    coord_falla = ruta[-1]
    seg_idx = len(ruta) - 2
    excede = dist_obj > total_m

    if not excede:
        for i, seg_len in enumerate(seg_dists):
            if acumulado + seg_len >= dist_obj:
                seg_idx = i
                dist_en_seg = dist_obj - acumulado
                ratio = (dist_en_seg / seg_len) if seg_len > 0 else 0.0
                coord_falla = [
                    round(ruta[i][0] + ratio * (ruta[i + 1][0] - ruta[i][0]), 7),
                    round(ruta[i][1] + ratio * (ruta[i + 1][1] - ruta[i][1]), 7),
                ]
                break
            acumulado += seg_len

    att_teorica = round((dist_obj / 1000.0) * float(atenuacion_db_km), 2)

    return {
        "coordenadas": coord_falla,
        "distancia_m": dist_obj,
        "longitud_total_m": round(total_m, 2),
        "excede_longitud": excede,
        "atenuacion_estimada_db": att_teorica,
        "segmento_indice": seg_idx,
    }

