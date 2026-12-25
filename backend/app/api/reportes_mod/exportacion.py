"""Endpoints de exportación GeoJSON/KML/CSV/XLSX de red, clientes y ocupación."""
from __future__ import annotations

import csv
import io
import math
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Optional
from xml.sax.saxutils import escape as xml_escape

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.ftth_elementos import feature_from_elemento
from app.api.ftth_validacion import validacion_red as _validacion_red
from app.database import get_db
from app.domain import estados as estados_dominio
from app.auth import usuario_actual
from app.models.crm import Cliente, ClientePuerto, Contrato, Ont
from app.models.ftth_logica import FtthDispositivo, FtthPuerto
from app.models.ftth_models import FtthElemento, FtthTipo
from app.models.reportes import ReporteProgramado
from app.database import SessionLocal
from app.tenant import proyecto_del_tenant


from app.api.reportes_mod.metricas import (
    CATEGORIAS_CTO,
    _longitud_cable_m,
    _nombre_elemento,
    _porcentaje,
    _puertos_proyecto,
    ocupacion,
    proyecto_permitido,
)

router = APIRouter(prefix="/api/reportes", tags=["reportes"])

def _features_red(db: Session, proyecto_id: int) -> list[dict]:
    elementos = (
        db.query(FtthElemento)
        .filter(FtthElemento.proyecto_id == proyecto_id)
        .order_by(FtthElemento.id.asc())
        .all()
    )
    tipos = {
        t.id: t for t in db.query(FtthTipo).filter(FtthTipo.proyecto_id == proyecto_id).all()
    }
    return [feature_from_elemento(el, tipos.get(el.tipo_id)) for el in elementos]


def _kml_de_features(features: list[dict]) -> str:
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


def _csv_de_filas(filas: list[dict]) -> str:
    if not filas:
        return ""
    salida = io.StringIO()
    writer = csv.DictWriter(salida, fieldnames=list(filas[0].keys()))
    writer.writeheader()
    writer.writerows(filas)
    return salida.getvalue()


def _respuesta_archivo(contenido: str, media_type: str, nombre: str) -> Response:
    return Response(
        content=contenido,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )


def _respuesta_binaria(contenido: bytes, media_type: str, nombre: str) -> Response:
    return Response(
        content=contenido,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )


def _xlsx_de_filas(filas: list[dict], hoja: str = "Datos") -> bytes:
    """Genera un XLSX real con xlsxwriter (sin depender de Excel instalado)."""
    import xlsxwriter

    salida = io.BytesIO()
    libro = xlsxwriter.Workbook(salida, {"in_memory": True})
    hoja_excel = libro.add_worksheet((hoja or "Datos")[:31])
    formato_cab = libro.add_format({"bold": True, "bg_color": "#0f172a", "font_color": "#ffffff"})
    if filas:
        columnas = list(filas[0].keys())
        for c, nombre in enumerate(columnas):
            hoja_excel.write(0, c, str(nombre), formato_cab)
            hoja_excel.set_column(c, c, max(12, min(40, len(str(nombre)) + 4)))
        for f, fila in enumerate(filas, start=1):
            for c, nombre in enumerate(columnas):
                valor = fila.get(nombre)
                if valor is None:
                    valor = ""
                if isinstance(valor, (int, float)) and not isinstance(valor, bool):
                    hoja_excel.write_number(f, c, float(valor))
                else:
                    hoja_excel.write(f, c, str(valor))
    else:
        hoja_excel.write(0, 0, "Sin datos")
    libro.close()
    return salida.getvalue()


@router.get("/export/red", summary="Exportar la red real del proyecto")
def exportar_red(
    proyecto_id: int,
    formato: str = Query(default="geojson"),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
    _proyecto=Depends(proyecto_permitido),
):
    formato = (formato or "geojson").strip().lower()
    features = _features_red(db, proyecto_id)
    if formato == "geojson":
        import json
        contenido = json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False)
        return _respuesta_archivo(contenido, "application/geo+json", f"red_{proyecto_id}.geojson")
    if formato == "kml":
        return _respuesta_archivo(_kml_de_features(features), "application/vnd.google-earth.kml+xml",
                                  f"red_{proyecto_id}.kml")
    if formato in ("csv", "xlsx"):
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
        if formato == "xlsx":
            return _respuesta_binaria(
                _xlsx_de_filas(filas, "Red"),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                f"red_{proyecto_id}.xlsx",
            )
        return _respuesta_archivo(_csv_de_filas(filas), "text/csv", f"red_{proyecto_id}.csv")
    raise HTTPException(status_code=400, detail="Formato no soportado. Usa geojson, kml, csv o xlsx.")


@router.get("/export/clientes", summary="Exportar clientes del proyecto")
def exportar_clientes(
    proyecto_id: int,
    formato: str = Query(default="csv"),
    db: Session = Depends(get_db),
    _proyecto=Depends(proyecto_permitido),
):
    formato = (formato or "csv").strip().lower()
    clientes = (
        db.query(Cliente)
        .filter(Cliente.proyecto_id == proyecto_id)
        .order_by(Cliente.nombre.asc())
        .all()
    )
    filas = []
    for c in clientes:
        asignacion = (
            db.query(ClientePuerto)
            .filter(
                ClientePuerto.cliente_id == c.id,
                ClientePuerto.estado.in_(("activa", "reservada")),
            )
            .first()
        )
        red = estados_dominio.estado_red_cliente(
            getattr(c, "implantado", True), getattr(c, "certificado", False)
        )
        filas.append({
            "codigo": c.codigo,
            "nombre": c.nombre,
            "documento": c.documento,
            "telefono": c.telefono,
            "email": c.email,
            "direccion": c.direccion,
            "estado": c.estado,
            "implantado": red["implantado"],
            "certificado": red["certificado"],
            "estado_red": red["estado_red_label"],
            "estado_conexion": int(getattr(c, "estado_conexion", 0) or 0),
            "lat": c.lat,
            "lon": c.lon,
            "cto_id": asignacion.elemento_id if asignacion else None,
            "puerto_id": asignacion.puerto_id if asignacion else None,
            "estado_puerto": asignacion.estado if asignacion else None,
        })
    if formato == "csv":
        return _respuesta_archivo(_csv_de_filas(filas), "text/csv", f"clientes_{proyecto_id}.csv")
    if formato == "xlsx":
        return _respuesta_binaria(
            _xlsx_de_filas(filas, "Clientes"),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            f"clientes_{proyecto_id}.xlsx",
        )
    if formato == "geojson":
        import json
        features = []
        for c, fila in zip(clientes, filas):
            if c.lat is None or c.lon is None:
                continue
            features.append({
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [c.lon, c.lat]},
                "properties": fila,
            })
        contenido = json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False)
        return _respuesta_archivo(contenido, "application/geo+json", f"clientes_{proyecto_id}.geojson")
    raise HTTPException(status_code=400, detail="Formato no soportado. Usa csv o geojson.")


@router.get("/export/ocupacion", summary="Exportar ocupación por CTO")
def exportar_ocupacion(
    proyecto_id: int,
    formato: str = Query(default="csv"),
    db: Session = Depends(get_db),
    _proyecto=Depends(proyecto_permitido),
):
    formato = (formato or "csv").strip().lower()
    filas = ocupacion(proyecto_id, db)
    if formato == "xlsx":
        return _respuesta_binaria(
            _xlsx_de_filas(filas, "Ocupacion"),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            f"ocupacion_{proyecto_id}.xlsx",
        )
    return _respuesta_archivo(_csv_de_filas(filas), "text/csv", f"ocupacion_{proyecto_id}.csv")


