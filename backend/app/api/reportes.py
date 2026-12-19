"""Reportes y exportación real de la red (Fase 5).

Todo sale de la base de datos del proyecto, no de capas importadas:
- Resumen general.
- Ocupación por CTO/contenedor.
- Capacidad por splitter.
- Cobertura de clientes.
- Salud de red (reutiliza el validador de integridad).
- Exportación GeoJSON/KML/CSV/CSV de ocupación.

El PDF se genera en el frontend con la vista imprimible del navegador.
"""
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

router = APIRouter(prefix="/api/reportes", tags=["reportes"])

CATEGORIAS_CTO = ("cajanap", "armario", "manga", "splitter")


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radio = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return radio * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _longitud_cable_m(coords) -> float:
    if not isinstance(coords, list) or len(coords) < 2:
        return 0.0
    total = 0.0
    for i in range(1, len(coords)):
        try:
            lon1, lat1 = float(coords[i - 1][0]), float(coords[i - 1][1])
            lon2, lat2 = float(coords[i][0]), float(coords[i][1])
            total += _haversine_m(lat1, lon1, lat2, lon2)
        except (TypeError, ValueError, IndexError):
            continue
    return total


def _nombre_elemento(el: FtthElemento, tipo: Optional[FtthTipo] = None) -> str:
    inst = el.propiedades_instancia or {}
    nombre = inst.get("nombre") or inst.get("name")
    if nombre:
        return str(nombre)
    numero = inst.get("numero")
    base = getattr(tipo, "nombre_id", None) or (el.categoria or "elemento")
    return f"{base} #{numero or el.id}"


def _porcentaje(parte: int, total: int) -> float:
    if not total:
        return 0.0
    return round((parte * 100.0) / total, 1)


def _puertos_proyecto(db: Session, proyecto_id: int):
    return (
        db.query(FtthPuerto)
        .join(FtthElemento, FtthPuerto.elemento_id == FtthElemento.id)
        .filter(FtthElemento.proyecto_id == proyecto_id)
        .all()
    )


def proyecto_permitido(proyecto_id: int, db: Session = Depends(get_db),
                       usuario=Depends(usuario_actual)) -> None:
    proyecto_del_tenant(db, proyecto_id, usuario)


@router.get("/resumen", summary="Resumen general del proyecto")
def resumen(proyecto_id: int, db: Session = Depends(get_db),
            _proyecto=Depends(proyecto_permitido)):
    elementos = (
        db.query(FtthElemento.categoria, func.count(FtthElemento.id))
        .filter(FtthElemento.proyecto_id == proyecto_id)
        .group_by(FtthElemento.categoria)
        .all()
    )
    por_categoria = {categoria or "sin_categoria": int(total) for categoria, total in elementos}
    total_elementos = sum(por_categoria.values())

    clientes = (
        db.query(Cliente.estado, func.count(Cliente.id))
        .filter(Cliente.proyecto_id == proyecto_id)
        .group_by(Cliente.estado)
        .all()
    )
    clientes_por_estado = {estado or "sin_estado": int(total) for estado, total in clientes}
    total_clientes = sum(clientes_por_estado.values())

    contratos_activos = (
        db.query(func.count(Contrato.id))
        .join(Cliente, Contrato.cliente_id == Cliente.id)
        .filter(Cliente.proyecto_id == proyecto_id, Contrato.estado == "activo")
        .scalar()
    ) or 0
    onts = (
        db.query(func.count(Ont.id))
        .join(Cliente, Ont.cliente_id == Cliente.id)
        .filter(Cliente.proyecto_id == proyecto_id)
        .scalar()
    ) or 0

    puertos = _puertos_proyecto(db, proyecto_id)
    estados = Counter((p.estado or "libre") for p in puertos)
    total_puertos = len(puertos)
    libres = estados.get("libre", 0)
    ocupados = estados.get("ocupado", 0)
    reservados = estados.get("reservado", 0)

    cables = db.query(FtthElemento).filter(
        FtthElemento.proyecto_id == proyecto_id,
        FtthElemento.categoria == "cables",
    ).all()
    metros = sum(_longitud_cable_m(c.coords_json) for c in cables)

    salud = _validacion_red(proyecto_id, db)

    return {
        "proyecto_id": proyecto_id,
        "elementos": {
            "total": total_elementos,
            "por_categoria": por_categoria,
        },
        "clientes": {
            "total": total_clientes,
            "por_estado": clientes_por_estado,
            "contratos_activos": int(contratos_activos),
            "onts": int(onts),
        },
        "puertos": {
            "total": total_puertos,
            "libres": libres,
            "ocupados": ocupados,
            "reservados": reservados,
            "saturacion_pct": _porcentaje(ocupados + reservados, total_puertos),
        },
        "cables": {
            "total": len(cables),
            "metros": round(metros, 1),
            "km": round(metros / 1000.0, 2),
        },
        "salud": {
            "total": salud["total"],
            "errores": salud["errores"],
            "avisos": salud["avisos"],
        },
    }


