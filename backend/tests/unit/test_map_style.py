"""El estilo del mapa usa teselas de Google y mantiene el satélite vivo."""
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
ESTILO = RAIZ / "frontend" / "public" / "map-style.json"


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
    assert not (RAIZ / "frontend" / "js" / "app.js").exists()
    app = (RAIZ / "frontend" / "src" / "lib" / "app" / "basemap.ts").read_text(encoding="utf-8")
    assert "mt1.google.com/vt" not in app  # las URLs viven en map-style.json
    assert "OpenStreetMap contributors" not in app
    assert "nominatim" not in app.lower()
    assert "map-search-input" not in app
    assert "setupMapSearch" not in app
    assert "World_Imagery" not in app
    assert "customAttribution" in app and "Google" in app
    assert "setBasemap('satellite')" in app
    assert "innerHTML" not in app
    assert "importFile" not in app and "exportData" not in app
    assert "toggleBasemapMenu" not in app and "locateUser" not in app
    # Sin control nativo de zoom/brújula (panel blanco detrás del botón Capas).
    assert "NavigationControl" not in app

    # El selector de vistas (única herramienta flotante junto a Capas) es una isla React.
    isla = (RAIZ / "frontend" / "src" / "islands" / "MapBasemapIsland.tsx").read_text(encoding="utf-8")
    for label in ("Calles", "Satélite", "Terreno", "Híbrido"):
        assert label in isla
    for vista in ("street", "satellite", "terrain", "hybrid"):
        assert f'data-basemap={{id}}' in isla and f'id: "{vista}"' in isla
    assert 'data-basemap="osm"' not in isla
    assert "innerHTML" not in isla

    # La barra superior ya no tiene botones de importar/exportar/quitar capa:
    # solo el buscador de coordenadas como isla React.
    index = (RAIZ / "frontend" / "index.html").read_text(encoding="utf-8")
    for viejo in ("btn-export", "btn-import", "btn-clear", "file-import", "btn-import-red",
                  "map-quick-controls", "btn-map-zoom-out", "btn-map-geolocate"):
        assert viejo not in index
    assert 'id="coordinate-search-mount"' in index
    busqueda = (RAIZ / "frontend" / "src" / "islands" / "CoordinateSearchIsland.tsx").read_text(encoding="utf-8")
    assert "parsearCoordenadas" in busqueda and "flyTo" in busqueda
    assert "innerHTML" not in busqueda

    # El selector de vista no se superpone al panel de Capas (desplegado ni plegado).
    css = (RAIZ / "frontend" / "public" / "css" / "style.css").read_text(encoding="utf-8")
    assert "html.layers-panel-open #map-basemap-mount" in css
    assert "right: 282px" in css and "right: 92px" in css
    capas = (RAIZ / "frontend" / "src" / "islands" / "LayersIsland.tsx").read_text(encoding="utf-8")
    assert 'classList.toggle("layers-panel-open", open)' in capas
