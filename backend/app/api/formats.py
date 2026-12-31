"""Router de conversión de formatos - Soporta KML, KMZ, GPX, CSV, GeoJSON, WKT"""
import os
import tempfile
import shutil
import csv
import zipfile
import xml.etree.ElementTree as ET
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from fastapi.responses import JSONResponse
from shapely.geometry import Point, LineString, Polygon, mapping, shape
from shapely.wkt import loads as wkt_loads
import json
import io
import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.auth import usuario_actual
from app.tenant import proyecto_del_tenant
import app.models.ftth_models as fisicos
import app.models.ftth_logica as logica

router = APIRouter()

SUPPORTED_FORMATS = ["kml", "kmz", "gpx", "csv", "geojson", "json", "wkt"]

def detect_format(filename: str) -> str:
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    if ext == "kmz": return "kmz"
    if ext == "kml": return "kml"
    if ext == "gpx": return "gpx"
    if ext == "csv": return "csv"
    if ext in ["geojson", "json"]: return "geojson"
    if ext == "wkt": return "wkt"
    return ext

def parse_kml(content: str) -> dict:
    """Parsear KML a GeoJSON"""
    root = ET.fromstring(content)
    ns = {'kml': 'http://www.opengis.net/kml/2.2'}
    features = []
    placemarks = root.findall('.//kml:Placemark', ns)
    for pm in placemarks:
        name_elem = pm.find('kml:name', ns)
        name = name_elem.text if name_elem is not None else "Sin nombre"
        desc_elem = pm.find('kml:description', ns)
        description = desc_elem.text if desc_elem is not None else ""
        
        point_elem = pm.find('.//kml:Point/kml:coordinates', ns)
        if point_elem is not None and point_elem.text:
            coords = point_elem.text.strip().split(',')
            if len(coords) >= 2:
                lon, lat = float(coords[0]), float(coords[1])
                features.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]}, "properties": {"name": name, "description": description}})
                continue
        
        line_elem = pm.find('.//kml:LineString/kml:coordinates', ns)
        if line_elem is not None and line_elem.text:
            coord_pairs = line_elem.text.strip().split()
            coords = []
            for pair in coord_pairs:
                parts = pair.split(',')
                if len(parts) >= 2:
                    coords.append([float(parts[0]), float(parts[1])])
            if coords:
                features.append({"type": "Feature", "geometry": {"type": "LineString", "coordinates": coords}, "properties": {"name": name, "description": description}})
                continue
        
        poly_elem = pm.find('.//kml:Polygon/kml:outerBoundaryIs/kml:LinearRing/kml:coordinates', ns)
        if poly_elem is not None and poly_elem.text:
            coord_pairs = poly_elem.text.strip().split()
            coords = []
            for pair in coord_pairs:
                parts = pair.split(',')
                if len(parts) >= 2:
                    coords.append([float(parts[0]), float(parts[1])])
            if coords:
                features.append({"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [coords]}, "properties": {"name": name, "description": description}})
    
    return {"type": "FeatureCollection", "features": features}

def parse_gpx(content: str) -> dict:
    """Parsear GPX a GeoJSON"""
    root = ET.fromstring(content)
    ns = {'gpx': 'http://www.topografix.com/GPX/1/1'}
    features = []
    
    for wpt in root.findall('gpx:wpt', ns):
        lat = float(wpt.get('lat', 0))
        lon = float(wpt.get('lon', 0))
        name_elem = wpt.find('gpx:name', ns)
        name = name_elem.text if name_elem is not None else "Waypoint"
        features.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]}, "properties": {"name": name, "type": "waypoint"}})
    
    for trk in root.findall('gpx:trk', ns):
        name_elem = trk.find('gpx:name', ns)
        name = name_elem.text if name_elem is not None else "Track"
        for trkseg in trk.findall('gpx:trkseg', ns):
            coords = []
            for trkpt in trkseg.findall('gpx:trkpt', ns):
                lat = float(trkpt.get('lat', 0))
                lon = float(trkpt.get('lon', 0))
                coords.append([lon, lat])
            if coords:
                features.append({"type": "Feature", "geometry": {"type": "LineString", "coordinates": coords}, "properties": {"name": name, "type": "track"}})
    
    for rte in root.findall('gpx:rte', ns):
        name_elem = rte.find('gpx:name', ns)
        name = name_elem.text if name_elem is not None else "Route"
        coords = []
        for rtept in rte.findall('gpx:rtept', ns):
            lat = float(rtept.get('lat', 0))
            lon = float(rtept.get('lon', 0))
            coords.append([lon, lat])
        if coords:
            features.append({"type": "Feature", "geometry": {"type": "LineString", "coordinates": coords}, "properties": {"name": name, "type": "route"}})
    
    return {"type": "FeatureCollection", "features": features}

