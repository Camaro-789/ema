/**
 * ftth-tiles.js
 * Adaptador opcional de teselas vectoriales (Martin / TILES_URL) para el mapa.
 *
 * Se activa solo cuando `/api/config/flags` informa `tiles_enabled` y
 * `tiles_url`. En ese modo:
 *  - crea la fuente vectorial `ftth-tiles` y capas de ductos/cables/puntos;
 *  - oculta las capas visuales GeoJSON equivalentes (la edición sigue por el
 *    source `ftth-elementos` y los endpoints actuales);
 *  - expone `activar`/`desactivar`/`estado` para pruebas y rollback inmediato.
 *
 * Sin `tiles_url` (desarrollo/SQLite) no se agrega ninguna fuente ni capa.
 */
(function (global) {
  'use strict';

  const SOURCE_ID = 'ftth-tiles';
  const LAYER_DUCTOS = 'ftth-tiles-ductos-layer';
  const LAYER_CABLES = 'ftth-tiles-cables-layer';
  const LAYER_POINTS = 'ftth-tiles-points-layer';
  const CAPAS = Object.freeze([LAYER_DUCTOS, LAYER_CABLES, LAYER_POINTS]);
  const FUENTE_CAPA = 'ftth_elementos';
  const CAPAS_GEO_VISUALES = Object.freeze([
    'ftth-ductos-layer',
    'ftth-cables-layer',
    'ftth-cables-rayado-layer',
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
    const activos = new WeakSet();

    function urlBase() {
      return String(getFlags().tiles_url || '').trim().replace(/\/+$/, '');
    }

    function habilitado() {
      const flags = getFlags();
      return Boolean(urlBase()) && flags.tiles_enabled === true;
    }

    function plantilla() {
      const base = urlBase();
      return base ? `${base}/${FUENTE_CAPA}/{z}/{x}/{y}` : '';
    }

    function estado(map) {
      const m = map || getMap();
      const base = urlBase();
      return {
        url: base,
        plantilla: plantilla(),
        habilitado: habilitado(),
        activo: Boolean(m && activos.has(m)),
        sourceId: SOURCE_ID,
        capas: CAPAS,
      };
    }

    function asegurarFuente(map) {
      if (!map || !habilitado()) return false;
      try {
        const estiloListo = typeof map.isStyleLoaded !== 'function' || map.isStyleLoaded();
        if (!map.getSource(SOURCE_ID)) {
          if (!estiloListo) return false;
          map.addSource(SOURCE_ID, {
            type: 'vector',
            tiles: [plantilla()],
            minzoom: 0,
            maxzoom: 18,
            scheme: 'xyz',
            attribution: '© FiberMap',
          });
        }
        const faltanCapas = CAPAS.some((id) => !map.getLayer(id));
        if (faltanCapas && !estiloListo) return false;
        if (!map.getLayer(LAYER_DUCTOS)) {
          map.addLayer({
            id: LAYER_DUCTOS,
            type: 'line',
            source: SOURCE_ID,
            'source-layer': FUENTE_CAPA,
            filter: ['==', ['get', 'categoria'], 'ducto'],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#ff5722',
              'line-width': 4,
              'line-dasharray': [2, 1],
              'line-opacity': 0.95,
            },
          });
        }
        if (!map.getLayer(LAYER_CABLES)) {
          map.addLayer({
            id: LAYER_CABLES,
            type: 'line',
            source: SOURCE_ID,
            'source-layer': FUENTE_CAPA,
            filter: ['==', ['get', 'categoria'], 'cables'],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['coalesce', ['get', 'color'], '#0284c7'],
              'line-width': 3.2,
              'line-opacity': 0.95,
            },
          });
        }
        if (!map.getLayer(LAYER_POINTS)) {
          map.addLayer({
            id: LAYER_POINTS,
            type: 'circle',
            source: SOURCE_ID,
            'source-layer': FUENTE_CAPA,
            filter: ['!', ['in', ['get', 'categoria'], ['literal', ['cables', 'ducto']]]],
            paint: {
              'circle-color': [
                'match', ['get', 'categoria'],
                'cajanap', '#0284c7',
                'manga', '#9333ea',
                'poste', '#64748b',
                '#64748b',
              ],
              'circle-radius': [
                'match', ['get', 'categoria'],
                'cajanap', 8.4,
                'manga', 8.4,
                6,
              ],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#ffffff',
              'circle-opacity': 0.95,
            },
          });
        }
        return true;
      } catch (e) {
        console.warn('[tiles] no se pudieron crear fuente/capas vectoriales:', e && e.message);
        return false;
      }
    }

    function activar(map, capasGeo) {
      map = map || getMap();
      if (!map || !habilitado() || !asegurarFuente(map)) return false;
      const ocultar = Array.isArray(capasGeo) ? capasGeo : CAPAS_GEO_VISUALES;
      CAPAS.forEach((id) => {
        try {
          if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible');
        } catch (_) {}
      });
      ocultar.forEach((id) => {
        try {
          if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none');
        } catch (_) {}
      });
      activos.add(map);
      return true;
    }

    function desactivar(map) {
      map = map || getMap();
      if (!map) return false;
      CAPAS.forEach((id) => {
        try {
          if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none');
        } catch (_) {}
      });
      CAPAS_GEO_VISUALES.forEach((id) => {
        try {
          if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible');
        } catch (_) {}
      });
      activos.delete(map);
      return true;
    }

    function asegurar(map) {
      map = map || getMap();
      if (!map) return false;
      if (!habilitado()) {
        if (activos.has(map)) desactivar(map);
        return false;
      }
      // Reaplica la visibilidad: las capas GeoJSON de etiquetas pueden
      // crearse después de la primera activación.
      return activar(map);
    }

    function refrescar(map) {
      map = map || getMap();
      if (!map || !habilitado()) return false;
      const estabaActivo = activos.has(map);
      CAPAS.forEach((id) => {
        try { if (map.getLayer(id)) map.removeLayer(id); } catch (_) {}
      });
      try { if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID); } catch (_) {}
      if (estabaActivo) return activar(map);
      return asegurarFuente(map);
    }

    return {
      SOURCE_ID,
      LAYER_DUCTOS,
      LAYER_CABLES,
      LAYER_POINTS,
      capas: CAPAS,
      capasGeoVisuales: CAPAS_GEO_VISUALES,
      habilitado,
      plantilla,
      urlBase,
      estado,
      asegurar,
      activar,
      desactivar,
      refrescar,
    };
  }

  global.FTTHTilesMapa = Object.freeze({ crear });
})(ctx.modules);
