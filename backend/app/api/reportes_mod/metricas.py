"""Endpoints de métricas, ocupación, capacidad, cobertura y salud de red."""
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


def _to_nonneg_float(val: Any) -> float:
    try:
        return max(0.0, float(val)) if val is not None and val != "" else 0.0
    except (TypeError, ValueError):
        return 0.0


def _reserva_cable_m(cable_elem: Any, tipos_cables: dict[int, dict[str, Any]], campo: str) -> float:
    tprops = tipos_cables.get(getattr(cable_elem, "tipo_id", None), {})
    raw = getattr(cable_elem, campo, None)
    if not raw:
        raw = tprops.get(campo)
    return _to_nonneg_float(raw)


def _longitud_cable_m(coords, reserva_a_m: float = 0.0, reserva_b_m: float = 0.0) -> float:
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
    return total + _to_nonneg_float(reserva_a_m) + _to_nonneg_float(reserva_b_m)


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
    tipos_cables = {
        t.id: (t.propiedades if isinstance(t.propiedades, dict) else {})
        for t in db.query(FtthTipo).filter(
            FtthTipo.proyecto_id == proyecto_id,
            FtthTipo.categoria == "cables",
        ).all()
    }
    metros = sum(
        _longitud_cable_m(
            c.coords_json,
            reserva_a_m=_reserva_cable_m(c, tipos_cables, "reserva_A_m"),
            reserva_b_m=_reserva_cable_m(c, tipos_cables, "reserva_B_m"),
        )
        for c in cables
    )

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

