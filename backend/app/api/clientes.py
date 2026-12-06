"""API de clientes, contratos y ONT/ONU (Fase 2)."""
from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import ip_de, registrar_auditoria, require_roles, usuario_actual
from app.database import get_db
from app.models.auth import Auditoria
from app.models.crm import Cliente, Contrato, Ont

router = APIRouter(prefix="/api/clientes", tags=["clientes"])

ESTADOS_CLIENTE = {"prospecto", "activo", "suspendido", "retirado"}
ESTADOS_CONTRATO = {"activo", "suspendido", "cancelado"}
ESTADOS_ONT = {"instalada", "en_stock", "retirada", "falla"}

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


def _serializar_cliente(c: Cliente, incluir_relaciones: bool = False) -> dict:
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
        "notas": c.notas,
        "creado_en": c.creado_en.isoformat() if c.creado_en else None,
        "actualizado_en": c.actualizado_en.isoformat() if c.actualizado_en else None,
    }
    if incluir_relaciones:
        data["contratos"] = [_serializar_contrato(x) for x in c.contratos]
        data["onts"] = [_serializar_ont(x) for x in c.onts]
    return data


# ── Clientes ─────────────────────────────────────────────────────────────────

@router.get("", summary="Listar/buscar clientes del proyecto")
def listar_clientes(
    proyecto_id: int,
    q: Optional[str] = None,
    estado: Optional[str] = None,
    limite: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    consulta = db.query(Cliente).filter(Cliente.proyecto_id == proyecto_id)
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
    filas = (
        consulta.order_by(Cliente.nombre.asc(), Cliente.id.asc())
        .offset(offset)
        .limit(limite)
        .all()
    )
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
        notas=_texto(payload.notas),
    )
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


# ── Contratos ────────────────────────────────────────────────────────────────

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
