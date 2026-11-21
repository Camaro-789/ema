/**
 * FTTHPersonalizacion — Módulo Integral de Personalización (Estilo OzMap)
 * Maneja Colores, Etiquetas, Plantillas y Perfiles ocupando el espacio de trabajo.
 */
const FTTHPersonalizacion = (() => {
  let _submoduloActual = 'colores';
  let _coloresData = [];
  let _etiquetasData = [];
  let _editingTagId = null;
  let _filtroColores = '';
  let _filtroEtiquetasTexto = '';
  let _filtroEtiquetasGrupo = '';
  let _colorEditandoId = null;

  const GRUPOS_OZMAP = {
    cables: 'Cables',
    splitters: 'Splitters',
    olts: 'OLTs',
    odfs: 'ODFs',
    switches: 'Switches',
    cajas: 'Cajas (NAP/Manga)',
    armarios: 'Armarios (POPs)',
    postes: 'Postes',
    ductos: 'Ductos',
    puertos_splitter: 'Puertos Splitter',
    clientes: 'Clientes/Inmuebles',
    general: 'General'
  };

  function esc(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function ajustarVentana() {
    const modal = document.getElementById('ftth-personalizacion-modal');
    if (!modal) return;
    const sidebar = document.getElementById('sidebar-navy');
    const topbar = document.getElementById('topbar');
    let izq = 210;
    let arriba = 52;
    try {
      if (sidebar && sidebar.getBoundingClientRect) {
        izq = Math.round(sidebar.getBoundingClientRect().width) || 210;
      }
      if (topbar && topbar.getBoundingClientRect) {
        arriba = Math.round(topbar.getBoundingClientRect().height) || 52;
      }
    } catch (e) {}
    modal.style.setProperty('--pers-left', izq + 'px');
    modal.style.setProperty('--pers-top', arriba + 'px');
  }

  async function open(submodulo = 'colores') {
    // Solo un modulo en pantalla a la vez: cierra Tipos de Objetos si esta abierto
    try { if (window.FTTHTipos && FTTHTipos.closeModal) FTTHTipos.closeModal(); } catch (e) {}
    ajustarVentana();
    const modal = document.getElementById('ftth-personalizacion-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    await setSubmodulo(submodulo);
  }

  function close() {
    const modal = document.getElementById('ftth-personalizacion-modal');
    if (modal) modal.classList.add('hidden');
    cerrarDrawer();
    // Desmarcar botón activo del submenú
    document.querySelectorAll('#submenu-personalizacion .sub-tipo-btn').forEach(btn => {
      btn.classList.remove('active');
    });
  }

  function marcarSidebar(submodulo) {
    // Mantener desplegado el submenú de personalización en la barra lateral izquierda
    const submenu = document.getElementById('submenu-personalizacion');
    const btnMenu = document.getElementById('btn-menu-personalizacion');
    if (submenu) submenu.classList.add('open');
    if (btnMenu) btnMenu.classList.add('active');

    // Marcar activo el botón correspondiente en el menú lateral
    document.querySelectorAll('#submenu-personalizacion .sub-tipo-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sub === submodulo);
    });
  }

  async function setSubmodulo(submodulo) {
    _submoduloActual = submodulo;
    cerrarDrawer();
    marcarSidebar(submodulo);

    const titleEl = document.getElementById('pers-main-title');
    const subEl = document.getElementById('pers-main-subtitle');
    const contentEl = document.getElementById('pers-content-container');
    if (!contentEl) return;

    if (submodulo === 'colores') {
      if (titleEl) titleEl.textContent = 'Colores';
      if (subEl) subEl.textContent = 'Catálogo cromático y definición de colores para cables, buffers e hilos';
      await cargarColores();
      renderColoresView();
    } else if (submodulo === 'etiquetas') {
      if (titleEl) titleEl.textContent = 'Etiquetas';
      if (subEl) subEl.textContent = 'Clasificación y gestión de etiquetas por grupo de elementos (Estilo OzMap)';
      await cargarEtiquetas();
      renderEtiquetasView();
    } else if (submodulo === 'plantillas') {
      if (titleEl) titleEl.textContent = 'Plantillas';
      if (subEl) subEl.textContent = 'Estructuras base y modelos predefinidos de red';
      renderPlaceholderView('Plantillas', 'fa-layer-group', '#8b5cf6', 'Próximamente podrás gestionar y exportar plantillas completas de topología y cajas.');
    } else if (submodulo === 'perfiles') {
      if (titleEl) titleEl.textContent = 'Perfiles';
      if (subEl) subEl.textContent = 'Roles de usuario, permisos y parámetros de visualización';
      renderPlaceholderView('Perfiles', 'fa-user-gear', '#10b981', 'Próximamente podrás configurar los perfiles de operadores, técnicos de cuadrilla y administradores.');
    }
  }

  // ══════════════════════════════════════════════════════════════
  // ── SUBMÓDULO: COLORES (Idéntico a OzMap) ────────────────────
  // ══════════════════════════════════════════════════════════════

  async function cargarColores() {
    try {
      const pid = window.currentProjectId || 1;
      const url = window.apiUrl ? window.apiUrl(`/api/colores?proyecto_id=${pid}`) : `/api/colores?proyecto_id=${pid}`;
      const res = await fetch(url);
      if (res.ok) {
        _coloresData = await res.json();
      }
    } catch (e) {
      console.error('[FTTHPersonalizacion] Error cargando colores:', e);
    }
  }

  function renderColoresView() {
    const container = document.getElementById('pers-content-container');
    if (!container) return;

    container.innerHTML = `
      <div class="pers-table-section">
        <div class="pers-toolbar">
          <div class="pers-search-box">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="input-buscar-colores" placeholder="Buscar color..." value="${esc(_filtroColores)}">
          </div>
          <button type="button" class="btn-create-pers" id="btn-abrir-drawer-color">
            <i class="fa-solid fa-plus"></i> Nuevo Color
          </button>
        </div>

        <div class="pers-table-wrapper">
          <table class="ozmap-table">
            <thead>
              <tr>
                <th style="width: 50px; text-align:center;"></th>
                <th>Nombre</th>
                <th style="width: 120px; text-align:right;"></th>
              </tr>
            </thead>
            <tbody id="ozmap-colores-tbody"></tbody>
          </table>
        </div>


      </div>

      <!-- Drawer lateral derecho para crear / editar color -->
      <aside class="pers-drawer" id="pers-drawer-color">
        <div class="pers-drawer-header">
          <span class="pers-drawer-title" id="drawer-color-title">Nuevo Color</span>
          <button type="button" class="close-btn" id="btn-cerrar-drawer-color">&times;</button>
        </div>
        <div class="pers-drawer-body">
          <div>
            <label>Nombre del color:</label>
            <input type="text" id="color-form-nombre" placeholder="Ej. 1 Azul, 2 Naranja, Verde...">
          </div>
          <div>
            <label>Color (Selector y Hex):</label>
            <div style="display:flex; gap:8px; align-items:center;">
              <input type="color" id="color-form-picker" value="#0071e3" style="width:42px; height:34px; padding:1px; cursor:pointer; border:1px solid #cbd5e1; border-radius:6px; background:#fff;">
              <input type="text" id="color-form-hex" value="#0071e3" style="flex:1;">
            </div>
          </div>
        </div>
        <div class="pers-drawer-footer">
          <button type="button" class="pers-pill-btn" id="btn-cancelar-color">Cancelar</button>
          <button type="button" class="btn-create-pers" id="btn-guardar-color">Guardar</button>
        </div>
      </aside>
    `;

    // Vincular búsqueda
    const inputSearch = document.getElementById('input-buscar-colores');
    inputSearch?.addEventListener('input', (e) => {
      _filtroColores = e.target.value.toLowerCase().trim();
      filtrarYRenderizarColores();
    });

    // Abrir drawer
    document.getElementById('btn-abrir-drawer-color')?.addEventListener('click', () => abrirDrawerColor());
    
    document.getElementById('btn-cerrar-drawer-color')?.addEventListener('click', () => cerrarDrawer());
    document.getElementById('btn-cancelar-color')?.addEventListener('click', () => cerrarDrawer());
    document.getElementById('btn-guardar-color')?.addEventListener('click', () => guardarColor());

    // Sync color picker con input hex
    const picker = document.getElementById('color-form-picker');
    const hexInput = document.getElementById('color-form-hex');
    picker?.addEventListener('input', () => { hexInput.value = picker.value; });
    hexInput?.addEventListener('input', () => { if (/^#[0-9A-Fa-f]{6}$/.test(hexInput.value)) picker.value = hexInput.value; });

    filtrarYRenderizarColores();
  }

  function filtrarYRenderizarColores() {
    const tbody = document.getElementById('ozmap-colores-tbody');
    if (!tbody) return;

    let lista = _coloresData || [];
    if (_filtroColores) {
      lista = lista.filter(c => (c.nombre || '').toLowerCase().includes(_filtroColores));
    }

    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding:30px; color:#94a3b8;">No se encontraron colores</td></tr>';
      return;
    }

    tbody.innerHTML = lista.map(c => `
      <tr>
        <td style="text-align:center;">
          <span class="ozmap-color-swatch" style="background:${esc(c.hex)};"></span>
        </td>
        <td style="font-weight: 500;">
          ${esc(c.nombre)}
        </td>
        <td>
          <div class="ozmap-actions">
            <button type="button" class="ozmap-action-btn" title="Detalles: ${esc(c.hex)}" onclick="FTTHPersonalizacion.infoColor('${esc(c.nombre)}', '${esc(c.hex)}')">
              <i class="fa-solid fa-circle-info"></i>
            </button>
            <button type="button" class="ozmap-action-btn" title="Duplicar color" onclick="FTTHPersonalizacion.duplicarColor(${c.id})">
              <i class="fa-regular fa-copy"></i>
            </button>
            <button type="button" class="ozmap-action-btn is-danger" title="Eliminar color" onclick="FTTHPersonalizacion.eliminarColor(${c.id}, '${esc(c.nombre)}')">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  function abrirDrawerColor(colorObj = null) {
    const drawer = document.getElementById('pers-drawer-color');
    if (!drawer) return;
    drawer.classList.add('open');

    const titleEl = document.getElementById('drawer-color-title');
    const nomInput = document.getElementById('color-form-nombre');
    const pickInput = document.getElementById('color-form-picker');
    const hexInput = document.getElementById('color-form-hex');

    if (colorObj) {
      _colorEditandoId = colorObj.id;
      if (titleEl) titleEl.textContent = 'Editar Color';
      if (nomInput) nomInput.value = colorObj.nombre || '';
      if (pickInput) pickInput.value = colorObj.hex || '#0071e3';
      if (hexInput) hexInput.value = colorObj.hex || '#0071e3';
    } else {
      _colorEditandoId = null;
      if (titleEl) titleEl.textContent = 'Nuevo Color';
      if (nomInput) nomInput.value = '';
      if (pickInput) pickInput.value = '#0071e3';
      if (hexInput) hexInput.value = '#0071e3';
    }
    nomInput?.focus();
  }

  async function guardarColor() {
    const nomInput = document.getElementById('color-form-nombre');
    const hexInput = document.getElementById('color-form-hex');
    const nom = (nomInput?.value || '').trim();
    const hex = (hexInput?.value || '').trim();
    if (!nom) {
      alert('Ingresa el nombre del color');
      return;
    }
    const pid = window.currentProjectId || 1;

    try {
      const isEdit = _colorEditandoId != null;
      const url = isEdit
        ? (window.apiUrl ? window.apiUrl(`/api/colores/${_colorEditandoId}`) : `/api/colores/${_colorEditandoId}`)
        : (window.apiUrl ? window.apiUrl('/api/colores') : '/api/colores');
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: nom, hex, proyecto_id: pid })
      });

      if (res.ok) {
        cerrarDrawer();
        await cargarColores();
        filtrarYRenderizarColores();
        if (window.FTTHTipos && window.FTTHTipos.showToast) {
          window.FTTHTipos.showToast(`✓ Color "${nom}" guardado`, 'success');
        }
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Error guardando color');
      }
    } catch (e) {
      alert('Error de conexión guardando color');
    }
  }

  async function duplicarColor(id) {
    const orig = _coloresData.find(c => c.id === id);
    if (!orig) return;
    abrirDrawerColor({
      id: null,
      nombre: `${orig.nombre} (Copia)`,
      hex: orig.hex
    });
  }

  async function eliminarColor(id, nombre) {
    if (!confirm(`¿Eliminar el color "${nombre}" de la paleta?`)) return;
    try {
      const url = window.apiUrl ? window.apiUrl(`/api/colores/${id}`) : `/api/colores/${id}`;
      const res = await fetch(url, { method: 'DELETE' });
      if (res.ok) {
        await cargarColores();
        filtrarYRenderizarColores();
        if (window.FTTHTipos && window.FTTHTipos.showToast) {
          window.FTTHTipos.showToast(`Color "${nombre}" eliminado`, 'info');
        }
      }
    } catch (e) {
      alert('Error eliminando color');
    }
  }

  function infoColor(nombre, hex) {
    alert(`Color: ${nombre}\nCódigo Hex: ${hex}`);
  }

  // ══════════════════════════════════════════════════════════════
  // ── SUBMÓDULO: ETIQUETAS (Con Grupos de OzMap) ───────────────
  // ══════════════════════════════════════════════════════════════

  async function cargarEtiquetas() {
    try {
      const pid = window.currentProjectId || 1;
      const url = window.apiUrl ? window.apiUrl(`/api/etiquetas?proyecto_id=${pid}`) : `/api/etiquetas?proyecto_id=${pid}`;
      const res = await fetch(url);
      if (res.ok) {
        _etiquetasData = await res.json();
      }
    } catch (e) {
      console.error('[FTTHPersonalizacion] Error cargando etiquetas:', e);
    }
  }

  function renderEtiquetasView() {
    const container = document.getElementById('pers-content-container');
    if (!container) return;

    container.innerHTML = `
      <div class="pers-table-section">
        <div class="pers-toolbar">
          <div class="pers-search-box">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="input-buscar-etiquetas" placeholder="Buscar etiqueta..." value="${esc(_filtroEtiquetasTexto)}">
          </div>

          <!-- Píldoras de filtrado por grupo (OzMap) -->
          <div class="pers-group-pills" id="pills-grupos-etiquetas">
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === '' ? 'active' : ''}" data-grp="">Todos</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'cables' ? 'active' : ''}" data-grp="cables">Cables</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'splitters' ? 'active' : ''}" data-grp="splitters">Splitters</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'olts' ? 'active' : ''}" data-grp="olts">OLTs</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'odfs' ? 'active' : ''}" data-grp="odfs">ODFs</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'switches' ? 'active' : ''}" data-grp="switches">Switches</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'cajas' ? 'active' : ''}" data-grp="cajas">Cajas</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'armarios' ? 'active' : ''}" data-grp="armarios">Armarios (POPs)</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'postes' ? 'active' : ''}" data-grp="postes">Postes</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'ductos' ? 'active' : ''}" data-grp="ductos">Ductos</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'puertos_splitter' ? 'active' : ''}" data-grp="puertos_splitter">Puertos</button>
            <button type="button" class="pers-pill-btn ${_filtroEtiquetasGrupo === 'clientes' ? 'active' : ''}" data-grp="clientes">Clientes</button>
          </div>

          <button type="button" class="btn-create-pers" id="btn-abrir-drawer-tag">
            <i class="fa-solid fa-plus"></i> Nueva Etiqueta
          </button>
        </div>

        <div class="pers-table-wrapper">
          <table class="ozmap-table">
            <thead>
              <tr>
                <th style="width: 250px;">Etiqueta</th>
                <th style="width: 180px;">Grupo / Elemento</th>
                <th style="width: 120px;">Color</th>
                <th style="width: 90px; text-align:right;"></th>
              </tr>
            </thead>
            <tbody id="ozmap-etiquetas-tbody"></tbody>
          </table>
        </div>


      </div>

      <!-- Drawer lateral derecho para crear etiqueta -->
      <aside class="pers-drawer" id="pers-drawer-tag">
        <div class="pers-drawer-header">
          <span class="pers-drawer-title">Nueva Etiqueta</span>
          <button type="button" class="close-btn" id="btn-cerrar-drawer-tag">&times;</button>
        </div>
        <div class="pers-drawer-body">
          <div>
            <label>Nombre de la etiqueta:</label>
            <input type="text" id="tag-form-nombre" placeholder="Ej. TRONCAL PRINCIPAL, FO DROP...">
          </div>
          <div>
            <label>Grupo / Ámbito de infraestructura:</label>
            <select id="tag-form-grupo">
              <option value="cables">Cables</option>
              <option value="splitters">Splitters</option>
              <option value="olts">OLTs</option>
              <option value="odfs">ODFs</option>
              <option value="switches">Switches</option>
              <option value="cajas">Cajas (NAP / Manga)</option>
              <option value="armarios">Armarios (POPs)</option>
              <option value="postes">Postes</option>
              <option value="ductos">Ductos</option>
              <option value="puertos_splitter">Puertos de Splitter</option>
              <option value="clientes">Clientes / Inmuebles</option>
              <option value="general">General</option>
            </select>
          </div>
          <div>
            <label>Color representativo:</label>
            <div style="display:flex; gap:8px; align-items:center;">
              <input type="color" id="tag-form-picker" value="#0284c7" style="width:42px; height:34px; padding:1px; cursor:pointer; border:1px solid #cbd5e1; border-radius:6px; background:#fff;">
              <input type="text" id="tag-form-hex" value="#0284c7" style="flex:1;">
            </div>
          </div>
        </div>
        <div class="pers-drawer-footer">
          <button type="button" class="pers-pill-btn" id="btn-cancelar-tag">Cancelar</button>
          <button type="button" class="btn-create-pers" id="btn-guardar-tag">Guardar</button>
        </div>
      </aside>
    `;

    // Filtros
    document.getElementById('input-buscar-etiquetas')?.addEventListener('input', (e) => {
      _filtroEtiquetasTexto = e.target.value.toLowerCase().trim();
      filtrarYRenderizarEtiquetas();
    });

    document.querySelectorAll('#pills-grupos-etiquetas .pers-pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#pills-grupos-etiquetas .pers-pill-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        _filtroEtiquetasGrupo = btn.dataset.grp;
        filtrarYRenderizarEtiquetas();
      });
    });

    // Drawer events
    document.getElementById('btn-abrir-drawer-tag')?.addEventListener('click', () => abrirDrawerTag());
    
    document.getElementById('btn-cerrar-drawer-tag')?.addEventListener('click', () => cerrarDrawer());
    document.getElementById('btn-cancelar-tag')?.addEventListener('click', () => cerrarDrawer());
    document.getElementById('btn-guardar-tag')?.addEventListener('click', () => guardarEtiqueta());

    const picker = document.getElementById('tag-form-picker');
    const hexInput = document.getElementById('tag-form-hex');
    picker?.addEventListener('input', () => { hexInput.value = picker.value; });
    hexInput?.addEventListener('input', () => { if (/^#[0-9A-Fa-f]{6}$/.test(hexInput.value)) picker.value = hexInput.value; });

    filtrarYRenderizarEtiquetas();
  }

  function filtrarYRenderizarEtiquetas() {
    const tbody = document.getElementById('ozmap-etiquetas-tbody');
    if (!tbody) return;

    let lista = _etiquetasData || [];
    if (_filtroEtiquetasGrupo) {
      lista = lista.filter(e => (e.grupo || '').toLowerCase() === _filtroEtiquetasGrupo || (e.grupo || '').toLowerCase() === 'general');
    }
    if (_filtroEtiquetasTexto) {
      lista = lista.filter(e => (e.nombre || '').toLowerCase().includes(_filtroEtiquetasTexto));
    }

    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:30px; color:#94a3b8;">No se encontraron etiquetas para este filtro</td></tr>';
      return;
    }

    tbody.innerHTML = lista.map(e => {
      const grpKey = (e.grupo || 'general').toLowerCase();
      const grpLabel = GRUPOS_OZMAP[grpKey] || grpKey.toUpperCase();
      return `
        <tr>
          <td>
            <span class="etiqueta-badge-clean" style="display:inline-flex;align-items:center;gap:8px;padding:3px 10px;border:1px solid #e2e8f0;border-radius:6px;background:#ffffff;">
              <span style="width:10px;height:10px;border-radius:50%;background:${esc(e.color || '#0284c7')};flex-shrink:0;box-shadow:0 0 0 1px rgba(0,0,0,0.15);"></span>
              <span style="font-size:12px;font-weight:600;color:#0f172a;">${esc(e.nombre)}</span>
            </span>
          </td>
          <td>
            <span style="display:inline-block; padding:2px 8px; border-radius:10px; background:#f1f5f9; color:#334155; font-size:11px; font-weight:600; border:1px solid #cbd5e1;">
              ${esc(grpLabel)}
            </span>
          </td>
          <td>
            <span style="font-family:monospace; font-size:11px; color:#64748b;">${esc(e.color || '#0284c7')}</span>
          </td>
          <td>
            <div class="ozmap-actions">
              <button type="button" class="ozmap-action-btn" title="Editar etiqueta" onclick="FTTHPersonalizacion.editarEtiqueta(${e.id})" style="color:#0284c7;margin-right:4px;">
                <i class="fa-solid fa-pencil"></i>
              </button>
              <button type="button" class="ozmap-action-btn is-danger" title="Eliminar etiqueta" onclick="FTTHPersonalizacion.eliminarEtiqueta(${e.id}, '${esc(e.nombre)}')">
                <i class="fa-regular fa-trash-can"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function abrirDrawerTag(tagId = null) {
    const drawer = document.getElementById('pers-drawer-tag');
    if (!drawer) return;
    drawer.classList.add('open');

    const titleEl = drawer.querySelector('.pers-drawer-title');
    const btnSubmit = document.getElementById('btn-guardar-tag');
    const nomInput = document.getElementById('tag-form-nombre');
    const grpSelect = document.getElementById('tag-form-grupo');
    const hexInput = document.getElementById('tag-form-hex');
    const pickInput = document.getElementById('tag-form-picker');

    if (tagId) {
      const tag = _etiquetasData.find(x => x.id === tagId);
      if (tag) {
        _editingTagId = tagId;
        if (titleEl) titleEl.textContent = 'Editar Etiqueta';
        if (btnSubmit) btnSubmit.innerHTML = '<i class="fa-solid fa-check"></i> Actualizar Etiqueta';
        if (nomInput) nomInput.value = tag.nombre || '';
        if (grpSelect) grpSelect.value = tag.grupo || 'cables';
        const colorVal = tag.color || '#0284c7';
        if (hexInput) hexInput.value = colorVal;
        if (pickInput) pickInput.value = colorVal;
        nomInput?.focus();
        return;
      }
    }

    _editingTagId = null;
    if (titleEl) titleEl.textContent = 'Nueva Etiqueta';
    if (btnSubmit) btnSubmit.innerHTML = '<i class="fa-solid fa-plus"></i> Guardar Etiqueta';
    if (nomInput) nomInput.value = '';
    if (grpSelect) grpSelect.value = _filtroEtiquetasGrupo || 'cables';
    if (hexInput) hexInput.value = '#0284c7';
    if (pickInput) pickInput.value = '#0284c7';
    nomInput?.focus();
  }

  function editarEtiqueta(id) {
    abrirDrawerTag(id);
  }

  async function guardarEtiqueta() {
    const nomInput = document.getElementById('tag-form-nombre');
    const grpSelect = document.getElementById('tag-form-grupo');
    const hexInput = document.getElementById('tag-form-hex');
    const nom = (nomInput?.value || '').trim();
    const grp = grpSelect?.value || 'cables';
    const col = hexInput?.value || '#0284c7';
    if (!nom) {
      alert('Ingresa el nombre de la etiqueta');
      return;
    }
    const pid = window.currentProjectId || 1;

    try {
      const isEditing = !!_editingTagId;
      const url = isEditing
        ? (window.apiUrl ? window.apiUrl(`/api/etiquetas/${_editingTagId}`) : `/api/etiquetas/${_editingTagId}`)
        : (window.apiUrl ? window.apiUrl('/api/etiquetas') : '/api/etiquetas');
      const method = isEditing ? 'PATCH' : 'POST';
      const body = isEditing
        ? { nombre: nom, color: col, grupo: grp }
        : { nombre: nom, color: col, grupo: grp, proyecto_id: pid };

      const res = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (res.ok) {
        const resultado = await res.json();
        cerrarDrawer();
        await cargarEtiquetas();
        filtrarYRenderizarEtiquetas();

        // Actualizar caché de colores global
        if (window.registrarColorEtiqueta) {
          window.registrarColorEtiqueta(nom, col);
        }
        if (window._catalogoEtiquetas) {
          const idx = window._catalogoEtiquetas.findIndex(x => x.id === resultado.id);
          if (idx >= 0) window._catalogoEtiquetas[idx] = resultado;
          else window._catalogoEtiquetas.push(resultado);
        }

        // Sincronizar en vivo todas las vistas activas
        if (window.FTTHMapa && typeof window.FTTHMapa.cargarTodosElementos === 'function') {
          window.FTTHMapa.cargarTodosElementos();
        }
        if (window.FTTHPopPapel && typeof window.FTTHPopPapel.recargarNodoActual === 'function') {
          window.FTTHPopPapel.recargarNodoActual();
        }
        if (typeof window.updateUI === 'function') {
          window.updateUI();
        }

        const msg = isEditing
          ? `✓ Etiqueta "${nom}" actualizada y sincronizada en elementos (${resultado.elementos_actualizados || 0} cables/cajas, ${resultado.dispositivos_actualizados || 0} equipos)`
          : `✓ Etiqueta "${nom}" guardada`;

        if (window.FTTHTipos && window.FTTHTipos.showToast) {
          window.FTTHTipos.showToast(msg, 'success');
        }
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Error guardando etiqueta');
      }
    } catch (e) {
      alert('Error de conexión guardando etiqueta');
    }
  }

  async function eliminarEtiqueta(id, nombre) {
    if (!confirm(`¿Eliminar la etiqueta "${nombre}" del catálogo?`)) return;
    try {
      const url = window.apiUrl ? window.apiUrl(`/api/etiquetas/${id}`) : `/api/etiquetas/${id}`;
      const res = await fetch(url, { method: 'DELETE' });
      if (res.ok) {
        await cargarEtiquetas();
        filtrarYRenderizarEtiquetas();
        if (window.FTTHTipos && window.FTTHTipos.showToast) {
          window.FTTHTipos.showToast(`Etiqueta "${nombre}" eliminada`, 'info');
        }
      }
    } catch (e) {
      alert('Error eliminando etiqueta');
    }
  }

  // ══════════════════════════════════════════════════════════════
  // ── SUBMÓDULOS: PLANTILLAS Y PERFILES (Placeholders Pro) ──────
  // ══════════════════════════════════════════════════════════════

  function renderPlaceholderView(titulo, iconClass, color, descripcion) {
    const container = document.getElementById('pers-content-container');
    if (!container) return;

    container.innerHTML = `
      <div style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:40px 20px; text-align:center;">
        <div style="width:72px; height:72px; border-radius:20px; background:${color}15; color:${color}; display:flex; align-items:center; justify-content:center; font-size:32px; margin-bottom:18px;">
          <i class="fa-solid ${iconClass}"></i>
        </div>
        <h3 style="margin:0 0 8px; font-size:20px; color:#1e293b; font-weight:700;">Módulo de ${esc(titulo)}</h3>
        <p style="margin:0 0 24px; max-width:480px; font-size:13px; color:#64748b; line-height:1.5;">${esc(descripcion)}</p>
        <div style="padding:10px 18px; border-radius:8px; background:#f8fafc; border:1px solid #e2e8f0; font-size:12px; color:#475569;">
          <i class="fa-solid fa-clock-rotate-left" style="color:#0284c7; margin-right:6px;"></i> En preparación para próximas fases del proyecto MapOlt
        </div>
      </div>
    `;
  }

  function cerrarDrawer() {
    document.querySelectorAll('#ftth-personalizacion-modal .pers-drawer').forEach(d => d.classList.remove('open'));
  }

  function init() {
    window.addEventListener('resize', () => {
      const modal = document.getElementById('ftth-personalizacion-modal');
      if (modal && !modal.classList.contains('hidden')) ajustarVentana();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const modal = document.getElementById('ftth-personalizacion-modal');
        if (modal && !modal.classList.contains('hidden')) {
          const drawerOpen = modal.querySelector('.pers-drawer.open');
          if (drawerOpen) {
            cerrarDrawer();
          } else {
            close();
          }
        }
      }
    });



    document.getElementById('btn-close-pers-modal')?.addEventListener('click', close);
  }

  return {
    init,
    open,
    close,
    setSubmodulo,
    infoColor,
    duplicarColor,
    eliminarColor,
    eliminarEtiqueta,
    editarEtiqueta,
  };
})();

window.FTTHPersonalizacion = FTTHPersonalizacion;
