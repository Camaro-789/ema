"""API de integración OLT/ONT (Fase D)."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import require_roles, usuario_actual
from app.database import get_db
from app.domain.olt_adapter import FABRICANTES_PENDIENTES, obtener_adaptador
from app.models.ftth_models import FtthElemento
from app.models.olt import OltAlarma, OltOnu

router = APIRouter(prefix="/api/olt", tags=["olt"])
puede_escribir = require_roles("admin", "ingeniero", "supervisor", "tecnico")


def _tenant(usuario) -> int:
    return int(getattr(usuario, "tenant_id", 1) or 1)


def _serializar_onu(o: OltOnu) -> dict:
    return {
        "id": o.id,
        "elemento_id": o.elemento_id,
        "serial": o.serial,
        "mac": o.mac,
        "modelo": o.modelo,
        "estado": o.estado,
        "potencia_dbm": o.potencia_dbm,
        "puerto_pon": o.puerto_pon,
        "cliente_id": o.cliente_id,
        "actualizado_en": o.actualizado_en.isoformat() if o.actualizado_en else None,
    }


def _serializar_alarma(a: OltAlarma) -> dict:
    return {
        "id": a.id,
        "elemento_id": a.elemento_id,
        "tipo": a.tipo,
        "severidad": a.severidad,
        "mensaje": a.mensaje,
        "activa": bool(a.activa),
        "creada_en": a.creada_en.isoformat() if a.creada_en else None,
        "reconocida_en": a.reconocida_en.isoformat() if a.reconocida_en else None,
    }


def _elemento_olt(db: Session, elemento_id: int, tenant_id: int) -> FtthElemento:
    el = db.query(FtthElemento).filter(FtthElemento.id == elemento_id).first()
    if not el:
        raise HTTPException(status_code=404, detail="Elemento no encontrado.")
    if (el.categoria or "").lower() not in ("olt", "armario"):
        raise HTTPException(
            status_code=400,
            detail="El elemento debe ser una OLT (o un armario con OLT) para sincronizar.",
        )
    return el


class SincronizarRequest(BaseModel):
    adaptador: str = "simulado"
    config: Dict[str, Any] = {}


class AprovisionarRequest(BaseModel):
    serial: str
    mac: Optional[str] = None
    modelo: Optional[str] = None
    puerto_pon: Optional[str] = None
    cliente_id: Optional[int] = None


@router.get("/adaptadores", summary="Adaptadores OLT disponibles")
def adaptadores():
    disponibles = [
        {"nombre": "simulado", "disponible": True, "descripcion": "Inventario determinista para pruebas"},
        {"nombre": "http", "disponible": True, "descripcion": "API REST/JSON configurable (base_url, token)"},
    ]
    for f in FABRICANTES_PENDIENTES:
        disponibles.append({
            "nombre": f,
            "disponible": False,
            "descripcion": "Requiere credenciales y equipo real; agrega su adaptador.",
        })
    return disponibles


@router.post("/elementos/{elemento_id}/sincronizar", summary="Sincronizar inventario y alarmas")
def sincronizar(
    elemento_id: int,
    datos: SincronizarRequest,
    db: Session = Depends(get_db),
    usuario=Depends(puede_escribir),
):
    tenant_id = _tenant(usuario)
    el = _elemento_olt(db, elemento_id, tenant_id)
    adapter = obtener_adaptador(datos.adaptador)
    try:
        snapshot = adapter.sincronizar(el, datos.config or {})
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.query(OltOnu).filter(OltOnu.elemento_id == elemento_id).delete(synchronize_session=False)
    db.query(OltAlarma).filter(OltAlarma.elemento_id == elemento_id).delete(synchronize_session=False)
    for onu in snapshot.onus:
        db.add(OltOnu(
            tenant_id=tenant_id,
            proyecto_id=el.proyecto_id,
            elemento_id=elemento_id,
            serial=str(onu.get("serial") or ""),
            mac=onu.get("mac"),
            modelo=onu.get("modelo"),
            estado=str(onu.get("estado") or "activo"),
            potencia_dbm=onu.get("potencia_dbm"),
            puerto_pon=onu.get("puerto_pon"),
        ))
    for alarma in snapshot.alarmas:
        db.add(OltAlarma(
            tenant_id=tenant_id,
            proyecto_id=el.proyecto_id,
            elemento_id=elemento_id,
            tipo=str(alarma.get("tipo") or "general"),
            severidad=str(alarma.get("severidad") or "aviso"),
            mensaje=str(alarma.get("mensaje") or ""),
            activa=True,
        ))
    db.commit()
    return {
        "elemento_id": elemento_id,
        "adaptador": adapter.nombre,
        "onus": len(snapshot.onus),
        "alarmas": len(snapshot.alarmas),
    }


@router.get("/elementos/{elemento_id}/onus", summary="ONUs de la OLT")
def listar_onus(elemento_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tenant_id = _tenant(usuario)
    filas = (
        db.query(OltOnu)
        .filter(OltOnu.elemento_id == elemento_id, OltOnu.tenant_id == tenant_id)
        .order_by(OltOnu.serial.asc())
        .all()
    )
    return [_serializar_onu(o) for o in filas]


@router.get("/elementos/{elemento_id}/alarmas", summary="Alarmas de la OLT")
def listar_alarmas(elemento_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tenant_id = _tenant(usuario)
    filas = (
        db.query(OltAlarma)
        .filter(OltAlarma.elemento_id == elemento_id, OltAlarma.tenant_id == tenant_id)
        .order_by(OltAlarma.id.desc())
        .all()
    )
    return [_serializar_alarma(a) for a in filas]


@router.post("/elementos/{elemento_id}/aprovisionar", summary="Aprovisionar una ONU")
def aprovisionar(
    elemento_id: int,
    datos: AprovisionarRequest,
    db: Session = Depends(get_db),
    usuario=Depends(puede_escribir),
):
    tenant_id = _tenant(usuario)
    el = _elemento_olt(db, elemento_id, tenant_id)
    serial = (datos.serial or "").strip()
    if not serial:
        raise HTTPException(status_code=400, detail="El serial es obligatorio.")
    existe = db.query(OltOnu).filter(OltOnu.serial == serial, OltOnu.elemento_id == elemento_id).first()
    if existe:
        raise HTTPException(status_code=400, detail="Ese serial ya está inventariado en esta OLT.")
    adapter = obtener_adaptador("simulado")
    intento = adapter.aprovisionar(el, datos.model_dump())
    onu = OltOnu(
        tenant_id=tenant_id,
        proyecto_id=el.proyecto_id,
        elemento_id=elemento_id,
        serial=serial,
        mac=datos.mac,
        modelo=datos.modelo,
        estado=str(intento.get("estado") or "provisionando"),
        puerto_pon=datos.puerto_pon,
        cliente_id=datos.cliente_id,
    )
    db.add(onu)
    db.commit()
    db.refresh(onu)
    return _serializar_onu(onu)


@router.delete("/elementos/{elemento_id}/onus/{onu_id}", summary="Dar de baja una ONU")
def dar_baja_onu(
    elemento_id: int,
    onu_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(puede_escribir),
):
    tenant_id = _tenant(usuario)
    onu = db.query(OltOnu).filter(
        OltOnu.id == onu_id,
        OltOnu.elemento_id == elemento_id,
        OltOnu.tenant_id == tenant_id,
    ).first()
    if not onu:
        raise HTTPException(status_code=404)
    db.delete(onu)
    db.commit()
    return {"status": "eliminado"}


@router.post("/alarmas/{alarma_id}/reconocer", summary="Reconocer una alarma")
def reconocer_alarma(alarma_id: int, db: Session = Depends(get_db), usuario=Depends(puede_escribir)):
    tenant_id = _tenant(usuario)
    alarma = db.query(OltAlarma).filter(
        OltAlarma.id == alarma_id,
        OltAlarma.tenant_id == tenant_id,
    ).first()
    if not alarma:
        raise HTTPException(status_code=404)
    alarma.activa = False
    alarma.reconocida_en = datetime.now()
    db.commit()
    db.refresh(alarma)
    return _serializar_alarma(alarma)


@router.get("/resumen", summary="Resumen OLT/ONT del proyecto")
def resumen(proyecto_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tenant_id = _tenant(usuario)
    onus = db.query(OltOnu).filter(
        OltOnu.proyecto_id == proyecto_id,
        OltOnu.tenant_id == tenant_id,
    ).all()
    alarmas = db.query(OltAlarma).filter(
        OltAlarma.proyecto_id == proyecto_id,
        OltAlarma.tenant_id == tenant_id,
        OltAlarma.activa.is_(True),
    ).all()
    por_estado: Dict[str, int] = {}
    for o in onus:
        por_estado[o.estado] = por_estado.get(o.estado, 0) + 1
    por_severidad: Dict[str, int] = {}
    for a in alarmas:
        por_severidad[a.severidad] = por_severidad.get(a.severidad, 0) + 1
    return {
        "proyecto_id": proyecto_id,
        "onus": len(onus),
        "por_estado": por_estado,
        "alarmas_activas": len(alarmas),
        "por_severidad": por_severidad,
    }
