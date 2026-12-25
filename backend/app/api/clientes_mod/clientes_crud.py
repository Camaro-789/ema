"""Endpoints CRUD e historial de auditoría de clientes."""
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

@router.get("", summary="Listar/buscar clientes del proyecto")
def listar_clientes(
    proyecto_id: int,
    response: Response,
    q: Optional[str] = None,
    estado: Optional[str] = None,
    limite: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    consulta = db.query(Cliente).filter(
        Cliente.proyecto_id == proyecto_id,
        Cliente.tenant_id == tenant_de(_usuario),
    )
    if estado:
        consulta = consulta.filter(Cliente.estado == _estado(estado, ESTADOS_CLIENTE))
    if q:
        patron = f"%{q.strip()}%"
        consulta = consulta.filter(or_(
            Cliente.nombre.ilike(patron),
            Cliente.codigo.ilike(patron),
            Cliente.documento.ilike(patron),
            Cliente.telefono.ilike(patron),
            Cliente.email.ilike(patron),
            Cliente.direccion.ilike(patron),
        ))
    total = consulta.count()
    filas = (
        consulta.order_by(Cliente.nombre.asc(), Cliente.id.asc())
        .offset(offset)
        .limit(limite)
        .all()
    )
    response.headers["X-Total-Count"] = str(total)
    return [_serializar_cliente(c) for c in filas]



@router.get("/{cliente_id}", summary="Ficha completa de un cliente")
def obtener_cliente(
    cliente_id: int,
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    return _serializar_cliente(_buscar_cliente(db, cliente_id), incluir_relaciones=True)


@router.post("", summary="Crear cliente")
def crear_cliente(
    payload: ClienteCreate,
    request: Request,
    usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    cliente = Cliente(
        tenant_id=int(getattr(usuario, "tenant_id", 1) or 1),
        proyecto_id=payload.proyecto_id,
        codigo=_texto(payload.codigo),
        nombre=payload.nombre.strip(),
        documento=_texto(payload.documento),
        telefono=_texto(payload.telefono),
        email=_texto(payload.email),
        direccion=_texto(payload.direccion),
        lat=payload.lat,
        lon=payload.lon,
        estado=_estado(payload.estado, ESTADOS_CLIENTE),
        implantado=True,
        certificado=False,
        estado_conexion=int(payload.estado_conexion) if payload.estado_conexion is not None else 0,
        notas=_texto(payload.notas),
    )
    if payload.implantado is not None:
        cliente.implantado = bool(payload.implantado)
    if payload.certificado is not None:
        cliente.certificado = bool(payload.certificado)
        if cliente.certificado:
            cliente.implantado = True
    db.add(cliente)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Ya existe un cliente con ese código en el proyecto.",
        ) from exc
    if not cliente.codigo:
        cliente.codigo = f"CL-{cliente.id:05d}"
    _commit(db, "No se pudo crear el cliente.")
    db.refresh(cliente)

    if getattr(usuario, "id", 0):
        registrar_auditoria(
            db,
            accion="crear_cliente",
            usuario=usuario,
            entidad="clientes",
            entidad_id=cliente.id,
            metodo="POST",
            ruta="/api/clientes",
            estado=201,
            ip=ip_de(request),
            detalle={"codigo": cliente.codigo, "nombre": cliente.nombre},
        )
        db.commit()

    return _serializar_cliente(cliente)


@router.patch("/{cliente_id}", summary="Actualizar cliente")
def actualizar_cliente(
    cliente_id: int,
    payload: ClienteUpdate,
    _usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    cliente = _buscar_cliente(db, cliente_id)
    for campo in ("nombre", "documento", "telefono", "email", "direccion", "notas"):
        valor = getattr(payload, campo)
        if valor is not None:
            setattr(cliente, campo, _texto(valor) if campo != "nombre" else valor.strip())
    if payload.lat is not None:
        cliente.lat = payload.lat
    if payload.lon is not None:
        cliente.lon = payload.lon
    if payload.estado is not None:
        cliente.estado = _estado(payload.estado, ESTADOS_CLIENTE)
    if payload.implantado is not None:
        cliente.implantado = bool(payload.implantado)
    if payload.certificado is not None:
        cliente.certificado = bool(payload.certificado)
        if cliente.certificado:
            cliente.implantado = True
    if payload.estado_conexion is not None:
        cliente.estado_conexion = int(payload.estado_conexion)
    if payload.codigo is not None:
        cliente.codigo = _texto(payload.codigo)
    _commit(db, "No se pudo actualizar el cliente.")
    db.refresh(cliente)
    return _serializar_cliente(cliente, incluir_relaciones=True)


@router.delete("/{cliente_id}", summary="Eliminar cliente y sus contratos/ONT")
def eliminar_cliente(
    cliente_id: int,
    _usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    cliente = _buscar_cliente(db, cliente_id)
    # Antes de borrar en cascada, liberar los puertos que el cliente ocupaba.
    activas = db.query(ClientePuerto).filter(
        ClientePuerto.cliente_id == cliente_id,
        ClientePuerto.estado.in_(("activa", "reservada")),
    ).all()
    for asignacion in activas:
        if asignacion.puerto:
            asignacion.puerto.estado = "libre"
    db.delete(cliente)
    _commit(db, "No se pudo eliminar el cliente.")
    return {"status": "eliminado"}


@router.get("/{cliente_id}/historial", summary="Historial de auditoría del cliente")
def historial_cliente(
    cliente_id: int,
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    filas = (
        db.query(Auditoria)
        .filter(Auditoria.entidad == "clientes", Auditoria.entidad_id == str(cliente_id))
        .order_by(Auditoria.creado_en.desc(), Auditoria.id.desc())
        .limit(100)
        .all()
    )
    return [{
        "id": f.id,
        "usuario": f.usuario_nombre or "Sistema",
        "accion": f.accion,
        "fecha": f.creado_en.isoformat() if f.creado_en else None,
        "detalle": f.detalle,
        "metodo": f.metodo,
        "ruta": f.ruta,
        "estado": f.estado,
    } for f in filas]


# ── Puertos CTO / splitter ───────────────────────────────────────────────────

