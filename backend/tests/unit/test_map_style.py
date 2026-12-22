"""El estilo del mapa usa teselas de Google y mantiene el satélite vivo."""
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
ESTILO = RAIZ / "frontend" / "map-style.json"


def test_estilo_mapa_valido_y_satelite_simple():
    datos = json.loads(ESTILO.read_text(encoding="utf-8"))
    assert datos["version"] == 8
    assert "satellite" in datos["sources"]

    capa = next(l for l in datos["layers"] if l["id"] == "satellite-tiles")
    paint = capa["paint"]
    assert capa["layout"]["visibility"] == "visible"
    for filtro in ("raster-saturation", "raster-contrast", "raster-brightness-min", "raster-brightness-max"):
        assert filtro not in paint


def test_mapa_base_google_sin_osm_ni_esri():
    datos = json.loads(ESTILO.read_text(encoding="utf-8"))
    fuentes = datos["sources"]
    assert "osm" not in fuentes
    assert set(fuentes) == {"hybrid", "satellite", "street", "terrain"}
    for nombre, source in fuentes.items():
        url = source["tiles"][0]
        assert "mt1.google.com/vt" in url, nombre
        assert "lyrs=" in url, nombre
        assert source["maxzoom"] == 19, nombre
        assert "OpenStreetMap" not in url and "arcgisonline" not in url

    ids = {l["id"]: l for l in datos["layers"]}
    for layer_id in ("hybrid-tiles", "satellite-tiles", "street-tiles", "terrain-tiles"):
        assert layer_id in ids, layer_id
    assert ids["satellite-tiles"]["layout"]["visibility"] == "visible"
    assert ids["hybrid-tiles"]["layout"]["visibility"] == "none"
    assert "osm-tiles" not in ids


def test_app_js_usa_google_y_selectores_sin_google():
    app = (RAIZ / "frontend" / "js" / "app.js").read_text(encoding="utf-8")
    assert "mt1.google.com/vt" not in app  # las URLs viven en map-style.json
    assert "OpenStreetMap contributors" not in app
    assert "nominatim" not in app.lower()
    assert "map-search-input" not in app
    assert "setupMapSearch" not in app
    assert "World_Imagery" not in app
    assert "customAttribution: '© Google'" in app
    assert "setBasemap('satellite')" in app
    for label in ("Calles", "Satélite", "Terreno", "Híbrido"):
        assert label in app
    for vista in ("street", "satellite", "terrain", "hybrid"):
        assert f'data-basemap="{vista}"' in app
    assert 'data-basemap="osm"' not in app
