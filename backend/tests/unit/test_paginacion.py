"""Paginación opcional de elementos (sin romper el mapa)."""
import asyncio

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_elementos_sin_limite_conserva_todo():
    res = peticion("GET", "/api/elementos/todos?proyecto_id=1")
    assert res.status_code == 200
    datos = res.json()
    assert datos["type"] == "FeatureCollection"
    assert datos["limite"] is None
    assert len(datos["features"]) == datos["total"]


def test_elementos_con_limite_y_offset():
    res = peticion("GET", "/api/elementos/todos?proyecto_id=1&limite=1&offset=0")
    assert res.status_code == 200
    datos = res.json()
    assert datos["limite"] == 1
    assert datos["offset"] == 0
    assert datos["hay_mas"] is True
    assert res.headers.get("X-Total-Count") == str(datos["total"])
    assert res.headers.get("X-Limit") == "1"
    assert res.headers.get("X-Offset") == "0"
    assert len(datos["features"]) <= 1
    assert datos["total"] >= len(datos["features"])

    res2 = peticion("GET", "/api/elementos/todos?proyecto_id=1&limite=1&offset=1")
    assert res2.status_code == 200
    datos2 = res2.json()
    assert datos2["features"][0]["properties"]["id"] != datos["features"][0]["properties"]["id"]


def test_clientes_devuelve_total_para_paginar():
    res = peticion("GET", "/api/clientes?proyecto_id=1&limite=1")
    assert res.status_code == 200
    assert res.headers.get("X-Total-Count") is not None
    assert int(res.headers["X-Total-Count"]) >= len(res.json())


def test_auditoria_devuelve_total_para_paginar():
    res = peticion("GET", "/api/auditoria?limite=1&offset=0")
    assert res.status_code == 200, res.text
    assert res.headers.get("X-Total-Count") is not None
    assert res.headers.get("X-Limit") == "1"
    assert int(res.headers["X-Total-Count"]) >= len(res.json())
