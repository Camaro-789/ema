"""Aislamiento multiempresa en la raíz (proyectos y elementos)."""
import asyncio
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException

from app.database import SessionLocal
from app.main import app
from app.models.ftth_models import FtthElemento
from app.models.spatial import MapProject
from app.tenant import elemento_del_tenant, proyecto_del_tenant


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_aislamiento_de_proyectos_y_elementos():
    db = SessionLocal()
    proyecto = MapProject(
        tenant_id=2,
        name="Proyecto Tenant 2",
        center_lat=7.0,
        center_lon=-72.0,
        zoom=12,
    )
    db.add(proyecto)
    db.commit()
    db.refresh(proyecto)
    elemento = FtthElemento(
        tenant_id=2,
        proyecto_id=proyecto.id,
        tipo_id=1,
        categoria="poste",
        lat=7.0,
        lon=-72.0,
        propiedades_instancia={"nombre": "Poste tenant 2"},
    )
    db.add(elemento)
    db.commit()
    db.refresh(elemento)

    try:
        usuario1 = SimpleNamespace(id=1, tenant_id=1, rol="admin")
        usuario2 = SimpleNamespace(id=2, tenant_id=2, rol="admin")

        with pytest.raises(HTTPException) as exc:
            proyecto_del_tenant(db, proyecto.id, usuario1)
        assert exc.value.status_code == 404

        assert proyecto_del_tenant(db, proyecto.id, usuario2).id == proyecto.id
        assert elemento_del_tenant(db, elemento.id, usuario2).id == elemento.id

        with pytest.raises(HTTPException):
            elemento_del_tenant(db, elemento.id, usuario1)

        # API con el usuario de desarrollo (tenant 1): no debe ver el proyecto 2.
        res = peticion("GET", "/api/v1/maps/projects")
        assert res.status_code == 200
        ids = {p["id"] for p in res.json()}
        assert proyecto.id not in ids

        res = peticion("GET", f"/api/elementos/todos?proyecto_id={proyecto.id}")
        assert res.status_code == 404

        res = peticion("GET", f"/api/elementos/{elemento.id}")
        assert res.status_code == 404
    finally:
        db.delete(elemento)
        db.delete(proyecto)
        db.commit()
        db.close()
