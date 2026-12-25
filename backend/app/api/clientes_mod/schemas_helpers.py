"""Esquemas Pydantic y utilidades compartidas de la API de clientes."""
from __future__ import annotations

import math
from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import ip_de, registrar_auditoria, require_roles, usuario_actual
from app.database import get_db
from app.domain import estados as estados_dominio
from app.models.auth import Auditoria
from app.models.crm import Cliente, ClientePuerto, Contrato, Ont
from app.models.ftth_logica import FtthPuerto
from app.models.ftth_models import FtthElemento
from app.tenant import elemento_del_tenant, proyecto_del_tenant, tenant_de

ESTADOS_CLIENTE = {"prospecto", "activo", "suspendido", "retirado"}
ESTADOS_CONTRATO = {"activo", "suspendido", "cancelado"}
ESTADOS_ONT = {"instalada", "en_stock", "retirada", "falla"}
ESTADOS_ASIGNACION = {"activa", "reservada", "liberada"}

puede_escribir = require_roles("admin", "ingeniero", "supervisor", "tecnico")


# ── Esquemas ─────────────────────────────────────────────────────────────────

class ClienteBase(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=160)
    documento: Optional[str] = Field(default=None, max_length=60)
    telefono: Optional[str] = Field(default=None, max_length=60)
    email: Optional[str] = Field(default=None, max_length=255)
    direccion: Optional[str] = Field(default=None, max_length=300)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lon: Optional[float] = Field(default=None, ge=-180, le=180)
    estado: str = Field(default="activo", max_length=30)
    implantado: Optional[bool] = None
    certificado: Optional[bool] = None
    estado_conexion: Optional[int] = Field(default=None, ge=0, le=1)
    notas: Optional[str] = None


class ClienteCreate(ClienteBase):
    proyecto_id: int
    codigo: Optional[str] = Field(default=None, max_length=30)


class ClienteUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=1, max_length=160)
    documento: Optional[str] = Field(default=None, max_length=60)
    telefono: Optional[str] = Field(default=None, max_length=60)
    email: Optional[str] = Field(default=None, max_length=255)
    direccion: Optional[str] = Field(default=None, max_length=300)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lon: Optional[float] = Field(default=None, ge=-180, le=180)
    estado: Optional[str] = Field(default=None, max_length=30)
    implantado: Optional[bool] = None
    certificado: Optional[bool] = None
    estado_conexion: Optional[int] = Field(default=None, ge=0, le=1)
    notas: Optional[str] = None
    codigo: Optional[str] = Field(default=None, max_length=30)


class ContratoBase(BaseModel):
    plan: Optional[str] = Field(default=None, max_length=120)
    estado: str = Field(default="activo", max_length=30)
    fecha_alta: Optional[date] = None
    fecha_baja: Optional[date] = None
    precio: Optional[float] = Field(default=None, ge=0)
    moneda: str = Field(default="USD", max_length=10)
    notas: Optional[str] = None


class ContratoCreate(ContratoBase):
    pass


class ContratoUpdate(BaseModel):
    plan: Optional[str] = Field(default=None, max_length=120)
    estado: Optional[str] = Field(default=None, max_length=30)
    fecha_alta: Optional[date] = None
    fecha_baja: Optional[date] = None
    precio: Optional[float] = Field(default=None, ge=0)
    moneda: Optional[str] = Field(default=None, max_length=10)
    notas: Optional[str] = None


class OntBase(BaseModel):
    serie: Optional[str] = Field(default=None, max_length=120)
    modelo: Optional[str] = Field(default=None, max_length=120)
    mac: Optional[str] = Field(default=None, max_length=60)
    estado: str = Field(default="instalada", max_length=30)
    potencia_dbm: Optional[float] = None
    elemento_id: Optional[int] = None
    puerto_id: Optional[int] = None
    notas: Optional[str] = None


class OntCreate(OntBase):
    pass


