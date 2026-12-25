/**
 * ftth-pulsos.js
 * Motor reutilizable de pulsos animados sobre el mapa (MapLibre).
 *
 * - Un unico requestAnimationFrame + una fuente GeoJSON animada para todos los
 *   pulsos activos (evita N loops y N capas).
 * - Cada pulso dibuja DOS ondas expansivas (latido doble): la segunda sale
 *   desfasada 190 ms respecto a la primera.
 * - Limita los pulsos simultaneos (maxPulsos) para que el coste no crezca sin
 *   control si hay muchos clics seguidos; al superar el tope se descarta el
 *   pulso mas antiguo.
 * - `detener(map)` cancela el rAF, vacia la fuente y oculta la capa.
 *
 * Uso:
 *   const motor = FTTHPulsosMapa.crear({ maxPulsos: 24 });
 *   motor.lanzar(map, 'poste-1', [lon, lat], 1250);
 *   motor.detener(map);
 */
(function (global) {
  'use strict';

  const DURACION_ONDA_MS = 520;
  const DESFASE_LATIDO_MS = 190;
  const RADIO_INICIAL = 8;
  const RADIO_FINAL = 32;

  function crearMotorPulsos(opciones) {
    const opts = opciones || {};
    const sourceId = opts.sourceId || 'ftth-trazado-pulso-source';
    const layerId = opts.layerId || 'ftth-trazado-pulso-layer';
    const maxPulsos = Math.max(1, Number(opts.maxPulsos) || 24);
    const colorRelleno = opts.color || '#0284c7';
    const colorBorde = opts.strokeColor || '#0ea5e9';
    const pulsos = new Map(); // clave -> { coord, inicio, duracion }
    let frameId = null;

    function asegurarCapa(map) {
      if (!map.getSource(sourceId)) {
        map.addSource(sourceId, {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
      }
      if (!map.getLayer(layerId)) {
        map.addLayer({
          id: layerId,
          type: 'circle',
          source: sourceId,
          paint: {
            'circle-radius': ['get', 'radio'],
            'circle-color': colorRelleno,
            'circle-opacity': ['get', 'opacidad'],
            'circle-stroke-width': ['get', 'grosor_borde'],
            'circle-stroke-color': colorBorde,
            'circle-stroke-opacity': ['get', 'opacidad_borde'],
          },
        });
      } else {
        map.setLayoutProperty(layerId, 'visibility', 'visible');
      }
    }

    function detener(map) {
      if (frameId != null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(frameId);
      }
      frameId = null;
      pulsos.clear();
      if (!map) return;
      try {
        const src = map.getSource(sourceId);
        if (src && typeof src.setData === 'function') {
          src.setData({ type: 'FeatureCollection', features: [] });
        }
        if (map.getLayer(layerId)) {
          map.setLayoutProperty(layerId, 'visibility', 'none');
        }
      } catch (_) { /* estilo aún no disponible */ }
    }

    function bucle(map) {
      if (frameId != null) return;
      const paso = (ahora) => {
        if (!map.getLayer(layerId) || !map.getSource(sourceId)) {
          frameId = null;
          pulsos.clear();
          return;
        }
        const features = [];
        pulsos.forEach((pulso, clave) => {
          const transcurrido = Math.max(0, ahora - pulso.inicio);
          if (transcurrido >= pulso.duracion) {
            pulsos.delete(clave);
            return;
          }
          for (let k = 0; k < 2; k++) {
            const t = (transcurrido - k * DESFASE_LATIDO_MS) / DURACION_ONDA_MS;
            if (t < 0 || t > 1) continue;
            const eased = 1 - Math.pow(1 - t, 2);
            const opacidad = Math.pow(1 - t, 0.8);
            features.push({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: pulso.coord },
              properties: {
                radio: RADIO_INICIAL + eased * (RADIO_FINAL - RADIO_INICIAL),
                opacidad: 0.22 * opacidad,
                opacidad_borde: 0.95 * opacidad,
                grosor_borde: 2.6,
                clave,
                latido: k,
              },
            });
          }
        });
        try {
          map.getSource(sourceId).setData({ type: 'FeatureCollection', features });
        } catch (_) { /* fuente retirada */ }
        if (typeof map.triggerRepaint === 'function') map.triggerRepaint();
        if (pulsos.size > 0) {
          frameId = requestAnimationFrame(paso);
        } else {
          frameId = null;
          try {
            if (map.getLayer(layerId)) {
              map.setLayoutProperty(layerId, 'visibility', 'none');
            }
          } catch (_) { /* estilo retirado */ }
        }
      };
      frameId = requestAnimationFrame(paso);
    }

    function lanzar(map, clave, coord, duracion) {
      if (!map || !Array.isArray(coord) || coord.length < 2) return;
      const lon = Number(coord[0]);
      const lat = Number(coord[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
      const key = String(clave);
      if (!pulsos.has(key) && pulsos.size >= maxPulsos) {
        // Descartar el pulso más antiguo (Map conserva orden de inserción).
        const primera = pulsos.keys().next().value;
        if (primera !== undefined) pulsos.delete(primera);
      }
      asegurarCapa(map);
      pulsos.set(key, {
        coord: [lon, lat],
        inicio: (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(),
        duracion: Number(duracion) || 1150,
      });
      bucle(map);
    }

    return {
      sourceId,
      layerId,
      maxPulsos,
      lanzar,
      detener,
      activos: () => pulsos.size,
    };
  }

  global.FTTHPulsosMapa = Object.freeze({ crear: crearMotorPulsos });
})(ctx.modules);