def _parse_csv_coord(raw: Any, campo: str) -> Optional[float]:
    if raw is None or not str(raw).strip():
        return None
    try:
        return float(raw)
    except (ValueError, TypeError) as exc:
        logger.warning("Coordenada CSV inválida para '%s' (%r): %s", campo, raw, exc)
        return None


def parse_csv(content: str) -> dict:
    """Parsear CSV a GeoJSON.

    Si detecta columnas de latitud/longitud, crea puntos. Si no, conserva las
    filas con `geometry=None` para que la UI pueda mapear columnas manualmente.
    """
    reader = csv.DictReader(content.splitlines())
    features = []
    for row in reader:
        lat = None
        lon = None
        for key in row.keys():
            key_lower = (key or "").lower().strip()
            if key_lower in ['lat', 'latitude', 'y']:
                val = _parse_csv_coord(row[key], key)
                if val is not None:
                    lat = val
            elif key_lower in ['lon', 'lng', 'longitude', 'x']:
                val = _parse_csv_coord(row[key], key)
                if val is not None:
                    lon = val
        geometry = None
        if lat is not None and lon is not None:
            geometry = {"type": "Point", "coordinates": [lon, lat]}
        features.append({"type": "Feature", "geometry": geometry, "properties": row})
    return {"type": "FeatureCollection", "features": features}

def parse_wkt(content: str) -> dict:
    """Parsear WKT a GeoJSON"""
    features = []
    lines = content.strip().split('\n')
    for i, line in enumerate(lines):
        line = line.strip()
        if not line: continue
        try:
            geom = wkt_loads(line)
            features.append({"type": "Feature", "geometry": mapping(geom), "properties": {"id": i, "wkt": line[:100]}})
        except Exception as exc:
            logger.warning("WKT inválido en línea %d (%r): %s", i, line[:100], exc)
    return {"type": "FeatureCollection", "features": features}

@router.post("/import")
async def import_format(file: UploadFile = File(...)):
    """Importar archivo y convertir a GeoJSON"""
    filename = file.filename or "data"
    fmt = detect_format(filename)
    if fmt not in SUPPORTED_FORMATS:
        raise HTTPException(status_code=400, detail=f"Formato no soportado: {fmt}")
    
    temp_dir = tempfile.mkdtemp()
    temp_path = os.path.join(temp_dir, filename)
    try:
        content = await file.read()
        if fmt == "kmz":
            with open(temp_path, "wb") as f:
                f.write(content)
            with zipfile.ZipFile(temp_path, 'r') as zf:
                kml_files = [n for n in zf.namelist() if n.lower().endswith('.kml')]
                if kml_files:
                    kml_content = zf.read(kml_files[0]).decode('utf-8')
                    geojson = parse_kml(kml_content)
                else:
                    raise HTTPException(status_code=400, detail="No se encontró KML en el KMZ")
        else:
            text_content = content.decode('utf-8')
            if fmt == "kml": geojson = parse_kml(text_content)
            elif fmt == "gpx": geojson = parse_gpx(text_content)
            elif fmt == "csv": geojson = parse_csv(text_content)
            elif fmt == "geojson": geojson = json.loads(text_content)
            elif fmt == "wkt": geojson = parse_wkt(text_content)
            else: raise HTTPException(status_code=400, detail="Formato no soportado")
        
        return JSONResponse({
            "success": True,
            "format": fmt,
            "features": len(geojson.get("features", [])),
            "geometry_types": list(set(f.get("geometry", {}).get("type") for f in geojson.get("features", []) if f.get("geometry"))),
            "geojson": geojson
        })
    except HTTPException: raise
    except Exception as e: raise HTTPException(status_code=500, detail=f"Error procesando: {str(e)}")
    finally: shutil.rmtree(temp_dir, ignore_errors=True)


# ── Importación persistente ────────────────────────────────────────────────
# A diferencia de /import (que solo convierte a GeoJSON para una capa temporal),
# este endpoint crea elementos reales en el proyecto con la misma autoridad que
# la API de elementos: tipos válidos, numeración y geometría.

CATEGORIAS_PUNTO = {"poste", "cajanap", "manga", "armario"}
CATEGORIAS_LINEA = {"ducto", "cables"}


