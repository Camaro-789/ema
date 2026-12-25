"""Fase 4B: soporte opcional de teselas vectoriales y clustering en el mapa."""
from __future__ import annotations

import asyncio
from pathlib import Path

import httpx

from app.main import app

RAIZ = Path(__file__).resolve().parents[3]


def _texto(rel: str) -> str:
    return (RAIZ / rel).read_text(encoding="utf-8")


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_flags_de_escala_expuestos_por_la_api():
    res = peticion("GET", "/api/config/flags")
    assert res.status_code == 200, res.text
    datos = res.json()
    assert isinstance(datos.get("tiles_url"), str)
    assert isinstance(datos.get("tiles_enabled"), bool)
    assert isinstance(datos.get("clustering_enabled"), bool)
    # Por defecto el clustering es opt-in y no altera el mapa GeoJSON.
    assert datos["clustering_enabled"] is False


def test_modulo_teselas_vectoriales_opcional_y_gated():
    tiles = _texto("ui/src/lib/map/tiles.ts")
    assert not (RAIZ / "frontend/js/mapa/ftth-tiles.js").exists()
    assert "export const FTTHTilesMapa = Object.freeze" in tiles
    assert "SOURCE_ID = 'ftth-tiles'" in tiles
    assert "`${base}/${FUENTE_CAPA}/{z}/{x}/{y}`" in tiles
    assert "const FUENTE_CAPA = 'ftth_elementos'" in tiles
    assert "tiles_enabled === true" in tiles
    assert "LAYER_DUCTOS = 'ftth-tiles-ductos-layer'" in tiles
    assert "LAYER_CABLES = 'ftth-tiles-cables-layer'" in tiles
    assert "LAYER_POINTS = 'ftth-tiles-points-layer'" in tiles
    assert "'source-layer': FUENTE_CAPA" in tiles
    assert "m.setLayoutProperty(id, 'visibility', 'none')" in tiles
    assert "tiles:[plantilla()]" in tiles or "tiles: [plantilla()]" in tiles
    assert "const estiloListo" in tiles


def test_modulo_clusters_opcional_y_gated():
    clusters = _texto("ui/src/lib/map/clusters.ts")
    assert not (RAIZ / "frontend/js/mapa/ftth-clusters.js").exists()
    assert "export const FTTHClustersMapa = Object.freeze" in clusters
    assert "SOURCE_ID = 'ftth-elementos-cluster'" in clusters
    assert "cluster: true" in clusters
    assert "clusterMaxZoom: CLUSTER_MAX_ZOOM" in clusters
    assert "clustering_enabled === true" in clusters
    assert "tiles_enabled === true" in clusters
    assert "LAYER_CLUSTERS = 'ftth-clusters-layer'" in clusters
    assert "LAYER_COUNT = 'ftth-clusters-count-layer'" in clusters
    assert "setLayerZoomRange(id, CLUSTER_MAX_ZOOM, 24)" in clusters
    assert "getClusterExpansionZoom" in clusters
    assert "const estiloListo" in clusters


def test_mapa_integra_tiles_clusters_y_hidrata_features():
    mapa = _texto("ui/src/lib/map/mapa.ts")
    assert not (RAIZ / "frontend/js/mapa/ftth-mapa.js").exists()
    assert not (RAIZ / "frontend/js/ftth-flags.js").exists()
    flags = _texto("ui/src/lib/app/flags.ts")
    index = _texto("frontend/index.html")
    carpetas = _texto("ui/src/islands/LayersIsland.tsx")
    assert "FTTHTilesMapa.crear({" in mapa
    assert "FTTHClustersMapa.crear({" in mapa
    assert "function _hidratarFeatureEvento" in mapa
    assert "_actualizarEscalaMapa(" in mapa
    assert "appEvents.addEventListener('ftth:flags', _alCambiarFlagsEscala)" in mapa
    assert "_tilesMapa.capas" in mapa
    assert "_clustersMapa.actualizar(map" in mapa
    assert "tiles_url: ''" in flags and "tiles_enabled: false" in flags
    assert "clustering_enabled: false" in flags
    assert "appEvents.emit('ftth:flags'" in flags
    assert "ftth-tiles-ductos-layer" in carpetas
    assert "ftth-tiles-points-layer" in carpetas
    plugin = _texto("ui/vite-legacy-plugin.ts")
    adapters = _texto("ui/src/lib/legacy/adapters.ts")
    assert "legacyContext.modules.FTTHTilesMapa = FTTHTilesMapa" in adapters
    assert "legacyContext.modules.FTTHClustersMapa = FTTHClustersMapa" in adapters
    assert "legacyContext.modules.FTTHMapa = FTTHMapa" in adapters
    assert "frontend/js/mapa/ftth-tiles.js" not in plugin
    assert "frontend/js/mapa/ftth-clusters.js" not in plugin
    assert "frontend/js/mapa/ftth-mapa.js" not in plugin
    assert index.count("<script") == 2  # MapLibre + bundle único de islas


def test_migracion_0016_booleano_portable_en_postgres():
    migracion = _texto("backend/migrations/versions/0016_tenants.py")
    assert "SELECT 1, 'Empresa principal', 1" not in migracion
    assert 'verdadero = "TRUE" if es_postgres else "1"' in migracion
    assert "CAST(tenant_id AS TEXT)" in migracion
