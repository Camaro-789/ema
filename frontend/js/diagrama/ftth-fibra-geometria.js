/**
 * ftth-fibra-geometria.js
 * Helpers puros de geometría y recorrido de fibra óptica: distancia Haversine,
 * normalización de trazado, selección de geometría lineal y reconciliación de
 * postes_intermedios / trazado_ruta / poste_ref_id.
 *
 * Extraído de ftth-fibra-inspector.js para que la isla React
 * (FiberInspectorIsland) no dependa del archivo legacy ni de su DOM.
 * Sin DOM ni red: apto para pruebas fuera del navegador.
 */
(function (global) {
  'use strict';

  function parseJSON(raw) {
    if (typeof raw === 'object' && raw !== null) return raw;
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch { return {}; }
    }
    return {};
  }

  /** Distancia entre dos puntos en coordenadas [lon, lat] usando la fórmula de Haversine (en metros) */
  function calcularDistanciaGeo(p1, p2) {
    if (!p1 || !p2 || p1.length < 2 || p2.length < 2) return 0;
    const R = 6371000; // radio de la Tierra en metros
    const rad = Math.PI / 180;
    const dLat = (p2[1] - p1[1]) * rad;
    const dLon = (p2[0] - p1[0]) * rad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /* ========================================================================
     RECORRIDO DE LA FIBRA (de su punto de origen a su punto final)
     Todo lo que muestra «Propiedades de fibra» se deduce del trazado real del
     cable (su LineString) y de los objetos que caen exactamente sobre él:
       · la ruta de postes por los que pasa y la distancia entre ellos,
       · la primera y la última punta,
       · la longitud total (que se informa siempre, pase o no por postes).
     ======================================================================== */

  /** Tolerancia (m) para dar por hecho que un punto del trazado cae sobre un objeto */
  const TOL_PUNTO_M = 2.0;
  /** Separación mínima (m) entre puntos consecutivos: los repetidos se funden en uno */
  const TOL_REPETIDO_M = 0.05;

  /** Categorías que pueden estar «colgadas» o atravesadas por una fibra */
  const CATS_RUTA = Object.freeze([
    'poste', 'cajanap', 'manga', 'splitter', 'fusion',
    'odf', 'olt', 'armario', 'switches', 'luminaria', 'reserva'
  ]);

  /** Etiqueta legible de un objeto (nombre propio si lo tiene; si no, tipo #número visible) */
  function nombreObjeto(props) {
    const p = props || {};
    const inst = parseJSON(p.propiedades_instancia);
    const tipo = p.tipo_nombre || p.categoria || 'Objeto';
    // El número visible es el correlativo del tipo (`numero`), no el id interno
    const numero = p.numero || inst.numero || p.id;
    return inst.nombre || inst.name || `${tipo} #${numero}`;
  }

  function esPoste(props) {
    const cat = String((props && props.categoria) || '').toLowerCase();
    return cat === 'poste' || cat === 'postes' || cat === 'post';
  }

  /**
   * Limpia el trazado: descarta coordenadas inválidas y funde los puntos
   * consecutivos repetidos (el trazado del mapa suele duplicar la coordenada
   * exacta de un poste cada vez que se marca como punto de paso).
   */
  function normalizarTrazado(coords) {
    const salida = [];
    if (!Array.isArray(coords)) return salida;
    coords.forEach(c => {
      if (!c || c.length < 2) return;
      const lon = Number(c[0]);
      const lat = Number(c[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
      const punto = [lon, lat];
      const previo = salida[salida.length - 1];
      if (previo && calcularDistanciaGeo(previo, punto) <= TOL_REPETIDO_M) return;
      salida.push(punto);
    });
    return salida;
  }

  /** Longitud total del trazado en metros */
  function longitudTrazado(coords) {
    const limpio = normalizarTrazado(coords);
    let total = 0;
    for (let i = 1; i < limpio.length; i++) total += calcularDistanciaGeo(limpio[i - 1], limpio[i]);
    return total;
  }

  /**
   * ¿La geometría es un trazado lineal? (LineString o MultiLineString)
   * El MultiLineString aparece cuando el recorte por teselas parte la línea: los
   * eventos de capa de MapLibre devuelven la geometría de LA TESELA (recortada),
   * no la del source, así que un cable puede llegar dividido en varias partes.
   */
  function esTrazadoLineal(geom) {
    return !!geom
      && (geom.type === 'LineString' || geom.type === 'MultiLineString')
      && Array.isArray(geom.coordinates);
  }

  /**
   * Coordenadas de un trazado, aceptando LineString y MultiLineString.
   * De un MultiLineString se toma LA PARTE MÁS LARGA: concatenar las partes
   * inventaría un tramo recto entre trozos separados y falsearía las distancias.
   */
  function coordsDeTrazado(geom) {
    if (!esTrazadoLineal(geom)) return [];
    if (geom.type === 'LineString') return geom.coordinates;
    let mejor = [];
    let mejorLargo = -1;
    geom.coordinates.forEach((parte) => {
      if (!Array.isArray(parte)) return;
      const largo = longitudTrazado(parte);
      if (largo > mejorLargo) { mejorLargo = largo; mejor = parte; }
    });
    return mejor;
  }

  /** Objetos puntuales que pueden estar sobre el trazado (postes, cajas, mangas…) */
  function _objetosSobreTrazado(features) {
    return (features || []).filter(f => {
      if (!f || !f.geometry || f.geometry.type !== 'Point') return false;
      if (!Array.isArray(f.geometry.coordinates) || f.geometry.coordinates.length < 2) return false;
      const p = f.properties || {};
      const cat = String(p.categoria || '').toLowerCase();
      if (cat === 'cables' || cat === 'ducto' || p.pendiente) return false;
      return CATS_RUTA.includes(cat);
    });
  }

  /**
   * Recorre el trazado de una fibra y devuelve su recorrido completo.
   * Función pura (sin DOM ni red) para poder probarla fuera del navegador.
   *
   * @param {Array<Array<number>>} coords    LineString de la fibra [lon, lat]
   * @param {Array<object>}        features  Features del proyecto (para ubicar los postes)
   */
  function resolverRecorridoFibra(coords, features, postesIntermedios, trazadoRuta) {
    const trazado = normalizarTrazado(coords);
    const objetos = _objetosSobreTrazado(features);

    // Índice de objetos montados lógicamente sobre un poste mediante poste_ref_id
    const objetosPorPosteRef = new Map();
    objetos.forEach(o => {
      const p = o.properties || {};
      const refId = Number(p.poste_ref_id);
      if (Number.isFinite(refId) && refId > 0) {
        if (!objetosPorPosteRef.has(refId)) objetosPorPosteRef.set(refId, []);
        objetosPorPosteRef.get(refId).push({
          id: p.id,
          categoria: String(p.categoria || '').toLowerCase(),
          nombre: nombreObjeto(p),
          tipo_nombre: p.tipo_nombre || '',
          distancia_m: 0
        });
      }
    });

    function _ancladosEnPoste(posteId, existentes) {
      const lista = Array.isArray(existentes) ? existentes.slice() : [];
      const porRef = objetosPorPosteRef.get(Number(posteId)) || [];
      porRef.forEach(item => {
        if (item.id !== posteId && !lista.some(x => x.id === item.id)) {
          lista.push(item);
        }
      });
      return lista;
    }

    // Distancia acumulada en cada punto del trazado
    const acumuladas = [];
    let total = 0;
    trazado.forEach((pt, i) => {
      if (i > 0) total += calcularDistanciaGeo(trazado[i - 1], pt);
      acumuladas.push(total);
    });

    // Objetos que caen encima de cada punto (armarios y postes mandan: la fibra va en ellos)
    const puntos = trazado.map((pt, i) => {
      const encima = objetos
        .map(o => ({ objeto: o, distancia_m: calcularDistanciaGeo(pt, o.geometry.coordinates) }))
        .filter(m => m.distancia_m <= TOL_PUNTO_M)
        .sort((a, b) => {
          const catA = String(a.objeto.properties && a.objeto.properties.categoria || '').toLowerCase();
          const catB = String(b.objeto.properties && b.objeto.properties.categoria || '').toLowerCase();
          const rank = c => (c === 'armario' ? 0 : (esPoste({ categoria: c }) ? 1 : 2));
          const diff = rank(catA) - rank(catB);
          if (diff !== 0) return diff;
          return a.distancia_m - b.distancia_m;
        })
        .map(m => {
          const p = m.objeto.properties || {};
          return {
            id: p.id,
            categoria: String(p.categoria || '').toLowerCase(),
            nombre: nombreObjeto(p),
            tipo_nombre: p.tipo_nombre || '',
            distancia_m: m.distancia_m
          };
        });
      const nodoPrincipal = encima.find(o => o.categoria === 'armario' || o.categoria === 'poste' || esPoste(o)) || encima[0] || null;
      return {
        orden: i + 1,
        coords: pt,
        acumulada_m: acumuladas[i],
        objetos: encima,
        poste: nodoPrincipal
      };
    });

    // Postes en orden de recorrido, con la distancia entre postes consecutivos.
    // OJO: el trazado del mapa suele dejar varios puntos pegados al mismo poste
    // (el punto exacto y el de la caja que cuelga de él). Se agrupan en un solo
    // paso y se conserva el punto más próximo al poste, que es el exacto.
    const crudos = [];
    puntos.forEach(p => {
      if (!p.poste) return;
      crudos.push({
        punto: p,
        poste: p.poste,
        otros: _ancladosEnPoste(p.poste.id, p.objetos.filter(o => o !== p.poste))
      });
    });

    const agrupados = [];
    crudos.forEach(c => {
      const previo = agrupados[agrupados.length - 1];
      if (previo && previo.poste.id === c.poste.id) {
        if (c.poste.distancia_m < previo.poste.distancia_m) {
          previo.poste = c.poste;
          previo.punto = c.punto;
        }
        c.otros.forEach(o => {
          if (!previo.otros.some(x => x.id === o.id)) previo.otros.push(o);
        });
        return;
      }
      agrupados.push({ punto: c.punto, poste: c.poste, otros: c.otros.slice() });
    });

    const postes = agrupados.map((g, i) => {
      const acumulada = g.punto.acumulada_m;
      const previo = agrupados[i - 1];
      return {
        ...g.poste,
        orden: i + 1,
        orden_trazado: g.punto.orden,
        acumulada_m: acumulada,
        paso_m: previo ? (acumulada - previo.punto.acumulada_m) : 0,
        otros: g.otros
      };
    });

    // Primera y última punta del trazado (de dónde sale y a dónde llega la fibra)
    const conObjeto = puntos.filter(p => p.objetos.length > 0);
    const primero = conObjeto.length ? conObjeto[0] : null;
    const ultimo = conObjeto.length ? conObjeto[conObjeto.length - 1] : null;

    // ── Ruta FÍSICA del trazado (postes_intermedios reconciliada con trazado_ruta y extremos geométricos) ──
    const intermediosRaw = Array.isArray(postesIntermedios)
      ? postesIntermedios.map(n => Number(n)).filter(n => Number.isFinite(n) && n > 0)
      : [];
    const intermedios = [];
    intermediosRaw.forEach(id => {
      if (intermedios[intermedios.length - 1] !== id) intermedios.push(id);
    });

    if (intermedios.length > 0) {
      // Si el primer vértice cae sobre un poste/armario que faltó registrar al inicio de postes_intermedios
      if (postes.length > 0 && postes[0].orden_trazado === 1 && !intermedios.includes(Number(postes[0].id))) {
        intermedios.unshift(Number(postes[0].id));
      }
      // Si trazado_ruta o el último vértice termina en un poste/armario que faltó al final
      let idFinRuta = null;
      if (Array.isArray(trazadoRuta) && trazadoRuta.length > 0) {
        for (let idx = trazadoRuta.length - 1; idx >= 0; idx--) {
          const pid = Number(trazadoRuta[idx] && trazadoRuta[idx].poste);
          if (Number.isFinite(pid) && pid > 0) { idFinRuta = pid; break; }
        }
      }
      if (!idFinRuta && postes.length > 0 && postes[postes.length - 1].orden_trazado === trazado.length) {
        idFinRuta = Number(postes[postes.length - 1].id);
      }
      if (idFinRuta && !intermedios.includes(idFinRuta)) {
        intermedios.push(idFinRuta);
      }
    }

    const geometriaPorId = new Map();
    postes.forEach(p => { if (!geometriaPorId.has(Number(p.id))) geometriaPorId.set(Number(p.id), p); });
    const objetosPuntuales = objetos;

    const postesTrazadoSinPaso = intermedios.map((id, i) => {
      const geo = geometriaPorId.get(id);
      if (geo) {
        return {
          ...geo,
          otros: _ancladosEnPoste(id, geo.otros),
          orden: i + 1,
          origen_ruta: 'trazado'
        };
      }
      const feat = objetosPuntuales.find(o => Number((o.properties || {}).id) === id);
      const propsFeat = (feat && feat.properties) || {};
      const catReal = propsFeat.categoria ? String(propsFeat.categoria).toLowerCase() : 'poste';

      // Proyectar sobre el vértice más cercano del trazado si tiene geometría
      let acumEstimada = null;
      if (feat && feat.geometry && Array.isArray(feat.geometry.coordinates) && trazado.length > 0) {
        let mejorIdx = 0;
        let mejorDist = Infinity;
        trazado.forEach((pt, idx) => {
          const d = calcularDistanciaGeo(pt, feat.geometry.coordinates);
          if (d < mejorDist) {
            mejorDist = d;
            mejorIdx = idx;
          }
        });
        acumEstimada = acumuladas[mejorIdx];
      }

      return {
        id,
        categoria: catReal,
        nombre: feat ? nombreObjeto(propsFeat) : `Poste #${id}`,
        tipo_nombre: propsFeat.tipo_nombre || '',
        paso_m: null,
        acumulada_m: acumEstimada,
        orden: i + 1,
        otros: _ancladosEnPoste(id, []),
        origen_ruta: 'trazado',
      };
    });

    const postesTrazado = postesTrazadoSinPaso.map((item, i) => {
      if (i === 0) {
        return {
          ...item,
          acumulada_m: Number.isFinite(item.acumulada_m) ? item.acumulada_m : 0,
          paso_m: 0,
        };
      }
      const prev = postesTrazadoSinPaso[i - 1];
      const acumActual = item.acumulada_m;
      const acumPrev = Number.isFinite(prev.acumulada_m) ? prev.acumulada_m : (i === 1 ? 0 : null);
      const pasoCalc = (Number.isFinite(acumActual) && Number.isFinite(acumPrev))
        ? Math.max(0, acumActual - acumPrev)
        : item.paso_m;
      return {
        ...item,
        paso_m: pasoCalc,
      };
    });

    const listaActiva = postesTrazado.length > 0 ? postesTrazado : postes;
    const distPostes = listaActiva.length >= 2 && Number.isFinite(listaActiva[listaActiva.length - 1].acumulada_m) && Number.isFinite(listaActiva[0].acumulada_m)
      ? Math.max(0, listaActiva[listaActiva.length - 1].acumulada_m - listaActiva[0].acumulada_m)
      : (postes.length >= 2 ? (postes[postes.length - 1].acumulada_m - postes[0].acumulada_m) : total);

    return {
      trazado,
      total_m: total,
      puntos,
      postes,
      postes_trazado: postesTrazado,
      ruta_trazado: postesTrazado.length > 0,
      punta_a: (primero && primero.objetos[0]) || (listaActiva.length ? listaActiva[0] : null),
      punta_b: (ultimo && ultimo.objetos[0]) || (listaActiva.length ? listaActiva[listaActiva.length - 1] : null),
      tiene_postes: listaActiva.length > 0,
      distancia_postes_m: distPostes
    };
  }

  const api = Object.freeze({
    calcularDistanciaGeo,
    normalizarTrazado,
    longitudTrazado,
    esTrazadoLineal,
    coordsDeTrazado,
    resolverRecorridoFibra,
    nombreObjeto,
    esPoste,
    objetosSobreTrazado: _objetosSobreTrazado,
  });

  global.FTTHFibraGeometria = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof ctx !== 'undefined' ? ctx.modules : globalThis);
