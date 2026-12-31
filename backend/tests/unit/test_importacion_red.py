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


def test_formats_loguea_errores_parseo_y_exportacion_wkt(caplog, monkeypatch):
    import logging
    from app.api import formats as formats_mod

    monkeypatch.setattr(formats_mod.logger, "disabled", False)

    with caplog.at_level(logging.WARNING, logger="app.api.formats"):
        csv_fc = formats_mod.parse_csv("lat,lon,nombre\nmal_lat,-72.2,P1\n7.77,mal_lon,P2\n")
        assert len(csv_fc["features"]) == 2
        assert all(f["geometry"] is None for f in csv_fc["features"])

        wkt_fc = formats_mod.parse_wkt("POINT (-72.2 7.77)\nNO_ES_WKT\n")
        assert len(wkt_fc["features"]) == 1

        res = peticion(
            "POST",
            "/api/v1/formats/export/wkt",
            json={
                "features": [
                    {"type": "Feature", "geometry": {"type": "Point", "coordinates": [-72.2, 7.77]}},
                    {"type": "Feature", "geometry": {"type": "GeometriaInvalida", "coordinates": []}},
                ]
            },
        )
        assert res.status_code == 200, res.text
        assert "POINT (-72.2 7.77)" in res.json()["content"]

    mensajes = [r.getMessage() for r in caplog.records if r.levelno >= logging.WARNING]
    assert any("mal_lat" in m for m in mensajes)
    assert any("mal_lon" in m for m in mensajes)
    assert any("WKT inválido" in m for m in mensajes)
    assert any("Geometría inválida al exportar a WKT" in m for m in mensajes)

