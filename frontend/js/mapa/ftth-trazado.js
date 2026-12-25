/**
 * ftth-trazado.js
 * Helpers de trazado de cables/ductos: registro ordenado de pasos y postes,
 * preview de la línea mientras se dibuja, y avisos de colocación.
 *
 * El estado (_pendingLine, _postesIntermedios, _rutaTrazo, _modoActivo) sigue
 * viviendo en ftth-mapa.js y se inyecta mediante getters para no duplicarlo.
 */
(function (global) {
  'use strict';

  function crear(deps) {
    const d = deps || {};
    const getMap = () => d.getMap();
    const getModoActivo = () => d.getModoActivo();
    const getPendingLine = () => d.getPendingLine();
    const getRutaTrazo = () => d.getRutaTrazo();
    const getPostesIntermedios = () => d.getPostesIntermedios();

    /** Apunta un paso de la ruta del trazado (poste o punto libre) en orden. */
    function recordarPaso(paso) {
      if (!paso) return;
      const rutaTrazo = getRutaTrazo();
      if (paso.poste != null) {
        const id = Number(paso.poste);
        if (!Number.isFinite(id) || id <= 0) return;
        rutaTrazo.push({ poste: id });
        return;
      }
      const par = paso.punto;
      if (!Array.isArray(par) || par.length < 2) return;
      const lon = Number(par[0]);
      const lat = Number(par[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
      rutaTrazo.push({ punto: [lon, lat] });
    }

    /** Apunta un poste en la ruta (sin reordenar y sin repetir el anterior). */
    function recordarPoste(posteId) {
      const id = Number(posteId);
      if (!Number.isFinite(id) || id <= 0) return;
      const postes = getPostesIntermedios();
      if (postes[postes.length - 1] === id) return;
      postes.push(id);
    }

    function showPlacementHint(msg, iconCat) {
      let hint = document.getElementById('ftth-placement-hint');
      if (!hint) {
        hint = document.createElement('div');
        hint.id = 'ftth-placement-hint';
        hint.className = 'placement-hint';
        document.getElementById('map-container').appendChild(hint);
      }
      hint.textContent = '';
      if (iconCat && global.FTTHIconos) {
        const img = document.createElement('img');
        img.src = global.FTTHIconos.url(iconCat);
        img.alt = '';
        img.style.cssText = 'width:16px;height:16px;object-fit:contain;vertical-align:-3px;margin-right:6px;filter:brightness(0) invert(1);';
        hint.appendChild(img);
      }
      hint.appendChild(document.createTextNode(msg));
      hint.classList.remove('hidden');
    }

    function hidePlacementHint() {
      const hint = document.getElementById('ftth-placement-hint');
      if (hint) hint.classList.add('hidden');
    }

    function updateDuctPreview(mouseCoords) {
      const map = getMap();
      const pendingLine = getPendingLine();
      if (!map || pendingLine.length < 1) return;
      const modoActivo = getModoActivo();
      const colorLinea = (modoActivo && modoActivo.color) ? modoActivo.color : '#ff5722';

      const lineCoords = [...pendingLine];
      if (mouseCoords && Array.isArray(mouseCoords)) {
        lineCoords.push(mouseCoords);
      }

      const features = [];
      if (lineCoords.length >= 2) {
        features.push({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: lineCoords },
          properties: { tipo: 'linea' },
        });
      }
      pendingLine.forEach((pt, i) => {
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: pt },
          properties: { tipo: 'punto', primero: i === 0 },
        });
      });

      const data = { type: 'FeatureCollection', features };
      let src = map.getSource('ftth-duct-preview');
      if (!src) {
        map.addSource('ftth-duct-preview', { type: 'geojson', data });
      } else {
        src.setData(data);
      }

      if (!map.getLayer('ftth-duct-preview-layer')) {
        const isCable = modoActivo && modoActivo.categoria === 'cables';
        map.addLayer({
          id: 'ftth-duct-preview-layer',
          type: 'line',
          source: 'ftth-duct-preview',
          filter: ['==', ['get', 'tipo'], 'linea'],
          paint: {
            'line-color': colorLinea,
            'line-width': 3,
            'line-opacity': 1,
          },
        });
        if (!isCable) {
          map.setPaintProperty('ftth-duct-preview-layer', 'line-dasharray', [3, 2]);
        }
      } else {
        map.setPaintProperty('ftth-duct-preview-layer', 'line-color', colorLinea);
        const isCable = modoActivo && modoActivo.categoria === 'cables';
        if (isCable) {
          map.setPaintProperty('ftth-duct-preview-layer', 'line-dasharray', undefined);
        } else {
          map.setPaintProperty('ftth-duct-preview-layer', 'line-dasharray', [3, 2]);
        }
      }

      if (!map.getLayer('ftth-duct-preview-puntos')) {
        map.addLayer({
          id: 'ftth-duct-preview-puntos',
          type: 'circle',
          source: 'ftth-duct-preview',
          filter: ['==', ['get', 'tipo'], 'punto'],
          paint: {
            'circle-radius': 6,
            'circle-color': colorLinea,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 2,
            'circle-opacity': 1,
          },
        });
      } else {
        map.setPaintProperty('ftth-duct-preview-puntos', 'circle-color', colorLinea);
      }
    }

    function removeDuctPreview() {
      const map = getMap();
      if (!map) return;
      if (map.getLayer('ftth-duct-preview-puntos')) map.removeLayer('ftth-duct-preview-puntos');
      if (map.getLayer('ftth-duct-preview-layer')) map.removeLayer('ftth-duct-preview-layer');
      if (map.getSource('ftth-duct-preview')) map.removeSource('ftth-duct-preview');
    }

    return {
      recordarPaso,
      recordarPoste,
      showPlacementHint,
      hidePlacementHint,
      updateDuctPreview,
      removeDuctPreview,
    };
  }

  global.FTTHTrazadoMapa = Object.freeze({ crear });
})(ctx.modules);
