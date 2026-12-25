/**
 * ftth-clusters.js
 * Clustering opcional de nodos (puntos) para mapas con miles de elementos.
 *
 * Se activa solo con el flag `clustering_enabled` y sin modo teselas. Crea una
 * fuente GeoJSON `ftth-elementos-cluster` (cluster nativo de MapLibre) y dos
 * capas de cluster; las capas de puntos individuales pasan a mostrarse a partir
 * del zoom 14. El flujo de edición y los IDs de capas existentes no cambian.
 */
(function (global) {
  'use strict';

  const SOURCE_ID = 'ftth-elementos-cluster';
  const LAYER_CLUSTERS = 'ftth-clusters-layer';
  const LAYER_COUNT = 'ftth-clusters-count-layer';
  const CLUSTER_MAX_ZOOM = 14;
  const CLUSTER_RADIUS = 50;
  const CAPAS_PUNTOS_INDIVIDUALES = Object.freeze([
    'ftth-puntos-layer',
    'ftth-estado-halo-layer',
    'ftth-cajas-mangas-layer',
    'ftth-postes-layer',
    'ftth-labels-layer',
    'ftth-cajas-mangas-labels-layer',
  ]);

  function crear(deps) {
    const d = deps || {};
    const getMap = () => (d.getMap ? d.getMap() : ctx.services.map.get());
    const getFlags = () => ((d.getFlags ? d.getFlags() : global.FTTH_FLAGS) || {});
    const listos = new WeakSet();
    const handlersCluster = new WeakMap();

    function habilitado() {
      const flags = getFlags();
      const tilesActivas = flags.tiles_enabled === true && String(flags.tiles_url || '').trim();
      return flags.clustering_enabled === true && !tilesActivas;
    }

    function estado(map) {
      const m = map || getMap();
      return {
        habilitado: habilitado(),
        activo: Boolean(m && listos.has(m)),
        sourceId: SOURCE_ID,
        layerClusters: LAYER_CLUSTERS,
        layerCount: LAYER_COUNT,
        clusterMaxZoom: CLUSTER_MAX_ZOOM,
      };
    }

    function _featuresPunto(features) {
      const salida = [];
      (features || []).forEach((f) => {
        if (!f || !f.geometry || f.geometry.type !== 'Point') return;
        const coords = f.geometry.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return;
        salida.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [Number(coords[0]), Number(coords[1])] },
          properties: {
            id: f.id != null ? f.id : (f.properties && f.properties.id),
            categoria: (f.properties && f.properties.categoria) || '',
          },
        });
      });
      return salida;
    }

    function _expansion(map, evento) {
      const f = evento && evento.features && evento.features[0];
      if (!map || !f) return;
      const clusterId = f.properties && f.properties.cluster_id;
      const src = map.getSource(SOURCE_ID);
      if (clusterId == null || !src || typeof src.getClusterExpansionZoom !== 'function') return;
      try {
        src.getClusterExpansionZoom(clusterId, (err, zoom) => {
          if (err) return;
          map.easeTo({
            center: f.geometry && f.geometry.coordinates,
            zoom: Math.min(20, Number(zoom) || (map.getZoom() + 2)),
            duration: 350,
          });
        });
      } catch (_) {}
    }

    function asegurar(map) {
      map = map || getMap();
      if (!map || !habilitado()) return false;
      try {
        const estiloListo = typeof map.isStyleLoaded !== 'function' || map.isStyleLoaded();
        if (!map.getSource(SOURCE_ID)) {
          if (!estiloListo) return false;
          map.addSource(SOURCE_ID, {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
            cluster: true,
            clusterMaxZoom: CLUSTER_MAX_ZOOM,
            clusterRadius: CLUSTER_RADIUS,
          });
        }
        const faltanCapas = !map.getLayer(LAYER_CLUSTERS) || !map.getLayer(LAYER_COUNT);
        if (faltanCapas && !estiloListo) return false;
        if (!map.getLayer(LAYER_CLUSTERS)) {
          map.addLayer({
            id: LAYER_CLUSTERS,
            type: 'circle',
            source: SOURCE_ID,
            filter: ['has', 'point_count'],
            maxzoom: CLUSTER_MAX_ZOOM,
            paint: {
              'circle-color': [
                'step', ['get', 'point_count'],
                '#0284c7', 25,
                '#0369a1', 100,
                '#075985',
              ],
              'circle-radius': [
                'step', ['get', 'point_count'],
                14, 25, 18, 100, 24,
              ],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#ffffff',
              'circle-opacity': 0.9,
            },
          });
        }
        if (!map.getLayer(LAYER_COUNT)) {
          map.addLayer({
            id: LAYER_COUNT,
            type: 'symbol',
            source: SOURCE_ID,
            filter: ['has', 'point_count'],
            maxzoom: CLUSTER_MAX_ZOOM,
            layout: {
              'text-field': ['get', 'point_count_abbreviated'],
              'text-size': 11,
              'text-allow-overlap': true,
              'text-ignore-placement': true,
            },
            paint: { 'text-color': '#ffffff' },
          });
        }
        CAPAS_PUNTOS_INDIVIDUALES.forEach((id) => {
          try {
            if (map.getLayer(id)) map.setLayerZoomRange(id, 'minzoom', CLUSTER_MAX_ZOOM);
          } catch (_) {}
        });
        if (!handlersCluster.has(map)) {
          const handler = (e) => _expansion(map, e);
          handlersCluster.set(map, handler);
          map.on('click', LAYER_CLUSTERS, handler);
        }
        listos.add(map);
        return true;
      } catch (e) {
        console.warn('[clusters] no se pudo preparar el clustering:', e && e.message);
        return false;
      }
    }

    function actualizar(map, features) {
      map = map || getMap();
      if (!map || !habilitado()) return false;
      if (!asegurar(map)) return false;
      const src = map.getSource(SOURCE_ID);
      if (!src || typeof src.setData !== 'function') return false;
      try {
        src.setData({ type: 'FeatureCollection', features: _featuresPunto(features) });
        return true;
      } catch (e) {
        console.warn('[clusters] no se pudo actualizar el origen de clusters:', e && e.message);
        return false;
      }
    }

    return {
      SOURCE_ID,
      LAYER_CLUSTERS,
      LAYER_COUNT,
      CLUSTER_MAX_ZOOM,
      capasPuntos: CAPAS_PUNTOS_INDIVIDUALES,
      habilitado,
      estado,
      asegurar,
      actualizar,
    };
  }

  global.FTTHClustersMapa = Object.freeze({ crear });
})(ctx.modules);