@router.get("/ocupacion", summary="Ocupación de puertos por CTO/contenedor")
def ocupacion(proyecto_id: int, db: Session = Depends(get_db),
              _proyecto=Depends(proyecto_permitido)):
    elementos = (
        db.query(FtthElemento)
        .filter(
            FtthElemento.proyecto_id == proyecto_id,
            FtthElemento.categoria.in_(CATEGORIAS_CTO),
        )
        .order_by(FtthElemento.id.asc())
        .all()
    )
    tipos = {
        t.id: t
        for t in db.query(FtthTipo).filter(FtthTipo.proyecto_id == proyecto_id).all()
    }
    salida = []
    for el in elementos:
        puertos = (
            db.query(FtthPuerto)
            .filter(
                FtthPuerto.elemento_id == el.id,
                FtthPuerto.direccion.in_(("OUT", "BIDI")),
            )
            .all()
        )
        ids = [p.id for p in puertos]
        asignaciones = []
        if ids:
            asignaciones = db.query(ClientePuerto).filter(
                ClientePuerto.puerto_id.in_(ids),
                ClientePuerto.estado.in_(("activa", "reservada")),
            ).all()
        clientes = len({a.cliente_id for a in asignaciones})
        libres = sum(1 for p in puertos if p.estado == "libre")
        reservados = sum(1 for p in puertos if p.estado == "reservado")
        ocupados = len(puertos) - libres - reservados
        total = len(puertos)
        salida.append({
            "id": el.id,
            "nombre": _nombre_elemento(el, tipos.get(el.tipo_id)),
            "categoria": el.categoria,
            "numero": (el.propiedades_instancia or {}).get("numero"),
            "total": total,
            "libres": libres,
            "ocupados": ocupados,
            "reservados": reservados,
            "clientes": clientes,
            "saturacion_pct": _porcentaje(ocupados + reservados, total),
        })
    salida.sort(key=lambda x: (-x["saturacion_pct"], x["nombre"] or ""))
    return salida


@router.get("/capacidad", summary="Capacidad por splitter")
def capacidad(proyecto_id: int, db: Session = Depends(get_db),
              _proyecto=Depends(proyecto_permitido)):
    dispositivos = (
        db.query(FtthDispositivo)
        .join(FtthElemento, FtthDispositivo.elemento_id == FtthElemento.id)
        .filter(
            FtthElemento.proyecto_id == proyecto_id,
            FtthDispositivo.tipo == "splitter",
        )
        .all()
    )
    elementos = {
        el.id: el
        for el in db.query(FtthElemento).filter(FtthElemento.proyecto_id == proyecto_id).all()
    }
    salida = []
    for d in dispositivos:
        puertos = db.query(FtthPuerto).filter(
            FtthPuerto.dispositivo_id == d.id,
            FtthPuerto.direccion.in_(("OUT", "BIDI")),
        ).all()
        total = len(puertos)
        libres = sum(1 for p in puertos if p.estado == "libre")
        ocupados = total - libres
        el = elementos.get(d.elemento_id)
        salida.append({
            "dispositivo_id": d.id,
            "elemento_id": d.elemento_id,
            "elemento": _nombre_elemento(el) if el else f"Elemento #{d.elemento_id}",
            "serie": d.serie,
            "division": d.division,
            "atenuacion_db": d.atenuacion_db,
            "total": total,
            "libres": libres,
            "ocupados": ocupados,
            "saturacion_pct": _porcentaje(ocupados, total),
        })
    salida.sort(key=lambda x: (-x["saturacion_pct"], x["elemento"] or ""))
    return salida