class OntUpdate(BaseModel):
    serie: Optional[str] = Field(default=None, max_length=120)
    modelo: Optional[str] = Field(default=None, max_length=120)
    mac: Optional[str] = Field(default=None, max_length=60)
    estado: Optional[str] = Field(default=None, max_length=30)
    potencia_dbm: Optional[float] = None
    elemento_id: Optional[int] = None
    puerto_id: Optional[int] = None
    notas: Optional[str] = None


class AsignacionCreate(BaseModel):
    elemento_id: int
    puerto_id: int
    estado: str = Field(default="activa", max_length=20)
    notas: Optional[str] = None
    ont_id: Optional[int] = None


class AsignacionUpdate(BaseModel):
    estado: Optional[str] = Field(default=None, max_length=20)
    notas: Optional[str] = None


class ClienteOut(ClienteBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tenant_id: int
    proyecto_id: int
    codigo: Optional[str] = None
    creado_en: Optional[datetime] = None
    actualizado_en: Optional[datetime] = None


# ── Helpers ──────────────────────────────────────────────────────────────────

def _estado(valor: str, validos: set[str], campo: str = "estado") -> str:
    limpio = (valor or "").strip().lower()
    if limpio not in validos:
        raise HTTPException(
            status_code=400,
            detail=f"{campo} inválido: '{valor}'. Válidos: {', '.join(sorted(validos))}.",
        )
    return limpio


def _texto(valor: Optional[str]) -> Optional[str]:
    if valor is None:
        return None
    limpio = valor.strip()
    return limpio or None


def _buscar_cliente(db: Session, cliente_id: int) -> Cliente:
    cliente = db.query(Cliente).filter(Cliente.id == cliente_id).first()
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente no encontrado.")
    return cliente


def _buscar_contrato(db: Session, cliente_id: int, contrato_id: int) -> Contrato:
    contrato = db.query(Contrato).filter(
        Contrato.id == contrato_id, Contrato.cliente_id == cliente_id
    ).first()
    if not contrato:
        raise HTTPException(status_code=404, detail="Contrato no encontrado.")
    return contrato


def _buscar_ont(db: Session, cliente_id: int, ont_id: int) -> Ont:
    ont = db.query(Ont).filter(Ont.id == ont_id, Ont.cliente_id == cliente_id).first()
    if not ont:
        raise HTTPException(status_code=404, detail="ONT no encontrada.")
    return ont


def _commit(db: Session, mensaje: str) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"{mensaje} Ya existe otro registro con ese código, serie o MAC.",
        ) from exc


def _serializar_contrato(c: Contrato) -> dict:
    return {
        "id": c.id,
        "cliente_id": c.cliente_id,
        "plan": c.plan,
        "estado": c.estado,
        "fecha_alta": c.fecha_alta.isoformat() if c.fecha_alta else None,
        "fecha_baja": c.fecha_baja.isoformat() if c.fecha_baja else None,
        "precio": c.precio,
        "moneda": c.moneda,
        "notas": c.notas,
        "creado_en": c.creado_en.isoformat() if c.creado_en else None,
        "actualizado_en": c.actualizado_en.isoformat() if c.actualizado_en else None,
    }


def _serializar_ont(o: Ont) -> dict:
    return {
        "id": o.id,
        "cliente_id": o.cliente_id,
        "serie": o.serie,
        "modelo": o.modelo,
        "mac": o.mac,
        "estado": o.estado,
        "potencia_dbm": o.potencia_dbm,
        "elemento_id": o.elemento_id,
        "puerto_id": o.puerto_id,
        "notas": o.notas,
        "creado_en": o.creado_en.isoformat() if o.creado_en else None,
        "actualizado_en": o.actualizado_en.isoformat() if o.actualizado_en else None,
    }


def _nombre_cto(el: Optional[FtthElemento]) -> Optional[str]:
    if el is None:
        return None
    inst = el.propiedades_instancia or {}
    nombre = inst.get("nombre") or inst.get("name")
    if nombre:
        return str(nombre)
    numero = inst.get("numero")
    return f"{(el.categoria or 'cto').capitalize()} #{numero or el.id}"


