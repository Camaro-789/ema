"""Endpoints CRUD de contratos y ONT/ONU de clientes."""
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
from app.api.clientes_mod.schemas_helpers import (
    AsignacionCreate,
    AsignacionUpdate,
    ClienteBase,
    ClienteCreate,
    ClienteOut,
    ClienteUpdate,
    ContratoBase,
    ContratoCreate,
    ContratoUpdate,
    ESTADOS_ASIGNACION,
    ESTADOS_CLIENTE,
    ESTADOS_CONTRATO,
    ESTADOS_ONT,
    OntBase,
    OntCreate,
    OntUpdate,
    _asignacion_activa_de_puerto,
    _buscar_asignacion,
    _buscar_cliente,
    _buscar_contrato,
    _buscar_ont,
    _commit,
    _distancia_m,
    _estado,
    _estado_puerto,
    _nombre_cto,
    _serializar_asignacion,
    _serializar_cliente,
    _serializar_contrato,
    _serializar_ont,
    _serializar_puerto,
    _texto,
    puede_escribir,
)

router = APIRouter(prefix="/api/clientes", tags=["clientes"])

@router.get("/{cliente_id}/contratos", summary="Contratos del cliente")
def listar_contratos(
    cliente_id: int,
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    _buscar_cliente(db, cliente_id)
    filas = (
        db.query(Contrato)
        .filter(Contrato.cliente_id == cliente_id)
        .order_by(Contrato.id.desc())
        .all()
    )
    return [_serializar_contrato(c) for c in filas]


@router.post("/{cliente_id}/contratos", summary="Crear contrato")
def crear_contrato(
    cliente_id: int,
    payload: ContratoCreate,
    _usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    _buscar_cliente(db, cliente_id)
    contrato = Contrato(
        tenant_id=1,
        cliente_id=cliente_id,
        plan=_texto(payload.plan),
        estado=_estado(payload.estado, ESTADOS_CONTRATO),
        fecha_alta=payload.fecha_alta,
        fecha_baja=payload.fecha_baja,
        precio=payload.precio,
        moneda=(payload.moneda or "USD").strip().upper() or "USD",
        notas=_texto(payload.notas),
    )
    db.add(contrato)
    _commit(db, "No se pudo crear el contrato.")
    db.refresh(contrato)
    return _serializar_contrato(contrato)


@router.patch("/{cliente_id}/contratos/{contrato_id}", summary="Actualizar contrato")
def actualizar_contrato(
    cliente_id: int,
    contrato_id: int,
    payload: ContratoUpdate,
    _usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    contrato = _buscar_contrato(db, cliente_id, contrato_id)
    if payload.plan is not None:
        contrato.plan = _texto(payload.plan)
    if payload.estado is not None:
        contrato.estado = _estado(payload.estado, ESTADOS_CONTRATO)
    if payload.fecha_alta is not None:
        contrato.fecha_alta = payload.fecha_alta
    if payload.fecha_baja is not None:
        contrato.fecha_baja = payload.fecha_baja
    if payload.precio is not None:
        contrato.precio = payload.precio
    if payload.moneda is not None:
        contrato.moneda = payload.moneda.strip().upper() or "USD"
    if payload.notas is not None:
        contrato.notas = _texto(payload.notas)
    _commit(db, "No se pudo actualizar el contrato.")
    db.refresh(contrato)
    return _serializar_contrato(contrato)


@router.delete("/{cliente_id}/contratos/{contrato_id}", summary="Eliminar contrato")
def eliminar_contrato(
    cliente_id: int,
    contrato_id: int,
    _usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    contrato = _buscar_contrato(db, cliente_id, contrato_id)
    db.delete(contrato)
    _commit(db, "No se pudo eliminar el contrato.")
    return {"status": "eliminado"}


# ── ONT / ONU ────────────────────────────────────────────────────────────────

@router.get("/{cliente_id}/onts", summary="ONT/ONU del cliente")
def listar_onts(
    cliente_id: int,
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    _buscar_cliente(db, cliente_id)
    filas = (
        db.query(Ont)
        .filter(Ont.cliente_id == cliente_id)
        .order_by(Ont.id.desc())
        .all()
    )
    return [_serializar_ont(o) for o in filas]


@router.post("/{cliente_id}/onts", summary="Crear ONT/ONU")
def crear_ont(
    cliente_id: int,
    payload: OntCreate,
    _usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    _buscar_cliente(db, cliente_id)
    ont = Ont(
        tenant_id=1,
        cliente_id=cliente_id,
        serie=_texto(payload.serie),
        modelo=_texto(payload.modelo),
        mac=_texto(payload.mac),
        estado=_estado(payload.estado, ESTADOS_ONT),
        potencia_dbm=payload.potencia_dbm,
        elemento_id=payload.elemento_id,
        puerto_id=payload.puerto_id,
        notas=_texto(payload.notas),
    )
    db.add(ont)
    _commit(db, "No se pudo crear la ONT.")
    db.refresh(ont)
    return _serializar_ont(ont)


@router.patch("/{cliente_id}/onts/{ont_id}", summary="Actualizar ONT/ONU")
def actualizar_ont(
    cliente_id: int,
    ont_id: int,
    payload: OntUpdate,
    _usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    ont = _buscar_ont(db, cliente_id, ont_id)
    if payload.serie is not None:
        ont.serie = _texto(payload.serie)
    if payload.modelo is not None:
        ont.modelo = _texto(payload.modelo)
    if payload.mac is not None:
        ont.mac = _texto(payload.mac)
    if payload.estado is not None:
        ont.estado = _estado(payload.estado, ESTADOS_ONT)
    if payload.potencia_dbm is not None:
        ont.potencia_dbm = payload.potencia_dbm
    if payload.elemento_id is not None:
        ont.elemento_id = payload.elemento_id
    if payload.puerto_id is not None:
        ont.puerto_id = payload.puerto_id
    if payload.notas is not None:
        ont.notas = _texto(payload.notas)
    _commit(db, "No se pudo actualizar la ONT.")
    db.refresh(ont)
    return _serializar_ont(ont)


@router.delete("/{cliente_id}/onts/{ont_id}", summary="Eliminar ONT/ONU")
def eliminar_ont(
    cliente_id: int,
    ont_id: int,
    _usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    ont = _buscar_ont(db, cliente_id, ont_id)
    db.delete(ont)
    _commit(db, "No se pudo eliminar la ONT.")
    return {"status": "eliminado"}
