/**
 * ftth-mapa.js
 * Capas MapLibre, colocación directa de elementos, persistencia en BD y sincronización en tiempo real.
 */

const FTTHMapa = (() => {

  // ── Familias de categorías del mapa (fuente única de filtros) ─────────────
  // Se exponen en FTTHMapa.categorias para que otras capas (p. ej. Carpetas)
  // construyan exactamente los mismos filtros sin duplicar listas.
  const CATS_POSTE = ['poste', 'postes', 'post', 'pole', 'poles'];
  const CATS_CAJA_MANGA = [
    'cajanap', 'caja', 'cajas', 'nap', 'caja-nap', 'caja_nap', 'cto',
    'manga', 'mangas',
  ];
  const CATS_OTROS_NODOS = [
    'odf', 'olt', 'armario', 'splitter', 'fusion', 'reserva', 'luminaria', 'switches',
  ];
  const normalizarCategoriaMapa = (cat) => String(cat || '').trim().toLowerCase();
  const esCategoriaPoste = (cat) => CATS_POSTE.includes(normalizarCategoriaMapa(cat));
  const esCategoriaCajaManga = (cat) => CATS_CAJA_MANGA.includes(normalizarCategoriaMapa(cat));
  const catsMapa = {
    poste: CATS_POSTE,
    cajaManga: CATS_CAJA_MANGA,
    otrosNodos: CATS_OTROS_NODOS,
    normalizar: normalizarCategoriaMapa,
    esPoste: esCategoriaPoste,
    esCajaManga: esCategoriaCajaManga,
  };

  // ── Estado ────────────────────────────────────────────────────────────────
  let _modoActivo = null;        // { categoria, tipoId, tipoNombre, color }
  let _modoSimple = true;        // Por defecto: UN solo objeto; ilimitado solo si se elige.
  let _pendientesGuardar = [];   // objetos colocados que AUN no se han mandado al servidor
  let _pendingLine = [];         // puntos de ducto en progreso
  let _currentFeatures = [];     // Features en memoria local del proyecto activo
    let _ctxFeature = null;
  // Postes por los que PASA el trazado (puntos de paso), en el ORDEN exacto en que
  // el usuario fue haciendo clic. Se guarda con el cable (postes_intermedios) porque
  // el motor de fallas necesita la ruta física poste por poste.
  let _postesIntermedios = [];

  // La ruta COMPLETA del trazado, paso por paso y en orden:
  //   { poste: 126 }  → ese vértice se lee siempre de la lat/lon ACTUAL del poste
  //   { punto: [lon,lat] } → clic libre (se conserva tal cual)
  // Con esto la geometría del cable se puede rehacer cuando un poste se mueve,
  // sin perder los puntos libres ni el orden original.
  let _rutaTrazo = [];

  /** Apunta un paso de la ruta del trazado (poste o punto libre). */
  function _recordarPaso(paso) {
    if (!paso) return;
    if (paso.poste != null) {
      const id = Number(paso.poste);
      if (!Number.isFinite(id) || id <= 0) return;
      _rutaTrazo.push({ poste: id });
      return;
    }
    const par = paso.punto;
    if (!Array.isArray(par) || par.length < 2) return;
    const lon = Number(par[0]);
    const lat = Number(par[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    _rutaTrazo.push({ punto: [lon, lat] });
  }

  /** Apunta un poste en la ruta del trazado (sin reordenar y sin repetir el anterior). */
  function _recordarPoste(posteId) {
    const id = Number(posteId);
    if (!Number.isFinite(id) || id <= 0) return;
    if (_postesIntermedios[_postesIntermedios.length - 1] === id) return;
    _postesIntermedios.push(id);
  }

  // ── Motor de pulsos azules del trazado de cables ─────────────────────────
  // Cada poste seleccionado durante el trazado dispara DOS ondas expansivas
  // azules (latido doble) mediante un único rAF y una fuente GeoJSON animada.
  // Es independiente del pulso rojo del OTDR y se limpia al salir del modo.
  const _TRACE_PULSE_SOURCE = 'ftth-trazado-pulso-source';
  const _TRACE_PULSE_LAYER = 'ftth-trazado-pulso-layer';
  const _pulsosTrazado = new Map(); // idElemento -> { coord, inicio, duracion }
  let _pulsosTrazadoFrame = null;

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

  function _asegurarCapaPulsoTrazado(map) {
    if (!map.getSource(_TRACE_PULSE_SOURCE)) {
      map.addSource(_TRACE_PULSE_SOURCE, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!map.getLayer(_TRACE_PULSE_LAYER)) {
      map.addLayer({
        id: _TRACE_PULSE_LAYER,
        type: 'circle',
        source: _TRACE_PULSE_SOURCE,
        paint: {
          'circle-radius': ['get', 'radio'],
          'circle-color': '#0284c7',
          'circle-opacity': ['get', 'opacidad'],
          'circle-stroke-width': ['get', 'grosor_borde'],
          'circle-stroke-color': '#0ea5e9',
          'circle-stroke-opacity': ['get', 'opacidad_borde'],
        },
      });
    } else {
      map.setLayoutProperty(_TRACE_PULSE_LAYER, 'visibility', 'visible');
    }
  }

  function _detenerPulsosTrazado() {
    if (_pulsosTrazadoFrame != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(_pulsosTrazadoFrame);
    }
    _pulsosTrazadoFrame = null;
    _pulsosTrazado.clear();
    const map = getMap();
    if (!map) return;
    try {
      const src = map.getSource(_TRACE_PULSE_SOURCE);
      if (src && typeof src.setData === 'function') {
        src.setData({ type: 'FeatureCollection', features: [] });
      }
      if (map.getLayer(_TRACE_PULSE_LAYER)) {
        map.setLayoutProperty(_TRACE_PULSE_LAYER, 'visibility', 'none');
      }
    } catch (_) { /* estilo aún no disponible */ }
  }

  function _buclePulsosTrazado(map) {
    if (_pulsosTrazadoFrame != null) return;
    const paso = (ahora) => {
      if (!map.getLayer(_TRACE_PULSE_LAYER) || !map.getSource(_TRACE_PULSE_SOURCE)) {
        _pulsosTrazadoFrame = null;
        _pulsosTrazado.clear();
        return;
      }
      const features = [];
      _pulsosTrazado.forEach((pulso, clave) => {
        const transcurrido = Math.max(0, ahora - pulso.inicio);
        if (transcurrido >= pulso.duracion) {
          _pulsosTrazado.delete(clave);
          return;
        }
        // Dos latidos por clic: segunda onda desfasada 190 ms. Cada onda dura
        // 520 ms y se expande de 8 a 32 px desvaneciéndose al final.
        for (let k = 0; k < 2; k++) {
          const t = (transcurrido - k * 190) / 520;
          if (t < 0 || t > 1) continue;
          const eased = 1 - Math.pow(1 - t, 2);
          const opacidad = Math.pow(1 - t, 0.8);
          features.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: pulso.coord },
            properties: {
              radio: 8 + eased * 24,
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
        map.getSource(_TRACE_PULSE_SOURCE).setData({ type: 'FeatureCollection', features });
      } catch (_) { /* fuente retirada */ }
      if (typeof map.triggerRepaint === 'function') map.triggerRepaint();
      if (_pulsosTrazado.size > 0) {
        _pulsosTrazadoFrame = requestAnimationFrame(paso);
      } else {
        _pulsosTrazadoFrame = null;
        try {
          if (map.getLayer(_TRACE_PULSE_LAYER)) {
            map.setLayoutProperty(_TRACE_PULSE_LAYER, 'visibility', 'none');
          }
        } catch (_) {}
      }
    };
    _pulsosTrazadoFrame = requestAnimationFrame(paso);
  }

  /**
   * Lanza el pulso azul doble (dos ondas) en una coordenada [lon, lat].
   * `clave` identifica el pulso (id del elemento o "ruta:<id>") para que un
   * segundo clic sobre el mismo objeto reinicie su latido sin duplicarlo.
   */
  function _lanzarPulsoEnCoordenada(clave, coord, duracion = 1150) {
    const map = getMap();
    if (!map || !Array.isArray(coord) || coord.length < 2) return;
    const lon = Number(coord[0]);
    const lat = Number(coord[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    _asegurarCapaPulsoTrazado(map);
    _pulsosTrazado.set(String(clave), {
      coord: [lon, lat],
      inicio: (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(),
      duracion,
    });
    _buclePulsosTrazado(map);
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

  /**
   * Ancho del panel lateral derecho visible que el mapa debe compensar al
   * centrar un elemento. Soporta el PanelShell React actual (`data-shell="panel"`)
   * y el inspector legacy (`.inspector-root.active .inspector`).
   */
  function _anchoPanelDerechoMapa() {
    const panel = document.querySelector('[data-shell="panel"]')
      || document.querySelector('.inspector-root.active .inspector');
    if (!panel || !panel.getBoundingClientRect) return 0;
    try {
      const rect = panel.getBoundingClientRect();
      const w = Number(rect.width) || 0;
      if (w <= 0 || rect.right < window.innerWidth - 40) return 0;
      return Math.min(Math.round(w) + 16, Math.round(window.innerWidth * 0.55));
    } catch (_) {
      return 0;
    }
  }

  // ── Resaltar un elemento desde el inspector (clic en lista de postes) ──────
  /**
   * Centra el mapa suavemente en el elemento con ese ID (compensando el ancho
   * del panel lateral derecho para que no quede tapado) y dispara el pulso azul
   * doble del motor de pulsos (el mismo que usa el trazado de cables).
   *
   * @param {number|string} id  ID del elemento a resaltar
   */
  async function resaltarElemento(id) {
    const map = getMap();
    if (!map || id == null) return;
    const numId = Number(id);
    if (!Number.isFinite(numId)) return;

    // 1. Buscar la feature en memoria
    let feat = (_currentFeatures || []).find(
      f => f && (Number(f.id) === numId || (f.properties && Number(f.properties.id) === numId))
    );

    // 2. Si no está en memoria local, obtener de la API
    if (!feat) {
      try {
        const res = await fetch(apiUrl(`/api/elementos/${numId}`));
        if (res.ok) feat = await res.json();
      } catch (e) {
        console.warn('[FTTHMapa] No se pudo cargar elemento para resaltar:', e);
      }
    }

    if (!feat || !feat.geometry) return;

    // 3. Extraer coordenadas (Point o centro de LineString)
    let center = null;
    if (feat.geometry.type === 'Point' && Array.isArray(feat.geometry.coordinates)) {
      center = feat.geometry.coordinates;
    } else if (feat.geometry.type === 'LineString' && Array.isArray(feat.geometry.coordinates)) {
      const pts = feat.geometry.coordinates;
      center = pts[Math.floor(pts.length / 2)];
    }

    if (!center || center.length < 2) return;
    const coord = [Number(center[0]), Number(center[1])];
    if (!Number.isFinite(coord[0]) || !Number.isFinite(coord[1])) return;

    // 4. Centrar suavemente en el mapa compensando el panel lateral derecho real
    const padRight = _anchoPanelDerechoMapa();
    map.easeTo({
      center: coord,
      duration: 650,
      padding: { top: 40, bottom: 40, left: 40, right: padRight },
      essential: true,
    });

    // 5. Pulso azul doble (dos ondas) colocado en el punto exacto del poste/nodo
    _lanzarPulsoEnCoordenada(`ruta:${numId}`, coord, 1500);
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

  const CATEGORIA_A_GRUPO = {
    cables: 'cables',
    cajanap: 'cajas',
    manga: 'cajas',
    armario: 'armarios',
    olt: 'armarios',
    odf: 'armarios',
    switches: 'armarios',
    poste: 'postes',
    luminaria: 'postes',
    ducto: 'ductos',
    splitter: 'splitters',
    cliente: 'clientes',
    inmueble: 'clientes'
  };

  let _propCatalogoEtiquetas = [];
  let _propEtiquetasSeleccionadas = [];
  let _propCurrentGrupo = 'general';

  async function _cargarCatalogoEtiquetasModal(grupo) {
    try {
      const pid = window.currentProjectId || 1;
      const res = await fetch(apiUrl(`/api/etiquetas?grupo=${encodeURIComponent(grupo)}&proyecto_id=${pid}`));
      if (res.ok) {
        _propCatalogoEtiquetas = await res.json();
      } else {
        _propCatalogoEtiquetas = [];
      }
    } catch (e) {
      console.warn('[FTTHMapa] Error cargando catálogo de etiquetas:', e);
      _propCatalogoEtiquetas = [];
    }
  }

  function _getColorEtiquetaModal(nombre) {
    const enc = _propCatalogoEtiquetas.find(e => (e.nombre || '').toLowerCase() === (nombre || '').toLowerCase());
    return enc ? (enc.color || '#0284c7') : '#0284c7';
  }

  function _renderPropEtiquetasUI() {
    const contenedor = document.getElementById('prop-tags-selected');
    const selector = document.getElementById('prop-field-etiquetas');
    if (!contenedor || !selector) return;

    if (!_propEtiquetasSeleccionadas || _propEtiquetasSeleccionadas.length === 0) {
      contenedor.innerHTML = '<span class="prop-tag-empty">Sin etiquetas asignadas</span>';
    } else {
      contenedor.innerHTML = _propEtiquetasSeleccionadas.map(tag => {
        const color = _getColorEtiquetaModal(tag);
        return `<span class="prop-tag-pill" style="background:${color};" data-tag="${escapeHtml(tag)}">` +
               `<span>${escapeHtml(tag)}</span>` +
               `<span class="prop-tag-remove" title="Quitar etiqueta" data-remove-tag="${escapeHtml(tag)}">&times;</span>` +
               `</span>`;
      }).join('');
    }

    const seleccionadasSet = new Set((_propEtiquetasSeleccionadas || []).map(t => t.toLowerCase()));
    const disponibles = (_propCatalogoEtiquetas || []).filter(e => !seleccionadasSet.has((e.nombre || '').toLowerCase()));
    selector.innerHTML = '<option value="">+ Seleccionar etiqueta existente...</option>' +
      disponibles.map(e => `<option value="${escapeHtml(e.nombre)}">${escapeHtml(e.nombre)}</option>`).join('');
  }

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
  function iconoHTML(categoria, size = 15, extraStyle = 'vertical-align:-3px;margin-right:5px;') {
    const cat = String(categoria || '').toLowerCase();
    const iconos = (window.FTTHIconos && window.FTTHIconos.ICONOS) || null;
    if (!iconos || !iconos[cat]) return '';
    return window.FTTHIconos.imgHtml(cat, size, '', extraStyle);
  }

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

  // Crea las capas de etiquetas e íconos:
  // 1) ftth-postes-layer: capa de símbolos SDF para los postes (cuadrados coloreados dinámicamente)
  // 2) ftth-labels-layer: capa de símbolos no-SDF para cajas, mangas, etc. (SVGs a color)
  // Al estar separadas en dos capas distintas, WebGL no mezcla SDF y no-SDF en un mismo buffer.
  function _sufijoEstadoExpr() {
    return ['case',
      ['==', ['get', 'estado'], 'en_proyecto'], ' · EN PROYECTO',
      ['==', ['get', 'estado'], 'certificado'], ' · ✓ CERTIFICADO',
      ['==', ['get', 'estado'], 'no_implantado'], ' · NO IMPLANTADO',
      ['==', ['get', 'estado'], 'no_usable'], ' · NO USABLE',
      ['==', ['get', 'licensing_status'], 1], ' · LIC. EN REVISIÓN',
      ['==', ['get', 'licensing_status'], 2], ' · LICENCIADO',
      ''
    ];
  }

  function _filtroCategoriaEn(categorias) {
    return ['in', ['downcase', ['get', 'categoria']], ['literal', categorias]];
  }

  function _filtroCategoriaFuera(categorias) {
    return ['!', ['in', ['downcase', ['get', 'categoria']], ['literal', categorias]]];
  }

  function _campoTextoEtiquetaExpr() {
    return ['concat', ['case',
      ['has', 'pendiente'], ['get', 'tipo_nombre'],
      ['!=', ['coalesce', ['get', 'etiqueta'], ''], ''],
      ['concat', ['get', 'tipo_nombre'], ' #',
        ['to-string', ['coalesce', ['get', 'numero'], ['get', 'id']]],
        '\n[', ['get', 'etiqueta'], ']'],
      ['concat', ['get', 'tipo_nombre'], ' #',
        ['to-string', ['coalesce', ['get', 'numero'], ['get', 'id']]]]], _sufijoEstadoExpr()];
  }

  function _opacidadEstadoExpr() {
    return ['case',
      ['==', ['get', 'estado'], 'no_implantado'], 0.5,
      ['==', ['get', 'estado'], 'no_usable'], 0.55,
      1
    ];
  }

  function _addLabelsLayerWhenReady(map, srcId) {
    const crear = () => {
      // 1. Capa de Postes (SDF - cuadrado redondeado coloreable por tipo)
      if (!map.getLayer('ftth-postes-layer')) {
        try {
          map.addLayer({
            id: 'ftth-postes-layer',
            type: 'symbol',
            source: srcId,
            filter: _filtroCategoriaEn(CATS_POSTE),
            layout: {
              'icon-image': 'ftth-shape-square',
              'icon-size': 0.75,
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              'icon-offset': [0, 0],
              'icon-anchor': 'center',
              'text-field': _campoTextoEtiquetaExpr(),
              'text-size': 12,
              'text-offset': [0, 0.9],
              'text-anchor': 'top',
              'text-allow-overlap': true,
              'text-ignore-placement': true,
            },
            paint: {
              'icon-color': ['coalesce', ['get', 'color'], '#64748b'],
              'icon-halo-color': '#ffffff',
              'icon-halo-width': 2,
              'icon-halo-blur': 0,
              'text-color': '#0f172a',
              'text-halo-color': '#ffffff',
              'text-halo-width': 2,
              'icon-opacity': _opacidadEstadoExpr(),
              'text-opacity': _opacidadEstadoExpr(),
            },
          });
        } catch (e) {
          console.warn('[mapa] la capa ftth-postes-layer no se pudo crear:', e && e.message);
        }
      }

      // 2. Capa de Nodos e Infraestructura (no-SDF - Armarios, ODF, OLT, etc. con sus SVGs oficiales)
      // Cajas NAP/CTO y mangas ya NO usan SVG/emoji: se dibujan como círculo nativo en
      // ftth-cajas-mangas-layer y su etiqueta vive en ftth-cajas-mangas-labels-layer.
      if (!map.getLayer('ftth-labels-layer')) {
        try {
          map.addLayer({
            id: 'ftth-labels-layer',
            type: 'symbol',
            source: srcId,
            filter: [
              'all',
              ['!=', ['get', 'categoria'], 'ducto'],
              ['!=', ['get', 'categoria'], 'cables'],
              _filtroCategoriaFuera(CATS_POSTE),
              _filtroCategoriaFuera(CATS_CAJA_MANGA),
            ],
            layout: {
              'icon-image': [
                'concat',
                'ftth-ico-',
                ['match', ['downcase', ['get', 'categoria']],
                  'caja', 'cajanap',
                  'nap', 'cajanap',
                  'caja-nap', 'cajanap',
                  'caja_nap', 'cajanap',
                  ['downcase', ['get', 'categoria']]
                ]
              ],
              'icon-size': 0.34,
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              'icon-offset': [0, -10],
              'icon-anchor': 'bottom',
              'text-field': _campoTextoEtiquetaExpr(),
              'text-size': 12,
              'text-offset': [0, 1.1],
              'text-anchor': 'top',
              'text-allow-overlap': true,
              'text-ignore-placement': true,
            },
            paint: {
              'text-color': '#0f172a',
              'text-halo-color': '#ffffff',
              'text-halo-width': 2,
              'icon-opacity': _opacidadEstadoExpr(),
              'text-opacity': _opacidadEstadoExpr(),
            },
          });
        } catch (e) {
          console.warn('[mapa] la capa ftth-labels-layer no se pudo crear:', e && e.message);
        }
      }

      // 3. Etiquetas de Cajas NAP/CTO y Mangas (solo texto; el marcador es el círculo)
      if (!map.getLayer('ftth-cajas-mangas-labels-layer')) {
        try {
          map.addLayer({
            id: 'ftth-cajas-mangas-labels-layer',
            type: 'symbol',
            source: srcId,
            filter: _filtroCategoriaEn(CATS_CAJA_MANGA),
            layout: {
              'text-field': _campoTextoEtiquetaExpr(),
              'text-size': 12,
              'text-offset': [0, 1.15],
              'text-anchor': 'top',
              'text-allow-overlap': true,
              'text-ignore-placement': true,
            },
            paint: {
              'text-color': '#0f172a',
              'text-halo-color': '#ffffff',
              'text-halo-width': 2,
              'text-opacity': _opacidadEstadoExpr(),
            },
          });
        } catch (e) {
          console.warn('[mapa] la capa ftth-cajas-mangas-labels-layer no se pudo crear:', e && e.message);
        }
      }

      // Los íconos y postes reciben el cursor y las interacciones de clic
      _bindLayerInteractions(map, [
        'ftth-postes-layer',
        'ftth-labels-layer',
        'ftth-cajas-mangas-labels-layer',
      ]);
      // Aplicar el estado actual de Carpetas/Capas a las capas recién creadas
      // (pueden haberse creado después de que Carpetas aplicara sus filtros).
      try {
        if (window.FTTHCarpetas && typeof window.FTTHCarpetas.updateMapFilter === 'function') {
          window.FTTHCarpetas.updateMapFilter();
        }
      } catch (_) { /* filtros de carpetas aún no disponibles */ }
    };

    if (window.FTTHIconos) {
      FTTHIconos.registrarEnMapa(map, crear);
    } else {
      crear();
    }
  }

  function _ensureFTTHLayers(map, geojson) {
    const srcId = 'ftth-elementos';
    let src = map.getSource(srcId);
    if (src) {
      src.setData(geojson);
    } else {
      map.addSource(srcId, { type: 'geojson', data: geojson });
    }

    // 1. Capa Ductos (Líneas punteadas)
    if (!map.getLayer('ftth-ductos-layer')) {
      map.addLayer({
        id: 'ftth-ductos-layer',
        type: 'line',
        source: srcId,
        filter: ['==', ['get', 'categoria'], 'ducto'],
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#ff5722'],
          'line-width': 4,
          'line-dasharray': [2, 1],
          'line-opacity': 1,
        },
      });
    }

    // 1b. Capa Cables Implantados (Líneas sólidas)
    if (!map.getLayer('ftth-cables-layer')) {
      map.addLayer({
        id: 'ftth-cables-layer',
        type: 'line',
        source: srcId,
        filter: ['all', ['==', ['get', 'categoria'], 'cables'], ['!=', ['get', 'implantado'], false]],
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#0284c7'],
          'line-width': ['coalesce', ['get', 'grosor'], 4],
          'line-opacity': 1,
        },
      });
    }

    // 1c. Capa Cables No Implantados / En Proyecto (Líneas punteadas estilo OzMap)
    if (!map.getLayer('ftth-cables-no-imp-layer')) {
      map.addLayer({
        id: 'ftth-cables-no-imp-layer',
        type: 'line',
        source: srcId,
        filter: ['all', ['==', ['get', 'categoria'], 'cables'], ['==', ['get', 'implantado'], false]],
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#4b5563'],
          'line-width': ['coalesce', ['get', 'grosor'], 3.5],
          'line-dasharray': [3, 2],
          'line-opacity': 0.9,
        },
      });
    }

    // 2. Capa Puntos Vectoriales Circulares (nodos que conservan icono SVG encima:
    // armario, ODF, OLT, etc. — cajas/mangas tienen su propio círculo nativo).
    if (!map.getLayer('ftth-puntos-layer')) {
      map.addLayer({
        id: 'ftth-puntos-layer',
        type: 'circle',
        source: srcId,
        filter: [
          'all',
          ['!=', ['get', 'categoria'], 'ducto'],
          ['!=', ['get', 'categoria'], 'cables'],
          _filtroCategoriaFuera(CATS_POSTE),
          _filtroCategoriaFuera(CATS_CAJA_MANGA),
        ],
        paint: {
          'circle-color': ['coalesce', ['get', 'color'], '#64748b'],
          'circle-radius': 7,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.95,
        },
      });
    }

    // 2b. Halo de color de estado OZMap detrás de cajas/mangas/POP y demás nodos.
    // Los postes quedan fuera: se dibujan como cuadrado SDF con su propio halo
    // blanco y ya comunican estado por color + sufijo de etiqueta.
    if (!map.getLayer('ftth-estado-halo-layer')) {
      map.addLayer({
        id: 'ftth-estado-halo-layer',
        type: 'circle',
        source: srcId,
        filter: [
          'all',
          ['!=', ['get', 'categoria'], 'ducto'],
          ['!=', ['get', 'categoria'], 'cables'],
          _filtroCategoriaFuera(CATS_POSTE),
        ],
        paint: {
          'circle-color': ['coalesce', ['get', 'estado_color'], ['get', 'color'], '#64748b'],
          'circle-radius': 11,
          'circle-opacity': 0.16,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': ['coalesce', ['get', 'estado_color'], ['get', 'color'], '#64748b'],
          'circle-stroke-opacity': 0.9,
        },
      });
    }

    // 2c. Cajas NAP/CTO y Mangas: círculo nativo del mapa (sin emoji/SVG).
    // Radio 8.4 = 20 % mayor que el círculo base anterior (7). El color sigue
    // el estado OZMap y el borde blanco mantiene la misma textura que los postes.
    if (!map.getLayer('ftth-cajas-mangas-layer')) {
      map.addLayer({
        id: 'ftth-cajas-mangas-layer',
        type: 'circle',
        source: srcId,
        filter: _filtroCategoriaEn(CATS_CAJA_MANGA),
        paint: {
          'circle-color': ['coalesce', ['get', 'estado_color'], ['get', 'color'], '#64748b'],
          'circle-radius': 8.4,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.97,
        },
      });
    }

    // 3. Íconos SVG, postes SDF y etiquetas (separados por tipo de símbolo)
    _addLabelsLayerWhenReady(map, srcId);

    // Cursor y menú contextual de todas las capas
    try {
      _bindLayerInteractions(map, [
        'ftth-ductos-layer',
        'ftth-cables-layer',
        'ftth-cables-no-imp-layer',
        'ftth-puntos-layer',
        'ftth-cajas-mangas-layer',
        'ftth-cajas-mangas-labels-layer',
        'ftth-postes-layer',
        'ftth-labels-layer',
      ]);
    } catch (e) {
      console.warn('[mapa] interacciones parciales en las capas FTTH:', e && e.message);
    }
    try {
      if (window.FTTHCarpetas && typeof window.FTTHCarpetas.updateMapFilter === 'function') {
        window.FTTHCarpetas.updateMapFilter();
      }
    } catch (_) { /* filtros de carpetas aún no disponibles */ }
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
  let _otdrPopup = null;
  let _otdrPulseFrame = null;

  function _refNodoOtdr(nodoId) {
    if (nodoId == null || nodoId === '') return null;
    const id = Number(nodoId);
    if (!Number.isFinite(id)) return null;
    const feat = _currentFeatures.find(f => Number(f.id || (f.properties && f.properties.id)) === id);
    if (!feat || !feat.properties) {
      return { id, categoria: '', etiqueta: `Nodo #${id}`, numero: id };
    }
    const p = feat.properties;
    const inst = parseInstProps(p.propiedades_instancia);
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
    const nodoFeat = _currentFeatures.find(f => Number(f.id || (f.properties && f.properties.id)) === nid);
    const posteRefId = nodoFeat && nodoFeat.properties ? Number(nodoFeat.properties.poste_ref_id) : null;

    return _currentFeatures.filter(f => {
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
    const cables = _currentFeatures.filter(f => f.properties && f.properties.categoria === 'cables');
    if (!cables.length) {
      if (window.FTTHTipos) FTTHTipos.showToast('No hay cables de fibra óptica registrados en el proyecto activo', 'warning');
      return;
    }
    const cableOpts = cables.map(c => {
      const p = c.properties;
      const inst = parseInstProps(p.propiedades_instancia);
      const cNom = inst.name || inst.nombre || p.tipo_nombre || `Cable #${c.id || p.id}`;
      let distAprox = 0;
      if (c.geometry && Array.isArray(c.geometry.coordinates)) {
        for (let i = 1; i < c.geometry.coordinates.length; i++) {
          distAprox += _distanciaGeoMetros(c.geometry.coordinates[i - 1], c.geometry.coordinates[i]);
        }
      }
      return { id: Number(c.id || p.id), nombre: cNom, distanciaAprox: distAprox };
    });
    const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
    if (islands && typeof islands.openOtdrModal === 'function') {
      islands.openOtdrModal({ mode: 'global', cables: cableOpts, cableId: cableOpts[0] && cableOpts[0].id });
    }
  }

  function calcularEventoOTDR(cableId, distanciaM, desdeNodoId = null, dirHint = null) {
    const feat = _currentFeatures.find(f => Number(f.id || (f.properties && f.properties.id)) === Number(cableId));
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
        const nodoFeat = _currentFeatures.find(f => Number(f.id || (f.properties && f.properties.id)) === Number(desdeNodoId));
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

    const postes = _currentFeatures.filter(f => f.properties && esCategoriaPoste(f.properties.categoria));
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
      if (window.FTTHTipos) FTTHTipos.showToast('No se encontró el cable para el cálculo OTDR', 'error');
      return null;
    }

    const map = getMap();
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

    if (_otdrPopup) {
      _otdrPopup.remove();
      _otdrPopup = null;
    }
    const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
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
      FTTHTipos.showToast(`🎯 Evento OTDR localizado a ${res.distanciaM.toFixed(1)} m [${detalleUbicacion}]`, 'warning');
    }

    return res;
  }

  function limpiarEventoOTDR() {
    _detenerPulsoOtdr();
    if (_otdrPopup) {
      _otdrPopup.remove();
      _otdrPopup = null;
    }
    const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
    if (islands && typeof islands.closeOtdrResult === 'function') islands.closeOtdrResult();
    const map = getMap();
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
    const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
    if (islands && typeof islands.openOtdrModal === 'function') {
      islands.openOtdrModal({ mode: 'cable', cableId: cId, cableNombre: cNom, extA, extB });
    }
  }

  let _contextMenuHandled = false;

  // Cajas del mapa (NAP, manga): el trazado NO las ancla solo. Al terminar en una
  // caja su diagrama nace VACÍO y el cable se mete desde él con los botones
  // «Agregar cable de entrada / salida» de la barra inferior. Un POSTE sí se ancla:
  // es el punto de la ruta, no un nodo con diagrama.
  const CATS_CAJA_TRAZO = CATS_CAJA_MANGA;
  function _esCaja(cat) {
    return esCategoriaCajaManga(cat);
  }

  function finishCableTraceAtPoint(coords, targetNodeId = null, pasoFinal = null,
                                   targetNodeCategoria = null) {
    if (!_modoActivo || _modoActivo.categoria !== 'cables' || _pendingLine.length === 0) return;
    if (coords && Array.isArray(coords)) {
      _pendingLine.push(coords);
      _recordarPaso(pasoFinal || { punto: coords });
    }
    const { tipoId, tipoNombre, color, nodoInicioId, nodoInicioCategoria } = _modoActivo;
    // Extremos del cable: NO se anclan solos a una CAJA (ver CATS_CAJA_TRAZO), así
    // el cable no «se mete solo» al diagrama de la caja donde termina/empieza.
    const extA = _esCaja(nodoInicioCategoria) ? null : nodoInicioId;
    const extB = _esCaja(targetNodeCategoria) ? null : targetNodeId;
    const lineToSave = [..._pendingLine];
    // La ruta física va EN ORDEN de clic: es lo que necesita el motor de fallas
    const postesRuta = [..._postesIntermedios];
    // La ruta paso por paso (postes + puntos libres): con esto el backend rehace
    // la geometría del cable cuando un poste se mueve.
    const rutaTrazo = _rutaTrazo.length >= 2 ? [..._rutaTrazo] : [];

    _removeDuctPreview();
    _pendingLine = [];
    _postesIntermedios = [];
    _rutaTrazo = [];
    desactivarModoColocacion();

    showReservaPrompt((reservaVal) => {
      if (window.FTTHTipos) FTTHTipos.showToast('Finalizando y guardando cable de fibra...', 'info');
      colocarDucto(tipoId, tipoNombre, lineToSave, color, 'cables', extB,
                   extA, reservaVal, postesRuta, rutaTrazo,
                   extA, extB,   // extremo_A_id, extremo_B_id (null si el nodo es caja)
                   0, 0);        // reserva_A_m, reserva_B_m (defaults, se editan luego)
    });
  }

  // Cursor y menú contextual sobre una o varias capas
  function _bindLayerInteractions(map, layerIds) {
    layerIds.forEach(layerId => {
      map.on('contextmenu', layerId, e => {
        e.preventDefault();
        if (e.originalEvent) {
          try {
            e.originalEvent.preventDefault();
            e.originalEvent.stopPropagation();
          } catch (_) {}
        }
        _contextMenuHandled = true;
        _ctxFeature = e.features && e.features[0];

        // Un objeto que TODAVÍA no se ha guardado no existe en el servidor (su id
        // es provisional): no se puede mover ni borrar. Se avisa y no se abre menú.
        if (_ctxFeature && _ctxFeature.properties && _ctxFeature.properties.pendiente === true) {
          if (window.FTTHTipos) {
            FTTHTipos.showToast('Ese objeto aún no está guardado: pulsa GUARDAR antes de moverlo o borrarlo', 'warning');
          }
          return;
        }

        // ── Modo trazado de cables activo ─────────────────────────────────
        if (_modoActivo && _modoActivo.categoria === 'cables' && _pendingLine.length > 0) {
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
                  _pendingLine.push([ptLng, ptLat]);
                  _recordarPaso({ poste: posteId });
                  _recordarPoste(posteId);
                  _pulsarElemento(posteId);
                  _updateDuctPreview();
                  if (window.FTTHTipos) FTTHTipos.showToast(`Punto de paso en ${posteNombre} marcado`, 'info');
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
        if (!_modoActivo) {
          map.getCanvas().style.cursor = 'pointer';
          const feat = e.features && e.features[0];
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
        if (!_modoActivo) map.getCanvas().style.cursor = '';
        _ocultarTooltip();
      });
      // Clic izquierdo: muestra un pequeño popup (recuadro) con las propiedades del objeto.
      // EXCEPCIÓN: si hay modo colocación activo, el clic en el layer PROPAGA a handleMapClick
      map.on('click', layerId, e => {
        if (_modoMover) return;
        if (_modoActivo) {
          e._layerFeature = e.features && e.features[0];
          handleMapClick(e);
          return;
        }
        const feature = e.features && e.features[0];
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

  /**
   * Puntos de la ruta de un cable (los postes por los que pasa, EN ORDEN de
   * trazado) tal como quedaron guardados en `propiedades_instancia.
   * postes_intermedios`. Es la ÚNICA fuente para la interfaz: «Postes
   * intermedios» y «Trazado ruta» se pintan con ESTE mismo texto, así que no
   * pueden mostrar información distinta del mismo cable.
   *
   * OJO: `trazado_ruta` está en CLAVES_OCULTAS y NUNCA se vuelca crudo en la
   * interfaz — es la RECETA interna del backend para rehacer la geometría.
   * Se sigue guardando igual; solo deja de mostrarse en vistas genéricas.
   */
  function _textoPuntosRuta(postesIntermedios) {
    if (!Array.isArray(postesIntermedios) || !postesIntermedios.length) return '';
    return postesIntermedios
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n))
      .join(', ');
  }

  // ── Popup de Propiedades (Clic Izquierdo) ──────────────────────────────────
  // La vista vive en MapPropertiesPopupIsland (React + PopupShell). Aquí solo
  // se prepara el modelo de datos, sin innerHTML ni onclick inline.
  let _activePopup = null;
  function showPropertiesPopup(feature, lngLat) {
    const props = feature.properties || {};
    const cat = props.categoria || 'elemento';
    const id = props.id;
    const numero = props.numero != null ? props.numero : id;
    const instProps = parseInstProps(props.propiedades_instancia);
    const tipoProps = parseInstProps(props.propiedades_tipo);
    const nombre = instProps.nombre || instProps.name || props.tipo_nombre || cat;

    let latNum = lngLat && lngLat.lat != null ? Number(lngLat.lat) : null;
    let lngNum = lngLat && lngLat.lng != null ? Number(lngLat.lng) : null;
    if (feature.geometry && feature.geometry.type === 'Point' && Array.isArray(feature.geometry.coordinates)) {
      lngNum = Number(feature.geometry.coordinates[0]);
      latNum = Number(feature.geometry.coordinates[1]);
    }
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return;

    const estadoTexto = props.estado_label || props.estado_implantacion || 'Implantado';
    const estadoColor = props.estado_color || props.color || '#10b981';

    const tipoHub = instProps.tipo_hub || instProps.nivel || tipoProps.nivel || '';
    const tipoHubTexto = (tipoHub && typeof tipoHub === 'string')
      ? tipoHub.replace(/_/g, ' ').toUpperCase()
      : '';

    let tags = [];
    if (Array.isArray(instProps.etiquetas)) tags = [...instProps.etiquetas];
    else if (typeof instProps.etiquetas === 'string' && instProps.etiquetas.trim()) tags = instProps.etiquetas.split(',').map(s => s.trim()).filter(Boolean);
    else if (typeof instProps.etiqueta === 'string' && instProps.etiqueta.trim()) tags = instProps.etiqueta.split(',').map(s => s.trim()).filter(Boolean);

    const obs = (instProps.observaciones || instProps.notes || '').trim();
    const tieneObs = obs && obs.toLowerCase() !== 'sin descripción' && obs.toLowerCase() !== 'sin descripcion';
    const tagCols = (props && props.etiquetas_colores) || (instProps && instProps.etiquetas_colores) || {};

    const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
    if (!islands || typeof islands.openMapPropertiesPopup !== 'function') return;
    islands.openMapPropertiesPopup({
      id,
      cat,
      nombre,
      numero,
      estadoTexto,
      estadoColor,
      tipoHubTexto,
      coordsLabel: `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`,
      tags: tags.map(t => ({ label: t, color: tagCols[t] || _getColorEtiquetaModal(t) || '#0284c7' })),
      obs: tieneObs ? obs : '',
      hasDiagram: tieneDiagrama(cat),
      tipoNombre: props.tipo_nombre || cat,
      lng: lngNum,
      lat: latNum,
    });
  }

  // Abre el diagrama del elemento desde el mapa o desde una isla.
  function abrirDiagramaGlobal(id, categoria, tipoNombre) {
    if (_activePopup) _activePopup.remove();
    if (!diagramaHabilitado()) return;
    if (['cajanap', 'manga', 'armario'].includes(String(categoria || '').toLowerCase())) {
      // Nunca se cae en silencio a la vista antigua: si el visor v25 no cargo, se avisa.
      if (window.FTTHPopPapel && window.FTTHPopPapel.abrir) {
        window.FTTHPopPapel.abrir(id, { categoria, tipoNombre });
      } else {
        alert('El visor HTML v25 no se cargo (error de JavaScript en ftth-pop-papel.js). Recarga con Ctrl+Shift+R y revisa la consola.');
      }
      return;
    }
    if (window.FTTHDiagrama && window.FTTHDiagrama.abrir) {
      window.FTTHDiagrama.abrir(id, { categoria, tipoNombre });
    }
  }

  // ── Diagrama lógico del nodo (F3) ─────────────────────────────────────────
  const CATEGORIAS_CON_DIAGRAMA = ['cajanap', 'manga', 'odf', 'armario', 'olt', 'splitter', 'fusion'];

  // ── Interruptor POP_V25_ENABLED (Fase 1.4) ───────────────────────────────
  // Apagado oculta TODO acceso al diagrama (menú, botón y doble clic).
  // El resto del mapa no cambia. Encendido (por defecto) = comportamiento actual.
  function diagramaHabilitado() {
    return !(window.FTTH_FLAGS && window.FTTH_FLAGS.pop_v25_enabled === false);
  }

  function tieneDiagrama(categoria) {
    if (!diagramaHabilitado()) return false;
    return CATEGORIAS_CON_DIAGRAMA.includes(String(categoria || '').toLowerCase());
  }

  async function abrirDiagramaDelElemento(props, geometry) {
    if (!props || !tieneDiagrama(props.categoria)) return false;

    // Si el elemento es provisional (id tmp-...) o hay objetos pendientes en cola,
    // guardamos automáticamente para que el nodo tenga su ID real en base de datos.
    const esProvisional = (typeof props.id === 'string' && props.id.startsWith('tmp-')) || props.pendiente;
    let targetId = props.id;
    if (esProvisional || (_pendientesGuardar && _pendientesGuardar.length > 0)) {
      if (window.FTTHTipos) FTTHTipos.showToast('Guardando elementos para abrir el diagrama...', 'info');
      await guardarObjetos();
      // Buscar la feature actualizada con su ID definitivo
      const featActual = (_currentFeatures || []).find(f => f && f.properties && (
        f.properties.id === targetId ||
        (f.properties.categoria === props.categoria && f.properties.poste_ref_id === props.poste_ref_id)
      ));
      if (featActual && featActual.properties && typeof featActual.properties.id === 'number') {
        targetId = featActual.properties.id;
        props = featActual.properties;
      }
    }

    if (window.FTTHDiagrama && window.FTTHDiagrama.abrir) {
      if (['cajanap', 'manga', 'armario'].includes(String(props.categoria || '').toLowerCase())
          && window.FTTHPopPapel && window.FTTHPopPapel.abrir) {
        window.FTTHPopPapel.abrir(targetId, {
          categoria: props.categoria,
          tipoNombre: props.tipo_nombre,
        });
        return true;
      }
      window.FTTHDiagrama.abrir(targetId, {
        categoria: props.categoria,
        tipoNombre: props.tipo_nombre,
      });
      return true;
    }
    // Fallback
    showPropertiesModal(props, geometry);
    return false;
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
    document.dispatchEvent(new CustomEvent('ftth-pendientes', {
      detail: { n: _pendientesGuardar.length },
    }));
  }

  function pendientesCount() {
    return _pendientesGuardar.length;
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
    _updateStats();
  }

  // Descarta la provisional si el guardado falló
  function _quitarFeature(tempId) {
    _currentFeatures = _currentFeatures.filter(f => !(f.properties && f.properties.id === tempId));
    _setFeatureData();
    _updateStats();
  }

  function _addFeatureToMap(feature) {
    const map = getMap();
    if (!map) return;
    _currentFeatures.push(feature);
    if (map.getSource('ftth-elementos')) {
      _setFeatureData();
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

    // Resaltar botón activo en la barra lateral
    document.querySelectorAll('.sub-obj-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.cat === categoria);
    });

    // Resaltar la misma celda en el panel técnico del mapa
    document.querySelectorAll('#techPanel .cell[data-cat]').forEach(c => {
      c.classList.toggle('active', c.dataset.cat === categoria);
    });

    let tipos = [];
    try {
      tipos = await FTTHTipos.getTipos(categoria);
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
          if (window.FTTHTipos) FTTHTipos.openModal(categoria);
        }
      } catch (err) {
        console.error('Error auto-creando tipo:', err);
        if (window.FTTHTipos) FTTHTipos.openModal(categoria);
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
        if (window.FTTHTipos) FTTHTipos.openModal(categoria);
      });
    }
  }

  function cerrarPickerModal() {
    const modal = document.getElementById('ftth-type-picker-modal');
    if (modal) modal.classList.add('hidden');
  }




  // ── Modo Colocación ───────────────────────────────────────────────────────
  function activarModoColocacion(categoria, tipoId, tipoNombre, color = '#1d68bd') {
    _modoActivo = { categoria, tipoId, tipoNombre, color };
    _pendingLine = [];
    _postesIntermedios = [];      // ruta nueva: se arranca sin postes
    _rutaTrazo = [];

    console.log('Modo colocación activado:', _modoActivo);

    const map = getMap();
    if (map) map.getCanvas().style.cursor = 'crosshair';

    const modoTxt = _modoSimple ? '1 objeto' : 'varios objetos';
    showPlacementHint(
      categoria === 'ducto'
        ? `Ducto (${modoTxt}): clic para marcar puntos, doble clic para terminar`
        : `${tipoNombre} (${modoTxt}): haz clic en el mapa`,
      categoria
    );

    if (window.FTTHTipos) {
      FTTHTipos.showToast(`Modo activo: ${tipoNombre}. Haz clic en el mapa.`, 'success', categoria);
    }
  }


  function desactivarModoColocacion() {
    _modoActivo = null;
    _pendingLine = [];
    _postesIntermedios = [];
    _rutaTrazo = [];
    _detenerPulsosTrazado();
    const map = getMap();
    if (map) map.getCanvas().style.cursor = '';
    hidePlacementHint();
    document.querySelectorAll('.sub-obj-btn').forEach(b => b.classList.remove('active'));
    // Se suelta también la celda marcada en el panel técnico
    document.querySelectorAll('#techPanel .cell[data-cat]').forEach(c => c.classList.remove('active'));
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
    if (iconCat && window.FTTHIconos) {
      const img = document.createElement('img');
      img.src = FTTHIconos.url(iconCat);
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

  // ── Modo Mover Objeto ─────────────────────────────────────────────────────
  let _modoMover = null; // { id, categoria, nombre }

  function iniciarModoMoverElemento(feature) {
    if (!feature || !feature.properties) return;
    const props = feature.properties;
    const numero = props.numero || props.id;
    _modoMover = {
      id: props.id,
      numero,
      categoria: props.categoria,
      nombre: props.tipo_nombre || props.categoria
    };

    const map = getMap();
    if (map) map.getCanvas().style.cursor = 'crosshair';

    showPlacementHint(`Moviendo ${props.tipo_nombre || props.categoria} #${numero}: Haz clic en la nueva ubicación del mapa`, props.categoria);

    if (window.FTTHTipos) {
      FTTHTipos.showToast(`Modo Mover activo para #${numero}. Haz clic en la nueva ubicación.`, 'info', props.categoria);
    }
  }

  // ── Clic en el Mapa ───────────────────────────────────────────────────────
  let _maplibreClickHandled = false;

  async function handleMapClick(e) {
    const { lng, lat } = e.lngLat;

    // ANTI-DOBLE-DISPARO: un clic en varias capas debe procesarse UNA vez.
    // Antes solo se filtraba el clic global; por eso cada layer creaba un poste.
    if (_modoActivo && _maplibreClickHandled) {
      return;
    }

    // Caso 1: Modo Mover Objeto Activo
    if (_modoMover) {
      const elemId = _modoMover.id;
      const nombre = _modoMover.nombre;
      const etiqueta = _modoMover.numero || elemId;
      _modoMover = null;

      const map = getMap();
      if (map) map.getCanvas().style.cursor = '';
      hidePlacementHint();

      try {
        console.log(`Moviendo elemento #${elemId} a:`, { lat, lon: lng });
        if (window.FTTHTipos) FTTHTipos.showToast(`Guardando nueva ubicación...`, 'info');

        const res = await fetch(apiUrl(`/api/elementos/${elemId}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: Number(lat), lon: Number(lng) })
        });

        if (!res.ok) throw new Error(`Error ${res.status}`);
        // El backend rehace los cables que pasan por este poste (si es un poste):
        // vuelve con la lista de cables recalculados.
        const data = await res.json().catch(() => ({}));
        const seguidos = (data && data.cables_recalculados) || [];
        console.log('[geometria] al mover el objeto #' + etiqueta + ' el servidor recalculó:',
          seguidos);

        // 1) El poste movido, con su coordenada nueva
        let featuresNuevas = _currentFeatures.map(f => {
          if (f.properties && f.properties.id === elemId) {
            return {
              ...f,
              geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] }
            };
          }
          return f;
        });

        // 2) Los cables que el servidor recalculó se parchean YA con la geometría
        //    que viene en ESTA respuesta (campo `coords`): la línea se repinta sin
        //    depender de otra petición ni del estado del estilo del mapa.
        const nuevasCoords = new Map();
        seguidos.forEach(c => {
          const id = Number(c && c.cable_id);
          if (id && Array.isArray(c.coords) && c.coords.length >= 2) nuevasCoords.set(id, c.coords);
        });
        if (nuevasCoords.size) {
          featuresNuevas = featuresNuevas.map(f => {
            const coords = f.properties && nuevasCoords.get(Number(f.properties.id));
            if (!coords) return f;
            return { ...f, geometry: { type: 'LineString', coordinates: coords } };
          });
          console.log('[geometria] líneas repintadas en el mapa desde la respuesta:',
            [...nuevasCoords.keys()]);
        }
        _currentFeatures = featuresNuevas;
        const src = getMap()?.getSource('ftth-elementos');
        if (src) src.setData({ type: 'FeatureCollection', features: _currentFeatures });

        // 3) Y además se refresca todo desde el servidor (por si hubo más cambios:
        //    numeración, postes_intermedios, etc.). Es un respaldo: si falla, la
        //    línea ya quedó bien pintada en el paso 2.
        if (seguidos.length) {
          try {
            await cargarTodosElementos();
          } catch (e) {
            console.warn('[geometria] el refresco completo falló (la línea ya está pintada):', e);
          }
        }

        if (window.FTTHCarpetas && FTTHCarpetas.loadCarpetas) {
          FTTHCarpetas.loadCarpetas();
        }

        if (window.FTTHTipos) {
          FTTHTipos.showToast(
            `✓ Objeto ${nombre} #${etiqueta} movido` +
            (seguidos.length ? ` · ${seguidos.length} cable(s) siguieron al poste` : ''),
            'success');
        }
      } catch (err) {
        console.error('Error al mover elemento:', err);
        if (window.FTTHTipos) FTTHTipos.showToast('Error al mover: ' + err.message, 'error');
      }
      return;
    }

    // Caso 2: Modo Colocación Activo
    if (!_modoActivo) {
      // No hay nada pendiente: ni colocación ni "mover". Es un clic suelto en el mapa
      // (p. ej. el segundo clic de un doble clic, que MapLibre entrega como dos
      // 'click'). NO se resetea ningún modo aquí: el arrastre/movimiento ya terminó.
      console.log('Clic en el mapa sin modo activo: no hay nada que colocar ni mover');
      return;
    }
    
    // Marcar que MapLibre procesó este click
    _maplibreClickHandled = true;
    setTimeout(() => { _maplibreClickHandled = false; }, 100);

    const { categoria, tipoId, tipoNombre, color } = _modoActivo;
    console.log('Clic en mapa capturado (MapLibre):', { categoria, tipoId, tipoNombre, lng, lat });

    if (categoria === 'ducto' || categoria === 'cables') {
      let ptLng = lng;
      let ptLat = lat;
      let elemClicked = null;
      let pasoVertice = null;   // {poste:id} si el vértice es un poste, si no null

      if (categoria === 'cables') {
        const map = getMap();
        if (map) {
          let feat = e._layerFeature || null;
          if (!feat) {
            const bbox = [
              [e.point.x - 16, e.point.y - 16],
              [e.point.x + 16, e.point.y + 16]
            ];
            // El círculo o poste cuadrado está EXACTAMENTE en el punto del poste;
            // el ícono se dibuja por encima, así que se consultan las tres capas.
            const nearby = map.queryRenderedFeatures(bbox, {
              layers: [
                'ftth-puntos-layer',
                'ftth-cajas-mangas-layer',
                'ftth-postes-layer',
                'ftth-labels-layer',
                'ftth-cajas-mangas-labels-layer',
              ]
            });
            // Si hay varias, se prefiere un poste o armario (es lo que ata el trazado)
            feat = nearby.find((f) => esCategoriaPoste((f.properties || {}).categoria)
                || String((f.properties || {}).categoria).toLowerCase() === 'armario')
                || nearby[0] || null;
          }

          if (feat && feat.properties) {
            const catClic = normalizarCategoriaMapa(feat.properties.categoria);
            const esPosteClic = esCategoriaPoste(catClic);
            if (esPosteClic || esCategoriaCajaManga(catClic) || ['odf', 'olt', 'armario'].includes(catClic)) {
              if (feat.geometry && feat.geometry.type === 'Point') {
                ptLng = feat.geometry.coordinates[0];
                ptLat = feat.geometry.coordinates[1];
              }
              if (_pendingLine.length === 0) {
                // Primer clic: este objeto es el ORIGEN del cable
                _modoActivo.nodoInicioId = feat.properties.id;
                // Su categoría decide si el cable se ancla solo (poste/ODF/armario) o queda
                // pendiente (caja): ver CATS_CAJA_TRAZO.
                _modoActivo.nodoInicioCategoria = catClic;
              } else if (esPosteClic || catClic === 'armario') {
                // El trazado YA venía andando: este objeto es un punto de paso
                _recordarPoste(feat.properties.id);
              }
              // Confirmación visual: el objeto «recibe» el trazado
              _pulsarElemento(feat.properties.id);
              // El vértice es el elemento (poste o armario)
              if (esPosteClic || catClic === 'armario') pasoVertice = { poste: feat.properties.id };
            }
          }
        }
      }

      _pendingLine.push([ptLng, ptLat]);
      _recordarPaso(pasoVertice || { punto: [ptLng, ptLat] });
      
      if (_pendingLine.length === 1) {
        if (categoria === 'ducto') {
          showPlacementHint('Ducto: Clic para añadir puntos, doble clic para finalizar', 'ducto');
        } else {
          showPlacementHint('Cable: Clic en postes para trazar. Clic derecho en un poste → anclar/paso. Clic derecho en caja/manga → finalizar', 'cables');
        }
      }
      _updateDuctPreview();
      return;
    }

    // Colocar elemento puntual (se pinta al instante y se confirma con el servidor)
    colocarElemento(categoria, tipoId, tipoNombre, { lat, lon: lng }, color);
  }

  function handleMapDblClick(e) {
    if (!_modoActivo) return;
    e.preventDefault();
    if (_pendingLine.length < 2) {
      if (window.FTTHTipos) FTTHTipos.showToast('Se necesitan al menos 2 puntos para trazar', 'error');
      return;
    }
    const { categoria, tipoId, tipoNombre, color } = _modoActivo;

    if (categoria === 'cables') {
      finishCableTraceAtPoint([e.lngLat.lng, e.lngLat.lat]);
    } else {
      _removeDuctPreview();
      colocarDucto(tipoId, tipoNombre, [..._pendingLine], color);
      _pendingLine = [];
      desactivarModoColocacion();
    }
  }

  let _hoveredNodeId = null;

  function handleMapMouseMove(e) {
    const map = getMap();
    if (!map) return;

    // A) Live line preview following cursor while tracing
    if (_modoActivo && (_modoActivo.categoria === 'ducto' || _modoActivo.categoria === 'cables') && _pendingLine.length > 0) {
      _updateDuctPreview([e.lngLat.lng, e.lngLat.lat]);
    }

    // B) Visual effect: scale up node icon 40% when cursor is over a box/manga/poste during cable tracing
    if (_modoActivo && _modoActivo.categoria === 'cables' && _pendingLine.length > 0) {
      const bbox = [
        [e.point.x - 14, e.point.y - 14],
        [e.point.x + 14, e.point.y + 14]
      ];
      const nearby = map.queryRenderedFeatures(bbox, {
        layers: [
          'ftth-labels-layer',
          'ftth-cajas-mangas-labels-layer',
          'ftth-cajas-mangas-layer',
          'ftth-postes-layer',
          'ftth-puntos-layer',
        ]
      });
      const feat = nearby.length ? nearby[0] : null;

      if (feat && feat.properties) {
        const cat = normalizarCategoriaMapa(feat.properties.categoria);
        if (esCategoriaCajaManga(cat) || esCategoriaPoste(cat) || ['odf', 'olt', 'armario'].includes(cat)) {
          const fid = feat.id || feat.properties.id;
          if (_hoveredNodeId !== fid) {
            if (_hoveredNodeId !== null) {
              try { map.setFeatureState({ source: 'ftth-elementos', id: _hoveredNodeId }, { hover: false }); } catch(err){}
            }
            _hoveredNodeId = fid;
            try { map.setFeatureState({ source: 'ftth-elementos', id: _hoveredNodeId }, { hover: true }); } catch(err){}
          }
          return;
        }
      }
    }

    if (_hoveredNodeId !== null) {
      try { map.setFeatureState({ source: 'ftth-elementos', id: _hoveredNodeId }, { hover: false }); } catch(err){}
      _hoveredNodeId = null;
    }
  }

  function handleMapContextMenu(e) {
    if (!_modoActivo || _modoActivo.categoria !== 'cables' || _pendingLine.length === 0) return;
    if (_contextMenuHandled) {
      _contextMenuHandled = false;
      return;
    }
    finishCableTraceAtPoint([e.lngLat.lng, e.lngLat.lat]);
  }

  function _updateDuctPreview(mouseCoords) {
    const map = getMap();
    if (!map || _pendingLine.length < 1) return;
    const colorLinea = (_modoActivo && _modoActivo.color) ? _modoActivo.color : '#ff5722';

    const lineCoords = [..._pendingLine];
    if (mouseCoords && Array.isArray(mouseCoords)) {
      lineCoords.push(mouseCoords);
    }
    
    const features = [];
    
    // Línea si hay 2 o más puntos (incluyendo el cursor actual)
    if (lineCoords.length >= 2) {
      features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: lineCoords },
        properties: { tipo: 'linea' },
      });
    }
    
    // Punto(s) del primer y último nodo marcado (feedback visual)
    _pendingLine.forEach((pt, i) => {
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
    
    // Garantizar que exista la capa de línea
    if (!map.getLayer('ftth-duct-preview-layer')) {
      const isCable = _modoActivo && _modoActivo.categoria === 'cables';
      map.addLayer({
        id: 'ftth-duct-preview-layer',
        type: 'line',
        source: 'ftth-duct-preview',
        filter: ['==', ['get', 'tipo'], 'linea'],
        paint: { 
          'line-color': colorLinea, 
          'line-width': 3, 
          'line-opacity': 1 
        }
      });
      // Set dasharray only if not a cable
      if (!isCable) {
        map.setPaintProperty('ftth-duct-preview-layer', 'line-dasharray', [3, 2]);
      }
    } else {
      // Actualizar el color por si cambió de ducto a cable
      map.setPaintProperty('ftth-duct-preview-layer', 'line-color', colorLinea);
      const isCable = _modoActivo && _modoActivo.categoria === 'cables';
      if (isCable) {
        map.setPaintProperty('ftth-duct-preview-layer', 'line-dasharray', undefined); // solid
      } else {
        map.setPaintProperty('ftth-duct-preview-layer', 'line-dasharray', [3, 2]); // dashed
      }
    }
    
    // Garantizar que exista la capa de puntos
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

  function _removeDuctPreview() {
    const map = getMap();
    if (!map) return;
    if (map.getLayer('ftth-duct-preview-puntos')) map.removeLayer('ftth-duct-preview-puntos');
    if (map.getLayer('ftth-duct-preview-layer')) map.removeLayer('ftth-duct-preview-layer');
    if (map.getSource('ftth-duct-preview')) map.removeSource('ftth-duct-preview');
  }

  // ── Guardado en Base de Datos de Elementos ────────────────────────────────
  async function colocarElemento(categoria, tipoId, tipoNombre, { lat, lon }, color, posteRefId = null, extraInstProps = {}) {
    if (!window.currentProjectId) {
      alert("⚠️ Selecciona un proyecto primero.");
      return;
    }

    // Sin plantilla (tipo) no se puede insertar: el backend exige tipo_id válido.
    if (!tipoId) {
      if (window.FTTHTipos) FTTHTipos.showToast('Elige una plantilla de tipo antes de colocar el objeto', 'error');
      desactivarModoColocacion();
      return;
    }

    const instProps = { ...extraInstProps };

    const body = {
      proyecto_id: Number(window.currentProjectId),
      tipo_id: tipoId,
      categoria: categoria,
      lat: Number(lat),
      lon: Number(lon),
      poste_ref_id: posteRefId ? Number(posteRefId) : null,
      propiedades_instancia: instProps,
    };

    // 1) PINTADO INMEDIATO (optimista): el objeto se ve en el mismo clic,
    //    sin esperar la ida y vuelta al servidor ni re-renderizar la capa.
    const provisional = _featureProvisional(categoria, tipoId, tipoNombre, color,
      { type: 'Point', coordinates: [Number(lon), Number(lat)] });
    provisional.properties.poste_ref_id = posteRefId ? Number(posteRefId) : null;
    provisional.properties.propiedades_instancia = instProps;
    const tempId = provisional.properties.id;
    _addFeatureToMap(provisional);

    // 2) QUEDA PENDIENTE: se pinta como provisional y el POST real lo hace el
    //    boton GUARDAR, con TODOS los objetos de esta sesion.
    _encolarPendiente(tempId, body, tipoNombre, null, null, color);
    const ancladoMsg = posteRefId ? ` (anclado al poste #${posteRefId})` : '';
    if (window.FTTHTipos) {
      FTTHTipos.showToast(`✓ ${tipoNombre} colocado${ancladoMsg} · pendiente de guardar`, 'success');
    }

    // Modo "UNO": se suelta el tipo (el panel es fijo, no se cierra)
    if (_modoSimple) desactivarModoColocacion();
  }

  async function colocarDucto(tipoId, tipoNombre, coords, color, cat_override = 'ducto',
                              nodoFinId = null, nodoInicioId = null, reserva_m = null,
                              postesIntermedios = [], rutaTrazo = [],
                              extremo_A_id = null, extremo_B_id = null,
                              reserva_A_m = 0, reserva_B_m = 0) {
    if (!window.currentProjectId) return;
    if (!tipoId) {
      if (window.FTTHTipos) FTTHTipos.showToast(`Elige una plantilla de tipo antes de dibujar el ${cat_override}`, 'error');
      return;
    }
    const propsInst = {};
    if (reserva_m !== null && reserva_m !== undefined && reserva_m !== '') {
      propsInst.reserva_m = reserva_m;
    }
    // Cable OZmap: extremos lógicos y reservas por extremo
    if (cat_override === 'cables') {
      if (extremo_A_id != null) propsInst.extremo_A_id = Number(extremo_A_id);
      if (extremo_B_id != null) propsInst.extremo_B_id = Number(extremo_B_id);
      if (reserva_A_m !== null && reserva_A_m !== undefined && reserva_A_m !== '') propsInst.reserva_A_m = Number(reserva_A_m);
      if (reserva_B_m !== null && reserva_B_m !== undefined && reserva_B_m !== '') propsInst.reserva_B_m = Number(reserva_B_m);
    }
    // Ruta física del cable, poste por poste y EN ORDEN de trazado (no se reordena
    // ni por id ni por posición): la usa el motor de fallas para saber por dónde va.
    if (Array.isArray(postesIntermedios) && postesIntermedios.length) {
      propsInst.postes_intermedios = postesIntermedios.map((n) => Number(n))
        .filter((n) => Number.isFinite(n));
    }
    // Ruta paso por paso (postes en vivo + puntos libres). Solo se guarda cuando el
    // trazado pasó por postes de verdad: así un trazado libre conserva sus
    // coordenadas tal cual y la geometría solo se recalcula donde hay poste.
    if (Array.isArray(postesIntermedios) && postesIntermedios.length
        && Array.isArray(rutaTrazo) && rutaTrazo.length >= 2) {
      propsInst.trazado_ruta = rutaTrazo;
    }
    
    // Log de navegador: deja ver, en vivo, qué se capturó en el trazado.
    console.log('[linea] guardando', cat_override, '→',
      'postes_intermedios=', propsInst.postes_intermedios || [],
      '| trazado_ruta=', propsInst.trazado_ruta || [],
      '| vertices=', (coords || []).length);

    const body = {
      proyecto_id: Number(window.currentProjectId),
      tipo_id: tipoId,
      categoria: cat_override,
      coords_json: coords,
      propiedades_instancia: propsInst,
    };

    // Pintado inmediato del trazo (sin esperar al servidor)
    const provisional = _featureProvisional(cat_override, tipoId, tipoNombre, color,
      { type: 'LineString', coordinates: coords });
    const tempId = provisional.properties.id;
    _addFeatureToMap(provisional);

    // Metadatos serializables: el borrador se puede reconstruir tras recargar.
    const meta = cat_override === 'cables'
      ? { cat: cat_override, nodoInicioId, nodoFinId }
      : null;

    _encolarPendiente(tempId, body,
      `${cat_override === 'cables' ? 'Cable' : 'Ducto'} "${tipoNombre}"`,
      cat_override === 'cables' ? _crearAlGuardarCable(meta) : null,
      meta,
      color);
    if (window.FTTHTipos) {
      FTTHTipos.showToast(`✓ ${cat_override === 'cables' ? 'Cable' : 'Ducto'} "${tipoNombre}" colocado · pendiente de guardar`, 'success');
    }

    // Modo "UNO": se suelta el tipo (el panel es fijo, no se cierra)
    if (_modoSimple) desactivarModoColocacion();
  }

  // ── Menú Contextual (Clic Derecho) ────────────────────────────────────────
  // La vista vive en MapContextMenuIsland (React + PopupShell). Aquí solo se
  // conserva el estado necesario para que el mapa ejecute las acciones.

  async function agregarObjetoAlPoste(categoriaTarget, posteId, geometry, reservaM) {
    let lat = null, lon = null;
    if (geometry && geometry.coordinates) {
      lon = Number(geometry.coordinates[0]);
      lat = Number(geometry.coordinates[1]);
    }
    if (!lat || !lon) {
      if (window.FTTHTipos) FTTHTipos.showToast('No se pudieron obtener las coordenadas del poste', 'error');
      return;
    }

    let tipos = [];
    if (window.FTTHTipos && window.FTTHTipos.getTipos) {
      tipos = await window.FTTHTipos.getTipos(categoriaTarget);
    }

    if (!tipos || !tipos.length) {
      if (window.FTTHTipos) {
        FTTHTipos.showToast(`Crea una plantilla de tipo para "${categoriaTarget}" primero.`, 'warning');
        FTTHTipos.openModal(categoriaTarget);
      }
      return;
    }

    const t = tipos[0];
    const color = t.color_mapa || (categoriaTarget === 'cajanap' ? '#0071e3' : (categoriaTarget === 'manga' ? '#9333ea' : '#f59e0b'));

    let extraProps = {};
    if (categoriaTarget === 'reserva') {
      let m = reservaM;
      if (m == null || !Number.isFinite(Number(m))) {
        const resMStr = prompt('Cantidad de metros de reserva en este poste (m):', '10');
        if (resMStr === null) return;
        m = parseFloat(resMStr) || 10;
      }
      extraProps.reserva_m = Number(m);
    }

    await colocarElemento(categoriaTarget, t.id, t.nombre || t.nombre_id || categoriaTarget, { lat, lon }, color, posteId, extraProps);
  }

  function showContextMenu(clientPt, lngLat) {
    if (!_ctxFeature || !_ctxFeature.properties) return;
    const props = _ctxFeature.properties || {};
    const cat = String(props.categoria || 'elemento').toLowerCase();
    const islands = window.ShadcnIslands || (window.parent && window.parent.ShadcnIslands);
    if (islands && typeof islands.openMapContextMenu === 'function') {
      islands.openMapContextMenu({
        x: clientPt.x,
        y: clientPt.y,
        lngLat,
        feature: _ctxFeature,
        relatedFeature: null,
        hasDiagram: tieneDiagrama(cat),
      });
    }
  }

  /** Ejecuta una acción elegida en MapContextMenuIsland. */
  function ejecutarAccionContextMenu(action, id, extra) {
    const feature = (_currentFeatures || []).find(f => f && f.properties && String(f.properties.id) === String(id))
      || (_ctxFeature && _ctxFeature.properties && String(_ctxFeature.properties.id) === String(id) ? _ctxFeature : null)
      || _ctxFeature;
    const props = (feature && feature.properties) || {};
    const cat = String(props.categoria || 'elemento').toLowerCase();
    const instProps = parseInstProps(props.propiedades_instancia);
    const numero = props.numero || props.id || id;
    const geometria = _geometriaCompleta(id) || (feature && feature.geometry);

    if (action === 'delete') {
      eliminarElemento(id, props.tipo_nombre || cat, numero);
    } else if (action === 'diagrama') {
      abrirDiagramaDelElemento(props, geometria);
    } else if (action === 'properties') {
      showPropertiesModal(props, geometria);
    } else if (action === 'move') {
      if (feature) iniciarModoMoverElemento(feature);
    } else if (action === 'add-caja') {
      agregarObjetoAlPoste('cajanap', id, feature && feature.geometry);
    } else if (action === 'add-manga') {
      agregarObjetoAlPoste('manga', id, feature && feature.geometry);
    } else if (action === 'add-reserva') {
      agregarObjetoAlPoste('reserva', id, feature && feature.geometry, extra && extra.reserva_m);
    } else if (action === 'cable-extremos') {
      abrirModalExtremosCable(props, instProps);
    } else if (action === 'cable-otdr') {
      abrirModalOtdrCable(props, instProps);
    }
  }

  async function eliminarElemento(id, nombre, numero) {
    if (!confirm(`¿Eliminar ${nombre} #${numero || id}?`)) return;
    try {
      const res = await fetch(apiUrl(`/api/elementos/${id}`), { method: 'DELETE' });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      _currentFeatures = _currentFeatures.filter(f => f.properties.id !== id);
      const src = getMap().getSource('ftth-elementos');
      if (src) src.setData({ type: 'FeatureCollection', features: _currentFeatures });
      if (window.FTTHCarpetas) FTTHCarpetas.loadCarpetas();
      if (window.FTTHTipos) FTTHTipos.showToast('Elemento eliminado ✓', 'success');
      _updateStats();
    } catch (err) {
      if (window.FTTHTipos) FTTHTipos.showToast(err.message, 'error');
    }
  }

  let _activePropElemId = null;
  let _propTabId = 'info';
  let _propTabAnimating = false;
  let _propUiBound = false;

  function parseInstProps(raw) {
    let instProps = raw;
    if (typeof instProps === 'string') {
      try {
        instProps = JSON.parse(instProps);
      } catch {
        instProps = {};
      }
    }
    if (!instProps || Array.isArray(instProps) || typeof instProps !== 'object') {
      return {};
    }
    return instProps;
  }

  function fillSelect(select, options, current) {
    if (!select) return;
    const seen = new Set();
    const list = [];
    options.forEach((opt) => {
      const value = String(opt || '').trim();
      if (!value || seen.has(value)) return;
      seen.add(value);
      list.push(value);
    });
    if (current && !seen.has(String(current))) list.unshift(String(current));
    select.innerHTML = list.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    if (current) select.value = String(current);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function placePropIndicator() {
    const indicator = document.getElementById('prop-indicator');
    const active = document.querySelector('#element-properties-modal .prop-tab-button.active');
    if (!indicator || !active) return;
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  function fitPropPagesHeight() {
    const wrap = document.getElementById('prop-pages');
    if (wrap) wrap.style.height = '';
  }

  function bindPropModalChrome() {
    if (_propUiBound) return;
    _propUiBound = true;

    document.getElementById('prop-btn-copy')?.addEventListener('click', () => {
      const lat = document.getElementById('prop-field-lat')?.value;
      const lon = document.getElementById('prop-field-lon')?.value;
      if (!lat || !lon) return;
      const text = `${Number(lat).toFixed(6)}, ${Number(lon).toFixed(6)}`;
      const btn = document.getElementById('prop-btn-copy');
      const label = document.getElementById('prop-copy-label');
      const done = () => {
        if (label) label.textContent = 'Copiado';
        btn?.classList.add('copied');
        setTimeout(() => {
          if (label) label.textContent = 'Copiar';
          btn?.classList.remove('copied');
        }, 1600);
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => {
          window.prompt('Copia las coordenadas:', text);
        });
      } else {
        window.prompt('Copia las coordenadas:', text);
      }
    });

    document.getElementById('prop-btn-maps')?.addEventListener('click', () => {
      const lat = document.getElementById('prop-field-lat')?.value;
      const lon = document.getElementById('prop-field-lon')?.value;
      if (!lat || !lon) return;
      window.open(`https://www.google.com/maps?q=${lat},${lon}`, '_blank');
    });

    document.getElementById('prop-btn-view-gallery')?.addEventListener('click', () => {
      switchPropTab('photos');
    });

    window.addEventListener('resize', () => {
      const modal = document.getElementById('element-properties-modal');
      if (!modal || modal.classList.contains('hidden')) return;
      placePropIndicator();
      fitPropPagesHeight();
    });

    const tagsContainer = document.getElementById('prop-tags-selected');
    tagsContainer?.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-tag]');
      if (removeBtn) {
        const tagToRemove = removeBtn.getAttribute('data-remove-tag');
        _propEtiquetasSeleccionadas = _propEtiquetasSeleccionadas.filter(t => t !== tagToRemove);
        _renderPropEtiquetasUI();
      }
    });

    const selectorEtiquetas = document.getElementById('prop-field-etiquetas');
    selectorEtiquetas?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val && !_propEtiquetasSeleccionadas.includes(val)) {
        _propEtiquetasSeleccionadas.push(val);
        _renderPropEtiquetasUI();
      }
    });

    const btnNueva = document.getElementById('prop-btn-nueva-etiqueta');
    const boxCreate = document.getElementById('prop-tag-create-box');
    const inputName = document.getElementById('prop-new-tag-name');
    const inputColor = document.getElementById('prop-new-tag-color');
    const btnCancelTag = document.getElementById('prop-btn-tag-cancel');
    const btnSaveTag = document.getElementById('prop-btn-tag-save');

    btnNueva?.addEventListener('click', () => {
      if (boxCreate) {
        const isHidden = boxCreate.style.display === 'none' || !boxCreate.style.display;
        boxCreate.style.display = isHidden ? 'flex' : 'none';
        if (isHidden && inputName) inputName.focus();
      }
    });

    btnCancelTag?.addEventListener('click', () => {
      if (boxCreate) boxCreate.style.display = 'none';
      if (inputName) inputName.value = '';
    });

    btnSaveTag?.addEventListener('click', async () => {
      const nom = (inputName?.value || '').trim();
      if (!nom) return;
      const col = inputColor?.value || '#0284c7';
      try {
        const pid = window.currentProjectId || 1;
        const res = await fetch(apiUrl('/api/etiquetas'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: nom,
            color: col,
            grupo: _propCurrentGrupo,
            proyecto_id: pid
          })
        });
        if (res.ok) {
          const creada = await res.json();
          _propCatalogoEtiquetas.push(creada);
          if (!_propEtiquetasSeleccionadas.includes(creada.nombre)) {
            _propEtiquetasSeleccionadas.push(creada.nombre);
          }
          if (boxCreate) boxCreate.style.display = 'none';
          if (inputName) inputName.value = '';
          _renderPropEtiquetasUI();
          if (window.FTTHTipos && window.FTTHTipos.showToast) {
            window.FTTHTipos.showToast(`✓ Etiqueta "${nom}" creada para grupo "${_propCurrentGrupo}"`, 'success');
          }
        } else {
          const err = await res.json().catch(() => ({}));
          alert(err.detail || 'Error al crear la etiqueta');
        }
      } catch (e) {
        alert('Error de conexión al crear etiqueta');
      }
    });
  }

  /** Aviso visible al usuario por el canal habitual del mapa (toast) */
  function _avisarAlUsuario(mensaje) {
    if (window.FTTHTipos && window.FTTHTipos.showToast) {
      FTTHTipos.showToast(mensaje, 'warning');
      return;
    }
    console.warn('[mapa] ' + mensaje);
  }

  async function showPropertiesModalById(id, ev) {
    if (ev) { try { ev.preventDefault(); ev.stopPropagation(); } catch (_) {} }
    if (!id) return;
    if (_activePopup) _activePopup.remove();
    try {
      const res = await fetch(apiUrl(`/api/elementos/${id}`));
      if (!res.ok) {
        // Antes esto no avisaba de nada: el botón «Propiedades» del diagrama
        // parecía no responder (el endpoint GET /api/elementos/{id} no existía).
        _avisarAlUsuario(`No se pudieron abrir las propiedades del elemento #${id} (la API respondió ${res.status}).`);
        return;
      }
      const fetched = await res.json();
      showPropertiesModal(fetched.properties || fetched, fetched.geometry);
    } catch (e) {
      console.warn("Error loading element properties:", e);
      _avisarAlUsuario(`No se pudieron abrir las propiedades del elemento #${id}: ${e.message}`);
    }
  }

  function showPropertiesModal(props, geometry) {
    if (props && String(props.categoria || '').toLowerCase() === 'cables' && window.FTTHFibraInspector && window.FTTHFibraInspector.abrir) {
      window.FTTHFibraInspector.abrir(props.id, { properties: props, geometry });
      return;
    }
    const catLower = String(props && props.categoria || '').toLowerCase();
    if (['armario', 'pop'].includes(catLower) && window.FTTHArmarioPropsModal && window.FTTHArmarioPropsModal.abrir) {
      window.FTTHArmarioPropsModal.abrir(props.id, { properties: props, geometry });
      return;
    }
    if (window.ShadcnIslands && typeof window.ShadcnIslands.openElementProperties === 'function') {
      window.ShadcnIslands.openElementProperties(props, geometry);
      return;
    }
    const modal = document.getElementById('element-properties-modal');
    const extra = document.getElementById('element-properties-fields');
    const title = document.getElementById('prop-modal-title');
    const badge = document.getElementById('prop-header-badge');
    if (!modal) return;

    bindPropModalChrome();
    _activePropElemId = props.id;

    const instProps = parseInstProps(props.propiedades_instancia);
    const cat = props.categoria || 'elemento';
    const tipoNombre = props.tipo_nombre || CAT_LABELS[cat] || cat;
    const displayName = instProps.name || instProps.nombre || `${tipoNombre} #${props.numero || props.id}`;

    if (title) title.textContent = displayName;
    if (badge) badge.textContent = instProps.estado || 'Activo';

    const nameInput = document.getElementById('prop-field-name');
    if (nameInput) nameInput.value = displayName;

    _propCurrentGrupo = CATEGORIA_A_GRUPO[catLower] || 'general';

    let currentTags = [];
    if (Array.isArray(instProps.etiquetas)) {
      currentTags = [...instProps.etiquetas];
    } else if (typeof instProps.etiquetas === 'string' && instProps.etiquetas.trim()) {
      currentTags = instProps.etiquetas.split(',').map(s => s.trim()).filter(Boolean);
    } else if (typeof instProps.etiqueta === 'string' && instProps.etiqueta.trim()) {
      currentTags = instProps.etiqueta.split(',').map(s => s.trim()).filter(Boolean);
    } else if (typeof props.etiquetas === 'string' && props.etiquetas.trim()) {
      currentTags = props.etiquetas.split(',').map(s => s.trim()).filter(Boolean);
    }
    _propEtiquetasSeleccionadas = currentTags;

    const boxCreate = document.getElementById('prop-tag-create-box');
    if (boxCreate) boxCreate.style.display = 'none';
    const inputName = document.getElementById('prop-new-tag-name');
    if (inputName) inputName.value = '';

    _cargarCatalogoEtiquetasModal(_propCurrentGrupo).then(() => {
      _renderPropEtiquetasUI();
    });

    const colorSelect = document.getElementById('prop-field-color');
    const colorValue = String(instProps.color || props.color || '#3B82F6');
    const colorOpts = [
      { v: '#3B82F6', l: 'Azul (#3B82F6)' },
      { v: '#9CA3AF', l: 'Gris (#9CA3AF)' },
      { v: '#111111', l: 'Negro (#111111)' },
      { v: '#8B4513', l: 'Café (#8B4513)' }
    ];
    if (colorSelect) {
      const known = colorOpts.some((o) => o.v.toLowerCase() === colorValue.toLowerCase());
      if (!known) colorOpts.unshift({ v: colorValue, l: colorValue });
      colorSelect.innerHTML = colorOpts.map((o) => `<option value="${escapeHtml(o.v)}">${escapeHtml(o.l)}</option>`).join('');
      colorSelect.value = colorValue;
    }

    const licencia = document.getElementById('prop-field-licencia');
    if (licencia) licencia.value = instProps.licencia || 'Desconocido';

    const notes = document.getElementById('prop-field-notes');
    if (notes) notes.value = instProps.notes || instProps.observaciones || props.observaciones || '';

    let lat = null;
    let lon = null;
    if (geometry && geometry.coordinates && geometry.type === 'Point') {
      lon = Number(geometry.coordinates[0]);
      lat = Number(geometry.coordinates[1]);
    } else if (props.lat != null && props.lon != null) {
      lat = Number(props.lat);
      lon = Number(props.lon);
    }

    const latInput = document.getElementById('prop-field-lat');
    const lonInput = document.getElementById('prop-field-lon');
    const coordText = document.getElementById('prop-coord-text');
    if (latInput) latInput.value = Number.isFinite(lat) ? lat.toFixed(6) : '';
    if (lonInput) lonInput.value = Number.isFinite(lon) ? lon.toFixed(6) : '';
    if (coordText) {
      coordText.textContent = Number.isFinite(lat) && Number.isFinite(lon)
        ? `${lat.toFixed(6)}, ${lon.toFixed(6)}`
        : 'Sin coordenadas';
    }

    const extraKeys = ['material', 'tipo_poste', 'altura', 'altura_m', 'height'];
    const extraRows = extraKeys
      .filter((key) => instProps[key] != null && instProps[key] !== '')
      .map((key) => {
        const labels = { material: 'Material', tipo_poste: 'Tipo de poste', altura: 'Altura', altura_m: 'Altura (m)', height: 'Altura' };
        return `
          <div class="prop-field">
            <label>${labels[key] || key}</label>
            <input data-prop-key="${key}" value="${escapeHtml(instProps[key])}">
          </div>
        `;
      })
      .join('');
    if (extra) extra.innerHTML = extraRows;

    const meta = document.getElementById('prop-meta-line');
    if (meta) {
      meta.innerHTML = `Registro — ID interno <b>#${props.id}</b> · ${escapeHtml(CAT_LABELS[cat] || cat)} · plantilla <b>${escapeHtml(tipoNombre)}</b>`;
    }

    const thumb = document.getElementById('prop-pole-thumbnail');
    const thumbWrap = document.getElementById('prop-thumb-wrap');
    const photoSrc = props.foto_url || props.foto || instProps.image || '';
    if (thumb) {
      thumb.src = photoSrc;
      thumbWrap?.classList.toggle('has-photo', Boolean(photoSrc));
    }
    const poleTitle = document.getElementById('prop-pole-info-title');
    const poleDesc = document.getElementById('prop-pole-info-desc');
    if (poleTitle) poleTitle.textContent = `Vista de Terreno (${tipoNombre})`;
    if (poleDesc) poleDesc.textContent = instProps.notes || 'Captura adjunta durante levantamiento de red física.';

    loadPropHistory(props.id);
    loadPropPhotos(props.id);

    // Capa lógica (F2): pestaña "Hilos". Se oculta sola si el objeto no es un cable.
    if (window.FTTHHilos && window.FTTHHilos.cargar) window.FTTHHilos.cargar(props);

    modal.onclick = (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    };

    modal.classList.remove('hidden');
    switchPropTab('info', true);
    requestAnimationFrame(() => {
      placePropIndicator();
      fitPropPagesHeight();
    });
  }

  function switchPropTab(tabId, instant) {
    const tabs = Array.from(document.querySelectorAll('#element-properties-modal .prop-tab-button'));
    const pages = Array.from(document.querySelectorAll('#element-properties-modal .prop-page'));
    const wrap = document.getElementById('prop-pages');
    const nextIndex = tabs.findIndex((t) => t.dataset.propTab === tabId);
    if (nextIndex < 0 || !wrap) return;

    const currentIndex = tabs.findIndex((t) => t.dataset.propTab === _propTabId);
    if (!instant && (tabId === _propTabId || _propTabAnimating)) return;

    tabs.forEach((t) => t.classList.toggle('active', t.dataset.propTab === tabId));
    placePropIndicator();

    if (instant || currentIndex < 0) {
      pages.forEach((page, i) => {
        page.classList.toggle('current', i === nextIndex);
        page.style.display = i === nextIndex ? 'block' : 'none';
        page.style.opacity = '1';
        page.style.transform = 'none';
      });
      _propTabId = tabId;
      fitPropPagesHeight();
      return;
    }

    const out = pages[currentIndex];
    const inn = pages[nextIndex];
    if (!out || !inn) return;

    _propTabAnimating = true;
    _propTabId = tabId;
    wrap.style.height = '';

    out.style.transition = 'transform .22s cubic-bezier(.55,.06,.68,.19), opacity .22s';
    out.style.transform = 'translateX(-48px)';
    out.style.opacity = '0';

    inn.style.display = 'block';
    inn.style.transition = 'none';
    inn.style.transform = 'translateX(48px)';
    inn.style.opacity = '0';

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        inn.style.transition = 'transform .22s cubic-bezier(.22,.8,.3,1), opacity .22s';
        inn.style.transform = 'translateX(0)';
        inn.style.opacity = '1';
      });
    });

    setTimeout(() => {
      out.classList.remove('current');
      inn.classList.add('current');
      out.style.display = 'none';
      out.style.transition = 'none';
      out.style.transform = 'none';
      out.style.opacity = '1';
      fitPropPagesHeight();
      _propTabAnimating = false;
    }, 240);
  }

  async function loadPropHistory(elemId) {
    const list = document.getElementById('prop-timeline-list');
    const count = document.getElementById('prop-history-count');
    if (!list) return;
    const empty = '<li><span class="prop-dot"></span><div>Sin historial<div class="prop-when">Aún no hay cambios registrados.</div></div></li>';
    try {
      const res = await fetch(apiUrl(`/api/elementos/${elemId}/historial`));
      const data = await res.json();
      if (!Array.isArray(data) || !data.length) {
        list.innerHTML = empty;
        if (count) count.textContent = '0';
        return;
      }
      if (count) count.textContent = String(data.length);
      list.innerHTML = data.map((h) => `
        <li>
          <span class="prop-dot"></span>
          <div>${escapeHtml(h.accion || h.title || 'Actualización')}
            <div class="prop-when">${escapeHtml(h.fecha || h.date || '')}${h.dispositivo || h.user ? ' · ' + escapeHtml(h.dispositivo || h.user) : ''}</div>
          </div>
        </li>
      `).join('');
    } catch (e) {
      list.innerHTML = empty;
      if (count) count.textContent = '0';
    }
    fitPropPagesHeight();
  }

  async function loadPropPhotos(elemId) {
    const grid = document.getElementById('prop-photos-grid');
    const count = document.getElementById('prop-photos-count');
    const files = document.getElementById('prop-preview-files');
    if (!grid) return;
    const addTile = '<div class="prop-photo add"><span>+ Adjuntar foto</span></div>';
    try {
      const res = await fetch(apiUrl(`/api/elementos/${elemId}/fotos`));
      const data = await res.json();
      if (!Array.isArray(data) || !data.length) {
        grid.innerHTML = addTile;
        if (count) count.textContent = '0';
        if (files) files.textContent = 'Sin archivos fotográficos';
        return;
      }
      if (count) count.textContent = String(data.length);
      if (files) files.textContent = `${data.length} archivo${data.length === 1 ? '' : 's'} fotográfico${data.length === 1 ? '' : 's'} disponible${data.length === 1 ? '' : 's'}`;
      grid.innerHTML = data.map((url) => `
        <div class="prop-photo"><img src="${escapeHtml(url)}" alt=""></div>
      `).join('') + addTile;
    } catch (e) {
      grid.innerHTML = addTile;
      if (count) count.textContent = '0';
      if (files) files.textContent = 'Sin archivos fotográficos';
    }
    fitPropPagesHeight();
  }

  async function guardarPropiedadesElemento() {
    if (!_activePropElemId) return;
    const esFtth = _currentFeatures.some(f => f.properties && f.properties.id === _activePropElemId);
    if (!esFtth) return;
    const modal = document.getElementById('element-properties-modal');
    const fields = document.querySelectorAll('#element-properties-modal [data-prop-key]');

    let lat = null;
    let lon = null;
    const instProps = {};

    fields.forEach(input => {
      const key = input.dataset.propKey;
      const val = input.value.trim();

      if (!key) return;
      if (key === 'lat') lat = Number(val);
      else if (key === 'lon') lon = Number(val);
      else if (key !== 'id' && key !== 'categoria' && key !== 'tipo_nombre') {
        instProps[key.replace(/^inst_/, '')] = val;
      }
    });

    instProps.etiquetas = [..._propEtiquetasSeleccionadas];
    instProps.etiqueta = _propEtiquetasSeleccionadas.join(', ');
    const tagCols = {};
    _propEtiquetasSeleccionadas.forEach(t => {
      tagCols[t] = _getColorEtiquetaModal(t);
    });
    instProps.etiquetas_colores = tagCols;

    const body = {};
    if (lat !== null && !isNaN(lat)) body.lat = lat;
    if (lon !== null && !isNaN(lon)) body.lon = lon;
    if (Object.keys(instProps).length) body.propiedades_instancia = instProps;

    try {
      if (window.FTTHTipos) FTTHTipos.showToast('Guardando propiedades...', 'info');

      const res = await fetch(apiUrl(`/api/elementos/${_activePropElemId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error(`Error ${res.status}`);

      if (modal) modal.classList.add('hidden');
      if (window.FTTHCarpetas) FTTHCarpetas.loadCarpetas();
      if (window.FTTHTipos) FTTHTipos.showToast('✓ Propiedades guardadas', 'success');
      await cargarTodosElementos();
    } catch (err) {
      if (window.FTTHTipos) FTTHTipos.showToast('Error guardando: ' + err.message, 'error');
    }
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

    bindPropModalChrome();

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

    // ESC para cancelar trazado de cable
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && _modoActivo && _modoActivo.categoria === 'cables') {
        _removeDuctPreview();
        _pendingLine = [];
        _postesIntermedios = [];
        _rutaTrazo = [];
        desactivarModoColocacion();
        if (window.FTTHTipos) FTTHTipos.showToast('Trazado de cable cancelado', 'info');
      }
    });

    document.removeEventListener('project-changed', cargarTodosElementos);
    document.addEventListener('project-changed', cargarTodosElementos);

    // Restaurar el borrador local antes de cargar la red del servidor.
    _restaurarPendientes();

    if (map && typeof map.isStyleLoaded === 'function' && map.isStyleLoaded()) {
      cargarTodosElementos();
    } else {
      map.once('load', cargarTodosElementos);
    }
  }

  // ── Modo de colocación del panel ("UNO" = uno solo · "VARIOS" = ilimitados) ─
  function setModoSimple(soloUno) {
    _modoSimple = !!soloUno;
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
      if (window.FTTHTipos) FTTHTipos.showToast('No hay objetos pendientes de guardar', 'info');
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
      if (window.FTTHCarpetas && FTTHCarpetas.loadCarpetas) FTTHCarpetas.loadCarpetas();
      await cargarTodosElementos();
    } catch (e) {
      console.warn('[guardar] no se pudo refrescar del servidor:', e);
    }
    _updateStats();
    desactivarModoColocacion();
    console.log(`[guardar] pendientes guardados=${guardados} fallos=${fallos.length}`);

    if (window.FTTHTipos) {
      if (fallos.length) {
        FTTHTipos.showToast(`Guardados ${guardados} · ${fallos.length} con error: ${fallos[0]}`, 'error');
      } else {
        FTTHTipos.showToast(`✓ ${guardados} objeto(s) guardado(s)`, 'success');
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
      if (window.FTTHTipos) FTTHTipos.showToast(`Enfocando ${catLabel} #${props.numero || id} en el mapa`, 'info');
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
      if (window.FTTHTipos) FTTHTipos.showToast('Centrado en los elementos del mapa', 'info');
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
