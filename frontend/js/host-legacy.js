  // Control de Sidebar
  const sidebar = document.getElementById('sidebar-navy');
  const btnCollapse = document.getElementById('btn-toggle-sidebar');

    if (btnCollapse) {
    btnCollapse.addEventListener('click', () => {
      sidebar.classList.toggle('collapsed');
      if (window.map) {
        setTimeout(() => window.map.resize(), 250);
      }
    });
  }

  // Cierra todos los despliegues de la barra lateral (ninguno abierto por defecto)
  function cerrarSubmenus() {
    document.querySelectorAll('.objects-submenu').forEach(sub => sub.classList.remove('open'));
    document.querySelectorAll('#btn-add-fab, #btn-menu-tipos, #btn-menu-personalizacion').forEach(btn => btn.classList.remove('active'));
  }

  // Abre/cierra un despliegue: siempre queda abierto solo el que se pulsa
  function toggleSubmenu(idSubmenu, idBoton) {
    const submenu = document.getElementById(idSubmenu);
    const btn = document.getElementById(idBoton);
    if (!submenu || !btn) return;
    const abrir = !submenu.classList.contains('open');
    cerrarSubmenus();
    if (abrir) {
      submenu.classList.add('open');
      btn.classList.add('active');
    }
  }


  // -- Panel tecnico de objetos: barra recogida, modo ilimitado y GUARDAR ----
  let _panelAbierto = false;    // la barra arranca recogida: solo se ve el boton (+)
  let _ilimitado = null;        // null = ninguno seleccionado; true = ∞ Varios; false = uno solo
  let _pendientesPanel = 0;     // ultima cuenta de pendientes que anuncio el mapa

  function techHint(msg) {
    const el = document.getElementById('techHint');
    if (el) el.textContent = msg;
  }

  // Limpia el modo de colocacion: ni (+) ni (∞) quedan marcados como activos
  function resetModoPanel() {
    _ilimitado = null;
    const celda = document.getElementById('techIlimitado');
    if (celda) celda.classList.remove('active');
    // Por defecto: UNA colocación. Ilimitado solo si el usuario lo elige.
    if (window.FTTHMapa && FTTHMapa.setModoSimple) FTTHMapa.setModoSimple(true);
  }

  // (+) recoge / despliega la barra horizontal con todos los elementos
  function togglePanelObjetos() {
    const panel = document.getElementById('techPanel');
    if (!panel) return;
    _panelAbierto = !_panelAbierto;
    panel.classList.toggle('min', !_panelAbierto);
    if (_panelAbierto) {
      techHint(_ilimitado === true
        ? 'Ilimitados: elige un tipo y sigue haciendo clic en el mapa'
        : _ilimitado === false
          ? 'Uno solo: elige un tipo y se coloca un objeto'
          : 'Elige modo: ∞ Varios o una sola colocación');
    } else {
      // Al cerrar el panel sin guardar: resetear el modo
      resetModoPanel();
      techHint('Pulsa + para agregar objetos');
    }
  }

  // Elegir tipo: el resaltado negro de la celda lo hace FTTHMapa.seleccionarObjeto
  function elegirObjetoPanel(categoria) {
    if (window.FTTHMapa && FTTHMapa.seleccionarObjeto) FTTHMapa.seleccionarObjeto(categoria);
  }

  // (infinito): encendido = ilimitados · apagado = se coloca uno y se suelta el tipo
  function aplicarIlimitado() {
    if (_ilimitado === null) return;  // sin modo seleccionado: no tocar nada
    if (window.FTTHMapa && FTTHMapa.setModoSimple) FTTHMapa.setModoSimple(!_ilimitado);
    const celda = document.getElementById('techIlimitado');
    if (celda) celda.classList.toggle('active', _ilimitado);
  }

  function toggleIlimitado() {
    _ilimitado = (_ilimitado !== true);  // null/false → true; true → false
    aplicarIlimitado();
    techHint(_ilimitado
      ? 'Ilimitados: sigue colocando el mismo tipo hasta que lo sueltes'
      : 'Uno solo: se coloca un objeto y se suelta el tipo');
  }

  // GUARDAR: manda al servidor TODO lo que quedo pendiente en esta sesion
  async function guardarObjetosDock() {
    if (window.FTTHMapa && FTTHMapa.guardarObjetos) {
      await FTTHMapa.guardarObjetos();
    }
    // Tras guardar: cerrar la barra y resetear modo
    const panel = document.getElementById('techPanel');
    if (panel) panel.classList.add('min');
    _panelAbierto = false;
    resetModoPanel();
    techHint('Pulsa + para agregar objetos');
  }

  // El mapa avisa cuantos objetos estan pendientes: badge y boton encendido
  document.addEventListener('ftth-pendientes', (ev) => {
    _pendientesPanel = Number(ev.detail && ev.detail.n) || 0;
    const boton = document.getElementById('techGuardar');
    const badge = document.getElementById('techBadge');
    const badgeMin = document.getElementById('techBadgeMin');
    if (badge) {
      badge.textContent = String(_pendientesPanel);
      badge.style.display = _pendientesPanel > 0 ? 'flex' : 'none';
    }
    if (badgeMin) {
      badgeMin.textContent = String(_pendientesPanel);
      badgeMin.classList.toggle('mostrar', _pendientesPanel > 0);
    }
    if (boton) {
      boton.classList.toggle('ready', _pendientesPanel > 0);
      boton.classList.toggle('disabled', _pendientesPanel === 0);
    }
    if (_pendientesPanel > 0) {
      techHint(`${_pendientesPanel} objeto(s) sin guardar · pulsa + y luego GUARDAR`);
    }
  });

  // El modo arranca sin seleccionar: el usuario elige en cada apertura del panel

  
  // Helper global escapeHtml para evitar colisiones y asegurar renderizado
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
  window.escapeHtml = escapeHtml;

  function toggleSubmenuPersonalizacion() {
    toggleSubmenu('submenu-personalizacion', 'btn-menu-personalizacion');
  }

  function abrirModalColores() {
    document.getElementById('colores-modal')?.classList.remove('hidden');
  }

  function cerrarModalColores() {
    document.getElementById('colores-modal')?.classList.add('hidden');
  }

  function abrirModalPersonalizacionPlaceholder(titulo) {
    if (window.FTTHTipos && window.FTTHTipos.showToast) {
      window.FTTHTipos.showToast(`Módulo de ${titulo} en preparación (Personalización).`, 'info');
    } else {
      alert(`Módulo de ${titulo} en preparación.`);
    }
  }

  const GRUPOS_OZMAP_LABELS = {
    cables: 'Cables',
    splitters: 'Splitters',
    cajas: 'Cajas (NAP/Manga)',
    armarios: 'Armarios (POPs)',
    postes: 'Postes',
    ductos: 'Ductos',
    puertos_splitter: 'Puertos Splitter',
    clientes: 'Clientes/Inmuebles',
    general: 'General'
  };

  let _etiquetasModalList = [];

  async function abrirModalEtiquetas() {
    document.getElementById('etiquetas-modal')?.classList.remove('hidden');
    await cargarEtiquetasModal();
  }

  function cerrarModalEtiquetas() {
    document.getElementById('etiquetas-modal')?.classList.add('hidden');
  }

  async function cargarEtiquetasModal() {
    try {
      const pid = window.currentProjectId || 1;
      const url = window.apiUrl ? window.apiUrl(`/api/etiquetas?proyecto_id=${pid}`) : `/api/etiquetas?proyecto_id=${pid}`;
      const res = await fetch(url);
      if (res.ok) {
        _etiquetasModalList = await res.json();
        filtrarEtiquetasModal();
      }
    } catch (e) {
      console.error('Error cargando etiquetas:', e);
    }
  }

  function renderizarTablaEtiquetasModal(lista) {
    const tbody = document.getElementById('etiquetas-tabla-body');
    const badgeTotal = document.getElementById('etiquetas-total-badge');
    if (!tbody) return;

    if (badgeTotal) badgeTotal.textContent = `${lista.length} etiqueta${lista.length === 1 ? '' : 's'}`;

    if (!lista || lista.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px;">No se encontraron etiquetas para el filtro seleccionado</td></tr>';
      return;
    }

    tbody.innerHTML = lista.map(e => {
      const grupoKey = (e.grupo || 'general').toLowerCase();
      const grupoLabel = GRUPOS_OZMAP_LABELS[grupoKey] || grupoKey.toUpperCase();
      return `
        <tr>
          <td>
            <span class="etiqueta-badge-clean" style="display:inline-flex;align-items:center;gap:8px;padding:3px 10px;border:1px solid #e2e8f0;border-radius:6px;background:#ffffff;">
              <span style="width:10px;height:10px;border-radius:50%;background:${e.color || '#0284c7'};flex-shrink:0;box-shadow:0 0 0 1px rgba(0,0,0,0.15);"></span>
              <span style="font-size:12px;font-weight:600;color:#0f172a;">${escapeHtml(e.nombre)}</span>
            </span>
          </td>
          <td>
            <span style="display:inline-block;padding:2px 8px;border-radius:10px;background:#f1f5f9;color:#334155;font-size:11px;font-weight:600;border:1px solid #cbd5e1;">
              ${escapeHtml(grupoLabel)}
            </span>
          </td>
          <td>
            <span style="font-family:monospace;font-size:11px;color:#475569;">${e.color || '#0284c7'}</span>
          </td>
          <td style="text-align:right;">
            <button type="button" data-etiqueta-id="${e.id}" data-etiqueta-nombre="${escapeHtml(e.nombre)}" title="Eliminar etiqueta" style="background:transparent;border:none;color:#ef4444;cursor:pointer;padding:4px 8px;border-radius:4px;">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function filtrarEtiquetasModal() {
    const query = (document.getElementById('etiquetas-filtro')?.value || '').toLowerCase().trim();
    const grupoFiltro = (document.getElementById('etiquetas-filtro-grupo')?.value || '').toLowerCase().trim();
    
    let filtradas = _etiquetasModalList || [];
    if (grupoFiltro) {
      filtradas = filtradas.filter(e => (e.grupo || '').toLowerCase() === grupoFiltro || (e.grupo || '').toLowerCase() === 'general');
    }
    if (query) {
      filtradas = filtradas.filter(e => (e.nombre || '').toLowerCase().includes(query));
    }
    renderizarTablaEtiquetasModal(filtradas);
  }

  async function editarEtiquetaModal(id) {
    const e = (_etiquetasModalList || []).find(x => x.id === id);
    if (!e) return;
    const nuevoNom = prompt('Nuevo nombre de la etiqueta:', e.nombre);
    if (nuevoNom === null) return;
    const nomLimpio = nuevoNom.trim();
    if (!nomLimpio) {
      alert('El nombre no puede estar vacío');
      return;
    }
    const nuevoCol = prompt('Nuevo color hexadecimal (ej. #8b4513):', e.color || '#0284c7');
    if (nuevoCol === null) return;
    const colLimpio = nuevoCol.trim() || e.color || '#0284c7';

    try {
      const url = window.apiUrl ? window.apiUrl(`/api/etiquetas/${id}`) : `/api/etiquetas/${id}`;
      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: nomLimpio, color: colLimpio, grupo: e.grupo })
      });
      if (res.ok) {
        const resultado = await res.json();
        await cargarEtiquetasModal();
        if (window.registrarColorEtiqueta) window.registrarColorEtiqueta(nomLimpio, colLimpio);
        if (window.FTTHMapa && window.FTTHMapa.cargarTodosElementos) window.FTTHMapa.cargarTodosElementos();
        if (window.FTTHPopPapel && window.FTTHPopPapel.recargarNodoActual) window.FTTHPopPapel.recargarNodoActual();
        if (typeof window.updateUI === 'function') window.updateUI();
        if (window.FTTHTipos && window.FTTHTipos.showToast) {
          window.FTTHTipos.showToast(`✓ Etiqueta actualizada y sincronizada en elementos`, 'success');
        }
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Error al actualizar etiqueta');
      }
    } catch (_) {
      alert('Error de conexión al actualizar etiqueta');
    }
  }

  async function crearEtiquetaDesdeModal() {
    const inputNom = document.getElementById('nueva-etiqueta-nombre');
    const inputCol = document.getElementById('nueva-etiqueta-color');
    const selGrupo = document.getElementById('nueva-etiqueta-grupo');
    const nom = (inputNom?.value || '').trim();
    if (!nom) {
      alert('Ingrese un nombre para la etiqueta');
      return;
    }
    const col = inputCol?.value || '#0284c7';
    const grp = selGrupo?.value || 'cables';
    const pid = window.currentProjectId || 1;

    try {
      const url = window.apiUrl ? window.apiUrl('/api/etiquetas') : '/api/etiquetas';
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: nom, color: col, grupo: grp, proyecto_id: pid })
      });
      if (res.ok) {
        if (inputNom) inputNom.value = '';
        await cargarEtiquetasModal();
        if (window.FTTHTipos && window.FTTHTipos.showToast) {
          window.FTTHTipos.showToast(`✓ Etiqueta "${nom}" guardada en grupo ${GRUPOS_OZMAP_LABELS[grp] || grp}`, 'success');
        }
      } else {
        const err = await res.json();
        alert(err.detail || 'Error al guardar la etiqueta');
      }
    } catch (e) {
      alert('Error al conectar con el servidor');
    }
  }

  async function eliminarEtiquetaModal(id, nombre) {
    if (!confirm(`¿Eliminar la etiqueta "${nombre}" del catálogo global?`)) return;
    try {
      const url = window.apiUrl ? window.apiUrl(`/api/etiquetas/${id}`) : `/api/etiquetas/${id}`;
      const res = await fetch(url, { method: 'DELETE' });
      if (res.ok) {
        await cargarEtiquetasModal();
        if (window.FTTHTipos && window.FTTHTipos.showToast) {
          window.FTTHTipos.showToast(`Etiqueta "${nombre}" eliminada`, 'info');
        }
      }
    } catch (e) {
      alert('Error al eliminar etiqueta');
    }
  }

  // Modales
  function openDashboardModal() {
    document.getElementById('dashboard-modal').classList.remove('hidden');
  }

  function closeDashboardModal() {
    document.getElementById('dashboard-modal').classList.add('hidden');
  }

  // Inicializaci�n
  document.addEventListener('DOMContentLoaded', () => {
    FTTHTipos.init();
    FTTHCarpetas.init();
    if (window.FTTHPersonalizacion && typeof FTTHPersonalizacion.init === 'function') FTTHPersonalizacion.init();

    const tryInitMapa = () => {
      if (window.map && typeof window.map.isStyleLoaded === 'function' && window.map.isStyleLoaded()) {
        FTTHMapa.init();
      } else {
        setTimeout(tryInitMapa, 200);
      }
    };
    tryInitMapa();

    // Enlazar los 8 botones de objetos del submen� para colocaci�n directa en el mapa
    document.querySelectorAll('.sub-obj-btn[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.cat;
        if (window.FTTHMapa && FTTHMapa.seleccionarObjeto) {
          FTTHMapa.seleccionarObjeto(cat);
        }
      });
    });

    document.getElementById('btn-close-properties')?.addEventListener('click', () => {
      document.getElementById('element-properties-modal').classList.add('hidden');
    });

    // Conexiones del nuevo modal de propiedades avanzado
    const propSaveBtn = document.getElementById('prop-btn-save');
    if (propSaveBtn) propSaveBtn.addEventListener('click', () => FTTHMapa.guardarPropiedadesElemento());
    const propCloseBtn = document.getElementById('prop-btn-close');
    if (propCloseBtn) propCloseBtn.addEventListener('click', () => document.getElementById('element-properties-modal').classList.add('hidden'));

    let isPropCardMaximized = false;
    let prevPropCardStyle = null;
    const propCardEl = document.getElementById('prop-modal-container');
    document.getElementById('prop-btn-expand')?.addEventListener('click', () => {
      if (!propCardEl) return;
      isPropCardMaximized = !isPropCardMaximized;
      if (isPropCardMaximized) {
        prevPropCardStyle = {
          width: propCardEl.style.width,
          height: propCardEl.style.height,
          maxWidth: propCardEl.style.maxWidth,
          maxHeight: propCardEl.style.maxHeight,
          borderRadius: propCardEl.style.borderRadius
        };
        propCardEl.style.transition = 'none';
        propCardEl.style.width = 'calc(100vw - 20px)';
        propCardEl.style.height = 'calc(100vh - 20px)';
        propCardEl.style.maxWidth = '100vw';
        propCardEl.style.maxHeight = '100vh';
        propCardEl.style.borderRadius = '8px';
      } else if (prevPropCardStyle) {
        propCardEl.style.transition = 'none';
        propCardEl.style.width = prevPropCardStyle.width || '';
        propCardEl.style.height = prevPropCardStyle.height || '';
        propCardEl.style.maxWidth = prevPropCardStyle.maxWidth || '';
        propCardEl.style.maxHeight = prevPropCardStyle.maxHeight || '';
        propCardEl.style.borderRadius = prevPropCardStyle.borderRadius || '';
      }
      if (window.FTTHMapa && typeof window.FTTHMapa.placePropIndicator === 'function') {
        window.FTTHMapa.placePropIndicator();
      }
    });

    // Pesta�as del modal de propiedades
    document.querySelectorAll('.prop-tab-button').forEach(btn => {
      btn.addEventListener('click', () => FTTHMapa.switchPropTab(btn.dataset.propTab));
    });

    // Sin desenfoque de mapa y redimensionamiento hasta -80% (20% mínimo) para todas las ventanas emergentes
    (function initGlobalPopupResize80() {
      const styleEl = document.createElement('style');
      styleEl.id = 'global-no-blur-resize80-style';
      styleEl.textContent = `
        *, *::before, *::after {
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        #pop-papel-modal,
        #element-properties-modal,
        #armario-props-modal,
        #tipos-modal,
        #personalizacion-modal,
        #etiquetas-modal,
        #colores-modal,
        #dashboard-modal {
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        #oz-v7-main-win,
        #prop-modal-container,
        #fsi-aside,
        #ffi-aside,
        #armario-props-card,
        .tipos-modal-content,
        .pers-modal-content {
          min-width: 180px !important;
          min-height: 120px !important;
        }
        .agy-uni-resizer { position: absolute; z-index: 99999; touch-action: none; }
        .agy-uni-resizer-n  { top: -6px; left: 10px; right: 10px; height: 11px; cursor: ns-resize; }
        .agy-uni-resizer-s  { bottom: -6px; left: 10px; right: 10px; height: 11px; cursor: ns-resize; }
        .agy-uni-resizer-e  { top: 10px; bottom: 10px; right: -6px; width: 11px; cursor: ew-resize; }
        .agy-uni-resizer-w  { top: 10px; bottom: 10px; left: -6px; width: 11px; cursor: ew-resize; }
        .agy-uni-resizer-ne { top: -7px; right: -7px; width: 14px; height: 14px; cursor: nesw-resize; }
        .agy-uni-resizer-nw { top: -7px; left: -7px; width: 14px; height: 14px; cursor: nwse-resize; }
        .agy-uni-resizer-se { bottom: -7px; right: -7px; width: 14px; height: 14px; cursor: nwse-resize; }
        .agy-uni-resizer-sw { bottom: -7px; left: -7px; width: 14px; height: 14px; cursor: nesw-resize; }
      `;
      document.head.appendChild(styleEl);

      function attachResizersToPopup(winEl) {
        if (!winEl || winEl.__agyResize80Attached || winEl.id === 'oz-v7-main-win') return;
        winEl.__agyResize80Attached = true;
        const pos = getComputedStyle(winEl).position;
        if (pos === 'static') winEl.style.position = 'relative';
        ['n','s','e','w','ne','nw','se','sw'].forEach(dir => {
          const h = document.createElement('div');
          h.className = `agy-uni-resizer agy-uni-resizer-${dir}`;
          h.dataset.uniResize = dir;
          winEl.appendChild(h);
          h.addEventListener('pointerdown', e => {
            e.preventDefault();
            e.stopPropagation();
            const startRect = winEl.getBoundingClientRect();
            const startX = e.clientX;
            const startY = e.clientY;
            const minW = Math.max(180, Math.round(window.innerWidth * 0.18));
            const minH = Math.max(120, Math.round(window.innerHeight * 0.18));
            try { h.setPointerCapture(e.pointerId); } catch (_) {}
            const onMove = ev => {
              const dx = ev.clientX - startX;
              const dy = ev.clientY - startY;
              let newW = startRect.width;
              let newH = startRect.height;
              if (dir.includes('e')) newW = startRect.width + dx;
              if (dir.includes('w')) newW = startRect.width - dx;
              if (dir.includes('s')) newH = startRect.height + dy;
              if (dir.includes('n')) newH = startRect.height - dy;
              newW = Math.max(minW, Math.min(window.innerWidth - 10, Math.round(newW)));
              newH = Math.max(minH, Math.min(window.innerHeight - 10, Math.round(newH)));
              winEl.style.width = `${newW}px`;
              winEl.style.height = `${newH}px`;
              winEl.style.maxWidth = '100vw';
              winEl.style.maxHeight = '100vh';
            };
            const onUp = ev => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              try { h.releasePointerCapture(ev.pointerId); } catch (_) {}
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          });
        });
      }

      const selectors = '#prop-modal-container, #fsi-aside, #ffi-aside, #armario-props-card, .tipos-modal-content, .pers-modal-content';
      const scanPopups = () => document.querySelectorAll(selectors).forEach(attachResizersToPopup);
      scanPopups();
      new MutationObserver(scanPopups).observe(document.body, { childList: true, subtree: true });
    })();
  });
