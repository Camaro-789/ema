"""Endpoints y worker de reportes programados."""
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
    _longitud_cable_m,
    _nombre_elemento,
    proyecto_permitido,
)
from app.api.reportes_mod.exportacion import (
    _csv_de_filas,
    _features_red,
    _kml_de_features,
    _xlsx_de_filas,
)

router = APIRouter(prefix="/api/reportes", tags=["reportes"])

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
    carpeta = Path(__file__).resolve().parents[4] / "data" / "reportes_programados"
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