@router.get("/cobertura", summary="Cobertura de clientes")
def cobertura(proyecto_id: int, db: Session = Depends(get_db),
              _proyecto=Depends(proyecto_permitido)):
    clientes = db.query(Cliente).filter(Cliente.proyecto_id == proyecto_id).all()
    por_estado = Counter((c.estado or "sin_estado") for c in clientes)
    ids = [c.id for c in clientes]
    con_puerto = 0
    if ids:
        con_puerto = (
            db.query(func.count(func.distinct(ClientePuerto.cliente_id)))
            .filter(
                ClientePuerto.cliente_id.in_(ids),
                ClientePuerto.estado.in_(("activa", "reservada")),
            )
            .scalar()
        ) or 0

    ctos = (
        db.query(FtthElemento)
        .filter(
            FtthElemento.proyecto_id == proyecto_id,
            FtthElemento.categoria.in_(CATEGORIAS_CTO),
        )
        .all()
    )
    con_libres = 0
    saturadas = 0
    for el in ctos:
        puertos = db.query(FtthPuerto).filter(
            FtthPuerto.elemento_id == el.id,
            FtthPuerto.direccion.in_(("OUT", "BIDI")),
        ).all()
        libres = sum(1 for p in puertos if p.estado == "libre")
        if libres > 0:
            con_libres += 1
        elif puertos:
            saturadas += 1

    total = len(clientes)
    return {
        "total": total,
        "por_estado": dict(por_estado),
        "con_puerto": int(con_puerto),
        "sin_puerto": max(0, total - int(con_puerto)),
        "cobertura_pct": _porcentaje(int(con_puerto), total),
        "ctos_total": len(ctos),
        "ctos_con_libres": con_libres,
        "ctos_saturadas": saturadas,
    }


@router.get("/salud", summary="Salud de red (validación de integridad)")
def salud(proyecto_id: int, db: Session = Depends(get_db),
          _proyecto=Depends(proyecto_permitido)):
    return _validacion_red(proyecto_id, db)


# ── Exportación ──────────────────────────────────────────────────────────────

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


# ── Reportes programados ───────────────────────────────────────────────────

FRECUENCIAS = {"diaria": 1, "semanal": 7, "mensual": 30}
FORMATOS_PROGRAMADOS = {"csv", "xlsx"}


class ProgramadoCreate(BaseModel):
    proyecto_id: int
    nombre: str = "Reporte de red"
    formato: str = "xlsx"
    frecuencia: str = "diaria"


def _tenant(usuario) -> int:
    return int(getattr(usuario, "tenant_id", 1) or 1)


def _filas_red(db: Session, proyecto_id: int) -> list[dict]:
    filas = []
    for feat in _features_red(db, proyecto_id):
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
    return filas


def _carpeta_reportes() -> Path:
    carpeta = Path(__file__).resolve().parents[3] / "data" / "reportes_programados"
    carpeta.mkdir(parents=True, exist_ok=True)
    return carpeta


def _siguiente_ejecucion(frecuencia: str, desde: datetime) -> datetime:
    dias = FRECUENCIAS.get((frecuencia or "diaria").lower(), 1)
    return desde + timedelta(days=dias)


def _serializar_programado(prog: ReporteProgramado) -> dict:
    return {
        "id": prog.id,
        "proyecto_id": prog.proyecto_id,
        "nombre": prog.nombre,
        "formato": prog.formato,
        "frecuencia": prog.frecuencia,
        "activo": bool(prog.activo),
        "proxima_ejecucion": prog.proxima_ejecucion.isoformat() if prog.proxima_ejecucion else None,
        "ultima_ejecucion": prog.ultima_ejecucion.isoformat() if prog.ultima_ejecucion else None,
        "ultimo_archivo": prog.ultimo_archivo,
    }


