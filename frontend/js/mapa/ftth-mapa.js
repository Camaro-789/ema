/**
 * ftth-mapa.js
 * Capas MapLibre, colocación directa de elementos, persistencia en BD y sincronización en tiempo real.
 */

const FTTHMapa = (() => {

  // ── Familias de categorías del mapa ───────────────────────────────────────
  // Fuente única en js/mapa/ftth-categorias.js (cargado antes de este script).
  const catsMapa = window.FTTHCategoriasMapa;
  if (!catsMapa) throw new Error('Falta cargar js/mapa/ftth-categorias.js antes de ftth-mapa.js');
  const CATS_POSTE = catsMapa.poste;
  const CATS_CAJA_MANGA = catsMapa.cajaManga;
  const CATS_OTROS_NODOS = catsMapa.otrosNodos;
  const normalizarCategoriaMapa = catsMapa.normalizar;
  const esCategoriaPoste = catsMapa.esPoste;
  const esCategoriaCajaManga = catsMapa.esCajaManga;
  const _filtroCategoriaEn = catsMapa.filtroEn;
  const _filtroCategoriaFuera = catsMapa.filtroFuera;

  // ── Estado ────────────────────────────────────────────────────────────────
  let _pendientesGuardar = [];   // objetos colocados que AUN no se han mandado al servidor
  let _currentFeatures = [];     // Features en memoria local del proyecto activo
  let _ctxFeature = null;

  // Estado de colocación/trazado compartido con js/mapa/ftth-colocacion.js.
  // Postes intermedios y ruta van en el ORDEN exacto en que el usuario hizo clic.
  const _estadoColocacion = {
    modoActivo: null,            // { categoria, tipoId, tipoNombre, color }
    pendingLine: [],             // puntos de ducto/cable en progreso
    postesIntermedios: [],
    rutaTrazo: [],
    contextMenuHandled: false,
  };

  // ── Trazado (helpers externos en js/mapa/ftth-trazado.js) ────────────────
  const _trazadoMapa = window.FTTHTrazadoMapa.crear({
    getMap: () => getMap(),
    getModoActivo: () => _estadoColocacion.modoActivo,
    getPendingLine: () => _estadoColocacion.pendingLine,
    getRutaTrazo: () => _estadoColocacion.rutaTrazo,
    getPostesIntermedios: () => _estadoColocacion.postesIntermedios,
  });

  function _recordarPaso(paso) {
    _trazadoMapa.recordarPaso(paso);
  }

  function _recordarPoste(posteId) {
    _trazadoMapa.recordarPoste(posteId);
  }

  // ── Pulsos azules (motor externo en js/mapa/ftth-pulsos.js) ───────────────
  // Aquí solo quedan los adaptadores de dominio: resolver coordenadas del
  // elemento y lanzar/detener el motor compartido (tope de 24 pulsos activos).
  const _motorPulsosMapa = window.FTTHPulsosMapa.crear({ maxPulsos: 24 });
  const _TRACE_PULSE_SOURCE = _motorPulsosMapa.sourceId;
  const _TRACE_PULSE_LAYER = _motorPulsosMapa.layerId;

  function _coordsElementoEnMapa(id) {
    const objetivo = Number(id);
    if (!Number.isFinite(objetivo)) return null;
    const feat = (_currentFeatures || []).find(
      f => f && f.properties && Number(f.properties.id) === objetivo
    ) || (_currentFeatures || []).find(f => Number(f && f.id) === objetivo);
    if (!feat) return null;
    if (feat.geometry && feat.geometry.type === 'Point' && Array.isArray(feat.geometry.coordinates)) {
      const c = feat.geometry.coordinates;
      if (c.length >= 2 && Number.isFinite(Number(c[0])) && Number.isFinite(Number(c[1]))) {
        return [Number(c[0]), Number(c[1])];
      }
    }
    const p = feat.properties || {};
    if (p.lon != null && p.lat != null) return [Number(p.lon), Number(p.lat)];
    return null;
  }

  function _detenerPulsosTrazado() {
    _motorPulsosMapa.detener(getMap());
  }

  /**
   * Lanza el pulso azul doble (dos ondas) en una coordenada [lon, lat].
   * `clave` identifica el pulso (id del elemento o "ruta:<id>") para que un
   * segundo clic sobre el mismo objeto reinicie su latido sin duplicarlo.
   */
  function _lanzarPulsoEnCoordenada(clave, coord, duracion = 1150) {
    const map = getMap();
    if (!map) return;
    _motorPulsosMapa.lanzar(map, clave, coord, duracion);
  }

  /**
   * Confirmación visual al seleccionar un poste/nodo durante el trazado de cable:
   * pulso azul doble (dos ondas) en la posición exacta del elemento.
   * Acepta coordenadas explícitas para flujos que cargan la feature desde la API
   * (p. ej. clic en un poste de la ruta en Propiedades de Fibra).
   */
  function _pulsarElemento(id, coordOverride = null) {
    const map = getMap();
    if (!map || id == null) return;
    const coord = coordOverride || _coordsElementoEnMapa(id);
    if (!coord) return;
    try {
      map.setFeatureState({ source: 'ftth-elementos', id }, { pulsado: true });
      setTimeout(() => {
        try {
          map.setFeatureState({ source: 'ftth-elementos', id }, { pulsado: false });
        } catch (e) { /* el objeto pudo desaparecer: se ignora */ }
      }, 260);
    } catch (e) { /* fuente aún no creada */ }
    _lanzarPulsoEnCoordenada(String(id), coord, 1250);
  }

  // ── Selección/popup/contexto (módulo js/mapa/ftth-seleccion-elemento.js) ──
  const _seleccionMapa = window.FTTHSeleccionMapa.crear({
    getMap: () => getMap(),
    getFeatures: () => _currentFeatures,
    apiUrl: (path) => apiUrl(path),
    lanzarPulso: (clave, coord, duracion) => _lanzarPulsoEnCoordenada(clave, coord, duracion),
    parseInstProps: (raw) => parseInstProps(raw),
    getColorEtiquetaModal: (nombre) => _getColorEtiquetaModal(nombre),
    getIslands: () => window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands),
    getPendientes: () => _pendientesGuardar,
    guardarObjetos: () => guardarObjetos(),
    showPropertiesModal: (props, geometry) => showPropertiesModal(props, geometry),
    getCtxFeature: () => _ctxFeature,
    eliminarElemento: (id, nombre, numero) => eliminarElemento(id, nombre, numero),
    geometriaCompleta: (id) => _geometriaCompleta(id),
    iniciarModoMover: (feature) => iniciarModoMoverElemento(feature),
    agregarObjetoAlPoste: (cat, id, geom, reserva) => agregarObjetoAlPoste(cat, id, geom, reserva),
    abrirModalExtremosCable: (props, inst) => abrirModalExtremosCable(props, inst),
    abrirModalOtdrCable: (props, inst) => abrirModalOtdrCable(props, inst),
  });

  // ── Tiles/clusters opcionales (js/mapa/ftth-tiles.js y ftth-clusters.js) ──
  const _tilesMapa = window.FTTHTilesMapa.crear({
    getMap: () => getMap(),
    getFlags: () => window.FTTH_FLAGS || {},
  });
  const _clustersMapa = window.FTTHClustersMapa.crear({
    getMap: () => getMap(),
    getFlags: () => window.FTTH_FLAGS || {},
  });

  function _hidratarFeatureEvento(feature) {
    const props = (feature && feature.properties) || {};
    const id = Number(props.id != null ? props.id : feature && feature.id);
    if (!Number.isFinite(id)) return feature;
    const completa = (_currentFeatures || []).find(
      f => f && f.properties && Number(f.properties.id) === id
    );
    return completa || feature;
  }

  function _actualizarEscalaMapa(map, features) {
    if (!map) return;
    try {
      if (_tilesMapa.asegurar(map)) {
        _bindLayerInteractions(map, _tilesMapa.capas);
      }
    } catch (e) {
      console.warn('[mapa] teselas vectoriales:', e && e.message);
    }
    try {
      if (_clustersMapa.habilitado()) {
        _clustersMapa.actualizar(map, features || _currentFeatures || []);
      }
    } catch (e) {
      console.warn('[mapa] clustering:', e && e.message);
    }
    try {
      if (_tilesMapa.habilitado() && _tilesMapa.estado(map).activo) {
        _aplicarFiltrosCarpetasMapa();
      }
    } catch (_) {}
  }

  function _alCambiarFlagsEscala() {
    _actualizarEscalaMapa(getMap(), _currentFeatures);
  }

  // ── Colocación/trazado (módulo js/mapa/ftth-colocacion.js) ───────────────
  const _colocacionMapa = window.FTTHColocacionMapa.crear({
    estado: _estadoColocacion,
    getMap: () => getMap(),
    apiUrl: (path) => apiUrl(path),
    getFeatures: () => _currentFeatures,
    setFeatures: (features) => { _currentFeatures = features; },
    cargarTodosElementos: () => cargarTodosElementos(),
    normalizarCategoriaMapa: (cat) => normalizarCategoriaMapa(cat),
    esCategoriaPoste: (cat) => esCategoriaPoste(cat),
    esCategoriaCajaManga: (cat) => esCategoriaCajaManga(cat),
    recordarPaso: (paso) => _recordarPaso(paso),
    recordarPoste: (posteId) => _recordarPoste(posteId),
    pulsarElemento: (id, coord) => _pulsarElemento(id, coord),
    detenerPulsosTrazado: () => _detenerPulsosTrazado(),
    showPlacementHint: (msg, iconCat) => _trazadoMapa.showPlacementHint(msg, iconCat),
    hidePlacementHint: () => _trazadoMapa.hidePlacementHint(),
    updateDuctPreview: (mouseCoords) => _trazadoMapa.updateDuctPreview(mouseCoords),
    removeDuctPreview: () => _trazadoMapa.removeDuctPreview(),
    showReservaPrompt: (onConfirm) => showReservaPrompt(onConfirm),
    featureProvisional: (...args) => _featureProvisional(...args),
    addFeatureToMap: (feat) => _addFeatureToMap(feat),
    encolarPendiente: (...args) => _encolarPendiente(...args),
    getPendientes: () => _pendientesGuardar,
    crearAlGuardarCable: (meta) => _crearAlGuardarCable(meta),
  });

  // ── Tooltip de hover sobre elementos del mapa ─────────────────────────────
  // Un único <div> reciclado para todos los elementos — ligero y sin interferir
  // con el mapa (pointer-events:none en CSS).

  /** Categorías para las que se muestra el tooltip al pasar el cursor. */
  const CATS_TOOLTIP = new Set([
    'poste', 'postes', 'post', 'pole', 'poles', 'cajanap', 'caja', 'nap', 'cto',
    'manga', 'mangas', 'splitter', 'fusion',
    'odf', 'olt', 'armario', 'switches', 'luminaria', 'reserva'
  ]);

  let _tooltipEl = null;
  let _tooltipTimeout = null;

  function _getTooltipEl() {
    if (!_tooltipEl) {
      _tooltipEl = document.createElement('div');
      _tooltipEl.id = 'ftth-map-tooltip';
      document.body.appendChild(_tooltipEl);
    }
    return _tooltipEl;
  }

  function _mostrarTooltip(x, y, tipoNombre, numero) {
    const el = _getTooltipEl();
    clearTimeout(_tooltipTimeout);
    el.innerHTML =
      `<span class="tt-tipo">${tipoNombre}</span>` +
      (numero != null ? `<span class="tt-num">#${numero}</span>` : '');
    // Offset desde el cursor (12px arriba-derecha para no tapar el ícono)
    el.style.left = `${x + 14}px`;
    el.style.top  = `${y - 36}px`;
    el.classList.add('visible');
  }

  function _ocultarTooltip() {
    const el = _getTooltipEl();
    el.classList.remove('visible');
  }

  // ── Resaltar un elemento desde el inspector (módulo de selección) ─────────
  async function resaltarElemento(id) {
    return _seleccionMapa.resaltarElemento(id);
  }

  const DEFAULT_DEFS = {
    poste:     { nombre: 'Poste Estándar 9m', color: '#64748b', props: { material: 'Concreto', altura_m: 9.0, tipo_poste: 'Sencillo' } },
    cajanap:   { nombre: 'Caja NAP 16P',     color: '#eab308', props: { capacidad_puertos: '16 Puertos', tipo_instalacion: 'Aérea en Poste', splitter_interno: '1x16 PLC' } },
    manga:     { nombre: 'Manga Fusión 48H', color: '#a855f7', props: { tipo_manga: 'Aérea', capacidad_fusion: '48 hilos', puertos_entrada: 4 } },
    ducto:     { nombre: 'Ducto HDPE 110mm', color: '#ff5722', props: { tipo_ducto: 'HDPE' } },
    luminaria: { nombre: 'Luminaria LED',    color: '#06b6d4', props: { estado_funcionamiento: 'Activa' } },
    odf:       { nombre: 'ODF 24P SC/APC',   color: '#3b82f6', props: { modelo_marca: 'Generico', capacidad_puertos: '24', tipo_conector: 'SC/APC' } },
    olt:       { nombre: 'OLT GPON 8P',      color: '#ef4444', props: { marca_modelo: 'Huawei', tecnologia: 'GPON', cantidad_puertos_pon: 8 } },
    splitter:  { nombre: 'Splitter 1x8',     color: '#f97316', props: { relacion_division: '1x8 (10.7 dB)', tipo_conector: 'SC/APC' } },
    armario:   { nombre: 'Armario OLT HUB',  color: '#008000', props: { prefijo: 'CO_', nivel: 'olt_hub', colorImp: '#008000', colorNoImp: '#78909c', colorProj: '#ff00ff' } },
    cables:    { nombre: 'Cable ADSS 144H',  color: '#0284c7', props: { marca: 'Prysmian', modelo: 'ADSS-144', looses: 12, fibras: 144, atenuacion: 0.4 } },
    switches:  { nombre: 'Switch 24 Puertos', color: '#6366f1', props: { marca: 'Cisco', modelo: 'Catalyst 2960', puertos: 24, administrable: true } },
    fusion:    { nombre: 'Fusión Estándar',  color: '#ec4899', props: { cliente: false, atenuacion: 0.1 } }
  };

  const CAT_LABELS = {
    poste: 'Poste',
    cajanap: 'Caja NAP',
    manga: 'Manga',
    ducto: 'Ducto',
    luminaria: 'Luminaria',
    odf: 'ODF',
    olt: 'OLT',
    splitter: 'Splitter',
    armario: 'Armario',
    cables: 'Cable de Fibra',
    switches: 'Switch',
    fusion: 'Fusión'
  };



  function apiUrl(path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    const origin = window.location.origin;
    if (origin && origin !== 'null' && !origin.includes('file://')) {
      return origin + (path.startsWith('/') ? path : '/' + path);
    }
    return 'http://127.0.0.1:8000' + (path.startsWith('/') ? path : '/' + path);
  }

  function getMap() {
    return window.map;
  }

  /**
   * Ícono SVG oficial de una categoría. Es la MISMA imagen que muestra el panel
   * general izquierdo (fuente única: FTTHIconos → assets/icons/<categoria>.svg).
   * Si la categoría no está en el catálogo de íconos devuelve '' (nunca un ícono
   * equivocado).
   */
  // ── Carga y renderizado de capas en MapLibre ──────────────────────────────
  async function cargarTodosElementos() {
    const map = getMap();
    if (!map || !window.currentProjectId) return;

    try {
      const res = await fetch(apiUrl(`/api/elementos/todos?proyecto_id=${window.currentProjectId}&_t=${Date.now()}`), { cache: 'no-store' });
      if (!res.ok) return;
      const geojson = await res.json();
      _currentFeatures = (geojson && geojson.features) || [];
      // Los DATOS van primero: `setData` funciona aunque el estilo esté a medio
      // cargar. Antes esta función se salía al ver `!isStyleLoaded()`, dejando el
      // refresco en cola en un `once('style.load', …)`: como ese evento YA había
      // ocurrido (solo se dispara al cargar el estilo), el refetch no se aplicaba
      // nunca y el mapa se quedaba con la geometría vieja (la línea no seguía al poste).
      _pintarColeccion(map, _currentFeatures);
      _updateStats();
      if (window.FTTHCarpetas && typeof window.FTTHCarpetas.updateMapFilter === 'function') {
        window.FTTHCarpetas.updateMapFilter();
      }
      // La capa de clientes es independiente: si falla, el mapa sigue igual.
      cargarClientesMapa().catch(e => console.warn('[mapa] clientes:', e && e.message));
    } catch (err) {
      console.error('Error cargando elementos FTTH:', err);
    }
  }

  // ── Capa de clientes (Fase 3) ─────────────────────────────────────────────
  // Pinta los clientes con coordenadas como puntos coloreados por estado.
  // El popup permite abrir la ficha del cliente en la isla React.
  async function cargarClientesMapa() {
    const map = getMap();
    if (!map || !window.currentProjectId) return;
    try {
      const res = await fetch(
        apiUrl(`/api/clientes?proyecto_id=${window.currentProjectId}&_t=${Date.now()}`),
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const clientes = await res.json();
      const features = (Array.isArray(clientes) ? clientes : [])
        .filter(c => c && c.lat != null && c.lon != null)
        .map(c => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [Number(c.lon), Number(c.lat)] },
          properties: {
            id: c.id,
            nombre: c.nombre || '',
            codigo: c.codigo || '',
            estado: c.estado || 'activo',
            implantado: c.implantado !== false,
            certificado: Boolean(c.certificado),
            estado_red: c.estado_red || (c.certificado ? 'certificado' : (c.implantado === false ? 'no_implantado' : 'implantado')),
            estado_conexion: Number(c.estado_conexion || 0),
            direccion: c.direccion || '',
            telefono: c.telefono || '',
          },
        }));
      const coleccion = { type: 'FeatureCollection', features };
      const src = map.getSource('ftth-clientes');
      if (src && typeof src.setData === 'function') {
        src.setData(coleccion);
      } else if (!map.getSource('ftth-clientes')) {
        map.addSource('ftth-clientes', { type: 'geojson', data: coleccion });
      }
      if (!map.getLayer('ftth-clientes-layer')) {
        map.addLayer({
          id: 'ftth-clientes-layer',
          type: 'circle',
          source: 'ftth-clientes',
          paint: {
            'circle-radius': 6,
            'circle-color': [
              'match', ['get', 'estado'],
              'activo', '#10b981',
              'prospecto', '#f59e0b',
              'suspendido', '#ef4444',
              '#64748b',
            ],
            'circle-stroke-color': [
              'case',
              ['==', ['get', 'certificado'], true], '#16a34a',
              ['==', ['get', 'implantado'], false], '#94a3b8',
              '#ffffff',
            ],
            'circle-stroke-width': [
              'case',
              ['==', ['get', 'certificado'], true], 3,
              1.5,
            ],
            'circle-opacity': [
              'case',
              ['==', ['get', 'implantado'], false], 0.55,
              1,
            ],
          },
        });
        map.on('click', 'ftth-clientes-layer', (e) => {
          const f = e.features && e.features[0];
          if (!f) return;
          const p = f.properties || {};
          const redLabel = p.estado_red === 'certificado' ? 'Certificado' : (p.implantado === false ? 'No implantado' : 'Implantado');
          const html = `
            <div style="font-family:Inter,sans-serif;min-width:190px;">
              <div style="font-weight:700;color:#0f172a;font-size:12px;">${escapeHtml(p.nombre || 'Cliente')}</div>
              <div style="font-family:monospace;color:#0085c8;font-size:10px;margin-top:1px;">${escapeHtml(p.codigo || '')}</div>
              <div style="color:#64748b;font-size:10.5px;margin-top:3px;">${escapeHtml(p.direccion || 'Sin dirección')}</div>
              <div style="color:#64748b;font-size:10.5px;">${escapeHtml(p.telefono || '')}</div>
              <div style="color:#64748b;font-size:10.5px;">Red: ${escapeHtml(redLabel)}${p.estado_conexion === 1 ? ' · ERROR' : ''}</div>
              <button type="button"
                onclick="window.dispatchEvent(new CustomEvent('ftth:abrir-cliente',{detail:{id:${Number(p.id)}}}))"
                style="margin-top:6px;width:100%;height:26px;border:0;background:#0f172a;color:#fff;font-size:10px;font-weight:700;cursor:pointer;">
                Abrir ficha
              </button>
            </div>`;
          new maplibregl.Popup({ offset: 10, closeButton: true })
            .setLngLat(e.lngLat)
            .setHTML(html)
            .addTo(map);
        });
        map.on('mouseenter', 'ftth-clientes-layer', () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'ftth-clientes-layer', () => { map.getCanvas().style.cursor = ''; });
      }
    } catch (err) {
      console.warn('[mapa] no se pudieron cargar los clientes:', err && err.message);
      if (map && !map.isStyleLoaded()) map.once('styledata', () => cargarClientesMapa());
    }
  }

  /**
   * Vuelca las features al source del mapa y se asegura de que las capas existan.
   * Devuelve true si la geometría quedó aplicada (lo importante para repintar).
   */
  function _pintarColeccion(map, features) {
    const normalizadas = (features || []).map(f => {
      if (!f) return f;
      const rawId = f.id != null ? f.id : (f.properties && f.properties.id != null ? f.properties.id : null);
      const parsedNum = Number(rawId);
      const finalId = (rawId != null && !isNaN(parsedNum)) ? parsedNum : rawId;
      return finalId != null && f.id !== finalId ? { ...f, id: finalId } : f;
    });
    const coleccion = { type: 'FeatureCollection', features: normalizadas };
    const src = map.getSource('ftth-elementos');

    if (src && typeof src.setData === 'function') {
      src.setData(coleccion);          // ← EL repintado real
      _asegurarCapas(map, coleccion);  // las capas, después y sin poder romper esto
      return true;
    }

    // Todavía no hay source (primer arranque): hay que esperar al estilo para
    // crearlo. En cuanto el estilo lo admita, se reintenta solo.
    const crear = () => {
      try {
        _ensureFTTHLayers(map, coleccion);
        return true;
      } catch (e) {
        console.warn('[mapa] aún no se pueden crear las capas FTTH:', e && e.message);
        return false;
      }
    };
    if (!crear()) map.once('styledata', crear);
    return false;
  }

  /** Crea las capas que falten y engancha las interacciones, sin romper nada. */
  function _asegurarCapas(map, coleccion) {
    try {
      _ensureFTTHLayers(map, coleccion);
    } catch (e) {
      console.warn('[mapa] las capas FTTH no se pudieron actualizar:', e && e.message);
    }
  }

  function _aplicarFiltrosCarpetasMapa() {
    try {
      if (window.FTTHCarpetas && typeof window.FTTHCarpetas.updateMapFilter === 'function') {
        window.FTTHCarpetas.updateMapFilter();
      }
    } catch (_) { /* filtros de carpetas aún no disponibles */ }
  }

  // Las definiciones de capas/estilos viven en js/mapa/ftth-capas.js.
  function _ensureFTTHLayers(map, geojson) {
    const srcId = 'ftth-elementos';
    let src = map.getSource(srcId);
    if (src) {
      src.setData(geojson);
    } else {
      map.addSource(srcId, { type: 'geojson', data: geojson });
    }

    window.FTTHCapasMapa.asegurarCapasBase(map, srcId);
    try {
      _bindLayerInteractions(map, [
        'ftth-ductos-layer',
        'ftth-cables-layer',
        'ftth-cables-no-imp-layer',
        'ftth-puntos-layer',
        'ftth-cajas-mangas-layer',
      ]);
    } catch (e) {
      console.warn('[mapa] interacciones base FTTH:', e && e.message);
    }

    window.FTTHCapasMapa.asegurarCapasEtiquetas(map, srcId, () => {
      try {
        _bindLayerInteractions(map, [
          'ftth-postes-layer',
          'ftth-labels-layer',
          'ftth-cajas-mangas-labels-layer',
        ]);
      } catch (e) {
        console.warn('[mapa] interacciones de etiquetas FTTH:', e && e.message);
      }
      _aplicarFiltrosCarpetasMapa();
      _actualizarEscalaMapa(map, (geojson && geojson.features) || _currentFeatures || []);
    });
    _aplicarFiltrosCarpetasMapa();
    _actualizarEscalaMapa(map, (geojson && geojson.features) || _currentFeatures || []);
  }

  // ── Prompt para finalizar cable ───────────────────────────────────────────
  function showReservaPrompt(onConfirm) {
    const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
    if (islands && typeof islands.openReservaPrompt === 'function') {
      islands.openReservaPrompt({ onConfirm });
      return;
    }
    onConfirm(0);
  }

  function abrirModalExtremosCable(props, instProps) {
    const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
    if (!islands || typeof islands.openCableExtremos !== 'function') return;
    const cId = props.id;
    const cNom = (instProps && (instProps.name || instProps.nombre)) || props.tipo_nombre || ('Cable #' + cId);
    islands.openCableExtremos({ cableId: cId, cableName: cNom, instProps });
  }

  // ── Diagnóstico y Localización de Eventos / Fallas OTDR ───────────────────
  // Motor extraido a js/mapa/ftth-otdr.js; aqui solo queda el contrato de
  // dependencias y los wrappers que usa window.FTTHMapa.
  const _otdrMapa = window.FTTHOtdrMapa.crear({
    getMap: () => getMap(),
    getFeatures: () => _currentFeatures,
    parseInstProps: (raw) => parseInstProps(raw),
    getIslands: () => window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands),
  });

  function calcularEventoOTDR(cableId, distanciaM, desdeNodoId = null, dirHint = null) {
    return _otdrMapa.calcularEventoOTDR(cableId, distanciaM, desdeNodoId, dirHint);
  }

  function localizarEventoOTDR(cableId, distanciaM, desdeNodoId = null, dirHint = null) {
    return _otdrMapa.localizarEventoOTDR(cableId, distanciaM, desdeNodoId, dirHint);
  }

  function limpiarEventoOTDR() {
    return _otdrMapa.limpiarEventoOTDR();
  }

  function obtenerCablesDeNodo(nodoId) {
    return _otdrMapa.obtenerCablesDeNodo(nodoId);
  }

  function abrirHerramientaOTDRGlobal() {
    return _otdrMapa.abrirHerramientaOTDRGlobal();
  }

  function abrirModalOtdrCable(props, instProps) {
    return _otdrMapa.abrirModalOtdrCable(props, instProps);
  }

  // Cajas del mapa (NAP, manga): el trazado NO las ancla solo. Al terminar en una
  // caja su diagrama nace VACÍO y el cable se mete desde él con los botones
  // «Agregar cable de entrada / salida» de la barra inferior. Un POSTE sí se ancla:
  // es el punto de la ruta, no un nodo con diagrama.
  const CATS_CAJA_TRAZO = CATS_CAJA_MANGA;
  function _esCaja(cat) {
    return esCategoriaCajaManga(cat);
  }

  // Delega en js/mapa/ftth-colocacion.js
  function finishCableTraceAtPoint(coords, targetNodeId = null, pasoFinal = null, targetNodeCategoria = null) {
    return _colocacionMapa.finishCableTraceAtPoint(coords, targetNodeId, pasoFinal, targetNodeCategoria);
  }

  // Cursor y menú contextual sobre una o varias capas
  const _capasInteraccionMapa = new WeakMap();

  function _bindLayerInteractions(map, layerIds) {
    let registradas = _capasInteraccionMapa.get(map);
    if (!registradas) {
      registradas = new Set();
      _capasInteraccionMapa.set(map, registradas);
    }
    layerIds.forEach(layerId => {
      if (registradas.has(layerId)) return;
      registradas.add(layerId);
      map.on('contextmenu', layerId, e => {
        e.preventDefault();
        if (e.originalEvent) {
          try {
            e.originalEvent.preventDefault();
            e.originalEvent.stopPropagation();
          } catch (_) {}
        }
        _estadoColocacion.contextMenuHandled = true;
        _ctxFeature = _hidratarFeatureEvento(e.features && e.features[0]);

        // Un objeto que TODAVÍA no se ha guardado no existe en el servidor (su id
        // es provisional): no se puede mover ni borrar. Se avisa y no se abre menú.
        if (_ctxFeature && _ctxFeature.properties && _ctxFeature.properties.pendiente === true) {
          if (window.FTTHTipos) {
            window.FTTHTipos.showToast('Ese objeto aún no está guardado: pulsa GUARDAR antes de moverlo o borrarlo', 'warning');
          }
          return;
        }

        // ── Modo trazado de cables activo ─────────────────────────────────
        if (_estadoColocacion.modoActivo && _estadoColocacion.modoActivo.categoria === 'cables' && _estadoColocacion.pendingLine.length > 0) {
          const cat = (_ctxFeature && _ctxFeature.properties && _ctxFeature.properties.categoria)
            ? String(_ctxFeature.properties.categoria).toLowerCase()
            : '';

          // ── Caso A: Nodo final — anclar y terminar el trazado ──────────
          if (esCategoriaCajaManga(cat) || ['odf', 'olt'].includes(cat)) {
            const ptLng = _ctxFeature.geometry.coordinates[0];
            const ptLat = _ctxFeature.geometry.coordinates[1];
            const targetNodeId = _ctxFeature.properties.id;
            finishCableTraceAtPoint([ptLng, ptLat], targetNodeId, null, cat);
            return;
          }

          // ── Caso B: Poste o Armario — menú React de paso o reserva ─────────
          if (esCategoriaPoste(cat) || cat === 'armario') {
            const esArmario = cat === 'armario';
            const posteId = _ctxFeature.properties.id;
            const posteNombre = _ctxFeature.properties.tipo_nombre || (esArmario ? `Armario #${posteId}` : `Poste #${posteId}`);
            const ptLng = _ctxFeature.geometry.coordinates[0];
            const ptLat = _ctxFeature.geometry.coordinates[1];
            const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
            if (islands && typeof islands.openCablePosteMenu === 'function') {
              islands.openCablePosteMenu({
                x: Math.min(e.point.x, window.innerWidth - 260),
                y: Math.min(e.point.y, window.innerHeight - 180),
                nombre: posteNombre,
                esArmario,
                onAnclar: () => {
                  _pulsarElemento(posteId);
                  finishCableTraceAtPoint([ptLng, ptLat], posteId, { poste: posteId }, cat);
                },
                onPaso: () => {
                  _estadoColocacion.pendingLine.push([ptLng, ptLat]);
                  _recordarPaso({ poste: posteId });
                  _recordarPoste(posteId);
                  _pulsarElemento(posteId);
                  _trazadoMapa.updateDuctPreview();
                  if (window.FTTHTipos) window.FTTHTipos.showToast(`Punto de paso en ${posteNombre} marcado`, 'info');
                },
              });
            }
            return;
          }

          // Clic derecho sobre espacio libre o cualquier otra feature -> finalizar trazado libre
          finishCableTraceAtPoint([e.lngLat.lng, e.lngLat.lat]);
          return;
        }

        const clientPt = (e.originalEvent && typeof e.originalEvent.clientX === 'number')
          ? { x: e.originalEvent.clientX, y: e.originalEvent.clientY }
          : e.point;
        showContextMenu(clientPt, e.lngLat);
      });

      map.on('mouseenter', layerId, e => {
        if (!_estadoColocacion.modoActivo) {
          map.getCanvas().style.cursor = 'pointer';
          const feat = _hidratarFeatureEvento(e.features && e.features[0]);
          if (feat && feat.properties) {
            const props = feat.properties;
            const cat = String(props.categoria || '').toLowerCase();
            if (CATS_TOOLTIP.has(cat)) {
              const label = CAT_LABELS[cat] || props.tipo_nombre || cat;
              const nombre = props.tipo_nombre || label;
              const numero = props.numero != null ? props.numero : props.id;
              _mostrarTooltip(e.originalEvent.clientX, e.originalEvent.clientY, nombre, numero);
            }
          }
        }
      });
      map.on('mousemove', layerId, e => {
        if (_tooltipEl && _tooltipEl.classList.contains('visible')) {
          _tooltipEl.style.left = `${e.originalEvent.clientX + 14}px`;
          _tooltipEl.style.top  = `${e.originalEvent.clientY - 36}px`;
        }
      });
      map.on('mouseleave', layerId, () => {
        if (!_estadoColocacion.modoActivo) map.getCanvas().style.cursor = '';
        _ocultarTooltip();
      });
      // Clic izquierdo: muestra un pequeño popup (recuadro) con las propiedades del objeto.
      // EXCEPCIÓN: si hay modo colocación activo, el clic en el layer PROPAGA a handleMapClick
      map.on('click', layerId, e => {
        if (_colocacionMapa.estaMoviendo()) return;
        if (_estadoColocacion.modoActivo) {
          e._layerFeature = _hidratarFeatureEvento(e.features && e.features[0]);
          handleMapClick(e);
          return;
        }
        const feature = _hidratarFeatureEvento(e.features && e.features[0]);
        if (!feature || !feature.properties) return;
        
        showPropertiesPopup(feature, e.lngLat);
      });
    });
  }

  // ── Formateo central de propiedades ────────────────────────────────────────
  //
  // CLAVES_OCULTAS: campos que NUNCA aparecen en ninguna vista genérica de
  // propiedades (popup, menú contextual, o cualquier panel futuro).
  // Para añadir un campo a la lista negra en el futuro: EDITAR SOLO ESTA LÍNEA.
  //
  // Regla de arquitectura (ver .clinerules):
  //   Las propiedades de un elemento se muestran SIEMPRE a través de
  //   _renderPropsHtml — ninguna superficie nueva debe iterar props.entries()
  //   ni renderizar campos genéricos por su cuenta.
  //
  const CLAVES_OCULTAS = new Set([
    // Campos que tienen fila propia dedicada en el popup/modal (no duplicar)
    'name', 'nombre', 'estado', 'color', 'etiquetas', 'etiqueta', 'tipo_poste',
    'codigo', 'desc', 'descripcion', 'numero', 'prefijo',
    // Colores internos de plantilla
    'colorimp', 'colornoimp', 'colorproj', 'color_mapa',
    // Datos internos de lienzo o trazabilidad
    'diagrama_lienzo', 'diagrama', 'waypoints', 'layout', 'scale', 'bandejas',
    // Geometría / rutas — se muestran solo a través del inspector de fibra
    // o de la fila «Postes intermedios» controlada explícitamente.
    // «trazado_ruta» es la RECETA interna del backend (array de objetos):
    // volcarlo crudo produce «[object Object]» — nunca se muestra aquí.
    'trazado_ruta', 'postes_intermedios',
    // Coordenadas crudas — tienen su propia sección de coordenadas
    'lat', 'lon', 'lng', 'coordinates', 'coords_json',
  ]);

  /**
   * Genera filas HTML de propiedades de un elemento, filtrando siempre los
   * campos de CLAVES_OCULTAS. Es la ÚNICA función autorizada para iterar y
   * formatear props genéricas — popup y menú contextual la invocan en vez de
   * duplicar la lógica.
   *
   * @param {Object} instProps   Propiedades de instancia (parseInstProps ya aplicado)
   * @param {Object} tipoProps   Propiedades del tipo (parseInstProps ya aplicado)
   * @param {Object} [opts]
   * @param {'popup'|'ctx'} [opts.modo='popup']  Controla el HTML de cada fila:
   *   - 'popup': div flex estilizado (clic izquierdo)
   *   - 'ctx':   div compacto (menú contextual)
   * @param {string[]} [opts.extraIgnore=[]]  Claves adicionales a omitir en este contexto
   * @returns {string} HTML listo para inyectar
   */
  function _renderPropsHtml(instProps, tipoProps, opts) {
    const { modo = 'popup', extraIgnore = [] } = opts || {};
    const allProps = { ...tipoProps, ...instProps };
    const extraIgnoreSet = new Set(extraIgnore.map(k => k.toLowerCase()));

    let html = '';

    // reserva_m tiene formato especial ("Xm") — se trata antes del loop general
    if (instProps.reserva_m) {
      if (modo === 'popup') {
        html += `<div style="display:flex; justify-content:space-between; margin-bottom:2px;"><span style="color:#86868b;">Reserva:</span><span style="font-weight:500;">${instProps.reserva_m}m</span></div>`;
      } else {
        html += `<div><strong>Reserva:</strong> ${instProps.reserva_m}m</div>`;
      }
    }

    Object.entries(allProps).forEach(([k, v]) => {
      const keyLower = k.toLowerCase();
      // Filtro 1: lista negra central (CLAVES_OCULTAS)
      if (CLAVES_OCULTAS.has(keyLower)) return;
      // Filtro 2: reserva_m ya fue tratada arriba
      if (keyLower === 'reserva_m') return;
      // Filtro 3: ignorados específicos del contexto (e.g. 'codigo' en popup ya tiene fila propia)
      if (extraIgnoreSet.has(keyLower)) return;
      // Filtro 4: valores vacíos / no serializables
      if (v === null || v === undefined || v === '') return;
      if (typeof v === 'object') return;   // objetos crudos → nunca como texto

      const valor = String(v);
      const label = k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');

      if (modo === 'popup') {
        html += `<div style="display:flex; justify-content:space-between; margin-bottom:2px;"><span style="color:#86868b;">${label}:</span><span style="font-weight:500; text-align:right; max-width:60%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${valor}">${valor}</span></div>`;
      } else {
        html += `<div><strong>${label}:</strong> ${valor}</div>`;
      }
    });

    return html;
  }

  function _textoPuntosRuta(postesIntermedios) {
    return _seleccionMapa.textoPuntosRuta(postesIntermedios);
  }

  // ── Popup de Propiedades (Clic Izquierdo) ──────────────────────────────────
  // La vista vive en MapPropertiesPopupIsland (React + PopupShell). El modelo
  // de datos se construye en ftth-seleccion-elemento.js.
  let _activePopup = null;
  function showPropertiesPopup(feature, lngLat) {
    return _seleccionMapa.showPropertiesPopup(feature, lngLat);
  }

  // Abre el diagrama del elemento desde el mapa o desde una isla.
  function abrirDiagramaGlobal(id, categoria, tipoNombre) {
    return _seleccionMapa.abrirDiagramaGlobal(id, categoria, tipoNombre);
  }

  // ── Diagrama lógico del nodo (F3) ─────────────────────────────────────────
  function diagramaHabilitado() {
    return _seleccionMapa.diagramaHabilitado();
  }

  function tieneDiagrama(categoria) {
    return _seleccionMapa.tieneDiagrama(categoria);
  }

  async function abrirDiagramaDelElemento(props, geometry) {
    return _seleccionMapa.abrirDiagramaDelElemento(props, geometry);
  }

  // ── Configuración del apilado de objetos por zoom ────────────────────────
  // Los objetos anclados a un poste se apilan verticalmente usando un offset
  // en PÍXELES DE PANTALLA convertido a coordenadas por el API de MapLibre.
  //
  // La transición es SUAVE: entre STACK_ZOOM_START y STACK_ZOOM_FULL el
  // offset escala linealmente de 0 a STACK_PX_MAX, por lo que los objetos
  // "emergen" gradualmente del poste en lugar de saltar de golpe.
  //
  //   zoom < START  → colapsan sobre el poste (no se ven separados)
  //   zoom START→FULL → expansión progresiva
  //   zoom > FULL   → separación fija de STACK_PX_MAX px entre cada objeto
  //
  // Por qué START = 17: a zoom 15 un píxel ≈ 4.7 m, lo que daría ≈169 m
  // de separación con 36 px — imposible de ver como "cerca del poste".
  // A zoom 17 un px ≈ 1.2 m → 22 px ≈ 26 m → aún visible pero tolerable.
  // A zoom 19 un px ≈ 0.3 m → 22 px ≈  6 m → bien cerca del poste.
  const STACK_ZOOM_START = 17;   // zoom al que empiezan a abrirse
  const STACK_ZOOM_FULL  = 19;   // zoom al que alcanzan la separación máxima
  const STACK_PX_MAX     = 22;   // píxeles máximos entre cada objeto al stack

  /**
   * Factor de progresión del apilado [0, 1]:
   *   0 = objetos colapsados sobre el poste
   *   1 = separación completa (STACK_PX_MAX px por slot)
   */
  function _stackProgress(zoom) {
    if (zoom <= STACK_ZOOM_START) return 0;
    if (zoom >= STACK_ZOOM_FULL)  return 1;
    return (zoom - STACK_ZOOM_START) / (STACK_ZOOM_FULL - STACK_ZOOM_START);
  }

  /**
   * Convierte `pixeles` hacia el NORTE en un delta de latitud (grados).
   * Usa project/unproject de MapLibre para que sea exacto a cualquier zoom.
   */
  function _pixelesALatDelta(map, lon, lat, pixeles) {
    try {
      const screenPt = map.project([lon, lat]);
      const offsetPt = map.unproject([screenPt.x, screenPt.y - pixeles]);
      return offsetPt.lat - lat;
    } catch (e) {
      return pixeles * 0.0000001;
    }
  }

  function _aplicarDesplazamientoVerticalPostes(rawFeatures) {
    if (!Array.isArray(rawFeatures) || !rawFeatures.length) return rawFeatures || [];

    const map  = getMap();
    const zoom = map ? map.getZoom() : 0;
    const progress = _stackProgress(zoom);

    const polesById = new Map();
    rawFeatures.forEach(f => {
      if (f && f.properties && esCategoriaPoste(f.properties.categoria) && f.geometry && f.geometry.type === 'Point') {
        const id = Number(f.id || f.properties.id);
        polesById.set(id, { id, coords: [...f.geometry.coordinates] });
      }
    });

    const anchoredGroups = new Map();
    rawFeatures.forEach(f => {
      if (!f || !f.properties || f.geometry?.type !== 'Point') return;
      const cat = normalizarCategoriaMapa(f.properties.categoria);
      if (esCategoriaPoste(cat) || cat === 'ducto' || cat === 'cables') return;

      let poleId = Number(f.properties.poste_ref_id);
      if (!poleId || !polesById.has(poleId)) {
        const [lon, lat] = f.geometry.coordinates || [];
        for (const [pid, pdata] of polesById.entries()) {
          const [plon, plat] = pdata.coords;
          if (Math.abs(lon - plon) < 0.00002 && Math.abs(lat - plat) < 0.00002) {
            poleId = pid;
            f.properties.poste_ref_id = pid;
            break;
          }
        }
      }
      if (poleId && polesById.has(poleId)) {
        if (!anchoredGroups.has(poleId)) anchoredGroups.set(poleId, []);
        anchoredGroups.get(poleId).push(f);
      }
    });

    // Orden jerárquico: reserva/luminaria arriba, caja/splitter abajo
    const prioridades = {
      reserva: 1, luminaria: 1,
      manga: 2, fusion: 2,
      cajanap: 3, caja: 3, splitter: 3, olt: 3, odf: 3, armario: 3
    };

    return rawFeatures.map(f => {
      if (!f || !f.properties || f.geometry?.type !== 'Point') return f;
      const poleId = Number(f.properties.poste_ref_id);
      if (!poleId || !polesById.has(poleId)) return f;

      const poleData = polesById.get(poleId);
      const group    = anchoredGroups.get(poleId) || [];

      group.sort((a, b) => {
        const instA = parseInstProps(a.properties.propiedades_instancia);
        const instB = parseInstProps(b.properties.propiedades_instancia);
        const catA  = String(a.properties.categoria || '').toLowerCase();
        const catB  = String(b.properties.categoria || '').toLowerCase();
        const prioA = (instA.tipo === 'Reserva' || instA.reserva_m) ? 1 : (prioridades[catA] || 3);
        const prioB = (instB.tipo === 'Reserva' || instB.reserva_m) ? 1 : (prioridades[catB] || 3);
        if (prioA !== prioB) return prioA - prioB;
        return (Number(a.id || a.properties.id) || 0) - (Number(b.id || b.properties.id) || 0);
      });

      const idxInGroup = group.indexOf(f);
      if (idxInGroup < 0) return f;

      // Sin progresión → objeto sobre el poste (zoom demasiado lejano)
      if (progress === 0 || !map) return f;

      // Offset suave: escala con el progreso del zoom (0 → STACK_PX_MAX)
      const [plon, plat] = poleData.coords;
      const pixelesNorte = STACK_PX_MAX * progress * (idxInGroup + 1);
      const latDelta     = _pixelesALatDelta(map, plon, plat, pixelesNorte);

      return {
        ...f,
        geometry: { ...f.geometry, coordinates: [plon, plat + latDelta] }
      };
    });
  }

  // Vuelca las features en memoria al source de MapLibre
  function _setFeatureData() {
    const src = getMap()?.getSource('ftth-elementos');
    if (src) {
      const featuresWithId = (_currentFeatures || []).map(f => {
        if (!f) return f;
        const fid = f.id || (f.properties && f.properties.id);
        return { ...f, id: fid };
      });
      const shifted = _aplicarDesplazamientoVerticalPostes(featuresWithId);
      src.setData({ type: 'FeatureCollection', features: shifted });
    }
  }

  // ── Cola de objetos pendientes ────────────────────────────────────────────
  // Lo que se coloca NO se manda al servidor al momento: queda en esta cola
  // pintado como provisional (`pendiente: true`) y el POST real lo hace el
  // boton GUARDAR del panel, con TODO lo de la sesion. `alGuardar` es el
  // trabajo extra que solo se puede hacer cuando el objeto ya existe
  // (materializar hilos de un cable y anclar sus extremos).
  function _encolarPendiente(tempId, body, etiqueta, alGuardar = null, meta = null, color = null) {
    _pendientesGuardar.push({ tempId, body, etiqueta, alGuardar, meta, color });
    _avisarPendientes();
  }

  // ── Borrador persistente de pendientes ────────────────────────────────────
  // Los objetos se guardan en localStorage para no perderlos al cerrar/recargar.
  function _clavePendientes() {
    return `fibermap-pendientes-${window.currentProjectId || 'global'}`;
  }

  function _persistirPendientes() {
    try {
      const items = _pendientesGuardar.map(i => ({
        tempId: i.tempId,
        body: i.body,
        etiqueta: i.etiqueta,
        meta: i.meta,
        color: i.color,
      }));
      localStorage.setItem(_clavePendientes(), JSON.stringify(items));
    } catch (e) {
      console.warn('[pendientes] no se pudo guardar el borrador:', e);
    }
  }

  function _avisarPendientes() {
    _persistirPendientes();
    window.dispatchEvent(new CustomEvent('ftth-pendientes', {
      detail: { n: _pendientesGuardar.length },
    }));
  }

  function pendientesCount() {
    return _pendientesGuardar.length;
  }

  // Descarta del mapa y de la cola (y del borrador local) los objetos
  // provisionales indicados. Lo usa la ventana de resumen de colocación.
  function descartarPendientes(tempIds) {
    const ids = new Set((Array.isArray(tempIds) ? tempIds : []).map(id => String(id)));
    if (!ids.size) return 0;
    const antes = _pendientesGuardar.length;
    _pendientesGuardar = _pendientesGuardar.filter(item => !ids.has(String(item.tempId)));
    const eliminados = antes - _pendientesGuardar.length;
    ids.forEach(tempId => _quitarFeature(tempId));
    _avisarPendientes();
    return eliminados;
  }

  // Recrea el pos-proceso de un cable pendiente (materializar hilos y anclar
  // sus extremos) a partir de metadatos serializables, no de un closure.
  function _crearAlGuardarCable(meta) {
    return async (feature) => {
      if (!meta) return;
      const { nodoInicioId, nodoFinId } = meta;
      try {
        const mRes = await fetch(apiUrl(`/api/cables/${feature.properties.id}/materializar-hilos`), {
          method: 'POST',
        });
        if (!mRes.ok) return;
        if (!nodoInicioId && !nodoFinId) return;
        const hRes = await fetch(apiUrl(`/api/cables/${feature.properties.id}/hilos`));
        if (!hRes.ok) return;
        const hData = await hRes.json();
        const promises = [];
        for (const t of (hData.tubos || [])) {
          for (const h of (t.hilos || [])) {
            if (nodoInicioId) {
              promises.push(fetch(apiUrl(`/api/fibras/${h.id}/extremos/A`), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nodo_id: nodoInicioId }),
              }));
            }
            if (nodoFinId) {
              promises.push(fetch(apiUrl(`/api/fibras/${h.id}/extremos/B`), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nodo_id: nodoFinId }),
              }));
            }
          }
        }
        await Promise.allSettled(promises);
      } catch (e) {
        console.warn('[pendientes] error materializando o anclando:', e);
      }
    };
  }

  let _pendientesRestaurados = false;
  function _restaurarPendientes() {
    // `init()` puede re-registrarse (load + style.load); restaurar dos veces
    // duplicaría la cola y los objetos pendientes.
    if (_pendientesRestaurados) return;
    _pendientesRestaurados = true;
    let items = [];
    try {
      const raw = localStorage.getItem(_clavePendientes());
      if (raw) items = JSON.parse(raw) || [];
    } catch (e) {
      console.warn('[pendientes] borrador ilegible, se descarta:', e);
      return;
    }
    const existentes = new Set(_pendientesGuardar.map(i => i.tempId));
    for (const it of items) {
      if (!it || !it.tempId || existentes.has(it.tempId)) continue;
      const body = it.body || {};
      const categoria = body.categoria || 'poste';
      const esLineal = categoria === 'cables' || categoria === 'ducto';
      const geometria = esLineal
        ? { type: 'LineString', coordinates: body.coords_json || [] }
        : { type: 'Point', coordinates: [Number(body.lon), Number(body.lat)] };
      const feat = _featureProvisional(
        categoria,
        body.tipo_id,
        it.etiqueta,
        it.color || '#1d68bd',
        geometria,
      );
      feat.properties.id = it.tempId;
      feat.properties.pendiente = true;
      feat.properties.propiedades_instancia = body.propiedades_instancia || {};
      _addFeatureToMap(feat);
      const alGuardar = it.meta && it.meta.cat === 'cables'
        ? _crearAlGuardarCable(it.meta)
        : null;
      _pendientesGuardar.push({
        tempId: it.tempId,
        body,
        etiqueta: it.etiqueta,
        alGuardar,
        meta: it.meta,
        color: it.color,
      });
    }
    _avisarPendientes();
  }

  // Red de seguridad: si el usuario coloco objetos y no pulso GUARDAR,
  // el navegador pide confirmacion antes de cerrar o recargar la pestaña.
  // Los objetos siguen viviendo solo en memoria hasta `guardarObjetos()`.
  window.addEventListener('beforeunload', (e) => {
    if (!_pendientesGuardar || _pendientesGuardar.length === 0) return;
    e.preventDefault();
    // Algunos navegadores antiguos necesitan returnValue no vacio.
    e.returnValue = '';
  });

  // Feature provisional para pintar el objeto en el mismo clic,
  // sin esperar la respuesta del servidor (se sustituye al confirmarse).
  function _featureProvisional(categoria, tipoId, tipoNombre, color, geometry) {
    return {
      type: 'Feature',
      geometry: geometry,
      properties: {
        id: 'tmp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
        pendiente: true,
        categoria: categoria,
        tipo_id: tipoId,
        tipo_nombre: tipoNombre || categoria,
        color: color || '#1d68bd',
        propiedades_tipo: {},
        propiedades_instancia: {},
      },
    };
  }

  /**
   * Geometría CANÓNICA (la del inventario del proyecto) de un elemento.
   *
   * La geometría que trae un evento de capa de MapLibre es la de LA TESELA que
   * hay bajo el cursor: viene RECORTADA (y puede llegar como MultiLineString si
   * el recorte parte la línea). Esa geometría NO sirve para deducir por dónde
   * pasa un cable: solo incluye el trozo clicado. Cualquier código que necesite
   * la geometría completa de un elemento debe usar este helper.
   */
  function _geometriaCompleta(id) {
    const objetivo = Number(id);
    if (!Number.isFinite(objetivo)) return null;
    const feat = (_currentFeatures || []).find(f => f && f.properties
      && Number(f.properties.id) === objetivo);
    return (feat && feat.geometry) || null;
  }

  // Sustituye la provisional por la feature confirmada del servidor
  function _replaceFeature(tempId, feature) {
    let encontrada = false;
    _currentFeatures = _currentFeatures.map(f => {
      if (f.properties && f.properties.id === tempId) { encontrada = true; return feature; }
      return f;
    });
    if (!encontrada) _currentFeatures.push(feature);
    _setFeatureData();
    _actualizarEscalaMapa(getMap(), _currentFeatures);
    _updateStats();
  }

  // Descarta la provisional si el guardado falló
  function _quitarFeature(tempId) {
    _currentFeatures = _currentFeatures.filter(f => !(f.properties && f.properties.id === tempId));
    _setFeatureData();
    _actualizarEscalaMapa(getMap(), _currentFeatures);
    _updateStats();
  }

  function _addFeatureToMap(feature) {
    const map = getMap();
    if (!map) return;
    _currentFeatures.push(feature);
    if (map.getSource('ftth-elementos')) {
      _setFeatureData();
      _actualizarEscalaMapa(map, _currentFeatures);
    } else {
      _ensureFTTHLayers(map, { type: 'FeatureCollection', features: _currentFeatures });
    }
    _updateStats();
  }

  function _updateStats() {
    const count = (cat) => _currentFeatures.filter(f => f.properties && f.properties.categoria === cat).length;
    const el = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
    el('stat-postes', count('poste'));
    el('stat-cajas',  count('cajanap'));
    el('stat-mangas', count('manga'));
    el('stat-ductos', count('ducto'));
    el('stat-olts',   count('olt'));
    el('stat-odfs',   count('odf'));
  }

  // ── Selección Directa de Objeto desde la Barra Lateral ───────────────────
  async function seleccionarObjeto(categoria) {
    if (!window.currentProjectId) {
      alert("⚠️ Debes seleccionar o crear un proyecto arriba a la izquierda antes de agregar elementos.");
      return;
    }

    // Las islas del rail izquierdo (ObjectDockIsland) resaltan la categoría
    // activa escuchando este evento; ya no se toca el DOM del panel técnico.
    window.dispatchEvent(new CustomEvent('ftth:objeto-seleccionado', {
      detail: { categoria },
    }));

    let tipos = [];
    try {
      tipos = await window.FTTHTipos.getTipos(categoria);
    } catch (e) {
      console.warn('Error buscando tipos:', e);
    }

    if (tipos && tipos.length > 0) {
      // Mostrar modal selector con todos los tipos existentes en la base de datos
      mostrarPickerDeTipos(categoria, tipos);
    } else {
      // Auto-crear un tipo estándar en la base de datos para que el usuario nunca se quede bloqueado
      console.log('No hay tipos para', categoria, '— auto-creando...');
      const def = DEFAULT_DEFS[categoria] || { nombre: `${CAT_LABELS[categoria]} Estándar`, color: '#1d68bd', props: {} };
      try {
        const res = await fetch(apiUrl('/api/tipos/'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            proyecto_id: Number(window.currentProjectId),
            categoria: categoria,
            nombre_id: def.nombre,
            color_mapa: def.color,
            foto: null,
            observaciones: 'Creado automáticamente por selección rápida',
            propiedades: def.props
          })
        });
        if (res.ok) {
          const nuevoTipo = await res.json();
          activarModoColocacion(categoria, nuevoTipo.id, nuevoTipo.nombre_id, nuevoTipo.color_mapa);
        } else {
          if (window.FTTHTipos) window.FTTHTipos.openModal(categoria);
        }
      } catch (err) {
        console.error('Error auto-creando tipo:', err);
        if (window.FTTHTipos) window.FTTHTipos.openModal(categoria);
      }
    }
  }

  // ── Modal Selector de Tipos Existentes en BD ─────────────────────────────
  function mostrarPickerDeTipos(categoria, tipos) {
    if (typeof window !== 'undefined' && window.ShadcnIslands && typeof window.ShadcnIslands.openTypePicker === 'function') {
      window.ShadcnIslands.openTypePicker({
        categoria,
        tipos,
        onSelect: (sel) => {
          activarModoColocacion(categoria, sel.id, sel.nombre, sel.color);
        }
      });
      return;
    }
    let modal = document.getElementById('ftth-type-picker-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ftth-type-picker-modal';
      modal.className = 'type-picker-modal hidden';
      document.body.appendChild(modal);
    }

    const catLabel = CAT_LABELS[categoria] || categoria;

    let itemsHtml = tipos.map(t => {
      const color = t.color_mapa || '#1d68bd';
      const propsSummary = t.propiedades ? Object.entries(t.propiedades).map(([k, v]) => `${k}: ${v}`).join(' | ') : '';
      return `
        <div class="picker-tipo-item" data-id="${t.id}" data-nombre="${t.nombre_id}" data-color="${color}">
          <span class="ftth-elem-ico" style="width:24px; height:24px; flex-shrink:0; display:inline-flex; align-items:center; justify-content:center;">
            ${window.FTTHIconos ? FTTHIconos.imgHtml(categoria, 24) : ''}
          </span>
          <div style="flex:1; min-width:0;">
            <strong>${t.nombre_id}</strong>
            <small style="display:block; text-overflow:ellipsis; overflow:hidden; white-space:nowrap;">${propsSummary || 'Sin propiedades adicionales'}</small>
          </div>
          <span style="font-size:11px; background:#141414; color:#fff; padding:3px 8px; border-radius:4px; font-weight:600; flex-shrink:0;">Usar 📍</span>
        </div>
      `;
    }).join('');

    modal.innerHTML = `
      <div class="type-picker-card">
        <div class="type-picker-header">
          <span>${window.FTTHIconos ? FTTHIconos.imgHtml(categoria, 20) : ''} Selecciona el tipo de ${catLabel}</span>
          <button type="button" style="background:none;border:none;color:#141414;cursor:pointer;font-size:16px;line-height:1;" onclick="FTTHMapa.cerrarPickerModal()">✕</button>
        </div>
        <div class="picker-tipos-list">
          ${itemsHtml}
        </div>
        <div style="padding: 9px 10px; border-top: 1px solid var(--border-light); background: #fafafa; display:flex; gap:8px;">
          <button type="button" class="btn-primary" style="flex:1; font-size:12px; padding:7px 10px; cursor:pointer;" id="btn-picker-new-type">
            ➕ Crear nueva plantilla de ${catLabel}
          </button>
        </div>
      </div>
    `;

    modal.classList.remove('hidden');

    // Eventos de selección
    modal.querySelectorAll('.picker-tipo-item').forEach(item => {
      item.addEventListener('click', () => {
        const id = Number(item.dataset.id);
        const nombre = item.dataset.nombre;
        const color = item.dataset.color;
        cerrarPickerModal();
        activarModoColocacion(categoria, id, nombre, color);
      });
    });

    const btnNew = modal.querySelector('#btn-picker-new-type');
    if (btnNew) {
      btnNew.addEventListener('click', () => {
        cerrarPickerModal();
        if (window.FTTHTipos) window.FTTHTipos.openModal(categoria);
      });
    }
  }

  function cerrarPickerModal() {
    const modal = document.getElementById('ftth-type-picker-modal');
    if (modal) modal.classList.add('hidden');
  }




  // ── Modo Colocación / clic en mapa (módulo js/mapa/ftth-colocacion.js) ────
  function activarModoColocacion(categoria, tipoId, tipoNombre, color = '#1d68bd') {
    return _colocacionMapa.activarModoColocacion(categoria, tipoId, tipoNombre, color);
  }

  function desactivarModoColocacion() {
    return _colocacionMapa.desactivarModoColocacion();
  }

  function iniciarModoMoverElemento(feature) {
    return _colocacionMapa.iniciarModoMoverElemento(feature);
  }

  function handleMapClick(e) {
    return _colocacionMapa.handleMapClick(e);
  }

  function handleMapDblClick(e) {
    return _colocacionMapa.handleMapDblClick(e);
  }

  function handleMapMouseMove(e) {
    return _colocacionMapa.handleMapMouseMove(e);
  }

  function handleMapContextMenu(e) {
    return _colocacionMapa.handleMapContextMenu(e);
  }

  function colocarElemento(...args) {
    return _colocacionMapa.colocarElemento(...args);
  }

  function colocarDucto(...args) {
    return _colocacionMapa.colocarDucto(...args);
  }

  function agregarObjetoAlPoste(...args) {
    return _colocacionMapa.agregarObjetoAlPoste(...args);
  }

  function setModoSimple(soloUno) {
    return _colocacionMapa.setModoSimple(soloUno);
  }

  // ── Menú Contextual (Clic Derecho) ────────────────────────────────────────
  // La vista vive en MapContextMenuIsland (React + PopupShell). Aquí solo se
  // conserva el estado necesario para que el mapa ejecute las acciones.

  function showContextMenu(clientPt, lngLat) {
    return _seleccionMapa.showContextMenu(clientPt, lngLat);
  }

  /** Ejecuta una acción elegida en MapContextMenuIsland. */
  function ejecutarAccionContextMenu(action, id, extra) {
    return _seleccionMapa.ejecutarAccionContextMenu(action, id, extra);
  }

  async function eliminarElemento(id, nombre, numero) {
    if (!confirm(`¿Eliminar ${nombre} #${numero || id}?`)) return;
    try {
      const res = await fetch(apiUrl(`/api/elementos/${id}`), { method: 'DELETE' });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      _currentFeatures = _currentFeatures.filter(f => f.properties.id !== id);
      const src = getMap().getSource('ftth-elementos');
      if (src) src.setData({ type: 'FeatureCollection', features: _currentFeatures });
      if (window.FTTHCarpetas) window.FTTHCarpetas.loadCarpetas();
      if (window.FTTHTipos) window.FTTHTipos.showToast('Elemento eliminado ✓', 'success');
      _updateStats();
    } catch (err) {
      if (window.FTTHTipos) window.FTTHTipos.showToast(err.message, 'error');
    }
  }

