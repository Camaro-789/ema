/**
 * FTTHArmarioPropsModal — Panel Inspector de Propiedades de Armario / POP
 * Rediseñado con el estilo visual unificado de Inspector (Apple Minimal).
 * Cabecera con ceja, título, badge de estado, maximizar y cerrar; cuerpo con scroll interior;
 * pie fijo con botón de Historial de cambios a la izquierda y Cancelar/Guardar a la derecha.
 * Conexión completa de Etiquetas con backend (/api/etiquetas y PUT /api/elementos/{id}).
 * Ciclo de vida robusto: se abre y cierra infinitas veces sin trabarse ni dejar estado residual.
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
  let _isMaximized = false;
  let _prevWindowStyle = null;
  let _tagColorSeleccionado = '#0284c7';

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

  function _onKeyDownEsc(e) {
    if (e.key === 'Escape' || e.keyCode === 27) {
      cerrar();
    }
  }

  function crearModalDOM() {
    // Si ya existía un overlay previo en el DOM, removerlo para empezar con estado limpio
    const old = document.getElementById('popPropArmarioOverlay');
    if (old) old.remove();

    _overlayEl = document.createElement('div');
    _overlayEl.className = 'pop-prop-overlay';
    _overlayEl.id = 'popPropArmarioOverlay';
    _overlayEl.style.cssText = 'position:fixed; inset:0; z-index:2000000 !important; background:rgba(15,23,42,0.48); backdrop-filter: none; display:flex; align-items:center; justify-content:center;';

    _overlayEl.innerHTML = `
      <aside class="pop-prop-window" id="popPropArmarioWindow" role="dialog" style="position:relative; width:572px; max-width:95vw; height:680px; max-height:88vh; display:flex; flex-direction:column; background:#ffffff; border-radius:8px; border:1px solid #cbd5e1; box-shadow:0 25px 50px -12px rgba(15,23,42,0.28); overflow:hidden; pointer-events:auto; z-index:2000001; margin:auto;">
        
        <!-- Cabecera Inspector Navy OZMap Pro -->
        <header class="inspector-header pop-prop-header" id="popPropArmarioHeader" style="background:#09192d; color:#ffffff; border-bottom:1px solid #1e293b; border-top:none; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; cursor:grab; user-select:none; flex-shrink:0;">
          <div style="pointer-events:none;">
            <div class="inspector-eyebrow" style="font-size:10px; font-weight:700; letter-spacing:0.7px; text-transform:uppercase; color:#38bdf8; display:flex; align-items:center; gap:5px;">
              <i class="fa-solid fa-server"></i> POP / ARMARIO · PROPIEDADES
            </div>
            <div class="inspector-title" id="pop-prop-title-text" style="font-size:13.5px; font-weight:700; color:#ffffff; margin-top:1px;">Armario</div>
          </div>
          <div style="display:flex; align-items:center; gap:4px;">
            <span id="pop-prop-header-badge" style="font-size:10px; font-weight:600; padding:2px 8px; background:rgba(16,185,129,0.2); color:#6ee7b7; border:1px solid rgba(52,211,153,0.3); text-transform:uppercase;">Implantado</span>
            <button type="button" id="pop-prop-btn-expand" title="Maximizar / Reducir" style="width:28px; height:28px; background:rgba(255,255,255,0.1); border:none; font-size:11px; line-height:1; color:rgba(255,255,255,0.85); cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">
              <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
            </button>
            <button type="button" class="inspector-close" id="pop-prop-btn-close" title="Cerrar (Esc)" style="width:28px; height:28px; background:rgba(255,255,255,0.1); border:none; font-size:16px; line-height:1; color:rgba(255,255,255,0.85); cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">&times;</button>
          </div>
        </header>

        <!-- Segmented Tabs -->
        <nav class="segmented" id="pop-prop-tabs" role="tablist" style="margin:10px 14px 0 14px; display:flex; background:#f1f5f9; padding:3px; border-radius:8px; flex-shrink:0;">
          <button class="segmented-btn is-active" data-pop-tab="info" type="button" style="flex:1; padding:6px 10px; font-size:11px; font-weight:700; border:none; border-radius:6px; background:#ffffff; color:#0f172a; cursor:pointer; box-shadow:0 1px 3px rgba(0,0,0,0.08);">
            Información
          </button>
          <button class="segmented-btn" data-pop-tab="history" type="button" style="flex:1; padding:6px 10px; font-size:11px; font-weight:700; border:none; border-radius:6px; background:transparent; color:#64748b; cursor:pointer;">
            Historial (<span id="pop-history-count">1</span>)
          </button>
          <button class="segmented-btn" data-pop-tab="photos" type="button" style="flex:1; padding:6px 10px; font-size:11px; font-weight:700; border:none; border-radius:6px; background:transparent; color:#64748b; cursor:pointer;">
            Fotos (<span id="pop-photos-count">0</span>)
          </button>
        </nav>

        <!-- Cuerpo scrollable -->
        <div class="prop-stage" id="popPropArmarioStage" style="flex:1; overflow-y:auto; padding:14px; display:flex; flex-direction:column; gap:12px;">
          
          <!-- PÁGINA 1: INFORMACIÓN -->
          <section class="prop-page is-active" id="pop-page-info" style="display:flex; flex-direction:column; gap:12px;">
            
            <!-- Grupo General -->
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; display:flex; flex-direction:column; gap:10px;">
              <div style="font-size:10.5px; font-weight:800; text-transform:uppercase; color:#475569; letter-spacing:0.5px;">Identificación General</div>
              
              <div>
                <label style="display:block; font-size:10.5px; font-weight:600; color:#334155; margin-bottom:4px;">Nombre del Armario / POP *</label>
                <input type="text" id="pop-prop-name" required placeholder="Ej. CO_1" style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; font-size:11.5px; background:#fff;">
              </div>

              <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                <div>
                  <label style="display:block; font-size:10.5px; font-weight:600; color:#334155; margin-bottom:4px;">Tipo de Armario</label>
                  <select id="pop-prop-tipo" style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; font-size:11.5px; background:#fff;">
                    <option value="1">Comum</option>
                  </select>
                </div>
                <div>
                  <label style="display:block; font-size:10.5px; font-weight:600; color:#334155; margin-bottom:4px;">Tipo de Hub</label>
                  <select id="pop-prop-tipo-hub" style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; font-size:11.5px; background:#fff;">
                    <option value="OLT HUB">OLT HUB</option>
                    <option value="DISTRIBUCION">DISTRIBUCIÓN</option>
                    <option value="ACCESO">ACCESO</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Grupo Estado e Implantación -->
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; display:flex; flex-direction:column; gap:10px;">
              <div style="font-size:10.5px; font-weight:800; text-transform:uppercase; color:#475569; letter-spacing:0.5px;">Estado de Implantación</div>
              
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <label style="display:flex; align-items:center; gap:6px; font-size:11px; cursor:pointer; background:#fff; padding:6px 8px; border-radius:6px; border:1px solid #e2e8f0;">
                  <input type="radio" name="pop-prop-estado" value="implantado" checked> Implantado
                </label>
                <label style="display:flex; align-items:center; gap:6px; font-size:11px; cursor:pointer; background:#fff; padding:6px 8px; border-radius:6px; border:1px solid #e2e8f0;">
                  <input type="radio" name="pop-prop-estado" value="en_proyecto"> En proyecto
                </label>
                <label style="display:flex; align-items:center; gap:6px; font-size:11px; cursor:pointer; background:#fff; padding:6px 8px; border-radius:6px; border:1px solid #e2e8f0;">
                  <input type="radio" name="pop-prop-estado" value="no_implantado"> No implantado
                </label>
                <label style="display:flex; align-items:center; gap:6px; font-size:11px; cursor:pointer; background:#fff; padding:6px 8px; border-radius:6px; border:1px solid #e2e8f0;">
                  <input type="radio" name="pop-prop-estado" value="certificado"> Certificado
                </label>
              </div>

              <label style="display:flex; align-items:center; gap:8px; font-size:11px; cursor:pointer; margin-top:2px;">
                <input type="checkbox" id="pop-prop-compartida"> Estructura compartida con terceros
              </label>
            </div>

            <!-- Grupo Ubicación y Coordenadas -->
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; display:flex; flex-direction:column; gap:10px;">
              <div style="font-size:10.5px; font-weight:800; text-transform:uppercase; color:#475569; letter-spacing:0.5px;">Ubicación Física</div>
              
              <div>
                <label style="display:block; font-size:10.5px; font-weight:600; color:#334155; margin-bottom:4px;">Dirección / Referencia</label>
                <input type="text" id="pop-prop-direccion" placeholder="Ej. Calle Principal con Av. 2" style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; font-size:11.5px; background:#fff;">
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #e2e8f0; padding:8px 10px; border-radius:6px;">
                <div>
                  <div style="font-size:9.5px; font-weight:700; color:#64748b; text-transform:uppercase;">Coordenadas GPS</div>
                  <div id="pop-prop-coord-text" style="font-size:11.5px; font-weight:700; color:#0f172a; font-family:monospace;">-</div>
                </div>
                <div style="display:flex; gap:6px;">
                  <button type="button" id="pop-prop-btn-copy-coords" class="btn sm" style="display:inline-flex; align-items:center; gap:4px; font-size:10px; padding:4px 8px;">
                    <i class="fa-solid fa-copy"></i> <span id="pop-prop-copy-label">Copiar</span>
                  </button>
                  <button type="button" id="pop-prop-btn-maps-coords" class="btn sm" style="display:inline-flex; align-items:center; gap:4px; font-size:10px; padding:4px 8px;">
                    <i class="fa-solid fa-map-location-dot"></i> Maps
                  </button>
                </div>
              </div>
            </div>

            <!-- Grupo Etiquetas (Conectado con Backend) -->
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; display:flex; flex-direction:column; gap:8px;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <div style="font-size:10.5px; font-weight:800; text-transform:uppercase; color:#475569; letter-spacing:0.5px;">Etiquetas Asignadas</div>
                <button type="button" id="pop-prop-btn-toggle-new-tag" style="background:none; border:none; color:#0284c7; font-size:11px; font-weight:700; cursor:pointer; display:flex; align-items:center; gap:4px;">
                  <i class="fa-solid fa-plus"></i> Nueva Etiqueta
                </button>
              </div>

              <div id="pop-prop-tags-selected" style="display:flex; flex-wrap:wrap; gap:5px; min-height:26px; padding:4px; background:#fff; border:1px solid #e2e8f0; border-radius:6px;"></div>

              <div style="display:flex; gap:6px; align-items:center;">
                <select id="pop-prop-tags-select" style="flex:1; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:6px; padding:5px 8px; font-size:11px; background:#fff;">
                  <option value="">+ Seleccionar etiqueta existente...</option>
                </select>
              </div>

              <!-- Bloque Crear Nueva Etiqueta Inline -->
              <div id="pop-prop-new-tag-box" style="display:none; flex-direction:column; gap:8px; background:#f1f5f9; border:1px dashed #cbd5e1; border-radius:6px; padding:10px; margin-top:4px;">
                <div style="font-size:10px; font-weight:700; color:#334155; text-transform:uppercase;">Crear nueva etiqueta en catálogo</div>
                <div style="display:flex; gap:6px;">
                  <input type="text" id="pop-prop-new-tag-name" placeholder="Nombre de etiqueta..." style="flex:1; border:1px solid #cbd5e1; border-radius:6px; padding:5px 8px; font-size:11px; background:#fff;">
                </div>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span style="font-size:10px; color:#64748b; font-weight:600;">Color:</span>
                  <div id="pop-prop-color-dots" style="display:flex; gap:4px; align-items:center;">
                    <span data-color="#0284c7" style="width:18px; height:18px; border-radius:50%; background:#0284c7; cursor:pointer; display:inline-block; border:2px solid #0f172a;" title="Azul"></span>
                    <span data-color="#10b981" style="width:18px; height:18px; border-radius:50%; background:#10b981; cursor:pointer; display:inline-block; border:2px solid transparent;" title="Esmeralda"></span>
                    <span data-color="#f59e0b" style="width:18px; height:18px; border-radius:50%; background:#f59e0b; cursor:pointer; display:inline-block; border:2px solid transparent;" title="Ámbar"></span>
                    <span data-color="#ef4444" style="width:18px; height:18px; border-radius:50%; background:#ef4444; cursor:pointer; display:inline-block; border:2px solid transparent;" title="Rojo"></span>
                    <span data-color="#8b5cf6" style="width:18px; height:18px; border-radius:50%; background:#8b5cf6; cursor:pointer; display:inline-block; border:2px solid transparent;" title="Púrpura"></span>
                    <span data-color="#ec4899" style="width:18px; height:18px; border-radius:50%; background:#ec4899; cursor:pointer; display:inline-block; border:2px solid transparent;" title="Rosa"></span>
                    <span data-color="#64748b" style="width:18px; height:18px; border-radius:50%; background:#64748b; cursor:pointer; display:inline-block; border:2px solid transparent;" title="Gris"></span>
                  </div>
                  <input type="color" id="pop-prop-new-tag-color-picker" value="#0284c7" style="width:22px; height:22px; border:none; padding:0; background:none; cursor:pointer;" title="Personalizado">
                </div>
                <div style="display:flex; justify-content:flex-end; gap:6px; margin-top:2px;">
                  <button type="button" id="pop-prop-btn-cancel-new-tag" class="btn sm" style="font-size:10px; padding:3px 8px;">Cancelar</button>
                  <button type="button" id="pop-prop-btn-save-new-tag" class="btn sm dark" style="font-size:10px; padding:3px 12px; font-weight:700;">Crear y Asignar</button>
                </div>
              </div>

            </div>

            <!-- Observaciones -->
            <div>
              <label style="display:block; font-size:10.5px; font-weight:600; color:#334155; margin-bottom:4px;">Observaciones y Notas</label>
              <textarea id="pop-prop-observaciones" rows="3" placeholder="Añadir notas operativas..." style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; font-size:11.5px; background:#fff; resize:vertical;"></textarea>
            </div>

          </section>

          <!-- PÁGINA 2: HISTORIAL -->
          <section class="prop-page" id="pop-page-history" style="display:none; flex-direction:column; gap:10px;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px;">
              <div style="font-size:12px; font-weight:700; color:#0f172a;">Historial de Modificaciones</div>
              <div style="font-size:11px; color:#64748b; margin-top:4px;">Registro de versiones y auditoría del armario.</div>
              <div style="margin-top:12px; border-left:2px solid #0284c7; padding-left:10px; display:flex; flex-direction:column; gap:2px;">
                <span style="font-size:10px; font-weight:700; color:#0284c7;">CREACIÓN INICIAL</span>
                <span style="font-size:11px; color:#1e293b;">Armario creado y sincronizado en Map OLT</span>
                <span style="font-size:9.5px; color:#94a3b8;">Sistema automático</span>
              </div>
            </div>
          </section>

          <!-- PÁGINA 3: FOTOS -->
          <section class="prop-page" id="pop-page-photos" style="display:none; flex-direction:column; gap:10px;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px;">
              <div style="font-size:12px; font-weight:700; color:#0f172a;">Fotografías del Armario</div>
              <div style="font-size:11px; color:#64748b; margin-top:4px;">Adjuntos y fotos de campo.</div>
              <div style="margin-top:12px; border:2px dashed #cbd5e1; border-radius:6px; padding:20px; text-align:center; cursor:pointer;" onclick="document.getElementById('pop-prop-file-photo').click()">
                <input type="file" id="pop-prop-file-photo" style="display:none" accept="image/*" multiple>
                <i class="fa-solid fa-cloud-arrow-up" style="font-size:22px; color:#64748b; margin-bottom:4px;"></i>
                <div style="font-size:11px; font-weight:600; color:#334155;">Haz clic para subir fotos</div>
              </div>
            </div>
          </section>

        </div>

        <!-- Footer fijo con Historial a la izquierda y Guardar a la derecha -->
        <footer class="inspector-footer" style="padding:10px 14px; background:#f8fafc; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-shrink:0;">
          <button type="button" id="pop-prop-btn-history-bottom" style="display:inline-flex; align-items:center; gap:6px; padding:7px 12px; font-size:11px; font-weight:600; color:#334155; background:#ffffff; border:1px solid #cbd5e1; border-radius:6px; cursor:pointer;">
            <i class="fa-solid fa-clock-rotate-left"></i> Historial de cambios
          </button>
          <div style="display:flex; gap:8px;">
            <button type="button" id="pop-prop-btn-cancel-bottom" class="btn" style="padding:7px 14px; font-size:11px;">
              Cancelar
            </button>
            <button type="button" id="pop-prop-btn-save" class="btn dark" style="padding:7px 18px; font-size:11px; font-weight:700;">
              Guardar Cambios
            </button>
          </div>
        </footer>

      </aside>
    `;

    document.body.appendChild(_overlayEl);
    _windowEl = document.getElementById('popPropArmarioWindow');

    _enlazarEventosVentana();
    _enlazarPestanas();
    _enlazarEventosEtiquetas();

    document.removeEventListener('keydown', _onKeyDownEsc);
    document.addEventListener('keydown', _onKeyDownEsc);
  }

  function _enlazarPestanas() {
    if (!_overlayEl) return;
    const tabs = _overlayEl.querySelectorAll('#pop-prop-tabs button');
    const pages = {
      info: document.getElementById('pop-page-info'),
      history: document.getElementById('pop-page-history'),
      photos: document.getElementById('pop-page-photos')
    };

    tabs.forEach(tab => {
      tab.onclick = () => {
        const key = tab.dataset.popTab;
        tabs.forEach(t => {
          const isActive = t === tab;
          t.classList.toggle('is-active', isActive);
          t.style.background = isActive ? '#ffffff' : 'transparent';
          t.style.color = isActive ? '#0f172a' : '#64748b';
          t.style.boxShadow = isActive ? '0 1px 3px rgba(0,0,0,0.08)' : 'none';
        });
        Object.entries(pages).forEach(([k, page]) => {
          if (page) page.style.display = (k === key) ? 'flex' : 'none';
        });
      };
    });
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
    const btnCancelBottom = document.getElementById('pop-prop-btn-cancel-bottom');
    const btnSave = document.getElementById('pop-prop-btn-save');
    const btnExpand = document.getElementById('pop-prop-btn-expand');
    const btnHistoryBottom = document.getElementById('pop-prop-btn-history-bottom');

    btnClose?.addEventListener('click', cerrar);
    btnCancelBottom?.addEventListener('click', cerrar);
    btnSave?.addEventListener('click', () => guardar(true));

    btnHistoryBottom?.addEventListener('click', () => {
      const tabHistory = _overlayEl.querySelector('#pop-prop-tabs [data-pop-tab="history"]');
      if (tabHistory) tabHistory.click();
    });

    // Maximizar / Reducir sin animación
    btnExpand?.addEventListener('click', () => {
      if (!_windowEl) return;
      _isMaximized = !_isMaximized;
      if (_isMaximized) {
        _prevWindowStyle = {
          width: _windowEl.style.width,
          height: _windowEl.style.height,
          maxHeight: _windowEl.style.maxHeight,
          maxWidth: _windowEl.style.maxWidth
        };
        _windowEl.style.transition = 'none';
        _windowEl.style.width = 'calc(100vw - 32px)';
        _windowEl.style.height = 'calc(100vh - 32px)';
        _windowEl.style.maxWidth = '100vw';
        _windowEl.style.maxHeight = '100vh';
      } else if (_prevWindowStyle) {
        _windowEl.style.transition = 'none';
        _windowEl.style.width = _prevWindowStyle.width || '572px';
        _windowEl.style.height = _prevWindowStyle.height || '680px';
        _windowEl.style.maxWidth = _prevWindowStyle.maxWidth || '95vw';
        _windowEl.style.maxHeight = _prevWindowStyle.maxHeight || '88vh';
      }
    });

    // Estado radio buttons
    const radios = _overlayEl.querySelectorAll('input[name="pop-prop-estado"]');
    radios.forEach(r => {
      r.addEventListener('change', () => {
        if (r.checked) _actualizarBadgeEstado(r.value);
      });
    });

    // Copiar coordenadas
    document.getElementById('pop-prop-btn-copy-coords')?.addEventListener('click', () => {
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
        setTimeout(() => { label.textContent = 'Copiar'; }, 1500);
      }
    });

    // Abrir Google Maps
    document.getElementById('pop-prop-btn-maps-coords')?.addEventListener('click', () => {
      const coordText = document.getElementById('pop-prop-coord-text')?.textContent;
      if (coordText && coordText !== '-') {
        window.open(`https://www.google.com/maps?q=${encodeURIComponent(coordText)}`, '_blank');
      }
    });

    // Clic en backdrop para cerrar
    _overlayEl.addEventListener('click', (e) => {
      if (Date.now() - _openedTimestamp < 300) return;
      if (e.target === _overlayEl) {
        cerrar();
      }
    });

    // Drag header
    let isDragging = false, startX = 0, startY = 0, initLeft = 0, initTop = 0;
    header?.addEventListener('mousedown', (e) => {
      if (e.target.closest('button, input, select')) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = _windowEl.getBoundingClientRect();
      initLeft = rect.left;
      initTop = rect.top;
      _windowEl.style.position = 'fixed';
      _windowEl.style.left = initLeft + 'px';
      _windowEl.style.top = initTop + 'px';
      _windowEl.style.transform = 'none';
      _windowEl.style.margin = '0';

      const onMouseMove = (ev) => {
        if (!isDragging) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        _windowEl.style.left = Math.max(10, Math.min(window.innerWidth - 100, initLeft + dx)) + 'px';
        _windowEl.style.top = Math.max(10, Math.min(window.innerHeight - 80, initTop + dy)) + 'px';
      };
      const onMouseUp = () => {
        isDragging = false;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
      };
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  }

  function _enlazarEventosEtiquetas() {
    // Eliminar etiqueta seleccionada
    document.getElementById('pop-prop-tags-selected')?.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-tag]');
      if (removeBtn) {
        const tag = removeBtn.getAttribute('data-remove-tag');
        _etiquetasSeleccionadas = _etiquetasSeleccionadas.filter(t => t !== tag);
        _renderEtiquetasUI();
      }
    });

    // Seleccionar etiqueta existente desde el select
    document.getElementById('pop-prop-tags-select')?.addEventListener('change', (e) => {
      const val = (e.target.value || '').trim();
      if (val && !_etiquetasSeleccionadas.includes(val)) {
        _etiquetasSeleccionadas.push(val);
        _renderEtiquetasUI();
      }
      e.target.value = '';
    });

    // Toggle bloque crear nueva etiqueta
    const btnToggleNew = document.getElementById('pop-prop-btn-toggle-new-tag');
    const boxNew = document.getElementById('pop-prop-new-tag-box');
    const inputNewName = document.getElementById('pop-prop-new-tag-name');
    const btnCancelNew = document.getElementById('pop-prop-btn-cancel-new-tag');
    const btnSaveNew = document.getElementById('pop-prop-btn-save-new-tag');
    const colorPicker = document.getElementById('pop-prop-new-tag-color-picker');
    const colorDots = document.getElementById('pop-prop-color-dots');

    btnToggleNew?.addEventListener('click', () => {
      if (!boxNew) return;
      const isVisible = boxNew.style.display === 'flex';
      boxNew.style.display = isVisible ? 'none' : 'flex';
      if (!isVisible && inputNewName) inputNewName.focus();
    });

    btnCancelNew?.addEventListener('click', () => {
      if (boxNew) boxNew.style.display = 'none';
      if (inputNewName) inputNewName.value = '';
    });

    // Dots de colores
    colorDots?.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-color]');
      if (dot) {
        _tagColorSeleccionado = dot.dataset.color || '#0284c7';
        if (colorPicker) colorPicker.value = _tagColorSeleccionado;
        colorDots.querySelectorAll('[data-color]').forEach(d => {
          d.style.borderColor = (d === dot) ? '#0f172a' : 'transparent';
        });
      }
    });

    colorPicker?.addEventListener('input', (e) => {
      _tagColorSeleccionado = e.target.value || '#0284c7';
      colorDots?.querySelectorAll('[data-color]').forEach(d => {
        d.style.borderColor = (d.dataset.color.toLowerCase() === _tagColorSeleccionado.toLowerCase()) ? '#0f172a' : 'transparent';
      });
    });

    // Guardar nueva etiqueta en backend y asignar
    btnSaveNew?.addEventListener('click', async () => {
      const nom = (inputNewName?.value || '').trim();
      if (!nom) {
        if (inputNewName) inputNewName.focus();
        return;
      }
      const col = _tagColorSeleccionado || '#0284c7';
      const pid = window.currentProjectId || 1;

      try {
        const resp = await fetch(apiUrl('/api/etiquetas'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: nom,
            color: col,
            grupo: 'armarios',
            proyecto_id: pid
          })
        });

        if (resp.ok) {
          const nueva = await resp.json();
          // Añadir al catálogo local si no existe
          const existe = _catalogoEtiquetas.some(e => (e.nombre || '').toLowerCase() === nueva.nombre.toLowerCase());
          if (!existe) _catalogoEtiquetas.push(nueva);
          if (!_etiquetasSeleccionadas.includes(nueva.nombre)) {
            _etiquetasSeleccionadas.push(nueva.nombre);
          }
        } else {
          // Si ya existía o respondió conflicto, usar de todos modos
          if (!_etiquetasSeleccionadas.includes(nom)) {
            _etiquetasSeleccionadas.push(nom);
          }
          if (!_catalogoEtiquetas.some(e => (e.nombre || '').toLowerCase() === nom.toLowerCase())) {
            _catalogoEtiquetas.push({ nombre: nom, color: col, grupo: 'armarios' });
          }
        }

        if (boxNew) boxNew.style.display = 'none';
        if (inputNewName) inputNewName.value = '';
        _renderEtiquetasUI();
      } catch (err) {
        console.error('[FTTHArmarioPropsModal] Error creando etiqueta:', err);
        if (!_etiquetasSeleccionadas.includes(nom)) {
          _etiquetasSeleccionadas.push(nom);
        }
        if (boxNew) boxNew.style.display = 'none';
        if (inputNewName) inputNewName.value = '';
        _renderEtiquetasUI();
      }
    });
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
      contenedor.innerHTML = '<span style="font-size:10px; color:#94a3b8; font-style:italic;">Sin etiquetas asignadas</span>';
    } else {
      contenedor.innerHTML = _etiquetasSeleccionadas.map(tag => {
        const color = _getColorEtiqueta(tag);
        return `<span style="display:inline-flex; align-items:center; gap:5px; font-size:10.5px; font-weight:700; background:${color}; color:#fff; padding:2px 8px; border-radius:12px; box-shadow:0 1px 3px rgba(0,0,0,0.12);">` +
               `<span>${esc(tag)}</span>` +
               `<span data-remove-tag="${esc(tag)}" title="Quitar etiqueta" style="cursor:pointer; font-size:13px; line-height:1; opacity:0.85; margin-left:2px;">&times;</span>` +
               `</span>`;
      }).join('');
    }

    const seleccionadasSet = new Set((_etiquetasSeleccionadas || []).map(t => t.toLowerCase()));
    const disponibles = (_catalogoEtiquetas || []).filter(e => e && e.nombre && !seleccionadasSet.has(e.nombre.toLowerCase()));

    // Ordenar alfabéticamente
    disponibles.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));

    selector.innerHTML = '<option value="">+ Seleccionar etiqueta existente...</option>' +
      disponibles.map(e => `<option value="${esc(e.nombre)}">${esc(e.nombre)}</option>`).join('');
  }

  async function abrir(armarioId, cachedFeature = null) {
    if (typeof window !== 'undefined' && window.ShadcnIslands && typeof window.ShadcnIslands.openArmarioProps === 'function') {
      return window.ShadcnIslands.openArmarioProps(armarioId);
    }
    if (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands && typeof window.parent.ShadcnIslands.openArmarioProps === 'function') {
      return window.parent.ShadcnIslands.openArmarioProps(armarioId);
    }
    _openedTimestamp = Date.now();
    _armarioId = armarioId;
    if (cachedFeature) {
      _armarioData = cachedFeature;
    }

    // Siempre recrear DOM para garantizar que no hay estados ocultos ni listeners zombis
    crearModalDOM();

    // Centrado nativo por flexbox y CSS (sin salto visual ni race condition)
    if (_windowEl) {
      _windowEl.style.position = 'relative';
      _windowEl.style.left = '';
      _windowEl.style.top = '';
      _windowEl.style.transform = '';
      _windowEl.style.margin = 'auto';
    }

    // Mostrar overlay inmediatamente
    if (_overlayEl) {
      _overlayEl.style.display = 'flex';
      _overlayEl.classList.remove('hidden');
    }

    // Rellenar con los datos preliminares en memoria
    if (_armarioData) {
      _rellenarFormulario();
    }

    // Activar pestaña inicial
    const tabInfo = _overlayEl ? _overlayEl.querySelector('#pop-prop-tabs [data-pop-tab="info"]') : null;
    if (tabInfo) tabInfo.click();

    // Cargar datos y catálogos en paralelo desde el backend
    const pid = window.currentProjectId || 1;
    try {
      const [elemRes, tiposRes, etiqArmRes, etiqAllRes] = await Promise.all([
        fetch(apiUrl(`/api/elementos/${armarioId}`)).catch(() => null),
        fetch(apiUrl(`/api/tipos/armario?proyecto_id=${pid}`)).catch(() => null),
        fetch(apiUrl(`/api/etiquetas?grupo=armarios&proyecto_id=${pid}`)).catch(() => null),
        fetch(apiUrl(`/api/etiquetas?proyecto_id=${pid}`)).catch(() => null)
      ]);

      if (elemRes && elemRes.ok) {
        _armarioData = await elemRes.json();
      }

      if (tiposRes && tiposRes.ok) {
        const tiposJson = await tiposRes.json();
        _catalogoTipos = Array.isArray(tiposJson) ? tiposJson : [];
      } else {
        _catalogoTipos = [];
      }

      // Combinar etiquetas de armarios y generales sin duplicados
      const tagMap = new Map();
      if (etiqArmRes && etiqArmRes.ok) {
        const arr = await etiqArmRes.json();
        if (Array.isArray(arr)) {
          arr.forEach(e => { if (e && e.nombre) tagMap.set(e.nombre.toLowerCase(), e); });
        }
      }
      if (etiqAllRes && etiqAllRes.ok) {
        const arrAll = await etiqAllRes.json();
        if (Array.isArray(arrAll)) {
          arrAll.forEach(e => {
            if (e && e.nombre && !tagMap.has(e.nombre.toLowerCase())) {
              tagMap.set(e.nombre.toLowerCase(), e);
            }
          });
        }
      }
      _catalogoEtiquetas = Array.from(tagMap.values());

    } catch (e) {
      console.error('[FTTHArmarioPropsModal] Error cargando datos:', e);
    }

    // Rellenar formulario con datos frescos
    _rellenarFormulario();
  }

  function _rellenarFormulario() {
    if (!_armarioData) return;
    const props = _armarioData.properties || _armarioData;
    const inst = parseInstProps(props.propiedades_instancia);
    const nombre = inst.name || inst.nombre || props.nombre || props.tipo_nombre || `Armario #${_armarioId}`;
    
    const titleText = document.getElementById('pop-prop-title-text');
    if (titleText) titleText.textContent = nombre;

    const inputName = document.getElementById('pop-prop-name');
    if (inputName) inputName.value = nombre;

    const selTipo = document.getElementById('pop-prop-tipo');
    if (selTipo) {
      const tiposArray = Array.isArray(_catalogoTipos) ? _catalogoTipos : [];
      const tiposHtml = tiposArray.map(t => `
        <option value="${t.id}">${esc(t.nombre_id || t.nombre || `Tipo #${t.id}`)}</option>
      `).join('');
      selTipo.innerHTML = tiposHtml || '<option value="1">Comum</option>';
      if (props.tipo_id) selTipo.value = String(props.tipo_id);
    }

    const selHub = document.getElementById('pop-prop-tipo-hub');
    if (selHub) {
      selHub.value = inst.tipo_hub || inst.nivel || 'OLT HUB';
    }

    // Cargar etiquetas del armario
    let tags = [];
    if (Array.isArray(inst.etiquetas)) {
      tags = [...inst.etiquetas];
    } else if (typeof inst.etiquetas === 'string' && inst.etiquetas.trim()) {
      tags = inst.etiquetas.split(',').map(s => s.trim()).filter(Boolean);
    } else if (typeof inst.etiqueta === 'string' && inst.etiqueta.trim()) {
      tags = inst.etiqueta.split(',').map(s => s.trim()).filter(Boolean);
    }
    _etiquetasSeleccionadas = tags;
    _renderEtiquetasUI();

    const estado = (inst.estado_implantacion || (inst.implantado === false ? 'no_implantado' : 'implantado')).toLowerCase();
    const radio = document.querySelector(`input[name="pop-prop-estado"][value="${estado}"]`) ||
                  document.querySelector(`input[name="pop-prop-estado"][value="implantado"]`);
    if (radio) {
      radio.checked = true;
      _actualizarBadgeEstado(radio.value);
    }

    const chkCompartida = document.getElementById('pop-prop-compartida');
    if (chkCompartida) chkCompartida.checked = Boolean(inst.compartida);

    const inputDir = document.getElementById('pop-prop-direccion');
    if (inputDir) inputDir.value = inst.direccion || inst.address || '';

    let lat = props.lat != null ? props.lat : null;
    let lon = props.lon != null ? props.lon : null;
    if (_armarioData.geometry && Array.isArray(_armarioData.geometry.coordinates)) {
      lon = _armarioData.geometry.coordinates[0];
      lat = _armarioData.geometry.coordinates[1];
    } else if (props.coords_json && Array.isArray(props.coords_json)) {
      lon = props.coords_json[0];
      lat = props.coords_json[1];
    } else if (inst.lat != null && inst.lon != null) {
      lat = inst.lat;
      lon = inst.lon;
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

    const txtObs = document.getElementById('pop-prop-observaciones');
    if (txtObs) txtObs.value = inst.observaciones || inst.notes || props.observaciones || '';
  }

  async function guardar(cerrarAlFinal = false) {
    if (!_armarioId) return;

    const nombre = (document.getElementById('pop-prop-name')?.value || '').trim() || `Armario #${_armarioId}`;
    const tipoId = Number(document.getElementById('pop-prop-tipo')?.value) || undefined;
    const tipoHub = document.getElementById('pop-prop-tipo-hub')?.value || 'OLT HUB';
    const estadoRadio = document.querySelector('input[name="pop-prop-estado"]:checked');
    const estado = estadoRadio ? estadoRadio.value : 'implantado';
    const compartida = Boolean(document.getElementById('pop-prop-compartida')?.checked);
    const direccion = (document.getElementById('pop-prop-direccion')?.value || '').trim();
    const observaciones = (document.getElementById('pop-prop-observaciones')?.value || '').trim();

    const propsPrev = _armarioData ? (_armarioData.properties || _armarioData) : {};
    const instPrev = parseInstProps(propsPrev.propiedades_instancia);

    const instPayload = {
      ...instPrev,
      name: nombre,
      nombre: nombre,
      tipo_hub: tipoHub,
      nivel: tipoHub,
      estado_implantacion: estado,
      implantado: estado === 'implantado' || estado === 'certificado',
      compartida: compartida,
      direccion: direccion,
      etiquetas: [..._etiquetasSeleccionadas],
      etiqueta: _etiquetasSeleccionadas[0] || '',
      observaciones: observaciones
    };

    const payload = {
      nombre: nombre,
      tipo_id: tipoId,
      observaciones: observaciones,
      propiedades_instancia: instPayload
    };

    try {
      const resp = await fetch(apiUrl(`/api/elementos/${_armarioId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.detail || 'Error al guardar propiedades');
      }

      if (_armarioData && _armarioData.properties) {
        _armarioData.properties.nombre = nombre;
        _armarioData.properties.tipo_id = tipoId;
        _armarioData.properties.propiedades_instancia = instPayload;
      }

      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast('Propiedades del armario actualizadas con éxito.', 'success');
      } else if (typeof window.toast === 'function') {
        window.toast('Propiedades del armario actualizadas con éxito');
      }

      // Actualizar cabecera del POP si está abierto
      const brandInfo = document.getElementById('popBrandInfo');
      if (brandInfo) {
        brandInfo.innerHTML = `<b>POP · ${esc(nombre)}</b><small>Central Office Principal · Armario #${_armarioId}</small>`;
      }

      // Actualizar mapa GIS para reflejar el nuevo nombre, tipo o estado
      const mapaRef = (window.parent && window.parent.FTTHMapa) || window.FTTHMapa;
      if (mapaRef && typeof mapaRef.cargarTodosElementos === 'function') {
        mapaRef.cargarTodosElementos();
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
      _overlayEl.remove();
      _overlayEl = null;
      _windowEl = null;
    }
    document.removeEventListener('keydown', _onKeyDownEsc);
  }

  return {
    abrir,
    cerrar,
    guardar
  };
})();

window.FTTHArmarioPropsModal = FTTHArmarioPropsModal;