def _ejecutar_programado(db: Session, prog: ReporteProgramado) -> dict:
    formato = (prog.formato or "xlsx").lower()
    if formato not in FORMATOS_PROGRAMADOS:
        formato = "xlsx"
    filas = _filas_red(db, prog.proyecto_id)
    if formato == "xlsx":
        contenido = _xlsx_de_filas(filas, "Red")
    else:
        contenido = _csv_de_filas(filas).encode("utf-8")
    seguro = "".join(c if c.isalnum() or c in "-_" else "_" for c in (prog.nombre or "reporte"))
    nombre = f"{prog.id}_{datetime.now():%Y%m%d_%H%M%S}_{seguro}.{formato}"
    ruta = _carpeta_reportes() / nombre
    ruta.write_bytes(contenido)
    prog.ultima_ejecucion = datetime.now()
    prog.ultimo_archivo = str(ruta)
    prog.proxima_ejecucion = _siguiente_ejecucion(prog.frecuencia, prog.ultima_ejecucion)
    db.add(prog)
    db.commit()
    db.refresh(prog)
    return _serializar_programado(prog)


@router.get("/programados", summary="Listar reportes programados")
def listar_programados(proyecto_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    proyecto_del_tenant(db, proyecto_id, usuario)
    tenant_id = _tenant(usuario)
    filas = (
        db.query(ReporteProgramado)
        .filter(ReporteProgramado.proyecto_id == proyecto_id,
                ReporteProgramado.tenant_id == tenant_id)
        .order_by(ReporteProgramado.id.desc())
        .all()
    )
    return [_serializar_programado(p) for p in filas]


@router.post("/programados", summary="Crear un reporte programado")
def crear_programado(datos: ProgramadoCreate, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    proyecto_del_tenant(db, datos.proyecto_id, usuario)
    tenant_id = _tenant(usuario)
    formato = (datos.formato or "xlsx").lower()
    frecuencia = (datos.frecuencia or "diaria").lower()
    if formato not in FORMATOS_PROGRAMADOS:
        raise HTTPException(status_code=400, detail="Formato inválido. Usa csv o xlsx.")
    if frecuencia not in FRECUENCIAS:
        raise HTTPException(status_code=400, detail="Frecuencia inválida. Usa diaria, semanal o mensual.")
    prog = ReporteProgramado(
        tenant_id=tenant_id,
        proyecto_id=datos.proyecto_id,
        nombre=(datos.nombre or "Reporte de red").strip() or "Reporte de red",
        formato=formato,
        frecuencia=frecuencia,
        activo=True,
        proxima_ejecucion=_siguiente_ejecucion(frecuencia, datetime.now()),
    )
    db.add(prog)
    db.commit()
    db.refresh(prog)
    return _serializar_programado(prog)


@router.delete("/programados/{programado_id}", summary="Eliminar un reporte programado")
def eliminar_programado(programado_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    prog = db.query(ReporteProgramado).filter(
        ReporteProgramado.id == programado_id,
        ReporteProgramado.tenant_id == _tenant(usuario),
    ).first()
    if not prog:
        raise HTTPException(status_code=404)
    db.delete(prog)
    db.commit()
    return {"status": "eliminado"}


@router.post("/programados/{programado_id}/ejecutar", summary="Ejecutar un reporte ahora")
def ejecutar_programado(programado_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    prog = db.query(ReporteProgramado).filter(
        ReporteProgramado.id == programado_id,
        ReporteProgramado.tenant_id == _tenant(usuario),
    ).first()
    if not prog:
        raise HTTPException(status_code=404)
    return _ejecutar_programado(db, prog)


def ejecutar_pendientes() -> int:
    """Ejecuta los reportes vencidos. Se llama desde el programador y en pruebas."""
    db = SessionLocal()
    try:
        ahora = datetime.now()
        pendientes = (
            db.query(ReporteProgramado)
            .filter(ReporteProgramado.activo.is_(True),
                    ReporteProgramado.proxima_ejecucion.isnot(None),
                    ReporteProgramado.proxima_ejecucion <= ahora)
            .all()
        )
        for prog in pendientes:
            _ejecutar_programado(db, prog)
        return len(pendientes)
    finally:
        db.close()


async def bucle_reportes(intervalo: int = 60) -> None:
    import asyncio

    while True:
        try:
            ejecutar_pendientes()
        except Exception as exc:  # pragma: no cover - defensivo
            print(f"[reportes] error en programador: {exc}", flush=True)
        await asyncio.sleep(max(5, intervalo))
