"""API de clientes, contratos y ONT/ONU (Fase 2)."""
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

router = APIRouter(prefix="/api/clientes", tags=["clientes"])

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


@router.get("/ctos", summary="CTO/contenedores con puertos de cliente")
def listar_ctos(
    proyecto_id: int,
    solo_con_libres: bool = False,
    limite: int = Query(default=200, ge=1, le=1000),
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    proyecto_del_tenant(db, proyecto_id, _usuario)
    categorias = ("cajanap", "armario", "manga", "splitter")
    elementos = (
        db.query(FtthElemento)
        .filter(
            FtthElemento.proyecto_id == proyecto_id,
            FtthElemento.tenant_id == tenant_de(_usuario),
            FtthElemento.categoria.in_(categorias),
        )
        .order_by(FtthElemento.id.asc())
        .limit(limite)
        .all()
    )
    salida = []
    ids = [el.id for el in elementos]
    puertos_por_elemento: dict[int, list] = {}
    if ids:
        filas = (
            db.query(FtthPuerto)
            .filter(
                FtthPuerto.elemento_id.in_(ids),
                FtthPuerto.direccion.in_(("OUT", "BIDI")),
            )
            .all()
        )
        for p in filas:
            puertos_por_elemento.setdefault(p.elemento_id, []).append(p)

    for el in elementos:
        puertos = puertos_por_elemento.get(el.id, [])
        libres = sum(1 for p in puertos if p.estado == "libre")
        if solo_con_libres and libres == 0:
            continue
        salida.append({
            "id": el.id,
            "nombre": _nombre_cto(el),
            "categoria": el.categoria,
            "numero": (el.propiedades_instancia or {}).get("numero"),
            "lat": el.lat,
            "lon": el.lon,
            "total": len(puertos),
            "libres": libres,
        })
    salida.sort(key=lambda x: (x["nombre"] or "", x["id"]))
    return salida


@router.get("/ctos/{elemento_id}/puertos", summary="Puertos de un CTO")
def listar_puertos_cto(
    elemento_id: int,
    estado: Optional[str] = None,
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    elemento = elemento_del_tenant(db, elemento_id, _usuario)

    consulta = db.query(FtthPuerto).filter(
        FtthPuerto.elemento_id == elemento_id,
        FtthPuerto.direccion.in_(("OUT", "BIDI")),
    )
    if estado:
        consulta = consulta.filter(FtthPuerto.estado == estado.strip().lower())
    puertos = consulta.order_by(
        FtthPuerto.dispositivo_id, FtthPuerto.direccion, FtthPuerto.puerto_no
    ).all()

    ids = [p.id for p in puertos]
    activas = []
    if ids:
        activas = db.query(ClientePuerto).filter(
            ClientePuerto.puerto_id.in_(ids),
            ClientePuerto.estado.in_(("activa", "reservada")),
        ).all()
    por_puerto = {a.puerto_id: a for a in activas}

    return {
        "elemento": {
            "id": elemento.id,
            "nombre": _nombre_cto(elemento),
            "categoria": elemento.categoria,
            "lat": elemento.lat,
            "lon": elemento.lon,
        },
        "puertos": [_serializar_puerto(p, por_puerto.get(p.id)) for p in puertos],
    }


@router.get("/viabilidad", summary="CTOs más cercanas con puertos libres")
def viabilidad(
    proyecto_id: int,
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    radio_m: float = Query(default=5000, ge=0, le=100000),
    limite: int = Query(default=5, ge=1, le=50),
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    proyecto_del_tenant(db, proyecto_id, _usuario)
    categorias = ("cajanap", "armario", "manga", "splitter")
    elementos = (
        db.query(FtthElemento)
        .filter(
            FtthElemento.proyecto_id == proyecto_id,
            FtthElemento.tenant_id == tenant_de(_usuario),
            FtthElemento.categoria.in_(categorias),
            FtthElemento.lat.isnot(None),
            FtthElemento.lon.isnot(None),
        )
        .all()
    )
    resultados = []
    ids = [el.id for el in elementos]
    puertos_por_elemento: dict[int, list] = {}
    if ids:
        filas = (
            db.query(FtthPuerto)
            .filter(
                FtthPuerto.elemento_id.in_(ids),
                FtthPuerto.direccion.in_(("OUT", "BIDI")),
            )
            .all()
        )
        for p in filas:
            puertos_por_elemento.setdefault(p.elemento_id, []).append(p)

    for el in elementos:
        distancia = _distancia_m(lat, lon, float(el.lat), float(el.lon))
        if distancia > radio_m:
            continue
        puertos = puertos_por_elemento.get(el.id, [])
        libres = sum(1 for p in puertos if p.estado == "libre")
        if libres == 0:
            continue
        resultados.append({
            "id": el.id,
            "nombre": _nombre_cto(el),
            "categoria": el.categoria,
            "lat": el.lat,
            "lon": el.lon,
            "distancia_m": round(distancia, 1),
            "total": len(puertos),
            "libres": libres,
        })
    resultados.sort(key=lambda x: (x["distancia_m"], x["nombre"] or ""))
    return resultados[:limite]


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

@router.get("/{cliente_id}/puertos", summary="Asignaciones de puerto del cliente")
def listar_puertos_cliente(
    cliente_id: int,
    estado: Optional[str] = None,
    _usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    _buscar_cliente(db, cliente_id)
    consulta = db.query(ClientePuerto).filter(ClientePuerto.cliente_id == cliente_id)
    if estado:
        consulta = consulta.filter(ClientePuerto.estado == _estado(estado, ESTADOS_ASIGNACION))
    filas = consulta.order_by(
        ClientePuerto.fecha_asignacion.desc(), ClientePuerto.id.desc()
    ).all()
    return [_serializar_asignacion(a) for a in filas]


@router.post("/{cliente_id}/puertos", summary="Asignar o reservar un puerto CTO")
def asignar_puerto(
    cliente_id: int,
    payload: AsignacionCreate,
    request: Request,
    usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    _buscar_cliente(db, cliente_id)
    elemento = db.query(FtthElemento).filter(FtthElemento.id == payload.elemento_id).first()
    if not elemento:
        raise HTTPException(status_code=404, detail="CTO/contenedor no encontrado.")
    puerto = db.query(FtthPuerto).filter(
        FtthPuerto.id == payload.puerto_id,
        FtthPuerto.elemento_id == payload.elemento_id,
    ).first()
    if not puerto:
        raise HTTPException(status_code=404, detail="El puerto no pertenece a ese CTO.")
    if (puerto.direccion or "").upper() not in ("OUT", "BIDI"):
        raise HTTPException(status_code=400, detail="Solo se asignan puertos de salida (OUT/BIDI).")
    if puerto.estado != "libre" or _asignacion_activa_de_puerto(db, puerto.id):
        raise HTTPException(status_code=409, detail="Ese puerto ya está ocupado o reservado.")

    estado = _estado(payload.estado, {"activa", "reservada"}, "estado de asignación")
    asignacion = ClientePuerto(
        tenant_id=int(getattr(usuario, "tenant_id", 1) or 1),
        cliente_id=cliente_id,
        elemento_id=elemento.id,
        puerto_id=puerto.id,
        estado=estado,
        notas=_texto(payload.notas),
    )
    db.add(asignacion)
    puerto.estado = _estado_puerto(estado)

    if payload.ont_id:
        ont = _buscar_ont(db, cliente_id, payload.ont_id)
        ont.elemento_id = elemento.id
        ont.puerto_id = puerto.id

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Ese puerto ya tiene una asignación activa o reservada.",
        ) from exc
    db.refresh(asignacion)

    if getattr(usuario, "id", 0):
        registrar_auditoria(
            db,
            accion="asignar_puerto",
            usuario=usuario,
            entidad="clientes",
            entidad_id=cliente_id,
            metodo="POST",
            ruta=f"/api/clientes/{cliente_id}/puertos",
            estado=201,
            ip=ip_de(request),
            detalle={
                "elemento_id": elemento.id,
                "puerto_id": puerto.id,
                "estado": estado,
            },
        )
        db.commit()

    return _serializar_asignacion(asignacion)


@router.patch("/{cliente_id}/puertos/{asignacion_id}", summary="Actualizar asignación")
def actualizar_asignacion(
    cliente_id: int,
    asignacion_id: int,
    payload: AsignacionUpdate,
    request: Request,
    usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    asignacion = _buscar_asignacion(db, cliente_id, asignacion_id)
    if payload.estado is not None:
        nuevo = _estado(payload.estado, ESTADOS_ASIGNACION, "estado de asignación")
        if nuevo in ("activa", "reservada") and asignacion.puerto_id:
            otra = _asignacion_activa_de_puerto(
                db, int(asignacion.puerto_id), excluir_id=asignacion.id
            )
            if otra:
                raise HTTPException(
                    status_code=409, detail="Ese puerto ya está asignado a otro cliente."
                )
        asignacion.estado = nuevo
        if nuevo == "liberada":
            asignacion.fecha_liberacion = datetime.now(timezone.utc)
        else:
            asignacion.fecha_liberacion = None
        if asignacion.puerto:
            asignacion.puerto.estado = _estado_puerto(nuevo)
    if payload.notas is not None:
        asignacion.notas = _texto(payload.notas)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Ese puerto ya tiene una asignación activa o reservada."
        ) from exc
    db.refresh(asignacion)

    if getattr(usuario, "id", 0):
        registrar_auditoria(
            db,
            accion="actualizar_puerto",
            usuario=usuario,
            entidad="clientes",
            entidad_id=cliente_id,
            metodo="PATCH",
            ruta=f"/api/clientes/{cliente_id}/puertos/{asignacion_id}",
            estado=200,
            ip=ip_de(request),
            detalle={"estado": asignacion.estado, "puerto_id": asignacion.puerto_id},
        )
        db.commit()

    return _serializar_asignacion(asignacion)


@router.post("/{cliente_id}/puertos/{asignacion_id}/liberar", summary="Liberar puerto")
def liberar_puerto(
    cliente_id: int,
    asignacion_id: int,
    request: Request,
    usuario=Depends(puede_escribir),
    db: Session = Depends(get_db),
):
    asignacion = _buscar_asignacion(db, cliente_id, asignacion_id)
    if asignacion.estado == "liberada":
        raise HTTPException(status_code=400, detail="La asignación ya está liberada.")
    asignacion.estado = "liberada"
    asignacion.fecha_liberacion = datetime.now(timezone.utc)
    if asignacion.puerto:
        asignacion.puerto.estado = "libre"
    db.commit()
    db.refresh(asignacion)

    if getattr(usuario, "id", 0):
        registrar_auditoria(
            db,
            accion="liberar_puerto",
            usuario=usuario,
            entidad="clientes",
            entidad_id=cliente_id,
            metodo="POST",
            ruta=f"/api/clientes/{cliente_id}/puertos/{asignacion_id}/liberar",
            estado=200,
            ip=ip_de(request),
            detalle={"puerto_id": asignacion.puerto_id, "elemento_id": asignacion.elemento_id},
        )
        db.commit()

    return _serializar_asignacion(asignacion)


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
