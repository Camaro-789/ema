"""Panel de empresas (solo administrador de la plataforma)."""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.database import get_db
from app.models.tenant import Tenant

router = APIRouter(prefix="/api/tenants", tags=["tenants"])


def _admin_plataforma(usuario=Depends(require_roles("admin"))):
    """Solo el admin de la empresa base (tenant 1) gestiona empresas."""
    if int(getattr(usuario, "tenant_id", 1) or 1) != 1:
        raise HTTPException(
            403,
            "Solo el administrador de la plataforma puede gestionar empresas.",
        )
    return usuario


class TenantCreate(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=120)


class TenantUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=1, max_length=120)
    activo: Optional[bool] = None


def _salida(t: Tenant) -> dict:
    return {
        "id": int(t.id),
        "nombre": t.nombre,
        "activo": bool(t.activo),
        "creado_en": str(t.creado_en) if t.creado_en else None,
    }


@router.get("", response_model=List[dict])
def listar_tenants(db: Session = Depends(get_db), _admin=Depends(_admin_plataforma)):
    filas = db.query(Tenant).order_by(Tenant.id).all()
    return [_salida(t) for t in filas]


@router.post("", response_model=dict)
def crear_tenant(
    payload: TenantCreate,
    db: Session = Depends(get_db),
    _admin=Depends(_admin_plataforma),
):
    nombre = payload.nombre.strip()
    if not nombre:
        raise HTTPException(400, "El nombre de la empresa no puede estar vacío.")
    if db.query(Tenant).filter(Tenant.nombre.ilike(nombre)).first():
        raise HTTPException(409, "Ya existe una empresa con ese nombre.")
    t = Tenant(nombre=nombre, activo=True)
    db.add(t)
    db.commit()
    db.refresh(t)
    return _salida(t)


@router.patch("/{tenant_id}", response_model=dict)
def actualizar_tenant(
    tenant_id: int,
    payload: TenantUpdate,
    db: Session = Depends(get_db),
    _admin=Depends(_admin_plataforma),
):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(404, "Empresa no encontrada.")
    if payload.nombre is not None:
        nombre = payload.nombre.strip()
        if not nombre:
            raise HTTPException(400, "El nombre de la empresa no puede estar vacío.")
        t.nombre = nombre
    if payload.activo is not None:
        if tenant_id == 1 and payload.activo is False:
            raise HTTPException(400, "La empresa principal no puede desactivarse.")
        t.activo = bool(payload.activo)
    db.commit()
    db.refresh(t)
    return _salida(t)
