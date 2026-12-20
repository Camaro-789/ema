"""Filtros espaciales y paginación para consultas de elementos.

En PostgreSQL con PostGIS se usa ``ST_Intersects`` sobre la columna ``geom``
(migración 0021, con índice GiST). En SQLite u otros motores se aplica un
fallback en memoria con la misma semántica de intersección caja/punto/línea,
suficiente para desarrollo y pruebas.
"""
from __future__ import annotations

import json
import math
from typing import Any, Iterable, Optional, Sequence, Tuple

from sqlalchemy import func, literal_column
from sqlalchemy.orm import Session

BBox = Tuple[float, float, float, float]


def parse_bbox(raw: Optional[str]) -> Optional[BBox]:
    """Valida ``min_lon,min_lat,max_lon,max_lat`` y devuelve la tupla."""
    if raw is None:
        return None
    texto = str(raw).strip()
    if not texto:
        return None
    partes = [p.strip() for p in texto.split(",")]
    if len(partes) != 4:
        raise ValueError("bbox debe tener 4 valores: min_lon,min_lat,max_lon,max_lat.")
    try:
        nums = [float(p) for p in partes]
    except (TypeError, ValueError):
        raise ValueError("bbox contiene valores no numéricos.")
    if not all(math.isfinite(n) for n in nums):
        raise ValueError("bbox contiene valores no finitos.")
    min_lon, min_lat, max_lon, max_lat = nums
    if min_lon > max_lon or min_lat > max_lat:
        raise ValueError("bbox inválido: min_lon/min_lat deben ser <= max_lon/max_lat.")
    if not (-180 <= min_lon <= 180 and -180 <= max_lon <= 180):
        raise ValueError("bbox inválido: longitud fuera de [-180, 180].")
    if not (-90 <= min_lat <= 90 and -90 <= max_lat <= 90):
        raise ValueError("bbox inválido: latitud fuera de [-90, 90].")
    return (min_lon, min_lat, max_lon, max_lat)


def bbox_contiene(bbox: Sequence[float], lon: Any, lat: Any) -> bool:
    try:
        x = float(lon)
        y = float(lat)
    except (TypeError, ValueError):
        return False
    if not (math.isfinite(x) and math.isfinite(y)):
        return False
    return bbox[0] <= x <= bbox[2] and bbox[1] <= y <= bbox[3]


def _segmento_intersecta_rect(
    p1: Sequence[float], p2: Sequence[float], bbox: Sequence[float]
) -> bool:
    """Liang-Barsky: ¿el segmento p1-p2 intersecta el rectángulo bbox?"""
    x1, y1 = float(p1[0]), float(p1[1])
    x2, y2 = float(p2[0]), float(p2[1])
    min_x, min_y, max_x, max_y = bbox
    if bbox_contiene(bbox, x1, y1) or bbox_contiene(bbox, x2, y2):
        return True
    dx = x2 - x1
    dy = y2 - y1
    p = (-dx, dx, -dy, dy)
    q = (x1 - min_x, max_x - x1, y1 - min_y, max_y - y1)
    u0, u1 = 0.0, 1.0
    for pi, qi in zip(p, q):
        if pi == 0:
            if qi < 0:
                return False
            continue
        t = qi / pi
        if pi < 0:
            if t > u1:
                return False
            if t > u0:
                u0 = t
        else:
            if t < u0:
                return False
            if t < u1:
                u1 = t
    return u0 <= u1


def _punto_valido(pt: Any) -> bool:
    return (
        isinstance(pt, (list, tuple))
        and len(pt) >= 2
        and all(isinstance(v, (int, float)) and math.isfinite(float(v)) for v in pt[:2])
    )


def _coords_lista(raw: Any) -> list:
    if raw is None:
        return []
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except (TypeError, ValueError):
            return []
    return raw if isinstance(raw, list) else []


def geometria_intersecta_bbox(coords: Any, bbox: Sequence[float], es_lineal: bool = True) -> bool:
    """Intersección caja/geometría para listas de coordenadas [lon, lat]."""
    puntos = _coords_lista(coords)
    if not puntos:
        return False
    # Lista de puntos: [[lon,lat], ...]
    if _punto_valido(puntos[0]):
        validos = [p for p in puntos if _punto_valido(p)]
        if not validos:
            return False
        if any(bbox_contiene(bbox, p[0], p[1]) for p in validos):
            return True
        if es_lineal or len(validos) > 1:
            return any(
                _segmento_intersecta_rect(validos[i - 1], validos[i], bbox)
                for i in range(1, len(validos))
            )
        return False
    # Lista de líneas (MultiLineString / anillos)
    for parte in puntos:
        if geometria_intersecta_bbox(parte, bbox, es_lineal=True):
            return True
    return False


def elemento_intersecta_bbox(elemento: Any, bbox: Sequence[float]) -> bool:
    """Evalúa un ``FtthElemento`` (o dict con sus campos) contra un bbox."""
    if elemento is None:
        return False
    get = elemento.get if isinstance(elemento, dict) else lambda k, d=None: getattr(elemento, k, d)
    categoria = str(get("categoria", "") or "").strip().lower()
    es_lineal = categoria in ("cables", "ducto")
    coords = get("coords_json", None)
    if coords is not None:
        if geometria_intersecta_bbox(coords, bbox, es_lineal=es_lineal):
            return True
    return bbox_contiene(bbox, get("lon", None), get("lat", None))


def es_postgis(db: Session) -> bool:
    """True solo en PostgreSQL con la extensión PostGIS instalada."""
    try:
        bind = db.get_bind()
    except Exception:
        return False
    if bind is None or getattr(bind.dialect, "name", "") != "postgresql":
        return False
    try:
        from sqlalchemy import text

        with bind.connect() as conexion:
            return bool(
                conexion.execute(
                    text("SELECT 1 FROM pg_extension WHERE extname = 'postgis'")
                ).first()
            )
    except Exception:
        return False


def aplicar_filtro_bbox_postgis(consulta, bbox: Sequence[float]):
    """Añade ``ST_Intersects(geom, ST_MakeEnvelope(...))`` a una consulta."""
    min_lon, min_lat, max_lon, max_lat = bbox
    sobre = func.ST_SetSRID(
        func.ST_MakeEnvelope(min_lon, min_lat, max_lon, max_lat), 4326
    )
    return consulta.filter(
        func.ST_Intersects(literal_column("ftth_elementos.geom"), sobre)
    )


def paginar_lista(elementos: Iterable[Any], limite: Optional[int], offset: int):
    lista = list(elementos)
    total = len(lista)
    ini = max(0, int(offset or 0))
    if limite is None:
        return lista[ini:], total
    return lista[ini:ini + int(limite)], total
