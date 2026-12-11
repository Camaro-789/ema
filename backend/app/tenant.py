"""Aislamiento multiempresa (tenant) en la raíz de la red.

El proyecto es la raíz: si un usuario no puede ver un proyecto, tampoco puede
ver sus elementos, tipos, carpetas, cables, puertos ni reportes. Los módulos con
`tenant_id` propio (clientes, operaciones, OLT, reportes programados) filtran
además por su columna.
"""
from __future__ import annotations

from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

import app.models.ftth_models as fisicos
from app.models.spatial import MapProject


def tenant_de(usuario: Any) -> int:
    return int(getattr(usuario, "tenant_id", 1) or 1)


def proyecto_del_tenant(db: Session, proyecto_id: int, usuario: Any) -> MapProject:
    proyecto = (
        db.query(MapProject)
        .filter(MapProject.id == proyecto_id,
                MapProject.tenant_id == tenant_de(usuario))
        .first()
    )
    if not proyecto:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")
    return proyecto


def elemento_del_tenant(db: Session, elemento_id: int, usuario: Any) -> fisicos.FtthElemento:
    elemento = (
        db.query(fisicos.FtthElemento)
        .filter(fisicos.FtthElemento.id == elemento_id,
                fisicos.FtthElemento.tenant_id == tenant_de(usuario))
        .first()
    )
    if not elemento:
        raise HTTPException(status_code=404, detail="Elemento no encontrado.")
    return elemento


def tipo_del_tenant(db: Session, tipo_id: int, usuario: Any) -> fisicos.FtthTipo:
    tipo = (
        db.query(fisicos.FtthTipo)
        .filter(fisicos.FtthTipo.id == tipo_id,
                fisicos.FtthTipo.proyecto_id.in_(
                    db.query(MapProject.id).filter(
                        MapProject.tenant_id == tenant_de(usuario)
                    )
                ))
        .first()
    )
    if not tipo:
        raise HTTPException(status_code=404, detail="Tipo no encontrado.")
    return tipo