// Propiedades: delegadas a las islas React (sin modal legacy)
  function parseInstProps(raw) {
    let instProps = raw;
    if (typeof instProps === 'string') {
      try { instProps = JSON.parse(instProps); } catch (_) { instProps = {}; }
    }
    if (!instProps || Array.isArray(instProps) || typeof instProps !== 'object') return {};
    return instProps;
  }

  function _getColorEtiquetaModal() {
    return '#0284c7';
  }

  function loadPropHistory() {
    return Promise.resolve([]);
  }

  function loadPropPhotos() {
    return Promise.resolve([]);
  }

  function showPropertiesModal(props, geometry) {
    if (!props) return;
    const catLower = String(props.categoria || '').toLowerCase();
    if (catLower === 'cables' && window.FTTHFibraInspector && typeof window.FTTHFibraInspector.abrir === 'function') {
      window.FTTHFibraInspector.abrir(props.id, { properties: props, geometry });
      return;
    }
    if (['armario', 'pop'].includes(catLower) && window.FTTHArmarioPropsModal && typeof window.FTTHArmarioPropsModal.abrir === 'function') {
      window.FTTHArmarioPropsModal.abrir(props.id, { properties: props, geometry });
      return;
    }
    if (window.ShadcnIslands && typeof window.ShadcnIslands.openElementProperties === 'function') {
      window.ShadcnIslands.openElementProperties(props, geometry);
    }
  }

  async function showPropertiesModalById(id, ev) {
    if (ev) { try { ev.preventDefault(); ev.stopPropagation(); } catch (_) {} }
    if (!id) return;
    try {
      const res = await fetch(apiUrl(`/api/elementos/${id}`));
      if (!res.ok) {
        const msg = `No se pudieron abrir las propiedades del elemento #${id} (la API respondió ${res.status}).`;
        if (window.FTTHTipos && window.FTTHTipos.showToast) window.FTTHTipos.showToast(msg, 'warning');
        return;
      }
      const fetched = await res.json();
      showPropertiesModal(fetched.properties || fetched, fetched.geometry);
    } catch (e) {
      console.warn('Error loading element properties:', e);
      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast(`No se pudieron abrir las propiedades del elemento #${id}: ${e.message}`, 'warning');
      }
    }
  }

  function switchPropTab() {}
  async function guardarPropiedadesElemento() {}

  // Usado por el popup de clientes (mismo escape que el resto del mapa).
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // ── Inicialización ────────────────────────────────────────────────────────
  let _initialized = false;

  function init() {
    const map = getMap();
    if (!map) {
      console.error('FTTHMapa.init(): window.map no está disponible!');
      return;
    }

    // Evitar doble inicialización
    if (_initialized) {
      console.log('FTTHMapa.init(): ya inicializado, re-registrando handlers...');
    }
    _initialized = true;

    console.log('FTTHMapa.init(): inicializando handlers de clic...');

    _propiedadesMapa.bindPropModalChrome();

    // Registrar eventos de clic y movimiento en MapLibre
    map.off('click', handleMapClick);
    map.on('click', handleMapClick);
    map.off('dblclick', handleMapDblClick);
    map.on('dblclick', handleMapDblClick);
    map.off('mousemove', handleMapMouseMove);
    map.on('mousemove', handleMapMouseMove);
    map.off('contextmenu', handleMapContextMenu);
    map.on('contextmenu', handleMapContextMenu);

    // Reposicionar el apilado en cada frame del zoom para que la expansión
    // sea completamente fluida (sin saltos al final del gesto de scroll).
    // requestAnimationFrame garantiza exactamente 1 actualización por frame
    // sin acumular llamadas redundantes.
    let _stackRaf = null;
    map.off('zoom', _handleZoomForStack);
    map.on('zoom', _handleZoomForStack);
    function _handleZoomForStack() {
      if (_stackRaf) return;   // ya hay una actualización programada para este frame
      _stackRaf = requestAnimationFrame(() => {
        _stackRaf = null;
        _setFeatureData();
      });
    }

    // Clic derecho GLOBAL en el mapa
    map.getCanvas().addEventListener('contextmenu', e => {
      e.preventDefault();
    }, { capture: false });

    // ESC cancela trazado de cable o suelta la colocación activa (lo resuelve ftth-colocacion.js)
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const target = e.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      _colocacionMapa.cancelarTrazadoCable();
      _colocacionMapa.cancelarColocacionPorEscape();
    });

    window.removeEventListener('project-changed', cargarTodosElementos);
    window.addEventListener('project-changed', cargarTodosElementos);
    window.removeEventListener('ftth:flags', _alCambiarFlagsEscala);
    window.addEventListener('ftth:flags', _alCambiarFlagsEscala);

    // Restaurar el borrador local antes de cargar la red del servidor.
    _restaurarPendientes();
    _actualizarEscalaMapa(map, _currentFeatures);

    if (map && typeof map.isStyleLoaded === 'function' && map.isStyleLoaded()) {
      cargarTodosElementos();
    } else {
      map.once('load', cargarTodosElementos);
    }
  }

  // Botón "Guardar" del panel: manda al servidor TODOS los objetos pendientes de
  // esta sesión (modo UNO y VARIOS, y también los trazados de cable/ducto), en el
  // orden en que se colocaron. Lo que el servidor confirma sustituye a la feature
  // provisional; lo que falla se retira del mapa y se avisa con el motivo.
  function _resolverTemporales(body, idsReales) {
    // Un cable trazado por postes que todavía estaban pendientes apunta a ids
    // `tmp-…`: aquí se cambian por los ids reales (los postes se guardan antes).
    const props = body && body.propiedades_instancia;
    if (!props || !idsReales.size) return body;
    const cambio = (v) => (typeof v === 'string' && idsReales.has(v)) ? idsReales.get(v) : v;
    if (Array.isArray(props.postes_intermedios)) {
      props.postes_intermedios = props.postes_intermedios.map(cambio);
    }
    if (Array.isArray(props.trazado_ruta)) {
      props.trazado_ruta = props.trazado_ruta.map(p => (p && typeof p === 'object' && 'poste' in p)
        ? { ...p, poste: cambio(p.poste) } : p);
    }
    return body;
  }

  async function guardarObjetos() {
    const enCola = _pendientesGuardar.slice();
    if (!enCola.length) {
      if (window.FTTHTipos) window.FTTHTipos.showToast('No hay objetos pendientes de guardar', 'info');
      return 0;
    }
    let guardados = 0;
    const pendientesRestantes = [];
    const fallos = [];
    const idsReales = new Map();   // tempId -> id real (para remapear los cables)

    for (const item of enCola) {
      try {
        const res = await fetch(apiUrl('/api/elementos/'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(_resolverTemporales(item.body, idsReales)),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: 'Error de red' }));
          throw new Error(err.detail || err.message || `Error ${res.status}`);
        }
        const feature = await res.json();
        _replaceFeature(item.tempId, feature);   // la provisional pasa a ser la real
        if (item.tempId) idsReales.set(item.tempId, feature.properties.id);
        console.log('[guardar] guardado:', feature.properties.id, item.etiqueta);
        if (item.alGuardar) {
          try { await item.alGuardar(feature); } catch (e) { console.warn('[guardar] pos-proceso:', e); }
        }
        guardados++;
      } catch (err) {
        // Se conserva el borrador y el objeto provisional para reintentar.
        pendientesRestantes.push(item);
        console.error('[guardar] falló', item.etiqueta, err);
        fallos.push(`${item.etiqueta}: ${err.message}`);
      }
    }

    _pendientesGuardar = pendientesRestantes;
    _avisarPendientes();

    try {
      if (window.FTTHCarpetas && window.FTTHCarpetas.loadCarpetas) window.FTTHCarpetas.loadCarpetas();
      await cargarTodosElementos();
    } catch (e) {
      console.warn('[guardar] no se pudo refrescar del servidor:', e);
    }
    _updateStats();
    desactivarModoColocacion();
    console.log(`[guardar] pendientes guardados=${guardados} fallos=${fallos.length}`);

    if (window.FTTHTipos) {
      if (fallos.length) {
        window.FTTHTipos.showToast(`Guardados ${guardados} · ${fallos.length} con error: ${fallos[0]}`, 'error');
      } else {
        window.FTTHTipos.showToast(`✓ ${guardados} objeto(s) guardado(s)`, 'success');
      }
    }
    return guardados;
  }

  async function eliminarElementoDirecto(id) {
    _currentFeatures = _currentFeatures.filter(f => f.properties.id !== Number(id));
    const src = getMap()?.getSource('ftth-elementos');
    if (src) src.setData({ type: 'FeatureCollection', features: _currentFeatures });
    const res = await fetch(apiUrl(`/api/elementos/${id}`), { method: 'DELETE' });
    if (!res.ok) throw new Error(`Error ${res.status}`);
    _updateStats();
  }

  async function irAElemento(id) {
    const map = getMap();
    if (!map || !id) return;
    id = Number(id);

    let feat = _currentFeatures.find(f => Number(f.id || (f.properties && f.properties.id)) === id);
    if (!feat) {
      try {
        const res = await fetch(apiUrl(`/api/elementos/${id}?_t=${Date.now()}`), { cache: 'no-store' });
        if (res.ok) feat = await res.json();
      } catch (e) {}
    }
    if (!feat || !feat.geometry) return;

    let center = null;
    if (feat.geometry.type === 'Point') {
      center = feat.geometry.coordinates;
    } else if (feat.geometry.type === 'LineString') {
      const coords = feat.geometry.coordinates || [];
      if (coords.length) {
        const mid = Math.floor(coords.length / 2);
        center = coords[mid];
      }
    }

    if (center && center.length >= 2) {
      map.flyTo({ center: [center[0], center[1]], zoom: 19, duration: 1200 });
      const props = feat.properties || {};
      const catLabel = props.tipo_nombre || props.categoria || 'Elemento';
      // El toast habla del número VISIBLE (el correlativo del tipo)
      if (window.FTTHTipos) window.FTTHTipos.showToast(`Enfocando ${catLabel} #${props.numero || id} en el mapa`, 'info');
      setTimeout(() => {
        showPropertiesPopup(feat, { lng: center[0], lat: center[1] });
      }, 1250);
    }
  }

  function fitToElements() {
    const map = getMap();
    if (!map || !_currentFeatures || _currentFeatures.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    let count = 0;
    _currentFeatures.forEach(f => {
      if (f.geometry) {
        if (f.geometry.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
          bounds.extend(f.geometry.coordinates);
          count++;
        } else if (f.geometry.type === 'LineString' && Array.isArray(f.geometry.coordinates)) {
          f.geometry.coordinates.forEach(pt => {
            if (Array.isArray(pt) && pt.length >= 2) {
              bounds.extend(pt);
              count++;
            }
          });
        }
      }
    });
    if (count > 0) {
      map.fitBounds(bounds, { padding: 80, maxZoom: 18, duration: 1000 });
      if (window.FTTHTipos) window.FTTHTipos.showToast('Centrado en los elementos del mapa', 'info');
    }
  }

  // ── Iluminación de trazabilidad óptica en el mapa exterior ──────────────
  let _traceAnimId = null;

  async function iluminarTraza(cableIds, colorHex, direccion) {
    const map = getMap();
    if (!map) return;
    const cIds = (cableIds || []).map(Number).filter(Number.isFinite);
    if (!cIds.length) {
      limpiarTraza();
      return;
    }

    // 1. Encontrar las features de cable en memoria o cargarlas
    let features = (_currentFeatures || []).filter(f => f && cIds.includes(Number(f.id || (f.properties && f.properties.id))));
    if (features.length < cIds.length) {
      for (const cid of cIds) {
        if (!features.some(f => Number(f.id || (f.properties && f.properties.id)) === cid)) {
          try {
            const res = await fetch(apiUrl(`/api/elementos/${cid}`));
            if (res.ok) {
              const feat = await res.json();
              if (feat && feat.geometry) features.push(feat);
            }
          } catch (_) {}
        }
      }
    }

    if (!features.length) return;

    // Color idéntico de luz del armario (#f59e0b ámbar), sólido, sin animación ni doble capa rayada
    const col = '#f59e0b';
    const fc = { type: 'FeatureCollection', features };

    const srcId = 'ftth-trace-pulse-source';
    const glowLayerId = 'ftth-trace-glow-layer';
    const pulseLayerId = 'ftth-trace-pulse-layer';

    // Eliminar completamente la capa secundaria de rayas/punteada para evitar el doble color
    if (map.getLayer(pulseLayerId)) {
      try { map.removeLayer(pulseLayerId); } catch (_) {}
    }

    if (map.getSource(srcId)) {
      map.getSource(srcId).setData(fc);
    } else {
      map.addSource(srcId, { type: 'geojson', data: fc });
    }

    if (!map.getLayer(glowLayerId)) {
      map.addLayer({
        id: glowLayerId,
        type: 'line',
        source: srcId,
        paint: {
          'line-color': col,
          'line-width': 6.5,
          'line-opacity': 0.95
        }
      });
    } else {
      map.setPaintProperty(glowLayerId, 'line-color', col);
      map.setPaintProperty(glowLayerId, 'line-width', 6.5);
      map.setPaintProperty(glowLayerId, 'line-opacity', 0.95);
      map.setLayoutProperty(glowLayerId, 'visibility', 'visible');
    }

    // Centrar suavemente en los cables iluminados si hay geometrías
    try {
      const bounds = new maplibregl.LngLatBounds();
      features.forEach(f => {
        if (f.geometry && f.geometry.type === 'LineString' && Array.isArray(f.geometry.coordinates)) {
          f.geometry.coordinates.forEach(c => bounds.extend(c));
        }
      });
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { padding: 90, maxZoom: 18, duration: 500 });
      }
    } catch (_) {}

    // Sin bucles de animación continuos: ligero, estático, nítido y cero lag
    if (_traceAnimId) {
      cancelAnimationFrame(_traceAnimId);
      _traceAnimId = null;
    }
  }

  function limpiarTraza() {
    if (_traceAnimId) {
      cancelAnimationFrame(_traceAnimId);
      _traceAnimId = null;
    }
    const map = getMap();
    if (!map) return;
    const srcId = 'ftth-trace-pulse-source';
    const glowLayerId = 'ftth-trace-glow-layer';
    const pulseLayerId = 'ftth-trace-pulse-layer';

    if (map.getLayer(pulseLayerId)) {
      try { map.removeLayer(pulseLayerId); } catch (_) {}
    }
    if (map.getLayer(glowLayerId)) {
      map.setLayoutProperty(glowLayerId, 'visibility', 'none');
    }
    if (map.getSource(srcId)) {
      map.getSource(srcId).setData({ type: 'FeatureCollection', features: [] });
    }
  }

  return {
    init,
    cargarTodosElementos,
    fitToElements,
    seleccionarObjeto,
    activarModoColocacion,
    desactivarModoColocacion,
    setModoSimple,
    guardarObjetos,
    pendientesCount,
    descartarPendientes,
    getPendientes: () => _pendientesGuardar,
    cerrarPickerModal,
    mostrarPickerDeTipos,
    eliminarElementoDirecto,
    guardarPropiedadesElemento,
    switchPropTab,
    loadPropHistory,
    loadPropPhotos,
    showPropertiesModal,
    showPropertiesModalById,
    ejecutarAccionContextMenu,
    irAElemento,
    // Resaltado de un elemento desde paneles externos (inspector de fibra, etc.)
    resaltarElemento,
    iluminarTraza,
    limpiarTraza,
    // Capa lógica (F3): diagrama del nodo
    obtenerFeature: (id) => _currentFeatures.find(f => (f.properties && f.properties.id == id) || f.id == id),
    tieneDiagrama,
    abrirDiagramaDelElemento,
    abrirDiagramaGlobal,
    calcularEventoOTDR,
    localizarEventoOTDR,
    limpiarEventoOTDR,
    obtenerCablesDeNodo,
    abrirHerramientaOTDRGlobal,
    categorias: catsMapa
  };

})();

window.FTTHMapa = FTTHMapa;
window.showPropertiesModal = FTTHMapa.showPropertiesModal;
window.showPropertiesModalById = FTTHMapa.showPropertiesModalById;
window.irAElemento = FTTHMapa.irAElemento;
window.fitToElements = FTTHMapa.fitToElements;
