/**
 * ftth-fibra-inspector.js
 * Panel flotante estilo Apple de propiedades e inspección de cables de fibra óptica.
 * Fiel al diseño de Fibra_propiedades.htm con pestañas "Información" y "Ruta de fibra".
 */
const FTTHFibraInspector = (() => {

  let _cableId = null;
  let _catalogoEtiquetas = [];
  let _etiquetasSeleccionadas = [];

  async function _cargarCatalogoEtiquetas() {
    try {
      const pid = window.currentProjectId || 1;
    const url = window.apiUrl ? window.apiUrl(`/api/etiquetas?grupo=cables&proyecto_id=${pid}`) : `/api/etiquetas?grupo=cables&proyecto_id=${pid}`;
      const res = await fetch(url);
      if (res.ok) {
        _catalogoEtiquetas = await res.json();
      }
    } catch (e) {
      console.warn('[FTTHFibraInspector] Error cargando etiquetas:', e);
    }
  }

  function _getColorEtiqueta(nombre) {
    const enc = _catalogoEtiquetas.find(e => (e.nombre || '').toLowerCase() === (nombre || '').toLowerCase());
    return enc ? (enc.color || '#0284c7') : '#0284c7';
  }


  function _sincronizarEtiquetasConLienzo(tags) {
    try {
      const winList = [window, window.parent].filter(Boolean);
      for (const w of winList) {
        let cab = null;
        if (typeof w.cableById === 'function') cab = w.cableById(_cableId);
        if (!cab && Array.isArray(w.cables)) cab = w.cables.find(c => String(c.id) === String(_cableId));
        if (cab) {
          cab.etiquetas = [...tags];
          cab.etiqueta = tags[0] || '';
        }
        if (w.armarioDataCache && typeof w.armarioDataCache.clear === 'function') {
          w.armarioDataCache.clear();
        }
        if (typeof w.updateUI === 'function') w.updateUI();
        if (w.FTTHDiagrama && typeof w.FTTHDiagrama.boxId === 'function' && w.FTTHDiagrama.boxId()) {
          w.FTTHDiagrama.abrir(w.FTTHDiagrama.boxId());
        }
      }
    } catch (_) {}
  }

  function _renderEtiquetasUI() {
    const contenedores = [
      document.getElementById('ffi-tags-selected'),
      document.getElementById('ffi-tab-tags-selected')
    ].filter(Boolean);
    const selector = document.getElementById('ffi-field-etiquetas');

    const pillsHtml = (!_etiquetasSeleccionadas || _etiquetasSeleccionadas.length === 0)
      ? '<span class="ffi-tag-empty">Sin etiquetas asignadas</span>'
      : _etiquetasSeleccionadas.map(tag => {
          const color = _getColorEtiqueta(tag);
          return `<span class="ffi-tag-pill" style="display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:6px;border:1px solid #cbd5e1;background:#ffffff;box-shadow:0 1px 3px rgba(0,0,0,0.06);" data-tag="${escapeHtml(tag)}">` +
                 `<span style="width:9px;height:9px;border-radius:50%;background:${color};flex-shrink:0;box-shadow:0 0 0 1px rgba(0,0,0,0.2);"></span>` +
                 `<span style="font-size:11px;font-weight:600;color:#0f172a;">${escapeHtml(tag)}</span>` +
                 `<span class="ffi-tag-remove" style="color:#64748b;margin-left:3px;cursor:pointer;font-weight:bold;font-size:13px;" title="Quitar etiqueta" data-remove-tag="${escapeHtml(tag)}">&times;</span>` +
                 `</span>`;
        }).join('');

    contenedores.forEach(c => { c.innerHTML = pillsHtml; });

    if (selector) {
      const seleccionadasSet = new Set((_etiquetasSeleccionadas || []).map(t => t.toLowerCase()));
      const disponibles = (_catalogoEtiquetas || []).filter(e => !seleccionadasSet.has((e.nombre || '').toLowerCase()));
      selector.innerHTML = '<option value="">+ Seleccionar etiqueta existente...</option>' +
        disponibles.map(e => `<option value="${escapeHtml(e.nombre)}">${escapeHtml(e.nombre)}</option>`).join('');
    }
  }
  let _cableData = null;
  let _hilosData = null;
  let _rootEl = null;

  function escapeHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function parseJSON(raw) {
    if (typeof raw === 'object' && raw !== null) return raw;
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch { return {}; }
    }
    return {};
  }

  let _catalogoColoresInspector = null;
  async function _cargarColoresEnInspector(selectedVal) {
    const selColor = document.getElementById('ffi-field-color');
    const colorPicker = document.getElementById('ffi-color-picker');
    const swatch = document.getElementById('ffi-color-swatch');
    if (!selColor) return;

    if (!_catalogoColoresInspector) {
      try {
        const pid = window.currentProjectId || (window.parent && window.parent.currentProjectId) || 1;
        const url = window.apiUrl ? window.apiUrl(`/api/colores?proyecto_id=${pid}`) : `/api/colores?proyecto_id=${pid}`;
        const res = await fetch(url);
        if (res.ok) {
          _catalogoColoresInspector = await res.json();
        }
      } catch (e) {
        console.warn('[FTTHFibraInspector] Error cargando colores:', e);
      }
    }

    const items = Array.isArray(_catalogoColoresInspector) ? _catalogoColoresInspector : [];
    const valNormalizado = String(selectedVal || '').toLowerCase();

    let html = '';
    let existeEnCatalogo = false;

    items.forEach(c => {
      const hex = (c.hex || '').toLowerCase();
      if (valNormalizado && hex === valNormalizado) existeEnCatalogo = true;
      html += `<option value="${escapeHtml(c.hex)}">${escapeHtml(c.nombre || c.hex)} (${escapeHtml(c.hex)})</option>`;
    });

    if (!existeEnCatalogo && selectedVal) {
      html = `<option value="${escapeHtml(selectedVal)}" data-custom="1">Personalizado (${escapeHtml(selectedVal)})</option>` + html;
    }

    selColor.innerHTML = html;
    if (selectedVal) {
      selColor.value = selectedVal;
    } else if (items.length > 0) {
      selColor.value = items[0].hex;
    }

    const finalHex = (selColor.value && selColor.value.startsWith('#') && selColor.value.length === 7) ? selColor.value : '#0071e3';
    if (colorPicker) colorPicker.value = finalHex;
    if (swatch) swatch.style.background = finalHex;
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

  /** Ícono SVG oficial del objeto (los mismos del panel general izquierdo) */
  function _icono(categoria, size = 14, extraClass = '') {
    if (window.FTTHIconos && window.FTTHIconos.imgHtml) {
      return window.FTTHIconos.imgHtml(categoria, size, extraClass);
    }
    return '';
  }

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

  /**
   * Feature CANÓNICA de un elemento dentro del inventario del proyecto.
   * Se busca por el id de las propiedades (el id interno del elemento), que es
   * el único que comparten el mapa, el panel y la API.
   */
  function _featureEnInventario(features, id) {
    const objetivo = Number(id);
    if (!Number.isFinite(objetivo)) return null;
    return (features || []).find((f) => {
      if (!f || !f.properties) return false;
      return Number(f.properties.id) === objetivo;
    }) || null;
  }

  /** Aviso al usuario (toast si el módulo está cargado). Devuelve true si avisó. */
  function _avisar(mensaje, tipo) {
    if (window.FTTHTipos && window.FTTHTipos.showToast) {
      window.FTTHTipos.showToast(mensaje, tipo || 'warning');
      return true;
    }
    return false;
  }

  /** Deja el aviso DENTRO del panel (el usuario siempre lo ve, haya toast o no) */
  function _avisoEnPanel(mensaje) {
    const el = document.getElementById('ffi-route-list');
    if (el) el.innerHTML = `<div class="route-empty">⚠ ${escapeHtml(mensaje)}</div>`;
    _avisar(mensaje);
  }

  /** Features del proyecto activo (memoria del mapa o, si no, la API) */
  async function _featuresDelProyecto(proyectoIdFallback) {
    const mapa = window.FTTHMapa || (window.parent && window.parent.FTTHMapa) || null;
    const enMemoria = mapa
      ? (typeof mapa.obtenerFeatures === 'function'
          ? mapa.obtenerFeatures()
          : (Array.isArray(mapa._currentFeatures) ? mapa._currentFeatures : []))
      : [];
    if (Array.isArray(enMemoria) && enMemoria.length) return enMemoria;
    const pid = proyectoIdFallback || window.currentProjectId || (window.parent && window.parent.currentProjectId) || 1;
    if (!pid) return [];

    const ruta = `/api/elementos/todos?proyecto_id=${pid}`;
    try {
      const res = await fetch(window.apiUrl ? window.apiUrl(ruta) : ruta);
      if (!res.ok) return [];
      const geojson = await res.json();
      return (geojson && geojson.features) || [];
    } catch (e) {
      console.warn('[FTTHFibraInspector] No se pudieron cargar los elementos del proyecto:', e);
      return [];
    }
  }

  /** Garantiza que la estructura HTML del panel inspector exista en el DOM */
  function _ensureDOM() {
    if (_rootEl && document.getElementById('ftth-fibra-inspector-root')) return;

    _rootEl = document.createElement('div');
    _rootEl.id = 'ftth-fibra-inspector-root';
    _rootEl.className = 'inspector-root';

    _rootEl.innerHTML = `
      <div class="inspector-backdrop" id="ffi-backdrop"></div>
      <aside class="inspector" id="ffi-aside" role="dialog" aria-labelledby="ffi-title">
        <header class="inspector-header">
          <div>
            <div class="inspector-eyebrow">Propiedades de fibra</div>
            <div class="inspector-title" id="ffi-title">Cargando...</div>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <button type="button" id="ffi-toggle-expand" class="inspector-close" title="Maximizar / Reducir" style="cursor:pointer;">
              <i class="fa-solid fa-up-right-and-down-left-from-center" style="font-size:11px;"></i>
            </button>
            <button class="inspector-close" id="ffi-close" title="Cerrar">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </header>

        <nav class="segmented" role="tablist">
          <button class="active" id="ffi-tab-info" data-panel="ffi-panel-info" role="tab">
            <i class="fa-solid fa-circle-info"></i> Información
          </button>
          <button id="ffi-tab-ruta" data-panel="ffi-panel-ruta" role="tab">
            <i class="fa-solid fa-route"></i> Ruta de fibra
          </button>
        </nav>

        <div class="inspector-body">
          <!-- PANEL INFORMACIÓN -->
          <div class="panel active" id="ffi-panel-info">
            <div class="form-section-title">Identificación</div>

            <div class="field-row">
              <label>Nombre:</label>
              <div class="control">
                <input type="text" id="ffi-field-name" value="">
                <button class="btn-sync" id="ffi-btn-sync-name" title="Regenerar nombre por defecto"><i class="fa-solid fa-arrows-rotate"></i></button>
              </div>
            </div>

            <div class="field-row">
              <label>Tipo de cable:</label>
              <div class="control">
                <select id="ffi-field-tipo"></select>
              </div>
            </div>

            <div class="field-row">
              <label>Nivel:</label>
              <div class="control">
                <select id="ffi-field-nivel">
                  <option value="Distribución">Distribución</option>
                  <option value="Alimentación">Alimentación</option>
                  <option value="Acceso (Drop)">Acceso (Drop)</option>
                  <option value="Terciario">Terciario</option>
                </select>
              </div>
            </div>

            <div class="field-row" style="align-items:flex-start;">
              <label style="margin-top:6px;">Etiquetas:</label>
              <div class="control" style="flex-direction:column; align-items:stretch; gap:6px;">
                <div id="ffi-tags-selected" class="ffi-tags-container">
                  <span class="ffi-tag-empty">Sin etiquetas asignadas</span>
                </div>
                <!-- Selección rápida de existentes o abrir creador -->
                <div style="display:flex; gap:6px; width:100%;">
                  <select id="ffi-field-etiquetas" style="flex:1;">
                    <option value="">+ Seleccionar etiqueta existente...</option>
                  </select>
                  <button type="button" id="ffi-btn-nueva-etiqueta" class="btn" style="padding:5px 10px; font-size:11px; font-weight:600; white-space:nowrap; background:#0085c8; color:#ffffff; border:1px solid #0085c8; border-radius:0;" title="Crear nueva etiqueta para cables">
                    + Nueva
                  </button>
                </div>
                <!-- Mini caja para crear y guardar etiqueta en backend (grupo cables) -->
                <div id="ffi-tag-create-box" style="display:none; flex-direction:column; gap:6px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1;">
                  <div style="font-size:10px; font-weight:700; text-transform:uppercase; color:#09192d; letter-spacing:0.5px;">
                    Nueva Etiqueta (Grupo Cables)
                  </div>
                  <div style="display:flex; gap:6px; align-items:center;">
                    <input type="text" id="ffi-new-tag-name" placeholder="Nombre de etiqueta..." style="flex:1; height:30px; font-size:11.5px; padding:4px 8px; border:1px solid #cbd5e1; background:#ffffff;">
                    <input type="color" id="ffi-new-tag-color" value="#0284c7" title="Color de la etiqueta" style="width:32px; height:30px; padding:1px; cursor:pointer; border:1px solid #cbd5e1; background:#ffffff;">
                  </div>
                  <div style="display:flex; gap:4px; align-items:center; margin-top:1px;">
                    <span style="font-size:10px; color:#64748b; font-weight:600;">Colores:</span>
                    <span class="ffi-preset-dot" data-col="#0284c7" style="background:#0284c7;" title="Azul"></span>
                    <span class="ffi-preset-dot" data-col="#10b981" style="background:#10b981;" title="Verde"></span>
                    <span class="ffi-preset-dot" data-col="#f59e0b" style="background:#f59e0b;" title="Ámbar"></span>
                    <span class="ffi-preset-dot" data-col="#ef4444" style="background:#ef4444;" title="Rojo"></span>
                    <span class="ffi-preset-dot" data-col="#8b5cf6" style="background:#8b5cf6;" title="Púrpura"></span>
                    <span class="ffi-preset-dot" data-col="#06b6d4" style="background:#06b6d4;" title="Cian"></span>
                    <span class="ffi-preset-dot" data-col="#111111" style="background:#111111;" title="Negro"></span>
                  </div>
                  <div style="display:flex; justify-content:flex-end; gap:6px; margin-top:3px;">
                    <button type="button" id="ffi-btn-tag-cancel" class="btn" style="padding:4px 10px; font-size:11px; border-radius:0;">Cancelar</button>
                    <button type="button" id="ffi-btn-tag-save" class="btn btn-primary" style="padding:4px 12px; font-size:11px; background:#141414; border:1px solid #141414; color:#ffffff; border-radius:0;">
                      Crear y Guardar
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div class="field-row">
              <label>Color:</label>
              <div class="control" style="display:flex; align-items:center; gap:8px;">
                <input type="color" id="ffi-color-picker" value="#0071e3" style="width:34px; height:30px; padding:1px; cursor:pointer; border:1px solid #cbd5e1; border-radius:0 !important; background:#ffffff;" title="Barra / Selector de color">
                <div class="color-swatch" id="ffi-color-swatch" style="display:none;"></div>
                <select id="ffi-field-color" style="flex:1; border-radius:0 !important;">
                  <option value="#0071e3">Azul (#0071e3)</option>
                </select>
              </div>
            </div>

            <div class="field-row">
              <label>Estilo de trazo:</label>
              <div class="control">
                <select id="ffi-field-estilo-linea" style="border-radius:0 !important;">
                  <option value="solido">Línea continua (Sólida)</option>
                  <option value="rayado">Línea rayada (Discontinua / Troncal)</option>
                </select>
              </div>
            </div>

            <div class="divider"></div>

            <div class="form-section-title">Estado</div>
            <div class="field-row">
              <label>Implantación:</label>
              <div class="control checkbox-group">
                <label><input type="checkbox" id="ffi-chk-implantado"> Implantado</label>
                <label><input type="checkbox" id="ffi-chk-no-implantado" checked> No implantado</label>
              </div>
            </div>

            <div class="divider"></div>

            <div class="form-section-title">Trazado</div>
            <div class="two-col" style="margin-bottom:14px;">
              <div class="field-row"><label>Primera punta (A):</label><div class="control"><input type="text" id="ffi-punta-a" readonly value="—"></div></div>
              <div class="field-row"><label>Segunda punta (B):</label><div class="control"><input type="text" id="ffi-punta-b" readonly value="—"></div></div>
            </div>

            <div class="two-col" style="margin-bottom:14px;">
              <div class="field-row"><label>Postes en ruta:</label><div class="control"><input type="text" id="ffi-postes-ruta" readonly value="—"></div></div>
              <div class="field-row"><label>Distancia entre postes:</label><div class="control"><input type="text" id="ffi-dist-postes" readonly value="—"></div></div>
            </div>

            <div class="two-col" style="margin-bottom:14px;">
              <div class="field-row"><label>Buffers (Looses):</label><div class="control"><input type="text" id="ffi-looses" readonly value="1"></div></div>
              <div class="field-row"><label>Ocupación:</label><div class="control"><span class="badge-readonly" id="ffi-ocupacion-badge">0 / 12</span></div></div>
            </div>

            <div class="two-col" style="margin-bottom:14px;">
              <div class="field-row">
                <label>Longitud plana:</label>
                <div class="control">
                  <input type="text" id="ffi-longitud" value="0">
                  <select id="ffi-longitud-unit" style="max-width:66px;"><option value="m">m</option><option value="km">km</option></select>
                </div>
              </div>
              <div class="field-row">
                <label>Longitud 3D:</label>
                <div class="control">
                  <input type="text" value="—" readonly>
                </div>
              </div>
            </div>

            <div class="divider"></div>

            <div class="field-row" style="align-items:flex-start; margin-bottom:0;">
              <label>Observaciones:</label>
              <div class="control"><textarea id="ffi-observaciones" rows="3" placeholder="Notas sobre esta fibra..."></textarea></div>
            </div>
          </div>



          <!-- PANEL RUTA DE FIBRA -->
          <div class="panel" id="ffi-panel-ruta">
            <div class="form-section-title">Recorrido de la fibra</div>
            <div class="route-summary" id="ffi-route-summary">
              <!-- Dinámico -->
            </div>
            <div class="route" id="ffi-route-list">
              <!-- Dinámico -->
            </div>
          </div>
        </div>

        <footer class="inspector-footer">
          <button class="btn" id="ffi-btn-cancel">Cancelar</button>
          <button class="btn btn-primary" id="ffi-btn-save">Guardar</button>
        </footer>
      </aside>
    `;

    document.body.appendChild(_rootEl);
    _bindEvents();
  }


  let _panelDragged = false;
  function _bindDragInspector() {
    const aside = _rootEl ? _rootEl.querySelector('#ffi-aside') : null;
    const header = _rootEl ? _rootEl.querySelector('.inspector-header') : null;
    if (!aside || !header || header.__dragInit) return;
    header.__dragInit = true;
    header.style.cursor = 'grab';
    header.title = 'Arrastra para mover este panel a cualquier parte de la pantalla';

    let isDragging = false;
    let startX = 0, startY = 0;
    let initialLeft = 0, initialTop = 0;

    header.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || e.target.closest('input') || e.target.closest('select')) return;
      isDragging = true;
      _panelDragged = true;
      header.style.cursor = 'grabbing';
      startX = e.clientX;
      startY = e.clientY;
      const rect = aside.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;

      aside.style.left = initialLeft + 'px';
      aside.style.top = initialTop + 'px';
      aside.style.right = 'auto';
      aside.style.bottom = 'auto';
      aside.style.transform = 'none';
      aside.style.margin = '0';

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });

    function onMouseMove(e) {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const newLeft = Math.max(8, Math.min(window.innerWidth - aside.offsetWidth - 8, initialLeft + dx));
      const newTop = Math.max(8, Math.min(window.innerHeight - 60, initialTop + dy));
      aside.style.left = newLeft + 'px';
      aside.style.top = newTop + 'px';
    }

    function onMouseUp() {
      isDragging = false;
      header.style.cursor = 'grab';
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    }
  }

  function _bindEvents() {
    _bindDragInspector();
    if (!_rootEl) return;

    // Cerrar: solo con X, botón Cancelar, o Escape
    // (el backdrop ya no captura clics — el mapa debe seguir manejable)
    const cerrar = () => cerrarInspector();
    _rootEl.querySelector('#ffi-close')?.addEventListener('click', cerrar);

    let isFibraMaximized = false;
    let prevFibraStyle = null;
    const fibraAside = _rootEl.querySelector('#ffi-aside');
    _rootEl.querySelector('#ffi-toggle-expand')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!fibraAside) return;
      isFibraMaximized = !isFibraMaximized;
      if (isFibraMaximized) {
        prevFibraStyle = {
          width: fibraAside.style.width,
          height: fibraAside.style.height,
          maxHeight: fibraAside.style.maxHeight,
          maxWidth: fibraAside.style.maxWidth,
          top: fibraAside.style.top,
          left: fibraAside.style.left,
          right: fibraAside.style.right,
          bottom: fibraAside.style.bottom,
          borderRadius: fibraAside.style.borderRadius
        };
        fibraAside.style.transition = 'none';
        fibraAside.style.top = '10px';
        fibraAside.style.left = '10px';
        fibraAside.style.right = '10px';
        fibraAside.style.bottom = '10px';
        fibraAside.style.width = 'calc(100vw - 20px)';
        fibraAside.style.height = 'calc(100vh - 20px)';
        fibraAside.style.maxWidth = '100vw';
        fibraAside.style.maxHeight = '100vh';
        fibraAside.style.borderRadius = '6px';
      } else if (prevFibraStyle) {
        fibraAside.style.transition = 'none';
        fibraAside.style.top = prevFibraStyle.top || '14px';
        fibraAside.style.left = prevFibraStyle.left || '';
        fibraAside.style.right = prevFibraStyle.right || '14px';
        fibraAside.style.bottom = prevFibraStyle.bottom || 'auto';
        fibraAside.style.width = prevFibraStyle.width || '';
        fibraAside.style.height = prevFibraStyle.height || '';
        fibraAside.style.maxWidth = prevFibraStyle.maxWidth || '';
        fibraAside.style.maxHeight = prevFibraStyle.maxHeight || '';
        fibraAside.style.borderRadius = prevFibraStyle.borderRadius || '';
      }
    });
    _rootEl.querySelector('#ffi-btn-cancel')?.addEventListener('click', cerrar);

    // ESC para cerrar
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && _rootEl && _rootEl.classList.contains('active')) {
        cerrarInspector();
      }
    });

    // Pestañas segmentadas
    _rootEl.querySelectorAll('.segmented button').forEach(btn => {
      btn.addEventListener('click', () => {
        _rootEl.querySelectorAll('.segmented button').forEach(b => b.classList.remove('active'));
        _rootEl.querySelectorAll('.inspector-body .panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        const targetId = btn.dataset.panel;
        _rootEl.querySelector('#' + targetId)?.classList.add('active');
      });
    });

    // Checkboxes implantación mutuamente exclusivos
    const chkImp = _rootEl.querySelector('#ffi-chk-implantado');
    const chkNoImp = _rootEl.querySelector('#ffi-chk-no-implantado');
    if (chkImp && chkNoImp) {
      chkImp.addEventListener('change', () => { if (chkImp.checked) chkNoImp.checked = false; });
      chkNoImp.addEventListener('change', () => { if (chkNoImp.checked) chkImp.checked = false; });
    }

    // Manejo interactivo de Etiquetas
    const selEtiquetas = _rootEl.querySelector('#ffi-field-etiquetas');
    selEtiquetas?.addEventListener('change', () => {
      const val = selEtiquetas.value;
      if (val && !_etiquetasSeleccionadas.includes(val)) {
        _etiquetasSeleccionadas.push(val);
        _renderEtiquetasUI();
        _sincronizarEtiquetasConLienzo(_etiquetasSeleccionadas);
      }
    });

    // Delegación de clic para quitar etiquetas en ambos contenedores
    _rootEl.addEventListener('click', (e) => {
      const btnRemove = e.target.closest('[data-remove-tag]');
      if (btnRemove) {
        const tagToRemove = btnRemove.dataset.removeTag;
        _etiquetasSeleccionadas = _etiquetasSeleccionadas.filter(t => t !== tagToRemove);
        _renderEtiquetasUI();
        _sincronizarEtiquetasConLienzo(_etiquetasSeleccionadas);
      }
    });

    // Botón + Nueva: toggle de la caja para crear etiqueta
    const btnNueva = _rootEl.querySelector('#ffi-btn-nueva-etiqueta');
    const boxCreate = _rootEl.querySelector('#ffi-tag-create-box');
    const btnCancelTag = _rootEl.querySelector('#ffi-btn-tag-cancel');

    btnNueva?.addEventListener('click', () => {
      if (boxCreate) {
        const isHidden = (boxCreate.style.display === 'none' || !boxCreate.style.display);
        boxCreate.style.display = isHidden ? 'flex' : 'none';
        if (isHidden) {
          const inp = _rootEl.querySelector('#ffi-new-tag-name');
          if (inp) inp.focus();
        }
      }
    });

    btnCancelTag?.addEventListener('click', () => {
      if (boxCreate) boxCreate.style.display = 'none';
      const inp = _rootEl.querySelector('#ffi-new-tag-name');
      if (inp) inp.value = '';
    });

    // Paleta de presets de colores para nueva etiqueta
    _rootEl.querySelectorAll('.ffi-preset-dot').forEach(dot => {
      dot.addEventListener('click', () => {
        const cInp = _rootEl.querySelector('#ffi-new-tag-color');
        if (cInp) cInp.value = dot.dataset.col;
      });
    });

    const inputName = _rootEl.querySelector('#ffi-new-tag-name');
    const inputColor = _rootEl.querySelector('#ffi-new-tag-color');
    const btnSaveTag = _rootEl.querySelector('#ffi-btn-tag-save');

    btnSaveTag?.addEventListener('click', async () => {
      const nom = (inputName?.value || '').trim();
      if (!nom) {
        if (window.FTTHTipos && window.FTTHTipos.showToast) {
          window.FTTHTipos.showToast('Ingresa un nombre para la etiqueta.', 'error');
        }
        return;
      }
      const col = inputColor?.value || '#0284c7';
      try {
        const url = window.apiUrl ? window.apiUrl('/api/etiquetas') : '/api/etiquetas';
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre: nom, color: col, grupo: 'cables', proyecto_id: window.currentProjectId || 1 })
        });
        if (res.ok) {
          const creada = await res.json();
          const winList = [window, window.parent].filter(Boolean);
          for (const w of winList) {
            w._catalogoEtiquetas = w._catalogoEtiquetas || [];
            const idx = w._catalogoEtiquetas.findIndex(e => e.id === creada.id || (e.nombre || '').toLowerCase() === (creada.nombre || '').toLowerCase());
            if (idx >= 0) w._catalogoEtiquetas[idx] = creada;
            else w._catalogoEtiquetas.push(creada);
            if (typeof w.registrarColorEtiqueta === 'function') {
              w.registrarColorEtiqueta(creada.nombre, creada.color);
            }
          }
          const idx = _catalogoEtiquetas.findIndex(e => e.id === creada.id || (e.nombre || '').toLowerCase() === (creada.nombre || '').toLowerCase());
          if (idx >= 0) _catalogoEtiquetas[idx] = creada;
          else _catalogoEtiquetas.push(creada);

          if (!_etiquetasSeleccionadas.includes(creada.nombre)) {
            _etiquetasSeleccionadas.push(creada.nombre);
          }
          if (inputName) inputName.value = '';
          if (boxCreate) boxCreate.style.display = 'none';
          _renderEtiquetasUI();
          _sincronizarEtiquetasConLienzo(_etiquetasSeleccionadas);
          if (window.FTTHTipos && window.FTTHTipos.showToast) {
            window.FTTHTipos.showToast(`✓ Etiqueta "${creada.nombre}" guardada en grupo cables`, 'success');
          }
        }
      } catch (err) {
        console.error('[FTTHFibraInspector] Error creando etiqueta:', err);
      }
    });

    // Selector de color con barra (picker) y catálogo dinámico
    const selColor = _rootEl.querySelector('#ffi-field-color');
    const colorPicker = _rootEl.querySelector('#ffi-color-picker');
    const swatch = _rootEl.querySelector('#ffi-color-swatch');

    if (selColor) {
      selColor.addEventListener('change', () => {
        const v = selColor.value;
        if (v && v.startsWith('#') && v.length === 7) {
          if (colorPicker) colorPicker.value = v;
        }
        if (swatch) swatch.style.background = v;
      });
    }

    if (colorPicker) {
      colorPicker.addEventListener('input', () => {
        const picked = colorPicker.value.toLowerCase();
        if (swatch) swatch.style.background = picked;
        if (!selColor) return;
        let matched = false;
        for (let i = 0; i < selColor.options.length; i++) {
          if (selColor.options[i].value.toLowerCase() === picked) {
            selColor.selectedIndex = i;
            matched = true;
            break;
          }
        }
        if (!matched) {
          let customOpt = selColor.querySelector('option[data-custom="1"]');
          if (!customOpt) {
            customOpt = document.createElement('option');
            customOpt.dataset.custom = '1';
            selColor.prepend(customOpt);
          }
          customOpt.value = colorPicker.value;
          customOpt.textContent = `Personalizado (${colorPicker.value})`;
          selColor.value = colorPicker.value;
        }
      });
    }

    // Botón Guardar
    _rootEl.querySelector('#ffi-btn-save')?.addEventListener('click', _guardar);
  }

  /** Abre el inspector de propiedades para un cable dado su ID o feature completa */
  async function abrir(cableId, featureObj) {
    const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
      || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);

    const targetId = Number(cableId || (featureObj && featureObj.properties && featureObj.properties.id));

    if (islands && typeof islands.openFiberInspector === 'function') {
      if (!targetId) return;
      islands.openFiberInspector(targetId);
      if (_rootEl) _rootEl.classList.remove('active');
      return;
    }

    _ensureDOM();
    _cableId = targetId;
    if (!_cableId) return;

    // Abrir panel con animación
    _rootEl.classList.add('active');
    document.getElementById('ffi-title').textContent = `Cargando fibra #${_cableId}...`;

    try {
      // Cargar tipos de cable para el selector
      if (window.FTTHTipos && window.FTTHTipos.getTipos) {
        const tipos = await window.FTTHTipos.getTipos('cables');
        const sel = document.getElementById('ffi-field-tipo');
        if (sel && tipos) {
          sel.innerHTML = tipos.map(t => `<option value="${t.id}">${escapeHtml(t.nombre_id || t.codigo || t.nombre)}</option>`).join('');
        }
      }

      // Cargar datos completos del elemento. Si la API no responde se AVISA: antes
      // esto fallaba en silencio y el panel se quedaba con la ruta vacía sin decir
      // por qué (el endpoint GET /api/elementos/{id} ni siquiera existía).
      let feat = featureObj;
      if (!feat || !feat.properties || !feat.geometry) {
        const rutaElem = window.apiUrl ? window.apiUrl(`/api/elementos/${_cableId}`) : `/api/elementos/${_cableId}`;
        try {
          const res = await fetch(rutaElem);
          if (res.ok) {
            feat = await res.json();
          } else {
            _avisar(`No se pudieron leer las propiedades de la fibra #${_cableId} (la API respondió ${res.status}).`);
          }
        } catch (err) {
          _avisar(`No se pudieron leer las propiedades de la fibra #${_cableId}: ${err.message}`);
        }
      }

      _cableData = feat || {};
      const props = _cableData.properties || _cableData;
      const instProps = parseJSON(props.propiedades_instancia);
      const tipoProps = parseJSON(props.propiedades_tipo);

      // Cargar hilos y tubos del cable
      try {
        const hRes = await fetch((window.apiUrl ? window.apiUrl(`/api/cables/${_cableId}/hilos`) : `/api/cables/${_cableId}/hilos`));
        if (hRes.ok) _hilosData = await hRes.json();
      } catch(e) { _hilosData = null; }

      // ── Poblar Panel Información ─────────────────────────────────────────
      const nombre = instProps.nombre || instProps.name || props.tipo_nombre || `Cable #${_cableId}`;
      document.getElementById('ffi-title').textContent = nombre;
      document.getElementById('ffi-field-name').value = nombre;

      if (props.tipo_id) {
        const selTipo = document.getElementById('ffi-field-tipo');
        if (selTipo) selTipo.value = String(props.tipo_id);
      }

      const nivel = instProps.nivel || tipoProps.nivel || 'Distribución';
      document.getElementById('ffi-field-nivel').value = nivel;

      // Cargar catálogo y poblar etiquetas asignadas
      await _cargarCatalogoEtiquetas();
      let rawTags = instProps.etiquetas || instProps.etiqueta || props.etiquetas || props.etiqueta || [];
      if (typeof rawTags === 'string') {
        rawTags = rawTags.split(',').map(s => s.trim()).filter(Boolean);
      } else if (!Array.isArray(rawTags)) {
        rawTags = [];
      }
      _etiquetasSeleccionadas = [...rawTags];
      _renderEtiquetasUI();

      const colorVal = instProps.color || props.color || '#0071e3';
      await _cargarColoresEnInspector(colorVal);

      const esRayado = instProps.rayado === true || instProps.estilo_linea === 'rayado';
      const selEstilo = document.getElementById('ffi-field-estilo-linea');
      if (selEstilo) selEstilo.value = esRayado ? 'rayado' : 'solido';

      const imp = instProps.implantado === true;
      document.getElementById('ffi-chk-implantado').checked = imp;
      document.getElementById('ffi-chk-no-implantado').checked = !imp;

      const obs = instProps.notes || instProps.observaciones || props.observaciones || '';
      document.getElementById('ffi-observaciones').value = obs;

      // Puntas y Ocupación
      const tubos = (_hilosData && _hilosData.tubos) || [];
      const totalHilos = tubos.reduce((s, t) => s + ((t.hilos || []).length), 0) || tipoProps.fibras || 12;
      const usadasHilos = tubos.reduce((s, t) => s + (t.hilos || []).filter(h => h.estado && h.estado !== 'libre').length, 0);

      document.getElementById('ffi-looses').value = String(tubos.length || tipoProps.looses || 1);
      document.getElementById('ffi-ocupacion-badge').textContent = `${usadasHilos} / ${totalHilos}`;

      // ── Trazado: todo se deduce del recorrido real de la fibra ───────────
      // (desde su punto de origen hasta su punto final, no de datos sueltos)
      //
      // La geometría CANÓNICA es la del INVENTARIO del proyecto. La que llega en
      // `featureObj` puede ser un FRAGMENTO: los eventos de capa de MapLibre
      // devuelven la geometría de la TESELA bajo el cursor (recortada y, si el
      // recorte la parte, un MultiLineString), no la del source. Deducir la ruta
      // de ese fragmento hacía que «Ver ruta» mostrara solo los postes del trozo
      // clicado: ruta completa o incompleta según DÓNDE se hiciera clic.
      const features = await _featuresDelProyecto(props.proyecto_id);
      const enInventario = _featureEnInventario(features, _cableId);
      const geomInventario = enInventario ? enInventario.geometry : null;
      const geomRecibida = featureObj ? featureObj.geometry : null;
      const lineal = (g) => (esTrazadoLineal(g) ? g : null);
      const geom = lineal(geomInventario) || lineal(_cableData.geometry) || lineal(geomRecibida) || null;
      const coords = coordsDeTrazado(geom);

      // Nunca se calla una ruta calculada con datos de menos.
      let avisoTrazado = '';
      if (!lineal(geomInventario) && !lineal(_cableData.geometry)) {
        if (lineal(geomRecibida)) {
          avisoTrazado = 'Ruta calculada con la geometría recibida del mapa: puede estar recortada '
            + '(no se encontró esta fibra en el inventario del proyecto).';
          console.warn('[FTTHFibraInspector] Sin geometría en el inventario: se usa la del evento '
            + 'de clic (puede estar recortada por teselas).');
        } else {
          avisoTrazado = `No se encontró la geometría de la fibra #${_cableId}: no hay recorrido que mostrar.`;
        }
      }

      const recorrido = resolverRecorridoFibra(coords, features, instProps.postes_intermedios, instProps.trazado_ruta);
      const distTotal = recorrido.total_m;
      document.getElementById('ffi-longitud').value = distTotal.toFixed(2);

      // Primera y última punta: se toman del trazado (con respaldo en los extremos lógicos)
      const idExtA = props.extremo_A_id || instProps.extremo_A_id;
      const idExtB = props.extremo_B_id || instProps.extremo_B_id;
      const featExtA = idExtA ? _featureEnInventario(features, idExtA) : null;
      const featExtB = idExtB ? _featureEnInventario(features, idExtB) : null;
      const nombreExtA = featExtA ? nombreObjeto(featExtA.properties) : '';
      const nombreExtB = featExtB ? nombreObjeto(featExtB.properties) : '';

      const extA = (props.extremos && props.extremos.A)
        ? (props.extremos.A.nombre || `Nodo #${props.extremos.A.nodo_id}`)
        : (nombreExtA || instProps.extremo_a || '');
      const extB = (props.extremos && props.extremos.B)
        ? (props.extremos.B.nombre || `Nodo #${props.extremos.B.nodo_id}`)
        : (nombreExtB || instProps.extremo_b || '');
      const puntaA = (recorrido.punta_a && recorrido.punta_a.nombre) || extA || '—';
      const puntaB = (recorrido.punta_b && recorrido.punta_b.nombre) || extB || '—';
      _ponerPunta('ffi-punta-a', puntaA, recorrido.punta_a, 'de origen');
      _ponerPunta('ffi-punta-b', puntaB, recorrido.punta_b, 'final');

      // Resumen del recorrido unificado entre «Información» y «Ruta de fibra»
      const listaRuta = (recorrido.postes_trazado && recorrido.postes_trazado.length)
        ? recorrido.postes_trazado
        : (recorrido.postes || []);
      const nArmarios = listaRuta.filter(p => p.categoria === 'armario').length;
      const nPostes = listaRuta.filter(p => p.categoria === 'poste' || esPoste(p)).length;
      const itemsRuta = [];
      if (nArmarios) itemsRuta.push(`${nArmarios} armario${nArmarios > 1 ? 's' : ''}`);
      if (nPostes) itemsRuta.push(`${nPostes} poste${nPostes > 1 ? 's' : ''}`);
      document.getElementById('ffi-postes-ruta').value = itemsRuta.length
        ? `${itemsRuta.join(', ')}${recorrido.ruta_trazado ? ' (ruta de trazado)' : ''}`
        : '— (la fibra no pasa por postes ni armarios)';
      document.getElementById('ffi-dist-postes').value = listaRuta.length >= 2
        ? `${recorrido.distancia_postes_m.toFixed(1)} m`
        : '—';

      // ── Poblar Panel Ruta de Fibra (postes y distancia entre ellos) ──────
      _poblarRuta(recorrido, puntaA, puntaB, avisoTrazado);

      // Si la fibra pasa por postes o armarios, abre la ruta directamente
      _activarPestana((nPostes + nArmarios) > 0 ? 'ruta' : 'info');

    } catch (e) {
      console.error('[FTTHFibraInspector] Error cargando cable:', e);
      document.getElementById('ffi-title').textContent = `Cable #${_cableId}`;
      // Antes este camino terminaba sin decir nada al usuario (solo en consola).
      _avisoEnPanel(`No se pudieron cargar las propiedades de la fibra #${_cableId}: ${e.message || e}`);
    }
  }

  /** Escribe una punta del trazado y explica en el tooltip de dónde salió */
  function _ponerPunta(idInput, texto, objeto, etiqueta) {
    const input = document.getElementById(idInput);
    if (!input) return;
    input.value = texto;
    input.title = objeto && objeto.id != null
      ? `Punta ${etiqueta} del trazado: ${objeto.nombre} (id #${objeto.id})`
      : `Punta ${etiqueta}: no hay ningún objeto del inventario sobre ese punto`;
  }

  /** Activa una pestaña del panel segmentado (info | ruta) */
  function _activarPestana(nombre) {
    if (!_rootEl) return;
    const boton = _rootEl.querySelector('#ffi-tab-' + nombre);
    if (!boton) return;
    _rootEl.querySelectorAll('.segmented button').forEach(b => b.classList.remove('active'));
    _rootEl.querySelectorAll('.inspector-body .panel').forEach(p => p.classList.remove('active'));
    boton.classList.add('active');
    const panel = _rootEl.querySelector('#' + boton.dataset.panel);
    if (panel) panel.classList.add('active');
  }

  /** Ícono + nombre de un objeto de la ruta (usa los SVG del panel izquierdo) */
  function _filaObjeto(objeto) {
    return `<div class="route-name">${_icono(objeto.categoria, 14, 'route-ico')}`
      + `<span>${escapeHtml(objeto.nombre)}</span></div>`;
  }

  /**
   * Genera el timeline del recorrido: los postes por los que pasa la fibra y la
   * distancia entre ellos. Si la fibra no pasa por ningún poste no se dibuja
   * ruta: sólo se informa la longitud total.
   *
   * @param {string} [aviso] Si la ruta se calculó con datos de menos (geometría
   *   recibida del mapa en vez del inventario), se deja VISIBLE en el panel.
   */
  function _poblarRuta(recorrido, puntaA, puntaB, aviso) {
    const summaryEl = document.getElementById('ffi-route-summary');
    const routeListEl = document.getElementById('ffi-route-list');
    if (!summaryEl || !routeListEl || !recorrido) return;

    const total = recorrido.total_m || 0;
    // La ruta del trazado (orden de clic, guardada con el cable) MANDA sobre la
    // deducida de la geometría: es la ruta física que registró el usuario.
    const postes = (recorrido.postes_trazado && recorrido.postes_trazado.length)
      ? recorrido.postes_trazado
      : (recorrido.postes || []);

    // Requisito: sin nodos en la ruta, se informa longitud total
    if (!postes.length) {
      summaryEl.innerHTML = `
        <span class="rs-item">${_icono('cables', 14)} ${total.toFixed(1)} m total</span>
        <span class="rs-sep">·</span>
        <span class="rs-item"><i class="fa-solid fa-ruler-horizontal"></i> sin nodos en la ruta</span>
      `;
      routeListEl.innerHTML = `
        <div class="route-empty">
          Esta fibra no pasa por postes ni armarios.<br>
          Longitud total de la fibra: <b>${total.toFixed(1)} m</b>.
          ${aviso ? `<br><b>⚠ ${escapeHtml(aviso)}</b>` : ''}
        </div>
      `;
      return;
    }

    const cantArmarios = postes.filter(p => p.categoria === 'armario').length;
    const cantPostes = postes.filter(p => p.categoria === 'poste' || esPoste(p)).length;
    const resumenNodos = [];
    if (cantArmarios) resumenNodos.push(`${_icono('armario', 14)} <span>${cantArmarios}</span> ${cantArmarios === 1 ? 'armario' : 'armarios'}`);
    if (cantPostes) resumenNodos.push(`${_icono('poste', 14)} <span>${cantPostes}</span> ${cantPostes === 1 ? 'poste' : 'postes'}`);
    if (!resumenNodos.length) resumenNodos.push(`${postes.length} paradas`);

    summaryEl.innerHTML = `
      <span class="rs-item">${resumenNodos.join(' · ')}</span>
      <span class="rs-sep">·</span>
      <span class="rs-item"><i class="fa-solid fa-ruler-horizontal"></i> ${total.toFixed(1)} m total</span>
      <span class="rs-sep">·</span>
      <span class="rs-item">${recorrido.ruta_trazado
        ? `<i class="fa-solid fa-route"></i> orden de trazado`
        : `${_icono('cables', 14)} ${escapeHtml(puntaA)} → ${escapeHtml(puntaB)}`}</span>
      ${aviso ? `<span class="rs-sep">·</span><span class="rs-item">⚠ ${escapeHtml(aviso)}</span>` : ''}
    `;

    let routeHtml = '';
    postes.forEach((poste, idx) => {
      const esInicio = idx === 0;
      const esFin = idx === postes.length - 1;
      const claseItem = esInicio ? 'start' : (esFin ? 'end' : '');
      const esArm = poste.categoria === 'armario';
      let etiqueta = esInicio ? (esArm ? 'Armario (Origen)' : 'Inicio') : (esFin ? (esArm ? 'Armario (Destino)' : 'Fin') : (esArm ? 'Armario (Paso)' : 'Punto de paso'));
      const claseTag = esInicio ? 'tag tag-start' : (esFin ? 'tag tag-end' : 'tag');

      // Objetos colgados del poste (caja NAP, manga, reserva…) con su ícono
      const anclados = (poste.otros || [])
        .map(o => `<span class="tag tag-anclado">${_icono(o.categoria, 12)}${escapeHtml(o.nombre)}</span>`)
        .join('');

      const distTexto = esInicio
        ? '0 m'
        : (Number.isFinite(poste.paso_m) && Number.isFinite(poste.acumulada_m)
            ? `+${poste.paso_m.toFixed(1)} m<small>acum. ${poste.acumulada_m.toFixed(1)} m</small>`
            : '<small>sin medida</small>');

      routeHtml += `
        <div class="route-item ${claseItem}" data-poste-id="${poste.id}">
          <div class="route-line"><div class="route-dot">${poste.orden}</div></div>
          <div class="route-content">
            ${_filaObjeto(poste)}
            <div class="route-meta">
              <span class="${claseTag}">${etiqueta}</span>
              ${poste.tipo_nombre ? `<span>${escapeHtml(poste.tipo_nombre)}</span>` : ''}
              ${anclados}
            </div>
          </div>
          <div class="route-dist">${distTexto}</div>
        </div>
      `;
    });

    routeListEl.innerHTML = routeHtml;

    // Clic en un poste de la lista → centrar en el mapa y resaltar con pulso
    routeListEl.querySelectorAll('.route-item[data-poste-id]').forEach(item => {
      item.style.cursor = 'pointer';
      item.addEventListener('click', () => {
        const posteId = Number(item.dataset.posteId);
        if (!Number.isFinite(posteId)) return;
        if (window.FTTHMapa && window.FTTHMapa.resaltarElemento) {
          window.FTTHMapa.resaltarElemento(posteId);
        }
        // Retroalimentación visual inmediata en el propio item de la lista
        item.style.background = 'rgba(0,113,227,0.07)';
        setTimeout(() => { item.style.background = ''; }, 1200);
      });
    });
  }

  function cerrarInspector() {
    const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
      || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);
    if (islands && typeof islands.closeFiberInspector === 'function') {
      islands.closeFiberInspector();
    }
    if (_rootEl) _rootEl.classList.remove('active');
  }

  /** Guarda las modificaciones del panel de información */
  async function _guardar() {
    if (!_cableId) return;
    const nameVal = document.getElementById('ffi-field-name').value.trim();
    const tipoVal = document.getElementById('ffi-field-tipo').value;
    const nivelVal = document.getElementById('ffi-field-nivel').value;
    const colorPicker = document.getElementById('ffi-color-picker');
    const colorSelect = document.getElementById('ffi-field-color');
    const colorVal = (colorPicker ? colorPicker.value : '') || (colorSelect ? colorSelect.value : '') || '#0284c7';
    const estiloLinea = document.getElementById('ffi-field-estilo-linea')?.value || 'solido';
    const esRayado = estiloLinea === 'rayado';
    const impVal = document.getElementById('ffi-chk-implantado').checked;
    const obsVal = document.getElementById('ffi-observaciones').value.trim();

    const propsOrig = (_cableData && _cableData.properties) ? _cableData.properties : {};
    const instPropsOrig = parseJSON(propsOrig.propiedades_instancia);

    instPropsOrig.nombre = nameVal;
    instPropsOrig.name = nameVal;
    instPropsOrig.nivel = nivelVal;
    instPropsOrig.color = colorVal;
    instPropsOrig.rayado = esRayado;
    instPropsOrig.estilo_linea = estiloLinea;
    instPropsOrig.etiquetas = [..._etiquetasSeleccionadas];
    instPropsOrig.etiqueta = _etiquetasSeleccionadas.join(', ');
    const colMapSave = {};
    _etiquetasSeleccionadas.forEach(t => { colMapSave[t] = _getColorEtiqueta(t); });
    instPropsOrig.etiquetas_colores = colMapSave;
    instPropsOrig.implantado = impVal;
    instPropsOrig.notes = obsVal;

    const payload = {
      tipo_id: Number(tipoVal || propsOrig.tipo_id),
      propiedades_instancia: instPropsOrig,
    };

    try {
      const url = window.apiUrl ? window.apiUrl(`/api/elementos/${_cableId}`) : `/api/elementos/${_cableId}`;
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(`Error ${res.status}`);

      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast('✓ Propiedades de fibra guardadas', 'success');
      }

      // Refrescar mapa si está disponible
      if (window.FTTHMapa && window.FTTHMapa.cargarTodosElementos) {
        window.FTTHMapa.cargarTodosElementos();
      }
      // Refrescar diagrama de caja/nodo si está abierto
      if (window.FTTHPopPapel && typeof window.FTTHPopPapel.recargarNodoActual === 'function') {
        window.FTTHPopPapel.recargarNodoActual();
      }

      // Sincronizar en memoria con Armario v25 si está abierto
      try {
        const winList = [window, window.parent].filter(Boolean);
        for (const w of winList) {
          if (typeof w.cableById === 'function') {
            const cab = w.cableById(_cableId);
            if (cab) {
              cab.nombre = nameVal || cab.nombre;
              cab.etiquetas = [..._etiquetasSeleccionadas];
              cab.etiqueta = _etiquetasSeleccionadas[0] || '';
              if (typeof w.updateUI === 'function') w.updateUI();
            }
          }
        }
      } catch (_) {}

      cerrarInspector();
    } catch (e) {
      console.error('[FTTHFibraInspector] Error al guardar:', e);
      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast('Error al guardar propiedades: ' + e.message, 'error');
      }
    }
  }

  return {
    abrir,
    cerrarInspector,
    getColor: _getColorEtiqueta,
    // Funciones puras: las usan las pruebas y cualquier panel que necesite
    // saber por dónde pasa una fibra sin abrir el inspector.
    resolverRecorridoFibra,
    normalizarTrazado,
    longitudTrazado,
    calcularDistanciaGeo,
    // Utilidades de geometría: la geometría del evento de clic puede venir como
    // MultiLineString (recorte por teselas) y hay que saber tratarla.
    esTrazadoLineal,
    coordsDeTrazado
  };

})();

window.FTTHFibraInspector = FTTHFibraInspector;
