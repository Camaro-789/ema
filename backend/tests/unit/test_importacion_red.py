"""Importación persistente de geometrías a la red (Fase B)."""
import asyncio

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _tipo(categoria: str, proyecto_id: int = 1) -> int:
    res = peticion("GET", f"/api/tipos/{categoria}?proyecto_id={proyecto_id}")
    assert res.status_code == 200, res.text
    return int(res.json()[0]["id"])


def _contar(proyecto_id: int = 1) -> int:
    res = peticion("GET", f"/api/elementos/todos?proyecto_id={proyecto_id}")
    assert res.status_code == 200
    return len(res.json().get("features") or [])


def test_importar_red_puntos_y_dedupe():
    tipo_id = _tipo("poste")
    antes = _contar()
    features = [
        {"type": "Feature", "geometry": {"type": "Point", "coordinates": [-69.111111, 9.111111]},
         "properties": {"name": "IMPORTADO A"}},
        # Mismo punto y mismo nombre: debe omitirse.
        {"type": "Feature", "geometry": {"type": "Point", "coordinates": [-69.111111, 9.111111]},
         "properties": {"name": "IMPORTADO A"}},
        {"type": "Feature", "geometry": {"type": "Point", "coordinates": [-69.222222, 9.222222]},
         "properties": {"name": "IMPORTADO B"}},
    ]
    res = peticion("POST", "/api/v1/formats/importar-red", json={
        "proyecto_id": 1, "tipo_id": tipo_id, "categoria": "poste",
        "features": features, "deduplicar": True,
    })
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["creados"] == 2, data
    assert data["omitidos"] == 1, data
    assert len(data["creados_ids"]) == 2
    assert _contar() == antes + 2

    # Verificar nombre importado y limpiar.
    todos = peticion("GET", "/api/elementos/todos?proyecto_id=1").json()["features"]
    por_id = {f["properties"]["id"]: f for f in todos}
    nombres = {
        (por_id[i]["properties"].get("propiedades_instancia") or {}).get("nombre")
        for i in data["creados_ids"]
    }
    assert "IMPORTADO A" in nombres and "IMPORTADO B" in nombres

    for i in data["creados_ids"]:
        peticion("DELETE", f"/api/elementos/{i}")
    assert _contar() == antes


def test_importar_red_rechaza_geometria_incompatible():
    tipo_id = _tipo("poste")
    res = peticion("POST", "/api/v1/formats/importar-red", json={
        "proyecto_id": 1, "tipo_id": tipo_id, "categoria": "poste",
        "features": [{"type": "Feature",
                      "geometry": {"type": "LineString",
                                   "coordinates": [[-69.3, 9.3], [-69.31, 9.31]]},
                      "properties": {"name": "LINEA COMO POSTE"}}],
        "deduplicar": True,
    })
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["creados"] == 0
    assert data["errores"]


def test_importar_red_tipo_de_otra_categoria():
    tipo_armario = _tipo("armario")
    res = peticion("POST", "/api/v1/formats/importar-red", json={
        "proyecto_id": 1, "tipo_id": tipo_armario, "categoria": "poste",
        "features": [{"type": "Feature", "geometry": {"type": "Point", "coordinates": [-69.4, 9.4]},
                      "properties": {"name": "MAL"}}],
    })
    assert res.status_code == 400
    assert "no 'poste'" in res.json()["detail"] or "tipo" in res.json()["detail"].lower()