def _serializar_asignacion(a: ClientePuerto) -> dict:
    p = a.puerto
    e = a.elemento
    return {
        "id": a.id,
        "cliente_id": a.cliente_id,
        "elemento_id": a.elemento_id,
        "puerto_id": a.puerto_id,
        "estado": a.estado,
        "fecha_asignacion": a.fecha_asignacion.isoformat() if a.fecha_asignacion else None,
        "fecha_liberacion": a.fecha_liberacion.isoformat() if a.fecha_liberacion else None,
        "notas": a.notas,
        "elemento": {
            "id": e.id if e else None,
            "nombre": _nombre_cto(e),
            "categoria": e.categoria if e else None,
            "numero": (e.propiedades_instancia or {}).get("numero") if e else None,
        },
        "puerto": {
            "id": p.id if p else None,
            "etiqueta": f"{p.direccion}-{p.puerto_no}" if p else None,
            "direccion": p.direccion if p else None,
            "puerto_no": p.puerto_no if p else None,
            "tipo_conector": p.tipo_conector if p else None,
            "estado": p.estado if p else None,
        },
    }


def _serializar_puerto(p: FtthPuerto, asignacion: Optional[ClientePuerto] = None) -> dict:
    return {
        "id": p.id,
        "dispositivo_id": p.dispositivo_id,
        "direccion": p.direccion,
        "puerto_no": p.puerto_no,
        "etiqueta": f"{p.direccion}-{p.puerto_no}",
        "tipo_conector": p.tipo_conector,
        "estado": p.estado,
        "disponible": p.estado == "libre",
        "asignacion": _serializar_asignacion(asignacion) if asignacion else None,
    }


def _distancia_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radio = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return radio * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _buscar_asignacion(db: Session, cliente_id: int, asignacion_id: int) -> ClientePuerto:
    asignacion = db.query(ClientePuerto).filter(
        ClientePuerto.id == asignacion_id,
        ClientePuerto.cliente_id == cliente_id,
    ).first()
    if not asignacion:
        raise HTTPException(status_code=404, detail="Asignación no encontrada.")
    return asignacion


def _asignacion_activa_de_puerto(
    db: Session, puerto_id: int, excluir_id: Optional[int] = None
) -> Optional[ClientePuerto]:
    consulta = db.query(ClientePuerto).filter(
        ClientePuerto.puerto_id == puerto_id,
        ClientePuerto.estado.in_(("activa", "reservada")),
    )
    if excluir_id is not None:
        consulta = consulta.filter(ClientePuerto.id != excluir_id)
    return consulta.first()


def _estado_puerto(estado_asignacion: str) -> str:
    if estado_asignacion == "activa":
        return "ocupado"
    if estado_asignacion == "reservada":
        return "reservado"
    return "libre"


def _serializar_cliente(c: Cliente, incluir_relaciones: bool = False) -> dict:
    red = estados_dominio.estado_red_cliente(
        getattr(c, "implantado", True), getattr(c, "certificado", False)
    )
    data = {
        "id": c.id,
        "tenant_id": c.tenant_id,
        "proyecto_id": c.proyecto_id,
        "codigo": c.codigo,
        "nombre": c.nombre,
        "documento": c.documento,
        "telefono": c.telefono,
        "email": c.email,
        "direccion": c.direccion,
        "lat": c.lat,
        "lon": c.lon,
        "estado": c.estado,
        "implantado": red["implantado"],
        "certificado": red["certificado"],
        "estado_red": red["estado_red"],
        "estado_red_label": red["estado_red_label"],
        "estado_conexion": int(getattr(c, "estado_conexion", 0) or 0),
        "notas": c.notas,
        "creado_en": c.creado_en.isoformat() if c.creado_en else None,
        "actualizado_en": c.actualizado_en.isoformat() if c.actualizado_en else None,
    }
    if incluir_relaciones:
        data["contratos"] = [_serializar_contrato(x) for x in c.contratos]
        data["onts"] = [_serializar_ont(x) for x in c.onts]
    return data


# ── Clientes ─────────────────────────────────────────────────────────────────

