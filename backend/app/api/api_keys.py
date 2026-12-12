"""Claves de API por empresa (API pública, Fase E)."""
from __future__ import annotations

import hashlib
import secrets
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import ROLES, require_roles
from app.database import get_db
from app.models.tenant import ApiKey, Tenant

router = APIRouter(prefix="/api/api-keys", tags=["api-keys"])


def _tenant(usuario) -> int:
    return int(getattr(usuario, "tenant_id", 1) or 1)


def _es_plataforma(usuario) -> bool:
    return _tenant(usuario) == 1


class ApiKeyCreate(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=120)
    rol: str = Field(default="lectura", max_length=30)
    tenant_id: Optional[int] = None


def _salida(k: ApiKey) -> dict:
    return {
        "id": int(k.id),
        "tenant_id": int(k.tenant_id),
        "nombre": k.nombre,
        "prefijo": k.prefijo,
        "rol": k.rol,
        "activo": bool(k.activo),
        "creado_en": str(k.creado_en) if k.creado_en else None,
        "ultimo_uso": str(k.ultimo_uso) if k.ultimo_uso else None,
    }


@router.get("", response_model=List[dict])
def listar_api_keys(
    tenant_id: Optional[int] = None,
    db: Session = Depends(get_db),
    usuario=Depends(require_roles("admin")),
):
    tid = _tenant(usuario)
    if tenant_id is not None:
        if not _es_plataforma(usuario) and tenant_id != tid:
            raise HTTPException(403, "No puedes ver claves de otra empresa.")
        tid = tenant_id
    filas = db.query(ApiKey).filter(ApiKey.tenant_id == tid).order_by(ApiKey.id).all()
    return [_salida(k) for k in filas]


@router.post("", response_model=dict)
def crear_api_key(
    payload: ApiKeyCreate,
    db: Session = Depends(get_db),
    usuario=Depends(require_roles("admin")),
):
    rol = (payload.rol or "lectura").strip().lower()
    if rol not in ROLES:
        raise HTTPException(400, f"Rol inválido: '{rol}'. Válidos: {', '.join(ROLES)}.")

    tid = _tenant(usuario)
    if payload.tenant_id is not None and payload.tenant_id != tid:
        if not _es_plataforma(usuario):
            raise HTTPException(403, "No puedes crear claves para otra empresa.")
        tid = payload.tenant_id

    if not db.query(Tenant).filter(Tenant.id == tid).first():
        raise HTTPException(404, "Empresa no encontrada.")

    prefijo = ""
    for _ in range(5):
        candidato = secrets.token_hex(4)
        if not db.query(ApiKey).filter(ApiKey.prefijo == candidato).first():
            prefijo = candidato
            break
    if not prefijo:
        raise HTTPException(500, "No se pudo generar un prefijo único.")

    clave = f"fmk_{prefijo}_{secrets.token_urlsafe(32)}"
    fila = ApiKey(
        tenant_id=tid,
        nombre=payload.nombre.strip(),
        prefijo=prefijo,
        hash=hashlib.sha256(clave.encode("utf-8")).hexdigest(),
        rol=rol,
        activo=True,
    )
    db.add(fila)
    db.commit()
    db.refresh(fila)

    salida = _salida(fila)
    salida["clave"] = clave  # se muestra una sola vez
    return salida


@router.delete("/{key_id}")
def revocar_api_key(
    key_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(require_roles("admin")),
):
    fila = (
        db.query(ApiKey)
        .filter(ApiKey.id == key_id, ApiKey.tenant_id == _tenant(usuario))
        .first()
    )
    if not fila:
        raise HTTPException(404, "Clave no encontrada.")
    db.delete(fila)
    db.commit()
    return {"status": "ok", "eliminada": key_id}
