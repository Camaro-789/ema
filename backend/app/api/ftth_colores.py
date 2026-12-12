from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.auth import usuario_actual
from app.database import get_db
from app.models.ftth_models import FtthColor
from app.tenant import proyecto_del_tenant

router = APIRouter(prefix="/api/colores", tags=["ftth-colores"])

OZMAP_COLORES_DEFAULTS = [
    ("1 Azul", "#0000ff"),
    ("10 Morado", "#800080"),
    ("11 Violeta", "#ee82ee"),
    ("12 Cielo", "#00bfff"),
    ("2 Naranja", "#ff8000"),
    ("3 Verde", "#008000"),
    ("4 Marron", "#8b4513"),
    ("5 Gris", "#808080"),
    ("6 Blanco", "#ffffff"),
    ("7 Rojo", "#ff0000"),
    ("8 Negro", "#000000"),
    ("9 Amarillo", "#ffff00"),
    ("Amarillo", "#ffff00"),
    ("Azul", "#0000ff"),
    ("Blanco", "#ffffff"),
    ("MAGENTA", "#ff00ff"),
    ("NEGRO", "#000000"),
    ("Naranja", "#ffa500"),
    ("Púrpura", "#800080"),
    ("Rojo", "#ff0000"),
    ("VERDE", "#00ff00"),
    ("Verde", "#008000"),
]


def _tenant(usuario) -> int:
    return int(getattr(usuario, "tenant_id", 1) or 1)


def _sembrar_colores(db: Session, proyecto_id: int, tenant_id: int):
    for nom, hx in OZMAP_COLORES_DEFAULTS:
        db.add(FtthColor(proyecto_id=proyecto_id, tenant_id=tenant_id, nombre=nom, hex=hx))
    db.commit()


class ColorCreate(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=100)
    hex: str = Field(..., max_length=20)
    proyecto_id: Optional[int] = 1


class ColorUpdate(BaseModel):
    nombre: Optional[str] = None
    hex: Optional[str] = None


@router.get("", response_model=List[dict])
def listar_colores(
    proyecto_id: Optional[int] = 1,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    pid = proyecto_id or 1
    proyecto_del_tenant(db, pid, usuario)
    tid = _tenant(usuario)

    total = (
        db.query(FtthColor)
        .filter(FtthColor.proyecto_id == pid, FtthColor.tenant_id == tid)
        .count()
    )
    if total == 0:
        _sembrar_colores(db, pid, tid)

    colores = (
        db.query(FtthColor)
        .filter(FtthColor.proyecto_id == pid, FtthColor.tenant_id == tid)
        .order_by(FtthColor.nombre)
        .all()
    )
    return [
        {
            "id": c.id,
            "proyecto_id": c.proyecto_id,
            "nombre": c.nombre,
            "hex": c.hex,
            "creado_en": str(c.creado_en) if c.creado_en else None,
        }
        for c in colores
    ]


@router.post("", response_model=dict)
def crear_color(payload: ColorCreate, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    nombre_limpio = payload.nombre.strip()
    if not nombre_limpio:
        raise HTTPException(400, "El nombre del color no puede estar vacío.")

    pid = payload.proyecto_id or 1
    proyecto_del_tenant(db, pid, usuario)
    tid = _tenant(usuario)

    existente = (
        db.query(FtthColor)
        .filter(
            FtthColor.proyecto_id == pid,
            FtthColor.tenant_id == tid,
            FtthColor.nombre.ilike(nombre_limpio),
        )
        .first()
    )
    if existente:
        existente.hex = payload.hex
        db.commit()
        db.refresh(existente)
        return {
            "id": existente.id,
            "proyecto_id": existente.proyecto_id,
            "nombre": existente.nombre,
            "hex": existente.hex,
            "creado_en": str(existente.creado_en) if existente.creado_en else None,
        }

    nuevo = FtthColor(proyecto_id=pid, tenant_id=tid, nombre=nombre_limpio, hex=payload.hex)
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return {
        "id": nuevo.id,
        "proyecto_id": nuevo.proyecto_id,
        "nombre": nuevo.nombre,
        "hex": nuevo.hex,
        "creado_en": str(nuevo.creado_en) if nuevo.creado_en else None,
    }


@router.patch("/{color_id}", response_model=dict)
def actualizar_color(
    color_id: int,
    payload: ColorUpdate,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    c = (
        db.query(FtthColor)
        .filter(FtthColor.id == color_id, FtthColor.tenant_id == _tenant(usuario))
        .first()
    )
    if not c:
        raise HTTPException(404, "Color no encontrado")
    if payload.nombre is not None:
        nom = payload.nombre.strip()
        if nom:
            c.nombre = nom
    if payload.hex is not None:
        c.hex = payload.hex
    db.commit()
    db.refresh(c)
    return {
        "id": c.id,
        "proyecto_id": c.proyecto_id,
        "nombre": c.nombre,
        "hex": c.hex,
        "creado_en": str(c.creado_en) if c.creado_en else None,
    }


@router.delete("/{color_id}")
def eliminar_color(color_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    c = (
        db.query(FtthColor)
        .filter(FtthColor.id == color_id, FtthColor.tenant_id == _tenant(usuario))
        .first()
    )
    if not c:
        raise HTTPException(404, "Color no encontrado")
    db.delete(c)
    db.commit()
    return {"status": "ok", "eliminado": color_id}
