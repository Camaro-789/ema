/**
 * ftth-diagrama.js
 * Diagrama lógico de un nodo (F3, solo lectura).
 *
 * Qué muestra, para una caja/manga/ODF/armario/OLT:
 *   - Cabecera con el tipo, el box_id, el estado y si conmuta hilos.
 *   - Columna 1: los hilos que TERMINAN en el nodo (con su cable, tubo, extremo y estado).
 *   - Columna 2: las bandejas con sus posiciones (slots de empalme).
 *   - Columna 3: los dispositivos (splitter, adaptador...) con sus puertos IN/OUT/BIDI.
 *   - Pie: las advertencias que calcula el backend.
 *
 * Qué NO hace (diseño no destructivo, docs/DISENO_CAPA_LOGICA.md §12):
 *   - No escribe nada: la edición de empalmes llega en F4.
 *   - No toca el mapa, ni los tipos, ni los iconos, ni los objetos.
 *
 * Se abre desde ftth-mapa.js con un clic izquierdo en un nodo (o desde el menú contextual).
 */
const FTTHDiagrama = (() => {
  const crearFragmento = (html) => { const r = document.createRange(); r.selectNodeContents(document.body); return r.createContextualFragment(String(html ?? '')); };
  let _diagSlotsNodo = [];
  const crearSlotNodo = (nodo) => { const key = String(_diagSlotsNodo.length); _diagSlotsNodo.push({ key, nodo }); return `<div data-diag-slot-nodo="${key}" style="display:contents"></div>`; };

  const NODOS = ['cajanap', 'manga', 'odf', 'armario', 'olt', 'splitter', 'fusion'];
  const ETIQUETA = {
    cajanap: 'Caja NAP', manga: 'Manga', odf: 'ODF', armario: 'Armario',
    olt: 'OLT', splitter: 'Splitter', fusion: 'Fusión',
  };
  const ETIQUETA_ESTADO = {
    libre: 'Libre', empalmado: 'Empalmado', conectado: 'Conectado',
    reservado: 'Reservado', averiado: 'Averiado',
  };

  let _datos = null;
  let _boxId = null;
  let _sel = null;          // { tipo: 'hilo'|'puerto', id }
  let _cargando = false;
  let _uiLista = false;
  let _pos = {};            // { idDispositivo: { x, y } } orden del lienzo
  let _medidas = {};        // { idDispositivo: { w, h } } medidas reales de las tarjetas
  let _posSucias = false;   // hay aparatos movidos sin guardar (disquete pendiente)

  // ── Área libre de aparatos (arrastrar + guardar) ──────────────────────────
  // Los splitters ya no se apilan uno debajo del otro: cada uno vive en su
  // propio sitio dentro de un área donde el usuario lo coloca donde quiera y
  // el disquete guarda ese orden para encontrarlo igual al volver a abrir.
  const NODO_ANCHO = 340;      // ancho de la tarjeta de un aparato (px de lienzo)
  const NODO_ALTO = 280;       // alto de partida hasta poder medir la tarjeta
  const NODO_SEP = 18;         // separación entre tarjetas de la rejilla
  const AREA_MARGEN = 12;      // margen interior del área
  const AREA_COLUMNAS = 2;     // 2 por fila: dos splitters quedan lado a lado
  const AREA_ANCHO_MIN = NODO_ANCHO + AREA_MARGEN * 2;
  const AREA_ALTO_MIN = NODO_ALTO + AREA_MARGEN * 2;

  // El lienzo NO tiene recuadro: un aparato se puede mover a cualquier lado,
  // incluso a la izquierda o arriba del origen (x/y negativas). El único tope
  // es de cordura, para que un arrastre desbocado no guarde un número absurdo.
  const POSICION_MAX = 50000;

  // ── Ventana del diagrama: pantalla completa y tamaño ajustable ────────────
  // Como una ventana de Windows: se maximiza y se redimensiona por la esquina,
  // y el tamaño elegido se recuerda para la próxima vez.
  const PANEL_MIN_W = 640;
  const PANEL_MIN_H = 420;
  const PANEL_CLAVE = 'ftth.diagrama.panel';
  let _redimensionando = null;

  // ── Utilidades ────────────────────────────────────────────────────────────
  function apiUrl(path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    const origin = window.location.origin;
    if (origin && origin !== 'null' && !origin.includes('file://')) {
      return origin + (path.startsWith('/') ? path : '/' + path);
    }
    return 'http://127.0.0.1:8000' + (path.startsWith('/') ? path : '/' + path);
  }

  function escapeHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function aviso(msg, tipo) {
    if (window.FTTHTipos && window.FTTHTipos.showToast) window.FTTHTipos.showToast(msg, tipo || 'info');
    else console.log('[diagrama]', msg);
  }

  function esNodo(categoria) {
    return NODOS.includes(String(categoria || '').toLowerCase());
  }

  /**
   * División declarada por una plantilla del catálogo: '1x16', '2x8'...
   * Se usa solo para informar en el selector de splitter; la división real la
   * calcula el backend a partir de estas mismas propiedades.
   */
  function divisionDeTipo(tipo) {
    const props = (tipo && (tipo.propiedades || tipo.propiedades_tipo)) || {};
    const declarada = String(props.relacion_division || props.division || '').trim();
    const hallada = declarada.match(/(\d+)\s*[xX]\s*(\d+)/);
    if (hallada) return `${hallada[1]}x${hallada[2]}`;
    const salidas = Number(props.salidas);
    if (Number.isFinite(salidas) && salidas > 0) {
      const entradas = Number(props.entradas);
      return `${Number.isFinite(entradas) && entradas > 0 ? entradas : 1}x${salidas}`;
    }
    return '';
  }

  // ── Referencias del modal ─────────────────────────────────────────────────
  function modal() { return document.getElementById('ftth-diagrama-modal'); }
  function cuerpo() { return document.getElementById('diag-body'); }
  function pie() { return document.getElementById('diag-pie'); }
  function titulo() { return document.getElementById('diag-title'); }
  function badge() { return document.getElementById('diag-badge'); }
  function marca() { return document.getElementById('diag-mark'); }
  function sub() { return document.getElementById('diag-sub'); }

  function cerrar() {
    const m = modal();
    if (m) m.classList.add('hidden');
    _sel = null;
  }

  function abrir(boxId, opciones) {
    const m = modal();
    if (!m) {
      aviso('No se encontró el modal del diagrama (revisa index.html).', 'error');
      return;
    }
    const opts = opciones || {};
    _boxId = boxId;
    _sel = null;
    _datos = null;
    _pos = {};
    _medidas = {};
    _posSucias = false;
    _mueble = null;
    marcarPendiente(false);
    reiniciarVista();
    restaurarPanel();   // el tamaño que el usuario dejó la última vez

    m.classList.remove('hidden');
    bindChrome();
    if (titulo()) titulo().textContent = opts.tipoNombre ? `${opts.tipoNombre} #${boxId}` : `Nodo #${boxId}`;
    if (badge()) {
      badge().textContent = 'Cargando…';
      badge().classList.remove('diag-status--off');
    }
    ponerIcono(opts.categoria, 18);
    if (sub()) sub().replaceChildren();
    ponerMensajeCuerpo('diag-vacio', 'Cargando el diagrama lógico…');
    if (pie()) pie().replaceChildren();

    cargar();
  }

  async function cargar() {
    if (!_boxId || _cargando) return;
    _cargando = true;
    try {
      // cache: 'no-store' → tras agregar un aparato, el refresco trae el dato real.
      // Sin esto el navegador puede devolver la copia cacheada del nodo anterior,
      // que es el bug de "agrego el splitter y el diagrama sigue igual".
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/nodo`), { cache: 'no-store' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        mostrarError(err.detail || `No se pudo leer el nodo (error ${res.status}).`);
        return;
      }
      _datos = await res.json();
      pintar();
      if (window.FTTHFusiones && typeof window.FTTHFusiones.cargarFusiones === 'function') {
        const fusionesDto = [];
        (_datos.empalmes || []).forEach((e) => {
          fusionesDto.push({
            id: e.id,
            strandId: e.fibra_a_id,
            extremo: e.extremo_a || 'entrada',
            portId: e.puerto_id || null,
            strandBId: e.fibra_b_id || null,
            extremoB: e.extremo_b || 'salida',
            waypoints: e.waypoints || [],
          });
        });
        window.FTTHFusiones.cargarFusiones(fusionesDto);
      }
    } catch (e) {
      console.error('[diagrama] error de red:', e);
      mostrarError('No se pudo contactar al servidor.');
    } finally {
      _cargando = false;
    }
  }

  function mostrarError(texto) {
    let msg = texto;
    if (Array.isArray(texto)) {
      msg = texto.map(item => (typeof item === 'object' && item && item.msg) ? item.msg : JSON.stringify(item)).join(' | ');
    } else if (typeof texto === 'object' && texto !== null) {
      msg = texto.msg || texto.detail || texto.message || JSON.stringify(texto);
    }
    ponerMensajeCuerpo('diag-error', String(msg || 'Error al cargar el diagrama'));
    if (badge()) badge().textContent = 'Error';
  }


  function ponerIcono(categoria, tam) {
    const cont = marca();
    if (!cont) return;
    cont.replaceChildren();
    if (!categoria || !window.FTTHIconos) return;
    const img = document.createElement('img');
    img.src = window.FTTHIconos.url(categoria);
    img.alt = String(categoria);
    img.className = 'ftth-icono';
    img.width = tam;
    img.height = tam;
    img.style.cssText = `width:${tam}px;height:${tam}px;object-fit:contain;vertical-align:middle;`;
    cont.appendChild(img);
  }

  function ponerMensajeCuerpo(clase, texto) {
    const cont = cuerpo();
    if (!cont) return;
    const div = document.createElement('div');
    div.className = clase;
    div.textContent = String(texto ?? '');
    cont.replaceChildren(div);
  }

  function pintar() {
    const d = _datos;
    if (!d || !cuerpo()) return;
    const nodo = d.nodo || {};
    const r = d.resumen || {};

    if (titulo()) titulo().textContent = `${nodo.tipo_nombre || 'Nodo'} #${nodo.box_id}`;
    if (badge()) {
      badge().textContent = nodo.estado || 'Activo';
      badge().classList.toggle('diag-status--off', nodo.conmuta_hilos === false);
    }
    ponerIcono(nodo.categoria, 18);

    // ── Populate identity bar with node name and code ──
    const identName = document.getElementById('diag-identity-name');
    const identCode = document.getElementById('diag-identity-code');
    if (identName) identName.textContent = nodo.nombre || nodo.tipo_nombre || ('Nodo #' + nodo.box_id);
    if (identCode) identCode.textContent = nodo.codigo || nodo.box_id || '—';

    if (sub()) { sub().replaceChildren(); }

    // El orden del lienzo se decide ANTES de pintar: cada tarjeta nace ya en su
    // sitio (el guardado o la rejilla de dos columnas, nunca apiladas).
    const sitios = calcularSitios(d.dispositivos || []);

    // Columnas: ENTRADA (izquierda) · SALIDA (derecha) · Dispositivos (centro/libre).
    // Las bandejas de empalme físicas ya no se muestran como columnas en el diagrama visual.
    _diagSlotsNodo = [];
    cuerpo().replaceChildren(crearFragmento(
      `<div class="diag-col">${colHilos(d, 'entrada')}</div>` +
      `<div class="diag-col">${colHilos(d, 'salida')}</div>` +
      colDispositivos(d, sitios)));
    _diagSlotsNodo.forEach(({ key, nodo }) => {
      const slot = cuerpo().querySelector(`[data-diag-slot-nodo="${key}"]`);
      if (slot) slot.replaceWith(nodo);
    });
    _diagSlotsNodo = [];

    pintarPie();
    bindClicks();
    acomodar();   // mide las tarjetas y dimensiona el área de aparatos
    if (window.FTTHFusiones && typeof window.FTTHFusiones.attachDiagramElements === 'function') {
      window.FTTHFusiones.attachDiagramElements();
    }

    // Si el usuario no ha navegado a mano, se enfoca solo: al abrir el nodo se
    // centra en los SPLITTERS con zoom normal, y si cambia el contenido (por
    // ejemplo al agregar uno) se vuelve a encuadrar.
    if (!_vistaTocada) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(centrarAlAbrir);
      else centrarAlAbrir();
    }
  }

  /**
   * Lado del diagrama al que pertenece un HILO ya anclado: ENTRADA es la columna
   * izquierda (el cable llega por su extremo B) y SALIDA la derecha (sale por su
   * extremo A). El backend manda `lado` en el DTO; el extremo es el respaldo para
   * DTO viejos.
   */
  function ladoDeHilo(x) {
    if (x && x.lado) return String(x.lado).toLowerCase();
    return String((x && x.extremo) || '').toUpperCase() === 'B' ? 'entrada' : 'salida';
  }

  /**
   * Botón para INVERTIR el lado (entrada↔salida) de la punta que este cable tiene
   * en la caja. El lado es una decisión del usuario y se guarda en el propio cable
   * (`propiedades_instancia.lado_A` / `lado_B`): NO cambia la nomenclatura A/B.
   */
  /**
   * Columna de hilos de UN lado del nodo (entrada = izquierda, salida = derecha).
   *
   * El diagrama nace VACÍO: los cables que todavía NO están dentro no se listan
   * aquí, se ofrecen en los botones «Agregar cable de entrada / salida» de la
   * barra inferior (lo decide `cables_divisibles` del backend). Así el cable no
   * «se mete solo» ni al trazar ni al colocar la caja: lo agrega el usuario.
   */
  function colHilos(d, lado) {
    const esEntrada = lado === 'entrada';
    const hilos = (d.hilos_que_terminan || d.hilos || []).filter((x) => ladoDeHilo(x) === lado);
    if (!hilos.length) return '';
    let h = `<div class="diag-col-title">${esEntrada ? 'Entrada' : 'Salida'} <span>(${hilos.length})</span></div>`;
    const porCable = new Map();
    hilos.forEach((x) => {
      if (!porCable.has(x.cable_id)) {
        porCable.set(x.cable_id, {
          cable_id: x.cable_id,
          nombre: x.cable,
          tipo: x.cable_tipo || null,
          items: [],
        });
      }
      porCable.get(x.cable_id).items.push(x);
    });

    porCable.forEach((g) => {
      const propsTipo = g.tipo || {};
      const clave = plantillasDiagrama.resolverTipo({ categoria: 'cables', propiedades: propsTipo });

      // Cable OZmap: extremos lógicos y reservas
      const extremoA = propsTipo.extremo_A_id ? `A→Nodo #${propsTipo.extremo_A_id}` : 'A→—';
      const extremoB = propsTipo.extremo_B_id ? `B→Nodo #${propsTipo.extremo_B_id}` : 'B→—';
      const reservaA = propsTipo.reserva_A_m ? ` ${propsTipo.reserva_A_m}m` : '';
      const reservaB = propsTipo.reserva_B_m ? ` ${propsTipo.reserva_B_m}m` : '';
      const extremosInfo = `<span style="font-size:10px;color:#64748b;margin-left:8px;font-family:monospace;">${extremoA}${reservaA} · ${extremoB}${reservaB}</span>`;

      if (plantillasDiagrama && typeof plantillasDiagrama.render === 'function' && clave) {
        const datosVisuales = plantillasDiagrama.datosFibra(
          { id: g.cable_id, tipo: 'cables', nombre: g.nombre, propiedades_tipo: propsTipo },
          [],
          g.nombre
        );
        datosVisuales.hilosReales = g.items;
        // Dirección: la columna de SALIDA se dibuja con los hilos hacia la izquierda
        datosVisuales.orientacion = esEntrada ? 'in' : 'out';
        const cardHtml = plantillasDiagrama.render(clave, datosVisuales);
        if (cardHtml) {
          const cardContenido = (typeof Node !== 'undefined' && cardHtml instanceof Node) ? crearSlotNodo(cardHtml) : cardHtml;
          h += '<div class="diag-grupo diag-grupo--fibra-pura" style="margin-bottom:12px; background:transparent; border:none; box-shadow:none;">';
          h += cardContenido;
          h += '</div>';
          return;
        }
      }

      // Fallback mínimo si no hay plantilla visual
      h += '<div class="diag-grupo diag-grupo--fibra-pura" style="margin-bottom:12px; background:transparent; border:none; box-shadow:none;">';
      h += `<div class="diag-grupo-cab" style="background:transparent;border:none;">🔌 <strong data-diag-cable-id="${g.cable_id}" style="cursor:pointer;text-decoration:underline;">${escapeHtml(g.nombre)}</strong>`
        + `<span class="diag-grupo-info">${g.items.length} hilo(s)</span></div>`;
      h += '</div>';
    });

    return h;
  }


  /**
   * Columna de aparatos: un área libre donde cada splitter/adaptador tiene su
   * propio sitio (el guardado o la rejilla). El agarre de la tarjeta permite
   * arrastrarlo, y el disquete guarda el orden para la próxima vez.
   */
  function colDispositivos(d, sitios) {
    const dispositivos = d.dispositivos || [];
    if (!dispositivos.length) return '';
    const puertos = d.puertos || [];
    const mapaSitios = sitios || _pos || {};

    let h = '<div class="diag-col diag-col--libre">';
    h += `<div class="diag-col-title">Dispositivos <span>(${dispositivos.length})</span>`
      + '<span class="diag-col-nota"> · arrástralos y pulsa el disquete para guardar el orden</span></div>';
    h += `<div class="diag-area-dispositivos" id="diag-area-dispositivos"`
      + ` style="width:${AREA_ANCHO_MIN}px; height:${AREA_ALTO_MIN}px;">`;

    dispositivos.forEach((dev) => {
      const mios = puertos.filter((p) => p.dispositivo_id === dev.id);
      const libres = mios.filter((p) => p.estado === 'libre').length;
      const extra = (dev.atenuacion_db != null ? ` · ${dev.atenuacion_db} dB` : '')
        + (dev.serie ? ` · ${dev.serie}` : '');
      const id = Number(dev.id);
      const sitio = mapaSitios[id] || { x: AREA_MARGEN, y: AREA_MARGEN };
      const nombre = escapeHtml(dev.tipo + (dev.division ? ' ' + dev.division : ''));

      // Cada aparato va en su propia caja móvil, con su agarre arriba.
      h += `<div class="diag-nodo-dispositivo" data-dispositivo="${id}"`
        + ` style="left:${Math.round(sitio.x)}px; top:${Math.round(sitio.y)}px;">`;
      h += `<div class="diag-nodo-agarre" data-mover="${id}"`
        + ' title="Arrastra para mover este aparato dentro del diagrama">'
        + '<i class="fa-solid fa-grip-lines"></i>'
        + `<span class="diag-nodo-agarre-nombre">${nombre}</span>`
        + `<span class="diag-nodo-agarre-info">${mios.length} puerto(s) · ${libres} libre(s)</span>`
        + '</div>';

      // 1º) La plantilla visual del objeto: es la ÚNICA tarjeta que se pinta.
      if (plantillasDiagrama && typeof plantillasDiagrama.paraDispositivo === 'function') {
        const puertoSel = (_sel && _sel.tipo === 'puerto') ? _sel.id : null;
        const vistaSel = plantillasDiagrama.paraDispositivo(dev, mios, { puertoSeleccionado: puertoSel });
        if (vistaSel) {
          const contenido = (typeof Node !== 'undefined' && vistaSel instanceof Node) ? crearSlotNodo(vistaSel) : vistaSel;
          h += `<div class="diag-dispositivo-vista">${contenido}</div>`;
          h += '</div>';
          return;   // ya esta pintado: no se duplica con la tarjeta clasica
        }
      }

      // 2º) Respaldo para los tipos SIN plantilla (adaptador, WDM, pigtail,
      //     switch): si no, desaparecerian del diagrama sin avisar.
      h += `<div class="diag-dispositivo" data-borrar="dispositivo:${dev.id}">`;
      h += `<div class="diag-dispositivo-cab">${dev.tipo === 'splitter' ? '🔀' : '🔌'} `
        + `<strong>${escapeHtml(dev.tipo + (dev.division ? ' ' + dev.division : ''))}</strong>`
        + `<span class="diag-dispositivo-info">${mios.length} puerto(s) · ${libres} libre(s)${escapeHtml(extra)}</span></div>`;

      // (la vista visual se pinta antes, en el paso 1º)
      h += '<div class="diag-dispositivo-puertos">';
      mios.forEach((p) => {
        const sel = (_sel && _sel.tipo === 'puerto' && _sel.id === p.id) ? ' sel' : '';
        let clase = `diag-puerto--${String(p.direccion || '').toLowerCase()}`;
        if (p.estado === 'ocupado') clase += ' diag-puerto--ocupado';
        if (p.estado === 'reservado') clase += ' diag-puerto--reservado';
        const t = `${p.etiqueta} · ${p.estado}${p.tipo_conector ? ' · ' + p.tipo_conector : ''}`;
        h += `<button type="button" class="diag-puerto ${clase}${sel}" data-puerto="${p.id}" title="${escapeHtml(t)}">`
          + `<strong>${escapeHtml(p.etiqueta)}</strong>`
          + (p.tipo_conector ? `<span class="diag-hilo-ext">${escapeHtml(p.tipo_conector)}</span>` : '')
          + '</button>';
      });
      h += '</div></div></div>';
    });

    h += '</div>';   // fin del área de aparatos
    h += '</div>';   // fin de la columna
    // OJO: aquí NO va botón de "Añadir splitter". El único mando para agregar
    // aparatos es la barra inferior de herramientas del diagrama.

    return h;
  }


  function crearDetalle() {
    if (!_sel || !_datos) return null;
    const div = document.createElement('div');
    div.className = 'diag-detalle';
    const negrita = (texto) => {
      const b = document.createElement('b');
      b.textContent = String(texto ?? '');
      return b;
    };
    if (_sel.tipo === 'hilo') {
      const x = (_datos.hilos_que_terminan || []).find((t) => t.fibra_id === _sel.id);
      if (!x) return null;
      div.append(
        'Hilo ', negrita(x.nombre), ` de «${x.cable ?? ''}» · tubo ${x.tubo_no}`,
        ` · posición global ${x.hilo_global_no} · extremo `, negrita(x.extremo),
        x.holgura_m ? ` · holgura ${x.holgura_m} m` : '',
        ` · estado ${x.estado ?? ''}`,
        x.perfil ? ` · perfil ${x.perfil}` : ''
      );
      return div;
    }
    const p = (_datos.puertos || []).find((t) => t.id === _sel.id);
    if (!p) return null;
    const dev = (_datos.dispositivos || []).find((x) => x.id === p.dispositivo_id);
    const nombreDev = dev
      ? `${dev.tipo}${dev.division ? ' ' + dev.division : ''}${dev.serie ? ' (' + dev.serie + ')' : ''}`
      : 'dispositivo';
    div.append(
      'Puerto ', negrita(p.etiqueta), ` del ${nombreDev} · ${p.estado ?? ''}`,
      p.tipo_conector ? ` · ${p.tipo_conector}` : ''
    );
    return div;
  }

  // Avisos del backend que no se pintan en el lienzo: siguen calculandose en el
  // API, pero son ruido para el usuario (p. ej. el recuento de puertos OUT
  // libres, que ya se ve en el pie de cada tarjeta).
  const AVISOS_OCULTOS = [/OUT libres/i, /disponibles para clientes/i];

  function avisoUtil(texto) {
    const t = String(texto == null ? '' : texto);
    return !AVISOS_OCULTOS.some((re) => re.test(t));
  }

  function pintarPie() {
    const p = pie();
    if (!p) return;
    const nodos = [];
    const detalle = crearDetalle();
    if (detalle) nodos.push(detalle);
    const avisos = ((_datos && _datos.advertencias) || []).filter(avisoUtil);
    avisos.forEach((a) => {
      const aviso = document.createElement('div');
      aviso.className = 'diag-aviso';
      aviso.textContent = String(a ?? '');
      nodos.push(aviso);
    });
    p.replaceChildren(...nodos);
  }

  function bindClicks() {
    const c = cuerpo();
    if (!c) return;
    if (_modoEliminar) return;   // en modo eliminar el clic borra, no selecciona
    c.querySelectorAll('[data-hilo]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.dataset.hilo);
        _sel = (_sel && _sel.tipo === 'hilo' && _sel.id === id) ? null : { tipo: 'hilo', id };
        pintar();
      });
    });
    c.querySelectorAll('[data-puerto]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.dataset.puerto);
        _sel = (_sel && _sel.tipo === 'puerto' && _sel.id === id) ? null : { tipo: 'puerto', id };
        pintar();
      });
    });
    c.querySelectorAll('.btn-lado').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        cambiarLadoCable(Number(b.dataset.cableId), b.dataset.extremo, b.dataset.lado);
      });
    });
  }

  /**
   * CORTE / SANGRADO del cable en esta caja. `opts` = { modo, fibras, lado }:
   *   · modo='corte'    → el cable sigue: TODAS las fibras se empalman de paso.
   *   · modo='sangrado' → las fibras de `fibras` se pican y las demás siguen.
   *   · lado            → qué mitad es la de ENTRADA en la fusión.
   */
  async function dividirCableAqui(cableId, opts) {
    if (!cableId || !_boxId) return;
    const o = opts || {};
    const modo = String(o.modo || 'corte').toLowerCase() === 'sangrado' ? 'sangrado' : 'corte';
    const lado = String(o.lado || 'entrada').toLowerCase() === 'salida' ? 'salida' : 'entrada';
    const fibras = Array.isArray(o.fibras) ? o.fibras : [];
    const que = modo === 'sangrado'
      ? 'Se SANGRA el cable: las fibras elegidas se pican (quedan abiertas) y las demás siguen de paso.'
      : 'Se CORTA el cable: se parte en DOS y se empalman de paso TODAS las fibras.';
    if (!window.confirm(`${que}\n\nEl cable original desaparecerá y cada cable nuevo conservará sus hilos.\n¿Continuar?`)) return;
    aviso(modo === 'sangrado' ? 'Sangrando el cable...' : 'Cortando el cable...', 'info');
    try {
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/cables/${cableId}/dividir`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo, fibras, lado }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        aviso(data.detail || 'No se pudo aplicar el corte/sangrado', 'error');
        return;
      }
      const n = (data.cables || []).length;
      const k = (data.empalmes || []).length;
      aviso(`✓ ${modo === 'sangrado' ? 'Sangrado' : 'Corte'}: ${n} cable(s) · ${k} empalme(s)`, 'success');
      _sel = null;
      await cargar();
      encuadrar();
      marcarCambio();
    } catch (e) {
      console.error('Error en el corte/sangrado del cable:', e);
      aviso('Error de red al aplicar el corte/sangrado', 'error');
    }
  }

  /**
   * Sangra un cable pasante en esta caja (acceso en mitad de tramo, sin dividirlo).
   * Crea automáticamente empalmes de paso entrada↔salida para cada hilo.
   */
  async function sangrarCableAqui(cableId) {
    if (!cableId || !_boxId) return;
    if (!window.confirm('Se sangrará este cable en la caja (conservando el cable continuo y creando empalmes de paso por defecto).\n¿Continuar?')) return;
    aviso('Sangrando el cable...', 'info');
    try {
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/cables/${cableId}/sangrar`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        aviso(data.detail || 'No se pudo sangrar el cable', 'error');
        return;
      }
      aviso('✓ Cable sangrado con éxito: empalmes de paso creados', 'success');
      _sel = null;
      await cargar();
      encuadrar();
      marcarCambio();
    } catch (e) {
      console.error('Error sangrando el cable:', e);
      aviso('Error de red al sangrar el cable', 'error');
    }
  }

  /**
   * Ancla el extremo del cable a esta caja y le fija el LADO (entrada/salida)
   * elegido por el usuario. A/B es solo la nomenclatura de la punta; la dirección
   * es una decisión del usuario (`propiedades_instancia.lado_A` / `lado_B`).
   */
  async function anclarExtremoAqui(cableId, extremo, lado) {
    if (!cableId || !_boxId || !extremo) return;
    const et = String(extremo).toUpperCase();
    const ladoTxt = String(lado).toLowerCase() === 'salida' ? 'salida' : 'entrada';
    if (!window.confirm(`Se anclará el extremo ${et} de este cable a esta caja como ${ladoTxt.toUpperCase()}.\n¿Continuar?`)) return;
    const props = {};
    props['lado_' + et] = ladoTxt;
    const cuerpo = et === 'A'
      ? { extremo_A_id: _boxId, propiedades_instancia: props }
      : { extremo_B_id: _boxId, propiedades_instancia: props };
    try {
      const res = await fetch(apiUrl(`/api/elementos/${cableId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        aviso(data.detail || 'No se pudo anclar el extremo', 'error');
        return;
      }
      aviso(`✓ Extremo ${et} anclado a esta caja`, 'success');
      await cargar();
      encuadrar();
      marcarCambio();
    } catch (e) {
      console.error('Error anclando el extremo:', e);
      aviso('Error de red al anclar el extremo', 'error');
    }
  }

  /**
   * Cambia el LADO (entrada↔salida) de la punta que este cable tiene en la caja.
   * Es una decisión del usuario: se guarda en el cable (`lado_A` / `lado_B`) y NO
   * toca la nomenclatura A/B ni los hilos.
   */
  async function cambiarLadoCable(cableId, extremo, lado) {
    if (!cableId || !extremo) return;
    const et = String(extremo).toUpperCase();
    const ladoTxt = String(lado).toLowerCase() === 'salida' ? 'salida' : 'entrada';
    const props = {};
    props['lado_' + et] = ladoTxt;
    try {
      const res = await fetch(apiUrl(`/api/elementos/${cableId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propiedades_instancia: props }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        aviso(err.detail || 'No se pudo cambiar el lado del cable', 'error');
        return;
      }
      aviso(`✓ Punta ${et} marcada como ${ladoTxt.toUpperCase()}`, 'success');
      await cargar();
      marcarCambio();
    } catch (e) {
      console.error('Error cambiando el lado del cable:', e);
      aviso('Error de red al cambiar el lado del cable', 'error');
    }
  }

  // ── Cables detectados en el poste de esta caja (los ofrece la barra inferior) ─
  /**
   * Cables que el backend detecta en el poste de esta caja (`cables_divisibles`):
   * los que TERMINAN aquí (accion `asignar_extremo`) y los que PASAN
   * (accion `dividir`). El LADO (entrada/salida) lo elige el usuario al pulsar el
   * botón, así que los DOS botones ofrecen la misma lista; el backend solo decide
   * QUÉ se puede hacer con cada cable.
   */
  function candidatosDeLado() {
    const divs = (_datos && _datos.cables_divisibles) || [];
    return divs.filter((x) => x && x.accion);
  }

  const ESTILO_CAND = 'width:100%;display:flex;flex-direction:column;gap:2px;margin-bottom:8px;'
    + 'padding:9px 12px;background:#f5f5f7;border:1px solid #d1d1d6;border-radius:8px;'
    + 'text-align:left;font:inherit;';

  /**
   * Selector de cables para meter en el diagrama: lo abren los botones «Agregar
   * cable de ENTRADA / SALIDA» de la barra inferior. El lado pulsado se aplica al
   * confirmar. Por cable:
   *   · asignar_extremo → se ancla ese extremo con el lado elegido.
   *   · dividir        → CORTE (todas las fibras siguen empalmadas) o SANGRADO
   *                      (se eligen las fibras que se pican y las demás siguen).
   */
  function mostrarModalAgregarCable(lado) {
    const esEntrada = String(lado).toLowerCase() !== 'salida';
    const ladoTxt = esEntrada ? 'ENTRADA' : 'SALIDA';
    const cand = candidatosDeLado();

    let picker = document.getElementById('diag-cable-picker');
    if (!picker) {
      picker = document.createElement('div');
      picker.id = 'diag-cable-picker';
      picker.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%, -50%);'
        + ' background:white; padding:18px; box-shadow:0 10px 30px rgba(0,0,0,0.5); z-index:120000;'
        + ' border-radius:10px; width:340px; max-height:70vh; overflow:auto;'
        + ' font-family: Inter, -apple-system, sans-serif;';
      picker.addEventListener('click', (e) => e.stopPropagation());
      picker.addEventListener('mousedown', (e) => e.stopPropagation());
      document.body.appendChild(picker);
    }

    const tarjeta = (x) => {
      const et = x.extremo ? String(x.extremo).toUpperCase() : '';
      const id = `diag-cable-cand-${x.cable_id}`;
      const cab = `<span style="font-size:12.5px;font-weight:600;color:#1d1d1f;">🔌 `
        + `${escapeHtml(x.nombre || ('Cable #' + x.cable_id))}</span>`;
      if (x.accion !== 'dividir') {
        return `<button type="button" class="btn-cable-cand" id="${id}" data-cable-id="${x.cable_id}"`
          + ` data-accion="asignar" data-extremo="${et}" style="${ESTILO_CAND}cursor:pointer;">`
          + cab
          + `<span style="font-size:11px;color:#86868b;">termina aquí${et ? ' · extremo ' + et : ''}`
          + ` · entra como ${ladoTxt.toLowerCase()}</span></button>`;
      }
      // Cable que PASA: CORTE (todas siguen) o SANGRADO (elegir las fibras picadas)
      const fibras = (x.fibras || []).map((f) => `<label style="display:flex;align-items:center;`
        + `gap:6px;font-size:11px;color:#1d1d1f;margin-bottom:3px;">`
        + `<input type="checkbox" id="chk-${f.id}" data-cable-id="${x.cable_id}" `
        + `data-fibra-id="${f.id}" value="${f.id}">`
        + `<span style="width:10px;height:10px;border-radius:2px;background:${escapeHtml(f.color_hex || '#888')};`
        + `border:1px solid #d1d1d6;"></span>${escapeHtml(f.nombre)}</label>`).join('');
      return `<div class="diag-cable-corte" id="${id}" data-cable-id="${x.cable_id}" `
        + `data-accion="dividir" style="${ESTILO_CAND}cursor:default;">`
        + cab
        + `<span style="font-size:11px;color:#86868b;">pasa por aquí · corte o sangrado</span>`
        + `<div style="display:flex;gap:12px;margin-top:6px;font-size:12px;color:#1d1d1f;">`
        + `<label><input type="radio" name="modo-${x.cable_id}" value="corte" checked> Corte</label>`
        + `<label><input type="radio" name="modo-${x.cable_id}" value="sangrado"> Sangrado</label>`
        + `</div>`
        + `<div id="fibras-${x.cable_id}" style="display:none;margin-top:6px;max-height:130px;`
        + `overflow:auto;border-top:1px dashed #d1d1d6;padding-top:6px;">`
        + `<div style="font-size:10.5px;color:#86868b;margin-bottom:4px;">`
        + `Fibras que se PICAN (las demás siguen de paso)</div>`
        + (fibras || '<div style="font-size:11px;color:#86868b;">(el cable no declara hilos)</div>')
        + `</div>`
        + `<div style="display:flex;gap:6px;margin-top:8px;">`
        + `<button type="button" class="btn-cable-sangrar-continuo" id="sangrar-${x.cable_id}" `
        + `data-cable-id="${x.cable_id}" style="padding:6px 10px;background:#10b981;`
        + `color:white;border:none;border-radius:6px;cursor:pointer;font-size:11.5px;flex:1;">`
        + `Sangrar cable</button>`
        + `<button type="button" class="btn-cable-aplicar" id="aplicar-${x.cable_id}" `
        + `data-cable-id="${x.cable_id}" style="padding:6px 10px;background:#1d68bd;`
        + `color:white;border:none;border-radius:6px;cursor:pointer;font-size:11.5px;flex:1;">`
        + `Dividir cable</button>`
        + `</div></div>`;
    };

    const totalCablesProyecto = Number((_datos && _datos.cables_proyecto_total) || 0);
    const mensajeVacio = totalCablesProyecto === 0
      ? '<div style="font-size:12.5px;color:#86868b;">El proyecto no tiene ningún cable todavía. '
        + 'Créalo primero en el mapa con la herramienta de cable y luego vuelve a este diagrama.</div>'
      : '<div style="font-size:12.5px;color:#86868b;">Hay cables en el proyecto, pero ninguno pasa por el poste '
        + 'de esta caja. Colócala sobre un poste por el que pase o termine un cable.</div>';
    const lista = cand.length
      ? cand.map(tarjeta).join('')
      : mensajeVacio;

    picker.replaceChildren(crearFragmento(`<h4 style="margin:0 0 12px;color:#1e293b;font-size:14px;">`
      + `Agregar cable de ${ladoTxt}</h4>${lista}`
      + '<div style="display:flex;justify-content:flex-end;margin-top:6px;">'
      + '<button type="button" id="diag-cable-cancel" style="padding:6px 12px;border:1px solid #ccc;'
      + 'background:white;border-radius:6px;cursor:pointer;">Cerrar</button></div>'));
    picker.style.display = 'block';

    cand.forEach((x) => {
      const nodo = document.getElementById('diag-cable-cand-' + x.cable_id);
      if (!nodo) return;
      if (x.accion !== 'dividir') {
        nodo.onclick = async () => {
          picker.style.display = 'none';
          await anclarExtremoAqui(Number(x.cable_id), x.extremo, lado);
        };
        return;
      }
      const btnSangrar = document.getElementById('sangrar-' + x.cable_id);
      if (btnSangrar) btnSangrar.onclick = async () => {
        picker.style.display = 'none';
        await sangrarCableAqui(Number(x.cable_id));
      };
      const btn = document.getElementById('aplicar-' + x.cable_id);
      if (btn) btn.onclick = async () => {
        const modo = String(leerModo(x.cable_id)).toLowerCase() === 'sangrado' ? 'sangrado' : 'corte';
        const ids = [];
        (x.fibras || []).forEach((f) => {
          const cb = document.getElementById('chk-' + f.id);
          if (cb && cb.checked) ids.push(f.id);
        });
        if (modo === 'sangrado' && !ids.length) {
          aviso('Marca al menos una fibra para sangrar (o elige CORTE)', 'error');
          return;
        }
        picker.style.display = 'none';
        await dividirCableAqui(Number(x.cable_id), { modo, fibras: ids, lado });
      };
    });
    const cancel = document.getElementById('diag-cable-cancel');
    if (cancel) cancel.onclick = () => { picker.style.display = 'none'; };
  }

  /** Modo (corte/sangrado) elegido en el selector para un cable que pasa. */
  function leerModo(cableId) {
    const marcado = (typeof document.querySelector === 'function')
      ? document.querySelector(`input[name="modo-${cableId}"]:checked`)
      : null;
    if (marcado && marcado.value) return marcado.value;
    const sel = document.getElementById('modo-' + cableId);
    return sel && sel.value ? sel.value : 'corte';
  }

  // ── Lienzo navegable (zoom + arrastre, sin barras de desplazamiento) ──────
  // El contenido vive en #diag-body y se mueve con transform: translate+scale.
  // Como el origen es 0 0, (x, y) es la esquina del contenido y k su escala.
  // No hay scroll: el viewport recorta y el usuario navega libremente.
  const VISTA_MIN = 0.25;
  const VISTA_MAX = 2.5;
  const VISTA_PASO = 1.12;     // paso de un clic de rueda / boton
  const VISTA_MARGEN = 16;     // margen minimo al encuadrar

  let _vista = { x: 0, y: 0, k: 1 };
  let _vistaTocada = false;    // true en cuanto el usuario navega a mano
  let _lienzoListo = false;
  let _arrastre = null;

  function viewport() { return document.getElementById('diag-viewport'); }

  function limitarK(k) {
    return Math.min(VISTA_MAX, Math.max(VISTA_MIN, k));
  }

  /** Refleja el estado de la vista en el DOM (transform del lienzo). */
  function aplicarVista() {
    const c = cuerpo();
    if (c && c.style) {
      c.style.transform = `translate(${_vista.x}px, ${_vista.y}px) scale(${_vista.k})`;
    }
    planificarNitidez();
  }

  // Al hacer zoom el navegador reutiliza la copia rasterizada del lienzo, y eso
  // es lo que se ve pixelado. Cuando el usuario para de navegar se fuerza un
  // repintado para que se dibuje otra vez a la escala final: texto y circulos
  // quedan nitidos en cualquier nivel de zoom.
  let _nitidezTimer = null;
  function planificarNitidez() {
    if (_nitidezTimer) clearTimeout(_nitidezTimer);
    _nitidezTimer = setTimeout(() => {
      _nitidezTimer = null;
      const c = cuerpo();
      if (!c || !c.style) return;
      const t = c.style.transform;
      c.style.transform = 'none';
      void c.offsetWidth;                 // rompe la copia rasterizada
      c.style.transform = t;
    }, 140);
  }

  /** Vista actual, para pruebas y futuras herramientas. */
  function vista() {
    return { x: _vista.x, y: _vista.y, k: _vista.k };
  }

  /**
   * Zoom manteniendo fijo el punto (px, py) de la pantalla: lo que esta bajo el
   * cursor no se mueve, que es lo que se espera en un lienzo.
   */
  function zoom(factor, px, py) {
    const nueva = limitarK(_vista.k * factor);
    if (nueva === _vista.k) return _vista.k;
    const vp = viewport();
    if (px != null && py != null && vp && typeof vp.getBoundingClientRect === 'function') {
      const caja = vp.getBoundingClientRect();
      const ox = px - caja.left;
      const oy = py - caja.top;
      _vista.x = ox - (ox - _vista.x) * (nueva / _vista.k);
      _vista.y = oy - (oy - _vista.y) * (nueva / _vista.k);
    }
    _vista.k = nueva;
    _vistaTocada = true;
    aplicarVista();
    return _vista.k;
  }

  /** Mueve el lienzo (arrastre). */
  function mover(dx, dy) {
    _vista.x += dx;
    _vista.y += dy;
    _vistaTocada = true;
    aplicarVista();
  }

  /**
   * Pone una caja del lienzo en el centro de la ventana. El zoom nunca pasa de
   * 100% (un diagrama con dos splitters se ve a tamaño normal, no deformado).
   * `margen` es el aire (en px de pantalla) que se deja alrededor.
   * `pegarAlOrigen` mantiene el margen mínimo a la izquierda/arriba cuando el
   * contenido es más grande que la ventana (encuadrar el nodo completo).
   */
  function centrarEnCaja(caja, margen, pegarAlOrigen) {
    const vp = viewport();
    if (!vp || !caja) return false;
    const vw = vp.clientWidth || 0;
    const vh = vp.clientHeight || 0;
    if (!vw || !vh || !(caja.w > 0) || !(caja.h > 0)) return false;
    const aire = margen || 0;
    _vista.k = limitarK(Math.min((vw - aire * 2) / caja.w, (vh - aire * 2) / caja.h, 1));
    const cx = (vw - caja.w * _vista.k) / 2 - caja.x * _vista.k;
    const cy = (vh - caja.h * _vista.k) / 2 - caja.y * _vista.k;
    _vista.x = pegarAlOrigen ? Math.max(VISTA_MARGEN, cx) : cx;
    _vista.y = pegarAlOrigen ? Math.max(VISTA_MARGEN, cy) : cy;
    _vistaTocada = false;
    aplicarVista();
    return true;
  }

  /** Caja de SOLO los aparatos (splitters, adaptadores), o null si no hay. */
  function cajaDeAparatos() {
    const area = areaAparatos();
    if (!area || typeof area.querySelectorAll !== 'function') return null;
    const ax = area.offsetLeft || 0;
    const ay = area.offsetTop || 0;
    let x0 = 0;
    let y0 = 0;
    let x1 = 0;
    let y1 = 0;
    let hay = false;
    Array.prototype.forEach.call(area.querySelectorAll('[data-dispositivo]'), (t) => {
      const id = Number(t.dataset ? t.dataset.dispositivo : 0);
      const p = _pos[id];
      if (!p) return;
      const m = medidaDe(t, id);
      const x = ax + p.x;
      const y = ay + p.y;
      if (!hay) { x0 = x; y0 = y; x1 = x + m.w; y1 = y + m.h; hay = true; return; }
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + m.w); y1 = Math.max(y1, y + m.h);
    });
    return hay ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }

  /**
   * Al abrir el nodo la vista se pone sobre los SPLITTERS, con zoom normal
   * (100%); solo baja de ahí si no cupieran. Así el diagrama se abre donde
   * está el trabajo y no en una esquina vacía del lienzo.
   */
  function centrarEnAparatos() {
    return centrarEnCaja(cajaDeAparatos(), 56);
  }

  /** Encuadre automático al (re)pintar: sobre los aparatos; si no hay, todo. */
  function centrarAlAbrir() {
    if (_vistaTocada) return;
    if (centrarEnAparatos()) return;
    encuadrar();
  }

  /**
   * Centra y ajusta TODO el contenido a la ventana del lienzo.
   * La caja sale del contenido real (columnas + aparatos), no del recuadro del
   * lienzo: un splitter movido a la izquierda del origen también entra.
   */
  function encuadrar() {
    centrarEnCaja(cajaDeContenido(), 0, true);
  }

  /**
   * Caja real de todo el contenido: las columnas (que van en flujo y por eso
   * las mide el propio lienzo) más las tarjetas de aparatos, que están
   * posicionadas y pueden estar en x/y negativas.
   */
  function cajaDeContenido() {
    const c = cuerpo();
    if (!c) return null;
    let x0 = 0;
    let y0 = 0;
    let x1 = 0;
    let y1 = 0;
    let hay = false;
    const sumar = (x, y, w, h) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !(w > 0) || !(h > 0)) return;
      if (!hay) { x0 = x; y0 = y; x1 = x + w; y1 = y + h; hay = true; return; }
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h);
    };

    sumar(0, 0, c.offsetWidth || c.scrollWidth || 0, c.offsetHeight || c.scrollHeight || 0);

    const area = areaAparatos();
    if (area && typeof area.querySelectorAll === 'function') {
      const ax = area.offsetLeft || 0;
      const ay = area.offsetTop || 0;
      Array.prototype.forEach.call(area.querySelectorAll('[data-dispositivo]'), (t) => {
        const id = Number(t.dataset ? t.dataset.dispositivo : 0);
        const p = _pos[id];
        if (!p) return;
        const m = medidaDe(t, id);
        sumar(ax + p.x, ay + p.y, m.w, m.h);
      });
    }
    return hay ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }

  /** Al abrir un nodo el lienzo arranca limpio (100%, arriba a la izquierda). */
  function reiniciarVista() {
    _vista = { x: 0, y: 0, k: 1 };
    _vistaTocada = false;
    _arrastre = null;
    aplicarVista();
  }

  // ── Modo eliminar (lo activa la basurita de la barra inferior) ────────────
  // Los objetos borrables del lienzo llevan data-borrar="dispositivo:12" o
  // "bandeja:7". Las reglas finas de que se puede borrar en cada fase se
  // definiran despues: aqui solo se garantiza una baja consistente.
  let _modoEliminar = false;

  function enModoEliminar() { return _modoEliminar; }

  /** Activa o desactiva el modo eliminar (y su aviso en el lienzo). */
  function modoEliminar(activar) {
    _modoEliminar = !!activar;
    const vp = viewport();
    if (vp && vp.classList) vp.classList.toggle('modo-eliminar', _modoEliminar);
    const etiqueta = document.getElementById('diag-modo');
    if (etiqueta && etiqueta.style) etiqueta.style.display = _modoEliminar ? 'flex' : 'none';
    if (_modoEliminar) {
      _sel = null;
      aviso('Modo eliminar: haz clic en el objeto que quieras borrar', 'warning');
    }
  }

  /** data-borrar="tipo:id" → ruta de la API y como nombrarlo. */
  const BAJAS = {
    dispositivo: {
      ruta: (elem, id) => `/api/elementos/${elem}/dispositivos/${id}`,
      que: 'el dispositivo',
      hecho: 'Dispositivo eliminado',
    },
    bandeja: {
      ruta: (elem, id) => `/api/elementos/${elem}/bandejas/${id}`,
      que: 'la bandeja',
      hecho: 'Bandeja eliminada',
    },
    // Una FIBRA (cable) no es un aparato del nodo: su baja aquí es quitarla de
    // este nodo (desanclar sus hilos), no mandar el id del cable al endpoint de
    // dispositivos — eso devolvía "El dispositivo #N no esta en el elemento #M".
    cable: {
      ruta: (elem, id) => `/api/elementos/${elem}/cables/${id}`,
      que: 'la fibra',
      hecho: 'Fibra quitada del nodo',
    },
  };

  async function borrarObjeto(clave) {
    const partes = String(clave || '').split(':');
    const tipo = (partes[0] || '').toLowerCase();
    const id = parseInt(partes[1], 10);
    const baja = BAJAS[tipo];
    if (!baja || !id) {
      aviso('Ese objeto todavia no se puede eliminar desde el diagrama', 'info');
      return;
    }
    if (typeof confirm === 'function' && !confirm(`¿Eliminar ${baja.que} #${id} de este nodo?`)) return;
    try {
      const res = await fetch(apiUrl(baja.ruta(_boxId, id)), { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        aviso(err.detail || `No se pudo eliminar ${baja.que}`, 'error');
        return;
      }
      modoEliminar(false);
      await cargar();
      encuadrar();
      marcarCambio();   // hubo un cambio real: el disquete queda encendido
      aviso(baja.hecho || 'Objeto eliminado', 'success');
    } catch (e) {
      console.error('[diagrama] error al eliminar:', e);
      aviso('Error de red al eliminar', 'error');
    }
  }

  /** En modo eliminar, el clic manda el objeto marcado con data-borrar. */
  function alClicEliminar(e) {
    if (!_modoEliminar) return;
    const objetivo = (e && e.target && typeof e.target.closest === 'function')
      ? e.target.closest('[data-borrar]')
      : null;
    if (!objetivo) return;
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    if (typeof e.preventDefault === 'function') e.preventDefault();
    borrarObjeto(objetivo.getAttribute('data-borrar'));
  }

  /** Si se arrastro el lienzo, el clic siguiente no debe seleccionar un puerto. */
  function tragarClic(e) {
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    if (typeof e.preventDefault === 'function') e.preventDefault();
  }

  // ── Sitio de los aparatos: lo guardado o la rejilla automática ────────────
  // El orden del lienzo NO es topología: vive en `ftth_diagrama_posiciones` y
  // solo decide dónde se pinta cada splitter/adaptador dentro del diagrama.

  function areaAparatos() { return document.getElementById('diag-area-dispositivos'); }

  /** Número utilizable, o null si el valor no es un número. */
  function aNumero(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /** Medida real de una tarjeta; si aún no es medible, se estima. */
  function medidaDe(el, id) {
    const w = el && el.offsetWidth ? el.offsetWidth : 0;
    const h = el && el.offsetHeight ? el.offsetHeight : 0;
    if (w && h) _medidas[id] = { w, h };
    return _medidas[id] || { w: NODO_ANCHO, h: NODO_ALTO };
  }

  /**
   * Sitio de cada aparato dentro del área:
   *   1º lo que el usuario acaba de mover (aún sin guardar),
   *   2º lo que vino guardado del backend (x/y),
   *   3º la rejilla de AREA_COLUMNAS para los que nunca se han movido.
   * Con dos columnas el segundo splitter nace AL LADO del primero: apilados en
   * vertical era justo lo que había que evitar.
   */
  function calcularSitios(dispositivos) {
    const previo = _pos;
    _pos = {};
    dispositivos.forEach((dev) => {
      const id = Number(dev.id);
      if (previo[id]) { _pos[id] = previo[id]; return; }
      const gx = aNumero(dev.x);
      const gy = aNumero(dev.y);
      if (gx !== null && gy !== null) _pos[id] = { x: gx, y: gy };
    });

    let col = 0;
    let x = AREA_MARGEN;
    let y = AREA_MARGEN;
    let altoFila = 0;
    dispositivos.forEach((dev) => {
      const id = Number(dev.id);
      if (_pos[id]) return;
      if (col >= AREA_COLUMNAS) { col = 0; x = AREA_MARGEN; y += altoFila + NODO_SEP; altoFila = 0; }
      const m = _medidas[id] || { w: NODO_ANCHO, h: NODO_ALTO };
      _pos[id] = { x, y };
      x = x + m.w + NODO_SEP;
      if (m.h > altoFila) altoFila = m.h;
      col += 1;
    });
    return _pos;
  }

  /** Coloca una tarjeta en su sitio (px del lienzo, antes del zoom). */
  function colocarTarjeta(el, x, y) {
    if (!el || !el.style) return;
    el.style.position = 'absolute';
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
  }

  /**
   * Tras pintar: mide cada tarjeta, la coloca en su sitio y dimensiona el área
   * para que quepa todo. El área es la que da tamaño al lienzo, así que
   * arrastrar hacia la derecha o hacia abajo lo agranda y nada queda cortado.
   */
  function acomodar() {
    const area = areaAparatos();
    if (!area || typeof area.querySelectorAll !== 'function') return;
    const tarjetas = area.querySelectorAll('[data-dispositivo]');
    let maxX = AREA_ANCHO_MIN - AREA_MARGEN;
    let maxY = AREA_ALTO_MIN - AREA_MARGEN;
    Array.prototype.forEach.call(tarjetas, (t) => {
      const id = Number(t.dataset ? t.dataset.dispositivo : 0);
      const p = _pos[id] || { x: AREA_MARGEN, y: AREA_MARGEN };
      const m = medidaDe(t, id);
      colocarTarjeta(t, p.x, p.y);
      maxX = Math.max(maxX, p.x + m.w);
      maxY = Math.max(maxY, p.y + m.h);
    });
    if (area.style) {
      area.style.width = `${Math.round(maxX + AREA_MARGEN)}px`;
      area.style.height = `${Math.round(maxY + AREA_MARGEN)}px`;
    }
    if (window.FTTHFusiones && typeof window.FTTHFusiones.renderFusions === 'function') {
      window.FTTHFusiones.renderFusions();
    }
  }

  /** Marca el disquete mientras haya aparatos movidos sin guardar. */
  function marcarPendiente(activo) {
    const b = document.getElementById('diag-btn-save');
    if (b && b.classList) b.classList.toggle('diag-identity-btn--pendiente', !!activo);
    // El tooltip del boton se pinta con attr(data-tooltip) desde el CSS.
    if (b && typeof b.setAttribute === 'function') {
      b.setAttribute('data-tooltip', activo
        ? 'Hay cambios sin guardar: pulsa para guardar el diagrama'
        : 'Guardar diagrama');
    }
    const nota = document.getElementById('diag-pendiente');
    if (nota && nota.style) nota.style.display = activo ? 'inline' : 'none';
  }

  /**
   * Marca el diagrama como "por guardar". Cualquier cambio real —mover un
   * aparato, agregarlo o eliminarlo— enciende el disquete, para que se pueda
   * guardar sin dudar de si falta algo.
   */
  function marcarCambio(motivo) {
    const primera = !_posSucias;
    _posSucias = true;
    marcarPendiente(true);
    if (motivo && primera) aviso(`${motivo}: pulsa el disquete para guardar el diagrama`, 'info');
  }

  /**
   * Coloca un aparato en (x, y) del lienzo y deja el diagrama por guardar.
   * x/y pueden ser negativas: el lienzo es libre y no hay recuadro que valga.
   */
  function moverAparato(id, x, y) {
    const idNum = Number(id);
    if (!idNum) return;
    const tope = (v) => Math.max(-POSICION_MAX, Math.min(POSICION_MAX, Math.round(v)));
    _pos[idNum] = { x: tope(x), y: tope(y) };
    acomodar();
    marcarCambio('Aparato movido');
  }

  // ── Arrastrar un aparato dentro del lienzo (agarre de la tarjeta) ─────────
  let _mueble = null;   // { id, el, x0, y0, px, py, movido }

  /**
   * Un clic con el botón izquierdo sobre CUALQUIER parte de la tarjeta de un
   * aparato empieza a moverlo. Antes solo valía la barrita de agarre, así que
   * agarrar la tarjeta por su cuerpo arrastraba el LIENZO (parecía que el
   * splitter navegaba el diagrama). Un clic sin movimiento sigue seleccionando
   * el puerto de siempre.
   */
  function alPresionarAparato(e) {
    if (!e || (e.button !== undefined && e.button !== 0 && e.button !== 1)) return;
    const objetivo = (e.target && typeof e.target.closest === 'function')
      ? e.target.closest('[data-dispositivo]') : null;
    if (!objetivo) return;
    const agarre = (e.target && typeof e.target.closest === 'function')
      ? e.target.closest('[data-mover]') : null;
    const id = Number(objetivo.dataset ? objetivo.dataset.dispositivo
      : (agarre ? agarre.getAttribute('data-mover') : NaN));
    if (!id) return;
    const p = _pos[id] || { x: AREA_MARGEN, y: AREA_MARGEN };
    _mueble = {
      id, el: objetivo, x0: e.clientX, y0: e.clientY, px: p.x, py: p.y, movido: false,
      vx0: _vista.x, vy0: _vista.y,   // la vista al empezar (si hay zoom en medio)
    };
    // Que el lienzo NO se pane: el aparato se mueve dentro del diagrama, no navega.
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (objetivo.classList) objetivo.classList.add('diag-nodo-dispositivo--moviendo');
    // Mientras se arrastra, el lienzo va por encima de las barras: la tarjeta
    // nunca se ve cortada por el hueco entre la barra y el lienzo.
    const lienzo = cuerpo();
    if (lienzo && lienzo.classList) lienzo.classList.add('diag-body--arrastrando');
  }

  function alMoverPuntero(e) {
    if (!_mueble) return;
    const k = _vista.k || 1;          // el lienzo puede estar escalado
    // El aparato sigue al PUNTERO. La vista NO se toca: al arrastrar un aparato
    // el diagrama se queda quieto (para ver más espacio se aleja con la rueda).
    const dx = (e.clientX - _mueble.x0 + (_mueble.vx0 - _vista.x)) / k;
    const dy = (e.clientY - _mueble.y0 + (_mueble.vy0 - _vista.y)) / k;
    // Umbral de 2 px: un clic en el agarre no mueve nada.
    if (!_mueble.movido && Math.abs(dx) + Math.abs(dy) < 2) return;
    _mueble.movido = true;
    moverAparato(_mueble.id, _mueble.px + dx, _mueble.py + dy);
  }

  function alSoltarPuntero() {
    if (!_mueble) return;
    const el = _mueble.el;
    const movido = _mueble.movido;
    _mueble = null;
    if (el && el.classList) el.classList.remove('diag-nodo-dispositivo--moviendo');
    const lienzo = cuerpo();
    if (lienzo && lienzo.classList) lienzo.classList.remove('diag-body--arrastrando');
    // Tras arrastrar, el clic siguiente se traga (no selecciona un puerto).
    if (movido) document.addEventListener('click', tragarClic, { capture: true, once: true });
  }

  /** Vista de las posiciones actuales (para pruebas y herramientas). */
  function posiciones() {
    const copia = {};
    Object.keys(_pos).forEach((id) => { copia[id] = { x: _pos[id].x, y: _pos[id].y }; });
    return copia;
  }

  /** Guarda el orden del lienzo (el disquete de la barra de identidad). */
  async function guardar() {
    if (!_boxId) return false;
    const carga = {
      posiciones: Object.keys(_pos).map((id) => ({
        dispositivo_id: Number(id),
        x: Math.round(_pos[id].x),
        y: Math.round(_pos[id].y),
      })),
    };
    try {
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/diagrama/posiciones`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(carga),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        aviso(err.detail || 'No se pudo guardar el diagrama', 'error');
        return false;
      }
      if (window.FTTHFusiones && typeof window.FTTHFusiones.obtenerFusiones === 'function') {
        const fus = window.FTTHFusiones.obtenerFusiones();
        await fetch(apiUrl(`/api/elementos/${_boxId}/empalmes/fusiones`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fusiones: fus }),
        }).catch((e) => console.warn('[diagrama] no se pudieron guardar las fusiones:', e));
      }
      _posSucias = false;
      marcarPendiente(false);
      aviso('Diagrama guardado correctamente', 'success');
      return true;
    } catch (e) {
      console.error('[diagrama] error al guardar:', e);
      aviso('Error de red al guardar el diagrama', 'error');
      return false;
    }
  }

  /** Vuelve a la rejilla automática (borra el orden guardado del nodo). */
  async function restablecer() {
    if (!_boxId) return false;
    try {
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/diagrama/posiciones`), { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        aviso(err.detail || 'No se pudo restablecer el orden', 'error');
        return false;
      }
      _pos = {};
      _posSucias = false;
      marcarPendiente(false);
      await cargar();
      aviso('Orden del diagrama restablecido', 'success');
      return true;
    } catch (e) {
      console.error('[diagrama] error al restablecer:', e);
      aviso('Error de red al restablecer el orden', 'error');
      return false;
    }
  }



  /** Engancha rueda, arrastre, doble clic y botones del lienzo (una sola vez). */
  function engancharLienzo() {
    if (_lienzoListo) return;
    const vp = viewport();
    if (!vp || typeof vp.addEventListener !== 'function') return;

    // Rueda del raton = acercar / alejar sobre el puntero
    vp.addEventListener('wheel', (e) => {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      zoom(e.deltaY < 0 ? VISTA_PASO : 1 / VISTA_PASO, e.clientX, e.clientY);
    }, { passive: false });

    // Arrastrar (boton izquierdo o central) = mover el lienzo
    vp.addEventListener('mousedown', (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      _arrastre = { x: e.clientX, y: e.clientY, movido: false };
    });

    document.addEventListener('mousemove', (e) => {
      if (!_arrastre) return;
      const dx = e.clientX - _arrastre.x;
      const dy = e.clientY - _arrastre.y;
      // Umbral de 4 px: un clic normal (seleccionar un puerto) no panea.
      if (!_arrastre.movido && Math.abs(dx) + Math.abs(dy) < 4) return;
      _arrastre.movido = true;
      _arrastre.x = e.clientX;
      _arrastre.y = e.clientY;
      mover(dx, dy);
    });

    document.addEventListener('mouseup', () => {
      if (_arrastre && _arrastre.movido) {
        document.addEventListener('click', tragarClic, { capture: true, once: true });
      }
      _arrastre = null;
    });

    // Doble clic en zona vacia = encuadrar todo
    vp.addEventListener('dblclick', (e) => {
      const objetivo = e && e.target;
      if (objetivo === vp || (objetivo && objetivo.id === 'diag-body')) encuadrar();
    });

    const bAcercar = document.getElementById('diag-zoom-in');
    if (bAcercar) bAcercar.addEventListener('click', () => zoom(VISTA_PASO));
    const bAlejar = document.getElementById('diag-zoom-out');
    if (bAlejar) bAlejar.addEventListener('click', () => zoom(1 / VISTA_PASO));
    const bEncuadrar = document.getElementById('diag-zoom-fit');
    if (bEncuadrar) bEncuadrar.addEventListener('click', encuadrar);

    // El zoom y el encuadre se hacen con el raton: rueda, arrastre y doble clic.
    // No hay barra de botones sobre el lienzo.
    _lienzoListo = true;
  }

  /**
   * Arrastre de las TARJETAS de aparatos (una sola vez).
   * El oyente va en #diag-body, que no se reemplaza: sigue valiendo después de
   * cada repintado. Al presionar una tarjeta se corta la propagación, así que
   * el gesto mueve el aparato y NUNCA navega el lienzo.
   */
  let _aparatosListos = false;

  function engancharAparatos() {
    if (_aparatosListos) return;
    const c = cuerpo();
    if (!c || typeof c.addEventListener !== 'function') return;
    c.addEventListener('mousedown', alPresionarAparato);
    document.addEventListener('mousemove', alMoverPuntero);
    document.addEventListener('mouseup', alSoltarPuntero);
    _aparatosListos = true;
  }

  // ── Ventana del diagrama: maximizar y redimensionar ───────────────────────
  // Como una ventana de Windows: botón de pantalla completa y esquina para
  // arrastrar el tamaño. El tamaño elegido se recuerda para la próxima vez.

  function tarjeta() {
    return (document.querySelector) ? document.querySelector('#ftth-diagrama-modal .app-card') : null;
  }

  /** Pantalla completa (96% de la ventana) o vuelta al tamaño anterior. */
  function pantallaCompleta(activar) {
    const card = tarjeta();
    if (!card || !card.classList) return false;
    const on = (activar === undefined) ? !card.classList.contains('app-card--max') : !!activar;
    card.classList.toggle('app-card--max', on);
    if (on && card.style) {          // maximizado manda: se limpia el tamaño a mano
      card.style.width = '';
      card.style.height = '';
      card.style.maxWidth = '';
      card.style.maxHeight = '';
    }
    const btn = document.getElementById('diag-btn-full');
    if (btn && btn.setAttribute) {
      btn.setAttribute('data-tooltip', on ? 'Restaurar tamaño' : 'Pantalla completa');
    }
    if (btn && typeof btn.querySelector === 'function') {
      const icono = btn.querySelector('i');
      if (icono && icono.classList) {
        icono.classList.toggle('fa-expand', !on);
        icono.classList.toggle('fa-compress', on);
      }
    }
    guardarPanel();
    enfocarSiLibre();
    return on;
  }

  /** Da al panel un tamaño a mano (px), acotado a la ventana del navegador. */
  function tamanoPanel(ancho, alto) {
    const card = tarjeta();
    if (!card || !card.style) return false;
    const maxW = Math.max(PANEL_MIN_W, (window.innerWidth || 1280) - 24);
    const maxH = Math.max(PANEL_MIN_H, (window.innerHeight || 800) - 24);
    const w = Math.min(maxW, Math.max(PANEL_MIN_W, Math.round(ancho)));
    const h = Math.min(maxH, Math.max(PANEL_MIN_H, Math.round(alto)));
    if (card.classList) card.classList.remove('app-card--max');
    card.style.width = `${w}px`;
    card.style.height = `${h}px`;
    card.style.maxWidth = 'none';    // el tamaño elegido manda sobre el 94vw / 88vh
    card.style.maxHeight = 'none';
    guardarPanel();
    return true;
  }

  /** Recuerda el tamaño (y si estaba maximizado) para la próxima apertura. */
  function guardarPanel() {
    const card = tarjeta();
    if (!card) return;
    try {
      if (!window.localStorage) return;
      const datos = {
        max: !!(card.classList && card.classList.contains('app-card--max')),
        w: card.style && card.style.width ? parseInt(card.style.width, 10) : 0,
        h: card.style && card.style.height ? parseInt(card.style.height, 10) : 0,
      };
      window.localStorage.setItem(PANEL_CLAVE, JSON.stringify(datos));
    } catch (e) { /* sin almacenamiento disponible: no pasa nada */ }
  }

  /** Aplica el tamaño recordado, si lo hay. */
  function restaurarPanel() {
    let datos = null;
    try {
      if (window.localStorage) datos = JSON.parse(window.localStorage.getItem(PANEL_CLAVE) || 'null');
    } catch (e) { datos = null; }
    if (!datos) return;
    if (datos.max) pantallaCompleta(true);
    else if (datos.w && datos.h) tamanoPanel(datos.w, datos.h);
  }

  /** Tras cambiar el tamaño: reencuadra solo si el usuario no movió la vista. */
  function enfocarSiLibre() {
    acomodar();
    if (!_vistaTocada) centrarAlAbrir();
  }

  /** Arrastre de la esquina inferior derecha para agrandar/achicar el panel. */
  function alPresionarEsquina(e) {
    const card = tarjeta();
    if (!card || typeof card.getBoundingClientRect !== 'function') return;
    const r = card.getBoundingClientRect();
    _redimensionando = { x0: e.clientX, y0: e.clientY, w: r.width, h: r.height };
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    if (typeof e.preventDefault === 'function') e.preventDefault();
  }

  function alMoverEsquina(e) {
    if (!_redimensionando) return;
    tamanoPanel(_redimensionando.w + (e.clientX - _redimensionando.x0),
                _redimensionando.h + (e.clientY - _redimensionando.y0));
  }

  function alSoltarEsquina() {
    if (!_redimensionando) return;
    _redimensionando = null;
    enfocarSiLibre();
  }

  /** Engancha los mandos de la ventana del diagrama (una sola vez). */
  function engancharPanel() {
    const btn = document.getElementById('diag-btn-full');
    if (btn && typeof btn.addEventListener === 'function') {
      btn.addEventListener('click', () => pantallaCompleta());
    }
    const esquina = document.getElementById('diag-resize');
    if (esquina && typeof esquina.addEventListener === 'function') {
      esquina.addEventListener('mousedown', alPresionarEsquina);
      document.addEventListener('mousemove', alMoverEsquina);
      document.addEventListener('mouseup', alSoltarEsquina);
    }
  }

  document.addEventListener('click', (e) => {
    const objetivo = e.target && typeof e.target.closest === 'function' ? e.target : null;
    if (!objetivo) return;
    const cable = objetivo.closest('[data-diag-cable-id]');
    if (cable) {
      e.preventDefault();
      const cableId = Number(cable.getAttribute('data-diag-cable-id'));
      if (Number.isFinite(cableId) && typeof window.showPropertiesModalById === 'function') {
        window.showPropertiesModalById(cableId);
      }
      return;
    }
    if (objetivo.closest('[data-diag-picker-close]')) {
      const picker = document.getElementById('diag-splitter-picker');
      if (picker) picker.style.display = 'none';
    }
  });

  function bindChrome() {
    if (_uiLista) return;
    const m = modal();
    if (!m) return;
    const btnCerrar = document.getElementById('diag-btn-close');
    if (btnCerrar) btnCerrar.addEventListener('click', cerrar);
    const btnRecargar = document.getElementById('diag-btn-reload');
    if (btnRecargar) btnRecargar.addEventListener('click', () => cargar());
    // Cerrar solo con boton X o Escape (permanece abierto al hacer clic en mapa o lienzo)
    // m.addEventListener('click', (e) => { if (e.target === m) cerrar(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !m.classList.contains('hidden')) cerrar();
    });

    // Nueva UI del Diagrama
    const buttons = document.querySelectorAll('.sidebar-btn');
    const drawer = document.getElementById('sidebarDrawer');
    const panels = document.querySelectorAll('.drawer-content');
    let activePanelId = null;

    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetPanel = btn.getAttribute('data-panel');
        if (!targetPanel) return; // Ignore if no panel (e.g. close button)
        if (activePanelId === targetPanel) {
          drawer.classList.remove('open');
          btn.classList.remove('active');
          activePanelId = null;
          return;
        }
        buttons.forEach(b => b.classList.remove('active'));
        panels.forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(targetPanel).classList.add('active');
        drawer.classList.add('open');
        activePanelId = targetPanel;
      });
    });

    const modeBtn = document.getElementById('modeBtn');
    const modeDropdown = document.getElementById('modeDropdown');
    const modeLabel = document.getElementById('modeLabel');

    if (modeBtn && modeDropdown && modeLabel) {
      modeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        modeDropdown.classList.toggle('open');
        modeBtn.classList.toggle('open');
      });

      document.querySelectorAll('.mode-option').forEach(opt => {
        opt.addEventListener('click', () => {
          document.querySelectorAll('.mode-option').forEach(o => o.classList.remove('selected'));
          opt.classList.add('selected');
          modeLabel.textContent = opt.getAttribute('data-mode');
          modeDropdown.classList.remove('open');
          modeBtn.classList.remove('open');
        });
      });

      document.addEventListener('click', () => {
        modeDropdown.classList.remove('open');
        modeBtn.classList.remove('open');
      });
    }

    const btnOtdrLeft = document.getElementById('otdrLeft');
    if (btnOtdrLeft && !btnOtdrLeft.__bound) {
      btnOtdrLeft.__bound = true;
      btnOtdrLeft.onclick = () => triggerOtdrDiagrama('left');
    }
    const btnOtdrRight = document.getElementById('otdrRight');
    if (btnOtdrRight && !btnOtdrRight.__bound) {
      btnOtdrRight.__bound = true;
      btnOtdrRight.onclick = () => triggerOtdrDiagrama('right');
    }

    const workspace = document.getElementById('diagramWorkspace');
    ['illuminateLeft', 'illuminateRight'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn && workspace) {
        btn.addEventListener('click', () => {
          const isActive = btn.classList.contains('active');
          document.getElementById('illuminateLeft').classList.remove('active', 'illuminate');
          document.getElementById('illuminateRight').classList.remove('active', 'illuminate');
          document.getElementById('illuminateLeft').classList.add('illuminate');
          document.getElementById('illuminateRight').classList.add('illuminate');
          if (!isActive) {
            btn.classList.add('active');
            workspace.classList.add('illuminating');
          } else {
            workspace.classList.remove('illuminating');
          }
        });
      }
    });

    
    // Toolbars Logic
    const btnAddSplitter = document.querySelector('.bottom-toolbar button[data-tooltip="Agregar splitter"]');
    if (btnAddSplitter) {
      btnAddSplitter.addEventListener('click', () => {
        mostrarModalAgregarSplitter();
      });
    }

    const btnAddSwitch = document.querySelector('.bottom-toolbar button[data-tooltip="Agregar switch"]');
    if (btnAddSwitch) {
      btnAddSwitch.addEventListener('click', () => {
        mostrarModalAgregarSplitter('switch');
      });
    }

    const btnAddFusion = document.querySelector('.bottom-toolbar button[data-tooltip="Agregar fusión"]');
    if (btnAddFusion) {
      btnAddFusion.addEventListener('click', () => {
        aviso('Modo Fusión: Arrastra desde el círculo terminal de cualquier hilo hacia otro hilo o puerto de splitter para crear una fusión', 'info');
      });
    }

    const btnAddOdf = document.querySelector('.bottom-toolbar button[data-tooltip="Agregar ODF"]');
    if (btnAddOdf) {
      btnAddOdf.addEventListener('click', () => {
        mostrarModalAgregarSplitter('odf');
      });
    }

    // Los dos botones de cable de la barra inferior: abren el selector de los
    // cables que el backend detecta en el poste de esta caja, por lado.
    const btnCableIn = document.querySelector('.bottom-toolbar button[data-tooltip="Agregar cable de entrada"]');
    if (btnCableIn) {
      btnCableIn.addEventListener('click', () => mostrarModalAgregarCable('entrada'));
    }
    const btnCableOut = document.querySelector('.bottom-toolbar button[data-tooltip="Agregar cable de salida"]');
    if (btnCableOut) {
      btnCableOut.addEventListener('click', () => mostrarModalAgregarCable('salida'));
    }

    const btnDelete = document.querySelector('.bottom-toolbar button[data-tooltip="Eliminar elemento"]');
    if (btnDelete) {
      // La basurita activa el MODO ELIMINAR: con el activo, el clic sobre un
      // objeto del lienzo lo borra (con confirmacion). El boton queda marcado.
      btnDelete.addEventListener('click', () => {
        modoEliminar(!_modoEliminar);
        if (btnDelete.classList) btnDelete.classList.toggle('active', _modoEliminar);
      });
    }
    
    // Botón Cortar conexión / fusión de la barra inferior
    const btnCut = document.querySelector('.bottom-toolbar button[data-tooltip="Cortar elemento/spliter/fusion"]');
    if (btnCut) {
      btnCut.addEventListener('click', () => {
        if (window.FTTHFusiones && typeof window.FTTHFusiones.toggleModoCortar === 'function') {
          const activo = window.FTTHFusiones.toggleModoCortar();
          btnCut.classList.toggle('active', activo);
          if (activo) {
            aviso('Modo cortar activo: haz clic sobre cualquier línea de fusión para cortarla', 'warning');
          } else {
            aviso('Modo cortar desactivado', 'info');
          }
        } else {
          aviso('Haz clic derecho sobre cualquier línea de fusión para cortarla', 'info');
        }
      });
    }

    // ── Close sidebar when clicking on the empty workspace canvas ──
    const ws = document.getElementById('diagramWorkspace');
    if (ws) {
      ws.addEventListener('click', (e) => {
        // Only close if clicking on the workspace itself (not on toolbars or children)
        if (e.target === ws || e.target.classList.contains('diag-body-container') ||
            e.target.id === 'diag-viewport' || e.target.id === 'diag-body'
            || e.target.id === 'diag-sub' || e.target.id === 'diag-pie') {
          const dr = document.getElementById('sidebarDrawer');
          if (dr && dr.classList.contains('open')) {
            dr.classList.remove('open');
            document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
          }
        }
      });
    }

    // ── Back to map button ──
    const btnBack = document.getElementById('diag-btn-back');
    if (btnBack) btnBack.addEventListener('click', cerrar);

    // ── Save button (disquete): guarda el orden del lienzo ──
    const btnSave = document.getElementById('diag-btn-save');
    if (btnSave) btnSave.addEventListener('click', () => { guardar(); });

    engancharLienzo();
    engancharAparatos();
    engancharPanel();

    // Modo eliminar: el clic en un objeto con data-borrar lo elimina. El oyente
    // va en captura y sobre #diag-body (que no se reemplaza), asi que sigue
    // funcionando despues de cada repintado.
    const cuerpoActual = cuerpo();
    if (cuerpoActual && typeof cuerpoActual.addEventListener === 'function') {
      cuerpoActual.addEventListener('click', alClicEliminar, true);
    }
    const btnSalirModo = document.getElementById('diag-modo-salir');
    if (btnSalirModo) btnSalirModo.addEventListener('click', () => modoEliminar(false));

    _uiLista = true;
  }

  // ── Aparatos que se pueden añadir al nodo ────────────────────────────────
  // Todo lo que se cree en "Tipos de objetos" con estas categorías se puede
  // instalar en el diagrama: no solo el splitter.
  const CATEGORIAS_APARATO = ['splitter', 'fusion', 'switch', 'adaptador', 'wdm', 'pigtail', 'odf'];
  const ETIQUETA_APARATO = {
    splitter: 'Splitter', fusion: 'Fusión', switch: 'Switch', adaptador: 'Adaptador',
    wdm: 'WDM', pigtail: 'Pigtail', odf: 'ODF',
  };

  function etiquetaAparato(categoria) {
    return ETIQUETA_APARATO[categoria] || categoria;
  }

  /** Sufijo de la opción del tipo. El splitter muestra su división para elegir a sabiendas. */
  function sufijoTipo(categoria, t) {
    if (categoria !== 'splitter') return '';
    const division = divisionDeTipo(t);
    return division ? ` - ${division}` : ' - SIN DIVISION (edítala en Tipos)';
  }

  async function tiposDeAparato(categoria) {
    try {
      const tipos = await window.FTTHTipos.getTipos(categoria);
      return Array.isArray(tipos) ? tipos : [];
    } catch (e) {
      console.warn('No se pudieron leer los tipos de', categoria, e);
      return [];
    }
  }

  async function mostrarModalAgregarSplitter(categoria = 'splitter') {
    if (!window.FTTHTipos) return;
    try {
      const cat = CATEGORIAS_APARATO.includes(categoria) ? categoria : 'splitter';
      const etiqueta = etiquetaAparato(cat);
      const tipos = await tiposDeAparato(cat);
      if (!tipos || !tipos.length) {
        aviso(`No hay plantillas de ${etiqueta}. Crea una en el panel primero.`, 'error');
        if (window.FTTHTipos && window.FTTHTipos.openModal) window.FTTHTipos.openModal(cat);
        return;
      }
      
      // Selector de categoría (splitter, fusión, switch…) + selector de plantilla
      const opcionesCat = CATEGORIAS_APARATO
        .map(c => `<option value="${c}"${c === cat ? ' selected' : ''}>${escapeHtml(etiquetaAparato(c))}</option>`)
        .join('');
      let selectHtml = `<select id="diag-select-categoria" title="Tipo de aparato" style="width:100%; padding: 8px; margin-bottom: 8px; border-radius: 4px; border: 1px solid #ccc;">${opcionesCat}</select>`;
      selectHtml += `<select id="diag-select-splitter" style="width:100%; padding: 8px; margin-bottom: 10px; border-radius: 4px; border: 1px solid #ccc;">`;
      tipos.forEach(t => {
        // La opción muestra la división: así se elige a sabiendas y se ve si a la
        // plantilla le falta (con eso el backend no podría materializarla).
        const sufijo = sufijoTipo(cat, t);
        selectHtml += `<option value="${t.id}">${escapeHtml(t.nombre_id + sufijo)}</option>`;
      });
      selectHtml += `</select>`;
      
      let picker = document.getElementById('diag-splitter-picker');
      if (!picker) {
        picker = document.createElement('div');
        picker.id = 'diag-splitter-picker';
        picker.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:white; padding:20px; box-shadow:0 10px 30px rgba(0,0,0,0.5); z-index:120000; border-radius:8px; width:300px; font-family: Inter, sans-serif;';
        // z-index 120000: el modal del diagrama usa 99999 inline, así que con el
        // 9999 anterior este selector quedaba DETRAS del overlay; el clic en
        // "Anadir" lo capturaba el overlay, que ademas cierra el diagrama.
        picker.addEventListener('click', (e) => e.stopPropagation());
        picker.addEventListener('mousedown', (e) => e.stopPropagation());
        document.body.appendChild(picker);
      }
      
      picker.replaceChildren(crearFragmento(`
        <h4 style="margin-top:0; margin-bottom:15px; color:#1e293b;">Añadir ${escapeHtml(etiqueta)} al Nodo</h4>
        ${selectHtml}
        <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:15px;">
          <button type="button" class="btn-secondary" data-diag-picker-close="1" style="padding: 6px 12px; border: 1px solid #ccc; background: white; border-radius: 4px; cursor: pointer;">Cancelar</button>
          <button type="button" class="btn-primary" id="btn-diag-confirm-splitter" style="padding: 6px 12px; background: #1d68bd; color: white; border: none; border-radius: 4px; cursor: pointer;">Añadir</button>
        </div>
      `));
      picker.style.display = 'block';

      // Cambiar de categoría (splitter → fusión → switch…) reabre el selector
      const selCat = document.getElementById('diag-select-categoria');
      if (selCat) {
        selCat.onchange = () => {
          const nueva = selCat.value;
          picker.style.display = 'none';
          mostrarModalAgregarSplitter(nueva);
        };
      }
      
      document.getElementById('btn-diag-confirm-splitter').onclick = async () => {
        const sel = document.getElementById('diag-select-splitter');
        const tipoId = sel.value;
        picker.style.display = 'none';
        if (!tipoId) {
          aviso(`Elige el tipo de ${etiqueta.toLowerCase()} para poder añadirlo`, 'error');
          return;
        }
        
        try {
          const res = await fetch(apiUrl(`/api/elementos/${_boxId}/dispositivos`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tipo: cat, tipo_id: Number(tipoId) })
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            aviso(err.detail || `Error al añadir el ${etiqueta.toLowerCase()}`, 'error');
            return;
          }
          // Refrescar ANTES de avisar: si el toast fallara, el diagrama ya esta pintado.
          await cargar();
          encuadrar();   // el aparato nuevo entra en pantalla aunque estes navegando
          marcarCambio();   // hubo un cambio real: el disquete queda encendido
          aviso(`${etiqueta} añadido correctamente`, 'success');
        } catch(e) {
          aviso('Error de red al añadir el aparato', 'error');
        }
      };
      
    } catch(e) {
      console.warn("Error cargando tipos de splitter", e);
    }
  }

  /* ---- HERRAMIENTA OTDR DEL DIAGRAMA LOGICO ---- */
  function triggerOtdrDiagrama(dir, cableId) {
    const nodoId = _boxId;
    if (!nodoId) {
      aviso('No hay ningún nodo abierto para ejecutar el análisis OTDR.', 'aviso');
      return;
    }
    const isLeft = (dir === 'left' || dir === 'L');
    const dirNorm = isLeft ? 'left' : 'right';

    let listaCables = [];
    if (_datos && Array.isArray(_datos.hilos)) {
      const mapC = new Map();
      _datos.hilos.forEach(h => {
        if (!mapC.has(h.cable_id)) {
          mapC.set(h.cable_id, {
            id: h.cable_id,
            nombre: h.cable || ('Cable #' + h.cable_id),
            lado: h.lado || 'entrada'
          });
        }
      });
      listaCables = Array.from(mapC.values());
    }
    if (window.FTTHMapa && typeof window.FTTHMapa.obtenerCablesDeNodo === 'function') {
      const mc = window.FTTHMapa.obtenerCablesDeNodo(nodoId);
      mc.forEach(c => {
        if (!listaCables.some(x => x.id === c.id)) {
          listaCables.push({
            id: c.id,
            nombre: c.nombre || ('Cable #' + c.id),
            lado: c.lado || 'entrada'
          });
        }
      });
    }

    if (!listaCables.length) {
      aviso('Este nodo no tiene cables de fibra conectados.', 'aviso');
      return;
    }

    let preId = cableId ? Number(cableId) : null;
    if (!preId && listaCables.length) {
      const ladoPref = isLeft ? 'entrada' : 'salida';
      const cableLado = listaCables.find(c => String(c.lado).toLowerCase() === ladoPref);
      preId = cableLado ? cableLado.id : listaCables[0].id;
    }

    const prevModal = document.getElementById('oz-diag-otdr-dialog');
    if (prevModal) prevModal.remove();

    const cablesOpts = listaCables.map(c => {
      const isSel = preId && c.id === preId;
      return '<option value="' + c.id + '" ' + (isSel ? 'selected' : '') + '>' + escapeHtml(c.nombre) + ' [Lado ' + (c.lado || 'entrada') + ']</option>';
    }).join('');

    const dlg = document.createElement('div');
    dlg.id = 'oz-diag-otdr-dialog';
    dlg.style.cssText = 'position:fixed; inset:0; z-index:100050; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.65); backdrop-filter:blur(2px);';
    dlg.replaceChildren(crearFragmento(`
      <div style="background:#ffffff; border:1px solid #cbd5e1; box-shadow:0 20px 25px -5px rgba(0,0,0,0.3); width:90%; max-width:540px; border-radius:0; overflow:hidden; font-family:Inter,system-ui,sans-serif;">
        <div style="background:#09192d; color:#ffffff; padding:10px 14px; display:flex; align-items:center; justify-content:space-between; border-bottom:2px solid #0085c8;">
          <div style="font-weight:800; font-size:12px; display:flex; align-items:center; gap:8px; text-transform:uppercase; letter-spacing:0.5px;">
            <svg viewBox="0 0 28 24" width="18" height="15" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <rect x="1.5" y="2" width="25" height="20" stroke-width="1.8"/>
              <polyline points="5,5 5,18 23,18" stroke-width="1.1" opacity="0.5"/>
              <path d="${isLeft ? 'M13 6H7M7 6L9.5 4M7 6L9.5 8' : 'M7 6h6M13 6l-2.5-2M13 6l-2.5 2'}" stroke-width="1.6"/>
            </svg>
            <span>OTDR — ${isLeft ? 'Sentido Izquierda (Hacia Origen/OLT)' : 'Sentido Derecha (Hacia Clientes/Red)'}</span>
          </div>
          <button type="button" id="oz-diag-otdr-close" style="background:none; border:none; color:#94a3b8; font-size:16px; cursor:pointer; line-height:1; font-weight:700;">✕</button>
        </div>
        <div style="padding:14px;">
          <div style="background:#fef2f2; border:1px solid #fecaca; padding:10px 12px; margin-bottom:12px; border-radius:0;">
            <div style="font-size:11.5px; color:#991b1b; font-weight:700; margin-bottom:3px;">
              Localizador Geográfico de Fallas en Red Óptica (OTDR)
            </div>
            <div style="font-size:11px; color:#7f1d1d;">
              Ingresa los metros de distancia medidos desde el nodo para proyectar con precisión el punto sobre el cable en el mapa exterior.
            </div>
          </div>

          <div style="margin-bottom:12px;">
            <label style="display:block; font-size:11px; font-weight:700; color:#334155; margin-bottom:4px;">1. Selecciona el Cable:</label>
            <select id="oz-diag-otdr-sel" style="width:100%; padding:7px 10px; font-size:12px; border:1px solid #cbd5e1; border-radius:0; background:#ffffff; font-weight:600; color:#0f172a;">
              ${cablesOpts}
            </select>
          </div>

          <div style="margin-bottom:12px;">
            <label style="display:block; font-size:11px; font-weight:700; color:#334155; margin-bottom:4px;">2. Distancia OTDR (metros):</label>
            <input type="number" id="oz-diag-otdr-dist" placeholder="Ej: 350" min="0" step="1" style="width:100%; padding:7px 10px; font-size:13px; border:1px solid #cbd5e1; border-radius:0; background:#ffffff; font-weight:800; color:#0f172a; box-sizing:border-box;">
          </div>

          <div id="oz-diag-otdr-prev" style="background:#f0f9ff; border:1px solid #bae6fd; padding:8px 10px; font-size:11px; color:#0369a1; border-radius:0; margin-bottom:14px;">
            💡 Ingresa la distancia en metros para calcular el vano y poste más cercano.
          </div>

          <div style="display:flex; justify-content:flex-end; gap:8px;">
            <button type="button" id="oz-diag-otdr-cancel" style="padding:6px 14px; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:11px; font-weight:700; cursor:pointer; border-radius:0; text-transform:uppercase;">Cancelar</button>
            <button type="button" id="oz-diag-otdr-submit" style="padding:6px 16px; background:#dc2626; color:#ffffff; border:none; font-size:11px; font-weight:800; cursor:pointer; border-radius:0; text-transform:uppercase; display:inline-flex; align-items:center; gap:6px; box-shadow:0 1px 3px rgba(0,0,0,0.2);">
              🎯 Localizar en Mapa
            </button>
          </div>
        </div>
      </div>
    `));

    document.body.appendChild(dlg);

    const sel = dlg.querySelector('#oz-diag-otdr-sel');
    const inp = dlg.querySelector('#oz-diag-otdr-dist');
    const prev = dlg.querySelector('#oz-diag-otdr-prev');
    const btnClose = dlg.querySelector('#oz-diag-otdr-close');
    const btnCancel = dlg.querySelector('#oz-diag-otdr-cancel');
    const btnSubmit = dlg.querySelector('#oz-diag-otdr-submit');

    const closeDlg = () => dlg.remove();
    btnClose.onclick = closeDlg;
    btnCancel.onclick = closeDlg;

    const updatePreview = () => {
      if (!prev) return;
      const cId = parseInt(sel?.value, 10);
      const d = parseFloat(inp?.value);
      if (!cId || isNaN(d) || d <= 0) {
        prev.textContent = '💡 Ingresa la distancia en metros para calcular el vano y poste más cercano.';
        return;
      }
      if (window.FTTHMapa && typeof window.FTTHMapa.calcularEventoOTDR === 'function') {
        const calc = window.FTTHMapa.calcularEventoOTDR(cId, d, nodoId, dirNorm);
        if (calc) {
          const vano = calc.postePrev ? ('Cerca de Poste #' + calc.postePrev.numero) : 'Sobre el tendido del cable';
          const negrita = document.createElement('b');
          negrita.textContent = 'Punto a ' + d.toFixed(1) + ' m';
          prev.replaceChildren('📍 ', negrita, ' (Total cable: ' + calc.totalM.toFixed(1) + ' m) · ' + vano + ' · Pérdida est.: -' + calc.atenuacionEstimadaDb + ' dB');
        }
      }
    };

    inp.addEventListener('input', updatePreview);
    sel.addEventListener('change', updatePreview);

    btnSubmit.onclick = () => {
      const cId = parseInt(sel?.value, 10);
      const dist = parseFloat(inp?.value);
      if (!cId || isNaN(dist) || dist <= 0) {
        aviso('Ingresa una distancia válida en metros.', 'error');
        return;
      }
      closeDlg();
      cerrar();
      if (window.FTTHMapa && typeof window.FTTHMapa.localizarEventoOTDR === 'function') {
        window.FTTHMapa.localizarEventoOTDR(cId, dist, nodoId, dirNorm);
      }
    };

    inp.focus();
  }



  return {
    abrir, cerrar, esNodo, mostrarModalAgregarSplitter,
    mostrarModalAgregarCable, candidatosDeLado,
    CATEGORIAS_APARATO, etiquetaAparato,
    zoom, encuadrar, vista, mover,
    modoEliminar, enModoEliminar, borrarObjeto,
    // Orden del lienzo: mover aparatos, guardar (disquete) y restablecer
    posiciones, moverAparato, guardar, restablecer, acomodar,
    // Enfoque del lienzo: centrar en los aparatos con zoom normal
    centrarAparatos: centrarEnAparatos,
    // Ventana del diagrama: maximizar y tamaño a mano
    pantallaCompleta, tamanoPanel,
    boxId: () => _boxId,
    sangrarCableAqui,
    triggerOtdr: triggerOtdrDiagrama,
  };
})();

window.FTTHDiagrama = FTTHDiagrama;



