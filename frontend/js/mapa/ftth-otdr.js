/**
 * ftth-otdr.js
 * Motor OTDR del mapa (cálculo topológico, localización de falla, capas de
 * marca y pulso rojo). Se carga antes de ftth-mapa.js y expone
 * `FTTHOtdrMapa.crear(deps)` para que ftth-mapa.js mantenga su contrato
 * publico (window.FTTHMapa) sin cargar el motor dentro del mismo archivo.
 */
(function (global) {
  'use strict';

  const cats = global.FTTHCategoriasMapa;
  if (!cats) throw new Error('Falta cargar js/mapa/ftth-categorias.js antes de ftth-otdr.js');

  /**
   * @param {object} deps
   * @param {() => any} deps.getMap
   * @param {() => any[]} deps.getFeatures
   * @param {(raw:any) => object} deps.parseInstProps
   * @param {() => any} deps.getIslands
   */
  function crear(deps) {
    const getFeatures = () => (deps.getFeatures() || []);
  // ── Diagnóstico y Localización de Eventos / Fallas OTDR ───────────────────
  let _otdrPulseFrame = null;

  function _refNodoOtdr(nodoId) {
    if (nodoId == null || nodoId === '') return null;
    const id = Number(nodoId);
    if (!Number.isFinite(id)) return null;
    const feat = getFeatures().find(f => Number(f.id || (f.properties && f.properties.id)) === id);
    if (!feat || !feat.properties) {
      return { id, categoria: '', etiqueta: `Nodo #${id}`, numero: id };
    }
    const p = feat.properties;
    const inst = deps.parseInstProps(p.propiedades_instancia);
    const categoria = String(p.categoria || '').toLowerCase();
    const etiqueta = String(inst.name || inst.nombre || p.tipo_nombre || categoria || 'Nodo');
    const numero = p.numero != null ? p.numero : (feat.id != null ? feat.id : p.id);
    return { id: Number(feat.id || p.id || id), categoria, etiqueta, numero };
  }

  function _detenerPulsoOtdr() {
    if (_otdrPulseFrame != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(_otdrPulseFrame);
    }
    _otdrPulseFrame = null;
  }

  function _iniciarPulsoOtdr(map, layerId) {
    _detenerPulsoOtdr();
    if (!map || !map.getLayer(layerId)) return;
    const pulseId = layerId;
    const pointId = 'ftth-otdr-point-layer';
    const glowId = 'ftth-otdr-glow-layer';
    const pintar = (capa, propiedad, valor) => {
      try {
        if (map.getLayer(capa)) map.setPaintProperty(capa, propiedad, valor);
      } catch (_) { /* capa retirada durante el cambio de estilo */ }
    };
    const duracion = 1300;
    const inicio = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const paso = (ahora) => {
      if (!map.getLayer(pulseId)) { _otdrPulseFrame = null; return; }
      const transcurrido = Math.max(0, ahora - inicio);
      const t = (transcurrido % duracion) / duracion;
      // 1) Onda expansiva tipo latido: crece durante todo el ciclo y se
      //    desvanece lentamente para que sea visible de forma continua.
      const opacidad = Math.pow(1 - t, 0.75);
      pintar(pulseId, 'circle-radius', 10 + 34 * t);
      pintar(pulseId, 'circle-opacity', 0.28 * opacidad);
      pintar(pulseId, 'circle-stroke-opacity', 0.95 * opacidad);
      // 2) El punto central "respira" (escala 8 -> 11.5 -> 8 px) y su halo
      //    acompaña el latido para que la marca se perciba de inmediato.
      const latido = 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
      pintar(pointId, 'circle-radius', 8 + 3.5 * latido);
      pintar(glowId, 'circle-radius', 16 + 8 * latido);
      pintar(glowId, 'circle-opacity', 0.28 + 0.16 * latido);
      if (typeof map.triggerRepaint === 'function') map.triggerRepaint();
      _otdrPulseFrame = requestAnimationFrame(paso);
    };
    _otdrPulseFrame = requestAnimationFrame(paso);
  }

  function _distanciaGeoMetros(p1, p2) {
    if (!p1 || !p2) return 0;
    const rad = Math.PI / 180;
    const R = 6371000;
    const dLat = (p2[1] - p1[1]) * rad;
    const dLon = (p2[0] - p1[0]) * rad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function obtenerCablesDeNodo(nodoId) {
    const nid = Number(nodoId);
    const nodoFeat = getFeatures().find(f => Number(f.id || (f.properties && f.properties.id)) === nid);
    const posteRefId = nodoFeat && nodoFeat.properties ? Number(nodoFeat.properties.poste_ref_id) : null;

    return getFeatures().filter(f => {
      if (!f || !f.properties || f.properties.categoria !== 'cables') return false;
      const p = f.properties;
      const inst = (typeof p.propiedades_instancia === 'string')
        ? JSON.parse(p.propiedades_instancia || '{}')
        : (p.propiedades_instancia || {});
      const extA = Number(p.extremo_A_id || inst.extremo_A_id);
      const extB = Number(p.extremo_B_id || inst.extremo_B_id);
      if (extA === nid || extB === nid) return true;
      if (posteRefId && (extA === posteRefId || extB === posteRefId)) return true;
      if (posteRefId && Array.isArray(inst.postes_intermedios) && inst.postes_intermedios.map(Number).includes(posteRefId)) return true;
      return false;
    }).map(f => {
      const p = f.properties;
      const inst = (typeof p.propiedades_instancia === 'string')
        ? JSON.parse(p.propiedades_instancia || '{}')
        : (p.propiedades_instancia || {});
      const extA = Number(p.extremo_A_id || inst.extremo_A_id);
      const extB = Number(p.extremo_B_id || inst.extremo_B_id);
      let lado = 'entrada';
      if (extA === nid || (posteRefId && extA === posteRefId)) lado = 'salida';
      return {
        id: Number(f.id || p.id),
        nombre: inst.name || inst.nombre || p.tipo_nombre || `Cable #${f.id || p.id}`,
        lado,
        extremo_A_id: extA,
        extremo_B_id: extB
      };
    });
  }

  function abrirHerramientaOTDRGlobal() {
    const cables = getFeatures().filter(f => f.properties && f.properties.categoria === 'cables');
    if (!cables.length) {
      if (window.FTTHTipos) window.FTTHTipos.showToast('No hay cables de fibra óptica registrados en el proyecto activo', 'warning');
      return;
    }
    const cableOpts = cables.map(c => {
      const p = c.properties;
      const inst = deps.parseInstProps(p.propiedades_instancia);
      const cNom = inst.name || inst.nombre || p.tipo_nombre || `Cable #${c.id || p.id}`;
      let distAprox = 0;
      if (c.geometry && Array.isArray(c.geometry.coordinates)) {
        for (let i = 1; i < c.geometry.coordinates.length; i++) {
          distAprox += _distanciaGeoMetros(c.geometry.coordinates[i - 1], c.geometry.coordinates[i]);
        }
      }
      return { id: Number(c.id || p.id), nombre: cNom, distanciaAprox: distAprox };
    });
    const islands = deps.getIslands();
    if (islands && typeof islands.openOtdrModal === 'function') {
      islands.openOtdrModal({ mode: 'global', cables: cableOpts, cableId: cableOpts[0] && cableOpts[0].id });
    }
  }

  function calcularEventoOTDR(cableId, distanciaM, desdeNodoId = null, dirHint = null) {
    const feat = getFeatures().find(f => Number(f.id || (f.properties && f.properties.id)) === Number(cableId));
    if (!feat || !feat.geometry || feat.geometry.type !== 'LineString' || !Array.isArray(feat.geometry.coordinates)) {
      return null;
    }
    const coords = feat.geometry.coordinates;
    if (coords.length < 2 || !Array.isArray(coords[0]) || coords[0].length < 2) return null;

    const props = feat.properties || {};
    const inst = (typeof props.propiedades_instancia === 'string')
      ? JSON.parse(props.propiedades_instancia || '{}')
      : (props.propiedades_instancia || {});

    let revertir = false;
    if (desdeNodoId != null) {
      const extB = Number(props.extremo_B_id || inst.extremo_B_id);
      if (extB === Number(desdeNodoId)) {
        revertir = true;
      } else {
        const nodoFeat = getFeatures().find(f => Number(f.id || (f.properties && f.properties.id)) === Number(desdeNodoId));
        if (nodoFeat && nodoFeat.geometry && nodoFeat.geometry.coordinates) {
          const dInicio = _distanciaGeoMetros(nodoFeat.geometry.coordinates, coords[0]);
          const dFin = _distanciaGeoMetros(nodoFeat.geometry.coordinates, coords[coords.length - 1]);
          if (dFin < dInicio) revertir = true;
        }
      }
    } else if (dirHint === 'right' || dirHint === 'salida') {
      revertir = false;
    } else if (dirHint === 'left' || dirHint === 'entrada') {
      revertir = true;
    }

    const ruta = revertir ? [...coords].reverse() : [...coords];

    let totalM = 0;
    const segDists = [];
    for (let i = 1; i < ruta.length; i++) {
      const d = _distanciaGeoMetros(ruta[i - 1], ruta[i]);
      segDists.push(d);
      totalM += d;
    }

    const distObjetivo = Math.max(0, Number(distanciaM) || 0);
    let acumulado = 0;
    let coordFalla = ruta[ruta.length - 1];
    let segIdx = Math.max(0, ruta.length - 2);

    for (let i = 0; i < segDists.length; i++) {
      const segLen = segDists[i];
      if (acumulado + segLen >= distObjetivo) {
        segIdx = i;
        const distEnSeg = distObjetivo - acumulado;
        const ratio = segLen > 0 ? (distEnSeg / segLen) : 0;
        coordFalla = [
          ruta[i][0] + ratio * (ruta[i + 1][0] - ruta[i][0]),
          ruta[i][1] + ratio * (ruta[i + 1][1] - ruta[i][1])
        ];
        break;
      }
      acumulado += segLen;
    }

    const postes = getFeatures().filter(f => f.properties && cats.esPoste(f.properties.categoria));
    let postePrev = null;
    let posteNext = null;
    let minDPrev = Infinity;
    let minDNext = Infinity;

    postes.forEach(p => {
      const pCoords = p.geometry && p.geometry.coordinates;
      if (!pCoords) return;
      const dAlPunto = _distanciaGeoMetros(coordFalla, pCoords);
      const dAlInicio = _distanciaGeoMetros(ruta[0], pCoords);
      if (dAlInicio <= distObjetivo && dAlPunto < minDPrev) {
        minDPrev = dAlPunto;
        postePrev = p;
      }
      if (dAlInicio > distObjetivo && dAlPunto < minDNext) {
        minDNext = dAlPunto;
        posteNext = p;
      }
    });

    const attEstimadaDb = (distObjetivo / 1000.0) * 0.35;
    const extremoA = _refNodoOtdr(props.extremo_A_id || inst.extremo_A_id);
    const extremoB = _refNodoOtdr(props.extremo_B_id || inst.extremo_B_id);
    const extremoInicio = revertir ? extremoB : extremoA;
    const extremoFin = revertir ? extremoA : extremoB;
    const medicionDesde = _refNodoOtdr(desdeNodoId);
    const postePrevRef = postePrev ? {
      id: Number(postePrev.id || postePrev.properties.id),
      numero: (postePrev.properties.propiedades_instancia || {}).numero || postePrev.properties.numero || postePrev.id,
      distanciaM: minDPrev,
      etiqueta: (_refNodoOtdr(postePrev.id || postePrev.properties.id) || {}).etiqueta || ''
    } : null;
    const posteNextRef = posteNext ? {
      id: Number(posteNext.id || posteNext.properties.id),
      numero: (posteNext.properties.propiedades_instancia || {}).numero || posteNext.properties.numero || posteNext.id,
      distanciaM: minDNext,
      etiqueta: (_refNodoOtdr(posteNext.id || posteNext.properties.id) || {}).etiqueta || ''
    } : null;

    return {
      cableId: Number(cableId),
      cableNombre: inst.name || inst.nombre || props.tipo_nombre || `Cable #${cableId}`,
      distanciaM: distObjetivo,
      totalM,
      coordFalla,
      excedeLongitud: distObjetivo > totalM,
      postePrev: postePrevRef,
      posteNext: posteNextRef,
      atenuacionEstimadaDb: Number(attEstimadaDb.toFixed(2)),
      rutaRecorrida: ruta.slice(0, segIdx + 1).concat([coordFalla]),
      extremoA,
      extremoB,
      extremoInicio,
      extremoFin,
      medicionDesde,
      referencia: {
        extremoA,
        extremoB,
        extremoInicio,
        extremoFin,
        medicionDesde,
        direccion: revertir ? 'B→A' : 'A→B',
        postePrev: postePrevRef,
        posteNext: posteNextRef
      }
    };
  }

  function localizarEventoOTDR(cableId, distanciaM, desdeNodoId = null, dirHint = null) {
    const res = calcularEventoOTDR(cableId, distanciaM, desdeNodoId, dirHint);
    if (!res) {
      if (window.FTTHTipos) window.FTTHTipos.showToast('No se encontró el cable para el cálculo OTDR', 'error');
      return null;
    }

    const map = deps.getMap();
    if (!map) return res;

    const srcId = 'ftth-otdr-source';
    const pointLayerId = 'ftth-otdr-point-layer';
    const glowLayerId = 'ftth-otdr-glow-layer';
    const lineLayerId = 'ftth-otdr-line-layer';

    const geoData = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: res.coordFalla },
          properties: {
            tipo: 'evento_falla',
            titulo: `OTDR: ${res.distanciaM.toFixed(1)} m`,
            cable: res.cableNombre
          }
        },
        {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: res.rutaRecorrida },
          properties: { tipo: 'traza_otdr' }
        }
      ]
    };

    if (map.getSource(srcId)) {
      map.getSource(srcId).setData(geoData);
    } else {
      map.addSource(srcId, { type: 'geojson', data: geoData });
    }

    if (!map.getLayer(lineLayerId)) {
      map.addLayer({
        id: lineLayerId,
        type: 'line',
        source: srcId,
        filter: ['==', ['get', 'tipo'], 'traza_otdr'],
        paint: {
          'line-color': '#ef4444',
          'line-width': 4.5,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.95
        }
      });
    } else {
      map.setLayoutProperty(lineLayerId, 'visibility', 'visible');
    }

    if (!map.getLayer(glowLayerId)) {
      map.addLayer({
        id: glowLayerId,
        type: 'circle',
        source: srcId,
        filter: ['==', ['get', 'tipo'], 'evento_falla'],
        paint: {
          'circle-radius': 18,
          'circle-color': '#ef4444',
          'circle-opacity': 0.35,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#b91c1c'
        }
      });
    } else {
      map.setLayoutProperty(glowLayerId, 'visibility', 'visible');
    }

    const pulseLayerId = 'ftth-otdr-pulse-layer';
    if (!map.getLayer(pulseLayerId)) {
      map.addLayer({
        id: pulseLayerId,
        type: 'circle',
        source: srcId,
        filter: ['==', ['get', 'tipo'], 'evento_falla'],
        paint: {
          'circle-radius': 12,
          'circle-color': '#ef4444',
          'circle-opacity': 0.32,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ef4444',
          'circle-stroke-opacity': 0.9
        }
      });
    } else {
      map.setLayoutProperty(pulseLayerId, 'visibility', 'visible');
    }

    if (!map.getLayer(pointLayerId)) {
      map.addLayer({
        id: pointLayerId,
        type: 'circle',
        source: srcId,
        filter: ['==', ['get', 'tipo'], 'evento_falla'],
        paint: {
          'circle-radius': 8,
          'circle-color': '#dc2626',
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff'
        }
      });
    } else {
      map.setLayoutProperty(pointLayerId, 'visibility', 'visible');
    }
    _iniciarPulsoOtdr(map, pulseLayerId);

    map.flyTo({
      center: res.coordFalla,
      zoom: 18.5,
      duration: 1000
    });

    let detalleUbicacion = '';
    if (res.postePrev && res.posteNext) {
      detalleUbicacion = `Entre Poste #${res.postePrev.numero} (a ${res.postePrev.distanciaM.toFixed(1)} m) y Poste #${res.posteNext.numero}`;
    } else if (res.postePrev) {
      detalleUbicacion = `A ${res.postePrev.distanciaM.toFixed(1)} m del Poste #${res.postePrev.numero}`;
    } else if (res.posteNext) {
      detalleUbicacion = `A ${res.posteNext.distanciaM.toFixed(1)} m antes del Poste #${res.posteNext.numero}`;
    } else {
      detalleUbicacion = `Punto GPS: ${res.coordFalla[1].toFixed(6)}, ${res.coordFalla[0].toFixed(6)}`;
    }
    const islands = deps.getIslands();
    if (islands && typeof islands.openOtdrResult === 'function') {
      islands.openOtdrResult({
        proyectoId: Number(
          window.currentProjectId
          || (window.localStorage && localStorage.getItem('fibermap-project-id'))
          || 1
        ),
        coordFalla: res.coordFalla,
        cableId: res.cableId,
        cableNombre: res.cableNombre,
        distanciaM: res.distanciaM,
        longitudCableM: res.totalM,
        detalleUbicacion,
        atenuacionEstimadaDb: res.atenuacionEstimadaDb,
        postePrev: res.postePrev,
        posteNext: res.posteNext,
        excedeLongitud: res.excedeLongitud,
        ruta: res.rutaRecorrida,
        referencia: res.referencia,
      });
    }

    if (window.FTTHTipos) {
      window.FTTHTipos.showToast(`🎯 Evento OTDR localizado a ${res.distanciaM.toFixed(1)} m [${detalleUbicacion}]`, 'warning');
    }

    return res;
  }

  function limpiarEventoOTDR() {
    _detenerPulsoOtdr();
    const islands = deps.getIslands();
    if (islands && typeof islands.closeOtdrResult === 'function') islands.closeOtdrResult();
    const map = deps.getMap();
    if (!map) return;
    const srcId = 'ftth-otdr-source';
    const pointLayerId = 'ftth-otdr-point-layer';
    const glowLayerId = 'ftth-otdr-glow-layer';
    const pulseLayerId = 'ftth-otdr-pulse-layer';
    const lineLayerId = 'ftth-otdr-line-layer';

    if (map.getLayer(pointLayerId)) map.setLayoutProperty(pointLayerId, 'visibility', 'none');
    if (map.getLayer(glowLayerId)) map.setLayoutProperty(glowLayerId, 'visibility', 'none');
    if (map.getLayer(pulseLayerId)) map.setLayoutProperty(pulseLayerId, 'visibility', 'none');
    if (map.getLayer(lineLayerId)) map.setLayoutProperty(lineLayerId, 'visibility', 'none');
    if (map.getSource(srcId)) map.getSource(srcId).setData({ type: 'FeatureCollection', features: [] });
  }

  function abrirModalOtdrCable(props, instProps) {
    const cId = Number(props.id);
    const cNom = (instProps && (instProps.name || instProps.nombre)) || props.tipo_nombre || ('Cable #' + cId);
    const extA = instProps.extremo_A_id || props.extremo_A_id || null;
    const extB = instProps.extremo_B_id || props.extremo_B_id || null;
    const islands = deps.getIslands();
    if (islands && typeof islands.openOtdrModal === 'function') {
      islands.openOtdrModal({ mode: 'cable', cableId: cId, cableNombre: cNom, extA, extB });
    }
  }


    return {
      calcularEventoOTDR,
      localizarEventoOTDR,
      limpiarEventoOTDR,
      obtenerCablesDeNodo,
      abrirHerramientaOTDRGlobal,
      abrirModalOtdrCable,
      iniciarPulsoOtdr: _iniciarPulsoOtdr,
      detenerPulsoOtdr: _detenerPulsoOtdr,
    };
  }

  global.FTTHOtdrMapa = Object.freeze({ crear });
})(window);
