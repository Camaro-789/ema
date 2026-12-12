"""Pruebas de exportación real de la red (botón “Exportar red”)."""
import asyncio

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_exportar_red_geojson_csv_kml():
    res = peticion("GET", "/api/export/red?proyecto_id=1&formato=geojson")
    assert res.status_code == 200
    assert "json" in res.headers.get("content-type", "")
    data = res.json()
    assert data["type"] == "FeatureCollection"
    assert len(data["features"]) > 0

    res = peticion("GET", "/api/export/red?proyecto_id=1&formato=csv")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")
    assert "categoria" in res.text

    res = peticion("GET", "/api/export/red?proyecto_id=1&formato=kml")
    assert res.status_code == 200
    assert "<kml" in res.text


def test_exportar_red_kmz_es_zip_con_doc_kml():
    import io
    import zipfile

    res = peticion("GET", "/api/export/red?proyecto_id=1&formato=kmz")
    assert res.status_code == 200
    assert "kmz" in res.headers.get("content-type", "")
    with zipfile.ZipFile(io.BytesIO(res.content)) as paquete:
        assert "doc.kml" in paquete.namelist()
        assert b"<kml" in paquete.read("doc.kml")


def test_exportar_formato_invalido():
    res = peticion("GET", "/api/export/red?proyecto_id=1&formato=shapefile")
    assert res.status_code == 400
