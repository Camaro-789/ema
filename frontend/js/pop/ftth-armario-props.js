/**
 * FTTHArmarioPropsModal — Panel de Propiedades de Armario / POP
 * Adaptado fielmente al estilo visual de caja, manga y poste (Apple Minimal).
 * Dimensiones fijas y estables: no cambia de tamaño al navegar entre pestañas.
 * Drag & drop fluido desde la cabecera.
 */
const FTTHArmarioPropsModal = (() => {
  let _armarioId = null;
  let _armarioData = null;
  let _catalogoTipos = [];
  let _catalogoEtiquetas = [];
  let _etiquetasSeleccionadas = [];
  let _overlayEl = null;
  let _windowEl = null;
  let _openedTimestamp = 0;
  let _mouseDownOnOverlay = false;

  function parseInstProps(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return {};
    }
  }

  function esc(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function apiUrl(path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    const origin = window.location.origin;
    if (origin && origin !== 'null' && !origin.includes('file://')) {
      return origin + (path.startsWith('/') ? path : '/' + path);
    }
    return 'http://127.0.0.1:8000' + (path.startsWith('/') ? path : '/' + path);
  }

  function asegurarEstilos() {
    if (document.querySelector('link[data-armario-props-css]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'css/armario-props.css?v=' + Date.now();
    link.dataset.armarioPropsCss = '1';
    document.head.appendChild(link);
  }

  function crearModalDOM() {
    if (_overlayEl) return;
    asegurarEstilos();

    _overlayEl = document.createElement('div');
    _overlayEl.className = 'pop-prop-overlay hidden';
    _overlayEl.id = 'popPropArmarioOverlay';

    _overlayEl.innerHTML = `
      <div class="pop-prop-window" id="popPropArmarioWindow">
        <!-- Cabecera Apple Minimalista -->
        <div class="prop-header" id="popPropArmarioHeader">
          <div class="prop-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <rect x="4" y="2" width="16" height="20" rx="2"></rect>
              <line x1="8" y1="6" x2="16" y2="6"></line>
              <line x1="8" y1="12" x2="16" y2="12"></line>
              <line x1="8" y1="18" x2="16" y2="18"></line>
              <circle cx="6" cy="6" r="0.8" fill="currentColor"></circle>
              <circle cx="6" cy="12" r="0.8" fill="currentColor"></circle>
              <circle cx="6" cy="18" r="0.8" fill="currentColor"></circle>
            </svg>
          </div>
          <h1 id="pop-prop-title-text">CO_1</h1>
          <div id="pop-prop-header-badge" class="prop-status">Implantado</div>
          <div class="prop-spacer"></div>
          <button type="button" class="prop-btn" id="pop-prop-btn-save" title="Guardar cambios">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
            Guardar
          </button>
          <button type="button" class="prop-btn" id="pop-prop-btn-close">Cerrar</button>
        </div>

        <!-- Pestañas de navegación -->
        <nav class="prop-tabs" id="pop-prop-tabs">
          <button class="prop-tab-button active" data-pop-tab="info" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
            Información
          </button>
          <button class="prop-tab-button" data-pop-tab="history" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            Historial <span class="prop-count" id="pop-history-count">1</span>
          </button>
          <button class="prop-tab-button" data-pop-tab="photos" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
            Fotos <span class="prop-count" id="pop-photos-count">0</span>
          </button>
          <div class="prop-indicator" id="pop-prop-indicator"></div>
        </nav>

        <!-- Escenario de contenido (altura fija, scroll interior) -->
        <div class="prop-stage" id="popPropArmarioStage">
          <!-- PÁGINA 1: INFORMACIÓN -->
          <section id="pop-tab-page-info" class="prop-page current">
            <div class="prop-grid">
              <!-- Nombre -->
              <div class="prop-field">
                <label>Nombre</label>
                <input type="text" id="pop-prop-name" placeholder="Ej. CO_1, Central Office...">
              </div>

              <!-- Tipo -->
              <div class="prop-field">
                <label>Tipo</label>
                <select id="pop-prop-tipo"></select>
              </div>

              <!-- Tipo de Hub -->
              <div class="prop-field">
                <label>Tipo de Hub</label>
                <select id="pop-prop-tipo-hub">
                  <option value="OLT HUB">OLT HUB</option>
                  <option value="OLT DE AREA">OLT DE AREA</option>
                  <option value="PRIMARIO">PRIMARIO</option>
                </select>
              </div>

              <!-- Compartida -->
              <div class="prop-field">
                <label>Compartida</label>
                <label class="prop-checkbox-label">
                  <input type="checkbox" id="pop-prop-compartida">
                  <span>Estructura compartida</span>
                </label>
              </div>

              <!-- Etiquetas -->
              <div class="prop-field prop-full">
                <label>Etiquetas</label>
                <div class="prop-tags-container" id="pop-prop-tags-selected">
                  <span class="prop-tag-empty">Sin etiquetas asignadas</span>
                </div>
                <div style="display:flex; gap:8px; width:100%;">
                  <select id="pop-prop-tags-select" style="flex:1;">
                    <option value="">+ Seleccionar etiqueta existente...</option>
                  </select>
                  <button type="button" id="pop-prop-btn-nueva-tag" class="prop-band-btn" style="background:#0284c7; border-color:#0284c7; color:#fff; border-radius:6px; padding:5px 12px; font-size:11.5px; cursor:pointer;" title="Crear etiqueta con cualquier nombre">
                    + Nueva
                  </button>
                </div>

                <!-- Formulario inline crear etiqueta -->
                <div id="pop-prop-tag-create-box" class="prop-tag-create-box">
                  <div style="display:flex; gap:8px; align-items:center;">
                    <input type="text" id="pop-prop-new-tag-name" placeholder="Nombre de etiqueta..." style="flex:1; height:30px; font-size:12px; padding:4px 8px; border:1px solid #cbd5e1; border-radius:6px; background:#fff;">
                    <input type="color" id="pop-prop-new-tag-color" value="#0284c7" title="Color de la etiqueta" style="width:34px; height:30px; padding:1px; cursor:pointer; border:1px solid #cbd5e1; border-radius:6px; background:#fff;">
                  </div>
                  <div style="display:flex; justify-content:flex-end; gap:6px;">
                    <button type="button" id="pop-prop-btn-tag-cancel" class="prop-btn" style="padding:4px 10px; font-size:11px;">Cancelar</button>
                    <button type="button" id="pop-prop-btn-tag-save" class="prop-btn" style="padding:4px 12px; font-size:11px; background:#10b981; border-color:#10b981; color:#fff; font-weight:600;">Crear y agregar</button>
                  </div>
                </div>
              </div>

              <!-- Estado de implantación -->
              <div class="prop-field prop-full">
                <label>Estado de implantación</label>
                <div class="prop-radios">
                  <label class="prop-radio-label">
                    <input type="radio" name="pop-prop-estado" value="en_proyecto"> En proyecto
                  </label>
                  <label class="prop-radio-label">
                    <input type="radio" name="pop-prop-estado" value="no_implantado"> No implantado
                  </label>
                  <label class="prop-radio-label">
                    <input type="radio" name="pop-prop-estado" value="implantado"> Implantado
                  </label>
                  <label class="prop-radio-label">
                    <input type="radio" name="pop-prop-estado" value="certificado"> Certificado
                  </label>
                </div>
              </div>

              <!-- Dirección -->
              <div class="prop-field prop-full">
                <label>Dirección</label>
                <div style="display:flex; gap:8px; align-items:center;">
                  <input type="text" id="pop-prop-direccion" placeholder="Calle, Av, Sector..." style="flex:1;">
                  <button type="button" class="prop-band-btn" id="pop-prop-btn-pin" style="color:var(--prop-ink); border-color:var(--prop-line); background:#fff;" title="Ver en Google Maps">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                    Maps
                  </button>
                </div>
              </div>

              <!-- Coordenadas (banda oscura estilo caja/poste) -->
              <div class="prop-coord-band prop-full">
                <div class="prop-label">Coordenadas</div>
                <div class="prop-coord-row">
                  <div class="prop-coord-value" id="pop-prop-coord-text">-</div>
                  <button class="prop-band-btn" id="pop-prop-btn-copy-coords" type="button">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    <span id="pop-prop-copy-label">Copiar</span>
                  </button>
                  <button class="prop-band-btn" id="pop-prop-btn-maps-coords" type="button">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                    Maps
                  </button>
                </div>
              </div>

              <!-- Observaciones -->
              <div class="prop-field prop-full">
                <label>Observaciones</label>
                <textarea id="pop-prop-observaciones" class="prop-remarcado" placeholder="Detalles técnicos, notas de acceso o precauciones del armario..."></textarea>
              </div>
            </div>
          </section>

          <!-- PÁGINA 2: HISTORIAL -->
          <section id="pop-tab-page-history" class="prop-page">
            <ul class="prop-timeline" id="pop-timeline-list">
              <li class="prop-timeline-item">
                <div class="prop-timeline-dot"></div>
                <div>
                  <div class="prop-timeline-title">Armario registrado en el sistema</div>
                  <div class="prop-timeline-meta" id="pop-hist-date-1">Infraestructura inicial POP / Central Office</div>
                </div>
              </li>
              <li class="prop-timeline-item">
                <div class="prop-timeline-dot"></div>
                <div>
                  <div class="prop-timeline-title">Sincronización de gabinetes y tarjetas OLT</div>
                  <div class="prop-timeline-meta">Matriz de conexiones y puertos actualizada</div>
                </div>
              </li>
              <li class="prop-timeline-item">
                <div class="prop-timeline-dot"></div>
                <div>
                  <div class="prop-timeline-title">Última inspección de nodo</div>
                  <div class="prop-timeline-meta" id="pop-hist-date-2">Estado verificado y certificado</div>
                </div>
              </li>
            </ul>
          </section>

          <!-- PÁGINA 3: FOTOS -->
          <section id="pop-tab-page-photos" class="prop-page">
            <div class="prop-photo-grid" id="pop-photos-grid">
              <div class="prop-photo add" id="pop-photo-add-btn" title="Añadir fotografía">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                <span>Subir foto</span>
              </div>
              <div class="prop-photo">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                <span>Rack Principal</span>
              </div>
              <div class="prop-photo">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                <span>Entrada de Cables</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    `;

    document.body.appendChild(_overlayEl);
    _windowEl = document.getElementById('popPropArmarioWindow');

    _overlayEl.addEventListener('mousedown', (e) => {
      _mouseDownOnOverlay = (e.target === _overlayEl);
    });

    _overlayEl.addEventListener('click', (e) => {
      // Evitar que el clic que abrió la ventana cierre el modal inmediatamente
      if (Date.now() - _openedTimestamp < 350) return;
      if (e.target === _overlayEl && _mouseDownOnOverlay) {
        cerrar();
      }
      _mouseDownOnOverlay = false;
    });

    _enlazarEventosVentana();
    _enlazarPestanas();
  }

  function _enlazarPestanas() {
    const tabs = _windowEl.querySelectorAll('.prop-tab-button');
    const indicator = _windowEl.querySelector('#pop-prop-indicator');
    const pages = _windowEl.querySelectorAll('.prop-page');

    function updateIndicator(btn) {
      if (!indicator || !btn) return;
      const tabRect = btn.getBoundingClientRect();
      const navRect = btn.parentElement.getBoundingClientRect();
      const left = tabRect.left - navRect.left;
      indicator.style.width = tabRect.width + 'px';
      indicator.style.transform = `translateX(${left}px)`;
    }

    tabs.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-pop-tab');
        tabs.forEach(t => t.classList.remove('active'));
        btn.classList.add('active');
        updateIndicator(btn);

        pages.forEach(p => {
          if (p.id === `pop-tab-page-${targetId}`) {
            p.classList.add('current');
          } else {
            p.classList.remove('current');
          }
        });
        // IMPORTANTE: Dimensiones fijas, sin cambios bruscos de altura
      });
    });

    const activeBtn = _windowEl.querySelector('.prop-tab-button.active');
    if (activeBtn) setTimeout(() => updateIndicator(activeBtn), 50);
  }

  function _actualizarBadgeEstado(estado) {
    const badge = document.getElementById('pop-prop-header-badge');
    if (!badge) return;
    const mapa = {
      'implantado': 'Implantado',
      'en_proyecto': 'En proyecto',
      'no_implantado': 'No implantado',
      'certificado': 'Certificado'
    };
    badge.textContent = mapa[estado] || 'Implantado';
  }

  function _enlazarEventosVentana() {
    const header = document.getElementById('popPropArmarioHeader');
    const btnClose = document.getElementById('pop-prop-btn-close');
    const btnSave = document.getElementById('pop-prop-btn-save');

    // Cerrar
    btnClose?.addEventListener('click', cerrar);

    // Guardar
    btnSave?.addEventListener('click', () => guardar(false));

    // Radios de estado actualizan badge de cabecera
    const radios = document.querySelectorAll('input[name="pop-prop-estado"]');
    radios.forEach(r => {
      r.addEventListener('change', () => {
        if (r.checked) _actualizarBadgeEstado(r.value);
      });
    });

    // Copiar coordenadas
    const btnCopy = document.getElementById('pop-prop-btn-copy-coords');
    btnCopy?.addEventListener('click', () => {
      const coordText = document.getElementById('pop-prop-coord-text')?.textContent;
      if (!coordText || coordText === '-') return;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(coordText);
      } else {
        window.prompt('Copiar coordenadas:', coordText);
      }
      const label = document.getElementById('pop-prop-copy-label');
      if (label) {
        label.textContent = '¡Copiado!';
        btnCopy.classList.add('copied');
        setTimeout(() => {
          label.textContent = 'Copiar';
          btnCopy.classList.remove('copied');
        }, 1500);
      }
    });

    // Abrir en Maps (desde banda y desde botón de dirección)
    const abrirMaps = () => {
      const coordText = document.getElementById('pop-prop-coord-text')?.textContent;
      if (coordText && coordText !== '-') {
        window.open(`https://www.google.com/maps?q=${encodeURIComponent(coordText)}`, '_blank');
        return;
      }
      const dir = document.getElementById('pop-prop-direccion')?.value;
      if (dir) {
        window.open(`https://www.google.com/maps?search=${encodeURIComponent(dir)}`, '_blank');
      }
    };

    document.getElementById('pop-prop-btn-pin')?.addEventListener('click', abrirMaps);
    document.getElementById('pop-prop-btn-maps-coords')?.addEventListener('click', abrirMaps);

    // Eventos de etiquetas
    const tagsContainer = document.getElementById('pop-prop-tags-selected');
    tagsContainer?.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-tag]');
      if (removeBtn) {
        const tag = removeBtn.getAttribute('data-remove-tag');
        _etiquetasSeleccionadas = _etiquetasSeleccionadas.filter(t => t !== tag);
        _renderEtiquetasUI();
      }
    });

    const selectorTags = document.getElementById('pop-prop-tags-select');
    selectorTags?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val && !_etiquetasSeleccionadas.includes(val)) {
        _etiquetasSeleccionadas.push(val);
        _renderEtiquetasUI();
      }
    });

    const btnNuevaTag = document.getElementById('pop-prop-btn-nueva-tag');
    const boxCreate = document.getElementById('pop-prop-tag-create-box');
    const inputTagName = document.getElementById('pop-prop-new-tag-name');
    const inputTagColor = document.getElementById('pop-prop-new-tag-color');
    const btnCancelTag = document.getElementById('pop-prop-btn-tag-cancel');
    const btnSaveTag = document.getElementById('pop-prop-btn-tag-save');

    btnNuevaTag?.addEventListener('click', () => {
      if (boxCreate) {
        const isHidden = boxCreate.style.display === 'none' || !boxCreate.style.display;
        boxCreate.style.display = isHidden ? 'flex' : 'none';
        if (isHidden && inputTagName) inputTagName.focus();
      }
    });

    btnCancelTag?.addEventListener('click', () => {
      if (boxCreate) boxCreate.style.display = 'none';
      if (inputTagName) inputTagName.value = '';
    });

    btnSaveTag?.addEventListener('click', async () => {
      const nom = (inputTagName?.value || '').trim();
      if (!nom) return;
      const col = inputTagColor?.value || '#0284c7';
      try {
        const pid = window.currentProjectId || 1;
        const res = await fetch(apiUrl('/api/etiquetas'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: nom,
            color: col,
            grupo: 'armarios',
            proyecto_id: pid
          })
        });
        if (res.ok) {
          const creada = await res.json();
          _catalogoEtiquetas.push(creada);
          if (!_etiquetasSeleccionadas.includes(creada.nombre)) {
            _etiquetasSeleccionadas.push(creada.nombre);
          }
          if (boxCreate) boxCreate.style.display = 'none';
          if (inputTagName) inputTagName.value = '';
          _renderEtiquetasUI();
          if (window.FTTHTipos && window.FTTHTipos.showToast) {
            window.FTTHTipos.showToast(`✓ Etiqueta "${nom}" creada para armarios`, 'success');
          }
        } else {
          const err = await res.json().catch(() => ({}));
          alert(err.detail || 'Error al crear la etiqueta');
        }
      } catch (e) {
        alert('Error de conexión al crear etiqueta');
      }
    });

    // Arrastre suave de la ventana desde la cabecera
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let initialLeft = 0;
    let initialTop = 0;

    header?.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || e.target.closest('input')) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = _windowEl.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;

      _windowEl.style.position = 'fixed';
      _windowEl.style.left = initialLeft + 'px';
      _windowEl.style.top = initialTop + 'px';
      _windowEl.style.transform = 'none';
      _windowEl.style.margin = '0';

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });

    function onMouseMove(e) {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const newLeft = Math.max(10, Math.min(window.innerWidth - 100, initialLeft + dx));
      const newTop = Math.max(10, Math.min(window.innerHeight - 80, initialTop + dy));
      _windowEl.style.left = newLeft + 'px';
      _windowEl.style.top = newTop + 'px';
    }

    function onMouseUp() {
      isDragging = false;
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    }
  }

  function _getColorEtiqueta(nombre) {
    const enc = _catalogoEtiquetas.find(e => (e.nombre || '').toLowerCase() === (nombre || '').toLowerCase());
    return enc ? (enc.color || '#0284c7') : '#0284c7';
  }

  function _renderEtiquetasUI() {
    const contenedor = document.getElementById('pop-prop-tags-selected');
    const selector = document.getElementById('pop-prop-tags-select');
    if (!contenedor || !selector) return;

    if (!_etiquetasSeleccionadas || _etiquetasSeleccionadas.length === 0) {
      contenedor.innerHTML = '<span class="prop-tag-empty">Sin etiquetas asignadas</span>';
    } else {
      contenedor.innerHTML = _etiquetasSeleccionadas.map(tag => {
        const color = _getColorEtiqueta(tag);
        return `<span class="prop-tag-pill" style="background:${color};" data-tag="${esc(tag)}">` +
               `<span>${esc(tag)}</span>` +
               `<span class="prop-tag-remove" title="Quitar etiqueta" data-remove-tag="${esc(tag)}">&times;</span>` +
               `</span>`;
      }).join('');
    }

    const seleccionadasSet = new Set((_etiquetasSeleccionadas || []).map(t => t.toLowerCase()));
    const disponibles = (_catalogoEtiquetas || []).filter(e => !seleccionadasSet.has((e.nombre || '').toLowerCase()));
    selector.innerHTML = '<option value="">+ Seleccionar etiqueta existente...</option>' +
      disponibles.map(e => `<option value="${esc(e.nombre)}">${esc(e.nombre)}</option>`).join('');
  }

  async function abrir(armarioId, cachedFeature = null) {
    _openedTimestamp = Date.now();
    _mouseDownOnOverlay = false;
    _armarioId = armarioId;
    if (cachedFeature) {
      _armarioData = cachedFeature;
    }
    crearModalDOM();
    if (_armarioData) {
      _rellenarFormulario();
    }

    // Centrar inicialmente
    if (_windowEl) {
      _windowEl.style.position = 'relative';
      _windowEl.style.left = '';
      _windowEl.style.top = '';
      _windowEl.style.transform = '';
      _windowEl.style.margin = '0 auto';
    }

    _overlayEl.classList.remove('hidden');

    // Cargar catálogos
    const pid = window.currentProjectId || 1;
    try {
      const [elemRes, tiposRes, etiqRes] = await Promise.all([
        fetch(apiUrl(`/api/elementos/${armarioId}`)),
        fetch(apiUrl(`/api/tipos?categoria=armario&proyecto_id=${pid}`)),
        fetch(apiUrl(`/api/etiquetas?grupo=armarios&proyecto_id=${pid}`))
      ]);

      if (elemRes.ok) {
        _armarioData = await elemRes.json();
      }
      if (tiposRes.ok) {
        _catalogoTipos = await tiposRes.json();
      }
      if (etiqRes.ok) {
        _catalogoEtiquetas = await etiqRes.json();
      }
    } catch (e) {
      console.error('[FTTHArmarioPropsModal] Error cargando datos:', e);
    }

    _rellenarFormulario();
  }

  function _rellenarFormulario() {
    if (!_armarioData) return;
    const props = _armarioData.properties || _armarioData;
    const inst = parseInstProps(props.propiedades_instancia);

    const nombre = inst.name || inst.nombre || props.nombre || props.tipo_nombre || `Armario #${_armarioId}`;
    
    // Título de la ventana
    const titleText = document.getElementById('pop-prop-title-text');
    if (titleText) titleText.textContent = nombre;

    // Nombre input
    const inputName = document.getElementById('pop-prop-name');
    if (inputName) inputName.value = nombre;

    // Tipo select
    const selTipo = document.getElementById('pop-prop-tipo');
    if (selTipo) {
      const tiposHtml = (_catalogoTipos || []).map(t => `
        <option value="${t.id}">${esc(t.nombre_id || t.nombre || `Tipo #${t.id}`)}</option>
      `).join('');
      selTipo.innerHTML = tiposHtml || `
        <option value="${props.tipo_id || 1}">Comum</option>
        <option value="2">Gabinete Exterior</option>
        <option value="3">Rack 19"</option>
      `;
      if (props.tipo_id) selTipo.value = String(props.tipo_id);
    }

    // Tipo de Hub select
    const selHub = document.getElementById('pop-prop-tipo-hub');
    if (selHub) {
      selHub.value = inst.tipo_hub || inst.nivel || 'OLT HUB';
    }

    // Etiquetas
    let tags = [];
    if (Array.isArray(inst.etiquetas)) tags = [...inst.etiquetas];
    else if (typeof inst.etiquetas === 'string' && inst.etiquetas.trim()) tags = inst.etiquetas.split(',').map(s => s.trim()).filter(Boolean);
    else if (typeof inst.etiqueta === 'string' && inst.etiqueta.trim()) tags = inst.etiqueta.split(',').map(s => s.trim()).filter(Boolean);
    _etiquetasSeleccionadas = tags;
    _renderEtiquetasUI();

    // Estado de implantación (radios) y badge
    const estado = (inst.estado_implantacion || (inst.implantado === false ? 'no_implantado' : 'implantado')).toLowerCase();
    const radio = document.querySelector(`input[name="pop-prop-estado"][value="${estado}"]`) ||
                  document.querySelector(`input[name="pop-prop-estado"][value="implantado"]`);
    if (radio) {
      radio.checked = true;
      _actualizarBadgeEstado(radio.value);
    }

    // Compartida checkbox
    const chkCompartida = document.getElementById('pop-prop-compartida');
    if (chkCompartida) {
      chkCompartida.checked = Boolean(inst.compartida);
    }

    // Dirección
    const inputDir = document.getElementById('pop-prop-direccion');
    if (inputDir) {
      inputDir.value = inst.direccion || inst.address || '';
    }

    // Coordenadas (desde geometry GeoJSON, properties, coords_json o mapa)
    let lat = props.lat != null ? props.lat : null;
    let lon = props.lon != null ? props.lon : null;

    if (_armarioData && _armarioData.geometry && Array.isArray(_armarioData.geometry.coordinates)) {
      lon = _armarioData.geometry.coordinates[0];
      lat = _armarioData.geometry.coordinates[1];
    } else if (props.coords_json && Array.isArray(props.coords_json)) {
      lon = props.coords_json[0];
      lat = props.coords_json[1];
    } else if (inst.lat != null && inst.lon != null) {
      lat = inst.lat;
      lon = inst.lon;
    }

    // Si faltan, buscar en la cache de elementos del mapa activo
    if ((lat == null || lon == null) && typeof window !== 'undefined') {
      const parentWin = window.parent || window;
      const mapaObj = parentWin.FTTHMapa || window.FTTHMapa;
      if (mapaObj && typeof mapaObj.obtenerFeature === 'function') {
        const featMap = mapaObj.obtenerFeature(_armarioId);
        if (featMap && featMap.geometry && featMap.geometry.coordinates) {
          lon = featMap.geometry.coordinates[0];
          lat = featMap.geometry.coordinates[1];
        }
      }
    }

    const coordEl = document.getElementById('pop-prop-coord-text');
    if (coordEl) {
      const numLat = parseFloat(lat);
      const numLon = parseFloat(lon);
      if (!isNaN(numLat) && !isNaN(numLon) && Number.isFinite(numLat) && Number.isFinite(numLon)) {
        coordEl.textContent = `${numLat.toFixed(6)}, ${numLon.toFixed(6)}`;
      } else {
        coordEl.textContent = '-';
      }
    }

    // Observaciones
    const txtObs = document.getElementById('pop-prop-observaciones');
    if (txtObs) {
      txtObs.value = inst.observaciones || inst.notes || props.observaciones || '';
    }
  }

  async function guardar(cerrarAlFinal = false) {
    if (!_armarioId) return;

    const nombre = (document.getElementById('pop-prop-name')?.value || '').trim() || `Armario #${_armarioId}`;
    const tipoId = Number(document.getElementById('pop-prop-tipo')?.value) || undefined;
    const tipoHub = document.getElementById('pop-prop-tipo-hub')?.value || 'OLT HUB';
    const estado = document.querySelector('input[name="pop-prop-estado"]:checked')?.value || 'implantado';
    const compartida = Boolean(document.getElementById('pop-prop-compartida')?.checked);
    const direccion = (document.getElementById('pop-prop-direccion')?.value || '').trim();
    const observaciones = (document.getElementById('pop-prop-observaciones')?.value || '').trim();

    const instPrev = parseInstProps((_armarioData?.properties?.propiedades_instancia) || (_armarioData?.propiedades_instancia) || {});
    const nuevoInst = {
      ...instPrev,
      name: nombre,
      nombre: nombre,
      tipo_hub: tipoHub,
      nivel: tipoHub,
      etiquetas: [..._etiquetasSeleccionadas],
      etiqueta: _etiquetasSeleccionadas.join(', '),
      estado_implantacion: estado,
      implantado: estado === 'implantado' || estado === 'certificado',
      compartida: compartida,
      direccion: direccion,
      observaciones: observaciones,
      notes: observaciones
    };

    const payload = {
      propiedades_instancia: nuevoInst
    };
    if (tipoId) payload.tipo_id = tipoId;

    try {
      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast('Guardando propiedades del POP...', 'info');
      }

      const res = await fetch(apiUrl(`/api/elementos/${_armarioId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Error HTTP ${res.status}`);
      }

      const actualizado = await res.json();
      _armarioData = actualizado;

      // Actualizar título en ventana emergente
      const titleText = document.getElementById('pop-prop-title-text');
      if (titleText) titleText.textContent = nombre;

      // Actualizar cabecera en el gestor POP si está abierto
      const brandInfo = document.getElementById('popBrandInfo');
      if (brandInfo) {
        brandInfo.innerHTML = `<b>POP · ${esc(nombre)}</b><small>Central Office Principal · Armario #${_armarioId}</small>`;
      }

      // Actualizar en el mapa si está disponible
      if (window.FTTHCarpetas && window.FTTHCarpetas.loadCarpetas) {
        window.FTTHCarpetas.loadCarpetas();
      }

      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast('✓ Propiedades de POP guardadas', 'success');
      }

      if (cerrarAlFinal) {
        cerrar();
      }
    } catch (e) {
      console.error('[FTTHArmarioPropsModal] Error guardando:', e);
      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast('Error guardando: ' + e.message, 'error');
      } else {
        alert('Error guardando: ' + e.message);
      }
    }
  }

  function cerrar() {
    if (_overlayEl) {
      _overlayEl.classList.add('hidden');
    }
  }

  return {
    abrir,
    cerrar,
    guardar
  };
})();

window.FTTHArmarioPropsModal = FTTHArmarioPropsModal;