class ImportarRedRequest(BaseModel):
    proyecto_id: int
    tipo_id: int
    categoria: str
    features: List[Dict[str, Any]]
    deduplicar: bool = True


def _clave_punto(lat: float, lon: float) -> tuple:
    return (round(float(lat), 6), round(float(lon), 6))


def _clave_linea(coords: List[List[float]]) -> tuple:
    return (
        round(float(coords[0][1]), 6), round(float(coords[0][0]), 6),
        round(float(coords[-1][1]), 6), round(float(coords[-1][0]), 6),
    )


def _props_importadas(props_raw: Dict[str, Any]) -> Dict[str, Any]:
    """Copia propiedades escalares del archivo y normaliza name→nombre."""
    props: Dict[str, Any] = {}
    for clave, valor in (props_raw or {}).items():
        if clave in ("name", "nombre"):
            continue
        if valor is None or isinstance(valor, (str, int, float, bool)):
            props[str(clave)] = valor
    nombre = str((props_raw or {}).get("name") or (props_raw or {}).get("nombre") or "").strip()
    if nombre:
        props["nombre"] = nombre
    return props


@router.post("/importar-red", summary="Importar geometrías y guardarlas en la red")
def importar_red(datos: ImportarRedRequest, db: Session = Depends(get_db),
                 usuario=Depends(usuario_actual)) -> Dict[str, Any]:
    proyecto_del_tenant(db, datos.proyecto_id, usuario)
    categoria = (datos.categoria or "").strip().lower()
    permiso = CATEGORIAS_PUNTO | CATEGORIAS_LINEA
    if categoria not in permiso:
        raise HTTPException(
            status_code=400,
            detail=f"Categoría no importable: {categoria}. Válidas: {sorted(permiso)}",
        )

    tipo = (
        db.query(fisicos.FtthTipo)
        .filter(fisicos.FtthTipo.id == datos.tipo_id,
                fisicos.FtthTipo.proyecto_id == datos.proyecto_id)
        .first()
    )
    if not tipo:
        raise HTTPException(status_code=400, detail="El tipo no existe en este proyecto.")
    if (tipo.categoria or "").strip().lower() != categoria:
        raise HTTPException(
            status_code=400,
            detail=f"El tipo {datos.tipo_id} es '{tipo.categoria}', no '{categoria}'.",
        )

    existentes = (
        db.query(fisicos.FtthElemento)
        .filter(fisicos.FtthElemento.proyecto_id == datos.proyecto_id,
                fisicos.FtthElemento.categoria == categoria)
        .all()
    )
    puntos_usados = set()
    lineas_usadas = set()
    nombres_usados = set()
    for el in existentes:
        if el.lat is not None and el.lon is not None:
            puntos_usados.add(_clave_punto(el.lat, el.lon))
        coords = el.coords_json
        if isinstance(coords, list) and len(coords) >= 2:
            try:
                lineas_usadas.add(_clave_linea(coords))
            except (TypeError, ValueError, IndexError):
                pass
        inst = el.propiedades_instancia or {}
        nombre = str(inst.get("nombre") or "").strip().lower()
        if nombre:
            nombres_usados.add(nombre)

    creados_ids: List[int] = []
    omitidos = 0
    errores: List[Dict[str, Any]] = []

    for indice, feature in enumerate(datos.features or []):
        try:
            geom = (feature or {}).get("geometry") or {}
            tipo_geom = str(geom.get("type") or "").strip().lower()
            props_raw = (feature or {}).get("properties") or {}
            props = _props_importadas(props_raw)
            nombre = str(props.get("nombre") or "").strip().lower()

            if tipo_geom == "point":
                if categoria not in CATEGORIAS_PUNTO:
                    raise ValueError(f"'{categoria}' no admite puntos")
                coords = geom.get("coordinates") or []
                if len(coords) < 2:
                    raise ValueError("Point sin coordenadas")
                lon, lat = float(coords[0]), float(coords[1])
                clave = _clave_punto(lat, lon)
                if datos.deduplicar and (clave in puntos_usados or (nombre and nombre in nombres_usados)):
                    omitidos += 1
                    continue
                nuevo = logica.crear_elemento_en_db(
                    db,
                    proyecto_id=datos.proyecto_id,
                    tipo_id=datos.tipo_id,
                    categoria=categoria,
                    lat=lat,
                    lon=lon,
                    coords_json=None,
                    poste_ref_id=None,
                    propiedades_instancia=props,
                    commit=True,
                )
                creados_ids.append(int(nuevo.id))
                puntos_usados.add(clave)
                if nombre:
                    nombres_usados.add(nombre)

            elif tipo_geom == "linestring":
                if categoria not in CATEGORIAS_LINEA:
                    raise ValueError(f"'{categoria}' no admite líneas")
                coords = geom.get("coordinates") or []
                pares = []
                for par in coords:
                    if isinstance(par, (list, tuple)) and len(par) >= 2:
                        pares.append([float(par[0]), float(par[1])])
                if len(pares) < 2:
                    raise ValueError("LineString con menos de 2 puntos")
                clave = _clave_linea(pares)
                if datos.deduplicar and (clave in lineas_usadas or (nombre and nombre in nombres_usados)):
                    omitidos += 1
                    continue
                nuevo = logica.crear_elemento_en_db(
                    db,
                    proyecto_id=datos.proyecto_id,
                    tipo_id=datos.tipo_id,
                    categoria=categoria,
                    lat=pares[0][1],
                    lon=pares[0][0],
                    coords_json=pares,
                    poste_ref_id=None,
                    propiedades_instancia=props,
                    commit=True,
                )
                creados_ids.append(int(nuevo.id))
                lineas_usadas.add(clave)
                if nombre:
                    nombres_usados.add(nombre)
            else:
                raise ValueError(f"Geometría no soportada: {tipo_geom or 'sin tipo'}")
        except Exception as exc:  # una fila mala no aborta toda la importación
            db.rollback()
            errores.append({"indice": indice, "error": str(exc)})

    return {
        "total": len(datos.features or []),
        "creados": len(creados_ids),
        "omitidos": omitidos,
        "errores": errores[:50],
        "creados_ids": creados_ids,
    }


