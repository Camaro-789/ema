"""Endpoints de CTOs, viabilidad geográfica y asignación de puertos."""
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

