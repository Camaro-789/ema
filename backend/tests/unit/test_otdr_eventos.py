"""Eventos/fallas OTDR: registro, seguimiento y exportación KML/KMZ/GeoJSON."""
import asyncio
import io
import json
import zipfile

import httpx

from app.database import SessionLocal
from app.main import app
from app.models.otdr_eventos import EventoOtdr


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)

    return asyncio.run(_hacer())


def _limpiar(evento_id):
    db = SessionLocal()
    try:
        db.query(EventoOtdr).filter(EventoOtdr.id == evento_id).delete()
        db.commit()
    finally:
        db.close()


def _payload(**extra):
    base = {
        "proyecto_id": 1,
        "cable_nombre": "Cable 96 hilos",
        "distancia_m": 150.0,
        "longitud_cable_m": 200.0,
        "lat": 7.766,
        "lon": -72.225,
        "atenuacion_estimada_db": 0.05,
        "ubicacion_descripcion": "Entre Poste #2 (a 58.1 m) y Poste #3",
        "ruta": [[-72.2252, 7.7658], [-72.2250, 7.7659], [-72.2250, 7.7660]],
        "referencia": {
            "extremoA": {"id": 1, "categoria": "poste", "numero": 1, "etiqueta": "Poste"},
            "extremoB": {"id": 5, "categoria": "cajanap", "numero": 5, "etiqueta": "Caja NAP"},
            "postePrev": {"id": 2, "numero": 2, "distanciaM": 58.1},
            "posteNext": {"id": 3, "numero": 3, "distanciaM": 22.4},
        },
    }
    base.update(extra)
    return base


def test_registrar_listar_actualizar_y_exportar_evento_otdr():
    res = peticion("POST", "/api/otdr/eventos", json=_payload())
    assert res.status_code == 200, res.text
    evento = res.json()
    evento_id = evento["id"]
    try:
        assert evento["codigo"] == f"EV-OTDR-1-{evento_id:04d}" or evento["codigo"].startswith("EV-OTDR-1-")
        assert evento["estado"] == "abierto"
        assert evento["estado_label"] == "Abierto"
        assert evento["coordenadas"] == {"lat": 7.766, "lon": -72.225}
        assert evento["atenuacion_estimada_db"] == 0.05
        assert evento["referencia"]["extremoB"]["etiqueta"] == "Caja NAP"
        assert len(evento["ruta"]) == 3

        listado = peticion("GET", "/api/otdr/eventos?proyecto_id=1&estado=abierto").json()
        assert any(e["id"] == evento_id for e in listado)
        assert peticion("GET", "/api/otdr/eventos?proyecto_id=1&cable_id=999999").json() == []

        detalle = peticion("GET", f"/api/otdr/eventos/{evento_id}")
        assert detalle.status_code == 200
        assert detalle.json()["codigo"] == evento["codigo"]

        patch = peticion("PATCH", f"/api/otdr/eventos/{evento_id}", json={
            "estado": "en_reparacion",
            "notas": "Cuadrilla asignada",
            "responsable": "Luis",
            "severidad": "critica",
        })
        assert patch.status_code == 200, patch.text
        actualizado = patch.json()
        assert actualizado["estado"] == "en_reparacion"
        assert actualizado["estado_label"] == "En reparación"
        assert actualizado["notas"] == "Cuadrilla asignada"
        assert actualizado["responsable"] == "Luis"
        assert actualizado["severidad"] == "critica"

        assert peticion("PATCH", f"/api/otdr/eventos/{evento_id}", json={"estado": "inventado"}).status_code == 400

        kml = peticion("GET", f"/api/otdr/eventos/{evento_id}/export?formato=kml")
        assert kml.status_code == 200, kml.text
        assert "application/vnd.google-earth.kml" in kml.headers["content-type"]
        texto = kml.text
        assert "<kml" in texto and "<Placemark>" in texto
        assert f"{evento['codigo']}" in texto
        assert "-72.2250000,7.7660000,0" in texto
        assert "<LineString>" in texto and "Traza OTDR" in texto
        assert "Entre Poste #2" in texto
        assert "Cable: Cable 96 hilos" in texto
        assert "0.150 km" in texto
        assert "Atenuación teórica estimada: -0.05 dB" in texto
        assert "Caja NAP #5" in texto
        assert "EV-OTDR" in kml.headers["content-disposition"]

        geojson = peticion("GET", f"/api/otdr/eventos/{evento_id}/export?formato=geojson")
        assert geojson.status_code == 200
        data = json.loads(geojson.text)
        assert data["type"] == "FeatureCollection"
        assert len(data["features"]) == 2
        punto = data["features"][0]
        assert punto["geometry"] == {"type": "Point", "coordinates": [-72.225, 7.766]}
        assert punto["properties"]["codigo"] == evento["codigo"]
        assert punto["properties"]["estado"] == "en_reparacion"
        assert data["features"][1]["geometry"]["type"] == "LineString"

        kmz = peticion("GET", f"/api/otdr/eventos/{evento_id}/export?formato=kmz")
        assert kmz.status_code == 200
        with zipfile.ZipFile(io.BytesIO(kmz.content)) as zf:
            assert "doc.kml" in zf.namelist()
            assert b"<Placemark>" in zf.read("doc.kml")

        assert peticion("GET", f"/api/otdr/eventos/{evento_id}/export?formato=pdf").status_code == 400
    finally:
        _limpiar(evento_id)


def test_validaciones_y_errores_de_evento_otdr():
    assert peticion("POST", "/api/otdr/eventos", json=_payload(lat=120)).status_code == 400
    assert peticion("POST", "/api/otdr/eventos", json=_payload(distancia_m=-5)).status_code == 400
    assert peticion("POST", "/api/otdr/eventos", json=_payload(cable_nombre="   ")).status_code == 400
    assert peticion("POST", "/api/otdr/eventos", json=_payload(cable_id=999999)).status_code == 400
    assert peticion("POST", "/api/otdr/eventos", json=_payload(proyecto_id=999999)).status_code == 404
    assert peticion("GET", "/api/otdr/eventos/999999").status_code == 404


def test_evento_sin_ruta_ni_referencias_exporta_igual():
    res = peticion("POST", "/api/otdr/eventos", json={
        "proyecto_id": 1,
        "cable_nombre": "Cable sin referencias",
        "distancia_m": 12.5,
        "lat": 7.77,
        "lon": -72.22,
        "atenuacion_estimada_db": 0.004,
    })
    assert res.status_code == 200, res.text
    evento_id = res.json()["id"]
    try:
        kml = peticion("GET", f"/api/otdr/eventos/{evento_id}/export?formato=kml").text
        assert "<Point>" in kml and "<LineString>" not in kml
        data = peticion("GET", f"/api/otdr/eventos/{evento_id}/export?formato=geojson").json()
        assert len(data["features"]) == 1
    finally:
        _limpiar(evento_id)
