"""Exportación real de la red del proyecto (depuración funcional).

No es un módulo de reportes: es el endpoint que necesita el botón
“Exportar red” del mapa. Devuelve los elementos reales de la base.
"""
from __future__ import annotations

import csv
import io
import json
import zipfile
from xml.sax.saxutils import escape as xml_escape

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.api.ftth_elementos import feature_from_elemento
from app.auth import usuario_actual
from app.database import get_db
from app.models.ftth_models import FtthElemento, FtthTipo
from app.tenant import proyecto_del_tenant

router = APIRouter(prefix="/api/export", tags=["export"])


def _features(db: Session, proyecto_id: int) -> list[dict]:
    elementos = (
        db.query(FtthElemento)
        .filter(FtthElemento.proyecto_id == proyecto_id)
        .order_by(FtthElemento.id.asc())
        .all()
    )
    tipos = {
        t.id: t
        for t in db.query(FtthTipo).filter(FtthTipo.proyecto_id == proyecto_id).all()
    }
    return [feature_from_elemento(el, tipos.get(el.tipo_id)) for el in elementos]


def _kml(features: list[dict]) -> str:
    partes = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>',
    ]
    for feat in features:
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        nombre = props.get("numero") or props.get("tipo_nombre") or props.get("categoria") or "Elemento"
        partes.append("<Placemark>")
        partes.append(f"<name>{xml_escape(str(nombre))}</name>")
        partes.append(
            "<description>"
            + xml_escape(f"{props.get('categoria', '')} · {props.get('tipo_nombre', '')}")
            + "</description>"
        )
        if geom.get("type") == "Point" and len(coords) >= 2:
            partes.append(f"<Point><coordinates>{coords[0]},{coords[1]},0</coordinates></Point>")
        elif geom.get("type") == "LineString" and coords:
            linea = " ".join(f"{c[0]},{c[1]},0" for c in coords if len(c) >= 2)
            partes.append(f"<LineString><coordinates>{linea}</coordinates></LineString>")
        partes.append("</Placemark>")
    partes.append("</Document></kml>")
    return "\n".join(partes)


def _csv(features: list[dict]) -> str:
    filas = []
    for feat in features:
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        fila = {
            "id": props.get("id"),
            "categoria": props.get("categoria"),
            "tipo": props.get("tipo_nombre"),
            "numero": props.get("numero"),
            "estado": props.get("estado_label") or ("implantado" if props.get("implantado") else "no_implantado"),
        }
        if geom.get("type") == "Point" and len(coords) >= 2:
            fila["lon"] = coords[0]
            fila["lat"] = coords[1]
        filas.append(fila)
    if not filas:
        return ""
    salida = io.StringIO()
    writer = csv.DictWriter(salida, fieldnames=list(filas[0].keys()))
    writer.writeheader()
    writer.writerows(filas)
    return salida.getvalue()


def _kmz(kml: str) -> bytes:
    """Empaqueta el KML como KMZ (ZIP con doc.kml) para Google Earth."""
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as paquete:
        paquete.writestr("doc.kml", kml.encode("utf-8"))
    return buffer.getvalue()


def _archivo(contenido: str | bytes, media_type: str, nombre: str) -> Response:
    return Response(
        content=contenido,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )


@router.get("/red", summary="Exportar la red real del proyecto")
def exportar_red(
    proyecto_id: int,
    formato: str = Query(default="geojson"),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    proyecto_del_tenant(db, proyecto_id, usuario)
    formato = (formato or "geojson").strip().lower()
    features = _features(db, proyecto_id)
    if formato == "geojson":
        return _archivo(
            json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False),
            "application/geo+json",
            f"red_{proyecto_id}.geojson",
        )
    if formato == "kml":
        return _archivo(_kml(features), "application/vnd.google-earth.kml+xml", f"red_{proyecto_id}.kml")
    if formato == "kmz":
        return _archivo(
            _kmz(_kml(features)),
            "application/vnd.google-earth.kmz",
            f"red_{proyecto_id}.kmz",
        )
    if formato == "csv":
        return _archivo(_csv(features), "text/csv", f"red_{proyecto_id}.csv")
    raise HTTPException(status_code=400, detail="Formato no soportado. Usa geojson, kml, kmz o csv.")
