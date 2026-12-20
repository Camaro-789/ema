"""Consulta de auditoría (Fase 1). Solo administradores."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.database import get_db
from app.models.auth import Auditoria

router = APIRouter(prefix="/api/auditoria", tags=["auditoria"])


def _serializar(fila: Auditoria) -> dict:
    return {
        "id": fila.id,
        "tenant_id": fila.tenant_id,
        "usuario_id": fila.usuario_id,
        "usuario": fila.usuario_nombre or "Sistema",
        "accion": fila.accion,
        "entidad": fila.entidad,
        "entidad_id": fila.entidad_id,
        "metodo": fila.metodo,
        "ruta": fila.ruta,
        "estado": fila.estado,
        "ip": fila.ip,
        "detalle": fila.detalle,
        "creado_en": fila.creado_en.isoformat() if fila.creado_en else None,
    }


@router.get("", summary="Listar eventos de auditoría")
def listar_auditoria(
    response: Response,
    entidad: Optional[str] = None,
    entidad_id: Optional[str] = None,
    usuario_id: Optional[int] = None,
    accion: Optional[str] = None,
    limite: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _admin=Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    consulta = db.query(Auditoria)
    if entidad:
        consulta = consulta.filter(Auditoria.entidad == entidad)
    if entidad_id:
        consulta = consulta.filter(Auditoria.entidad_id == str(entidad_id))
    if usuario_id is not None:
        consulta = consulta.filter(Auditoria.usuario_id == usuario_id)
    if accion:
        consulta = consulta.filter(Auditoria.accion == accion)
    total = consulta.count()
    filas = (
        consulta.order_by(Auditoria.creado_en.desc(), Auditoria.id.desc())
        .offset(offset)
        .limit(limite)
        .all()
    )
    response.headers["X-Total-Count"] = str(total)
    response.headers["X-Limit"] = str(limite)
    response.headers["X-Offset"] = str(offset)
    return [_serializar(f) for f in filas]