@router.post("/export/{format}")
async def export_format(data: dict, format: str):
    """Exportar datos a formato específico"""
    if format not in SUPPORTED_FORMATS:
        raise HTTPException(status_code=400, detail=f"Formato no soportado: {format}")
    try:
        features = data.get("features", [])
        if format == "geojson":
            return JSONResponse({"type": "FeatureCollection", "features": features})
        elif format == "kml":
            kml_parts = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2">', '<Document>']
            for feat in features:
                props = feat.get("properties", {})
                name = props.get("name", "Feature")
                geom = feat.get("geometry", {})
                geom_type = geom.get("type", "")
                coords = geom.get("coordinates", [])
                kml_parts.append('<Placemark>')
                kml_parts.append(f'<name>{name}</name>')
                if geom_type == "Point" and len(coords) >= 2:
                    kml_parts.append(f'<Point><coordinates>{coords[0]},{coords[1]}</coordinates></Point>')
                elif geom_type == "LineString":
                    coord_str = " ".join([f"{c[0]},{c[1]}" for c in coords])
                    kml_parts.append(f'<LineString><coordinates>{coord_str}</coordinates></LineString>')
                elif geom_type == "Polygon":
                    rings = coords[0] if coords else []
                    coord_str = " ".join([f"{c[0]},{c[1]}" for c in rings])
                    kml_parts.append(f'<Polygon><outerBoundaryIs><LinearRing><coordinates>{coord_str}</coordinates></LinearRing></outerBoundaryIs></Polygon>')
                kml_parts.append('</Placemark>')
            kml_parts.append('</Document>')
            kml_parts.append('</kml>')
            return JSONResponse({"format": "kml", "content": "\n".join(kml_parts)})
        elif format == "csv":
            rows = []
            for feat in features:
                props = feat.get("properties", {})
                geom = feat.get("geometry", {})
                coords = geom.get("coordinates", [])
                row = props.copy()
                if geom.get("type") == "Point" and len(coords) >= 2:
                    row["lon"] = coords[0]
                    row["lat"] = coords[1]
                rows.append(row)
            if rows:
                output = io.StringIO()
                writer = csv.DictWriter(output, fieldnames=rows[0].keys())
                writer.writeheader()
                writer.writerows(rows)
                content = output.getvalue()
            else:
                content = ""
            return JSONResponse({"format": "csv", "content": content})
        elif format == "wkt":
            wkt_lines = []
            for feat in features:
                geom = feat.get("geometry", {})
                if geom:
                    try:
                        s = shape(geom)
                        wkt_lines.append(s.wkt)
                    except Exception as exc:
                        logger.warning("Geometría inválida al exportar a WKT: %s", exc)
            return JSONResponse({"format": "wkt", "content": "\n".join(wkt_lines)})
        else:
            raise HTTPException(status_code=400, detail="Formato no implementado")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error exportando: {str(e)}")

@router.get("/formats")
async def list_formats():
    return {"supported": SUPPORTED_FORMATS}

