"""Asignación automática de `tenant_id` en tablas hijas.

Cualquier objeto nuevo que tenga `proyecto_id` y una columna `tenant_id` vacía
hereda el tenant del proyecto antes del INSERT. Así ningún punto de creación
puede olvidar la empresa, sin repetir la lógica en 60+ sitios.

Se registra al importar este módulo (lo hace `app.main`).
"""
from __future__ import annotations

from sqlalchemy import event
from sqlalchemy.orm import Session

from app.models.spatial import MapProject


def _hereda_tenant(obj) -> bool:
    columnas = getattr(getattr(obj, "__table__", None), "columns", None)
    if columnas is None:
        return False
    return "tenant_id" in columnas and "proyecto_id" in columnas


@event.listens_for(Session, "before_flush")
def _asignar_tenant_desde_proyecto(session, flush_context, instances):
    pendientes = [
        obj for obj in session.new
        if _hereda_tenant(obj)
        and getattr(obj, "tenant_id", None) is None
        and getattr(obj, "proyecto_id", None) is not None
    ]
    if not pendientes:
        return

    cache = session.info.setdefault("_tenant_por_proyecto", {})
    with session.no_autoflush:
        for obj in pendientes:
            pid = int(obj.proyecto_id)
            if pid not in cache:
                fila = (
                    session.query(MapProject.tenant_id)
                    .filter(MapProject.id == pid)
                    .first()
                )
                cache[pid] = int(fila[0]) if fila and fila[0] is not None else 1
            obj.tenant_id = cache[pid]
