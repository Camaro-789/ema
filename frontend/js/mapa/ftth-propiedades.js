/**
 * ftth-propiedades.js
 * Editor modal de propiedades del elemento: pestañas, etiquetas, historial,
 * fotos y guardado. Extraído de ftth-mapa.js manteniendo intacto el DOM de
 * #element-properties-modal y los contratos públicos de window.FTTHMapa.
 */
(function (global) {
  'use strict';

  function crear(deps) {
    const d = deps || {};
    const apiUrl = (path) => d.apiUrl(path);
    const getFeatures = () => (d.getFeatures ? (d.getFeatures() || []) : []);
    const cargarTodosElementos = () => d.cargarTodosElementos();
    const CAT_LABELS = d.CAT_LABELS || {};
    let _activePopup = null;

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
      const esFtth = getFeatures().some(f => f.properties && f.properties.id === _activePropElemId);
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

    return {
      parseInstProps,
      placePropIndicator,
      fitPropPagesHeight,
      bindPropModalChrome,
      showPropertiesModal,
      showPropertiesModalById,
      switchPropTab,
      loadPropHistory,
      loadPropPhotos,
      guardarPropiedadesElemento,
      getColorEtiquetaModal: _getColorEtiquetaModal,
      cargarCatalogoEtiquetasModal: _cargarCatalogoEtiquetasModal,
    };
  }

  global.FTTHPropiedadesMapa = Object.freeze({ crear });
})(window);
