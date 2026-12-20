"""Fase 4: filtros espaciales (bbox/PostGIS-fallback) y paginación determinista."""
from __future__ import annotations

import asyncio

import httpx
import pytest

from app.database import SessionLocal
from app.domain import espacial
from app.main import app
from app.models import ftth_models as models


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_parse_bbox_valida_formato_y_rangos():
    assert espacial.parse_bbox(None) is None
    assert espacial.parse_bbox(" -72.3, 7.7, -72.2, 7.8 ") == (-72.3, 7.7, -72.2, 7.8)
    for invalido in ("1,2,3", "a,b,c,d", "2,7,1,8", "1,7,2,8,9", "-181,7,2,8", "1,-91,2,8", "nan,7,2,8"):
        with pytest.raises(ValueError):
            espacial.parse_bbox(invalido)


def test_interseccion_punto_y_linea_con_bbox():
    bbox = (-72.221, 7.770, -72.2199, 7.771)
    assert espacial.bbox_contiene(bbox, -72.2201, 7.7701)
    assert not espacial.bbox_contiene(bbox, -72.3, 7.77)
    assert not espacial.bbox_contiene(bbox, None, 7.77)

    # Línea diagonal que cruza la caja aunque sus vértices estén fuera.
    linea = [[-72.222, 7.769], [-72.219, 7.772]]
    assert espacial.geometria_intersecta_bbox(linea, bbox, es_lineal=True)
    assert not espacial.geometria_intersecta_bbox([[-72.25, 7.769], [-72.24, 7.772]], bbox, es_lineal=True)

    assert espacial.elemento_intersecta_bbox({"categoria": "poste", "lat": 7.7701, "lon": -72.2201}, bbox)
    assert espacial.elemento_intersecta_bbox(
        {"categoria": "cables", "coords_json": linea, "lat": None, "lon": None}, bbox
    )
    assert not espacial.elemento_intersecta_bbox({"categoria": "poste", "lat": 0, "lon": 0}, bbox)


def test_elementos_bbox_categoria_y_paginacion_estable():
    todos = peticion("GET", "/api/elementos/todos?proyecto_id=1")
    assert todos.status_code == 200
    datos = todos.json()
    assert int(todos.headers["X-Total-Count"]) == datos["total"]
    assert datos["hay_mas"] is False

    postes = peticion("GET", "/api/elementos/todos?proyecto_id=1&categoria=POSTE")
    assert postes.status_code == 200
    dpostes = postes.json()
    assert dpostes["total"] >= 2
    assert dpostes["categoria"] == "poste"
    assert all(f["properties"]["categoria"] == "poste" for f in dpostes["features"])
    assert int(postes.headers["X-Total-Count"]) == dpostes["total"]

    # BBox alrededor del poste 1: debe excluir el resto.
    bbox = peticion("GET", "/api/elementos/todos?proyecto_id=1&bbox=-72.2202,7.7700,-72.2200,7.7702")
    assert bbox.status_code == 200, bbox.text
    dbx = bbox.json()
    ids = {f["properties"]["id"] for f in dbx["features"]}
    assert 1 in ids
    assert 2 not in ids
    assert dbx["bbox"] == [-72.2202, 7.77, -72.22, 7.7702]

    invalida = peticion("GET", "/api/elementos/todos?proyecto_id=1&bbox=1,2,3")
    assert invalida.status_code == 400

    p0 = peticion("GET", "/api/elementos/todos?proyecto_id=1&limite=2&offset=0").json()
    p1 = peticion("GET", "/api/elementos/todos?proyecto_id=1&limite=2&offset=2").json()
    assert len(p0["features"]) == 2 and len(p1["features"]) == 2
    assert p0["hay_mas"] is True
    assert [f["properties"]["id"] for f in p0["features"]] == [1, 2]
    assert [f["properties"]["id"] for f in p1["features"]] == [3, 4]


def test_elementos_bbox_lineal_en_fallback():
    with SessionLocal() as db:
        tipo = (
            db.query(models.FtthTipo)
            .filter(models.FtthTipo.proyecto_id == 1, models.FtthTipo.categoria == "cables")
            .first()
        )
        assert tipo is not None
        cable = models.FtthElemento(
            tenant_id=1,
            proyecto_id=1,
            tipo_id=tipo.id,
            categoria="cables",
            coords_json=[[-72.224, 7.774], [-72.220, 7.770]],
            propiedades_instancia={},
        )
        db.add(cable)
        db.commit()
        db.refresh(cable)
        cable_id = int(cable.id)
        try:
            res = peticion(
                "GET",
                "/api/elementos/todos?proyecto_id=1&bbox=-72.2215,7.7710,-72.2210,7.7715",
            )
            assert res.status_code == 200, res.text
            ids = {f["properties"]["id"] for f in res.json()["features"]}
            assert cable_id in ids
        finally:
            db.query(models.FtthElemento).filter(models.FtthElemento.id == cable_id).delete()
            db.commit()
