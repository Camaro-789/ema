"""Pruebas de reportes y exportación real (Fase 5)."""
import asyncio

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_resumen_del_proyecto():
    res = peticion("GET", "/api/reportes/resumen?proyecto_id=1")
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["proyecto_id"] == 1
    assert data["elementos"]["total"] > 0
    assert "por_categoria" in data["elementos"]
    assert "puertos" in data
    assert data["puertos"]["total"] >= data["puertos"]["libres"]
    assert "salud" in data
    assert data["salud"]["total"] >= 0


def test_ocupacion_capacidad_cobertura_y_salud():
    res = peticion("GET", "/api/reportes/ocupacion?proyecto_id=1")
    assert res.status_code == 200
    ocupacion = res.json()
    assert isinstance(ocupacion, list)
    assert all("saturacion_pct" in x and "libres" in x for x in ocupacion)

    res = peticion("GET", "/api/reportes/capacidad?proyecto_id=1")
    assert res.status_code == 200
    capacidad = res.json()
    assert isinstance(capacidad, list)

    res = peticion("GET", "/api/reportes/cobertura?proyecto_id=1")
    assert res.status_code == 200
    cobertura = res.json()
    assert "cobertura_pct" in cobertura
    assert cobertura["total"] >= cobertura["con_puerto"]

    res = peticion("GET", "/api/reportes/salud?proyecto_id=1")
    assert res.status_code == 200
    salud = res.json()
    assert "hallazgos" in salud
    assert salud["total"] == len(salud["hallazgos"])


def test_exportacion_red_y_clientes():
    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=geojson")
    assert res.status_code == 200
    assert "json" in res.headers.get("content-type", "")
    data = res.json()
    assert data["type"] == "FeatureCollection"

    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=csv")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")
    assert "categoria" in res.text

    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=kml")
    assert res.status_code == 200
    assert "<kml" in res.text

    res = peticion("GET", "/api/reportes/export/clientes?proyecto_id=1&formato=csv")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")

    res = peticion("GET", "/api/reportes/export/ocupacion?proyecto_id=1")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")


def test_exportacion_formato_invalido():
    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=pdf")
    assert res.status_code == 400

def test_reporte_programado_ejecucion_manual():
    import os

    res = peticion("POST", "/api/reportes/programados", json={
        "proyecto_id": 1,
        "nombre": "Reporte programado prueba",
        "formato": "xlsx",
        "frecuencia": "diaria",
    })
    assert res.status_code == 200, res.text
    prog = res.json()
    assert prog["activo"] is True
    assert prog["proxima_ejecucion"]

    res = peticion("POST", f"/api/reportes/programados/{prog['id']}/ejecutar")
    assert res.status_code == 200, res.text
    ejecutado = res.json()
    assert ejecutado["ultimo_archivo"]
    assert os.path.exists(ejecutado["ultimo_archivo"])
    assert ejecutado["ultimo_archivo"].lower().endswith(".xlsx")

    res = peticion("GET", "/api/reportes/programados?proyecto_id=1")
    assert any(p["id"] == prog["id"] for p in res.json())

    res = peticion("DELETE", f"/api/reportes/programados/{prog['id']}")
    assert res.status_code == 200
    if os.path.exists(ejecutado["ultimo_archivo"]):
        os.remove(ejecutado["ultimo_archivo"])


def test_reporte_programado_frecuencia_invalida():
    res = peticion("POST", "/api/reportes/programados", json={
        "proyecto_id": 1, "nombre": "Malo", "formato": "csv", "frecuencia": "cada_rato",
    })
    assert res.status_code == 400

def test_exportacion_excel_xlsx():
    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=xlsx")
    assert res.status_code == 200, res.text
    assert "spreadsheetml" in res.headers.get("content-type", "")
    assert res.content[:2] == b"PK"  # archivo ZIP/XLSX

    res = peticion("GET", "/api/reportes/export/ocupacion?proyecto_id=1&formato=xlsx")
    assert res.status_code == 200, res.text
    assert res.content[:2] == b"PK"
