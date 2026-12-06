"""Autenticación, usuarios y roles (Fase 1)."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import (
    ROLES,
    crear_token,
    hash_password,
    ip_de,
    registrar_auditoria,
    require_roles,
    usuario_actual,
    verify_password,
)
from app.database import get_db
from app.models.auth import Usuario

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80)
    password: str = Field(..., min_length=1, max_length=200)


class UsuarioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tenant_id: int = 1
    username: str
    email: Optional[str] = None
    nombre: Optional[str] = None
    rol: str
    activo: bool = True
    creado_en: Optional[datetime] = None
    ultimo_acceso: Optional[datetime] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioOut


class CambioPassword(BaseModel):
    password_actual: str = Field(..., min_length=1, max_length=200)
    password_nueva: str = Field(..., min_length=8, max_length=200)


class UsuarioCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=80)
    password: str = Field(..., min_length=8, max_length=200)
    nombre: Optional[str] = Field(default=None, max_length=120)
    email: Optional[str] = Field(default=None, max_length=255)
    rol: str = Field(default="lectura", max_length=30)


class UsuarioUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, max_length=120)
    email: Optional[str] = Field(default=None, max_length=255)
    rol: Optional[str] = Field(default=None, max_length=30)
    activo: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=200)


def _validar_rol(rol: str) -> str:
    limpio = (rol or "").strip().lower()
    if limpio not in ROLES:
        raise HTTPException(
            status_code=400,
            detail=f"Rol inválido: '{rol}'. Válidos: {', '.join(ROLES)}.",
        )
    return limpio


def _buscar_usuario(db: Session, usuario_id: int) -> Usuario:
    usuario = db.query(Usuario).filter(Usuario.id == usuario_id).first()
    if not usuario:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    return usuario


@router.post("/login", response_model=TokenResponse, summary="Iniciar sesión")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    username = payload.username.strip()
    usuario = (
        db.query(Usuario)
        .filter(func.lower(Usuario.username) == username.lower())
        .first()
    )
    if not usuario or not usuario.activo or not verify_password(payload.password, usuario.password_hash):
        registrar_auditoria(
            db,
            accion="login_fallido",
            usuario_nombre=username,
            metodo="POST",
            ruta="/api/auth/login",
            estado=401,
            ip=ip_de(request),
            detalle={"username": username},
        )
        db.commit()
        raise HTTPException(status_code=401, detail="Usuario o contraseña incorrectos.")

    usuario.ultimo_acceso = datetime.now(timezone.utc)
    registrar_auditoria(
        db,
        accion="login",
        usuario=usuario,
        metodo="POST",
        ruta="/api/auth/login",
        estado=200,
        ip=ip_de(request),
    )
    db.commit()
    db.refresh(usuario)
    return TokenResponse(access_token=crear_token(usuario), usuario=UsuarioOut.model_validate(usuario))


@router.get("/me", response_model=UsuarioOut, summary="Usuario autenticado")
def me(usuario=Depends(usuario_actual)):
    return UsuarioOut.model_validate(usuario)


@router.post("/logout", summary="Cerrar sesión (el token lo descarta el cliente)")
def logout(request: Request, usuario=Depends(usuario_actual), db: Session = Depends(get_db)):
    registrar_auditoria(
        db,
        accion="logout",
        usuario=usuario,
        metodo="POST",
        ruta="/api/auth/logout",
        estado=200,
        ip=ip_de(request),
    )
    db.commit()
    return {"status": "ok"}


@router.post("/change-password", summary="Cambiar la contraseña propia")
def change_password(
    payload: CambioPassword,
    request: Request,
    usuario=Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    real = _buscar_usuario(db, int(usuario.id))
    if not verify_password(payload.password_actual, real.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual no es correcta.")
    if payload.password_actual == payload.password_nueva:
        raise HTTPException(status_code=400, detail="La contraseña nueva debe ser distinta.")
    real.password_hash = hash_password(payload.password_nueva)
    registrar_auditoria(
        db,
        accion="cambio_password",
        usuario=real,
        metodo="POST",
        ruta="/api/auth/change-password",
        estado=200,
        ip=ip_de(request),
    )
    db.commit()
    return {"status": "ok"}


# ── Administración de usuarios (solo admin) ──────────────────────────────────

@router.get("/usuarios", response_model=list[UsuarioOut], summary="Listar usuarios")
def listar_usuarios(
    _admin=Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return db.query(Usuario).order_by(Usuario.username).all()


@router.post("/usuarios", response_model=UsuarioOut, summary="Crear usuario")
def crear_usuario(
    payload: UsuarioCreate,
    request: Request,
    admin=Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    username = payload.username.strip()
    existe = db.query(Usuario).filter(func.lower(Usuario.username) == username.lower()).first()
    if existe:
        raise HTTPException(status_code=409, detail="Ese nombre de usuario ya existe.")
    usuario = Usuario(
        tenant_id=int(getattr(admin, "tenant_id", 1) or 1),
        username=username,
        nombre=(payload.nombre or "").strip() or None,
        email=(payload.email or "").strip() or None,
        password_hash=hash_password(payload.password),
        rol=_validar_rol(payload.rol),
        activo=True,
    )
    db.add(usuario)
    registrar_auditoria(
        db,
        accion="crear_usuario",
        usuario=admin,
        entidad="usuarios",
        entidad_id=username,
        metodo="POST",
        ruta="/api/auth/usuarios",
        estado=201,
        ip=ip_de(request),
        detalle={"username": username, "rol": usuario.rol},
    )
    db.commit()
    db.refresh(usuario)
    return usuario


@router.patch("/usuarios/{usuario_id}", response_model=UsuarioOut, summary="Actualizar usuario")
def actualizar_usuario(
    usuario_id: int,
    payload: UsuarioUpdate,
    request: Request,
    admin=Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    usuario = _buscar_usuario(db, usuario_id)

    if payload.rol is not None:
        nuevo_rol = _validar_rol(payload.rol)
        if int(admin.id) == usuario.id and nuevo_rol != "admin":
            raise HTTPException(status_code=400, detail="No puedes quitarte el rol admin a ti mismo.")
        usuario.rol = nuevo_rol
    if payload.activo is not None:
        if int(admin.id) == usuario.id and not payload.activo:
            raise HTTPException(status_code=400, detail="No puedes desactivar tu propio usuario.")
        usuario.activo = bool(payload.activo)
    if payload.nombre is not None:
        usuario.nombre = payload.nombre.strip() or None
    if payload.email is not None:
        usuario.email = payload.email.strip() or None
    if payload.password:
        usuario.password_hash = hash_password(payload.password)

    registrar_auditoria(
        db,
        accion="actualizar_usuario",
        usuario=admin,
        entidad="usuarios",
        entidad_id=usuario_id,
        metodo="PATCH",
        ruta=f"/api/auth/usuarios/{usuario_id}",
        estado=200,
        ip=ip_de(request),
        detalle={"campos": [k for k, v in payload.model_dump().items() if v is not None]},
    )
    db.commit()
    db.refresh(usuario)
    return usuario


@router.delete("/usuarios/{usuario_id}", summary="Eliminar usuario")
def eliminar_usuario(
    usuario_id: int,
    request: Request,
    admin=Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if int(admin.id) == int(usuario_id):
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propio usuario.")
    usuario = _buscar_usuario(db, usuario_id)
    username = usuario.username
    db.delete(usuario)
    registrar_auditoria(
        db,
        accion="eliminar_usuario",
        usuario=admin,
        entidad="usuarios",
        entidad_id=usuario_id,
        metodo="DELETE",
        ruta=f"/api/auth/usuarios/{usuario_id}",
        estado=200,
        ip=ip_de(request),
        detalle={"username": username},
    )
    db.commit()
    return {"status": "eliminado"}
