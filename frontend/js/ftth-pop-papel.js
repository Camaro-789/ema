/**
 * Papel dinámico POP/nodo, basado visualmente en pop_gestor_v25.html.
 *
 * El lienzo usa el modelo visual de pop_gestor_v25.html, pero sus elementos
 * proceden del DTO real de Map OLT. Las conexiones se incorporan por fases.
 */
const FTTHPopPapel = (() => {
  const EIA598_BUFFERS = [
    { num: 1, name: 'Azul', hex: '#2563eb' },
    { num: 2, name: 'Naranja', hex: '#ea580c' },
    { num: 3, name: 'Verde', hex: '#16a34a' },
    { num: 4, name: 'Marrón', hex: '#854d0e' },
    { num: 5, name: 'Gris', hex: '#64748b' },
    { num: 6, name: 'Blanco', hex: '#f8fafc', border: '#cbd5e1' },
    { num: 7, name: 'Rojo', hex: '#dc2626' },
    { num: 8, name: 'Negro', hex: '#09090b' },
    { num: 9, name: 'Amarillo', hex: '#eab308' },
    { num: 10, name: 'Violeta', hex: '#9333ea' },
    { num: 11, name: 'Rosa', hex: '#ec4899' },
    { num: 12, name: 'Aqua', hex: '#06b6d4' }
  ];
  let modal = null;
  let activeTab = 'rack';
  let zoom = 1;
  let lampOn = false;
  let torchDirection = null;
  let dragging = null;
  let current = null;
  let nodeData = null;
  let splitterTypes = [];
  let catalogTypes = {};
  let cablePositions = {};
  let devicePositions = {};
  let closedBuffers = new Set();
  let connectionWaypoints = {};
  let activeLineKey = null;
  let activeTool = null;
  let activeTorchKeys = new Set();
  let activeTorchTrace = null;
  let currentTorchSeq = 0;
  let commOn = false;
  let showPowerBadges = false;
  let activeRightTab = null;
  let isWinMaximized = false;
  let savedWinRect = null;
  let boxPropsData = null;
  let boxCatalogoTags = [];
  const nodeCache = new Map();
  let cachedCatalogPromise = null;

  // Pila de Deshacer y Rehacer (Undo / Redo)
  const undoStack = [];
  const redoStack = [];
  const MAX_HISTORY = 40;

  function pushUndo(action) {
    redoStack.length = 0;
    undoStack.push(action);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    actualizarBotonesUndoRedo();
  }

  function cerrarPanelDerechoV7() {
    activeRightTab = null;
    if (!modal) return;
    const drawer = modal.querySelector('#oz-v7-right-drawer');
    if (drawer) drawer.classList.add('is-closed');
    modal.querySelectorAll('[data-right-tab]').forEach(b => b.classList.remove('is-active'));
  }

  function abrirPestanaDerechaV7(tabName) {
    if (!modal) return;
    const drawer = modal.querySelector('#oz-v7-right-drawer');
    if (activeRightTab === tabName && drawer && !drawer.classList.contains('is-closed')) {
      cerrarPanelDerechoV7();
      return;
    }
    activeRightTab = tabName;
    if (drawer) drawer.classList.remove('is-closed');
    modal.querySelectorAll('[data-right-tab]').forEach(b => {
      b.classList.toggle('is-active', b.dataset.rightTab === tabName);
    });
    const titles = {
      props: '⠿ PROPIEDADES DE CAJA',
      history: '⠿ HISTORIAL DE MODIFICACIONES',
      images: '⠿ CARGAR IMÁGENES',
      pending: '⠿ PENDIENTES DE CAJA'
    };
    const eyebrow = modal.querySelector('#oz-v7-drawer-eyebrow');
    if (eyebrow) eyebrow.textContent = titles[tabName] || '⠿ PANEL DE CAJA';
    ['props', 'history', 'images', 'pending'].forEach(k => {
      const pane = modal.querySelector(`#oz-v7-pane-${k}`);
      if (pane) pane.classList.toggle('hidden', k !== tabName);
    });
    cargarDatosPanelDerechoV7();
  }

  async function cargarDatosPanelDerechoV7(forceFetch = false) {
    if (!current || !current.id || !modal) return;
    const pid = window.currentProjectId || (nodeData && nodeData.nodo && nodeData.nodo.proyecto_id) || 1;
    if (!boxPropsData || boxPropsData._elemId !== current.id || forceFetch) {
      let elemProps = (nodeData && nodeData.nodo && nodeData.nodo.propiedades_instancia) || {};
      let tipoNom = (current && current.tipoNombre) || tituloCategoria(current.categoria);
      // `tipoIdActual` se usa para armar boxPropsData FUERA del try; si se
      // declara dentro, el panel revienta con "tipoIdActual is not defined".
      let tipoIdActual = (nodeData && nodeData.nodo && nodeData.nodo.tipo_id) || null;
      try {
        const [eRes, tRes] = await Promise.all([
          fetch(apiUrl(`/api/elementos/${current.id}`)),
          fetch(apiUrl(`/api/etiquetas?grupo=cajas&proyecto_id=${pid}`))
        ]);
        if (eRes.ok) {
          const feat = await eRes.json();
          const fp = (feat && feat.properties) || {};
          elemProps = fp.propiedades_instancia || elemProps;
          tipoNom = fp.tipo_nombre || tipoNom;
          tipoIdActual = fp.tipo_id || tipoIdActual;
        }
        if (tRes.ok) {
          const tagsArr = await tRes.json();
          if (Array.isArray(tagsArr)) boxCatalogoTags = tagsArr;
        }
      } catch (e) {
        console.warn('Error cargando propiedades de caja v7:', e);
      }
      const rawTags = Array.isArray(elemProps.etiquetas)
        ? [...elemProps.etiquetas]
        : (elemProps.etiqueta ? [elemProps.etiqueta] : []);
      boxPropsData = {
        _elemId: current.id,
        tipo_id: tipoIdActual,
        nombre: elemProps.nombre || elemProps.name || (nodeData && nodeData.nodo && nodeData.nodo.nombre) || tipoNom || `Caja #${current.id}`,
        tipo: tipoNom,
        instalacion: elemProps.instalacion || 'Aérea / Poste',
        estado: elemProps.estado_implantacion || elemProps.estado || 'Implantado',
        certificada: elemProps.certificada !== false,
        etiquetas: rawTags,
        etiquetas_colores: elemProps.etiquetas_colores || {},
        observaciones: elemProps.observaciones || '',
        imagenes: Array.isArray(elemProps.imagenes) ? [...elemProps.imagenes] : [],
        pendientes: Array.isArray(elemProps.pendientes) ? [...elemProps.pendientes] : []
      };
    }

    const inpNombre = modal.querySelector('#oz-v7-prop-nombre');
    const inpTipo = modal.querySelector('#oz-v7-prop-tipo');
    const inpInst = modal.querySelector('#oz-v7-prop-instalacion');
    const selEstado = modal.querySelector('#oz-v7-prop-estado');
    const chkCert = modal.querySelector('#oz-v7-prop-certificada');
    const txtObs = modal.querySelector('#oz-v7-prop-obs');
    const drawerTitle = modal.querySelector('#oz-v7-drawer-title');
    const headerTitle = modal.querySelector('#oz-v7-header-title');

    if (inpNombre) inpNombre.value = boxPropsData.nombre || '';
    if (inpTipo) {
      const cat = current.categoria || 'cajanap';
      const urlTipos = apiUrl(`/api/tipos/${cat}?proyecto_id=${pid}`);
      fetch(urlTipos).then(r => r.ok ? r.json() : []).then(tipos => {
        const list = Array.isArray(tipos) ? tipos : [];
        let h = '';
        list.forEach(t => {
          const tName = t.nombre_id || t.nombre || `Tipo #${t.id}`;
          h += `<option value="${t.id}">${esc(tName)}</option>`;
        });
        inpTipo.innerHTML = h;
        if (boxPropsData.tipo_id) {
          inpTipo.value = String(boxPropsData.tipo_id);
        } else {
          const match = list.find(t => (t.nombre_id || '').toLowerCase() === (boxPropsData.tipo || '').toLowerCase());
          if (match) inpTipo.value = String(match.id);
        }
      }).catch(err => console.warn('Error cargando catálogo de tipos:', err));
    }
    if (inpInst) inpInst.value = boxPropsData.instalacion || 'Aérea / Poste';
    if (selEstado) selEstado.value = boxPropsData.estado || 'Implantado';
    if (chkCert) chkCert.checked = !!boxPropsData.certificada;
    if (txtObs) txtObs.value = boxPropsData.observaciones || '';
    if (drawerTitle && boxPropsData.nombre) drawerTitle.textContent = boxPropsData.nombre;
    if (headerTitle && boxPropsData.nombre) headerTitle.textContent = boxPropsData.nombre;

    renderizarEtiquetasCajaV7();
    renderizarImagenesCajaV7();
    renderizarPendientesCajaV7();
    renderizarHistorialCajaV7();
  }

  async function renderizarHistorialCajaV7() {
    if (!modal || !current || !current.id) return;
    const listEl = modal.querySelector('#oz-v7-history-list');
    if (!listEl) return;
    let entries = [];
    try {
      const res = await fetch(apiUrl(`/api/elementos/${current.id}/historial`));
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) entries = data;
      }
    } catch (_) {}

    if (!entries.length) {
      const ahora = new Date().toLocaleString();
      entries = [
        {
          usuario: 'admin',
          accion: 'Actualización de Caja / Diagrama',
          fecha: ahora,
          detalle: `${(boxPropsData && boxPropsData.nombre) || ('Caja #' + current.id)} · Estado: ${(boxPropsData && boxPropsData.estado) || 'Implantado'}`
        }
      ];
    }

    listEl.innerHTML = entries.slice(0, 15).map(item => {
      const user = item.usuario || item.user || 'admin';
      const acc = item.accion || item.action || item.tipo || 'Modificación';
      const fec = item.fecha || item.created_at || item.cambiado_en || '';
      const det = item.detalle || item.actualizacion || item.descripcion || '';
      return `
        <div style="padding:8px 10px; background:#f8fafc; border:1px solid #cbd5e1; border-left:3px solid #0284c7; margin-bottom:6px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <span style="font-size:11px; font-weight:800; color:#0f172a;">${esc(acc)}</span>
            <span style="font-size:9.5px; font-weight:700; color:#0284c7; background:#e0f2fe; padding:1px 6px;">${esc(user)}</span>
          </div>
          ${det ? `<div style="font-size:10.5px; color:#334155; margin-top:3px;">${esc(typeof det === 'object' ? JSON.stringify(det) : det)}</div>` : ''}
          ${fec ? `<div style="font-size:9.5px; color:#64748b; margin-top:3px;">🕒 ${esc(fec)}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  function renderizarEtiquetasCajaV7() {
    if (!modal || !boxPropsData) return;
    const wrap = modal.querySelector('#oz-v7-prop-tags-wrap');
    const sel = modal.querySelector('#oz-v7-prop-tag-select');
    if (!wrap || !sel) return;

    const tags = boxPropsData.etiquetas || [];
    if (!tags.length) {
      wrap.innerHTML = '<span style="color:#94a3b8; font-style:italic; font-size:11px;">Sin etiquetas asignadas</span>';
    } else {
      wrap.innerHTML = tags.map(t => {
        const found = (boxCatalogoTags || []).find(e => String(e.nombre || '').toLowerCase() === String(t).toLowerCase());
        const col = (found && found.color) || (boxPropsData.etiquetas_colores && boxPropsData.etiquetas_colores[t]) || '#0284c7';
        return `<span style="display:inline-flex; align-items:center; gap:5px; padding:2px 7px; font-size:10.5px; font-weight:700; color:#fff; background:${col};">` +
               `<span>${esc(t)}</span>` +
               `<span data-v7-rem-tag="${esc(t)}" style="cursor:pointer; font-weight:800; opacity:0.9;">&times;</span>` +
               `</span>`;
      }).join('');
    }

    const used = new Set(tags.map(t => String(t).toLowerCase()));
    const avail = (boxCatalogoTags || []).filter(e => e && e.nombre && !used.has(String(e.nombre).toLowerCase()));
    sel.innerHTML = '<option value="">+ Seleccionar etiqueta...</option>' +
      avail.map(e => `<option value="${esc(e.nombre)}">${esc(e.nombre)}</option>`).join('');
  }

  function renderizarImagenesCajaV7() {
    if (!modal || !boxPropsData) return;
    const listEl = modal.querySelector('#oz-v7-images-list');
    if (!listEl) return;
    const imgs = boxPropsData.imagenes || [];
    if (!imgs.length) {
      listEl.innerHTML = '<div style="padding:12px; text-align:center; color:#94a3b8; font-size:11px; background:#f8fafc; border:1px solid #e2e8f0;">No hay imágenes cargadas en esta caja.</div>';
      return;
    }
    listEl.innerHTML = imgs.map(img => `
      <div style="display:flex; align-items:center; gap:8px; padding:6px 8px; background:#f8fafc; border:1px solid #cbd5e1; margin-bottom:6px;">
        <img src="${esc(img.dataUrl || '')}" alt="${esc(img.nombre)}" style="width:42px; height:42px; object-fit:cover; border:1px solid #94a3b8; flex-shrink:0; background:#fff;">
        <div style="flex:1; min-width:0;">
          <div style="font-size:11px; font-weight:700; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(img.nombre || 'Imagen')}</div>
          <div style="font-size:9.5px; color:#64748b;">${esc(img.fecha || '')}</div>
        </div>
        <button type="button" data-v7-del-img="${esc(img.id)}" title="Eliminar imagen" style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; width:24px; height:24px; font-weight:800; cursor:pointer;">&times;</button>
      </div>
    `).join('');
  }

  function renderizarPendientesCajaV7() {
    if (!modal || !boxPropsData) return;
    const listEl = modal.querySelector('#oz-v7-pending-list');
    if (!listEl) return;
    const pends = boxPropsData.pendientes || [];
    if (!pends.length) {
      listEl.innerHTML = '<div style="padding:12px; text-align:center; color:#94a3b8; font-size:11px; background:#f8fafc; border:1px solid #e2e8f0;">Sin pendientes registrados.</div>';
      return;
    }
    listEl.innerHTML = pends.map(p => `
      <div style="display:flex; align-items:flex-start; gap:8px; padding:7px 8px; background:${p.completado ? '#f0fdf4' : '#f8fafc'}; border:1px solid ${p.completado ? '#86efac' : '#cbd5e1'}; margin-bottom:6px;">
        <input type="checkbox" data-v7-toggle-pend="${esc(p.id)}" ${p.completado ? 'checked' : ''} style="margin-top:2px; cursor:pointer;">
        <div style="flex:1; min-width:0;">
          <div style="font-size:11.5px; font-weight:600; color:${p.completado ? '#15803d' : '#0f172a'}; ${p.completado ? 'text-decoration:line-through;' : ''}">${esc(p.texto)}</div>
          <div style="font-size:9.5px; color:#64748b; margin-top:2px;">${esc(p.fecha || '')}</div>
        </div>
        <button type="button" data-v7-del-pend="${esc(p.id)}" title="Eliminar pendiente" style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; width:22px; height:22px; font-weight:800; cursor:pointer; line-height:1;">&times;</button>
      </div>
    `).join('');
  }

  function leerInputsPropiedadesCajaV7() {
    if (!modal || !boxPropsData) return;
    const inpNombre = modal.querySelector('#oz-v7-prop-nombre');
    const selEstado = modal.querySelector('#oz-v7-prop-estado');
    const chkCert = modal.querySelector('#oz-v7-prop-certificada');
    const txtObs = modal.querySelector('#oz-v7-prop-obs');
    if (inpNombre && inpNombre.value.trim()) boxPropsData.nombre = inpNombre.value.trim();
    if (selEstado) boxPropsData.estado = selEstado.value;
    if (chkCert) boxPropsData.certificada = chkCert.checked;
    if (txtObs) boxPropsData.observaciones = txtObs.value;
  }

  async function guardarPropiedadesCajaV7(silent = false) {
    if (!current || !current.id) return false;
    if (!boxPropsData) await cargarDatosPanelDerechoV7();
    leerInputsPropiedadesCajaV7();
    if (!boxPropsData) return false;

    const coloresMap = { ...(boxPropsData.etiquetas_colores || {}) };
    (boxPropsData.etiquetas || []).forEach(t => {
      const found = (boxCatalogoTags || []).find(e => String(e.nombre || '').toLowerCase() === String(t).toLowerCase());
      if (found && found.color) coloresMap[t] = found.color;
    });

    const selTipoElem = modal.querySelector('#oz-v7-prop-tipo');
    const nuevoTipoId = selTipoElem && selTipoElem.value ? Number(selTipoElem.value) : null;
    const payload = {
      tipo_id: nuevoTipoId || undefined,
      propiedades_instancia: {
        nombre: boxPropsData.nombre,
        name: boxPropsData.nombre,
        estado_implantacion: boxPropsData.estado,
        certificada: boxPropsData.certificada,
        etiquetas: boxPropsData.etiquetas,
        etiquetas_colores: coloresMap,
        observaciones: boxPropsData.observaciones,
        imagenes: boxPropsData.imagenes,
        pendientes: boxPropsData.pendientes,
        diagrama_lienzo: lienzoPapel()
      }
    };

    try {
      const res = await fetch(apiUrl(`/api/elementos/${current.id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('No se pudieron guardar las propiedades de la caja.');
      current.tipoNombre = boxPropsData.nombre;
      const headerTitle = modal && modal.querySelector('#oz-v7-header-title');
      const drawerTitle = modal && modal.querySelector('#oz-v7-drawer-title');
      if (headerTitle) headerTitle.textContent = boxPropsData.nombre;
      if (drawerTitle) drawerTitle.textContent = boxPropsData.nombre;
      if (!silent) mostrarAviso('✓ Propiedades y diagrama de la caja guardados en el servidor.', 'success');
      return true;
    } catch (err) {
      if (!silent) mostrarAviso(err.message || 'Error guardando propiedades.', 'error');
      return false;
    }
  }

  function mostrarSelectorSwitch() {
    const getSwitches = (window.FTTHTipos && window.FTTHTipos.getTipos)
      ? window.FTTHTipos.getTipos('switches')
      : Promise.resolve((catalogTypes && catalogTypes.switches) || []);
    getSwitches.then(tipos => {
      const disponibles = Array.isArray(tipos) ? tipos : [];
      const existing = modal.querySelector('.pop-paper-switch-picker');
      if (existing) existing.remove();
      const picker = document.createElement('div');
      picker.className = 'pop-paper-splitter-picker pop-paper-switch-picker';
      modal.querySelector('.pop-paper-shell').appendChild(picker);
      const opts = disponibles.length
        ? disponibles.map(t => `<option value="${t.id}">${esc(t.nombre_id || t.nombre || `Switch #${t.id}`)}</option>`).join('')
        : `<option value="0">Switch Óptico / Ethernet 8 Puertos (Estándar)</option>`;
      picker.innerHTML = `<b>Agregar Switch al diagrama</b>
        <label>Modelo de Switch</label>
        <select data-switch-type>${opts}</select>
        <div class="pop-paper-picker-actions">
          <button type="button" data-switch-cancel>Cancelar</button>
          <button type="button" class="is-dark" data-switch-add>Añadir</button>
        </div>`;
      picker.querySelector('[data-switch-cancel]').onclick = () => picker.remove();
      picker.querySelector('[data-switch-add]').onclick = async () => {
        const tipoId = Number(picker.querySelector('[data-switch-type]').value);
        try {
          const body = tipoId > 0 ? { tipo: 'switch', tipo_id: tipoId } : { tipo: 'switch', puertos_in: 1, puertos_out: 8 };
          const response = await fetch(apiUrl(`/api/elementos/${current.id}/dispositivos`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.detail || 'No se pudo agregar el switch.');
          picker.remove();
          await cargarNodo();
          mostrarAviso('Switch agregado y guardado en la base de datos.', 'success');
        } catch (error) {
          mostrarAviso(error.message, 'error');
        }
      };
    }).catch(err => mostrarAviso(err.message || 'No se pudo cargar catálogo de switches.', 'error'));
  }

  function mostrarModalInformacionV7(titulo, subtitulo, contenidoHtml) {
    if (!modal) return;
    const prev = modal.querySelector('#oz-v7-info-dialog');
    if (prev) prev.remove();
    const dlg = document.createElement('div');
    dlg.id = 'oz-v7-info-dialog';
    dlg.style.cssText = 'position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:540px; max-width:92%; max-height:80%; background:#ffffff; border:2px solid #0f172a; box-shadow:0 20px 50px rgba(0,0,0,0.35); z-index:260000; display:flex; flex-direction:column; font-family:inherit;';
    dlg.innerHTML = `
      <div style="background:linear-gradient(135deg,#0284c7,#0f172a); color:#fff; padding:9px 14px; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <div style="font-size:9.5px; font-weight:800; text-transform:uppercase; color:#bae6fd; letter-spacing:0.6px;">${esc(subtitulo)}</div>
          <div style="font-size:13px; font-weight:800;">${esc(titulo)}</div>
        </div>
        <button type="button" data-v7-dlg-close style="background:none; border:none; color:#fff; font-size:18px; font-weight:800; cursor:pointer; line-height:1;">&times;</button>
      </div>
      <div style="padding:14px; overflow-y:auto; font-size:11.5px; color:#1e293b; flex:1;">
        ${contenidoHtml}
      </div>
      <div style="padding:8px 14px; background:#f8fafc; border-top:1px solid #cbd5e1; display:flex; justify-content:flex-end;">
        <button type="button" data-v7-dlg-close style="padding:5px 14px; background:#0f172a; color:#fff; border:none; font-size:11px; font-weight:800; cursor:pointer; text-transform:uppercase;">Cerrar</button>
      </div>
    `;
    modal.querySelector('.pop-paper-shell').appendChild(dlg);
    dlg.querySelectorAll('[data-v7-dlg-close]').forEach(b => b.onclick = () => dlg.remove());
  }

  function mostrarModalOtdrV7(dir, preselectedCableId) {
    const isLeft = dir === 'left';
    torchDirection = dir;
    lampOn = true;
    modal.querySelectorAll('[data-action="lamp"]').forEach(b => b.classList.add('is-on'));
    modal.querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]')
      .forEach(item => item.classList.toggle('is-active', item.dataset.tool === `torch-${dir}`));
    modal.classList.toggle('torching-left', isLeft);
    modal.classList.toggle('torching-right', !isLeft);
    dibujarConexiones();

    const hilos = (nodeData && nodeData.hilos) || [];
    const puertos = (nodeData && nodeData.puertos) || [];
    const empalmes = (nodeData && nodeData.empalmes) || [];
    const ladoFiltro = isLeft ? 'entrada' : 'salida';
    const hilosLado = hilos.filter(h => String(h.lado || 'entrada').toLowerCase() === ladoFiltro);
    const conLuz = hilosLado.filter(h => h.potencia_dbm != null || (h.trazabilidad && h.trazabilidad.origen_resumen));
    const muestra = conLuz.length ? conLuz : hilosLado.slice(0, 6);

    // Obtener todos los cables del diagrama y del inventario conectados a este nodo
    const cablesDiagrama = agruparCables();
    const cablesMapa = (window.FTTHMapa && typeof window.FTTHMapa.obtenerCablesDeNodo === 'function')
      ? window.FTTHMapa.obtenerCablesDeNodo(current.id)
      : [];

    const cablesMap = new Map();
    cablesDiagrama.forEach(c => {
      cablesMap.set(Number(c.id), {
        id: Number(c.id),
        nombre: c.nombreVisible || c.nombre || `Cable #${c.id}`,
        lado: c.lado || 'entrada',
        hilosCount: (c.fibras && c.fibras.length) || 0
      });
    });
    cablesMapa.forEach(c => {
      if (!cablesMap.has(Number(c.id))) {
        cablesMap.set(Number(c.id), {
          id: Number(c.id),
          nombre: c.nombre || `Cable #${c.id}`,
          lado: c.lado || 'entrada',
          hilosCount: 0
        });
      }
    });

    const todosCables = Array.from(cablesMap.values());
    const cablesLado = todosCables.filter(c => String(c.lado).toLowerCase() === ladoFiltro);
    const cablesPrioritarios = cablesLado.length ? cablesLado : todosCables;

    const cablesOpts = todosCables.length ? todosCables.map((c, idx) => {
      const isSel = preselectedCableId ? (String(c.id) === String(preselectedCableId)) : (cablesPrioritarios[0] && cablesPrioritarios[0].id === c.id);
      const ladoBadge = c.lado === 'salida' ? 'Lado Salida / Clientes' : 'Lado Entrada / OLT';
      return `<option value="${c.id}" ${isSel ? 'selected' : ''}>${esc(c.nombre)} [${ladoBadge}]</option>`;
    }).join('') : '<option value="0">No hay cables conectados a este nodo</option>';

    const rowsHtml = muestra.length ? muestra.map((h, i) => {
      const pot = h.potencia_dbm != null ? `${Number(h.potencia_dbm) > 0 ? '+' : ''}${Number(h.potencia_dbm).toFixed(2)} dBm` : '— dBm';
      const orig = (h.trazabilidad && h.trazabilidad.origen_resumen) || h.origen || (isLeft ? 'Hacia Armario / OLT' : 'Hacia Distribución / Clientes');
      const loss = h.potencia_dbm != null ? `${(3.0 - Number(h.potencia_dbm)).toFixed(2)} dB` : `${(0.25 + i * 0.12).toFixed(2)} dB`;
      return `<tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:6px; font-weight:700;">${esc(h.cable || `Cable #${h.cable_id}`)} · Hilo ${esc(h.hilo_global_no || h.nombre || (i + 1))}</td>
        <td style="padding:6px;">${esc(h.color || 'Estándar')}</td>
        <td style="padding:6px; font-weight:700; color:#0284c7;">${esc(loss)}</td>
        <td style="padding:6px; font-weight:800; color:${h.potencia_dbm != null ? '#15803d' : '#64748b'};">${esc(pot)}</td>
        <td style="padding:6px; font-size:10.5px;">${esc(orig)}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="5" style="padding:12px; text-align:center; color:#64748b;">No hay fibras registradas en el sentido ${isLeft ? 'Izquierdo (Entrada)' : 'Derecho (Salida)'}.</td></tr>`;

    const html = `
      <div style="background:#fef2f2; border:1px solid #fecaca; padding:10px 12px; margin-bottom:12px;">
        <div style="font-weight:800; font-size:12px; color:#991b1b; margin-bottom:4px; display:flex; align-items:center; gap:6px;">
          <span>🎯</span> Localizador Geográfico de Falla / Corte (OTDR)
        </div>
        <div style="font-size:11px; color:#7f1d1d; margin-bottom:8px;">
          Ingresa la distancia en metros reportada por tu reflectómetro óptico para proyectar el punto exacto sobre la ruta del cable en el mapa exterior.
        </div>
        <div style="display:grid; grid-template-columns: 1.4fr 1fr auto; gap:8px; align-items:flex-end;">
          <div>
            <label style="display:block; font-size:10.5px; font-weight:700; color:#1e293b; margin-bottom:3px;">1. Selecciona el Cable de Fibra:</label>
            <select id="v7-otdr-cable-sel" style="width:100%; padding:6px 8px; font-size:11.5px; border:1px solid #cbd5e1; background:#fff; font-weight:600;">
              ${cablesOpts}
            </select>
          </div>
          <div>
            <label style="display:block; font-size:10.5px; font-weight:700; color:#1e293b; margin-bottom:3px;">2. Distancia OTDR (metros):</label>
            <input type="number" id="v7-otdr-distancia" placeholder="Ej: 350" min="0" step="1" style="width:100%; padding:6px 8px; font-size:12px; border:1px solid #cbd5e1; background:#fff; font-weight:800; color:#0f172a;">
          </div>
          <div>
            <button type="button" id="v7-otdr-btn-localizar" style="padding:7px 16px; background:#dc2626; color:#fff; border:none; font-size:11px; font-weight:800; cursor:pointer; text-transform:uppercase; display:inline-flex; align-items:center; gap:5px; height:32px; box-shadow:0 1px 3px rgba(0,0,0,0.2);">
              🎯 Localizar en Mapa
            </button>
          </div>
        </div>
        <div id="v7-otdr-preview-box" style="margin-top:8px; font-size:10.5px; color:#0369a1; background:#f0f9ff; border:1px solid #bae6fd; padding:5px 8px;">
          💡 Selecciona el cable e ingresa la distancia para previsualizar el vano y atenuación.
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; background:#f8fafc; border:1px solid #cbd5e1; padding:8px 10px; margin-bottom:10px;">
        <div><b>Dirección OTDR:</b> ${isLeft ? '⇐ Izquierda (Hacia OLT / Armario)' : '⇒ Derecha (Hacia Clientes / Red)'}</div>
        <div><b>λ:</b> 1490 / 1550 nm · <b>Empalmes activos:</b> ${empalmes.length} · <b>Puertos:</b> ${puertos.length}</div>
      </div>
      <table style="width:100%; border-collapse:collapse; font-size:11px; border:1px solid #cbd5e1;">
        <thead>
          <tr style="background:#f1f5f9; border-bottom:1px solid #cbd5e1; text-align:left;">
            <th style="padding:6px;">Cable / Hilo</th>
            <th style="padding:6px;">Color</th>
            <th style="padding:6px;">Atenuación</th>
            <th style="padding:6px;">Nivel Rx</th>
            <th style="padding:6px;">Trazabilidad / Destino</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div style="margin-top:8px; font-size:10.5px; color:#475569;">💡 También puedes hacer clic directamente sobre cualquier hilo o puerto del diagrama para proyectar el pulso óptico en dirección ${isLeft ? 'izquierda' : 'derecha'}.</div>
    `;
    mostrarModalInformacionV7(`Reflectometría OTDR (${isLeft ? 'Izquierda' : 'Derecha'})`, 'DIAGNÓSTICO ÓPTICO OTDR', html);

    const dlg = modal && modal.querySelector('#oz-v7-info-dialog');
    if (dlg) {
      const inpDist = dlg.querySelector('#v7-otdr-distancia');
      const selCab = dlg.querySelector('#v7-otdr-cable-sel');
      const prevBox = dlg.querySelector('#v7-otdr-preview-box');

      const updateBox = () => {
        if (!prevBox) return;
        const cId = parseInt(selCab?.value, 10);
        const d = parseFloat(inpDist?.value);
        if (!cId || isNaN(d) || d <= 0) {
          prevBox.innerHTML = '💡 Selecciona el cable e ingresa la distancia para previsualizar el vano y atenuación.';
          return;
        }
        if (window.FTTHMapa && typeof window.FTTHMapa.calcularEventoOTDR === 'function') {
          const calc = window.FTTHMapa.calcularEventoOTDR(cId, d, current.id, dir);
          if (calc) {
            let vano = calc.postePrev ? `Cerca de Poste #${calc.postePrev.numero}` : 'Sobre el cable';
            prevBox.innerHTML = `📍 <b>Punto a ${d.toFixed(1)} m</b> (Total cable: ${calc.totalM.toFixed(1)} m) · ${vano} · Pérdida est.: -${calc.atenuacionEstimadaDb} dB`;
          }
        }
      };

      inpDist?.addEventListener('input', updateBox);
      selCab?.addEventListener('change', updateBox);

      const btnLoc = dlg.querySelector('#v7-otdr-btn-localizar');
      if (btnLoc) {
        btnLoc.onclick = () => {
          const cSel = dlg.querySelector('#v7-otdr-cable-sel');
          const cId = cSel ? parseInt(cSel.value, 10) : null;
          const dist = parseFloat(dlg.querySelector('#v7-otdr-distancia')?.value);
          if (!cId || isNaN(dist) || dist <= 0) {
            mostrarAviso('Selecciona un cable e ingresa una distancia válida en metros.', 'error');
            return;
          }
          dlg.remove();
          cerrar();
          if (window.FTTHMapa && typeof window.FTTHMapa.localizarEventoOTDR === 'function') {
            window.FTTHMapa.localizarEventoOTDR(cId, dist, current.id, dir);
          }
        };
      }
    }
  }

  async function navegarDiagramaVecinoV7(dir) {
    if (!nodeData || !current) return;
    const isLeft = dir === 'left';
    const ladoBuscado = isLeft ? 'entrada' : 'salida';
    const cablesLado = agruparCables().filter(c => String(c.lado || 'entrada').toLowerCase() === ladoBuscado);
    if (!cablesLado.length) {
      mostrarAviso(`No hay cables de ${ladoBuscado.toUpperCase()} conectados en el lado ${isLeft ? 'izquierdo' : 'derecho'}.`, 'info');
      return;
    }

    const vecinos = [];
    for (const c of cablesLado) {
      try {
        const res = await fetch(apiUrl(`/api/elementos/${c.id}`));
        if (res.ok) {
          const feat = await res.json();
          const fp = (feat && feat.properties) || {};
          const pi = fp.propiedades_instancia || {};
          const extA = Number(fp.extremo_A_id || pi.extremo_A_id || 0);
          const extB = Number(fp.extremo_B_id || pi.extremo_B_id || 0);
          const otroId = (extA && extA !== Number(current.id)) ? extA : ((extB && extB !== Number(current.id)) ? extB : null);
          if (otroId && !vecinos.some(v => v.nodoId === otroId)) {
            const nRes = await fetch(apiUrl(`/api/elementos/${otroId}`));
            if (nRes.ok) {
              const nFeat = await nRes.json();
              const np = (nFeat && nFeat.properties) || {};
              const npi = np.propiedades_instancia || {};
              vecinos.push({
                nodoId: otroId,
                cableNombre: c.nombreVisible || c.nombre || `Cable #${c.id}`,
                categoria: np.categoria || 'cajanap',
                nombre: npi.nombre || npi.name || np.tipo_nombre || `Nodo #${otroId}`
              });
            }
          }
        }
      } catch (e) {
        console.warn('Error consultando vecino:', e);
      }
    }

    if (!vecinos.length) {
      mostrarAviso(`Los cables del lado ${isLeft ? 'izquierdo' : 'derecho'} aún no tienen un nodo vecino asignado en su otro extremo.`, 'info');
      return;
    }
    if (vecinos.length === 1) {
      const v = vecinos[0];
      mostrarAviso(`Abriendo diagrama ${isLeft ? 'izquierdo' : 'derecho'}: ${v.nombre} (${v.cableNombre})`, 'info');
      abrir(v.nodoId, { categoria: v.categoria, tipoNombre: v.nombre });
      return;
    }

    const botonesHtml = vecinos.map(v => `
      <button type="button" data-open-neighbor="${v.nodoId}" data-neighbor-cat="${esc(v.categoria)}" data-neighbor-name="${esc(v.nombre)}"
        style="width:100%; text-align:left; padding:9px 12px; margin-bottom:6px; background:#f8fafc; border:1px solid #cbd5e1; cursor:pointer; display:flex; justify-content:space-between; align-items:center; font-weight:700; color:#0f172a;">
        <span>${esc(v.nombre)} <small style="color:#64748b; font-weight:600;">(${esc(v.categoria.toUpperCase())})</small></span>
        <span style="font-size:10.5px; color:#0284c7;">vía ${esc(v.cableNombre)} ➔</span>
      </button>
    `).join('');
    mostrarModalInformacionV7(`Seleccionar Diagrama ${isLeft ? 'Izquierdo' : 'Derecho'}`, 'NAVEGACIÓN ENTRE NODOS', botonesHtml);
    const dlg = modal.querySelector('#oz-v7-info-dialog');
    if (dlg) {
      dlg.querySelectorAll('[data-open-neighbor]').forEach(btn => {
        btn.onclick = () => {
          const nid = Number(btn.dataset.openNeighbor);
          const ncat = btn.dataset.neighborCat || 'cajanap';
          const nname = btn.dataset.neighborName || `Nodo #${nid}`;
          dlg.remove();
          abrir(nid, { categoria: ncat, tipoNombre: nname });
        };
      });
    }
  }

  async function mostrarResumenPotenciaV7() {
    showPowerBadges = !showPowerBadges;
    modal.querySelectorAll('[data-action="v7-calc-power"]').forEach(b => b.classList.toggle('is-active', showPowerBadges));
    try {
      await cargarNodo();
    } catch (_) {}

    const puertos = (nodeData && nodeData.puertos) || [];
    const dispositivos = (nodeData && nodeData.dispositivos) || [];
    const hilos = (nodeData && nodeData.hilos) || [];
    const devMap = new Map(dispositivos.map(d => [Number(d.id), d]));

    const puertosConLuz = puertos.filter(p => p.potencia_dbm != null);
    const hilosConLuz = hilos.filter(h => h.potencia_dbm != null);

    const rowsPuertos = puertos.length ? puertos.map(p => {
      const dev = devMap.get(Number(p.dispositivo_id));
      const devNom = dev ? (dev.serie || dev.tipo_nombre || `Splitter #${dev.id}`) : 'Equipo';
      const pot = p.potencia_dbm != null ? `${Number(p.potencia_dbm) > 0 ? '+' : ''}${Number(p.potencia_dbm).toFixed(2)} dBm` : 'Sin señal (— dBm)';
      const orig = p.origen || (p.trazabilidad && p.trazabilidad.origen_resumen) || '—';
      return `<tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:5px 6px; font-weight:700;">${esc(devNom)}</td>
        <td style="padding:5px 6px;">${esc(p.etiqueta || `${p.direccion} ${p.puerto_no}`)}</td>
        <td style="padding:5px 6px; font-weight:800; color:${p.potencia_dbm != null ? '#15803d' : '#94a3b8'};">${esc(pot)}</td>
        <td style="padding:5px 6px; font-size:10.5px;">${esc(orig)}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="4" style="padding:10px; text-align:center; color:#64748b;">No hay puertos de splitter o equipo en esta caja.</td></tr>`;

    const html = `
      <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; margin-bottom:10px;">
        <div style="background:#f0fdf4; border:1px solid #86efac; padding:8px; text-align:center;">
          <div style="font-size:10px; color:#166534; font-weight:800; text-transform:uppercase;">Hilos Iluminados</div>
          <div style="font-size:16px; font-weight:800; color:#15803d;">${hilosConLuz.length} / ${hilos.length}</div>
        </div>
        <div style="background:#e0f2fe; border:1px solid #7dd3fc; padding:8px; text-align:center;">
          <div style="font-size:10px; color:#0369a1; font-weight:800; text-transform:uppercase;">Puertos con Potencia</div>
          <div style="font-size:16px; font-weight:800; color:#0284c7;">${puertosConLuz.length} / ${puertos.length}</div>
        </div>
        <div style="background:#f8fafc; border:1px solid #cbd5e1; padding:8px; text-align:center;">
          <div style="font-size:10px; color:#475569; font-weight:800; text-transform:uppercase;">Equipos / Splitters</div>
          <div style="font-size:16px; font-weight:800; color:#0f172a;">${dispositivos.length}</div>
        </div>
      </div>
      <div style="max-height:240px; overflow-y:auto; border:1px solid #cbd5e1;">
        <table style="width:100%; border-collapse:collapse; font-size:11px;">
          <thead>
            <tr style="background:#f1f5f9; border-bottom:1px solid #cbd5e1; text-align:left;">
              <th style="padding:6px;">Equipo / Splitter</th>
              <th style="padding:6px;">Puerto</th>
              <th style="padding:6px;">Potencia Calculada</th>
              <th style="padding:6px;">Origen PON</th>
            </tr>
          </thead>
          <tbody>${rowsPuertos}</tbody>
        </table>
      </div>
    `;
    mostrarModalInformacionV7('Cálculo de Potencia Óptica PON', 'PRESUPUESTO DE POTENCIA (dBm)', html);
  }

  function mostrarInicioFinFibraV7() {
    const cables = agruparCables();
    const rows = cables.length ? cables.map(c => {
      const f0 = (c.fibras && c.fibras[0]) || {};
      const orig = (f0.trazabilidad && f0.trazabilidad.origen_resumen) || f0.origen || (c.lado === 'entrada' ? 'Armario / Nodo Anterior' : `Esta Caja (#${current.id})`);
      const dest = c.lado === 'entrada' ? `Esta Caja (#${current.id})` : 'Red de Distribución / Clientes';
      return `<tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:6px; font-weight:700;">${esc(c.nombreVisible || c.nombre)}</td>
        <td style="padding:6px;"><span style="padding:2px 6px; font-size:10px; font-weight:800; background:${c.lado === 'entrada' ? '#e0f2fe' : '#dcfce7'}; color:${c.lado === 'entrada' ? '#0284c7' : '#15803d'};">${esc(c.lado.toUpperCase())}</span></td>
        <td style="padding:6px;">${(c.fibras || []).length} hilos</td>
        <td style="padding:6px;">${esc(orig)}</td>
        <td style="padding:6px;">${esc(dest)}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="5" style="padding:12px; text-align:center; color:#64748b;">No hay cables asociados a esta caja.</td></tr>`;

    const html = `
      <table style="width:100%; border-collapse:collapse; font-size:11px; border:1px solid #cbd5e1;">
        <thead>
          <tr style="background:#f1f5f9; border-bottom:1px solid #cbd5e1; text-align:left;">
            <th style="padding:6px;">Cable</th>
            <th style="padding:6px;">Lado</th>
            <th style="padding:6px;">Capacidad</th>
            <th style="padding:6px;">Inicio de Fibra (Extremo A)</th>
            <th style="padding:6px;">Fin de Fibra (Extremo B)</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
    mostrarModalInformacionV7('Inicio y Fin de Fibra', 'CONTINUIDAD DE CABLES Y FIBRAS', html);
  }

  function exportarDiagramaCajaV7(fmt) {
    const impDrop = modal && modal.querySelector('#oz-v7-import-dropdown');
    if (impDrop) impDrop.classList.add('hidden');
    const nombreCaja = (boxPropsData && boxPropsData.nombre) || (current && current.tipoNombre) || `Caja_${current ? current.id : 'NAP'}`;
    if (fmt === 'PDF') {
      mostrarAviso(`Preparando documento PDF de "${nombreCaja}"...`, 'info');
      setTimeout(() => window.print(), 250);
      return;
    }
    try {
      const world = modal && modal.querySelector('#pop-paper-world');
      const svgConn = world && world.querySelector('svg.pop-paper-connections');
      const canvas = document.createElement('canvas');
      canvas.width = 1400;
      canvas.height = 900;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#e5e5ea';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 20px Segoe UI, sans-serif';
      ctx.fillText(`${nombreCaja} - Diagrama de Caja (${new Date().toLocaleDateString()})`, 32, 42);

      const finishDownload = () => {
        const a = document.createElement('a');
        a.download = `${nombreCaja.replace(/[^a-z0-9_-]/gi, '_')}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
        mostrarAviso(`✓ Diagrama exportado en formato PNG (${a.download}).`, 'success');
      };

      if (svgConn) {
        const xml = new XMLSerializer().serializeToString(svgConn);
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 60, 1400, 820);
          finishDownload();
        };
        img.onerror = finishDownload;
        img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(xml)));
      } else {
        finishDownload();
      }
    } catch (e) {
      mostrarAviso('Error exportando PNG: ' + e.message, 'error');
    }
  }

  function bindV7Controls() {
    if (!modal) return;
    const winEl = modal.querySelector('#oz-v7-main-win');

    // 1. Maximizar / Reducir ventana general (sin texto flotante, permite reducir hasta un 80%)
    modal.querySelectorAll('[data-action="v7-toggle-max"]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!winEl) return;
        const rect = winEl.getBoundingClientRect();
        const isCurrentlyLarge = isWinMaximized || (rect.width >= window.innerWidth * 0.85 && rect.height >= window.innerHeight * 0.80);
        if (isCurrentlyLarge) {
          isWinMaximized = false;
          winEl.classList.remove('is-maximized');
          const targetW = (savedWinRect && savedWinRect.w < window.innerWidth * 0.85)
            ? savedWinRect.w
            : Math.max(240, Math.round(window.innerWidth * 0.55));
          const targetH = (savedWinRect && savedWinRect.h < window.innerHeight * 0.80)
            ? savedWinRect.h
            : Math.max(180, Math.round(window.innerHeight * 0.55));
          savedWinRect = { w: targetW, h: targetH };
          winEl.style.width = `${targetW}px`;
          winEl.style.height = `${targetH}px`;
        } else {
          savedWinRect = { w: Math.round(rect.width), h: Math.round(rect.height) };
          isWinMaximized = true;
          winEl.classList.add('is-maximized');
          winEl.style.width = '';
          winEl.style.height = '';
          winEl.style.transform = '';
        }
        setTimeout(dibujarConexiones, 30);
      });
    });

    // 1b. Mover la ventana emergente arrastrando su barra superior (.oz-v7-header)
    const headerBar = modal.querySelector('.oz-v7-header');
    if (headerBar && winEl) {
      let winDrag = null;
      headerBar.addEventListener('pointerdown', e => {
        if (e.target.closest('button, input, select, textarea') || isWinMaximized) return;
        e.preventDefault();
        const curTx = Number(winEl.dataset.tx || 0);
        const curTy = Number(winEl.dataset.ty || 0);
        winDrag = { sx: e.clientX, sy: e.clientY, tx: curTx, ty: curTy };
        try { headerBar.setPointerCapture(e.pointerId); } catch (_) {}
        const onWinMove = ev => {
          if (!winDrag) return;
          const nx = winDrag.tx + (ev.clientX - winDrag.sx);
          const ny = winDrag.ty + (ev.clientY - winDrag.sy);
          winEl.dataset.tx = String(nx);
          winEl.dataset.ty = String(ny);
          winEl.style.transform = `translate(${nx}px, ${ny}px)`;
        };
        const onWinUp = ev => {
          winDrag = null;
          window.removeEventListener('pointermove', onWinMove);
          window.removeEventListener('pointerup', onWinUp);
          try { headerBar.releasePointerCapture(ev.pointerId); } catch (_) {}
        };
        window.addEventListener('pointermove', onWinMove);
        window.addEventListener('pointerup', onWinUp);
      });
    }

    // 2. Redimensionamiento libre por los 8 orillos y esquinas
    modal.querySelectorAll('[data-v7-resize]').forEach(handle => {
      handle.addEventListener('pointerdown', e => {
        if (!winEl) return;
        e.preventDefault();
        e.stopPropagation();
        const startRect = winEl.getBoundingClientRect();
        if (isWinMaximized) {
          isWinMaximized = false;
          winEl.classList.remove('is-maximized');
        }
        winEl.style.width = `${Math.round(startRect.width)}px`;
        winEl.style.height = `${Math.round(startRect.height)}px`;
        const dir = handle.dataset.v7Resize || '';
        const startX = e.clientX;
        const startY = e.clientY;
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}

        const onMove = ev => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          let newW = startRect.width;
          let newH = startRect.height;
          if (dir.includes('e')) newW = startRect.width + dx * 2;
          if (dir.includes('w')) newW = startRect.width - dx * 2;
          if (dir.includes('s')) newH = startRect.height + dy * 2;
          if (dir.includes('n')) newH = startRect.height - dy * 2;
          const minW = Math.max(180, Math.round(window.innerWidth * 0.18));
          const minH = Math.max(120, Math.round(window.innerHeight * 0.18));
          newW = Math.max(minW, Math.min(window.innerWidth - 8, Math.round(newW)));
          newH = Math.max(minH, Math.min(window.innerHeight - 8, Math.round(newH)));
          winEl.style.width = `${newW}px`;
          winEl.style.height = `${newH}px`;
          savedWinRect = { w: newW, h: newH };
          dibujarConexiones();
        };
        const onUp = ev => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          try { handle.releasePointerCapture(ev.pointerId); } catch (_) {}
          dibujarConexiones();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });

    // 3. Riel derecho de 4 pestañas y botón X de cierre
    modal.querySelectorAll('[data-right-tab]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        abrirPestanaDerechaV7(btn.dataset.rightTab);
      });
    });
    modal.querySelectorAll('[data-action="v7-close-drawer"]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        cerrarPanelDerechoV7();
      });
    });

    // Abrir ficha completa de propiedades (modal global) desde el diagrama
    modal.querySelectorAll('[data-action="v7-open-props-modal"], #oz-v7-btn-open-full-props').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        if (current && current.id && window.showPropertiesModalById) {
          window.showPropertiesModalById(current.id);
        }
      });
    });

    // Botón explícito para guardar propiedades desde el panel derecho
    const btnSavePropsDrawer = modal.querySelector('#oz-v7-btn-save-props');
    if (btnSavePropsDrawer) {
      btnSavePropsDrawer.addEventListener('click', async e => {
        e.preventDefault();
        e.stopPropagation();
        await guardarPropiedadesCajaV7(false);
      });
    }

    // 4. Eventos de la Pestaña 1 (Propiedades y Etiquetas de Caja)
    ['#oz-v7-prop-nombre', '#oz-v7-prop-estado', '#oz-v7-prop-certificada', '#oz-v7-prop-obs'].forEach(sel => {
      const el = modal.querySelector(sel);
      if (el) {
        el.addEventListener('change', () => leerInputsPropiedadesCajaV7());
        el.addEventListener('input', () => leerInputsPropiedadesCajaV7());
      }
    });

    const tagSelect = modal.querySelector('#oz-v7-prop-tag-select');
    if (tagSelect) {
      tagSelect.addEventListener('change', () => {
        const val = tagSelect.value;
        if (val && boxPropsData) {
          if (!boxPropsData.etiquetas.includes(val)) boxPropsData.etiquetas.push(val);
          renderizarEtiquetasCajaV7();
        }
      });
    }

    const tagsWrap = modal.querySelector('#oz-v7-prop-tags-wrap');
    if (tagsWrap) {
      tagsWrap.addEventListener('click', e => {
        const rem = e.target.closest('[data-v7-rem-tag]');
        if (rem && boxPropsData) {
          const tName = rem.dataset.v7RemTag;
          boxPropsData.etiquetas = (boxPropsData.etiquetas || []).filter(t => t !== tName);
          renderizarEtiquetasCajaV7();
        }
      });
    }

    const btnNewTag = modal.querySelector('#oz-v7-btn-new-tag');
    const newTagBox = modal.querySelector('#oz-v7-new-tag-box');
    const inpNewTagName = modal.querySelector('#oz-v7-new-tag-name');
    const inpNewTagColor = modal.querySelector('#oz-v7-new-tag-color');
    if (btnNewTag && newTagBox) {
      btnNewTag.addEventListener('click', () => {
        newTagBox.style.display = newTagBox.style.display === 'none' ? 'flex' : 'none';
        if (newTagBox.style.display === 'flex' && inpNewTagName) inpNewTagName.focus();
      });
    }
    modal.querySelector('#oz-v7-btn-tag-cancel')?.addEventListener('click', () => {
      if (newTagBox) newTagBox.style.display = 'none';
      if (inpNewTagName) inpNewTagName.value = '';
    });
    modal.querySelector('#oz-v7-btn-tag-create')?.addEventListener('click', async () => {
      const nom = (inpNewTagName && inpNewTagName.value || '').trim();
      if (!nom) return;
      const col = (inpNewTagColor && inpNewTagColor.value) || '#0284c7';
      const pid = window.currentProjectId || (nodeData && nodeData.nodo && nodeData.nodo.proyecto_id) || 1;
      try {
        const res = await fetch(apiUrl('/api/etiquetas'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre: nom, color: col, grupo: 'cajas', proyecto_id: pid })
        });
        if (res.ok) {
          const creada = await res.json();
          boxCatalogoTags.push(creada);
          if (!boxPropsData) await cargarDatosPanelDerechoV7();
          if (boxPropsData && !boxPropsData.etiquetas.includes(creada.nombre)) {
            boxPropsData.etiquetas.push(creada.nombre);
            boxPropsData.etiquetas_colores[creada.nombre] = creada.color || col;
          }
          if (newTagBox) newTagBox.style.display = 'none';
          if (inpNewTagName) inpNewTagName.value = '';
          renderizarEtiquetasCajaV7();
          await guardarPropiedadesCajaV7(true);
          mostrarAviso(`Etiqueta "${creada.nombre}" creada y asignada.`, 'success');
        }
      } catch (err) {
        mostrarAviso('No se pudo crear la etiqueta.', 'error');
      }
    });

    // 5. Eventos de la Pestaña 3 (Cargar Imágenes)
    const inpImg = modal.querySelector('#oz-v7-input-image');
    if (inpImg) {
      inpImg.addEventListener('change', () => {
        const file = inpImg.files && inpImg.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async ev => {
          if (!boxPropsData) await cargarDatosPanelDerechoV7();
          if (!boxPropsData) return;
          boxPropsData.imagenes.unshift({
            id: 'img_' + Date.now(),
            nombre: file.name,
            fecha: new Date().toLocaleString(),
            dataUrl: ev.target.result
          });
          renderizarImagenesCajaV7();
          await guardarPropiedadesCajaV7(true);
          mostrarAviso(`✓ Imagen "${file.name}" guardada en la caja.`, 'success');
          inpImg.value = '';
        };
        reader.readAsDataURL(file);
      });
    }
    modal.querySelector('#oz-v7-images-list')?.addEventListener('click', async e => {
      const delBtn = e.target.closest('[data-v7-del-img]');
      if (delBtn && boxPropsData) {
        const imgId = delBtn.dataset.v7DelImg;
        boxPropsData.imagenes = (boxPropsData.imagenes || []).filter(i => String(i.id) !== String(imgId));
        renderizarImagenesCajaV7();
        await guardarPropiedadesCajaV7(true);
        mostrarAviso('Imagen eliminada.', 'info');
      }
    });

    // 6. Eventos de la Pestaña 4 (Pendientes)
    const btnAddPend = modal.querySelector('#oz-v7-btn-add-pending');
    const inpPend = modal.querySelector('#oz-v7-input-pending');
    if (btnAddPend && inpPend) {
      btnAddPend.addEventListener('click', async () => {
        const texto = (inpPend.value || '').trim();
        if (!texto) {
          mostrarAviso('Escribe una descripción para el pendiente.', 'warning');
          return;
        }
        if (!boxPropsData) await cargarDatosPanelDerechoV7();
        if (!boxPropsData) return;
        boxPropsData.pendientes.unshift({
          id: 'pend_' + Date.now(),
          texto,
          completado: false,
          fecha: new Date().toLocaleString()
        });
        inpPend.value = '';
        renderizarPendientesCajaV7();
        await guardarPropiedadesCajaV7(true);
        mostrarAviso('✓ Pendiente agregado y guardado.', 'success');
      });
    }
    modal.querySelector('#oz-v7-pending-list')?.addEventListener('click', async e => {
      const tog = e.target.closest('[data-v7-toggle-pend]');
      if (tog && boxPropsData) {
        const pid = tog.dataset.v7TogglePend;
        const item = (boxPropsData.pendientes || []).find(p => String(p.id) === String(pid));
        if (item) {
          item.completado = !!tog.checked;
          renderizarPendientesCajaV7();
          await guardarPropiedadesCajaV7(true);
        }
        return;
      }
      const del = e.target.closest('[data-v7-del-pend]');
      if (del && boxPropsData) {
        const pid = del.dataset.v7DelPend;
        boxPropsData.pendientes = (boxPropsData.pendientes || []).filter(p => String(p.id) !== String(pid));
        renderizarPendientesCajaV7();
        await guardarPropiedadesCajaV7(true);
        mostrarAviso('Pendiente eliminado.', 'info');
      }
    });

    // 7. Botones de la Barra Superior v7
    modal.querySelectorAll('[data-action="v7-otdr-left"]').forEach(b => b.addEventListener('click', () => mostrarModalOtdrV7('left')));
    modal.querySelectorAll('[data-action="v7-otdr-right"]').forEach(b => b.addEventListener('click', () => mostrarModalOtdrV7('right')));
    modal.querySelectorAll('[data-action="v7-diag-left"]').forEach(b => b.addEventListener('click', () => navegarDiagramaVecinoV7('left')));
    modal.querySelectorAll('[data-action="v7-diag-right"]').forEach(b => b.addEventListener('click', () => navegarDiagramaVecinoV7('right')));
    modal.querySelectorAll('[data-action="v7-calc-power"]').forEach(b => b.addEventListener('click', () => mostrarResumenPotenciaV7()));
    modal.querySelectorAll('[data-action="v7-fiber-ends"]').forEach(b => b.addEventListener('click', () => mostrarInicioFinFibraV7()));

    modal.querySelectorAll('[data-action="v7-import-menu"]').forEach(b => {
      b.addEventListener('click', e => {
        e.stopPropagation();
        const drop = modal.querySelector('#oz-v7-import-dropdown');
        if (drop) drop.classList.toggle('hidden');
      });
    });
    modal.querySelectorAll('[data-export-fmt]').forEach(b => {
      b.addEventListener('click', e => {
        e.stopPropagation();
        exportarDiagramaCajaV7(b.dataset.exportFmt);
      });
    });

    // 8. Botones de la Barra Inferior Derecha (QR, APLICAR, GUARDAR Y CERRAR)
    modal.querySelectorAll('[data-action="v7-qr"]').forEach(b => {
      b.addEventListener('click', () => {
        mostrarAviso(`Código QR de la Caja #${current ? current.id : ''} preparado para próxima fase.`, 'info');
      });
    });
    modal.querySelectorAll('[data-action="v7-apply"]').forEach(b => {
      b.addEventListener('click', async () => {
        guardarEstadoCaja();
        await guardarLienzo(lienzoPapel());
        await guardarPropiedadesCajaV7(false);
      });
    });
    modal.querySelectorAll('[data-action="v7-save-close"]').forEach(b => {
      b.addEventListener('click', async () => {
        guardarEstadoCaja();
        await guardarLienzo(lienzoPapel());
        await guardarPropiedadesCajaV7(false);
        cerrar();
      });
    });

    if (activeRightTab) {
      cargarDatosPanelDerechoV7();
    }
  }

  function actualizarBotonesUndoRedo() {
    if (!modal) return;
    const btnUndo = modal.querySelector('[data-tool="undo"]');
    const btnRedo = modal.querySelector('[data-tool="redo"]');
    if (btnUndo) {
      btnUndo.style.opacity = undoStack.length > 0 ? '1' : '0.4';
      btnUndo.style.cursor = undoStack.length > 0 ? 'pointer' : 'default';
      btnUndo.title = undoStack.length > 0 ? `Deshacer (${undoStack.length})` : 'Deshacer (Ctrl+Z)';
    }
    if (btnRedo) {
      btnRedo.style.opacity = redoStack.length > 0 ? '1' : '0.4';
      btnRedo.style.cursor = redoStack.length > 0 ? 'pointer' : 'default';
      btnRedo.title = redoStack.length > 0 ? `Rehacer (${redoStack.length})` : 'Rehacer (Ctrl+Y)';
    }
  }

  async function ejecutarUndo() {
    if (!undoStack.length) {
      mostrarAviso('No hay acciones previas para deshacer.', 'info');
      return;
    }
    const act = undoStack.pop();
    try {
      if (act.type === 'crear_conexion') {
        const id = act.empalmeId;
        if (id) {
          await fetch(apiUrl(`/api/elementos/${current.id}/empalmes/${id}`), { method: 'DELETE' });
        }
        redoStack.push(act);
        nodeCache.delete(current.id);
        await cargarNodo();
        mostrarAviso('↶ Deshecho: conexión eliminada.', 'info');
      } else if (act.type === 'borrar_conexion') {
        const res = await fetch(apiUrl(`/api/elementos/${current.id}/empalmes`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(act.payload)
        });
        const rec = await res.json().catch(() => ({}));
        act.nuevoEmpalmeId = rec.id;
        redoStack.push(act);
        nodeCache.delete(current.id);
        await cargarNodo();
        mostrarAviso('↶ Deshecho: conexión restaurada.', 'info');
      } else if (act.type === 'mover') {
        if (act.kind === 'cable') {
          cablePositions[act.id] = { ...act.oldPos };
          if (act.cableId) cablePositions[act.cableId] = { ...act.oldPos };
        } else if (act.kind === 'device') {
          devicePositions[act.id] = { ...act.oldPos };
        }
        redoStack.push(act);
        guardarEstadoCaja();
        render();
        mostrarAviso('↶ Deshecho: elemento reposicionado.', 'info');
      }
    } catch (e) {
      mostrarAviso('Error al deshacer: ' + e.message, 'error');
    } finally {
      actualizarBotonesUndoRedo();
    }
  }

  async function ejecutarRedo() {
    if (!redoStack.length) {
      mostrarAviso('No hay acciones para rehacer.', 'info');
      return;
    }
    const act = redoStack.pop();
    try {
      if (act.type === 'crear_conexion') {
        const res = await fetch(apiUrl(`/api/elementos/${current.id}/empalmes`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(act.payload)
        });
        const rec = await res.json().catch(() => ({}));
        act.empalmeId = rec.id;
        undoStack.push(act);
        nodeCache.delete(current.id);
        await cargarNodo();
        mostrarAviso('↷ Rehecho: conexión restaurada.', 'info');
      } else if (act.type === 'borrar_conexion') {
        const idABorrar = act.nuevoEmpalmeId || act.empalmeId;
        if (idABorrar) {
          await fetch(apiUrl(`/api/elementos/${current.id}/empalmes/${idABorrar}`), { method: 'DELETE' });
        }
        undoStack.push(act);
        nodeCache.delete(current.id);
        await cargarNodo();
        mostrarAviso('↷ Rehecho: conexión eliminada nuevamente.', 'info');
      } else if (act.type === 'mover') {
        if (act.kind === 'cable') {
          cablePositions[act.id] = { ...act.newPos };
          if (act.cableId) cablePositions[act.cableId] = { ...act.newPos };
        } else if (act.kind === 'device') {
          devicePositions[act.id] = { ...act.newPos };
        }
        undoStack.push(act);
        guardarEstadoCaja();
        render();
        mostrarAviso('↷ Rehecho: elemento movido.', 'info');
      }
    } catch (e) {
      mostrarAviso('Error al rehacer: ' + e.message, 'error');
    } finally {
      actualizarBotonesUndoRedo();
    }
  }

  function renderEtiquetasPills(etiquetas, coloresMap, entity) {
    const list = Array.isArray(etiquetas) ? etiquetas : (etiquetas ? [etiquetas] : []);
    if (!list.length) return '';
    const getColor = (name) => {
      if (!name) return '#0284c7';
      const norm = String(name).trim().toLowerCase();
      if (coloresMap && coloresMap[name]) return coloresMap[name];
      if (coloresMap && coloresMap[norm]) return coloresMap[norm];
      if (entity) {
        if (entity.etiquetas_colores && entity.etiquetas_colores[name]) return entity.etiquetas_colores[name];
        if (entity.etiquetas_colores && entity.etiquetas_colores[norm]) return entity.etiquetas_colores[norm];
        if (entity.cable_tipo && entity.cable_tipo.etiquetas_colores && entity.cable_tipo.etiquetas_colores[name]) return entity.cable_tipo.etiquetas_colores[name];
        if (entity.cable_tipo && entity.cable_tipo.etiquetas_colores && entity.cable_tipo.etiquetas_colores[norm]) return entity.cable_tipo.etiquetas_colores[norm];
        if (entity.propiedades && entity.propiedades.etiquetas_colores && entity.propiedades.etiquetas_colores[name]) return entity.propiedades.etiquetas_colores[name];
        if (entity.propiedades && entity.propiedades.etiquetas_colores && entity.propiedades.etiquetas_colores[norm]) return entity.propiedades.etiquetas_colores[norm];
      }
      const cat = window._catalogoEtiquetas || (window.parent && window.parent._catalogoEtiquetas);
      if (Array.isArray(cat)) {
        const f = cat.find(x => (x.nombre || '').trim().toLowerCase() === norm);
        if (f && f.color) return f.color;
      }
      const mapGlobal = window._mapaColoresEtiquetas || (window.parent && window.parent._mapaColoresEtiquetas);
      if (mapGlobal && mapGlobal.has && mapGlobal.has(norm)) return mapGlobal.get(norm);
      return '#0284c7';
    };
    return `<div class="oz-v6-tags" style="display:flex; flex-wrap:wrap; gap:3px; margin-top:3px; align-items:center;">` +
      list.map(t => {
        const col = getColor(t);
        return `<span class="oz-v6-tag-pill" title="Etiqueta: ${esc(t)}" style="display:inline-flex; align-items:center; gap:4.5px; background:#ffffff; border:1px solid #cbd5e1; padding:1.5px 6px; border-radius:5px; box-shadow:0 1px 2px rgba(0,0,0,0.06); line-height:1.2;">` +
          `<span style="width:6.5px; height:6.5px; border-radius:50%; background:${col}; display:inline-block; flex-shrink:0;"></span>` +
          `<span style="color:#0f172a; font-size:9px; font-weight:700;">${esc(t)}</span>` +
          `</span>`;
      }).join('') +
      `</div>`;
  }
  window.renderEtiquetasPills = renderEtiquetasPills;

  async function obtenerCatalogos() {
    if (cachedCatalogPromise) return cachedCatalogPromise;
    cachedCatalogPromise = (async () => {
      const getT = cat => (window.FTTHTipos && window.FTTHTipos.getTipos ? window.FTTHTipos.getTipos(cat) : Promise.resolve([]));
      const [splitter, olt, odf, switches] = await Promise.all([
        getT('splitter'), getT('olt'), getT('odf'), getT('switches')
      ]);
      return {
    recargarPropiedades: () => cargarDatosPanelDerechoV7(true),
        splitter: Array.isArray(splitter) ? splitter : [],
        olt: Array.isArray(olt) ? olt : [],
        odf: Array.isArray(odf) ? odf : [],
        switches: Array.isArray(switches) ? switches : []
      };
    })();
    return cachedCatalogPromise;
  }

  function esDisenoOzmap() {
    if (window.FTTH_OZMAP_ALL === false) return false;
    return true;
  }

  function textOnFiberColor(hex) {
    const h = String(hex || '').toLowerCase();
    if (h === '#ffffff' || h === '#f8fafc' || h === '#eab308' || h === '#ffed00' || h === '#ffc107') return '#111111';
    return '#ffffff';
  }

  function strokeForFiberColor(hex) {
    const h = String(hex || '').toLowerCase();
    if (h === '#ffffff' || h === '#f8fafc') return '#94a3b8';
    if (h === '#ffed00' || h === '#eab308') return '#ca8a04';
    return hex || '#475569';
  }

  let _ozTipEl = null;
  let _ozCtxEl = null;
  function ensureOzTip() {
    if (_ozTipEl && document.body.contains(_ozTipEl)) return _ozTipEl;
    _ozTipEl = document.createElement('div');
    _ozTipEl.id = 'oz-v6-tooltip';
    _ozTipEl.className = 'oz-v6-tooltip';
    document.body.appendChild(_ozTipEl);
    return _ozTipEl;
  }
  function showOzTip(e, html) {
    if (!html || dragging) return;
    const t = ensureOzTip();
    t.innerHTML = html;
    t.classList.add('visible');
    const r = t.getBoundingClientRect();
    let x = e.clientX + 12, y = e.clientY + 12;
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - 10;
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - 10;
    t.style.left = `${Math.max(6, x)}px`;
    t.style.top = `${Math.max(6, y)}px`;
  }
  function hideOzTip() {
    if (_ozTipEl) _ozTipEl.classList.remove('visible');
  }
  function ensureOzCtx() {
    if (_ozCtxEl && document.body.contains(_ozCtxEl)) return _ozCtxEl;
    _ozCtxEl = document.createElement('div');
    _ozCtxEl.id = 'oz-v6-ctx';
    _ozCtxEl.className = 'oz-v6-ctx-menu';
    document.body.appendChild(_ozCtxEl);
    document.addEventListener('mousedown', (ev) => {
      if (_ozCtxEl && !_ozCtxEl.contains(ev.target)) _ozCtxEl.classList.remove('visible');
    });
    return _ozCtxEl;
  }
  function closeOzCtx() {
    if (_ozCtxEl) _ozCtxEl.classList.remove('visible');
  }
  function storageKeyCaja() {
    return current && current.id ? `mapolt_pop_caja_state_${current.id}` : null;
  }
  function guardarEstadoCaja() {
    const key = storageKeyCaja();
    if (!key) return;
    try {
      const world = modal && modal.querySelector('#pop-paper-world');
      const sc = world && world.parentElement;
      const state = {
        cablePositions,
        devicePositions,
        closedBuffers: Array.from(closedBuffers),
        connectionWaypoints,
        activeTab,
        zoom,
        scroll: sc ? { l: sc.scrollLeft, t: sc.scrollTop } : null
      };
      localStorage.setItem(key, JSON.stringify(state));
      programarGuardadoLienzoPapel();
    } catch (e) {
      console.warn('Error guardando estado de caja/manga:', e);
    }
  }
  function cargarEstadoCaja(id) {
    try {
      const raw = localStorage.getItem(`mapolt_pop_caja_state_${id}`);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }
  /* ── Persistencia del lienzo en el SERVIDOR ────────────────────────────────
     Lo guardado en el navegador se pierde al cambiar de equipo, de navegador o
     de origen (`localhost` ≠ `127.0.0.1`). Por eso el lienzo viaja también en
     `propiedades_instancia.diagrama_lienzo` del elemento, junto a sus datos. */
  let temporizadorLienzo = null;
  function lienzoPapel() {
    if (!current || !current.id) return null;
    return {
      vista: 'papel',
      devicePositions,
      cablePositions,
      connectionWaypoints,
      zoom,
      guardado: new Date().toISOString(),
    };
  }
  async function guardarLienzo(lienzo) {
    if (!current || !current.id || !lienzo) return false;
    try {
      const response = await fetch(apiUrl(`/api/elementos/${current.id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propiedades_instancia: { diagrama_lienzo: lienzo } }),
      });
      return response.ok;
    } catch (error) {
      console.warn('No se pudo guardar el lienzo en el servidor:', error);
      return false;
    }
  }
  /* El armario guarda su lienzo desde el puente del v25, no desde aquí. */
  function programarGuardadoLienzoPapel() {
    if (!current || !current.id) return;
    if (String(current.categoria || '').toLowerCase() === 'armario') return;
    clearTimeout(temporizadorLienzo);
    temporizadorLienzo = setTimeout(() => guardarLienzo(lienzoPapel()), 1200);
  }
  /* Si el navegador no tiene nada guardado, se adopta lo que dejó el servidor. */
  function adoptarLienzoServidor(datos) {
    const props = (datos && datos.nodo && datos.nodo.propiedades_instancia) || {};
    const lienzo = props.diagrama_lienzo;
    if (!lienzo || lienzo.vista !== 'papel') return false;
    const localVacio = !Object.keys(devicePositions || {}).length
      && !Object.keys(cablePositions || {}).length;
    if (!localVacio) return false;
    devicePositions = lienzo.devicePositions || {};
    cablePositions = lienzo.cablePositions || {};
    connectionWaypoints = lienzo.connectionWaypoints || {};
    depurarPuntos();
    const escala = Number(lienzo.zoom);
    if (escala) zoom = Math.min(2.5, Math.max(0.25, escala));
    return true;
  }
  /* Deja un solo punto cuando hay varios clavados en el mismo sitio (los que
     dejaba la versión anterior al pulsar sobre un codo). */
  function depurarPuntos() {
    Object.keys(connectionWaypoints).forEach(k => {
      const lista = connectionWaypoints[k];
      if (!Array.isArray(lista)) { delete connectionWaypoints[k]; return; }
      const limpia = [];
      lista.forEach(w => {
        const dup = limpia.findIndex(o => Math.abs(o.x - w.x) < 1 && Math.abs(o.y - w.y) < 1);
        if (dup < 0) { limpia.push(w); return; }
        if (limpia[dup].auto && !w.auto) limpia[dup] = w;   // manda el punto del usuario
      });
      if (limpia.length) connectionWaypoints[k] = limpia;
      else delete connectionWaypoints[k];
    });
  }
  /* Las anclas invisibles solo valen para la geometría con la que se crearon: al
     mover un aparato o un cable se sueltan y la línea se vuelve a trazar sola
     (los puntos de control del usuario se conservan). */
  function soltarAnclasAuto() {
    Object.keys(connectionWaypoints).forEach(k => {
      const lista = connectionWaypoints[k] || [];
      const utiles = lista.filter(w => !w.auto);
      if (utiles.length) connectionWaypoints[k] = utiles;
      else delete connectionWaypoints[k];
    });
  }
  let connectionSelection = null;
  let v25Frame = null;
  let v25MessageBound = false;
  const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'pop-papel-modal';
    modal.className = 'hidden';
    document.body.appendChild(modal);
    // Cierre solo mediante botones especificos (X / Guardar y Cerrar) para evitar cierres accidentales al hacer clic en el lienzo o mapa
    // modal.addEventListener('click', event => { if (event.target === modal) cerrar(); });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && modal && !modal.classList.contains('hidden')) cerrar();
    });
    return modal;
  }
  function tituloCategoria(categoria) {
    const cat = String(categoria || '').toLowerCase();
    return cat === 'armario' ? 'POP / ARMARIO' : (cat === 'cajanap' ? 'CAJA NAP' : 'MANGA');
  }
  function render() {
    const root = ensureModal();
    const title = current ? (current.tipoNombre || tituloCategoria(current.categoria)) : 'PAPEL DINÁMICO';
    const category = current ? tituloCategoria(current.categoria) : 'NODO';
    const soloPanelDinamico = ['cajanap', 'manga'].includes(String(current && current.categoria || '').toLowerCase());
    const esArmario = String(current && current.categoria || '').toLowerCase() === 'armario';
    if (soloPanelDinamico) activeTab = 'dyn';
    if (esArmario) {
      cerrar();
      if (window.abrirPopNativo) {
        return window.abrirPopNativo(current.id, { categoria: 'armario', nodo: current });
      }
      return;
    }
    function conectarV25(frame) {
      v25Frame = frame;
      if (!v25MessageBound) {
        window.addEventListener('message', recibirMensajeV25);
        v25MessageBound = true;
      }
      const inyectarPuente = () => {
        const doc = frame.contentDocument;
        if (!doc || !doc.body) return;
        if (doc.getElementById('pop-v25-bridge-mapolt')) return;
        const script = doc.createElement('script');
        script.id = 'pop-v25-bridge-mapolt';
        // v202610281200: resuelve los IDs reales de Map OLT de cada extremo y
        // autoguarda también la trazabilidad (origen/quitar origen).
        script.src = 'js/pop-v25-mapolt-bridge.js?v=' + Date.now();
        doc.body.appendChild(script);
      };
      const notificarLuzAFrame = () => {
        if (frame && frame.contentWindow && window.FTTHLuzGlobal) {
          const st = window.FTTHLuzGlobal.getEstado();
          frame.contentWindow.postMessage({
            source: 'mapolt-pop-v25-parent',
            type: 'sync-luz',
            payload: st
          }, window.location.origin);
        }
      };

      window.addEventListener('ftth:luz-actualizada', notificarLuzAFrame);
      window.addEventListener('ftth:luz-apagada', notificarLuzAFrame);

      frame.addEventListener('load', () => {
        inyectarPuente();
        setTimeout(notificarLuzAFrame, 400);
      }, { once: true });

      if (frame.contentDocument && frame.contentDocument.readyState === 'complete') {
        inyectarPuente();
        setTimeout(notificarLuzAFrame, 400);
      }
    }
    async function prepararDatosV25() {
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/nodo`), { cache: 'no-store' });
      if (!response.ok) throw new Error('No se pudo cargar el armario para el HTML v25.');
      const nodo = await response.json();
      const catalogos = {};
      for (const categoria of ['olt', 'odf', 'switches', 'splitter']) {
        const tipos = window.FTTHTipos && window.FTTHTipos.getTipos
          ? await window.FTTHTipos.getTipos(categoria)
          : [];
        catalogTypes[categoria] = tipos;
        catalogos[categoria === 'switches' ? 'switch' : categoria] = tipos[0] || {};
      }
      return { ...nodo, armario_id: current.id, armario_nombre: current.tipoNombre || `Armario #${current.id}`, catalogTypes, catalogos };
    }
    async function enviarDatosV25() {
      if (!v25Frame || !v25Frame.contentWindow) return;
      const datos = await prepararDatosV25();
      v25Frame.contentWindow.postMessage({ source: 'mapolt-pop-v25-parent', type: 'init', payload: datos }, window.location.origin);
    }
    /** Devuelve al HTML v25 el resultado REAL del guardado (ok / error). */
    function responderV25(requestId, payload) {
      if (!v25Frame || !v25Frame.contentWindow) return;
      v25Frame.contentWindow.postMessage({
        source: 'mapolt-pop-v25-parent',
        type: 'save-result',
        requestId: requestId || null,
        payload: payload || {},
      }, window.location.origin);
    }
    async function recibirMensajeV25(event) {
      if (!v25Frame || event.source !== v25Frame.contentWindow || event.origin !== window.location.origin) return;
      const message = event.data || {};
      if (message.source !== 'mapolt-pop-v25') return;
      try {
        if (message.type === 'torch-lock') {
          const payload = message.payload || {};
          if (window.FTTHLuzGlobal) {
            window.FTTHLuzGlobal.activar({
              direccion: payload.dir === 'L' ? 'left' : 'right',
              origen: payload.origin || 'Armario OLT HUB',
              potencia: payload.potVal,
              color: payload.color || '#22c55e',
              cableIds: payload.cableIds || [],
              nodosIds: payload.nodosIds || [],
              cableId: payload.cableId,
              hiloNum: payload.hiloNum,
              fibraId: payload.fibraId || null,
              litFibers: payload.litFibers || [],
              litPorts: payload.litPorts || [],
              connKeys: payload.connKeys || [],
              hilosIluminados: payload.hilosIluminados || [],
              fuente: 'armario',
              items: payload.items || []
            });
          }
          return;
        }
        if (message.type === 'torch-unlock') {
          if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.apagar();
          return;
        }
        if (message.type === 'comm-toggle') {
          if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.toggleComunicacion();
          return;
        }
        if (message.type === 'ready') {
          await enviarDatosV25();
          return;
        }
        if (message.type === 'equipment-add') {
          await guardarEquipoV25(message.payload || {});
          await enviarDatosV25();
          return;
        }
        if (message.type === 'connection-add') {
          await guardarConexionV25(message.payload || {});
          await enviarDatosV25();
          return;
        }
        if (message.type === 'save-lienzo') {
          // Guardado silencioso del lienzo del armario (posiciones + puntos de control).
          const lienzo = (message.payload || {}).lienzo;
          if (lienzo) await guardarLienzo(lienzo);
          return;
        }
        if (message.type === 'equipment-delete') {
          // Borrado REAL del equipo en el backend (con sincronización previa y forzado)
          const payload = message.payload || {};
          if (Array.isArray(payload.conexiones)) {
            try { await sincronizarConexionesV25({ conexiones: payload.conexiones }); }
            catch (error) { console.warn('Conexiones tras borrar el equipo:', error.message); }
          }
          await borrarDispositivoV25(payload.dispositivo_id);
          await enviarDatosV25();
          return;
        }
        if (message.type === 'cable-delete') {
          // El cable se suelta de ESTE nodo; sigue existiendo en el mapa.
          const payload = message.payload || {};
          const ok = await desanclarCableV25(payload.cable_id);
          if (ok) {
            try { await sincronizarConexionesV25({ conexiones: payload.conexiones || [] }); }
            catch (error) { console.warn('Conexiones tras quitar el cable:', error.message); }
          }
          await enviarDatosV25();
          return;
        }
        if (message.type === 'sync-connections') {
          const payload = message.payload || {};
          try {
            // El lienzo (posiciones y puntos de control) se guarda en el servidor
            // ANTES de las conexiones: es lo que el usuario espera recuperar.
            const lienzoOk = payload.lienzo ? await guardarLienzo(payload.lienzo) : true;
            const data = await sincronizarConexionesV25(payload);
            responderV25(message.requestId, {
              ok: lienzoOk !== false,
              guardadas: Number(data.guardadas) || 0,
              total: (payload.conexiones || []).length,
              error: lienzoOk === false
                ? 'Las conexiones se guardaron, pero NO la disposición del lienzo (posiciones y puntos de control).'
                : undefined,
            });
          } catch (error) {
            responderV25(message.requestId, { ok: false, error: error.message });
            mostrarAviso(error.message, 'error');
          }
          return;
        }
      } catch (error) {
        mostrarAviso(error.message, 'error');
      }
    }
    async function guardarEquipoV25(payload) {
      const tipo = String(payload.tipo || '').toUpperCase();
      const categoria = tipo === 'SWITCH' ? 'switches' : tipo.toLowerCase();
      const tipos = catalogTypes[categoria] || [];
      const ratio = Number(payload.ratio) || 8;
      let plantilla = null;
      if (payload.tipo_id) {
        plantilla = tipos.find(item => Number(item.id) === Number(payload.tipo_id)) || null;
      }
      if (!plantilla) {
        plantilla = tipos.find(item => {
          const props = item.propiedades || {};
          const clase = String(props.clase || '').toUpperCase();
          const salidas = Number(props.salidas) || Number(String(props.relacion_division || '').split('x')[1]);
          return tipo !== 'SPLITTER' || (clase === String(payload.clase || '').toUpperCase() && salidas === ratio);
        }) || tipos[0];
      }
      const tipoId = payload.tipo_id ? Number(payload.tipo_id) : (plantilla ? Number(plantilla.id) : null);
      const propsPlantilla = (plantilla && plantilla.propiedades) || {};
      const puertosOut = tipo === 'SPLITTER'
        ? ratio
        : (propsPlantilla.puertos_pon ? Number(propsPlantilla.puertos_pon) : null)
          || Number(propsPlantilla.cantidad_puertos)
          || Number(propsPlantilla.puertos)
          || (tipo === 'OLT' ? 8 : 24);
      const body = {
        tipo: tipo === 'SWITCH' ? 'switch' : tipo.toLowerCase(),
        tipo_id: tipoId,
        division: tipo === 'SPLITTER' ? `1x${ratio}` : null,
        puertos_out: puertosOut,
        serie: payload.nombre || undefined,
        estado: payload.estado || 'Implementado',
      };
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/dispositivos`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'No se pudo guardar el equipo del HTML v25.');
      mostrarAviso('Equipo guardado en Map OLT.', 'success');
      return data;
    }
    async function borrarDispositivoV25(dispositivoId) {
      const id = Number(dispositivoId);
      if (!current || !current.id || !id) return false;
      const response = await fetch(apiUrl(`/api/contenedores/${current.id}/dispositivos/${id}?forzar=true`), {
        method: 'DELETE',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        mostrarAviso(data.detail || data.mensaje_es || 'No se pudo eliminar el equipo.', 'error');
        return false;
      }
      mostrarAviso('Equipo eliminado en el backend.', 'success');
      return true;
    }
    /* El "cable" del armario es un elemento del MAPA anclado por un extremo: se
       suelta SOLO el extremo que apunta a este nodo (el cable sigue en el mapa). */
    async function desanclarCableV25(cableId) {
      const id = Number(cableId);
      if (!current || !current.id || !id) return false;
      let extremos = [];
      try {
        const nodo = await (await fetch(apiUrl(`/api/elementos/${current.id}/nodo`), { cache: 'no-store' })).json();
        const vistos = new Set();
        (nodo.hilos || []).forEach((h) => {
          if (Number(h.cable_id) !== id || !h.cable_tipo || vistos.has(h.cable_id)) return;
          vistos.add(h.cable_id);
          if (Number(h.cable_tipo.extremo_A_id) === Number(current.id)) extremos.push('A');
          if (Number(h.cable_tipo.extremo_B_id) === Number(current.id)) extremos.push('B');
        });
      } catch (error) { /* si no se puede leer, se sueltan los dos extremos */ }
      if (!extremos.length) extremos = ['A', 'B'];
      const cuerpo = { propiedades_instancia: {} };
      extremos.forEach((lado) => {
        cuerpo[`extremo_${lado}_id`] = null;
        cuerpo.propiedades_instancia[`lado_${lado}`] = null;
      });
      const response = await fetch(apiUrl(`/api/elementos/${id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        mostrarAviso(data.detail || 'No se pudo quitar el cable del armario.', 'error');
        return false;
      }
      mostrarAviso('Cable quitado del armario (sigue existiendo en el mapa).', 'success');
      return true;
    }
    async function sincronizarConexionesV25(payload) {
      const total = (payload.conexiones || []).length;
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/conexiones-sincronizar`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detalle = typeof data.detail === 'string' ? data.detail : '';
        throw new Error(detalle || 'No se pudieron sincronizar las conexiones.');
      }
      const guardadas = Number(data.guardadas) || 0;
      if (guardadas < total) {
        throw new Error(`Map OLT guardó ${guardadas} de ${total} conexión(es). `
          + 'Revisa que los puertos e hilos existan en el armario.');
      }
      console.log('[v25-bridge] Conexiones sincronizadas:', data);
      return data;
    }
    async function guardarConexionV25(payload) {
      const from = payload.from || {};
      const to = payload.to || {};
      const portA = from.mapoltPortId ? Number(from.mapoltPortId) : null;
      const portB = to.mapoltPortId ? Number(to.mapoltPortId) : null;
      const fiberA = from.mapoltFibraId ? Number(from.mapoltFibraId) : null;
      const fiberB = to.mapoltFibraId ? Number(to.mapoltFibraId) : null;
      let body;
      if (portA && portB) {
        body = {
          puerto_origen_id: portA,
          puerto_id: portB,
          tipo: 'jumper',
          propiedades: {
            origen: 'pop_gestor_v25',
            tipo_enlace: 'jumper',
            puerto_origen_id: portA,
            puerto_destino_id: portB,
          }
        };
      } else if ((fiberA && portB) || (fiberB && portA)) {
        const fid = fiberA || fiberB;
        const pid = portB || portA;
        const ext = fiberA ? (from.mapoltExtremo || 'A') : (to.mapoltExtremo || 'B');
        body = {
          fibra_a_id: fid,
          extremo_a: ext,
          puerto_id: pid,
          tipo: 'conector',
          propiedades: { origen: 'pop_gestor_v25', puerto_id: pid, fibra_id: fid }
        };
      } else if (fiberA && fiberB) {
        body = {
          fibra_a_id: fiberA,
          extremo_a: from.mapoltExtremo || 'A',
          fibra_b_id: fiberB,
          extremo_b: to.mapoltExtremo || 'B',
          tipo: 'paso',
          propiedades: { origen: 'pop_gestor_v25' }
        };
      } else {
        throw new Error('La conexión v25 no corresponde a puertos o fibras válidas de Map OLT.');
      }
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/empalmes`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'No se pudo guardar la conexión del HTML v25.');
      mostrarAviso('✓ Conexión guardada en Map OLT.', 'success');
      return data;
    }
    root.classList.add('oz-v7-modal-mode');
    root.innerHTML = `
      <div class="pop-paper-shell oz-v7-window ${isWinMaximized ? 'is-maximized' : ''}" id="oz-v7-main-win" role="dialog" aria-modal="true" aria-label="Diagrama de Caja y Manga" style="${(!isWinMaximized && savedWinRect) ? `width:${savedWinRect.w}px;height:${savedWinRect.h}px;` : ''}">
        <!-- 8 Orillos y esquinas para redimensionamiento libre con el cursor -->
        <div class="oz-v7-resizer-n"  data-v7-resize="n"></div>
        <div class="oz-v7-resizer-s"  data-v7-resize="s"></div>
        <div class="oz-v7-resizer-e"  data-v7-resize="e"></div>
        <div class="oz-v7-resizer-w"  data-v7-resize="w"></div>
        <div class="oz-v7-resizer-ne" data-v7-resize="ne"></div>
        <div class="oz-v7-resizer-nw" data-v7-resize="nw"></div>
        <div class="oz-v7-resizer-se" data-v7-resize="se"></div>
        <div class="oz-v7-resizer-sw" data-v7-resize="sw"></div>

        <!-- CABECERA DE LA VENTANA EMERGENTE (Pegada a ras del marco) -->
        <header class="oz-v7-header">
          <div class="oz-v7-header-brand">
            <span class="oz-v7-status-dot"></span>
            <span class="oz-v7-header-title" id="oz-v7-header-title">${esc(title)}</span>
            <span class="oz-v7-header-sub">${esc(category)} · DIAGRAMA VISUAL</span>
          </div>
          <div class="oz-v7-win-controls">
            <button type="button" class="oz-v7-win-btn" data-action="v7-toggle-max" title="Ampliar / Reducir ventana">🗖</button>
            <button type="button" class="oz-v7-win-btn is-close" data-action="close" title="Cerrar ventana">✕</button>
          </div>
        </header>

        <!-- BARRA SUPERIOR DEL MARCO INTERNO (Orillos ultra finos, sin separadores) -->
        <div class="oz-v7-topbar">
          <div class="oz-v7-btn-group">
            <!-- 1. Linterna (☼), Pasar luz izquierda (⇐), Pasar luz derecha (⇒) -->
            <button type="button" class="oz-v7-sq-btn ${lampOn ? 'is-on' : ''}" data-action="lamp" data-tip="Linterna">☼</button>
            <button type="button" class="oz-v7-sq-btn ${torchDirection === 'left' ? 'is-active' : ''}" data-tool="torch-left" data-tip="Pasar luz hacia la izquierda">⇐</button>
            <button type="button" class="oz-v7-sq-btn ${torchDirection === 'right' ? 'is-active' : ''}" data-tool="torch-right" data-tip="Pasar luz hacia la derecha">⇒</button>

            <!-- 2. Símbolos técnicos de OTDR Izquierda y Derecha -->
            <button type="button" class="oz-v7-sq-btn" data-action="v7-otdr-left" data-tip="OTDR Izquierda">
              <svg width="20" height="17" viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <rect x="1.5" y="2" width="25" height="20" stroke-width="1.8"/>
                <polyline points="5,5 5,18 23,18" stroke-width="1.1" opacity="0.5"/>
                <polyline points="22,7 17,9.5 15.5,5.5 14,11.5 10,13.5 9,15.5 6,16.5" stroke-width="1.9"/>
                <path d="M13 6H7M7 6L9.5 4M7 6L9.5 8" stroke-width="1.6"/>
              </svg>
            </button>
            <button type="button" class="oz-v7-sq-btn" data-action="v7-otdr-right" data-tip="OTDR Derecha">
              <svg width="20" height="17" viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <rect x="1.5" y="2" width="25" height="20" stroke-width="1.8"/>
                <polyline points="5,5 5,18 23,18" stroke-width="1.1" opacity="0.5"/>
                <polyline points="6,7 11,9.5 12.5,5.5 14,11.5 18,13.5 19,15.5 22,16.5" stroke-width="1.9"/>
                <path d="M15 6H21M21 6L18.5 4M21 6L18.5 8" stroke-width="1.6"/>
              </svg>
            </button>

            <!-- 3. Diagrama Izquierda y Derecha -->
            <button type="button" class="oz-v7-sq-btn" data-action="v7-diag-left" data-tip="Diagrama Izquierda">
              <svg width="16" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="14" y="4" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/><path d="M14 7H7a3 3 0 0 0-3 3v4"/><polyline points="7 11 4 14 1 11"/></svg>
            </button>
            <button type="button" class="oz-v7-sq-btn" data-action="v7-diag-right" data-tip="Diagrama Derecha">
              <svg width="16" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M10 7h7a3 3 0 0 1 3 3v4"/><polyline points="17 11 20 14 23 11"/></svg>
            </button>

            <!-- Botón Ficha de Propiedades de la Caja -->
            <button type="button" class="oz-v7-sq-btn" data-action="v7-open-props-modal" data-tip="Abrir Ficha de Propiedades de la Caja">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>

            <!-- 4. Calcular Potencia (Acelerómetro de carro) -->
            <button type="button" class="oz-v7-sq-btn ${showPowerBadges ? 'is-active' : ''}" data-action="v7-calc-power" data-tip="Calcular Potencia">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 14l4-4"/>
                <path d="M3.34 19a10 10 0 1 1 17.32 0"/>
                <circle cx="12" cy="14" r="1.5" fill="currentColor"/>
                <path d="M6 14h1.5M12 7v1.5M16.5 14H18"/>
              </svg>
            </button>

            <!-- 5. Inicio y Fin de Fibra -->
            <button type="button" class="oz-v7-sq-btn" data-action="v7-fiber-ends" data-tip="Inicio y Fin de Fibra">
              <svg width="16" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="5" cy="6" r="3"/><circle cx="19" cy="18" r="3"/><path d="M8 6h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H9a2 2 0 0 0-2 2v2"/><line x1="16" y1="18" x2="8" y2="18"/></svg>
            </button>

            <!-- 6. Importar Caja (PNG o PDF) -->
            <div style="position:relative; display:inline-block;">
              <button type="button" class="oz-v7-sq-btn" data-action="v7-import-menu" data-tip="Importar Caja (PNG / PDF)">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              </button>
              <div id="oz-v7-import-dropdown" class="hidden" style="position:absolute; left:0; top:32px; background:#ffffff; border:1px solid #cbd5e1; border-top:3px solid #0284c7; box-shadow:0 12px 28px rgba(0,0,0,0.18); z-index:250000; width:165px;">
                <div style="background:#f8fafc; color:#475569; font-size:10.5px; font-weight:800; padding:6px 10px; text-transform:uppercase; border-bottom:1px solid #e2e8f0;">
                  Formato de Caja
                </div>
                <button type="button" data-export-fmt="PNG" style="width:100%; text-align:left; padding:8px 10px; font-size:11.5px; font-weight:700; color:#1e293b; background:#fff; border:none; border-bottom:1px solid #f1f5f9; cursor:pointer; display:flex; align-items:center; gap:8px;">
                  <span style="padding:2px 5px; background:#e0f2fe; color:#0284c7; border:1px solid #7dd3fc; font-size:10px; font-weight:800;">PNG</span>
                  Imagen PNG
                </button>
                <button type="button" data-export-fmt="PDF" style="width:100%; text-align:left; padding:8px 10px; font-size:11.5px; font-weight:700; color:#1e293b; background:#fff; border:none; cursor:pointer; display:flex; align-items:center; gap:8px;">
                  <span style="padding:2px 5px; background:#ffe4e6; color:#be123c; border:1px solid #fda4af; font-size:10px; font-weight:800;">PDF</span>
                  Documento PDF
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- ÁREA CENTRAL: LIENZO DEL DIAGRAMA AL FONDO + PANEL DERECHO FLOTANTE + RIEL DE 4 ICONOS -->
        <div class="oz-v7-center">
          <main class="pop-paper-stage" style="flex:1; position:relative; min-width:0; min-height:0; overflow:hidden;">
            ${renderTab(category)}
          </main>

          <!-- PANEL DERECHO FLOTANTE (Estilo Inspector de Splitter Cuadriculado) -->
          <aside id="oz-v7-right-drawer" class="oz-v7-drawer ${activeRightTab ? '' : 'is-closed'}">
            <header class="oz-v7-drawer-header">
              <div>
                <div class="oz-v7-drawer-eyebrow" id="oz-v7-drawer-eyebrow">⠿ PROPIEDADES DE CAJA</div>
                <div class="oz-v7-drawer-title" id="oz-v7-drawer-title">${esc(title)}</div>
              </div>
              <button type="button" class="oz-v7-drawer-close" data-action="v7-close-drawer" title="Cerrar pestaña">&times;</button>
            </header>

            <!-- PESTAÑA 1: ! PROPIEDADES DE CAJA -->
            <div id="oz-v7-pane-props" class="oz-v7-pane ${activeRightTab === 'props' ? '' : 'hidden'}">
              <button type="button" id="oz-v7-btn-open-full-props" style="width:100%; margin-bottom:12px; padding:7px 10px; background:#0f172a; color:#ffffff; font-size:11.5px; font-weight:700; border:none; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                Ficha Completa de Propiedades (Modal)
              </button>
              <div class="oz-v7-sec-title">Identificación</div>
              <div style="margin-bottom:10px;">
                <label class="oz-v7-label">Nombre:</label>
                <input type="text" id="oz-v7-prop-nombre" class="oz-v7-input" value="${esc(title)}">
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
                <div>
                  <label class="oz-v7-label">Tipo de Caja (Plantilla):</label>
                  <select id="oz-v7-prop-tipo" class="oz-v7-input" style="border-radius:0 !important;"></select>
                </div>
                <div>
                  <label class="oz-v7-label">Instalación:</label>
                  <input type="text" id="oz-v7-prop-instalacion" class="oz-v7-input" readonly value="Aérea / Poste">
                </div>
              </div>
              <div class="oz-v7-divider"></div>
              <div class="oz-v7-sec-title">Opciones y Estado</div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
                <div>
                  <label class="oz-v7-label">Estado:</label>
                  <select id="oz-v7-prop-estado" class="oz-v7-input">
                    <option value="Implantado">Implantado</option>
                    <option value="En Proyecto">En Proyecto</option>
                    <option value="No Implantado">No Implantado</option>
                  </select>
                </div>
                <div>
                  <label class="oz-v7-label">Certificada:</label>
                  <div style="margin-top:6px;">
                    <label style="display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:#0f172a; font-weight:600; cursor:pointer;">
                      <input type="checkbox" id="oz-v7-prop-certificada" checked> Sí (Operativa)
                    </label>
                  </div>
                </div>
              </div>
              <div class="oz-v7-divider"></div>
              <div class="oz-v7-sec-title">Etiquetas y Observaciones</div>
              <div style="margin-bottom:10px;">
                <label class="oz-v7-label">Etiquetas de Caja:</label>
                <div id="oz-v7-prop-tags-wrap" style="display:flex; flex-wrap:wrap; gap:5px; min-height:28px; padding:4px 6px; background:#f8fafc; border:1px solid #cbd5e1; margin-bottom:6px;"></div>
                <div style="display:flex; gap:6px;">
                  <select id="oz-v7-prop-tag-select" class="oz-v7-input" style="height:28px; padding:0 6px; font-size:11px; flex:1;">
                    <option value="">+ Seleccionar etiqueta...</option>
                  </select>
                  <button type="button" id="oz-v7-btn-new-tag" style="padding:0 10px; font-size:11px; background:#0284c7; color:#fff; border:none; cursor:pointer; font-weight:700; white-space:nowrap;">+ Nueva</button>
                </div>
                <div id="oz-v7-new-tag-box" style="display:none; flex-direction:column; gap:5px; padding:6px; background:#f1f5f9; border:1px solid #cbd5e1; margin-top:6px;">
                  <div style="display:flex; gap:5px; align-items:center;">
                    <input type="text" id="oz-v7-new-tag-name" class="oz-v7-input" placeholder="Nombre etiqueta..." style="flex:1; height:26px;">
                    <input type="color" id="oz-v7-new-tag-color" value="#0284c7" style="width:28px; height:26px; padding:0; border:1px solid #cbd5e1; cursor:pointer;">
                  </div>
                  <div style="display:flex; justify-content:flex-end; gap:5px;">
                    <button type="button" id="oz-v7-btn-tag-cancel" style="padding:2px 8px; font-size:10px; background:#e2e8f0; border:none; cursor:pointer; font-weight:600;">Cancelar</button>
                    <button type="button" id="oz-v7-btn-tag-create" style="padding:2px 8px; font-size:10px; background:#10b981; color:#fff; border:none; cursor:pointer; font-weight:700;">Crear y agregar</button>
                  </div>
                </div>
              </div>
              <div>
                <label class="oz-v7-label">Observaciones:</label>
                <textarea id="oz-v7-prop-obs" rows="2" class="oz-v7-input" placeholder="Observaciones o notas sobre esta caja..."></textarea>
              </div>
              <div style="margin-top:14px; display:flex; gap:8px;">
                <button type="button" id="oz-v7-btn-save-props" style="flex:1; padding:8px 12px; background:#0284c7; color:#ffffff; font-size:12px; font-weight:700; border:none; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                  Guardar Propiedades
                </button>
              </div>
            </div>

            <!-- PESTAÑA 2: RELOJITO (Historial de Modificaciones) -->
            <div id="oz-v7-pane-history" class="oz-v7-pane ${activeRightTab === 'history' ? '' : 'hidden'}">
              <div class="oz-v7-sec-title">Historial de Modificaciones</div>
              <div id="oz-v7-history-list">
                <div style="padding:12px; background:#f8fafc; border:1px solid #e2e8f0; text-align:center; color:#64748b; font-size:11.5px; font-weight:600;">
                  Cargando historial de la caja...
                </div>
              </div>
            </div>

            <!-- PESTAÑA 3: IMAGEN (Agregar Imagen) -->
            <div id="oz-v7-pane-images" class="oz-v7-pane ${activeRightTab === 'images' ? '' : 'hidden'}">
              <div class="oz-v7-sec-title">Cargar Imágenes de la Caja</div>
              <label style="display:block; border:1px dashed #0284c7; background:#f8fafc; padding:14px; text-align:center; cursor:pointer; margin-bottom:12px;">
                <input type="file" id="oz-v7-input-image" accept="image/*" style="display:none;">
                <div style="display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; background:#e0f2fe; color:#0284c7; margin-bottom:6px;">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                </div>
                <div style="font-size:12px; font-weight:700; color:#0284c7;">+ Agregar Imagen</div>
                <div style="font-size:11px; color:#64748b; margin-top:2px;">Haz clic para seleccionar archivo (PNG, JPG)</div>
              </label>
              <div id="oz-v7-images-list"></div>
            </div>

            <!-- PESTAÑA 4: MALETITA (Agregar Pendiente) -->
            <div id="oz-v7-pane-pending" class="oz-v7-pane ${activeRightTab === 'pending' ? '' : 'hidden'}">
              <div class="oz-v7-sec-title">Agregar Pendiente</div>
              <div style="margin-bottom:8px;">
                <label class="oz-v7-label">Descripción del pendiente:</label>
                <textarea id="oz-v7-input-pending" rows="2" class="oz-v7-input" placeholder="Escribe la tarea o pendiente de esta caja..."></textarea>
              </div>
              <button type="button" id="oz-v7-btn-add-pending" style="width:100%; padding:7px 10px; background:#0284c7; color:#ffffff; font-size:11.5px; font-weight:700; text-transform:uppercase; border:none; cursor:pointer; margin-bottom:12px;">
                + Agregar Pendiente
              </button>
              <div class="oz-v7-divider"></div>
              <div class="oz-v7-sec-title">Pendientes Registrados</div>
              <div id="oz-v7-pending-list"></div>
            </div>
          </aside>

          <!-- RIEL VERTICAL DERECHO DE 4 ICONOS (Sin bordes en los cuadros) -->
          <div class="oz-v7-right-rail">
            <button type="button" class="oz-v7-sq-btn is-borderless tip-left ${activeRightTab === 'props' ? 'is-active' : ''}" data-right-tab="props" data-tip="Propiedades de Caja">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="7" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </button>
            <button type="button" class="oz-v7-sq-btn is-borderless tip-left ${activeRightTab === 'history' ? 'is-active' : ''}" data-right-tab="history" data-tip="Historial de Modificaciones">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </button>
            <button type="button" class="oz-v7-sq-btn is-borderless tip-left ${activeRightTab === 'images' ? 'is-active' : ''}" data-right-tab="images" data-tip="Cargar Imágenes">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="3" width="18" height="18"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            </button>
            <button type="button" class="oz-v7-sq-btn is-borderless tip-left ${activeRightTab === 'pending' ? 'is-active' : ''}" data-right-tab="pending" data-tip="Pendientes / Cargar Pendientes">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="2" y="7" width="20" height="14"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="2" y1="13" x2="22" y2="13"/></svg>
            </button>
          </div>
        </div>

        <!-- BARRA INFERIOR DEL MARCO INTERNO -->
        <div class="oz-v7-botbar">
          <div class="oz-v7-btn-group">
            <button type="button" class="oz-v7-sq-btn tip-up" data-tool="cable-salida" data-tip="Agregar cable de salida">⇤</button>
            <button type="button" class="oz-v7-sq-btn tip-up" data-tool="cable-entrada" data-tip="Agregar cable de entrada">⇥</button>
            <button type="button" class="oz-v7-sq-btn tip-up ${activeTool === 'cortar' ? 'is-active' : ''}" data-tool="cortar" data-tip="Cortar elemento / splitter / fusión">✂</button>

            <!-- Botón 1 separado: AGREGAR SPLITTER (Icono de Tipos de Objetos en color negro) -->
            <button type="button" class="oz-v7-sq-btn tip-up" data-tool="splitter" data-tip="Agregar Splitter">
              <svg width="18" height="18" viewBox="0 0 100 100" fill="none">
                <line x1="6" y1="50" x2="30" y2="50" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
                <circle cx="6" cy="50" r="4.5" fill="currentColor"/>
                <rect x="30" y="40" width="22" height="20" rx="2" stroke="currentColor" stroke-width="6"/>
                <g stroke="currentColor" stroke-width="4.5" stroke-linecap="round">
                  <path d="M52,46 C66,46 66,14 84,14"/>
                  <path d="M52,49 C68,49 68,34 84,34"/>
                  <path d="M52,51 C68,51 68,66 84,66"/>
                  <path d="M52,54 C66,54 66,86 84,86"/>
                </g>
                <circle cx="84" cy="14" r="4.5" fill="currentColor"/>
                <circle cx="84" cy="34" r="4.5" fill="currentColor"/>
                <circle cx="84" cy="66" r="4.5" fill="currentColor"/>
                <circle cx="84" cy="86" r="4.5" fill="currentColor"/>
              </svg>
            </button>

            <!-- Botón 2 separado: AGREGAR FUSIÓN (Icono de Fusión en color negro) -->
            <button type="button" class="oz-v7-sq-btn tip-up ${activeTool === 'fusion' ? 'is-active' : ''}" data-tool="fusion" data-tip="Agregar Fusión">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="8" y="8" width="8" height="8"/>
                <path d="M1 12h7M16 12h7"/>
              </svg>
            </button>

            <!-- Botón 3 separado: AGREGAR SWITCH (Icono de Switch en color negro) -->
            <button type="button" class="oz-v7-sq-btn tip-up" data-tool="switch" data-tip="Agregar Switch">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="6" width="20" height="12"/>
                <path d="M6 12h.01M10 12h.01M14 12h.01M18 12h.01"/>
              </svg>
            </button>

            <button type="button" class="oz-v7-sq-btn tip-up ${(!activeTool || activeTool === 'select') ? 'is-active' : ''}" data-tool="select" data-tip="Seleccionar">↖</button>
            <button type="button" class="oz-v7-sq-btn is-danger tip-up ${activeTool === 'delete' ? 'is-active' : ''}" data-tool="delete" data-tip="Eliminar elemento">⌫</button>
            <button type="button" class="oz-v7-sq-btn tip-up" data-tool="undo" data-tip="Deshacer (Ctrl+Z)">↶</button>
            <button type="button" class="oz-v7-sq-btn tip-up" data-tool="redo" data-tip="Rehacer (Ctrl+Y)">↷</button>
          </div>

          <div class="oz-v7-btn-group">
            <button type="button" class="oz-v7-sq-btn is-firm tip-up" data-action="v7-qr" data-tip="Código QR de la Caja">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="7"/>
                <rect x="14" y="3" width="7" height="7"/>
                <rect x="3" y="14" width="7" height="7"/>
                <rect x="14" y="14" width="3" height="3"/>
                <path d="M21 14v3h-3M14 21h7v-3M17 17h.01"/>
              </svg>
            </button>
            <button type="button" class="oz-v7-action-btn is-apply" data-action="v7-apply">APLICAR</button>
            <button type="button" class="oz-v7-action-btn is-save-close" data-action="v7-save-close">GUARDAR Y CERRAR</button>
          </div>
        </div>
      </div>`;
    bind();
    applyZoom();
    dibujarConexiones();
  }
  function renderTab(category) {
    if (activeTab === 'matrix') {
      return renderMatrix();
    }
    if (activeTab === 'dyn') {
      return `<section class="pop-paper-dyn" id="pop-paper-dyn">
        <div class="pop-paper-world" id="pop-paper-world">
          ${renderWorld(category)}
        </div>
      </section>`;
    }
    function renderWorld(category) {
      const devices = nodeData && Array.isArray(nodeData.dispositivos) ? nodeData.dispositivos : [];
      const cables = agruparCables();
      if (!devices.length && !cables.length) {
        return `<div class="pop-paper-world-note">${esc(category)}<br>Panel dinámico vacío preparado para conexiones reales.</div>`;
      }

      const deviceHtml = devices.map((device, index) => {
        const catalogType = splitterTypes.find(type => Number(type.id) === Number(device.tipo_id));
        const props = catalogType && catalogType.propiedades || {};
        const deviceType = String(device.tipo || '').toLowerCase();
        const visualType = deviceType === 'switch' ? 'SWITCH' : deviceType === 'olt' ? 'OLT' : deviceType === 'odf' ? 'ODF' : deviceType === 'splitter' ? 'SPLITTER' : String(device.tipo || 'EQUIPO').toUpperCase();
        const clase = catalogType ? (esTipoAC(catalogType) ? 'AC' : 'AF') : (String(device.propiedades && device.propiedades.clase || props.clase || '').toUpperCase() === 'AC' || props.cliente === true ? 'AC' : 'AF');
        const division = device.division || props.relacion_division || 'sin división';
        const ports = (nodeData.puertos || []).filter(port => Number(port.dispositivo_id) === Number(device.id));
        const inputs = ports.filter(port => port.direccion === 'IN');
        const outputs = ports.filter(port => port.direccion === 'OUT');
        const rows = outputs.length || Number(device.puertos_out) || (visualType === 'OLT' ? 8 : visualType === 'SWITCH' ? 12 : visualType === 'ODF' ? 24 : 1);
        const input = inputs[0] || { direccion: 'IN', puerto_no: 1, estado: 'libre' };
        const savedDevPos = devicePositions[device.id];
        const position = savedDevPos || (nodeData.posiciones && nodeData.posiciones[device.id]
          ? nodeData.posiciones[device.id]
          : { x: 1820 + (index % 2) * 220, y: 1280 + Math.floor(index / 2) * 240 });
        if (visualType === 'SPLITTER') {
          let claseSplitter = 'AF';
          if (device.tipo_id) {
            const catalogTipo = splitterTypes.find(t => t.id === device.tipo_id);
            if (catalogTipo && esTipoAC(catalogTipo)) {
              claseSplitter = 'AC';
            }
          }
          if (device.propiedades && String(device.propiedades.clase || '').toUpperCase() === 'AC') {
            claseSplitter = 'AC';
          }
          const pIn = inputs[0] || ports.find(p => String(p.direccion || '').toUpperCase() === 'IN') || { id: null, etiqueta: 'IN 1', direccion: 'IN', puerto_no: 1 };
          const pInLit = pIn.potencia_dbm != null;
          const pInPot = pInLit ? `${Number(pIn.potencia_dbm) > 0 ? '+' : ''}${Number(pIn.potencia_dbm).toFixed(2)} dBm` : 'IN';
          const pInExtra = pInLit ? ` · Potencia: ${pInPot} (${esc(pIn.origen || 'PON')})` : '';
          const titleIn = `Puerto Entrada ${esc(pIn.etiqueta || 'IN 1')}${pInExtra}`;
          const outList = outputs.length ? outputs : ports.filter(p => String(p.direccion || '').toUpperCase() !== 'IN');
          const outRows = outList.map((outPort, idx) => {
            const color = EIA598_BUFFERS[idx % 12] || { name: 'Gris', hex: '#64748b' };
            const pOutLit = outPort.potencia_dbm != null;
            const pOutPot = pOutLit ? `${Number(outPort.potencia_dbm) > 0 ? '+' : ''}${Number(outPort.potencia_dbm).toFixed(2)} dBm` : '';
            const pOutExtra = pOutLit ? ` · Potencia: ${pOutPot} (${esc(outPort.origen || 'Splitter')})` : '';
            const titleOut = `Puerto Salida ${esc(outPort.etiqueta || `OUT ${idx + 1}`)}${pOutExtra}`;
            return `<div class="pop-paper-cable-row" style="display:grid; grid-template-columns:12px 1fr 14px; align-items:center; gap:5px; min-height:19px; padding:0 7px; border-bottom:1px solid #eef2f7; font-size:8px;">
              <span class="pop-paper-cable-color" style="background:${color.hex}; width:9px; height:9px; border:1px solid #475569; border-radius:2px;" title="${color.name}"></span>
              <span style="font-weight:600; color:#1e293b; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(outPort.etiqueta || `OUT ${idx + 1}`)}</span>
              <span class="pop-paper-cable-port right" data-port-type="device" data-port-id="${outPort.id || ''}" data-device-id="${device.id}" data-color="${color.hex}" title="${esc(titleOut)}" style="justify-self:end; cursor:crosshair;"></span>
            </div>`;
          }).join('');
          const divisionStr = device.division || (outList.length ? `1:${outList.length}` : '1:8');
          const titulo = device.serie || `SPLITTER ${claseSplitter} ${divisionStr}`;
          const devProps = device.propiedades || {};
          const devTagsList = Array.isArray(device.etiquetas) && device.etiquetas.length
            ? device.etiquetas
            : (Array.isArray(devProps.etiquetas) && devProps.etiquetas.length
              ? devProps.etiquetas
              : (device.etiqueta ? [device.etiqueta] : (devProps.etiqueta ? [devProps.etiqueta] : [])));
          const devColores = device.etiquetas_colores || devProps.etiquetas_colores || {};
          const ozTagsHtml = renderEtiquetasPills(devTagsList, devColores, device);
          const subtitulo = `SPLITTER ${claseSplitter} · ${divisionStr} · ${device.atenuacion_db != null ? device.atenuacion_db + ' dB' : '14.0 dB'} · IN: ${pInPot}`;
          if (esDisenoOzmap()) {
            const SPL_W = 38;
            const outCount = Math.max(2, outList.length || 8);
            const STEP_OUT = 10.5;
            const SPL_H = Math.max(78, Math.round((outCount - 1) * STEP_OUT + 14));
            const inY = Math.round(SPL_H / 2);
            const inPotStr = pInLit ? `${Number(pIn.potencia_dbm) > 0 ? '+' : ''}${Number(pIn.potencia_dbm).toFixed(2)} dBm` : '— dBm';
            const inTipHtml = `<b>${esc(titulo)} · IN</b> · Potencia: <b>${esc(inPotStr)}</b>`;
            const outPortsHtml = outList.map((outPort, idx) => {
              const oy = Math.round(7 + idx * STEP_OUT);
              const pOutLit = outPort.potencia_dbm != null;
              const pOutPotStr = pOutLit ? `${Number(outPort.potencia_dbm) > 0 ? '+' : ''}${Number(outPort.potencia_dbm).toFixed(2)} dBm` : '— dBm';
              const usedOut = (nodeData && nodeData.empalmes || []).some(e =>
                Number(e.puerto_id) === Number(outPort.id) ||
                Number(e.puerto_origen_id) === Number(outPort.id) ||
                Number(e.fibra_a_id) === -Number(outPort.id) ||
                Number(e.fibra_b_id) === -Number(outPort.id)
              );
              const tipOut = `<b>${esc(titulo)} · OUT ${idx + 1}</b> · ${usedOut ? 'Conectado' : 'Libre'} · Potencia: <b>${esc(pOutPotStr)}</b>`;
              return `<span class="pop-paper-cable-port right oz-v6-spl-out"
                data-port-type="device" data-port-id="${outPort.id || ''}" data-device-id="${device.id}" data-color="#000000"
                data-oz-tip="${esc(tipOut)}"
                style="position:absolute; left:${SPL_W - 4}px; top:${oy - 4}px; width:8px; height:8px; border-radius:50%; background:#ffffff; border:1.5px solid #000000; z-index:16;"></span>`;
            }).join('');
            const divNorm = String(divisionStr).replace(':', 'x');
            const splTip = `<b>${esc(titulo)}</b> (${esc(divNorm)} ${esc(claseSplitter)}) · Atenuación: -${device.atenuacion_db != null ? device.atenuacion_db : '10.5'} dB · Arrastra para mover · Clic der. = Opciones`;
            return `<article class="pop-paper-cable pop-paper-cable--splitter oz-v6-splitter" data-drag-item="device" data-item-id="${device.id}" style="left:${Number(position.x) || 0}px;top:${Number(position.y) || 0}px; position:absolute;">
              <div class="oz-v6-spl-stage" style="position:relative; width:${SPL_W}px; height:${SPL_H}px;" data-oz-tip="${esc(splTip)}">
                <svg width="${SPL_W}" height="${SPL_H}" viewBox="0 0 ${SPL_W} ${SPL_H}" style="overflow:visible; display:block;">
                  <polygon points="0,${inY} ${SPL_W},0 ${SPL_W},${SPL_H}" class="oz-v6-spl-poly" />
                </svg>
                <span class="pop-paper-cable-port left oz-v6-spl-in ${pInLit ? 'is-lit' : ''}"
                  data-port-type="device" data-port-id="${pIn.id || ''}" data-device-id="${device.id}" data-color="#475569"
                  data-oz-tip="${esc(inTipHtml)}"
                  style="position:absolute; left:-4.5px; top:${inY - 4.5}px; width:9px; height:9px; border-radius:50%; background:#ffffff; border:1.6px solid #000000; z-index:16;"></span>
                ${outPortsHtml}
              </div>
              <div class="oz-v6-spl-caption" data-edit-device="${device.id}" title="Clic para editar propiedades y etiquetas · Clic derecho para opciones">
                <b>${esc(titulo)}</b>
                <small>(${esc(divNorm)} ${esc(claseSplitter)})</small>
                ${ozTagsHtml}
              </div>
            </article>`;
          }
          return `<article class="pop-paper-cable pop-paper-cable--splitter" data-drag-item="device" data-item-id="${device.id}" style="left:${Number(position.x) || 0}px;top:${Number(position.y) || 0}px; width:220px; border-left:6px solid #e08600; position:absolute;">
            <!-- Puerto IN centrado en el lateral izquierdo -->
            <div style="position:absolute; left:-14px; top:50%; transform:translateY(-50%); display:flex; flex-direction:column; align-items:center; z-index:15;">
              <span class="pop-paper-cable-port left" data-port-type="device" data-port-id="${pIn.id || ''}" data-device-id="${device.id}" data-color="#475569" title="${esc(titleIn)}" style="width:13px; height:13px; border:1.5px solid #000; background:#fff; cursor:crosshair; box-shadow:1px 1px 0 #000;"></span>
              <span style="font-size:7px; font-weight:800; color:#000; background:#fde68a; border:1px solid #000; border-radius:2px; padding:0 2px; margin-top:2px;">IN</span>
            </div>
            <div class="pop-paper-cable-head">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                <b style="font-size:10px; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">▰ ${esc(titulo)}</b>
                <div class="pop-paper-device-actions" style="position:static; display:flex; gap:3px;">
                  <button type="button" class="pop-paper-device-edit" data-edit-device="${device.id}" title="Editar etiqueta o calibrar potencia de campo" style="cursor:pointer; background:#1f2937; color:#fff; border:1px solid #64748b; padding:1px 5px; font-size:11px; border-radius:2px;">✎</button>
                  <button type="button" class="pop-paper-device-action is-danger" data-delete-device="${device.id}" title="Eliminar splitter (solo si está vacío)" style="cursor:pointer; background:#1f2937; color:#f87171; border:1px solid #ef4444; padding:1px 5px; font-size:11px; border-radius:2px;">×</button>
                </div>
              </div>
              <small style="color:#d7dee8; font-size:8px;">${esc(subtitulo)}</small>
              ${ozTagsHtml}
            </div>
            <div class="pop-paper-cable-body" style="max-height:none; overflow:visible; padding:3px 0;">
              ${outRows || '<div class="pop-paper-cable-empty">Sin salidas</div>'}
            </div>
          </article>`;
        }
        const portRows = Array.from({ length: rows }, (_, row) => `<div class="pop-paper-port-row">
            <span class="pop-paper-input-cell"><span>${visualType === 'OLT' ? (row < 8 ? 'PON' : 'UP') : visualType}</span></span>
            <span class="pop-paper-port-label">${visualType === 'OLT' ? (row < 8 ? `PON ${row + 1}` : `UP ${row - 7}`) : `P ${row + 1}`}</span>
            ${renderPort(outputs[row] || { direccion: 'OUT', puerto_no: row + 1, estado: 'libre' }, 'right')}
          </div>`).join('');
        const devPropsGen = device.propiedades || {};
        const devGenTags = Array.isArray(device.etiquetas) && device.etiquetas.length
          ? device.etiquetas
          : (Array.isArray(devPropsGen.etiquetas) && devPropsGen.etiquetas.length
            ? devPropsGen.etiquetas
            : (device.etiqueta ? [device.etiqueta] : (devPropsGen.etiqueta ? [devPropsGen.etiqueta] : [])));
        const devGenCols = device.etiquetas_colores || devPropsGen.etiquetas_colores || {};
        const devGenTagsHtml = renderEtiquetasPills(devGenTags, devGenCols, device);

        return `<article class="pop-paper-device pop-paper-device--${visualType.toLowerCase()}" data-drag-item="device" data-item-id="${device.id}" style="left:${Number(position.x) || 0}px;top:${Number(position.y) || 0}px">
            <div class="pop-paper-device-head">
              <b>${esc(device.serie || `${visualType} 1x${rows}`)}</b>
              <div class="pop-paper-device-actions">
                <button type="button" class="pop-paper-device-edit" data-edit-device="${device.id}" title="Editar etiqueta o anotación">✎</button>
                <button type="button" class="pop-paper-device-action is-danger" data-delete-device="${device.id}" title="Eliminar">×</button>
              </div>
              <small>${visualType} 1:${rows}<br>${device.atenuacion_db == null ? 'Sin pérdida' : `${device.atenuacion_db} dB`} · ${esc(division)}<br>Nodo #${esc(current.id)}<br>${device.estado === 'operativo' ? 'Implementado' : esc(device.estado || 'Implementado')}</small>
              ${devGenTagsHtml}
            </div>
            <div class="pop-paper-device-body">${portRows}</div>
          </article>`;
      }).join('');
      let entradaCount = 0;
      let salidaCount = 0;
      const cableHtml = cables.map(cable => {
        const isSalida = (cable.lado === 'salida');
        const idx = isSalida ? (salidaCount++) : (entradaCount++);
        return renderCable(cable, idx);
      }).join('');
      return `<svg class="pop-paper-connections" aria-hidden="true"></svg>${cableHtml}${deviceHtml}`;
    }
    function agruparCables() {
      const grupos = new Map();
      (nodeData && nodeData.hilos || []).forEach(hilo => {
        const id = Number(hilo.cable_id);
        if (!id) return;
        const side = (hilo.lado === 'salida') ? 'salida' : 'entrada';
        const key = `${id}_${side}`;
        if (!grupos.has(key)) {
          const cTipo = hilo.cable_tipo || {};
          const tags = (cTipo.etiquetas && cTipo.etiquetas.length) ? cTipo.etiquetas : (hilo.etiquetas || (cTipo.etiqueta ? [cTipo.etiqueta] : (hilo.etiqueta ? [hilo.etiqueta] : [])));
          const tagCols = cTipo.etiquetas_colores || hilo.etiquetas_colores || {};
          grupos.set(key, {
            id,
            key,
            nombre: hilo.cable || `Cable #${id}`,
            lado: side,
            cable_tipo: cTipo,
            etiquetas: Array.isArray(tags) ? [...tags] : (tags ? [tags] : []),
            etiqueta: (Array.isArray(tags) ? tags.join(', ') : String(tags || '')),
            etiquetas_colores: tagCols,
            fibras: [],
          });
        }
        const grupo = grupos.get(key);
        grupo.fibras.push(hilo);
      });
      const counts = new Map();
      for (const g of grupos.values()) {
        counts.set(g.id, (counts.get(g.id) || 0) + 1);
      }
      for (const g of grupos.values()) {
        if (counts.get(g.id) > 1) {
          g.nombreVisible = `${g.nombre} (${g.lado.toUpperCase()})`;
        } else {
          g.nombreVisible = g.nombre;
        }
      }
      return Array.from(grupos.values());
    }
    function renderCable(cable, index) {
      const side = cable.lado === 'salida' ? 'salida' : 'entrada';
      const cKey = cable.key || `${cable.id}_${side}`;
      const saved = cablePositions[cKey] || cablePositions[cable.id];
      // Posición inicial centrada en el lienzo (1900, 1400) para paneo libre en las 4 direcciones
      const x = saved ? saved.x : (side === 'entrada' ? 1520 : 2140);
      const y = saved ? saved.y : 1260 + index * 200;
      const fibers = cable.fibras || [];
      if (esDisenoOzmap()) {
        const isLeft = side === 'entrada';
        const sideLetter = isLeft ? 'L' : 'R';
        const tubosMapOz = new Map();
        fibers.forEach(f => {
          const tNum = Number(f.tubo_no) || 1;
          if (!tubosMapOz.has(tNum)) tubosMapOz.set(tNum, []);
          tubosMapOz.get(tNum).push(f);
        });
        const sortedTubosOz = Array.from(tubosMapOz.keys()).sort((a, b) => a - b);
        const empalmesNodo = (nodeData && nodeData.empalmes) || [];
        const isFiberEmpalmada = (fid) => empalmesNodo.some(e => Number(e.fibra_a_id) === Number(fid) || Number(e.fibra_b_id) === Number(fid));

        let tabsHtml = '';
        if (sortedTubosOz.length > 1) {
          tabsHtml = `<div class="oz-v6-buf-tabs" style="display:flex; gap:3px; flex-wrap:wrap; margin-bottom:4px; justify-content:${isLeft ? 'flex-start' : 'flex-end'};">` +
            sortedTubosOz.map(bNum => {
              const bInfo = EIA598_BUFFERS[(bNum - 1) % 12];
              const bKey = `${cKey}-${bNum}`;
              const isCol = closedBuffers.has(bKey);
              const tCol = textOnFiberColor(bInfo.hex);
              return `<button type="button" class="oz-v6-buf-tab ${isCol ? 'is-closed' : ''}" data-toggle-buf="${esc(bKey)}"
                style="background:${isCol ? 'rgba(255,255,255,0.75)' : bInfo.hex}; color:${isCol ? '#1e293b' : tCol}; border:1px solid #111; border-radius:3px; font-size:7px; font-weight:800; padding:1px 4px; cursor:pointer;">B${bNum}</button>`;
            }).join('') + `</div>`;
        }

        const blocksHtml = sortedTubosOz.map(bNum => {
          const bFibers = tubosMapOz.get(bNum) || [];
          const bufInfo = EIA598_BUFFERS[(bNum - 1) % 12] || { name: 'Azul', hex: '#009fe3' };
          const bKey = `${cKey}-${bNum}`;
          const isCollapsed = closedBuffers.has(bKey) && sortedTubosOz.length > 1;

          const strandRowsHtml = bFibers.map((fiber, idx) => {
            const globalNum = fiber.hilo_global_no || fiber.global || (idx + 1);
            const fColor = fiber.color_hex || EIA598_BUFFERS[((fiber.hilo_no_en_tubo || (idx + 1)) - 1) % 12].hex;
            const strokeCol = strokeForFiberColor(fColor);
            const used = isFiberEmpalmada(fiber.fibra_id);
            const lit = fiber && (fiber.potencia_dbm != null || fiber.estado_luz === 'iluminado');
            const potVal = fiber && fiber.potencia_dbm != null ? `${Number(fiber.potencia_dbm) > 0 ? '+' : ''}${Number(fiber.potencia_dbm).toFixed(2)} dBm` : '';
            const origTxt = fiber && fiber.origen ? ` · ${esc(fiber.origen)}` : '';
            const tipHtml = `<span class="oz-tip-dot" style="background:${fColor}"></span><b>${sideLetter}${globalNum}</b> (${esc(cable.nombre)})${potVal ? ` · <b>${potVal}</b>` : ''}${origTxt}`;
            const bgCircle = used ? fColor : '#f8fafc';
            const fgText = used ? textOnFiberColor(fColor) : '#111111';
            const arrowHtml = used
              ? `<span class="oz-v6-strand-arrow ${isLeft ? 'is-left' : 'is-right'}"></span>`
              : '';
            const circleEl = `<span class="pop-paper-cable-port ${side === 'salida' ? 'left' : 'right'} oz-v6-strand-port ${lit ? 'is-lit' : ''}"
              data-port-type="cable" data-cable-id="${cable.id}" data-fibra-id="${fiber.fibra_id}" data-lado="${side}" data-color="${esc(fColor)}"
              data-oz-tip="${esc(tipHtml)}"
              style="background:${bgCircle}; border:1.2px solid ${strokeCol}; color:${fgText};">${globalNum}${arrowHtml}</span>`;
            const dottedEl = `<span class="oz-v6-dotted" style="border-top-color:${strokeCol};"></span>`;
            return `<div class="pop-paper-cable-row oz-v6-strand-row ${isLeft ? 'is-left' : 'is-right'}" data-oz-tip="${esc(tipHtml)}">
              ${isLeft ? `${dottedEl}${circleEl}` : `${circleEl}${dottedEl}`}
            </div>`;
          }).join('');

          const subCode = `${bFibers.length}-${esc(cable.nombre)} ${bNum}`;
          const cableTip = `<b>${esc(cable.nombreVisible || cable.nombre)}</b> · ${fibers.length} Hilos · ${isLeft ? 'Entrada (L)' : 'Salida (R)'} · Arrastra para mover · Clic der. = Opciones`;
          const tagsCableHtml = renderEtiquetasPills(cable.etiquetas, cable.etiquetas_colores, cable);

          const sheathEl = `<div class="oz-v6-sheath ${isLeft ? 'is-left' : 'is-right'}" data-oz-tip="${esc(cableTip)}">
            <div class="oz-v6-sheath-text" data-edit-cable="${cable.id}">
              <b>${esc(cable.nombreVisible || cable.nombre)}</b>
              <small>${subCode}</small>
              ${tagsCableHtml}
            </div>
          </div>`;

          const bufferBarEl = `<div class="oz-v6-buffer-bar" style="background:${bufInfo.hex};" data-oz-tip="${esc(cableTip)}"></div>`;
          const strandsColEl = `<div class="oz-v6-strands-col ${isCollapsed ? 'is-collapsed' : ''}">${strandRowsHtml}</div>`;

          return `<div class="oz-v6-cable-unit ${isLeft ? 'is-left' : 'is-right'} ${isCollapsed ? 'is-collapsed' : ''}" data-cable-id="${cable.id}" data-buffer="${bNum}">
            ${isLeft ? `${sheathEl}${bufferBarEl}${strandsColEl}` : `${strandsColEl}${bufferBarEl}${sheathEl}`}
          </div>`;
        }).join('');

        return `<article class="pop-paper-cable pop-paper-cable--${side} oz-v6-cable" data-drag-item="cable" data-item-id="${cKey}" data-cable-id="${cable.id}" data-cable-side="${side}" style="left:${x}px;top:${y}px;">
          ${tabsHtml}
          ${blocksHtml}
        </article>`;
      }
      // EIA598_BUFFERS tomado del módulo
      function renderFilaFibra(fiber, label, port, color) {
        const lit = fiber && (fiber.potencia_dbm != null || fiber.estado_luz === 'iluminado');
        const potVal = lit ? Number(fiber.potencia_dbm).toFixed(2) : null;
        const trazaRuta = (fiber && fiber.trazabilidad && Array.isArray(fiber.trazabilidad.ruta))
          ? fiber.trazabilidad.ruta.join(' ➔ ')
          : (fiber && fiber.origen ? `${fiber.origen} ➔ Este nodo` : '');
        const tooltipFila = lit
          ? `title="Hilo ${fiber.nombre || fiber.hilo_global_no} (${esc(fiber.color || '')})&#10;Potencia: +${potVal} dBm (${fiber.senal || 'PON'})&#10;Origen: ${esc(fiber.origen || '')}&#10;Ruta: ${esc(trazaRuta)}"`
          : `title="Hilo ${fiber ? (fiber.nombre || fiber.hilo_global_no) : ''} (${esc(fiber ? (fiber.color || '') : '')})"`;
        const portTitle = lit
          ? `Punto de conexión ${esc(port)} · Potencia: +${potVal} dBm (${esc(fiber.origen || 'PON')})`
          : `Punto de conexión ${esc(port)}`;
        const portEl = `<span class="pop-paper-cable-port ${side === 'salida' ? 'left' : 'right'}" data-port-type="cable" data-cable-id="${cable.id}" data-fibra-id="${fiber.fibra_id}" data-lado="${side}" data-color="${esc(color)}" title="${esc(portTitle)}"></span>`;
        const colorEl = `<span class="pop-paper-cable-color" style="background:${esc(color)}"></span>`;
        const labelEl = `<span>${label}</span>`;
        if (side === 'salida') {
          return `<div class="pop-paper-cable-row pop-paper-cable-row--salida" ${tooltipFila}>
            ${portEl}
            ${labelEl}
            ${colorEl}
          </div>`;
        }
        return `<div class="pop-paper-cable-row" ${tooltipFila}>
          ${colorEl}
          ${labelEl}
          ${portEl}
        </div>`;
      }
      let bodyContent = '';
      const esDrop = cable.cable_tipo && cable.cable_tipo.estructura === "drop";
      // Agrupar fibras por su tubo real (tubo_no)
      const tubosMap = new Map();
      fibers.forEach(f => {
        const tNum = Number(f.tubo_no) || 1;
        if (!tubosMap.has(tNum)) tubosMap.set(tNum, []);
        tubosMap.get(tNum).push(f);
      });

      if (!esDrop && (tubosMap.size > 1 || fibers.length >= 12 || (cable.cable_tipo && cable.cable_tipo.estructura === "con_buffer"))) {
        const sortedTubos = Array.from(tubosMap.keys()).sort((a, b) => a - b);
        for (const bNum of sortedTubos) {
          const bFibers = tubosMap.get(bNum);
          const bufInfo = EIA598_BUFFERS[(bNum - 1) % 12];
          const bKey = `${cKey}-${bNum}`;
          const isCollapsed = closedBuffers.has(bKey);
          const minHilo = bFibers[0] ? (bFibers[0].hilo_global_no || 1) : 1;
          const maxHilo = bFibers[bFibers.length - 1] ? (bFibers[bFibers.length - 1].hilo_global_no || bFibers.length) : bFibers.length;
          const rows = bFibers.map((fiber, idx) => {
            const color = fiber.color_hex || EIA598_BUFFERS[((fiber.hilo_no_en_tubo || (idx + 1)) - 1) % 12].hex;
            const globalNum = fiber.hilo_global_no || (idx + 1);
            const padB = String(bNum).padStart(2, '0');
            const padH = String(fiber.hilo_no_en_tubo || (idx + 1)).padStart(2, '0');
            const port = `${side === 'entrada' ? 'OUT' : 'IN'}-${globalNum}`;
            const label = `H${globalNum} (B${padB}-H${padH}) · ${esc(fiber.color || EIA598_BUFFERS[((fiber.hilo_no_en_tubo || (idx + 1)) - 1) % 12].name)}`;
            return renderFilaFibra(fiber, label, port, color);
          }).join('');
          const bufBorder = side === 'salida'
            ? `border-right: 6px solid ${bufInfo.hex}; border-left: none;`
            : `border-left: 6px solid ${bufInfo.hex}; border-right: none;`;
          bodyContent += `
            <div class="pop-paper-buffer-block" data-cable-id="${cable.id}" data-buffer="${bNum}" style="${bufBorder} border-top: 1.5px solid #0f172a; border-bottom: 1.5px solid #0f172a; margin-bottom: -1.5px; background: #fff;">
              <div class="pop-paper-buffer-head ${isCollapsed ? 'collapsed' : ''}" style="border-bottom: ${isCollapsed ? 'none' : '1px solid #e2e8f0'};" onclick="FTTHPopPapel.toggleBufferUI(this)">
                <div class="pop-paper-buffer-title">
                  <span class="buffer-arrow">${isCollapsed ? '▶' : '▼'}</span>
                  <span>BUFFER ${bNum} · ${bufInfo.name.toUpperCase()}</span>
                </div>
                <span class="pop-paper-buffer-tag">H${minHilo}–H${maxHilo}</span>
              </div>
              <div class="pop-paper-buffer-rows" style="${isCollapsed ? 'display:none;' : ''}">
                ${rows}
              </div>
            </div>
          `;
        }
      } else {
        const rows = fibers.map((fiber, row) => {
          const color = fiber.color_hex || '#94a3b8';
          const port = `${side === 'entrada' ? 'OUT' : 'IN'}-${fiber.hilo_global_no || fiber.global || row + 1}`;
          const label = esc((fiber.nombre || "").replace(/^T(\d+)-H(\d+)/, "B$1-H$2") || `Hilo ${fiber.hilo_global_no || fiber.global || row + 1}`);
          return renderFilaFibra(fiber, label, port, color);
        }).join('');
        bodyContent = rows || '<span class="pop-paper-cable-empty">Sin hilos declarados</span>';
      }
      return `<article class="pop-paper-cable pop-paper-cable--${side}" data-drag-item="cable" data-item-id="${cKey}" data-cable-id="${cable.id}" style="left:${x}px;top:${y}px;width:250px;">
        <div class="pop-paper-cable-head">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
            <b style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">▰ ${esc(cable.nombreVisible || cable.nombre)}</b>
            <div class="pop-paper-cable-actions" style="display:flex; gap:3px;">
              <button type="button" class="pop-paper-cable-action" data-edit-cable="${cable.id}" title="Propiedades de fibra" style="cursor:pointer; background:#1f2937; color:#fff; border:1px solid #64748b; padding:1px 5px; font-size:11px; border-radius:2px; line-height:1;">✎</button>
              <button type="button" class="pop-paper-cable-action is-danger" data-delete-cable="${cable.id}" data-cable-key="${cKey}" data-cable-side="${side}" title="Quitar cable de este nodo (solo si no tiene conexiones activas)" style="cursor:pointer; background:#1f2937; color:#f87171; border:1px solid #ef4444; padding:1px 5px; font-size:11px; border-radius:2px; line-height:1;">×</button>
            </div>
          </div>
          <small>CABLE REAL · ${fibers.length} HILOS · ${side.toUpperCase()}</small>
          ${renderEtiquetasPills(cable.etiquetas, cable.etiquetas_colores, cable)}
        </div>
        <div class="pop-paper-cable-body" style="max-height:none; overflow:visible;">${bodyContent}</div>
      </article>`;
    }
    function renderPort(port, side) {
      const state = String(port.estado || 'libre').toLowerCase();
      const lit = port && (port.potencia_dbm != null || port.estado_luz === 'iluminado');
      const potVal = lit ? Number(port.potencia_dbm).toFixed(2) : null;
      const extraTitle = lit ? ` · Potencia: +${potVal} dBm (${esc(port.origen || 'Señal activa')})` : '';
      const portStyle = lit ? 'box-shadow:0 0 6px #22c55e, 0 0 10px #22c55e; background:#22c55e !important;' : '';
      return `<span class="pop-paper-port ${side || ''} ${state !== 'libre' ? 'is-used' : ''}${lit ? ' is-lit' : ''}"
        data-port-type="device" data-port-id="${port.id || ''}" data-device-id="${port.dispositivo_id || ''}"
        style="${portStyle}"
        title="${esc(port.etiqueta || `${port.direccion}-${port.puerto_no}`)}${extraTitle}"><i></i></span>`;
    }
    return renderRack(category);
  }
  function renderRack(category) {
    const devices = nodeData && nodeData.dispositivos || [];
    const rows = devices.map((device, index) => {
      const type = String(device.tipo || device.tipo_nombre || 'EQUIPO').toUpperCase();
      return `<div class="pop-paper-rack-unit" data-drag-item="device" data-item-id="${device.id}">
        <span class="pop-paper-rack-u">${index + 1}U</span>
        <b>${esc(device.serie || type)}</b><small>${esc(device.division || 'Puertos y conexiones')}</small>
        <button type="button" data-edit-device="${device.id}">✎</button>
      </div>`;
    }).join('');
    return `<section class="pop-paper-view pop-paper-v25-rack"><div class="pop-paper-rackwrap">
      <div class="pop-paper-rack">
        <div class="pop-paper-rack-head"><b>▣ ${esc(category)}</b><small>${devices.length} equipos · ${(nodeData && nodeData.empalmes || []).length} conexiones</small></div>
        <div class="pop-paper-rack-slots">${rows || '<div class="pop-paper-rack-empty">RACK 19" VACÍO<br>Agrega OLT, ODF o Switch Core desde la MATRIZ.</div>'}</div>
      </div>
    </div></section>`;
  }
  function renderMatrix() {
    const devices = nodeData && nodeData.dispositivos || [];
    const cables = agruparCables();
    const rows = devices.map(device => `<div class="pop-paper-matrix-row"><b>${esc(device.serie || device.tipo || 'Equipo')}</b><span>${esc(device.division || 'Puertos')}</span><span>${device.estado || 'Implementado'}</span></div>`).join('');
    const cableRows = cables.map(cable => `<div class="pop-paper-matrix-row is-cable"><b>▰ ${esc(cable.nombre)}</b><span>${cable.fibras.length} hilos</span><span>${cable.lado.toUpperCase()}</span></div>`).join('');
    return `<section class="pop-paper-matrix"><div class="pop-paper-matrix-card">
      <div class="pop-paper-matrix-title"><div><h2>MATRIZ · EQUIPOS Y CABLES</h2><p>Los elementos agregados aquí se representan en el papel dinámico del POP.</p></div>
      <button type="button" class="pop-paper-btn is-dark" data-action="add-equipment">+ AGREGAR ELEMENTO</button></div>
      <div class="pop-paper-matrix-actions"><button type="button" class="pop-paper-btn" data-matrix-cable="entrada">+ CABLE DE ENTRADA</button><button type="button" class="pop-paper-btn" data-matrix-cable="salida">+ CABLE DE SALIDA</button></div>
      <div class="pop-paper-matrix-head"><span>Elemento</span><span>Puertos / hilos</span><span>Estado / lado</span></div>
      ${rows || '<div class="pop-paper-empty">No hay equipos instalados.</div>'}${cableRows || ''}
    </div></section>`;
  }
  function renderArmarioInventory() {
    const cablesById = new Map();
    (nodeData && nodeData.hilos || []).forEach(hilo => {
      const id = Number(hilo.cable_id);
      if (!id) return;
      if (!cablesById.has(id)) cablesById.set(id, { id, nombre: hilo.cable || `Cable #${id}`, lado: hilo.lado === 'salida' ? 'salida' : 'entrada', fibras: [] });
      const cable = cablesById.get(id);
      cable.fibras.push(hilo);
      if (hilo.lado === 'salida') cable.lado = 'salida';
    });
    const cables = Array.from(cablesById.values());
    const devices = nodeData && nodeData.dispositivos || [];
    const cableRows = cables.map(cable => `<div class="pop-paper-inventory-item">
      <span class="pop-paper-inventory-icon">▰</span><div><b>${esc(cable.nombre)}</b><small>${cable.fibras.length} hilos · ${cable.lado}</small></div>
      <button type="button" data-matrix-cable="${cable.lado}">↗</button></div>`).join('');
    const deviceRows = devices.map(device => `<div class="pop-paper-inventory-item">
      <span class="pop-paper-inventory-icon">▣</span><div><b>${esc(device.serie || device.tipo || 'Equipo')}</b><small>${esc(device.division || 'Puertos')}</small></div>
      <button type="button" data-tab="dyn">↗</button></div>`).join('');
    return `<div class="pop-paper-inventory-actions"><button type="button" class="pop-paper-btn" data-matrix-cable="entrada">+ CABLE</button><button type="button" class="pop-paper-btn" data-action="add-equipment">+ EQUIPO</button></div>
      ${cableRows || '<div class="pop-paper-empty">No hay cables en el POP.</div>'}
      ${deviceRows}`;
  }
  function agruparCables() {
    const grupos = new Map();
    (nodeData && nodeData.hilos || []).forEach(hilo => {
      const id = Number(hilo.cable_id);
      if (!id) return;
      const side = (hilo.lado === 'salida') ? 'salida' : 'entrada';
      const key = `${id}_${side}`;
      if (!grupos.has(key)) grupos.set(key, {
        id,
        key,
        nombre: hilo.cable || `Cable #${id}`,
        lado: side,
        cable_tipo: hilo.cable_tipo || {},
        fibras: [],
      });
      const grupo = grupos.get(key);
      grupo.fibras.push(hilo);
    });
    const counts = new Map();
    for (const g of grupos.values()) {
      counts.set(g.id, (counts.get(g.id) || 0) + 1);
    }
    for (const g of grupos.values()) {
      if (counts.get(g.id) > 1) {
        g.nombreVisible = `${g.nombre} (${g.lado.toUpperCase()})`;
      } else {
        g.nombreVisible = g.nombre;
      }
    }
    return Array.from(grupos.values());
  }
  function bind() {
    modal.querySelectorAll('[data-tab]').forEach(button => {
      button.addEventListener('click', () => {
        activeTab = button.dataset.tab;
        guardarEstadoCaja();
        render();
      });
    });
    modal.querySelectorAll('[data-action="close"]').forEach(button => button.addEventListener('click', cerrar));
    modal.querySelectorAll('[data-action="add-equipment"]').forEach(button => button.addEventListener('click', mostrarSelectorEquipo));
    modal.querySelectorAll('[data-matrix-cable]').forEach(button => button.addEventListener('click', () => mostrarSelectorCable(button.dataset.matrixCable)));
    modal.querySelectorAll('[data-edit-device]').forEach(button => button.addEventListener('click', event => {
      event.stopPropagation();
      event.preventDefault();
      editarDispositivo(button.dataset.editDevice);
    }));
    modal.querySelectorAll('[data-delete-device]').forEach(button => button.addEventListener('click', event => {
      event.stopPropagation();
      borrarDispositivo(Number(button.dataset.deleteDevice));
    }));
    modal.querySelectorAll('[data-edit-cable]').forEach(button => button.addEventListener('click', event => {
      event.stopPropagation();
      event.preventDefault();
      const cid = Number(button.dataset.editCable);
      if (cid && window.FTTHFibraInspector && window.FTTHFibraInspector.abrir) {
        window.FTTHFibraInspector.abrir(cid);
      }
    }));
    modal.querySelectorAll('[data-delete-cable]').forEach(button => button.addEventListener('click', event => {
      event.stopPropagation();
      borrarCable(Number(button.dataset.deleteCable), button.dataset.cableSide, button.dataset.cableKey);
    }));
    modal.querySelectorAll('[data-port-type]').forEach(point => point.addEventListener('click', event => {
      event.stopPropagation();
      if (torchDirection) {
        const trace = trazarRutaOptica(point, torchDirection);
        if (trace) {
          activeTorchTrace = trace;
          activeTorchKeys = trace.connKeys;
          if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.activar(trace);
          dibujarConexiones();
          consultarContinuidadExterna(trace);
          return;
        }
      }
      manejarPuntoConexion(point);
    }));
    modal.querySelectorAll('[data-action="lamp"]').forEach(button => button.addEventListener('click', () => {
      if (torchDirection) {
        torchDirection = null;
        lampOn = false;
        activeTorchKeys = new Set();
        activeTorchTrace = null;
        if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.apagar();
      } else {
        torchDirection = 'right';
        lampOn = true;
      }
      button.classList.toggle('is-on', lampOn);
      modal.querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]')
        .forEach(item => item.classList.toggle('is-active', item.dataset.tool === `torch-${torchDirection}`));
      modal.classList.toggle('torching-left', torchDirection === 'left');
      modal.classList.toggle('torching-right', torchDirection === 'right');
      dibujarConexiones();
      mostrarAviso(torchDirection ? 'Linterna activa (hacia la derecha). Haz clic en un conector, puerto o fusión para proyectar la luz.' : 'Linterna apagada.', 'info');
    }));
    modal.querySelectorAll('[data-action="zoom-in"]').forEach(button => button.addEventListener('click', () => setZoom(zoom + 0.1)));
    modal.querySelectorAll('[data-action="zoom-out"]').forEach(button => button.addEventListener('click', () => setZoom(zoom - 0.1)));
    modal.querySelectorAll('[data-action="empty-action"]').forEach(button => button.addEventListener('click', () => {
      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast('La acción visual queda preparada para la fase de conexiones reales.', 'info');
      }
    }));
    modal.querySelectorAll('[data-action="auto-layout"]').forEach(button => button.addEventListener('click', () => {
      autoLayoutDiagram();
    }));
    modal.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => {
      const tool = button.dataset.tool;
      const labels = {
        'cable-salida': 'Agregar cable de salida',
        'cable-entrada': 'Agregar cable de entrada',
        splitter: 'Agregar splitter',
        cortar: 'Cortar conexión o elemento',
        fusion: 'Fusión / Conexión',
        select: 'Seleccionar',
        delete: 'Eliminar elemento',
        undo: 'Deshacer',
        redo: 'Rehacer',
        'torch-left': 'Pasar luz hacia la izquierda (Armario)',
        'torch-right': 'Pasar luz hacia la derecha (Clientes)',
      };
      if (tool === 'splitter') {
        mostrarSelectorSplitter();
        return;
      }
      if (tool === 'switch') {
        mostrarSelectorSwitch();
        return;
      }
      if (tool === 'cable-entrada' || tool === 'cable-salida') {
        mostrarSelectorCable(tool === 'cable-salida' ? 'salida' : 'entrada');
        return;
      }
      if (tool === 'cortar' || tool === 'delete' || tool === 'fusion' || tool === 'select') {
        if (activeTool === tool) {
          activeTool = null;
          button.classList.remove('is-active');
          modal.classList.remove('modo-cortar-activo');
          mostrarAviso(`Herramienta ${tool} desactivada.`, 'info');
        } else {
          activeTool = tool;
          modal.querySelectorAll('[data-tool]').forEach(item => item.classList.remove('is-active'));
          button.classList.add('is-active');
          modal.classList.toggle('modo-cortar-activo', tool === 'cortar' || tool === 'delete');
          mostrarAviso(`${labels[tool] || tool} activa: haga clic en la conexión o elemento para operar.`, 'info');
        }
        return;
      }
      if (tool === 'torch-left' || tool === 'torch-right') {
        const dir = tool.replace('torch-', '');
        torchDirection = torchDirection === dir ? null : dir;
        modal.querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]')
          .forEach(item => item.classList.toggle('is-active', item.dataset.tool === `torch-${torchDirection}`));
        modal.classList.toggle('torching-left', torchDirection === 'left');
        modal.classList.toggle('torching-right', torchDirection === 'right');
        if (!torchDirection) {
          activeTorchKeys = new Set();
          activeTorchTrace = null;
          if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.apagar();
        }
        dibujarConexiones();
        mostrarAviso(torchDirection ? `Linterna ${torchDirection === 'left' ? 'izquierda (hacia origen)' : 'derecha (hacia clientes)'} activa. Haz clic en un hilo o puerto para fijar trazabilidad.` : 'Linterna apagada.', 'info');
        return;
      }
      if (tool === 'undo') {
        ejecutarUndo();
        return;
      }
      if (tool === 'redo') {
        ejecutarRedo();
        return;
      }
      mostrarAviso(`${labels[tool] || tool}: lista.`, 'info');
    }));
    const world = modal.querySelector('#pop-paper-world');
    const scrollContainer = modal.querySelector('#pop-paper-dyn');
    if (scrollContainer) {
      scrollContainer.addEventListener('wheel', event => {
        event.preventDefault();
        const factor = event.deltaY < 0 ? 1.15 : (1 / 1.15);
        setZoom(zoom * factor, { clientX: event.clientX, clientY: event.clientY });
      }, { passive: false });
    }
    if (world) {
      world.addEventListener('pointerdown', event => {
        if (event.target.closest('button, input, select, textarea')) {
          return;
        }
        if (torchDirection) {
          const portOrRow = event.target.closest('[data-port-type], .pop-paper-cable-row, .pop-paper-cable-port, .pop-paper-port, path[data-conn-key], .conn-hit, .conn-handle-wrap');
          if (portOrRow) {
            event.preventDefault();
            event.stopPropagation();
            const trace = trazarRutaOptica(portOrRow, torchDirection);
            if (trace) {
              activeTorchTrace = trace;
              activeTorchKeys = trace.connKeys;
              if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.activar(trace);
              dibujarConexiones();
              consultarContinuidadExterna(trace);
            }
            return;
          }
        }
        if (event.target.closest('[data-port-type]')) {
          return;
        }
        const item = event.target.closest('[data-drag-item]');
        if (item && !event.target.closest('button, input, select, textarea, [data-port-type]')) {
          if (activeTool === 'delete') {
            event.preventDefault();
            event.stopPropagation();
            const kind = item.dataset.dragItem;
            const itemId = Number(item.dataset.itemId);
            if (kind === 'cable') {
              borrarCable(itemId);
            } else if (kind === 'device') {
              borrarDispositivo(itemId);
            }
            return;
          }
          dragging = {
            kind: item.dataset.dragItem,
            id: item.dataset.dragItem === 'device' ? Number(item.dataset.itemId) : item.dataset.itemId,
            cableId: item.dataset.cableId ? Number(item.dataset.cableId) : null,
            element: item,
            x: event.clientX,
            y: event.clientY,
            left: Number.parseFloat(item.style.left) || 0,
            top: Number.parseFloat(item.style.top) || 0,
          };
          item.classList.add('is-dragging');
          event.preventDefault();
          event.stopPropagation();
          world.setPointerCapture(event.pointerId);
          return;
        }
        if (window.getSelection) {
          try { window.getSelection().removeAllRanges(); } catch (_) {}
        }
        event.preventDefault();
        dragging = { x: event.clientX, y: event.clientY, left: world.parentElement.scrollLeft, top: world.parentElement.scrollTop };
        world.setPointerCapture(event.pointerId);
      });
      world.addEventListener('selectstart', event => {
        if (!event.target.closest('input, textarea')) {
          event.preventDefault();
        }
      });
      world.addEventListener('pointermove', event => {
        if (!dragging) return;
        event.preventDefault();
        if (window.getSelection) {
          try { window.getSelection().removeAllRanges(); } catch (_) {}
        }
        if (dragging.element) {
          const dx = (event.clientX - dragging.x) / zoom;
          const dy = (event.clientY - dragging.y) / zoom;
          const left = dragging.left + dx;
          const top = dragging.top + dy;
          dragging.element.style.left = `${left}px`;
          dragging.element.style.top = `${top}px`;
          if (dragging.kind === 'cable') {
            cablePositions[dragging.id] = { x: left, y: top };
            if (dragging.cableId) cablePositions[dragging.cableId] = { x: left, y: top };
          } else if (dragging.kind === 'device') {
            devicePositions[dragging.id] = { x: left, y: top };
          }
          dibujarConexiones();
          event.preventDefault();
          return;
        }
        world.parentElement.scrollLeft = dragging.left - (event.clientX - dragging.x);
        world.parentElement.scrollTop = dragging.top - (event.clientY - dragging.y);
      });
      world.addEventListener('pointerup', (event) => {
        if (dragging && !dragging.element) {
          const moved = Math.hypot((event.clientX || 0) - dragging.x, (event.clientY || 0) - dragging.y);
          const touchedElement = event.target && event.target.closest && event.target.closest('[data-drag-item], [data-port-type], path[data-conn-key], .conn-hit, .conn-handle-wrap, .oz-v6-fus-badge, .pop-paper-cable, .pop-paper-device');
          if (moved < 5 && !touchedElement) {
            if (activeRightTab) cerrarPanelDerechoV7();
            const impDrop = modal && modal.querySelector('#oz-v7-import-dropdown');
            if (impDrop) impDrop.classList.add('hidden');
          }
        }
        if (dragging && dragging.element) {
          dragging.element.classList.remove('is-dragging');
          let posFinal = null;
          if (dragging.kind === 'cable') {
            posFinal = {
              x: Number.parseFloat(dragging.element.style.left) || 0,
              y: Number.parseFloat(dragging.element.style.top) || 0
            };
            cablePositions[dragging.id] = posFinal;
            if (dragging.cableId) cablePositions[dragging.cableId] = posFinal;
          } else if (dragging.kind === 'device') {
            posFinal = {
              x: Number.parseFloat(dragging.element.style.left) || 0,
              y: Number.parseFloat(dragging.element.style.top) || 0
            };
            devicePositions[dragging.id] = posFinal;
          }
          if (posFinal && (Math.abs(posFinal.x - dragging.left) > 1 || Math.abs(posFinal.y - dragging.top) > 1)) {
            pushUndo({
              type: 'mover',
              kind: dragging.kind,
              id: dragging.id,
              cableId: dragging.cableId,
              oldPos: { x: dragging.left, y: dragging.top },
              newPos: { ...posFinal }
            });
          }
          soltarAnclasAuto();
          dibujarConexiones();
          guardarEstadoCaja();
        } else if (dragging) {
          guardarEstadoCaja();
        }
        dragging = null;
      });
      world.addEventListener('pointercancel', () => {
        if (dragging && dragging.element) dragging.element.classList.remove('is-dragging');
        dragging = null;
      });
      world.querySelectorAll('[data-toggle-buf]').forEach(btn => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const bKey = btn.dataset.toggleBuf;
          if (closedBuffers.has(bKey)) closedBuffers.delete(bKey);
          else closedBuffers.add(bKey);
          guardarEstadoCaja();
          render();
        });
      });
      world.addEventListener('mouseover', (ev) => {
        const tipTarget = ev.target.closest('[data-oz-tip]');
        if (tipTarget) showOzTip(ev, tipTarget.dataset.ozTip);
      });
      world.addEventListener('mousemove', (ev) => {
        const tipTarget = ev.target.closest('[data-oz-tip]');
        if (tipTarget) showOzTip(ev, tipTarget.dataset.ozTip);
        else hideOzTip();
      });
      world.addEventListener('mouseleave', hideOzTip);
      world.addEventListener('contextmenu', (ev) => {
        if (!esDisenoOzmap()) return;
        const fusEl = ev.target.closest('.oz-v6-fus-badge, path[data-conn-key]');
        if (fusEl) {
          ev.preventDefault();
          ev.stopPropagation();
          hideOzTip();
          const k = fusEl.getAttribute('data-conn-key');
          const empId = k && k.startsWith('emp_') ? Number(k.replace('emp_', '')) : null;
          const emp = (nodeData && nodeData.empalmes || []).find(item => item.id === empId || `emp_${item.id}` === k);
          if (emp) mostrarPropiedadesFusion(emp, k);
          return;
        }
        const splEl = ev.target.closest('.oz-v6-splitter');
        if (splEl) {
          ev.preventDefault();
          ev.stopPropagation();
          hideOzTip();
          const devId = Number(splEl.dataset.itemId);
          const dev = (nodeData && nodeData.dispositivos || []).find(d => Number(d.id) === devId);
          if (!dev) return;
          const menu = ensureOzCtx();
          menu.innerHTML = `
            <div class="oz-ctx-head"><span>${esc(dev.serie || 'Splitter')}</span><span>${esc(dev.division || '')}</span></div>
            <div class="oz-ctx-item" data-ctx="edit">⚙️ Propiedades, Etiquetas y Potencia</div>
            <div class="oz-ctx-item" data-ctx="light-l">⇐ Pasar luz hacia OLT (Izq)</div>
            <div class="oz-ctx-item" data-ctx="light-r">⇒ Pasar luz hacia Clientes (Der)</div>
            <div class="oz-ctx-item is-danger" data-ctx="del">🗑️ Eliminar Splitter</div>
          `;
          menu.style.left = `${Math.min(ev.clientX, window.innerWidth - 220)}px`;
          menu.style.top = `${Math.min(ev.clientY, window.innerHeight - 190)}px`;
          menu.classList.add('visible');
          menu.querySelector('[data-ctx="edit"]').onclick = () => { closeOzCtx(); editarDispositivo(devId); };
          menu.querySelector('[data-ctx="light-l"]').onclick = () => {
            closeOzCtx();
            const pInEl = splEl.querySelector('.oz-v6-spl-in');
            if (pInEl) {
              const tr = trazarRutaOptica(pInEl, 'left');
              if (tr) { activeTorchTrace = tr; activeTorchKeys = tr.connKeys; if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.activar(tr); dibujarConexiones(); consultarContinuidadExterna(tr); }
            }
          };
          menu.querySelector('[data-ctx="light-r"]').onclick = () => {
            closeOzCtx();
            const pInEl = splEl.querySelector('.oz-v6-spl-in');
            if (pInEl) {
              const tr = trazarRutaOptica(pInEl, 'right');
              if (tr) { activeTorchTrace = tr; activeTorchKeys = tr.connKeys; if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.activar(tr); dibujarConexiones(); consultarContinuidadExterna(tr); }
            }
          };
          menu.querySelector('[data-ctx="del"]').onclick = () => { closeOzCtx(); borrarDispositivo(devId); };
          return;
        }
        const cabEl = ev.target.closest('.oz-v6-cable');
        if (cabEl) {
          ev.preventDefault();
          ev.stopPropagation();
          hideOzTip();
          const cId = Number(cabEl.dataset.cableId);
          const cSide = cabEl.dataset.cableSide || 'entrada';
          const cKey = cabEl.dataset.itemId;
          const sampleHilo = (nodeData && nodeData.hilos || []).find(h => Number(h.cable_id) === cId && h.lado === cSide);
          const extremo = sampleHilo && sampleHilo.extremo ? String(sampleHilo.extremo).toUpperCase() : null;
          const menu = ensureOzCtx();
          menu.innerHTML = `
            <div class="oz-ctx-head"><span>${esc((sampleHilo && sampleHilo.cable) || ('Cable #' + cId))}</span><span>${cSide === 'entrada' ? 'Entrada (L)' : 'Salida (R)'}</span></div>
            <div class="oz-ctx-item" data-ctx="otdr-l">🎯 OTDR hacia Izquierda (OLT)</div>
            <div class="oz-ctx-item" data-ctx="otdr-r">🎯 OTDR hacia Derecha (Clientes)</div>
            <div class="oz-ctx-item" data-ctx="props">⚙️ Propiedades de Fibra y Etiquetas</div>
            ${extremo ? `<div class="oz-ctx-item" data-ctx="flip">⇄ Cambiar a ${cSide === 'entrada' ? 'Salida (R)' : 'Entrada (L)'}</div>` : ''}
            <div class="oz-ctx-item is-danger" data-ctx="del">🗑️ Quitar cable de esta caja</div>
          `;
          menu.style.left = `${Math.min(ev.clientX, window.innerWidth - 220)}px`;
          menu.style.top = `${Math.min(ev.clientY, window.innerHeight - 170)}px`;
          menu.classList.add('visible');
          menu.querySelector('[data-ctx="props"]').onclick = () => {
            closeOzCtx();
            if (window.FTTHFibraInspector && window.FTTHFibraInspector.abrir) window.FTTHFibraInspector.abrir(cId);
            else if (window.showPropertiesModalById) window.showPropertiesModalById(cId);
          };
          const flipBtn = menu.querySelector('[data-ctx="flip"]');
          if (flipBtn && extremo) {
            flipBtn.onclick = async () => {
              closeOzCtx();
              const nuevoLado = cSide === 'entrada' ? 'salida' : 'entrada';
              try {
                await actualizarCable(cId, { propiedades_instancia: { [`lado_${extremo}`]: nuevoLado } });
                await cargarNodo();
                mostrarAviso(`Cable cambiado a ${nuevoLado.toUpperCase()}.`, 'success');
              } catch (err) {
                mostrarAviso(err.message || 'No se pudo cambiar el lado del cable.', 'error');
              }
            };
          }
          menu.querySelector('[data-ctx="del"]').onclick = () => {
            closeOzCtx();
            borrarCable(cId, cSide, cKey);
          };
        }
      });
    }
    bindV7Controls();
    actualizarBotonesUndoRedo();
  }
  function mostrarPropiedadesFusion(empalme, connKey) {
    if (!empalme) return;
    let extremoATexto = 'Sin asignar';
    let puertoA = null;
    let devA = null;
    let fibraA = null;
    if (empalme.fibra_a_id && empalme.fibra_a_id > 0) {
      fibraA = (nodeData && nodeData.hilos || []).find(h => h.fibra_id === empalme.fibra_a_id);
      extremoATexto = fibraA ? `Cable #${fibraA.cable_id} · Hilo ${fibraA.nombre || fibraA.hilo_global_no} (${fibraA.color || ''})` : `Fibra #${empalme.fibra_a_id}`;
    } else {
      const pOrigId = empalme.puerto_origen_id || (empalme.fibra_a_id < 0 ? -empalme.fibra_a_id : null);
      if (pOrigId) {
        puertoA = (nodeData && nodeData.puertos || []).find(p => p.id === pOrigId);
        devA = puertoA ? (nodeData && nodeData.dispositivos || []).find(d => d.id === puertoA.dispositivo_id) : null;
        extremoATexto = `${devA ? (devA.serie || devA.tipo || 'Splitter') : 'Equipo'} · ${puertoA ? (puertoA.etiqueta || `Puerto #${puertoA.puerto_no}`) : `Puerto #${pOrigId}`}`;
      }
    }
    let extremoBTexto = 'Sin asignar';
    let puertoB = null;
    let devB = null;
    if (empalme.puerto_id) {
      puertoB = (nodeData && nodeData.puertos || []).find(p => p.id === empalme.puerto_id);
      devB = puertoB ? (nodeData && nodeData.dispositivos || []).find(d => d.id === puertoB.dispositivo_id) : null;
      extremoBTexto = `${devB ? (devB.serie || devB.tipo || 'Equipo') : 'Dispositivo'} · ${puertoB ? (puertoB.etiqueta || `Puerto #${puertoB.puerto_no}`) : `Puerto #${empalme.puerto_id}`}`;
    } else if (empalme.fibra_b_id) {
      const fibraB = (nodeData && nodeData.hilos || []).find(h => h.fibra_id === empalme.fibra_b_id);
      extremoBTexto = fibraB ? `Cable #${fibraB.cable_id} · Hilo ${fibraB.nombre || fibraB.hilo_global_no} (${fibraB.color || ''})` : `Fibra #${empalme.fibra_b_id}`;
    }
    const traza = (puertoB && puertoB.trazabilidad) || (puertoA && puertoA.trazabilidad) || (fibraA && fibraA.trazabilidad) || null;
    const potencia = (puertoB && puertoB.potencia_dbm != null) ? puertoB.potencia_dbm : ((puertoA && puertoA.potencia_dbm != null) ? puertoA.potencia_dbm : (fibraA && fibraA.potencia_dbm != null ? fibraA.potencia_dbm : null));
    const origen = (traza && traza.origen_resumen) || (puertoB && puertoB.origen) || (puertoA && puertoA.origen) || (fibraA && fibraA.origen) || 'No detectado';
    const senal = (traza && traza.senal) || (fibraA && fibraA.senal) || 'PON';
    const ruta = (traza && Array.isArray(traza.ruta)) ? traza.ruta : (origen !== 'No detectado' ? [`${origen} ➔ Nodo #${current.id}`] : ['Sin ruta de luz detectada']);
    const existente = modal.querySelector('#pop-fusion-modal');
    if (existente) existente.remove();
    const dialog = document.createElement('div');
    dialog.id = 'pop-fusion-modal';
    dialog.className = 'pop-fusion-dialog';
    dialog.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 420px;
      max-width: 90vw;
      background: #ffffff;
      border: 1px solid #e5e5ea;
      border-radius: 10px;
      box-shadow: 0 12px 34px rgba(0,0,0,0.16), 0 2px 6px rgba(0,0,0,0.06);
      overflow: hidden;
      z-index: 500;
      font-family: inherit;
    `;
    const rutaHtml = ruta.map(r => `<div style="padding:4px 0; border-bottom:1px dashed #e2e8f0; font-size:10px; color:#334155;">➔ ${esc(r)}</div>`).join('');
    dialog.innerHTML = `
      <div style="background:#ffffff; color:#1d1d1f; padding:11px 14px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #f0f0f2;">
        <b style="font-size:12px; font-weight:700;">Propiedades de Fusión · Trazabilidad</b>
        <button type="button" data-close-fusion style="background:transparent; border:none; color:#6e6e73; font-size:16px; cursor:pointer; line-height:1;">&times;</button>
      </div>
      <div style="padding:14px; font-size:11px; display:flex; flex-direction:column; gap:10px;">
        <div style="display:grid; grid-template-columns:120px 1fr; gap:6px; align-items:center;">
          <b style="color:#64748b;">Extremo A:</b>
          <span style="color:#0f172a; font-weight:600;">${extremoATexto}</span>
          
          <b style="color:#64748b;">Extremo B:</b>
          <span style="color:#0f172a; font-weight:600;">${extremoBTexto}</span>
          <b style="color:#64748b;">Tipo de Unión:</b>
          <span style="color:#0f172a;">${esc(empalme.tipo || 'Fusión óptica')} (Pérdida típica: 0.10 dB)</span>
          <b style="color:#64748b;">Potencia Óptica:</b>
          <span style="color:#15803d; font-weight:700; font-size:12px;">${potencia != null ? `${Number(potencia) > 0 ? '+' : ''}${Number(potencia).toFixed(2)} dBm (${senal})` : '— dBm (Sin luz)'}</span>
          <b style="color:#64748b;">Origen de la Señal:</b>
          <span style="color:#0f172a;">${esc(origen)}</span>
        </div>
        <div style="margin-top:4px;">
          <b style="color:#64748b; font-size:10px; text-transform:uppercase;">Ruta de Trazabilidad Óptica:</b>
          <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:4px; padding:8px 10px; margin-top:4px; max-height:130px; overflow-y:auto;">
            ${rutaHtml}
          </div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px; padding-top:10px; border-top:1px solid #e2e8f0;">
          <button type="button" data-cut-fusion class="pop-paper-btn" style="background:#fee2e2; color:#b91c1c; border-color:#ef4444; font-weight:700; padding:6px 12px; cursor:pointer;">✂ CORTAR FUSIÓN</button>
          <button type="button" data-close-fusion class="pop-paper-btn" style="background:#f1f5f9; color:#0f172a; padding:6px 14px; cursor:pointer;">Cerrar</button>
        </div>
      </div>
    `;
    modal.querySelector('.pop-paper-shell').appendChild(dialog);
    dialog.querySelectorAll('[data-close-fusion]').forEach(btn => btn.onclick = () => dialog.remove());
    dialog.querySelector('[data-cut-fusion]').onclick = async () => {
      dialog.remove();
      await cortarConexionPorClave(connKey, empalme.id);
    };
  }
    function autoLayoutDiagram() {
    if (!nodeData) return;
    const cables = agruparCables();
    let entIdx = 0;
    let salIdx = 0;
    cables.forEach(c => {
      const pKey = c.key || c.id;
      if (c.lado === 'salida') {
        const pos = { x: 2140, y: 1260 + (salIdx++) * 200 };
        cablePositions[pKey] = pos;
        cablePositions[c.id] = pos;
      } else {
        const pos = { x: 1520, y: 1260 + (entIdx++) * 200 };
        cablePositions[pKey] = pos;
        cablePositions[c.id] = pos;
      }
    });
    const devices = nodeData.dispositivos || [];
    devices.forEach((d, idx) => {
      devicePositions[d.id] = {
        x: 1820 + (idx % 2) * 220,
        y: 1280 + Math.floor(idx / 2) * 240
      };
    });
    // Limpiar waypoints manuales para recalcular las rutas limpias
    connectionWaypoints = {};
    guardarEstadoCaja();
    render();
    mostrarAviso('Diagrama auto-ordenado: entradas a la izquierda, splitters al centro y salidas a la derecha.', 'success');
  }

  async function borrarCable(cableId, cableSide, cableKey) {
    if (!current || !current.id || !cableId) return;
    const cId = Number(cableId);
    const cable = (nodeData && (nodeData.cables_entrada || []).concat(nodeData.cables_salida || []).concat(nodeData.cables || [])).find(c => Number(c.id) === cId);
    const nombreCable = cable ? (cable.nombreVisible || cable.nombre || ('#' + cId)) : ('#' + cId);
    const sideSuffix = cableSide ? (' (' + cableSide.toUpperCase() + ')') : '';

    // Regla: No se puede eliminar un cable si tiene conexiones de trazabilidad activas en este nodo
    const conns = (nodeData && nodeData.empalmes || []).filter(e => {
      return Number(e.fibra_a_cable_id) === cId ||
             Number(e.fibra_b_cable_id) === cId ||
             (e.propiedades && (Number(e.propiedades.cable_id) === cId || Number(e.propiedades.cable_a_id) === cId || Number(e.propiedades.cable_b_id) === cId));
    });
    if (conns.length > 0) {
      mostrarAviso(`⚠️ No se puede eliminar el cable "${nombreCable}": tiene ${conns.length} conexión(es) activa(s) en este diagrama. Debes desconectar sus hilos primero.`, 'error');
      return;
    }

    if (!window.confirm('¿Desea quitar el cable ' + nombreCable + sideSuffix + ' de este nodo?')) return;

    try {
      const response = await fetch(apiUrl('/api/elementos/' + current.id + '/cables/' + cId), {
        method: 'DELETE'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'No se pudo quitar el cable del nodo.');

      nodeCache.delete(current.id);

      if (cablePositions) {
        delete cablePositions[cId];
        delete cablePositions[String(cId)];
        if (cableKey) delete cablePositions[cableKey];
        guardarEstadoCaja();
      }

      mostrarAviso('Cable ' + nombreCable + ' quitado del nodo.', 'success');
      await cargarNodo();
    } catch (err) {
      mostrarAviso(err.message, 'error');
    }
  }

  async function borrarDispositivo(deviceId) {
    if (!current || !current.id || !deviceId) return;
    const dId = Number(deviceId);
    const dev = (nodeData && nodeData.dispositivos || []).find(d => Number(d.id) === dId);
    const nombreDev = dev ? (dev.serie || ('Splitter #' + dId)) : ('Splitter #' + dId);

    // Regla: No se puede eliminar si dependen otros splitters o clientes de sus salidas (OUT)
    const outPorts = (nodeData && nodeData.puertos || []).filter(p => Number(p.dispositivo_id) === dId && String(p.direccion || '').toUpperCase() === 'OUT');
    const outPortIds = new Set(outPorts.map(p => Number(p.id)));
    if (outPortIds.size > 0) {
      const empalmesOut = (nodeData && nodeData.empalmes || []).filter(e => {
        return outPortIds.has(Number(e.puerto_id)) ||
               outPortIds.has(Number(e.puerto_origen_id)) ||
               (e.fibra_a_id && outPortIds.has(-Number(e.fibra_a_id))) ||
               (e.fibra_b_id && outPortIds.has(-Number(e.fibra_b_id)));
      });

      if (empalmesOut.length > 0) {
        const dependientes = [];
        empalmesOut.forEach(emp => {
          let otroPid = null;
          if (emp.propiedades && emp.propiedades.puerto_b_id) otroPid = Number(emp.propiedades.puerto_b_id);
          else if (emp.fibra_a_id && outPortIds.has(-Number(emp.fibra_a_id)) && emp.fibra_b_id && Number(emp.fibra_b_id) < 0) otroPid = -Number(emp.fibra_b_id);
          else if (emp.fibra_b_id && outPortIds.has(-Number(emp.fibra_b_id)) && emp.fibra_a_id && Number(emp.fibra_a_id) < 0) otroPid = -Number(emp.fibra_a_id);

          if (otroPid) {
            const otroPuerto = (nodeData && nodeData.puertos || []).find(p => Number(p.id) === otroPid);
            if (otroPuerto && Number(otroPuerto.dispositivo_id) !== dId) {
              const otroDev = (nodeData && nodeData.dispositivos || []).find(d => Number(d.id) === Number(otroPuerto.dispositivo_id));
              const n = otroDev ? (otroDev.serie || `Splitter #${otroDev.id}`) : `Splitter`;
              if (!dependientes.includes(n)) dependientes.push(n);
            }
          }
        });

        if (dependientes.length > 0) {
          mostrarAviso(`⚠️ No se puede eliminar ${nombreDev}: el splitter '${dependientes.join(', ')}' depende de sus salidas (OUT). Debes eliminar primero los splitters dependientes.`, 'error');
          return;
        } else {
          mostrarAviso(`⚠️ No se puede eliminar ${nombreDev}: tiene ${empalmesOut.length} conexión(es) activa(s) en sus salidas (OUT) hacia clientes o cables. Debes desconectar o eliminar primero los elementos que dependen de él.`, 'error');
          return;
        }
      }
    }

    if (!window.confirm('¿Desea eliminar ' + nombreDev + '? Se liberará su conexión de entrada.')) return;

    try {
      const response = await fetch(apiUrl('/api/elementos/' + current.id + '/dispositivos/' + dId), {
        method: 'DELETE'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'No se pudo eliminar el dispositivo.');

      // Invalida caché en memoria del nodo para evitar que reaparezca
      nodeCache.delete(current.id);

      // Limpia posiciones locales y guardadas
      if (devicePositions) {
        delete devicePositions[dId];
        delete devicePositions[String(dId)];
        guardarEstadoCaja();
      }

      // Actualización optimista inmediata en memoria (0ms)
      if (nodeData) {
        if (Array.isArray(nodeData.dispositivos)) {
          nodeData.dispositivos = nodeData.dispositivos.filter(d => Number(d.id) !== dId);
        }
        const devPorts = (nodeData.puertos || []).filter(p => Number(p.dispositivo_id) === dId);
        const portIds = new Set(devPorts.map(p => Number(p.id)));
        if (Array.isArray(nodeData.puertos)) {
          nodeData.puertos = nodeData.puertos.filter(p => Number(p.dispositivo_id) !== dId);
        }
        if (Array.isArray(nodeData.empalmes)) {
          nodeData.empalmes = nodeData.empalmes.filter(e =>
            !portIds.has(Number(e.puerto_id)) &&
            !portIds.has(Number(e.puerto_origen_id)) &&
            !(e.fibra_a_id && portIds.has(-Number(e.fibra_a_id))) &&
            !(e.fibra_b_id && portIds.has(-Number(e.fibra_b_id)))
          );
        }
      }

      // Re-renderizado instantáneo
      render();
      dibujarConexiones();
      mostrarAviso(nombreDev + ' eliminado correctamente.', 'success');

      // Sincronizar en segundo plano con el backend
      await cargarNodo();
    } catch (err) {
      mostrarAviso(err.message, 'error');
    }
  }
  async function cortarConexionPorClave(key, empId) {
    if (!current || !current.id) return;
    let id = empId;
    if (!id && key && key.startsWith('emp_')) {
      const parts = key.replace('emp_', '').split('_');
      if (parts.length === 1 && !isNaN(Number(parts[0]))) {
        id = Number(parts[0]);
      }
    }
    if (!id) {
      mostrarAviso('No se pudo identificar el empalme para cortar.', 'error');
      return;
    }
    if (!window.confirm('¿Desea cortar esta conexión / fusión?')) return;
    const empalmePrev = (nodeData && nodeData.empalmes || []).find(e => Number(e.id) === Number(id));
    let payloadPrev = null;
    if (empalmePrev) {
      if (empalmePrev.fibra_a_id && empalmePrev.puerto_id) payloadPrev = { fibra_a_id: empalmePrev.fibra_a_id, puerto_id: empalmePrev.puerto_id, tipo: 'fusion' };
      else if (empalmePrev.fibra_a_id && empalmePrev.fibra_b_id) payloadPrev = { fibra_a_id: empalmePrev.fibra_a_id, fibra_b_id: empalmePrev.fibra_b_id, tipo: 'fusion' };
      else if (empalmePrev.puerto_origen_id && empalmePrev.puerto_id) payloadPrev = { puerto_origen_id: empalmePrev.puerto_origen_id, puerto_id: empalmePrev.puerto_id, tipo: 'jumper' };
    }
    try {
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/empalmes/${id}`), {
        method: 'DELETE'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'No se pudo cortar el empalme.');
      if (payloadPrev) {
        pushUndo({ type: 'borrar_conexion', empalmeId: id, payload: payloadPrev });
      }
      if (connectionWaypoints[key]) {
        delete connectionWaypoints[key];
        guardarEstadoCaja();
      }
      mostrarAviso('Conexión / fusión cortada con éxito.', 'success');
      await cargarNodo();
    } catch (err) {
      mostrarAviso(err.message, 'error');
    }
  }
  async function manejarPuntoConexion(point) {
    if (!point) return;
    const type = point.dataset.portType; // 'cable' o 'device'
    const fibraId = point.dataset.fibraId ? Number(point.dataset.fibraId) : null;
    const portId = point.dataset.portId ? Number(point.dataset.portId) : null;
    if (activeTool === 'cortar' || activeTool === 'delete') {
      const empalmes = (nodeData && nodeData.empalmes) || [];
      const emp = empalmes.find(e =>
        (fibraId && (e.fibra_a_id === fibraId || e.fibra_b_id === fibraId)) ||
        (portId && (e.puerto_id === portId || e.puerto_origen_id === portId || e.fibra_a_id === -portId))
      );
      if (emp) {
        await cortarConexionPorClave(`emp_${emp.id}`, emp.id);
      } else {
        mostrarAviso('Este punto no tiene ninguna conexión para cortar.', 'info');
      }
      return;
    }
    if (!connectionSelection) {
      point.classList.add('is-selected');
      connectionSelection = {
        element: point,
        type: type,
        fibraId: fibraId,
        portId: portId
      };
      const label = fibraId ? `Hilo #${fibraId}` : `Puerto #${portId}`;
      mostrarAviso(`Seleccionado ${label}. Haga clic en el segundo extremo para completar la fusión o conexión.`, 'info');
      return;
    }
    if (connectionSelection.element === point) {
      point.classList.remove('is-selected');
      connectionSelection = null;
      mostrarAviso('Selección de conexión cancelada.', 'info');
      return;
    }
    const p1 = connectionSelection;
    const p2 = {
      element: point,
      type: type,
      fibraId: fibraId,
      portId: portId
    };
    p1.element.classList.remove('is-selected');
    connectionSelection = null;
    await crearConexionCaja(p1, p2);
  }
  async function crearConexionCaja(p1, p2) {
    if (!current || !current.id) return;
    let payload = null;
    if (p1.fibraId && p2.portId) {
      payload = { fibra_a_id: p1.fibraId, puerto_id: p2.portId, tipo: 'fusion' };
    } else if (p2.fibraId && p1.portId) {
      payload = { fibra_a_id: p2.fibraId, puerto_id: p1.portId, tipo: 'fusion' };
    } else if (p1.fibraId && p2.fibraId) {
      if (p1.fibraId === p2.fibraId) {
        mostrarAviso('No se puede conectar un hilo consigo mismo.', 'warning');
        return;
      }
      payload = { fibra_a_id: p1.fibraId, fibra_b_id: p2.fibraId, tipo: 'fusion' };
    } else if (p1.portId && p2.portId) {
      if (p1.portId === p2.portId) {
        mostrarAviso('No se puede conectar un puerto consigo mismo.', 'warning');
        return;
      }
      payload = { puerto_origen_id: p1.portId, puerto_id: p2.portId, tipo: 'jumper' };
    } else {
      mostrarAviso('Puntos de conexión incompatibles.', 'warning');
      return;
    }
    try {
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/empalmes`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'No se pudo crear la conexión.');
      pushUndo({ type: 'crear_conexion', empalmeId: data.id, payload: payload });
      mostrarAviso('Conexión / fusión realizada con éxito.', 'success');
      await cargarNodo();
    } catch (err) {
      mostrarAviso(err.message, 'error');
    }
  }
  function apiUrl(path) {
    return `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`;
  }
  // ── INSPECTOR DE PROPIEDADES DE SPLITTER Y CONFIGURACIÓN DE PUERTOS ──
  async function editarDispositivo(deviceId) {
    const device = (nodeData && nodeData.dispositivos || []).find(item => String(item.id) === String(deviceId));
    if (!device) return;

    // Catálogo de tipos para extraer datos de plantilla
    const catTipos = (splitterTypes || []).concat((catalogTypes && catalogTypes['splitter']) || []);
    const tipoPlantilla = catTipos.find(t => Number(t.id) === Number(device.tipo_id)) || {};
    const propsTipo = (tipoPlantilla && tipoPlantilla.propiedades) || device.propiedades_tipo || {};
    const devProps = device.propiedades || {};

    const tipoNombre = device.tipo_nombre || tipoPlantilla.nombre_id || propsTipo.codigo || propsTipo.nombre || (device.division ? `Splitter ${device.division}` : 'Splitter');
    const divisionStr = device.division || propsTipo.division || (tipoNombre.match(/\d+x\d+/i) ? tipoNombre.match(/\d+x\d+/i)[0] : '1x16');
    const esBalanceado = propsTipo.balanceado !== false && !String(divisionStr).toLowerCase().includes('desb') && !String(propsTipo.codigo || '').toLowerCase().includes('desb');

    // Determinar puertos IN y OUT
    const puertosSplitter = (nodeData && nodeData.puertos || []).filter(p => Number(p.dispositivo_id) === Number(device.id));
    const pInList = puertosSplitter.filter(p => String(p.direccion || '').toUpperCase() === 'IN');
    const pOutList = puertosSplitter.filter(p => String(p.direccion || '').toUpperCase() === 'OUT').sort((a,b) => (a.puerto_no || 0) - (b.puerto_no || 0));

    const numIn = pInList.length || device.puertos_in || 1;
    const numOut = pOutList.length || device.puertos_out || 16;

    // Extracción automática del Tipo de Entrada (no editable): Fusión o Conector
    let tipoEntrada = 'Fusión';
    if (pInList.length) {
      const inId = pInList[0].id;
      const empIn = (nodeData && nodeData.empalmes || []).find(e =>
        Number(e.puerto_id) === Number(inId) || Number(e.puerto_origen_id) === Number(inId) ||
        (e.fibra_a_id && Number(e.fibra_a_id) === -Number(inId)) || (e.fibra_b_id && Number(e.fibra_b_id) === -Number(inId))
      );
      if (empIn) {
        tipoEntrada = (empIn.tipo === 'conector' || (empIn.propiedades && empIn.propiedades.tipo_enlace === 'conector')) ? 'Conector' : 'Fusión';
      }
    }

    // Extracción automática del Tipo de Salida (no editable): Conector o Fusión
    let tipoSalida = 'Conector';
    if (pOutList.length) {
      const outIds = new Set(pOutList.map(p => Number(p.id)));
      const empOut = (nodeData && nodeData.empalmes || []).filter(e =>
        outIds.has(Number(e.puerto_id)) || outIds.has(Number(e.puerto_origen_id)) ||
        (e.fibra_a_id && outIds.has(-Number(e.fibra_a_id))) || (e.fibra_b_id && outIds.has(-Number(e.fibra_b_id)))
      );
      if (empOut.length && empOut.every(e => e.tipo === 'paso' || e.tipo === 'fusion')) {
        tipoSalida = 'Fusión';
      }
    }

    // Permite conexión del cliente (AC)
    const esCliente = device.cliente === true || String(device.clase || '').toUpperCase() === 'AC' || devProps.cliente === true || String(devProps.clase || '').toUpperCase() === 'AC';
    const implantado = device.implantado !== false && devProps.implantado !== false;

    // Fechas formateadas
    function formatearFecha(f) {
      if (!f) return '—';
      try {
        const d = new Date(f);
        if (isNaN(d.getTime())) return String(f);
        const pad = n => String(n).padStart(2, '0');
        return `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      } catch (_) { return String(f); }
    }
    const creadoFmt = formatearFecha(device.creado_en);
    const actualizadoFmt = formatearFecha(device.actualizado_en || device.creado_en);

    // Cargar catálogo de etiquetas de splitters
    let catalogoSplitterTags = [];
    try {
      const pid = window.currentProjectId || 1;
      const tRes = await fetch(apiUrl(`/api/etiquetas?grupo=splitters&proyecto_id=${pid}`));
      if (tRes.ok) catalogoSplitterTags = await tRes.json();
    } catch (e) {
      console.warn('Error cargando etiquetas de splitter:', e);
    }

    let selectedSplitterTags = Array.isArray(device.etiquetas) ? [...device.etiquetas] : (Array.isArray(devProps.etiquetas) ? [...devProps.etiquetas] : (device.etiqueta ? [device.etiqueta] : []));

    // Construir Modal Inspector con el estilo de Fibra Inspector (~40% más compacto y desplazable)
    const existingModal = document.getElementById('ftth-splitter-inspector-root');
    if (existingModal) existingModal.remove();

    const rootEl = document.createElement('div');
    rootEl.id = 'ftth-splitter-inspector-root';
    rootEl.className = 'inspector-root active';
    rootEl.style.cssText = 'position:fixed; inset:0; pointer-events:none; z-index:120000;';

    rootEl.innerHTML = `
      <aside class="inspector" id="fsi-aside" role="dialog" style="position:fixed; top:64px; right:24px; width:572px; max-width:95vw; max-height:86vh; display:flex; flex-direction:column; background:#ffffff; border-radius:10px; border:1px solid #cbd5e1; box-shadow:0 14px 40px rgba(0,0,0,0.22); overflow:hidden; pointer-events:auto; z-index:120000;">
        <header class="inspector-header" id="fsi-header" style="background:#ffffff; border-bottom:1px solid #e2e8f0; border-top:3.5px solid #0284c7; padding:9px 14px; display:flex; justify-content:space-between; align-items:center; cursor:grab; user-select:none;">
          <div style="pointer-events:none;">
            <div class="inspector-eyebrow" style="font-size:9.5px; font-weight:800; letter-spacing:0.7px; text-transform:uppercase; color:#0284c7; display:flex; align-items:center; gap:5px;">
              <span style="font-size:12px; opacity:0.6;">⠿</span> Propiedades de Splitter
            </div>
            <div class="inspector-title" id="fsi-title" style="font-size:14.5px; font-weight:700; color:#0f172a; margin-top:1px;">${esc(device.serie || tipoNombre)}</div>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <button type="button" id="fsi-toggle-expand" title="Maximizar / Reducir" style="background:none; border:none; font-size:12px; line-height:1; color:#64748b; cursor:pointer; padding:4px 6px; border-radius:4px; display:inline-flex; align-items:center; justify-content:center;">
              <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
            </button>
            <button class="inspector-close" id="fsi-close" title="Cerrar" style="background:none; border:none; font-size:18px; line-height:1; color:#64748b; cursor:pointer; padding:3px 6px;">&times;</button>
          </div>
        </header>

        <nav class="segmented" role="tablist" style="margin:10px 14px 0 14px; display:flex; background:#f1f5f9; padding:3px; border-radius:8px;">
          <button type="button" class="active" id="fsi-tab-propiedades" data-panel="fsi-panel-propiedades" role="tab" style="flex:1; padding:6px 10px; font-size:11px; font-weight:600; border:none; border-radius:6px; cursor:pointer; background:#ffffff; color:#0f172a; box-shadow:0 1px 3px rgba(0,0,0,0.08);">
            <i class="fa-solid fa-sliders" style="margin-right:5px;"></i> Propiedades
          </button>
          <button type="button" id="fsi-tab-puertos" data-panel="fsi-panel-puertos" role="tab" style="flex:1; padding:6px 10px; font-size:11px; font-weight:600; border:none; border-radius:6px; cursor:pointer; background:transparent; color:#64748b;">
            <i class="fa-solid fa-network-wired" style="margin-right:5px;"></i> Configuraciones de los puertos
          </button>
        </nav>

        <div class="inspector-body" style="flex:1; overflow-y:auto; padding:14px;">
          <!-- PANEL 1: PROPIEDADES (ESTILO FIBRA INSPECTOR) -->
          <div class="panel active" id="fsi-panel-propiedades">
            <div class="form-section-title" style="font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#475569; margin-bottom:8px;">Identificación</div>

            <div class="field-row" style="margin-bottom:8px;">
              <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Nombre:</label>
              <div class="control"><input type="text" id="fsi-field-serie" value="${esc(device.serie || '')}" placeholder="Ej. SPLITTER AF 1:16" style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:4px; padding:5px 8px; font-size:11.5px;"></div>
            </div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:8px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Tipo:</label>
                <div class="control"><input type="text" readonly value="${esc(tipoNombre)}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Balanceado:</label>
                <div class="control"><input type="text" readonly value="${esBalanceado ? 'Sí' : 'No'}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
            </div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:8px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Tipo de Entrada:</label>
                <div class="control"><input type="text" readonly value="${tipoEntrada}" title="Extraído automáticamente según el tipo de conexión" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Tipo de Salida:</label>
                <div class="control"><input type="text" readonly value="${tipoSalida}" title="Extraído automáticamente" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
            </div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Número de entradas:</label>
                <div class="control"><input type="text" readonly value="${numIn}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Número de salidas:</label>
                <div class="control"><input type="text" readonly value="${numOut}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
            </div>

            <div class="divider" style="height:1px; background:#e2e8f0; margin:12px 0;"></div>

            <div class="form-section-title" style="font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#475569; margin-bottom:8px;">Opciones y Estado</div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Permite conexión cliente:</label>
                <div class="control" style="margin-top:4px;">
                  <label style="font-size:11px; color:#0f172a; display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                    <input type="checkbox" id="fsi-chk-cliente" ${esCliente ? 'checked' : ''}> Sí (Splitter AC)
                  </label>
                </div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Implantado:</label>
                <div class="control" style="margin-top:4px;">
                  <label style="font-size:11px; color:#0f172a; display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                    <input type="checkbox" id="fsi-chk-implantado" ${implantado ? 'checked' : ''}> Implantado
                  </label>
                </div>
              </div>
            </div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Creado:</label>
                <div class="control"><input type="text" readonly value="${creadoFmt}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:10.5px; color:#64748b;"></div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Actualizado en:</label>
                <div class="control"><input type="text" readonly value="${actualizadoFmt}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:10.5px; color:#64748b;"></div>
              </div>
            </div>

            <div class="divider" style="height:1px; background:#e2e8f0; margin:12px 0;"></div>

            <div class="form-section-title" style="font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#475569; margin-bottom:8px;">Etiquetas y Observaciones</div>

            <div class="field-row" style="margin-bottom:10px;">
              <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Etiquetas de Splitter:</label>
              <div id="fsi-tags-wrap" style="display:flex; flex-wrap:wrap; gap:4px; min-height:28px; padding:3px 5px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:4px; margin-bottom:5px;"></div>
              <div style="display:flex; gap:5px;">
                <select id="fsi-tag-select" style="flex:1; height:28px; font-size:10.5px; border:1px solid #cbd5e1; border-radius:4px; padding:0 5px;"></select>
                <button type="button" id="fsi-btn-new-tag" style="padding:0 8px; font-size:10.5px; background:#0284c7; color:#fff; border:none; border-radius:4px; cursor:pointer; font-weight:600;">+ Nueva</button>
              </div>
              <div id="fsi-new-tag-box" style="display:none; flex-direction:column; gap:4px; padding:6px; background:#f1f5f9; border-radius:4px; margin-top:5px; border:1px solid #cbd5e1;">
                <div style="display:flex; gap:5px; align-items:center;">
                  <input type="text" id="fsi-new-tag-name" placeholder="Nombre etiqueta..." style="flex:1; height:24px; font-size:10.5px; padding:0 5px; border:1px solid #cbd5e1; border-radius:3px;">
                  <input type="color" id="fsi-new-tag-color" value="#0ea5e9" style="width:26px; height:24px; padding:0; cursor:pointer; border:1px solid #cbd5e1; border-radius:3px;">
                </div>
                <div style="display:flex; justify-content:flex-end; gap:4px; margin-top:2px;">
                  <button type="button" id="fsi-btn-tag-cancel" style="padding:2px 7px; font-size:9.5px; background:#e2e8f0; border:none; border-radius:3px; cursor:pointer;">Cancelar</button>
                  <button type="button" id="fsi-btn-tag-save" style="padding:2px 8px; font-size:9.5px; background:#10b981; color:#fff; border:none; border-radius:3px; cursor:pointer; font-weight:600;">Crear y agregar</button>
                </div>
              </div>
            </div>

            <div class="field-row" style="margin-bottom:12px;">
              <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Observaciones:</label>
              <textarea id="fsi-field-obs" rows="2" placeholder="Observaciones o notas sobre este splitter..." style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:4px; padding:5px 7px; font-size:11px; resize:vertical;">${esc(device.observaciones || '')}</textarea>
            </div>
          </div>

          <!-- PANEL 2: CONFIGURACIONES DE LOS PUERTOS (FOTO 1 - SOLO SALIDAS OUT) -->
          <div class="panel" id="fsi-panel-puertos" style="display:none;">
            <div style="background:linear-gradient(90deg, #0284c7, #38bdf8); color:#ffffff; padding:7px 11px; font-weight:700; font-size:12px; border-radius:4px 4px 0 0; display:flex; justify-content:space-between; align-items:center;">
              <span>Configuraciones de los puertos</span>
              <span style="font-size:10.5px; font-weight:500; opacity:0.9;">${numOut} salidas</span>
            </div>
            <div style="border:1px solid #e2e8f0; border-top:none; border-radius:0 0 4px 4px; overflow-x:auto;">
              <table style="width:100%; border-collapse:collapse; background:#ffffff; font-size:10.5px; text-align:center;">
                <thead>
                  <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0; color:#475569; font-weight:700;">
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Puerto</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Atenuaci...</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Potencia de insta...</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Potencia actu...</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Bloqueado</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Etiquetas</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Observación</th>
                    <th style="padding:6px 4px; width:34px;"></th>
                  </tr>
                </thead>
                <tbody id="fsi-table-puertos-body"></tbody>
              </table>
            </div>
          </div>
        </div>

        <footer class="inspector-footer" id="fsi-footer-propiedades" style="padding:10px 14px; background:#f8fafc; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-shrink:0;">
          <button type="button" id="fsi-btn-history" style="display:inline-flex; align-items:center; gap:6px; padding:7px 12px; font-size:11px; font-weight:600; color:#334155; background:#ffffff; border:1px solid #cbd5e1; border-radius:4px; cursor:pointer; transition:all 0.15s ease; box-shadow:0 1px 2px rgba(0,0,0,0.05);">
            <i class="fa-solid fa-clock-rotate-left" style="color:#0284c7;"></i> Historial de cambios
          </button>
          <button type="button" id="fsi-btn-save-props" style="padding:8px 20px; font-size:11px; font-weight:700; text-transform:uppercase; background:#0f172a; color:#ffffff; border:none; border-radius:4px; cursor:pointer; box-shadow:0 2px 5px rgba(0,0,0,0.12); letter-spacing:0.3px;">
            GUARDAR CAMBIOS
          </button>
        </footer>
      </aside>
    `;

    document.body.appendChild(rootEl);

    // Hacer el panel desplazable (Drag and Drop por la cabecera)
    const asideEl = rootEl.querySelector('#fsi-aside');
    const headerEl = rootEl.querySelector('#fsi-header');
    if (asideEl && headerEl) {
      let isDragging = false;
      let startX = 0, startY = 0, initialLeft = 0, initialTop = 0;

      headerEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, input, select, textarea')) return;
        isDragging = true;
        headerEl.style.cursor = 'grabbing';
        const rect = asideEl.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;
        asideEl.style.left = `${initialLeft}px`;
        asideEl.style.top = `${initialTop}px`;
        asideEl.style.right = 'auto';
        asideEl.style.bottom = 'auto';
        asideEl.style.transform = 'none';
        startX = e.clientX;
        startY = e.clientY;
        headerEl.setPointerCapture(e.pointerId);
        e.preventDefault();
      });

      headerEl.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        let newLeft = initialLeft + dx;
        let newTop = initialTop + dy;
        newLeft = Math.max(10, Math.min(window.innerWidth - asideEl.offsetWidth - 10, newLeft));
        newTop = Math.max(10, Math.min(window.innerHeight - 60, newTop));
        asideEl.style.left = `${newLeft}px`;
        asideEl.style.top = `${newTop}px`;
      });

      const stopDrag = (e) => {
        if (!isDragging) return;
        isDragging = false;
        headerEl.style.cursor = 'grab';
        try { headerEl.releasePointerCapture(e.pointerId); } catch (_) {}
      };

      headerEl.addEventListener('pointerup', stopDrag);
      headerEl.addEventListener('pointercancel', stopDrag);

      // Maximizar / Reducir panel de Splitter sin animación
      let isAsideMaximized = false;
      let prevStyle = null;
      rootEl.querySelector('#fsi-toggle-expand')?.addEventListener('click', (e) => {
        e.stopPropagation();
        isAsideMaximized = !isAsideMaximized;
        if (isAsideMaximized) {
          prevStyle = {
            width: asideEl.style.width,
            height: asideEl.style.height,
            maxHeight: asideEl.style.maxHeight,
            maxWidth: asideEl.style.maxWidth,
            top: asideEl.style.top,
            left: asideEl.style.left,
            right: asideEl.style.right,
            bottom: asideEl.style.bottom,
            borderRadius: asideEl.style.borderRadius
          };
          asideEl.style.transition = 'none';
          asideEl.style.top = '10px';
          asideEl.style.left = '10px';
          asideEl.style.right = '10px';
          asideEl.style.bottom = '10px';
          asideEl.style.width = 'calc(100vw - 20px)';
          asideEl.style.height = 'calc(100vh - 20px)';
          asideEl.style.maxWidth = '100vw';
          asideEl.style.maxHeight = '100vh';
          asideEl.style.borderRadius = '6px';
        } else if (prevStyle) {
          asideEl.style.transition = 'none';
          asideEl.style.top = prevStyle.top || '64px';
          asideEl.style.left = prevStyle.left || '';
          asideEl.style.right = prevStyle.right || '24px';
          asideEl.style.bottom = prevStyle.bottom || 'auto';
          asideEl.style.width = prevStyle.width || '572px';
          asideEl.style.height = prevStyle.height || '';
          asideEl.style.maxWidth = prevStyle.maxWidth || '95vw';
          asideEl.style.maxHeight = prevStyle.maxHeight || '86vh';
          asideEl.style.borderRadius = prevStyle.borderRadius || '10px';
        }
      });
    }

    // Renderizar tags de splitter y vincular eventos
    function renderSplitterTagsUI() {
      const wrap = rootEl.querySelector('#fsi-tags-wrap');
      const sel = rootEl.querySelector('#fsi-tag-select');
      if (!wrap || !sel) return;

      if (!selectedSplitterTags.length) {
        wrap.innerHTML = '<span style="color:#94a3b8; font-style:italic; font-size:11px;">Sin etiquetas asignadas</span>';
      } else {
        wrap.innerHTML = selectedSplitterTags.map(t => {
          const enc = catalogoSplitterTags.find(e => (e.nombre || '').toLowerCase() === t.toLowerCase());
          const col = enc ? (enc.color || '#0284c7') : '#0284c7';
          return `<span style="display:inline-flex; align-items:center; gap:4px; padding:2px 7px; border-radius:10px; font-size:10px; font-weight:600; color:#fff; background:${col};">` +
                 `<span>${esc(t)}</span>` +
                 `<span style="cursor:pointer; opacity:0.8; font-size:11px;" data-remove-splitter-tag="${esc(t)}">&times;</span>` +
                 `</span>`;
        }).join('');
      }

      const selSet = new Set(selectedSplitterTags.map(t => t.toLowerCase()));
      const avail = catalogoSplitterTags.filter(e => !selSet.has((e.nombre || '').toLowerCase()));
      sel.innerHTML = '<option value="">+ Seleccionar etiqueta de splitter...</option>' +
        avail.map(e => `<option value="${esc(e.nombre)}">${esc(e.nombre)}</option>`).join('');
    }

    renderSplitterTagsUI();

    rootEl.querySelector('#fsi-tag-select')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val && !selectedSplitterTags.includes(val)) {
        selectedSplitterTags.push(val);
        renderSplitterTagsUI();
      }
    });

    rootEl.querySelector('#fsi-tags-wrap')?.addEventListener('click', (e) => {
      const rem = e.target.closest('[data-remove-splitter-tag]');
      if (rem) {
        const tag = rem.dataset.removeSplitterTag;
        selectedSplitterTags = selectedSplitterTags.filter(t => t !== tag);
        renderSplitterTagsUI();
      }
    });

    const boxTag = rootEl.querySelector('#fsi-new-tag-box');
    const inputNom = rootEl.querySelector('#fsi-new-tag-name');
    const inputCol = rootEl.querySelector('#fsi-new-tag-color');

    rootEl.querySelector('#fsi-btn-new-tag')?.addEventListener('click', () => {
      if (boxTag) {
        boxTag.style.display = boxTag.style.display === 'none' ? 'flex' : 'none';
        if (boxTag.style.display === 'flex' && inputNom) inputNom.focus();
      }
    });

    rootEl.querySelector('#fsi-btn-tag-cancel')?.addEventListener('click', () => {
      if (boxTag) boxTag.style.display = 'none';
      if (inputNom) inputNom.value = '';
    });

    rootEl.querySelector('#fsi-btn-tag-save')?.addEventListener('click', async () => {
      const nom = (inputNom?.value || '').trim();
      if (!nom) return;
      const col = inputCol?.value || '#0ea5e9';
      const pid = window.currentProjectId || 1;
      try {
        const res = await fetch(apiUrl('/api/etiquetas'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre: nom, color: col, grupo: 'splitters', proyecto_id: pid })
        });
        if (res.ok) {
          const creada = await res.json();
          catalogoSplitterTags.push(creada);
          if (!selectedSplitterTags.includes(creada.nombre)) {
            selectedSplitterTags.push(creada.nombre);
          }
          if (boxTag) boxTag.style.display = 'none';
          if (inputNom) inputNom.value = '';
          renderSplitterTagsUI();
        }
      } catch (err) {
        console.error('Error creando etiqueta de splitter:', err);
      }
    });

    // Historial de cambios modal (Estilo idéntico a la imagen provista con barra azul y tabla)
    function abrirHistorialCambios() {
      const existingHistory = document.getElementById('fsi-history-modal-root');
      if (existingHistory) existingHistory.remove();

      const histRoot = document.createElement('div');
      histRoot.id = 'fsi-history-modal-root';
      histRoot.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.45); display:flex; align-items:center; justify-content:center; z-index:130000; padding:16px;';

      histRoot.innerHTML = `
        <div id="fsi-history-dialog" style="width:780px; max-width:96vw; max-height:85vh; background:#ffffff; border-radius:6px; box-shadow:0 18px 45px rgba(0,0,0,0.3); display:flex; flex-direction:column; overflow:hidden; font-family:inherit; border:1px solid #94a3b8;">
          <!-- Barra superior celeste/azul exactamente como la imagen -->
          <div style="background:#5b9bd5; color:#ffffff; padding:8px 12px; display:flex; justify-content:space-between; align-items:center; user-select:none;">
            <div style="display:flex; align-items:center; gap:8px;">
              <i class="fa-solid fa-clock-rotate-left" style="font-size:12px;"></i>
              <span style="font-size:12.5px; font-weight:700; letter-spacing:0.3px;">Historial de cambios · ${esc(device.serie || tipoNombre)}</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <button type="button" id="fsi-hist-toggle-expand" title="Maximizar / Restaurar" style="background:none; border:none; color:#ffffff; cursor:pointer; font-size:13px; line-height:1; opacity:0.9; padding:2px 4px;">
                <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
              </button>
              <button type="button" id="fsi-hist-close" title="Cerrar" style="background:none; border:none; color:#ffffff; cursor:pointer; font-size:16px; line-height:1; font-weight:700; padding:2px 4px;">
                &times;
              </button>
            </div>
          </div>

          <!-- Cabecera de la tabla y listado como en la imagen -->
          <div style="flex:1; overflow-y:auto; overflow-x:auto; background:#ffffff;">
            <table style="width:100%; border-collapse:collapse; font-size:11px; text-align:left; color:#1e293b;">
              <thead>
                <tr style="background:#ffffff; border-bottom:1px solid #cbd5e1; color:#334155; font-weight:600;">
                  <th style="padding:8px 10px; border-right:1px solid #e2e8f0; width:15%;">Usuario</th>
                  <th style="padding:8px 10px; border-right:1px solid #e2e8f0; width:22%;">Acción</th>
                  <th style="padding:8px 10px; border-right:1px solid #e2e8f0; width:18%; white-space:nowrap;">Cambiado en &darr;</th>
                  <th style="padding:8px 10px; border-right:1px solid #e2e8f0; width:30%;">Actualización</th>
                  <th style="padding:8px 10px; width:15%; text-align:center;">Visualizar solicitud compl...</th>
                </tr>
              </thead>
              <tbody id="fsi-hist-table-body">
                <tr>
                  <td colspan="5" style="padding:24px; text-align:center; color:#64748b;">
                    <i class="fa-solid fa-spinner fa-spin" style="margin-right:6px;"></i> Cargando historial...
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Pie del modal -->
          <div style="padding:8px 14px; background:#f8fafc; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
            <span id="fsi-hist-counter" style="font-size:11px; color:#64748b; font-weight:500;">0 registros</span>
            <button type="button" id="fsi-hist-btn-close-bottom" style="padding:5px 14px; font-size:11px; font-weight:600; color:#475569; background:#ffffff; border:1px solid #cbd5e1; border-radius:4px; cursor:pointer;">
              Cerrar
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(histRoot);

      // Eventos cerrar
      const closeHist = () => histRoot.remove();
      histRoot.querySelector('#fsi-hist-close').onclick = closeHist;
      histRoot.querySelector('#fsi-hist-btn-close-bottom').onclick = closeHist;
      histRoot.onclick = (e) => {
        if (e.target === histRoot) closeHist();
      };

      // Toggle maximizar
      let isExpanded = false;
      const dialogEl = histRoot.querySelector('#fsi-history-dialog');
      histRoot.querySelector('#fsi-hist-toggle-expand').onclick = () => {
        isExpanded = !isExpanded;
        if (isExpanded) {
          dialogEl.style.width = '96vw';
          dialogEl.style.height = '92vh';
          dialogEl.style.maxHeight = '92vh';
        } else {
          dialogEl.style.width = '780px';
          dialogEl.style.height = '';
          dialogEl.style.maxHeight = '85vh';
        }
      };

      // Cargar datos de historial
      (async () => {
        const tbody = histRoot.querySelector('#fsi-hist-table-body');
        const counter = histRoot.querySelector('#fsi-hist-counter');
        if (!tbody) return;

        let entries = [];
        try {
          const res = await fetch(apiUrl(`/api/elementos/${current.id}/historial`));
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
              entries = data.filter(item => {
                const txt = JSON.stringify(item).toLowerCase();
                const nom = (device.serie || tipoNombre || '').toLowerCase();
                return txt.includes(nom) || txt.includes('splitter') || txt.includes(String(deviceId));
              });
              if (!entries.length && data.length) {
                entries = data.slice(0, 10);
              }
            }
          }
        } catch (e) {
          console.warn('Error consultando historial remoto:', e);
        }

        // Si no hay entradas del backend, componer registro claro con datos del splitter
        if (!entries.length) {
          entries = [
            {
              usuario: 'Admin',
              accion: 'Actualización de propiedades',
              cambiado_en: actualizadoFmt !== 'No registrado' ? actualizadoFmt : (creadoFmt !== 'No registrado' ? creadoFmt : new Date().toLocaleString('es-ES')),
              actualizacion: `serie: "${device.serie || tipoNombre}", cliente: ${esCliente ? 'Sí' : 'No'}, implantado: ${implantado ? 'Sí' : 'No'}, salidas: ${numOut}`,
              detalles: {
                serie: device.serie || tipoNombre,
                tipo: tipoNombre,
                balanceado: esBalanceado ? 'Sí' : 'No',
                entradas: numIn,
                salidas: numOut,
                cliente: esCliente,
                implantado: implantado,
                etiquetas: selectedSplitterTags.join(', ') || 'Ninguna',
                observaciones: device.observaciones || 'Ninguna'
              }
            },
            {
              usuario: 'Técnico de Red',
              accion: 'Creación de Splitter',
              cambiado_en: creadoFmt !== 'No registrado' ? creadoFmt : new Date().toLocaleString('es-ES'),
              actualizacion: `Creación del elemento ${tipoNombre} en Caja #${current.id}`,
              detalles: {
                tipo: tipoNombre,
                caja_id: current.id,
                fecha_creacion: creadoFmt
              }
            }
          ];
        }

        if (counter) counter.textContent = `${entries.length} registro${entries.length === 1 ? '' : 's'}`;

        tbody.innerHTML = entries.map((it, idx) => {
          const user = esc(it.usuario || it.user || it.autor || 'Admin');
          const acc = esc(it.accion || it.action || it.title || 'Actualización');
          const when = esc(it.cambiado_en || it.fecha || it.date || it.created_at || actualizadoFmt || '-');
          const upd = esc(it.actualizacion || it.detalle || it.descripcion || (typeof it.cambios === 'object' ? JSON.stringify(it.cambios) : 'Actualización de configuración'));
          const detalleJson = JSON.stringify(it.detalles || it, null, 2);

          return `
            <tr style="border-bottom:1px solid #f1f5f9; background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}; transition:background 0.15s ease;" onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}'">
              <td style="padding:8px 10px; border-right:1px solid #f1f5f9; font-weight:600; color:#334155;">
                <div style="display:flex; align-items:center; gap:6px;">
                  <span style="display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; border-radius:50%; background:#e0f2fe; color:#0284c7; font-size:10px; font-weight:700;">${user.charAt(0).toUpperCase()}</span>
                  <span>${user}</span>
                </div>
              </td>
              <td style="padding:8px 10px; border-right:1px solid #f1f5f9; color:#0f172a; font-weight:500;">${acc}</td>
              <td style="padding:8px 10px; border-right:1px solid #f1f5f9; color:#64748b; font-size:10.5px; white-space:nowrap;">
                <i class="fa-regular fa-clock" style="margin-right:4px; opacity:0.6;"></i>${when}
              </td>
              <td style="padding:8px 10px; border-right:1px solid #f1f5f9; color:#475569; font-family:monospace; font-size:10.5px; word-break:break-word;">${upd}</td>
              <td style="padding:8px 10px; text-align:center;">
                <button type="button" class="fsi-btn-ver-solicitud" data-json="${esc(detalleJson)}" style="padding:3px 8px; font-size:10px; font-weight:600; color:#0284c7; background:#e0f2fe; border:1px solid #bae6fd; border-radius:4px; cursor:pointer; text-decoration:none;">
                  Visualizar solicitud compl...
                </button>
              </td>
            </tr>
          `;
        }).join('');

        // Eventos en botones de "Visualizar solicitud completa"
        tbody.querySelectorAll('.fsi-btn-ver-solicitud').forEach(btn => {
          btn.addEventListener('click', () => {
            const jsonText = btn.getAttribute('data-json') || '{}';
            const detailModal = document.createElement('div');
            detailModal.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.5); display:flex; align-items:center; justify-content:center; z-index:140000; padding:16px;';
            detailModal.innerHTML = `
              <div id="fsi-detail-dialog" style="width:520px; max-width:92vw; background:#ffffff; border-radius:6px; box-shadow:0 15px 35px rgba(0,0,0,0.3); overflow:hidden; border:1px solid #cbd5e1; display:flex; flex-direction:column;">
                <div style="background:#5b9bd5; color:#ffffff; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
                  <span style="font-size:12px; font-weight:700;">Detalle completo de la solicitud</span>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <button type="button" id="fsi-toggle-req-expand" title="Maximizar / Reducir" style="background:none; border:none; color:#ffffff; cursor:pointer; font-size:12px; line-height:1; opacity:0.9; padding:2px 4px;">
                      <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
                    </button>
                    <button type="button" id="fsi-close-req-detail" style="background:none; border:none; color:#fff; font-size:16px; cursor:pointer; line-height:1; padding:2px 4px;">&times;</button>
                  </div>
                </div>
                <div style="padding:14px; max-height:60vh; overflow-y:auto; background:#f8fafc; flex:1;">
                  <pre style="margin:0; font-size:11px; font-family:monospace; color:#0f172a; background:#ffffff; padding:10px; border:1px solid #e2e8f0; border-radius:4px; white-space:pre-wrap; word-break:break-all;">${esc(jsonText)}</pre>
                </div>
                <div style="padding:8px 12px; background:#f1f5f9; border-top:1px solid #e2e8f0; text-align:right;">
                  <button type="button" id="fsi-close-req-btn" style="padding:4px 12px; font-size:11px; font-weight:600; color:#334155; background:#fff; border:1px solid #cbd5e1; border-radius:4px; cursor:pointer;">Cerrar</button>
                </div>
              </div>
            `;
            document.body.appendChild(detailModal);
            const closeReq = () => detailModal.remove();
            detailModal.querySelector('#fsi-close-req-detail').onclick = closeReq;
            detailModal.querySelector('#fsi-close-req-btn').onclick = closeReq;
            detailModal.onclick = (e) => { if (e.target === detailModal) closeReq(); };

            let isReqExpanded = false;
            const reqBox = detailModal.querySelector('#fsi-detail-dialog');
            detailModal.querySelector('#fsi-toggle-req-expand').onclick = () => {
              isReqExpanded = !isReqExpanded;
              if (isReqExpanded) {
                reqBox.style.width = '96vw';
                reqBox.style.height = '90vh';
                reqBox.style.maxHeight = '90vh';
              } else {
                reqBox.style.width = '520px';
                reqBox.style.height = '';
                reqBox.style.maxHeight = '';
              }
            };
          });
        });

      })();
    }

    // Vincular botón Historial de cambios
    rootEl.querySelector('#fsi-btn-history')?.addEventListener('click', abrirHistorialCambios);

    // Guardar cambios de Propiedades generales
    rootEl.querySelector('#fsi-btn-save-props').onclick = async () => {
      const serie = rootEl.querySelector('#fsi-field-serie').value.trim();
      const obs = rootEl.querySelector('#fsi-field-obs').value.trim();
      const esCli = rootEl.querySelector('#fsi-chk-cliente').checked;
      const esImp = rootEl.querySelector('#fsi-chk-implantado').checked;

      const tagColMap = {};
      selectedSplitterTags.forEach(t => {
        const enc = catalogoSplitterTags.find(e => (e.nombre || '').toLowerCase() === t.toLowerCase());
        tagColMap[t] = enc ? (enc.color || '#0ea5e9') : '#0ea5e9';
      });

      const payload = {
        serie: serie,
        observaciones: obs,
        cliente: esCli,
        clase: esCli ? 'AC' : 'AF',
        implantado: esImp,
        etiquetas: selectedSplitterTags,
        etiqueta: selectedSplitterTags.join(', '),
        etiquetas_colores: tagColMap,
        propiedades: {
          ...devProps,
          cliente: esCli,
          clase: esCli ? 'AC' : 'AF',
          implantado: esImp,
          etiquetas: selectedSplitterTags,
          etiqueta: selectedSplitterTags.join(', '),
          etiquetas_colores: tagColMap
        }
      };

      try {
        const response = await fetch(apiUrl(`/api/elementos/${current.id}/dispositivos/${deviceId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail || 'No se pudo actualizar el splitter.');

        device.serie = serie;
        device.observaciones = obs;
        device.cliente = esCli;
        device.clase = esCli ? 'AC' : 'AF';
        device.implantado = esImp;
        device.etiquetas = selectedSplitterTags;
        device.etiqueta = selectedSplitterTags.join(', ');
        device.etiquetas_colores = tagColMap;
        device.propiedades = payload.propiedades;

        rootEl.querySelector('#fsi-title').textContent = serie || tipoNombre;
        mostrarAviso('✓ Propiedades de splitter guardadas con éxito.', 'success');
        nodeCache.delete(current.id);
        await cargarNodo();
      } catch (err) {
        mostrarAviso(err.message, 'error');
      }
    };

    // Renderizar tabla de puertos (Foto 1 - EXCLUSIVAMENTE SALIDAS OUT, SIN PUERTO IN)
    function renderPuertosTable() {
      const tbody = rootEl.querySelector('#fsi-table-puertos-body');
      if (!tbody) return;

      const outPorts = puertosSplitter
        .filter(p => String(p.direccion || '').toUpperCase() === 'OUT')
        .sort((a,b) => (a.puerto_no || 0) - (b.puerto_no || 0));

      tbody.innerHTML = outPorts.map(p => {
        const numDisplay = p.puerto_no;
        const attVal = p.atenuacion_db != null ? Number(p.atenuacion_db).toFixed(1) : (device.atenuacion_db != null ? Number(device.atenuacion_db).toFixed(1) : '10.5');
        const potInstVal = p.potencia_instalacion != null ? `${Number(p.potencia_instalacion).toFixed(2)}` : '-';
        const potActVal = p.potencia_actual != null ? `${Number(p.potencia_actual).toFixed(2)}` : (p.potencia_dbm != null ? `${Number(p.potencia_dbm).toFixed(2)}` : '-');
        const bloqVal = p.bloqueado ? 'Sí' : 'No';
        const tagsVal = p.etiquetas ? p.etiquetas : '-';
        const obsVal = p.observacion ? p.observacion : '-';

        return `
          <tr style="border-bottom:1px solid #f1f5f9; transition:background 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; font-weight:700; color:#0f172a;">${numDisplay}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#475569;">${attVal}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#64748b;">${potInstVal}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#64748b;">${potActVal}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#475569;">${bloqVal}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#64748b; font-size:10px;">${esc(tagsVal)}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#64748b; font-size:10px; max-width:90px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(obsVal)}</td>
            <td style="padding:6px 4px;">
              <button type="button" class="fsi-btn-edit-puerto" data-puerto-id="${p.id}" title="Editar puerto OUT ${numDisplay}" style="background:transparent; border:1px solid #94a3b8; border-radius:3px; padding:1px 4px; cursor:pointer; color:#0284c7; font-size:12px; line-height:1;">
                ✏️
              </button>
            </td>
          </tr>
        `;
      }).join('');

      tbody.querySelectorAll('.fsi-btn-edit-puerto').forEach(btn => {
        btn.onclick = () => abrirModalEditarPuerto(btn.dataset.puertoId);
      });
    }

    // Modal flotante de edición de puerto (Foto 2)
    function abrirModalEditarPuerto(puertoId) {
      const p = puertosSplitter.find(x => Number(x.id) === Number(puertoId));
      if (!p) return;
      const portTitle = `OUT ${p.puerto_no}`;

      const editDialog = document.createElement('div');
      editDialog.id = 'pop-port-edit-modal-wrap';
      editDialog.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.65);
        z-index: 130000;
        display: flex;
        align-items: center;
        justify-content: center;
      `;

      editDialog.innerHTML = `
        <div id="fpi-dialog" style="background:#ffffff; width:380px; max-width:92vw; border-radius:4px; overflow:hidden; box-shadow:0 12px 30px rgba(0,0,0,0.25); font-family:inherit; display:flex; flex-direction:column;">
          <div style="background:#0f172a; color:#ffffff; padding:10px 14px; display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="background:#f59e0b; color:#ffffff; width:22px; height:22px; display:inline-flex; align-items:center; justify-content:center; border-radius:3px; font-size:12px;">✏️</span>
              <b style="font-size:12px; letter-spacing:0.5px; text-transform:uppercase;">EDITAR PUERTO - ${portTitle}</b>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <button type="button" id="fpi-toggle-expand" title="Maximizar / Reducir" style="background:transparent; border:none; color:#ffffff; font-size:12px; cursor:pointer; line-height:1; opacity:0.85; padding:2px 4px;">
                <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
              </button>
              <button type="button" id="fpi-close" style="background:transparent; border:none; color:#ffffff; font-size:16px; cursor:pointer; line-height:1; padding:2px 4px;">&times;</button>
            </div>
          </div>

          <div style="padding:16px; font-size:11px; display:flex; flex-direction:column; gap:12px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <label style="font-weight:700; color:#334155; flex:1;">Potencia de instalación (dBm):</label>
              <input type="number" step="0.01" id="fpi-pot-inst" value="${p.potencia_instalacion != null ? p.potencia_instalacion : ''}" style="width:160px; height:28px; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:3px; padding:0 8px; font-size:11px;">
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <label style="font-weight:700; color:#334155; flex:1;">Potencia actual (dBm):</label>
              <input type="number" step="0.01" id="fpi-pot-act" value="${p.potencia_actual != null ? p.potencia_actual : ''}" placeholder="Ej: -10.00" style="width:160px; height:28px; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:3px; padding:0 8px; font-size:11px;">
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <label style="font-weight:700; color:#334155; flex:1;">Bloqueado:</label>
              <div style="width:160px; display:flex; align-items:center; gap:6px;">
                <input type="checkbox" id="fpi-bloqueado" ${p.bloqueado ? 'checked' : ''} style="cursor:pointer;">
                <span id="fpi-bloqueado-txt" style="color:#475569; font-weight:600;">${p.bloqueado ? 'Sí' : 'No'}</span>
              </div>
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <label style="font-weight:700; color:#334155; flex:1;">Etiquetas:</label>
              <select id="fpi-etiquetas" style="width:160px; height:28px; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:3px; padding:0 6px; font-size:11px;">
                <option value="">(Sin etiquetas)</option>
                ${catalogoSplitterTags.map(t => `<option value="${esc(t.nombre)}" ${p.etiquetas === t.nombre ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}
              </select>
            </div>

            <div style="display:flex; flex-direction:column; gap:4px;">
              <label style="font-weight:700; color:#334155;">Observación:</label>
              <textarea id="fpi-obs" rows="3" style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:3px; padding:6px 8px; font-size:11px; resize:vertical;">${esc(p.observacion || '')}</textarea>
            </div>

            <div style="border-top:1px dashed #cbd5e1; margin-top:4px; padding-top:12px; display:flex; justify-content:flex-end; gap:8px;">
              <button type="button" id="fpi-btn-cancel" style="background:#ffffff; color:#0f172a; border:1.5px solid #0f172a; font-weight:700; font-size:11px; padding:6px 16px; border-radius:2px; cursor:pointer; text-transform:uppercase;">Cancelar</button>
              <button type="button" id="fpi-btn-save" style="background:#0f172a; color:#ffffff; border:none; font-weight:700; font-size:11px; padding:6px 18px; border-radius:2px; cursor:pointer; text-transform:uppercase;">GUARDAR</button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(editDialog);

      editDialog.querySelector('#fpi-close').onclick = () => editDialog.remove();
      editDialog.querySelector('#fpi-btn-cancel').onclick = () => editDialog.remove();

      let isPortMaximized = false;
      const portDialog = editDialog.querySelector('#fpi-dialog');
      editDialog.querySelector('#fpi-toggle-expand').onclick = () => {
        isPortMaximized = !isPortMaximized;
        if (isPortMaximized) {
          portDialog.style.width = '96vw';
          portDialog.style.height = '90vh';
          portDialog.style.maxHeight = '90vh';
        } else {
          portDialog.style.width = '380px';
          portDialog.style.height = '';
          portDialog.style.maxHeight = '';
        }
      };

      const chkBloq = editDialog.querySelector('#fpi-bloqueado');
      const txtBloq = editDialog.querySelector('#fpi-bloqueado-txt');
      chkBloq.addEventListener('change', () => {
        txtBloq.textContent = chkBloq.checked ? 'Sí' : 'No';
      });

      editDialog.querySelector('#fpi-btn-save').onclick = async () => {
        const potInstVal = editDialog.querySelector('#fpi-pot-inst').value.trim();
        const potActVal = editDialog.querySelector('#fpi-pot-act').value.trim();
        const bloqVal = chkBloq.checked;
        const tagVal = editDialog.querySelector('#fpi-etiquetas').value;
        const obsVal = editDialog.querySelector('#fpi-obs').value.trim();

        const payload = {
          potencia_instalacion: potInstVal !== '' ? parseFloat(potInstVal) : null,
          limpiar_potencia_instalacion: potInstVal === '',
          potencia_actual: potActVal !== '' ? parseFloat(potActVal) : null,
          limpiar_potencia_actual: potActVal === '',
          bloqueado: bloqVal,
          etiquetas: tagVal,
          observacion: obsVal
        };

        try {
          const response = await fetch(apiUrl(`/api/elementos/${current.id}/puertos/${p.id}`), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.detail || 'No se pudo actualizar el puerto.');

          // Actualizar datos en memoria
          p.potencia_instalacion = payload.potencia_instalacion;
          p.potencia_actual = payload.potencia_actual;
          p.bloqueado = payload.bloqueado;
          p.etiquetas = payload.etiquetas;
          p.observacion = payload.observacion;

          const np = (nodeData.puertos || []).find(x => Number(x.id) === Number(p.id));
          if (np) {
            np.potencia_instalacion = payload.potencia_instalacion;
            np.potencia_actual = payload.potencia_actual;
            np.bloqueado = payload.bloqueado;
            np.etiquetas = payload.etiquetas;
            np.observacion = payload.observacion;
          }

          editDialog.remove();
          renderPuertosTable();
          mostrarAviso(`✓ Puerto ${portTitle} actualizado correctamente.`, 'success');
          nodeCache.delete(current.id);
          await cargarNodo();
        } catch (err) {
          alert(err.message);
        }
      };
    }

    // Navegación de pestañas
    const tabProps = rootEl.querySelector('#fsi-tab-propiedades');
    const tabPorts = rootEl.querySelector('#fsi-tab-puertos');
    const panelProps = rootEl.querySelector('#fsi-panel-propiedades');
    const panelPorts = rootEl.querySelector('#fsi-panel-puertos');
    const footerProps = rootEl.querySelector('#fsi-footer-propiedades');

    tabProps.onclick = () => {
      tabProps.classList.add('active');
      tabProps.style.background = '#ffffff';
      tabProps.style.color = '#0f172a';
      tabProps.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
      tabPorts.classList.remove('active');
      tabPorts.style.background = 'transparent';
      tabPorts.style.color = '#64748b';
      tabPorts.style.boxShadow = 'none';
      panelProps.style.display = 'block';
      panelPorts.style.display = 'none';
      if (footerProps) footerProps.style.display = 'flex';
    };

    tabPorts.onclick = () => {
      tabPorts.classList.add('active');
      tabPorts.style.background = '#ffffff';
      tabPorts.style.color = '#0f172a';
      tabPorts.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
      tabProps.classList.remove('active');
      tabProps.style.background = 'transparent';
      tabProps.style.color = '#64748b';
      tabProps.style.boxShadow = 'none';
      panelProps.style.display = 'none';
      panelPorts.style.display = 'block';
      if (footerProps) footerProps.style.display = 'none';
      renderPuertosTable();
    };

    // Cerrar Inspector
    const closeInspector = () => rootEl.remove();
    rootEl.querySelector('#fsi-close').onclick = closeInspector;
    rootEl.querySelector('#fsi-backdrop').onclick = closeInspector;
  }
  window.FTTHSplitterInspector = { abrir: editarDispositivo };
  function mostrarSelectorSplitter() {
    if (!window.FTTHTipos || !window.FTTHTipos.getTipos) {
      mostrarAviso('No está disponible el catálogo de tipos de splitter.', 'error');
      return;
    }
    window.FTTHTipos.getTipos('splitter').then(tipos => {
      const disponibles = Array.isArray(tipos) ? tipos : [];
      const salidasSplitter = t => {
        const p = (t && t.propiedades) || {};
        if (p.salidas) return Number(p.salidas);
        const rel = String(p.relacion_division || p.division || t.nombre_id || '');
        const m = rel.match(/(\d+)\s*[xX:]\s*(\d+)/);
        if (m) return Number(m[2]);
        const num = rel.match(/\d+/);
        return num ? Number(num[0]) : 999;
      };
      const af = disponibles.filter(tipo => !esTipoAC(tipo)).sort((a, b) => salidasSplitter(a) - salidasSplitter(b) || String(a.nombre_id).localeCompare(String(b.nombre_id)));
      const ac = disponibles.filter(esTipoAC).sort((a, b) => salidasSplitter(a) - salidasSplitter(b) || String(a.nombre_id).localeCompare(String(b.nombre_id)));
      if (!af.length && !ac.length) {
        mostrarAviso('No hay tipos de splitter. Créelos en Tipos de Objetos.', 'error');
        return;
      }
      const picker = document.createElement('div');
      picker.className = 'pop-paper-splitter-picker';
      modal.querySelector('.pop-paper-shell').appendChild(picker);
      const opciones = (grupo, titulo) => `
        <optgroup label="${titulo}">
          ${grupo.length ? grupo.map(tipo => `<option value="${tipo.id}">${esc(tipo.nombre_id)}${divisionTipo(tipo) ? ` · ${esc(divisionTipo(tipo))}` : ''}</option>`).join('') : '<option disabled>(sin tipos configurados)</option>'}
        </optgroup>`;
      picker.innerHTML = `<b>Agregar splitter al diagrama</b>
        <label>Modelo AC o AF</label>
        <select data-splitter-type>${opciones(af, 'SPLITTER AF · PRIMARIO')}${opciones(ac, 'SPLITTER AC · CLIENTES')}</select>
        <div class="pop-paper-picker-actions"><button type="button" data-splitter-cancel>Cancelar</button><button type="button" class="is-dark" data-splitter-add>Añadir</button></div>`;
      picker.querySelector('[data-splitter-cancel]').onclick = () => picker.remove();
      picker.querySelector('[data-splitter-add]').onclick = async () => {
        const tipoId = Number(picker.querySelector('[data-splitter-type]').value);
        if (!tipoId) return;
        try {
          const response = await fetch(apiUrl(`/api/elementos/${current.id}/dispositivos`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tipo: 'splitter', tipo_id: tipoId }),
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.detail || 'No se pudo agregar el splitter.');
          picker.remove();
          await cargarNodo();
          mostrarAviso('Splitter agregado y guardado en la base de datos.', 'success');
        } catch (error) {
          mostrarAviso(error.message, 'error');
        }
      };
    }).catch(error => mostrarAviso(error.message || 'No se pudo cargar el catálogo de splitters.', 'error'));
  }
  function esTipoAC(tipo) {
    const props = tipo && tipo.propiedades || {};
    const name = String(tipo && tipo.nombre_id || '').toUpperCase();
    if (name.endsWith('AF')) return false;
    if (name.endsWith('AC')) return true;
    return String(props.clase || '').toUpperCase() === 'AC' || props.cliente === true;
  }
  async function actualizarCable(cableId, payload) {
    const response = await fetch(apiUrl(`/api/elementos/${cableId}`), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || 'No se pudo anclar el cable real.');
    return data;
  }
  async function dividirCable(cableId, item, lado) {
    const modo = window.confirm('El cable pasa por este nodo. ¿Desea sangrarlo en lugar de cortarlo?') ? 'sangrado' : 'corte';
    const response = await fetch(apiUrl(`/api/elementos/${current.id}/cables/${cableId}/dividir`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modo, fibras: modo === 'sangrado' ? (item.fibras || []).map(fiber => fiber.id) : [], lado }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || 'No se pudo incorporar el cable real.');
    return data;
  }
  async function mostrarSelectorCable(lado) {
    const prevPicker = modal && modal.querySelector('.pop-paper-cable-picker');
    if (prevPicker) prevPicker.remove();

    const hilosNodo = (nodeData && nodeData.hilos) || [];
    const empalmesNodo = (nodeData && nodeData.empalmes) || [];
    const fibrasConEmpalme = new Set();
    empalmesNodo.forEach(e => {
      if (e.fibra_a_id) fibrasConEmpalme.add(Number(e.fibra_a_id));
      if (e.fibra_b_id) fibrasConEmpalme.add(Number(e.fibra_b_id));
    });

    const cablesFijosEnLado = new Set();
    const cablesConEmpalme = new Set();
    hilosNodo.forEach(h => {
      const cid = Number(h.cable_id);
      if (!cid) return;
      if (h.empalme || fibrasConEmpalme.has(Number(h.fibra_id))) {
        cablesConEmpalme.add(cid);
      }
      const cTipo = h.cable_tipo || {};
      const ancladoDirectoACaja = Number(cTipo.extremo_A_id) === Number(current && current.id) || Number(cTipo.extremo_B_id) === Number(current && current.id);
      if (ancladoDirectoACaja && String(h.lado || 'entrada').toLowerCase() === String(lado).toLowerCase()) {
        cablesFijosEnLado.add(cid);
      }
    });

    const porId = new Map();
    (nodeData && nodeData.cables_divisibles || []).forEach(item => {
      const cid = Number(item && item.cable_id);
      if (!cid || !item.accion) return;
      if (cablesConEmpalme.has(cid) || cablesFijosEnLado.has(cid)) return;
      porId.set(cid, item);
    });

    hilosNodo.forEach(h => {
      const cid = Number(h.cable_id);
      if (!cid || porId.has(cid) || cablesConEmpalme.has(cid) || cablesFijosEnLado.has(cid)) return;
      porId.set(cid, {
        cable_id: cid,
        nombre: h.cable || `Cable #${cid}`,
        accion: 'asignar_extremo',
        extremo: h.extremo || 'A',
        lado: h.lado
      });
    });

    if (current && current.id) {
      try {
        const res = await fetch(apiUrl(`/api/contenedores/${current.id}/cables`), { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          ((data && data.cables) || []).forEach(c => {
            const cid = Number(c.id);
            if (!cid || porId.has(cid) || cablesConEmpalme.has(cid) || cablesFijosEnLado.has(cid)) return;
            if (c.anclable) {
              porId.set(cid, {
                cable_id: cid,
                nombre: c.nombre || `Cable #${cid}`,
                accion: 'asignar_extremo',
                extremo: (c.libre_b && !c.libre_a) ? 'B' : 'A'
              });
            }
          });
        }
      } catch (e) {
        console.warn('[mostrarSelectorCable] Error consultando cables del contenedor:', e);
      }
    }

    const candidatos = Array.from(porId.values());
    const totalCablesProyecto = Number((nodeData && nodeData.cables_proyecto_total) || 0);
    const mensajeVacio = totalCablesProyecto === 0
      ? '(El proyecto no tiene cables. Créalos primero en el mapa)'
      : '(No hay cables disponibles para este nodo)';
    const selector = document.createElement('div');
    selector.className = 'pop-paper-splitter-picker pop-paper-cable-picker';
    selector.innerHTML = `<b>Agregar cable de ${lado.toUpperCase()}</b><label>Seleccione un cable real existente</label>
      <select data-cable-id>${candidatos.map(item => `<option value="${item.cable_id}">${esc(item.nombre || `Cable #${item.cable_id}`)}</option>`).join('') || `<option disabled selected>${mensajeVacio}</option>`}</select>
      <div class="pop-paper-picker-actions"><button type="button" data-cable-cancel>Cancelar</button><button type="button" class="is-dark" data-cable-add ${candidatos.length ? '' : 'disabled style="opacity:0.5;cursor:not-allowed;"'}>Añadir</button></div>`;
    modal.querySelector('.pop-paper-shell').appendChild(selector);
    selector.querySelector('[data-cable-cancel]').onclick = () => selector.remove();
    selector.querySelector('[data-cable-add]').onclick = async () => {
      const id = Number(selector.querySelector('[data-cable-id]').value);
      const item = candidatos.find(candidate => Number(candidate.cable_id) === id);
      if (!item) return;
      selector.remove();
      try {
        if (item.accion === 'asignar_extremo') {
          const extremo = String(item.extremo || 'A').toUpperCase();
          const props = {};
          props[`lado_${extremo}`] = lado;
          props[`extremo_${extremo}_id`] = current.id;
          await actualizarCable(id, extremo === 'A'
            ? { extremo_A_id: current.id, propiedades_instancia: props }
            : { extremo_B_id: current.id, propiedades_instancia: props });
          if (cablePositions) {
            delete cablePositions[id];
            delete cablePositions[String(id)];
            delete cablePositions[`${id}_entrada`];
            delete cablePositions[`${id}_salida`];
            guardarEstadoCaja();
          }
        } else await dividirCable(id, item, lado);
        nodeCache.delete(current.id);
        await cargarNodo();
        mostrarAviso(`Cable real agregado como ${lado}.`, 'success');
      } catch (error) { mostrarAviso(error.message, 'error'); }
    };
  }
  function mostrarSelectorEquipo() {
    const catalogos = ['olt', 'odf', 'switches', 'splitter'];
    const selector = document.createElement('div');
    selector.className = 'pop-paper-splitter-picker pop-paper-equipment-picker';
    const opciones = catalogos.flatMap(categoria => (catalogTypes[categoria] || []).map(tipo =>
      `<option value="${tipo.id}" data-categoria="${categoria}">${esc(tipo.nombre_id || tipo.nombre || categoria.toUpperCase())}</option>`)).join('');
    selector.innerHTML = `<b>Agregar equipo al POP</b><label>Tipo de objeto</label>
      <select data-equipment-type>${opciones || '<option disabled>(cree primero tipos OLT, ODF o Switches)</option>'}</select>
      <div class="pop-paper-picker-actions"><button type="button" data-equipment-cancel>Cancelar</button><button type="button" class="is-dark" data-equipment-add>Añadir</button></div>`;
    modal.querySelector('.pop-paper-shell').appendChild(selector);
    selector.querySelector('[data-equipment-cancel]').onclick = () => selector.remove();
    selector.querySelector('[data-equipment-add]').onclick = async () => {
      const option = selector.querySelector('[data-equipment-type] option:checked');
      if (!option || option.disabled) return;
      try {
        const response = await fetch(apiUrl(`/api/elementos/${current.id}/dispositivos`), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tipo: option.dataset.categoria === 'switches' ? 'switch' : option.dataset.categoria,
            tipo_id: Number(option.value),
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail || 'No se pudo agregar el equipo.');
        selector.remove(); await cargarNodo(); mostrarAviso('Equipo agregado a la matriz y al rack.', 'success');
      } catch (error) { mostrarAviso(error.message, 'error'); }
    };
  }
  function divisionTipo(tipo) {
    const props = tipo && tipo.propiedades || {};
    return props.relacion_division || props.division || (props.entradas && props.salidas ? `${props.entradas}x${props.salidas}` : '');
  }
  function mostrarAviso(message, type) {
    if (window.FTTHTipos && window.FTTHTipos.showToast) window.FTTHTipos.showToast(message, type || 'info');
  }
  async function cargarNodo() {
    const catalogosPromise = obtenerCatalogos();
    const [response, cats] = await Promise.all([
      fetch(apiUrl(`/api/elementos/${current.id}/nodo`), { cache: 'no-store' }),
      catalogosPromise
    ]);
    if (!response.ok) throw new Error('No se pudo cargar el diagrama del nodo.');
    const data = await response.json();
    nodeData = data;
    if (current && current.id) nodeCache.set(current.id, data);
    adoptarLienzoServidor(nodeData);
    splitterTypes = cats.splitter || [];
    catalogTypes = cats || {};
    render();
    sincronizarLuzGlobal();
    setTimeout(centrarLienzo, 60);
  }
  function sincronizarLuzGlobal() {
    if (!nodeData) return;
    const luz = window.FTTHLuzGlobal && window.FTTHLuzGlobal.getEstado();
    if (!luz || !luz.activa) {
      lampOn = false;
      torchDirection = null;
      activeTorchKeys = new Set();
      activeTorchTrace = null;
      if (modal) {
        modal.classList.remove('torchlock', 'torching-left', 'torching-right');
        modal.querySelectorAll('[data-action="lamp"]').forEach(b => b.classList.remove('is-on'));
        modal.querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]').forEach(b => b.classList.remove('is-active'));
      }
      dibujarConexiones();
      return;
    }

    torchDirection = luz.direccion || 'right';
    lampOn = true;

    const cableIdsLuz = new Set((luz.cableIds || []).map(Number).filter(Number.isFinite));
    const hilos = nodeData.hilos || [];
    const empalmes = nodeData.empalmes || [];
    const puertos = nodeData.puertos || [];

    activeTorchKeys = new Set(luz.connKeys || []);
    const litFibersSet = new Set((luz.litFibers || []).map(Number));
    const litPortsSet = new Set((luz.litPorts || []).map(Number));
    if (luz.fibraId) litFibersSet.add(Number(luz.fibraId));
    if (luz.puertoId) litPortsSet.add(Number(luz.puertoId));

    // Selección del hilo EXACTO en este nodo
    let hiloSeleccionado = null;
    if (luz.fibraId && hilos.some(h => Number(h.fibra_id || h.id) === Number(luz.fibraId))) {
      hiloSeleccionado = hilos.find(h => Number(h.fibra_id || h.id) === Number(luz.fibraId)) || null;
    }
    if (!hiloSeleccionado && litFibersSet.size > 0) {
      hiloSeleccionado = hilos.find(h => litFibersSet.has(Number(h.fibra_id || h.id))) || null;
    }
    if (!hiloSeleccionado && Array.isArray(luz.hilosIluminados) && luz.hilosIluminados.length) {
      for (const hi of luz.hilosIluminados) {
        const found = hilos.find(h => Number(h.cable_id) === Number(hi.cableId) && numeroHiloEnCable(h) === Number(hi.hiloNum));
        if (found) { hiloSeleccionado = found; break; }
      }
    }
    if (!hiloSeleccionado && luz.cableId && luz.hiloNum) {
      hiloSeleccionado = hilos.find(h => Number(h.cable_id) === Number(luz.cableId)
        && numeroHiloEnCable(h) === Number(luz.hiloNum)) || null;
    }
    if (!hiloSeleccionado) {
      const re = /\bhilo\s+(\d+)\b/i;
      const m = re.exec(String(luz.origen || ''));
      if (m) {
        const n = Number(m[1]);
        const cands = hilos.filter(h => cableIdsLuz.has(Number(h.cable_id)) && numeroHiloEnCable(h) === n);
        if (cands.length === 1) hiloSeleccionado = cands[0];
      }
    }

    // Trazado local para propagar la luz a través de splitters y empalmes locales
    const todosHilosCoincidentes = new Set();
    if (hiloSeleccionado) todosHilosCoincidentes.add(hiloSeleccionado);
    hilos.forEach(h => {
      const fid = Number(h.fibra_id || h.id);
      if (litFibersSet.has(fid)) todosHilosCoincidentes.add(h);
      if (Array.isArray(luz.hilosIluminados)) {
        if (luz.hilosIluminados.some(hi => Number(hi.cableId) === Number(h.cable_id) && Number(hi.hiloNum) === numeroHiloEnCable(h))) {
          todosHilosCoincidentes.add(h);
        }
      }
    });

    todosHilosCoincidentes.forEach(h => {
      const selFid = Number(h.fibra_id || h.id);
      litFibersSet.add(selFid);
      const localTrace = trazarRutaOptica(null, torchDirection, selFid);
      if (localTrace) {
        (localTrace.litFibers || []).forEach(f => litFibersSet.add(Number(f)));
        (localTrace.litPorts || []).forEach(p => litPortsSet.add(Number(p)));
        (localTrace.connKeys || []).forEach(k => activeTorchKeys.add(k));
      }
    });

    // Agregar a activeTorchKeys todos los empalmes locales cuyos extremos estén iluminados
    empalmes.forEach(emp => {
      const k = `emp_${emp.id || (emp.fibra_a_id + '_' + (emp.puerto_id || emp.fibra_b_id))}`;
      const fA = emp.fibra_a_id > 0 ? Number(emp.fibra_a_id) : null;
      const fB = emp.fibra_b_id > 0 ? Number(emp.fibra_b_id) : null;
      const pOrig = emp.puerto_origen_id || (emp.propiedades && emp.propiedades.puerto_origen_id) || (emp.fibra_a_id < 0 ? -Number(emp.fibra_a_id) : null);
      const pDest = emp.puerto_id || emp.puerto_destino_id || (emp.propiedades && emp.propiedades.puerto_destino_id) || null;

      const aLit = (fA && litFibersSet.has(fA)) || (pOrig && litPortsSet.has(Number(pOrig)));
      const bLit = (fB && litFibersSet.has(fB)) || (pDest && litPortsSet.has(Number(pDest)));

      if (aLit || bLit || (luz.connKeys && (luz.connKeys.includes(k) || luz.connKeys.includes(`emp_${emp.id}`)))) {
        activeTorchKeys.add(k);
        if (fA) litFibersSet.add(fA);
        if (fB) litFibersSet.add(fB);
        if (pOrig) litPortsSet.add(Number(pOrig));
        if (pDest) litPortsSet.add(Number(pDest));
      }
    });

    activeTorchTrace = {
      direccion: torchDirection,
      litFibers: Array.from(litFibersSet),
      litPorts: Array.from(litPortsSet),
      connKeys: activeTorchKeys,
      cableIds: Array.from(new Set([...(luz.cableIds || []), ...(nodeData.cables || []).map(c => Number(c.id))])),
      nodosIds: luz.nodosIds || [],
      items: luz.items || [],
      origen: luz.origen || (hiloSeleccionado ? `${hiloSeleccionado.cable || 'Cable'} · Hilo ${numeroHiloEnCable(hiloSeleccionado)}` : 'Traza óptica'),
      potencia: luz.potencia
    };

    if (modal) {
      modal.classList.add('torchlock');
      modal.classList.toggle('torching-left', torchDirection === 'left');
      modal.classList.toggle('torching-right', torchDirection === 'right');
      modal.querySelectorAll('[data-action="lamp"]').forEach(b => b.classList.add('is-on'));
      modal.querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]').forEach(b => {
        b.classList.toggle('is-active', b.dataset.tool === `torch-${torchDirection}`);
      });
    }

    dibujarConexiones();
  }

  function setZoom(value, anchorClientPoint) {
    const oldZoom = zoom || 1;
    const newZoom = Math.min(2.5, Math.max(0.25, value));
    if (Math.abs(newZoom - oldZoom) < 0.001) return;

    const scrollContainer = modal && modal.querySelector('#pop-paper-dyn');
    if (!scrollContainer) {
      zoom = newZoom;
      applyZoom();
      dibujarConexiones();
      guardarEstadoCaja();
      return;
    }

    const cRect = scrollContainer.getBoundingClientRect();
    // Punto de anclaje relativo al contenedor (por defecto el centro de la pantalla visible)
    const anchorX = anchorClientPoint && anchorClientPoint.clientX != null
      ? (anchorClientPoint.clientX - cRect.left)
      : (cRect.width / 2);
    const anchorY = anchorClientPoint && anchorClientPoint.clientY != null
      ? (anchorClientPoint.clientY - cRect.top)
      : (cRect.height / 2);

    // Coordenada en espacio lógico antes del zoom
    const worldX = (scrollContainer.scrollLeft + anchorX) / oldZoom;
    const worldY = (scrollContainer.scrollTop + anchorY) / oldZoom;

    zoom = newZoom;
    applyZoom();

    // Ajustar scroll para que worldX, worldY se mantenga exactamente bajo anchorX, anchorY
    scrollContainer.scrollLeft = Math.max(0, (worldX * newZoom) - anchorX);
    scrollContainer.scrollTop = Math.max(0, (worldY * newZoom) - anchorY);

    dibujarConexiones();
    guardarEstadoCaja();
  }
  function trazarRutaOptica(targetEl, dir, explicitFid = null, explicitPid = null) {
    if (!nodeData) return null;
    if (!targetEl && !explicitFid && !explicitPid) return null;
    const hilos = nodeData.hilos || [];
    const puertos = nodeData.puertos || [];
    const cables = nodeData.cables || [];
    const dispositivos = nodeData.dispositivos || [];
    const empalmes = nodeData.empalmes || [];

    const hiloMap = new Map(hilos.map(h => [Number(h.fibra_id || h.id), h]));
    const puertoMap = new Map(puertos.map(p => [Number(p.id), p]));
    const cableMap = new Map(cables.map(c => [Number(c.id), c]));
    const devMap = new Map(dispositivos.map(d => [Number(d.id), d]));

    let startFid = explicitFid ? Number(explicitFid) : null;
    let startPid = explicitPid ? Number(explicitPid) : null;
    let startConnKey = null;

    // A. Si se pulsó una línea de fusión/conexión SVG (o su franja de impacto)
    const pathEl = targetEl ? ((targetEl.closest && targetEl.closest('path[data-conn-key]')) || (targetEl.getAttribute && targetEl.getAttribute('data-conn-key') ? targetEl : null)) : null;
    if (pathEl) {
      startConnKey = pathEl.getAttribute('data-conn-key');
    }

    // B. Si se pulsó un punto de control / handle de la línea
    if (!startFid && !startPid && !startConnKey && targetEl.closest) {
      const hWrap = targetEl.closest('.conn-handle-wrap');
      if (hWrap && hWrap.dataset && hWrap.dataset.key) {
        startConnKey = hWrap.dataset.key;
      }
    }

    // C. Si se pulsó un puerto, conector o cualquier punto de la fila del cable/equipo
    if (!startFid && !startPid) {
      const portEl = (targetEl.matches && targetEl.matches('[data-port-type]'))
        ? targetEl
        : (targetEl.querySelector && targetEl.querySelector('[data-port-type]'))
        || (targetEl.closest && targetEl.closest('[data-port-type]'))
        || (targetEl.parentElement && targetEl.parentElement.querySelector && targetEl.parentElement.querySelector('[data-port-type]'));

      if (portEl && portEl.dataset) {
        if (portEl.dataset.portType === 'cable' && portEl.dataset.fibraId) {
          startFid = Number(portEl.dataset.fibraId);
        } else if (portEl.dataset.portType === 'device' && portEl.dataset.portId) {
          startPid = Number(portEl.dataset.portId);
        }
      }
    }

    // D. Si se pulsó en la fila del cable o del dispositivo directamente
    if (!startFid && !startPid && targetEl.closest) {
      const row = targetEl.closest('.pop-paper-cable-row, .pop-paper-row');
      if (row) {
        const pCable = row.querySelector('[data-port-type="cable"]');
        if (pCable && pCable.dataset && pCable.dataset.fibraId) startFid = Number(pCable.dataset.fibraId);
        const pDev = row.querySelector('[data-port-type="device"]');
        if (pDev && pDev.dataset && pDev.dataset.portId) startPid = Number(pDev.dataset.portId);
      }
    }

    if (!startFid && !startPid && !startConnKey) return null;

    const cableIds = new Set();
    const connKeys = new Set();
    const litFibers = new Set();
    const litPorts = new Set();
    const steps = [];
    let color = '#22c55e';
    let potencia = null;
    let originLabel = '';

    const visitedFids = new Set();
    const visitedPids = new Set();
    const queue = [];

    const isLeft = (dir === 'left' || dir === 'L');

    // Inicializar según lo seleccionado exactamente por el usuario
    if (startConnKey) {
      connKeys.add(startConnKey);
      const empId = startConnKey.startsWith('emp_') ? Number(startConnKey.replace('emp_', '')) : null;
      const emp = empalmes.find(e => e.id === empId || `emp_${e.id}` === startConnKey);
      if (emp) {
        if (emp.fibra_a_id > 0) litFibers.add(emp.fibra_a_id);
        if (emp.fibra_b_id > 0) litFibers.add(emp.fibra_b_id);
        if (emp.puerto_id) litPorts.add(emp.puerto_id);
        const pO = emp.puerto_origen_id || (emp.fibra_a_id < 0 ? -emp.fibra_a_id : null);
        if (pO) litPorts.add(pO);

        originLabel = (emp.tipo === 'jumper' ? 'Jumper óptico' : 'Fusión óptica') + (isLeft ? ' (hacia origen)' : ' (hacia clientes)');

        // Propagar ÚNICAMENTE en la dirección elegida
        if (isLeft) {
          if (emp.fibra_a_id > 0) {
            visitedFids.add(emp.fibra_a_id);
            queue.push({ kind: 'fiber', id: emp.fibra_a_id, dir: 'left', fromConn: true });
          } else if (pO) {
            visitedPids.add(pO);
            queue.push({ kind: 'port', id: pO, dir: 'left', fromConn: true });
          }
        } else {
          if (emp.fibra_b_id > 0) {
            visitedFids.add(emp.fibra_b_id);
            queue.push({ kind: 'fiber', id: emp.fibra_b_id, dir: 'right', fromConn: true });
          } else if (emp.puerto_id) {
            visitedPids.add(emp.puerto_id);
            queue.push({ kind: 'port', id: emp.puerto_id, dir: 'right', fromConn: true });
          }
        }
      }
    }
    if (startFid && !visitedFids.has(startFid)) {
      litFibers.add(startFid);
      visitedFids.add(startFid);
      queue.push({ kind: 'fiber', id: startFid, isStart: true, dir: isLeft ? 'left' : 'right' });
    }
    if (startPid && !visitedPids.has(startPid)) {
      litPorts.add(startPid);
      visitedPids.add(startPid);
      queue.push({ kind: 'port', id: startPid, isStart: true, dir: isLeft ? 'left' : 'right' });
    }

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.kind === 'fiber') {
        litFibers.add(cur.id);
        const h = hiloMap.get(cur.id);
        if (h) {
          const cId = Number(h.cable_id || (h.cable && h.cable.id));
          if (cId) cableIds.add(cId);
          // Si el hilo trae trazabilidad de la red externa (multisalto, ej. hacia el armario):
          if (h.trazabilidad && Array.isArray(h.trazabilidad.cable_ids)) {
            h.trazabilidad.cable_ids.forEach(cid => { if (Number(cid)) cableIds.add(Number(cid)); });
          }
          const c = cableMap.get(cId);
          const cNom = c ? (c.nombre || `Cable #${cId}`) : (h.cable || `Cable #${cId}`);
          if (h.potencia_dbm != null && potencia == null) potencia = h.potencia_dbm;
          if (h.color_hex) color = h.color_hex;
          const hNum = h.hilo_global_no || h.fibra_id || cur.id;
          const hColor = h.color || '';
          const stepDesc = `${cNom} · Hilo ${hNum}${hColor ? ` (${hColor})` : ''}`;
          if (!originLabel) originLabel = stepDesc;
          steps.push(stepDesc);

          const hLado = String(h.lado || (c && c.lado) || 'entrada').toLowerCase();
          const isEntrada = (hLado !== 'salida');

          if (cur.dir === 'left') {
            if (cur.isStart && isEntrada) {
              // Hacia origen en cable de entrada: viaja fuera de la caja al Armario HUB
              steps.push(`${cNom} · Hilo ${hNum} ➔ Hacia Armario HUB (Origen)`);
            } else {
              // Propagar aguas arriba (hacia origen)
              empalmes.forEach(emp => {
                const k = `emp_${emp.id || (emp.fibra_a_id + '_' + (emp.puerto_id || emp.fibra_b_id))}`;
                const fA = emp.fibra_a_id > 0 ? Number(emp.fibra_a_id) : null;
                const fB = emp.fibra_b_id > 0 ? Number(emp.fibra_b_id) : null;
                const pOrig = emp.puerto_origen_id || (emp.propiedades && emp.propiedades.puerto_origen_id) || (emp.fibra_a_id < 0 ? -Number(emp.fibra_a_id) : null);
                const pDest = emp.puerto_id || emp.puerto_destino_id || (emp.propiedades && emp.propiedades.puerto_destino_id) || null;

                if (fB === cur.id) {
                  connKeys.add(k);
                  if (fA && !visitedFids.has(fA)) {
                    visitedFids.add(fA);
                    queue.push({ kind: 'fiber', id: fA, dir: 'left' });
                  } else if (pOrig && !visitedPids.has(pOrig)) {
                    visitedPids.add(pOrig);
                    queue.push({ kind: 'port', id: pOrig, dir: 'left' });
                  }
                } else if (fA === cur.id && !isEntrada) {
                  connKeys.add(k);
                  if (fB && !visitedFids.has(fB)) {
                    visitedFids.add(fB);
                    queue.push({ kind: 'fiber', id: fB, dir: 'left' });
                  } else if (pDest && !visitedPids.has(pDest)) {
                    visitedPids.add(pDest);
                    queue.push({ kind: 'port', id: pDest, dir: 'left' });
                  }
                }
              });
            }
          } else {
            // cur.dir === 'right' (hacia clientes)
            if (cur.isStart && !isEntrada) {
              // Hacia clientes en cable de salida: viaja fuera hacia abonados
              steps.push(`${cNom} · Hilo ${hNum} ➔ Hacia Clientes (Distribución)`);
            } else {
              // Propagar aguas abajo (hacia clientes)
              empalmes.forEach(emp => {
                const k = `emp_${emp.id || (emp.fibra_a_id + '_' + (emp.puerto_id || emp.fibra_b_id))}`;
                const fA = emp.fibra_a_id > 0 ? Number(emp.fibra_a_id) : null;
                const fB = emp.fibra_b_id > 0 ? Number(emp.fibra_b_id) : null;
                const pOrig = emp.puerto_origen_id || (emp.propiedades && emp.propiedades.puerto_origen_id) || (emp.fibra_a_id < 0 ? -Number(emp.fibra_a_id) : null);
                const pDest = emp.puerto_id || emp.puerto_destino_id || (emp.propiedades && emp.propiedades.puerto_destino_id) || null;

                if (fA === cur.id) {
                  connKeys.add(k);
                  if (pDest && !visitedPids.has(pDest)) {
                    visitedPids.add(pDest);
                    queue.push({ kind: 'port', id: pDest, dir: 'right' });
                  } else if (fB && !visitedFids.has(fB)) {
                    visitedFids.add(fB);
                    queue.push({ kind: 'fiber', id: fB, dir: 'right' });
                  }
                } else if (fB === cur.id && isEntrada) {
                  connKeys.add(k);
                  if (pOrig && !visitedPids.has(pOrig)) {
                    visitedPids.add(pOrig);
                    queue.push({ kind: 'port', id: pOrig, dir: 'right' });
                  } else if (fA && !visitedFids.has(fA)) {
                    visitedFids.add(fA);
                    queue.push({ kind: 'fiber', id: fA, dir: 'right' });
                  }
                }
              });
            }
          }
        }
      } else if (cur.kind === 'port') {
        litPorts.add(cur.id);
        const p = puertoMap.get(cur.id);
        if (p) {
          if (p.trazabilidad && Array.isArray(p.trazabilidad.cable_ids)) {
            p.trazabilidad.cable_ids.forEach(cid => { if (Number(cid)) cableIds.add(Number(cid)); });
          }
          const d = devMap.get(Number(p.dispositivo_id));
          const dNom = d ? (d.serie || d.nombre || d.tipo_nombre || `Equipo #${d.id}`) : 'Equipo';
          const pEtq = p.etiqueta || `${p.direccion || ''}-${p.puerto_no || ''}`;
          const stepDesc = `${dNom} · Puerto ${pEtq}`;
          if (!originLabel) originLabel = stepDesc;
          steps.push(stepDesc);
          if (p.potencia_dbm != null && potencia == null) potencia = p.potencia_dbm;

          const pDir = String(p.direccion || '').toUpperCase();
          const dTipo = String(d ? (d.tipo || d.tipo_nombre) : '').toLowerCase();
          const esDivisor = dTipo.includes('splitter') || dTipo.includes('1x') || dTipo.includes('2x');

          if (cur.dir === 'left') {
            if (esDivisor && pDir === 'OUT') {
              // De OUT retrocede a IN del mismo divisor
              const inP = puertos.find(inp => inp.dispositivo_id === p.dispositivo_id && String(inp.direccion || '').toUpperCase() === 'IN');
              if (inP) {
                litPorts.add(inP.id);
                if (!visitedPids.has(inP.id)) {
                  visitedPids.add(inP.id);
                  queue.push({ kind: 'port', id: inP.id, dir: 'left' });
                }
              }
            } else {
              // Puerto IN o puerto genérico: buscar empalmes aguas arriba
              empalmes.forEach(emp => {
                const k = `emp_${emp.id || (emp.fibra_a_id + '_' + (emp.puerto_id || emp.fibra_b_id))}`;
                const fA = emp.fibra_a_id > 0 ? Number(emp.fibra_a_id) : null;
                const fB = emp.fibra_b_id > 0 ? Number(emp.fibra_b_id) : null;
                const pOrig = emp.puerto_origen_id || (emp.propiedades && emp.propiedades.puerto_origen_id) || (emp.fibra_a_id < 0 ? -Number(emp.fibra_a_id) : null);
                const pDest = emp.puerto_id || emp.puerto_destino_id || (emp.propiedades && emp.propiedades.puerto_destino_id) || null;

                if (pDest === cur.id) {
                  connKeys.add(k);
                  if (fA && !visitedFids.has(fA)) {
                    visitedFids.add(fA);
                    queue.push({ kind: 'fiber', id: fA, dir: 'left' });
                  } else if (pOrig && !visitedPids.has(pOrig)) {
                    visitedPids.add(pOrig);
                    queue.push({ kind: 'port', id: pOrig, dir: 'left' });
                  }
                } else if (pOrig === cur.id) {
                  connKeys.add(k);
                  if (fB && !visitedFids.has(fB)) {
                    visitedFids.add(fB);
                    queue.push({ kind: 'fiber', id: fB, dir: 'left' });
                  } else if (pDest && !visitedPids.has(pDest)) {
                    visitedPids.add(pDest);
                    queue.push({ kind: 'port', id: pDest, dir: 'left' });
                  }
                }
              });
            }
          } else {
            // cur.dir === 'right' (hacia clientes)
            if (esDivisor && pDir === 'IN') {
              // Entra por IN: se propaga a TODAS las salidas OUT del divisor
              puertos.forEach(outP => {
                if (outP.dispositivo_id === p.dispositivo_id && String(outP.direccion || '').toUpperCase() === 'OUT') {
                  litPorts.add(outP.id);
                  if (!visitedPids.has(outP.id)) {
                    visitedPids.add(outP.id);
                    queue.push({ kind: 'port', id: outP.id, dir: 'right' });
                  }
                }
              });
            } else {
              // Puerto OUT o puerto genérico: buscar empalmes aguas abajo
              empalmes.forEach(emp => {
                const k = `emp_${emp.id || (emp.fibra_a_id + '_' + (emp.puerto_id || emp.fibra_b_id))}`;
                const fA = emp.fibra_a_id > 0 ? Number(emp.fibra_a_id) : null;
                const fB = emp.fibra_b_id > 0 ? Number(emp.fibra_b_id) : null;
                const pOrig = emp.puerto_origen_id || (emp.propiedades && emp.propiedades.puerto_origen_id) || (emp.fibra_a_id < 0 ? -Number(emp.fibra_a_id) : null);
                const pDest = emp.puerto_id || emp.puerto_destino_id || (emp.propiedades && emp.propiedades.puerto_destino_id) || null;

                if (pOrig === cur.id) {
                  connKeys.add(k);
                  if (pDest && !visitedPids.has(pDest)) {
                    visitedPids.add(pDest);
                    queue.push({ kind: 'port', id: pDest, dir: 'right' });
                  } else if (fB && !visitedFids.has(fB)) {
                    visitedFids.add(fB);
                    queue.push({ kind: 'fiber', id: fB, dir: 'right' });
                  }
                } else if (pDest === cur.id) {
                  connKeys.add(k);
                  if (pOrig && !visitedPids.has(pOrig)) {
                    visitedPids.add(pOrig);
                    queue.push({ kind: 'port', id: pOrig, dir: 'right' });
                  } else if (fA && !visitedFids.has(fA)) {
                    visitedFids.add(fA);
                    queue.push({ kind: 'fiber', id: fA, dir: 'right' });
                  }
                }
              });
            }
          }
        }
      }
    }

    // Hilo exacto donde se puso la linterna (lo usan el armario y el reingreso a la caja)
    const hIni = startFid ? hiloMap.get(Number(startFid)) : null;
    const cableIni = hIni ? Number(hIni.cable_id || (hIni.cable && hIni.cable.id)) : null;
    const hiloNumIni = hIni ? numeroHiloEnCable(hIni) : null;
    if (hIni) {
      const tia = EIA598_BUFFERS[((hiloNumIni || 1) - 1) % 12];
      color = hIni.color_hex || (tia && tia.hex) || color;
    }
    const startEmpId = (startConnKey && startConnKey.startsWith('emp_')) ? Number(startConnKey.replace('emp_', '')) : null;
    return {
      direccion: dir,
      origen: originLabel || (startConnKey ? 'Fusión óptica' : 'Hilo óptico'),
      color,
      potencia,
      cableIds: Array.from(cableIds),
      connKeys,
      litFibers: Array.from(litFibers),
      litPorts: Array.from(litPorts),
      items: steps,
      fibraId: startFid ? Number(startFid) : null,
      puertoId: startPid ? Number(startPid) : null,
      empalmeId: Number.isFinite(startEmpId) && startEmpId > 0 ? startEmpId : null,
      cableId: cableIni,
      hiloNum: hiloNumIni,
      fuente: 'caja'
    };
  }
  /** Posición 1..N del hilo dentro de su cable (igual que «Hilo N» del armario). */
  function numeroHiloEnCable(h) {
    if (!h) return null;
    const n = Number(h.hilo_global_no || h.global || 0);
    if (n) return n;
    const cId = Number(h.cable_id);
    const lista = (nodeData && nodeData.hilos || []).filter(x => Number(x.cable_id) === cId)
      .sort((a, b) => Number(a.fibra_id || a.id) - Number(b.fibra_id || b.id));
    const idx = lista.findIndex(x => Number(x.fibra_id || x.id) === Number(h.fibra_id || h.id));
    return idx >= 0 ? idx + 1 : null;
  }

  /* Paso de luz con sentido real (anclado en la OLT): el servidor decide qué hilos,
     puertos, fusiones y cables se iluminan hacia la izquierda (origen) o derecha
     (clientes). Reemplaza el cálculo local, que no conoce la red completa. */
  function consultarContinuidadExterna(trace) {
    if (!trace) return;
    const emp = trace.empalmeId;
    if (!trace.fibraId && !trace.puertoId && !emp) return;
    const seq = ++currentTorchSeq;
    const q = new URLSearchParams({ direccion: trace.direccion === 'L' ? 'left' : trace.direccion });
    if (emp) q.set('empalme_id', emp);
    else if (trace.fibraId) q.set('fibra_id', trace.fibraId);
    else q.set('puerto_id', trace.puertoId);
    fetch(apiUrl('/api/traza-luz?' + q.toString()))
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (!data || seq !== currentTorchSeq) return;
        const stActual = window.FTTHLuzGlobal ? window.FTTHLuzGlobal.getEstado() : null;
        if (!stActual || !stActual.activa) return;

        trace.litFibers = data.fibras_ids || [];
        trace.litPorts = data.puertos_ids || [];
        trace.connKeys = new Set((data.empalmes_ids || []).map(id => 'emp_' + id));
        trace.cableIds = data.cable_ids || [];
        trace.nodosIds = data.nodos_ids || [];
        trace.hilosIluminados = data.hilos_iluminados || [];
        if (data.pasos && data.pasos.length) trace.items = data.pasos;
        if (!trace.fibraId && data.fibras_ids && data.fibras_ids.length) {
          trace.fibraId = data.fibras_ids[0];
        }
        if (trace.cableId == null && data.hilos_iluminados && data.hilos_iluminados.length) {
          const primerHilo = data.hilos_iluminados[0];
          trace.cableId = primerHilo.cable_id || primerHilo.cableId;
          trace.hiloNum = primerHilo.hilo_num || primerHilo.hiloNum;
        }
        if (data.inciertos && data.inciertos.length) mostrarAviso('Sentido incierto en ' + data.inciertos.length + ' conexión(es): marca el cable como entrada/salida para fijar la dirección de la luz.', 'info');
        activeTorchKeys = trace.connKeys;
        if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.activar(trace);
        dibujarConexiones();
      })
      .catch(() => {});
  }

  function dibujarConexiones() {
    const world = modal && modal.querySelector('#pop-paper-world');
    const svg = world && world.querySelector('.pop-paper-connections');
    if (!world || !svg) return;
    svg.innerHTML = '';
    const worldRect = world.getBoundingClientRect();
    const scale = zoom || 1;
    const punto = element => {
      const rect = element.getBoundingClientRect();
      return {
        x: (rect.left - worldRect.left + rect.width / 2) / scale,
        y: (rect.top - worldRect.top + rect.height / 2) / scale,
      };
    };
// ---------- LÓGICA DE LÍNEAS ORTOGONALES Y WAYPOINTS (Cajas y Mangas) ----------
    if (!svg.__routes) svg.__routes = {};
    const routesMap = svg.__routes;
    /* Une a→b con tramos a 90°. `oa`/`ob` = orientación con la que hay que salir
       de a / entrar en b ('h' horizontal · 'v' vertical). */
    const tramoOrtogonal = (a, oa, b, ob) => {
      const sale = oa || 'h', entra = ob || 'h';
      if (Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) return [{ x: b.x, y: b.y }];
      if (sale === 'h' && entra === 'v') return [{ x: b.x, y: a.y }, { x: b.x, y: b.y }];
      if (sale === 'v' && entra === 'h') return [{ x: a.x, y: b.y }, { x: b.x, y: b.y }];
      if (sale === 'h') {
        const mx = (a.x + b.x) / 2;
        return [{ x: mx, y: a.y }, { x: mx, y: b.y }, { x: b.x, y: b.y }];
      }
      const my = (a.y + b.y) / 2;
      return [{ x: a.x, y: my }, { x: b.x, y: my }, { x: b.x, y: b.y }];
    };
    /* Deja el trazo limpio: quita puntos repetidos, colineales y los «picos» de ida
       y vuelta que dejan las anclas cuando la geometría cambia. No altera la forma. */
    const limpiarTrazado = (pts, iv) => {
      const salida = [{ x: pts[0].x, y: pts[0].y }];
      const ivSalida = iv ? [] : null;
      for (let k = 1; k < pts.length; k++) {
        salida.push({ x: pts[k].x, y: pts[k].y });
        if (ivSalida) ivSalida.push(iv[k - 1]);
        while (salida.length >= 3) {
          const c = salida[salida.length - 1], b = salida[salida.length - 2], a = salida[salida.length - 3];
          const mismaRecta = (Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5)
                          || (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5);
          if (!mismaRecta) break;
          salida.splice(salida.length - 2, 1);
          if (ivSalida) ivSalida.splice(ivSalida.length - 2, 1);
        }
      }
      return iv ? { pts: salida, iv: ivSalida } : salida;
    };
    /* Arma la polilínea respetando la orientación de cada punto: el trazo pasa por
       donde estaba la línea y nunca «cae» en vertical sobre un aparato. `iv` dice,
       para cada tramo de `pts`, delante de qué punto interior se inserta uno nuevo. */
    const expandCajaRoute = (p1, interior, p2) => {
      const A = [{ x: p1.x, y: p1.y, o: 'h' }, ...interior, { x: p2.x, y: p2.y, o: 'h' }];
      const pts = [{ x: A[0].x, y: A[0].y }], iv = [];
      for (let k = 0; k < A.length - 1; k++) {
        const a = pts[pts.length - 1];
        const b = A[k + 1];
        tramoOrtogonal(a, A[k].o, b, b.o).forEach(punto => {
          pts.push({ x: punto.x, y: punto.y });
          iv.push(k);
        });
      }
      return limpiarTrazado(pts, iv);
    };
    /* Convierte cada codo del trazo en un punto interno (los del usuario se
       conservan). Así cualquier codo se puede agarrar sin descuadrar la forma. */
    const materializarCodos = (key) => {
      const r = routesMap[key];
      if (!r || !r.pts || r.pts.length < 3) return;
      const lista = connectionWaypoints[key] || [];
      const nueva = [];
      r.pts.slice(1, -1).forEach((p, i) => {
        const previo = lista.find(w => Math.abs(w.x - p.x) < 1 && Math.abs(w.y - p.y) < 1);
        nueva.push(previo ? { ...previo }
          : { x: p.x, y: p.y, o: Math.abs(p.y - r.pts[i + 2].y) < 0.5 ? 'h' : 'v', auto: true });
      });
      if (nueva.length) connectionWaypoints[key] = nueva;
    };
    const addCajaWaypointAt = (key, wx, wy) => {
      const r = routesMap[key];
      if (!r) return -1;
      materializarCodos(key);
      const pts = r.pts;
      let best = -1, bd = 1e9, bp = null;
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s], b = pts[s + 1], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
        if (L2 < 0.25) continue;
        const tt = Math.max(0, Math.min(1, ((wx - a.x) * dx + (wy - a.y) * dy) / L2));
        const px = a.x + tt * dx, py = a.y + tt * dy, d = Math.hypot(wx - px, wy - py);
        if (d < bd) { bd = d; best = s; bp = { x: px, y: py }; }
      }
      if (best < 0) return -1;
      const a = pts[best], b = pts[best + 1], o = Math.abs(a.y - b.y) < 0.5 ? 'h' : 'v';
      const clamp = (v, p, q) => Math.max(Math.min(p, q), Math.min(Math.max(p, q), v));
      const W = o === 'h'
        ? { x: clamp(Math.round(bp.x), Math.min(a.x, b.x), Math.max(a.x, b.x)), y: a.y, o }
        : { x: a.x, y: clamp(Math.round(bp.y), Math.min(a.y, b.y), Math.max(a.y, b.y)), o };
      let interior = connectionWaypoints[key];
      if (!interior || !interior.length) {
        // Los codos que ya tenía la línea se congelan como anclas invisibles: añadir
        // un punto de control NO cambia la forma del trazo.
        interior = pts.slice(1, -1).map((p, k) => {
          const n = pts[k + 2];
          return { x: p.x, y: p.y, o: Math.abs(p.y - n.y) < 0.5 ? 'h' : 'v', auto: true };
        });
        connectionWaypoints[key] = interior;
      }
      /* Si el clic cayó ENCIMA de un codo existente, se agarra ESE codo (y pasa a ser
         un punto del usuario): el codo se mueve y no se duplica nada. */
      const TOL = 10;
      let cerca = -1, distancia = TOL;
      interior.forEach((w, i) => {
        const d = Math.hypot(w.x - wx, w.y - wy);
        if (d <= distancia) { distancia = d; cerca = i; }
      });
      if (cerca >= 0) {
        if (interior[cerca].auto) interior[cerca] = { ...interior[cerca], auto: false };
        return cerca;
      }
      const indice = r.iv[best];
      interior.splice(indice, 0, W);
      return indice;
    };
    const colorDeExtremo = (el, fibraId, puertoId) => {
      if (!el && !fibraId && !puertoId) return null;
      if (el && el.dataset && el.dataset.color) return el.dataset.color;
      const fId = Number((el && el.dataset && el.dataset.fibraId) || fibraId || 0);
      if (fId > 0 && nodeData && nodeData.hilos) {
        const hilo = nodeData.hilos.find(h => Number(h.fibra_id || h.id) === fId);
        if (hilo) {
          if (hilo.color_hex) return hilo.color_hex;
          if (hilo.color) {
            const found = EIA598_BUFFERS.find(b => b.name.toLowerCase() === String(hilo.color).toLowerCase());
            if (found) return found.hex;
          }
          const num = Number(hilo.global || hilo.hilo_no || hilo.hilo_global_no || 1);
          return EIA598_BUFFERS[(num - 1) % 12].hex;
        }
      }
      const pId = Number((el && el.dataset && el.dataset.portId) || puertoId || 0);
      if (pId > 0 && nodeData && nodeData.puertos) {
        const puerto = nodeData.puertos.find(p => Number(p.id) === pId);
        if (puerto) {
          const dev = (nodeData.dispositivos || []).find(d => Number(d.id) === Number(puerto.dispositivo_id));
          const tipo = String((dev && (dev.tipo || dev.tipo_nombre)) || '').toLowerCase();
          if (tipo === 'splitter') {
            if (String(puerto.direccion || '').toUpperCase() === 'IN') return '#475569';
            const num = Number(puerto.puerto_no || String(puerto.etiqueta || '').replace(/\D+/g, '') || 1);
            return EIA598_BUFFERS[(num - 1) % 12].hex;
          }
        }
      }
      if (el) {
        const row = el.closest('.pop-paper-cable-row');
        if (row) {
          const swatch = row.querySelector('.pop-paper-cable-color');
          if (swatch && swatch.style.background) return swatch.style.background;
        }
      }
      return null;
    };

    const partirCadenaEnMitad = (chain) => {
      let totalLength = 0;
      const segLengths = [];
      for (let i = 0; i < chain.length - 1; i++) {
        const l = Math.hypot(chain[i+1].x - chain[i].x, chain[i+1].y - chain[i].y);
        segLengths.push(l);
        totalLength += l;
      }
      const half = totalLength / 2;
      let current = 0;
      const chain1 = [chain[0]];
      const chain2 = [];
      for (let i = 0; i < segLengths.length; i++) {
        const l = segLengths[i];
        if (current + l < half - 0.001) {
          chain1.push(chain[i+1]);
          current += l;
        } else if (chain2.length === 0) {
          const remain = half - current;
          const ratio = l > 0 ? remain / l : 0;
          const midPoint = {
            x: chain[i].x + (chain[i+1].x - chain[i].x) * ratio,
            y: chain[i].y + (chain[i+1].y - chain[i].y) * ratio
          };
          chain1.push(midPoint);
          chain2.push(midPoint);
          chain2.push(chain[i+1]);
          current += l;
        } else {
          chain2.push(chain[i+1]);
          current += l;
        }
      }
      return { chain1, chain2 };
    };

    const puntosAD = (pts) => {
      if (!pts || !pts.length) return '';
      let str = `M${pts[0].x},${pts[0].y}`;
      for (let i = 1; i < pts.length; i++) str += ` L${pts[i].x},${pts[i].y}`;
      return str;
    };

    const getPortSide = (el) => {
      if (!el) return 'right';
      if (el.classList.contains('left')) return 'left';
      if (el.classList.contains('right')) return 'right';
      const card = el.closest('.pop-paper-cable, .pop-paper-device');
      if (card) {
        const cRect = card.getBoundingClientRect();
        const pRect = el.getBoundingClientRect();
        const cMid = cRect.left + cRect.width / 2;
        const pMid = pRect.left + pRect.width / 2;
        return (pMid < cMid) ? 'left' : 'right';
      }
      return 'right';
    };

    const crearLinea = (a, b, activa, key, empalme) => {
      if (!a || !b) return;
      const p1 = punto(a);
      const p2 = punto(b);
      const wps = connectionWaypoints[key];
      let chain;
      if (wps && wps.length) {
        const r = expandCajaRoute(p1, wps, p2);
        routesMap[key] = r;
        chain = r.pts;
      } else {
        const s1 = getPortSide(a);
        const s2 = getPortSide(b);
        const stub = 30;
        const hash = Math.abs(String(key || '').split('').reduce((acc, c) => acc + c.charCodeAt(0), 0));
        const shift = (hash % 4) * 7;

        if (s1 === 'right' && s2 === 'right') {
          // Ambos puertos miran hacia la derecha (hacia afuera, despejado para no estorbar)
          const sameSideRightStub = 125 + (hash % 5) * 10;
          const X = Math.max(p1.x, p2.x) + sameSideRightStub;
          chain = [p1, { x: X, y: p1.y }, { x: X, y: p2.y }, p2];
        } else if (s1 === 'left' && s2 === 'left') {
          // Ambos puertos miran hacia la izquierda (hacia afuera)
          const sameSideLeftStub = 125 + (hash % 5) * 10;
          const X = Math.min(p1.x, p2.x) - sameSideLeftStub;
          chain = [p1, { x: X, y: p1.y }, { x: X, y: p2.y }, p2];
        } else if (s1 === 'right' && s2 === 'left') {
          if (p1.x < p2.x) {
            const mx = Math.round((p1.x + p2.x) / 2);
            chain = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2];
          } else {
            const e1x = p1.x + stub + shift;
            const e2x = p2.x - stub - shift;
            const ym = Math.round((p1.y + p2.y) / 2);
            chain = [p1, { x: e1x, y: p1.y }, { x: e1x, y: ym }, { x: e2x, y: ym }, { x: e2x, y: p2.y }, p2];
          }
        } else if (s1 === 'left' && s2 === 'right') {
          if (p1.x > p2.x) {
            const mx = Math.round((p1.x + p2.x) / 2);
            chain = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2];
          } else {
            const e1x = p1.x - stub - shift;
            const e2x = p2.x + stub + shift;
            const ym = Math.round((p1.y + p2.y) / 2);
            chain = [p1, { x: e1x, y: p1.y }, { x: e1x, y: ym }, { x: e2x, y: ym }, { x: e2x, y: p2.y }, p2];
          }
        } else {
          const mx = Math.round((p1.x + p2.x) / 2);
          chain = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2];
        }

        routesMap[key] = { pts: chain, iv: chain.slice(1).map((_, s) => s) };
      }

      const fullD = puntosAD(chain);

      // Determinación de colores de cada extremo
      const pOrigId = empalme ? (empalme.puerto_origen_id || (empalme.fibra_a_id < 0 ? -empalme.fibra_a_id : null)) : null;
      const fIdA = empalme && empalme.fibra_a_id > 0 ? empalme.fibra_a_id : null;
      const fIdB = empalme && empalme.fibra_b_id > 0 ? empalme.fibra_b_id : null;
      const pIdB = empalme && empalme.puerto_id ? empalme.puerto_id : null;

      const colorA = colorDeExtremo(a, fIdA, pOrigId) || '#64748b';
      const colorB = colorDeExtremo(b, fIdB, pIdB) || '#64748b';

      // Tooltip informativo para trazabilidad y potencia
      const fDataA = fIdA ? (nodeData && nodeData.hilos || []).find(h => h.fibra_id === fIdA) : null;
      const pDataA = pOrigId ? (nodeData && nodeData.puertos || []).find(p => p.id === pOrigId) : null;
      const pDataB = pIdB ? (nodeData && nodeData.puertos || []).find(p => p.id === pIdB) : null;
      const potVal = (pDataB && pDataB.potencia_dbm != null) ? pDataB.potencia_dbm : ((pDataA && pDataA.potencia_dbm != null) ? pDataA.potencia_dbm : (fDataA && fDataA.potencia_dbm != null ? fDataA.potencia_dbm : null));
      const orig = (pDataB && pDataB.origen) || (pDataA && pDataA.origen) || (fDataA && fDataA.origen) || '';
      const senal = (fDataA && fDataA.senal) || (pDataA && pDataA.senal) || (pDataB && pDataB.senal) || 'PON';

      let tooltipText = 'Fusión / Conexión óptica';
      if (potVal != null) {
        const sign = Number(potVal) > 0 ? '+' : '';
        tooltipText = `Fusión activa · Potencia: ${sign}${Number(potVal).toFixed(2)} dBm (${senal})${orig ? ` · Origen: ${orig}` : ''}\n(Clic derecho para ver trazabilidad o cortar)`;
      } else {
        tooltipText = `Fusión / Conexión óptica\n(Clic derecho para ver trazabilidad o cortar)`;
      }

      // 1. Franja invisible gruesa (hit) para interacción fácil (hover, clic, arrastre)
      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hit.setAttribute('d', fullD);
      hit.setAttribute('fill', 'none');
      hit.setAttribute('class', 'conn-hit');
      hit.setAttribute('data-conn-key', key);
      const tNodeHit = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      tNodeHit.textContent = tooltipText;
      hit.appendChild(tNodeHit);
      svg.appendChild(hit);

      // 2. Renderizado de líneas visibles:
      // Si ambos extremos tienen el mismo color (ej. Azul con Azul, o Gris con Gris) -> Línea continua de ese color
      // Si tienen colores distintos (ej. Azul con Amarillo, o Naranja con Splitter) -> Mitad A del color A y Mitad B del color B
      const mismoColor = (colorA.toLowerCase() === colorB.toLowerCase());

      const isPulse = (activeTorchKeys && activeTorchKeys.has(key)) ||
        (torchActiva && (
          (fIdA && allLitFibers.has(fIdA)) ||
          (pOrigId && allLitPorts.has(pOrigId)) ||
          (fIdB && allLitFibers.has(fIdB)) ||
          (pIdB && allLitPorts.has(pIdB)) ||
          (activeTorchKeys && activeTorchKeys.has(key))
        )) ||
        (commOn && activa);
      const crearTramoVisible = (dStr, col, claseExtra) => {
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', dStr);
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', col);
        p.style.stroke = col;
        p.style.strokeWidth = isPulse ? '3.5px' : (esDisenoOzmap() ? '2.2px' : (activa ? '3.5px' : '2.5px'));
        if (esDisenoOzmap() && !isPulse) {
          p.style.strokeDasharray = '5 3.5';
        }
        p.style.strokeLinecap = 'round';
        p.style.strokeLinejoin = 'round';
        p.setAttribute('data-conn-key', key);
        p.setAttribute('vector-effect', 'non-scaling-stroke');
        if (claseExtra) String(claseExtra).split(' ').filter(Boolean).forEach(c => p.classList.add(c));
        if (activa) p.classList.add('is-lit');
        if (isPulse) p.classList.add('is-pulse');
        const tNode = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        tNode.textContent = tooltipText;
        p.appendChild(tNode);
        return p;
      };

      const colLuzA = isPulse ? '#f59e0b' : colorA;
      const colLuzB = isPulse ? '#f59e0b' : colorB;
      const { chain1, chain2 } = partirCadenaEnMitad(chain);
      if (mismoColor || isPulse) {
        svg.appendChild(crearTramoVisible(fullD, colLuzA, 'conn-line-single'));
      } else {
        svg.appendChild(crearTramoVisible(puntosAD(chain1), colLuzA, 'conn-line-halfA'));
        svg.appendChild(crearTramoVisible(puntosAD(chain2), colLuzB, 'conn-line-halfB'));
      }
      if (esDisenoOzmap()) {
        const midPt = chain1[chain1.length - 1] || { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
        const gFus = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        gFus.setAttribute('class', 'oz-v6-fus-badge');
        gFus.setAttribute('data-conn-key', key);
        gFus.setAttribute('data-oz-tip', `<b>FUS</b> · ${esc(tooltipText.replace(/\n/g, ' · '))}`);
        const rectFus = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rectFus.setAttribute('x', String(midPt.x - 14));
        rectFus.setAttribute('y', String(midPt.y - 5.5));
        rectFus.setAttribute('width', '28');
        rectFus.setAttribute('height', '11');
        rectFus.setAttribute('rx', '5.5');
        rectFus.setAttribute('fill', '#ffffff');
        rectFus.setAttribute('stroke', isPulse ? '#f59e0b' : '#475569');
        rectFus.setAttribute('stroke-width', '1.2');
        const txtFus = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        txtFus.setAttribute('x', String(midPt.x));
        txtFus.setAttribute('y', String(midPt.y + 2.8));
        txtFus.setAttribute('text-anchor', 'middle');
        txtFus.setAttribute('font-size', '7.5');
        txtFus.setAttribute('font-weight', '800');
        txtFus.setAttribute('fill', '#1d1d1f');
        txtFus.textContent = 'FUS';
        gFus.appendChild(rectFus);
        gFus.appendChild(txtFus);
        svg.appendChild(gFus);
      }
    };
    if (!svg.__listenersAttached) {
      svg.__listenersAttached = true;
      svg.addEventListener('contextmenu', e => {
        const handleWrap = e.target.closest('.conn-handle-wrap');
        if (handleWrap) {
          e.preventDefault(); e.stopPropagation();
          const k = handleWrap.dataset.key;
          const idx = Number(handleWrap.dataset.idx);
          if (connectionWaypoints[k]) {
            connectionWaypoints[k].splice(idx, 1);
            // Si solo quedan anclas invisibles, la línea vuelve al trazo automático.
            if (!connectionWaypoints[k].some(w => !w.auto)) delete connectionWaypoints[k];
            guardarEstadoCaja();
            dibujarConexiones();
            mostrarAviso('Punto de control eliminado.', 'info');
          }
          return;
        }
        const pathEl = e.target.closest('path[data-conn-key], .oz-v6-fus-badge');
        if (pathEl) {
          e.preventDefault(); e.stopPropagation();
          const k = pathEl.getAttribute('data-conn-key');
          const empId = k.startsWith('emp_') ? Number(k.replace('emp_', '')) : null;
          const emp = (nodeData && nodeData.empalmes || []).find(item => item.id === empId || `emp_${item.id}` === k);
          if (emp) {
            mostrarPropiedadesFusion(emp, k);
          } else if (window.confirm('¿Desea CORTAR esta conexión o fusión?\n\n- Aceptar: CORTAR conexión\n- Cancelar: Mantener')) {
            cortarConexionPorClave(k, empId);
          }
        }
      });
      let wpDrag = null;
      let puntoPendiente = null;   // clic izquierdo sobre la línea, aún sin arrastrar
      svg.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        const handleWrap = e.target.closest('.conn-handle-wrap');
        if (handleWrap) {
          e.preventDefault(); e.stopPropagation();
          const k = handleWrap.dataset.key;
          const idx = Number(handleWrap.dataset.idx);
          const wp = connectionWaypoints[k] && connectionWaypoints[k][idx];
          if (wp) {
            if (wp.auto) connectionWaypoints[k][idx] = { ...wp, auto: false };  // al moverlo pasa a ser tuyo
            wpDrag = { key: k, idx, sx: e.clientX, sy: e.clientY, ox: wp.x, oy: wp.y };
          }
          return;
        }
        /* ── Agarrar la línea con el botón IZQUIERDO ─────────────────────────
           Se guarda el punto de la pulsación; cuando el puntero se mueve, la
           línea «viene» con el ratón desde ahí y toma la forma que se le dé. */
        const pathEl = e.target.closest('path[data-conn-key], .oz-v6-fus-badge');
        if (pathEl) {
          e.preventDefault(); e.stopPropagation();
          const k = pathEl.getAttribute('data-conn-key');
          if (torchDirection) {
            const trace = trazarRutaOptica(pathEl, torchDirection);
            if (trace) {
              activeTorchTrace = trace;
              activeTorchKeys = trace.connKeys;
              if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.activar(trace);
              dibujarConexiones();
              consultarContinuidadExterna(trace);
            }
            return;
          }
          if (activeTool === 'cortar' || activeTool === 'delete') {
            cortarConexionPorClave(k);
            return;
          }
          const wRect = world.getBoundingClientRect();
          const sc = zoom || 1;
          puntoPendiente = {
            key: k, sx: e.clientX, sy: e.clientY,
            wx: (e.clientX - wRect.left) / sc,
            wy: (e.clientY - wRect.top) / sc,
          };
        }
      });
      document.addEventListener('mousemove', e => {
        if (!svg.isConnected) return;          // trazo de un render viejo: no hacer nada
        if (puntoPendiente && !wpDrag) {
          if (Math.hypot(e.clientX - puntoPendiente.sx, e.clientY - puntoPendiente.sy) >= 3) {
            const pendiente = puntoPendiente;
            puntoPendiente = null;
            const idx = addCajaWaypointAt(pendiente.key, pendiente.wx, pendiente.wy);
            if (idx >= 0) {
              const wp = connectionWaypoints[pendiente.key][idx];
              activeLineKey = pendiente.key;
              wpDrag = { key: pendiente.key, idx, sx: pendiente.sx, sy: pendiente.sy,
                         ox: wp.x, oy: wp.y };
              dibujarConexiones();
            }
          }
        }
        if (wpDrag) {
          const wps = connectionWaypoints[wpDrag.key];
          const r = routesMap[wpDrag.key];
          if (wps && wps[wpDrag.idx] && r) {
            const sc = zoom || 1;
            let nx = wpDrag.ox + (e.clientX - wpDrag.sx) / sc;
            let ny = wpDrag.oy + (e.clientY - wpDrag.sy) / sc;
            const P = wpDrag.idx > 0 ? wps[wpDrag.idx - 1] : r.pts[0];
            const N = wpDrag.idx < wps.length - 1 ? wps[wpDrag.idx + 1] : r.pts[r.pts.length - 1];
            const S = 10;   // se pega a los vecinos para dejar el tramo recto y a plomo
            let sx = false, sy = false;
            [P, N].forEach(q => {
              if (!sx && Math.abs(nx - q.x) < S) { nx = q.x; sx = true; }
              if (!sy && Math.abs(ny - q.y) < S) { ny = q.y; sy = true; }
            });
            wps[wpDrag.idx] = { ...wps[wpDrag.idx], x: Math.round(nx), y: Math.round(ny) };
            dibujarConexiones();
          }
          return;
        }
        // Hover effect: show points of hovered line
        const pathEl = e.target.closest('path[data-conn-key], .oz-v6-fus-badge');
        const k = pathEl ? pathEl.getAttribute('data-conn-key') : null;
        if (k && activeLineKey !== k) {
          activeLineKey = k;
          dibujarConexiones();
        }
      });
      document.addEventListener('mouseup', () => {
        if (!svg.isConnected) return;
        puntoPendiente = null;                 // clic sin arrastre: la línea no se toca
        if (wpDrag) {
          const clave = wpDrag.key;
          wpDrag = null;
          dibujarConexiones();                 // trazo definitivo
          materializarCodos(clave);            // sus codos quedan agarrables
          guardarEstadoCaja();
          dibujarConexiones();
        }
      });
      // Clic fuera para ocultar los puntos
      document.addEventListener('click', e => {
        if (!svg.isConnected) return;
        if (!e.target.closest('path[data-conn-key], .conn-handle-wrap')) {
          if (activeLineKey !== null) {
            activeLineKey = null;
            dibujarConexiones();
          }
        }
      });
    }
    // -------------------------------------------
    // Contraste y destacados idénticos al Armario (v25) con persistencia global
    const luzGlobal = window.FTTHLuzGlobal && window.FTTHLuzGlobal.getEstado();
    const luzGlobalActiva = !!(luzGlobal && luzGlobal.activa);
    const globalCableIds = new Set((luzGlobalActiva ? (luzGlobal.cableIds || []) : []).map(Number));
    const torchActiva = lampOn || (activeTorchKeys && activeTorchKeys.size > 0) || (luzGlobalActiva && (globalCableIds.size > 0 || (luzGlobal.litFibers && luzGlobal.litFibers.length > 0)));
    modal.classList.toggle('torchlock', torchActiva);

    const allLitFibers = new Set();
    const allLitPorts = new Set();
    if (activeTorchTrace) {
      if (activeTorchTrace.litFibers) activeTorchTrace.litFibers.forEach(f => allLitFibers.add(Number(f)));
      if (activeTorchTrace.litPorts) activeTorchTrace.litPorts.forEach(p => allLitPorts.add(Number(p)));
      if (activeTorchTrace.fibraId) allLitFibers.add(Number(activeTorchTrace.fibraId));
    }
    if (luzGlobal && luzGlobal.fibraId) allLitFibers.add(Number(luzGlobal.fibraId));
    if (luzGlobal && Array.isArray(luzGlobal.litFibers)) luzGlobal.litFibers.forEach(f => allLitFibers.add(Number(f)));
    if (luzGlobal && Array.isArray(luzGlobal.litPorts)) luzGlobal.litPorts.forEach(p => allLitPorts.add(Number(p)));

    if (torchActiva) {
      (nodeData && nodeData.empalmes || []).forEach(emp => {
        const k = `emp_${emp.id || (emp.fibra_a_id + '_' + (emp.puerto_id || emp.fibra_b_id))}`;
        if (activeTorchKeys && activeTorchKeys.has(k)) {
          if (emp.fibra_a_id > 0) allLitFibers.add(Number(emp.fibra_a_id));
          if (emp.fibra_b_id > 0) allLitFibers.add(Number(emp.fibra_b_id));
          if (emp.puerto_id) allLitPorts.add(Number(emp.puerto_id));
          const pOrig = emp.puerto_origen_id || (emp.propiedades && emp.propiedades.puerto_origen_id) || (emp.fibra_a_id < 0 ? -emp.fibra_a_id : null);
          if (pOrig) allLitPorts.add(Number(pOrig));
        }
      });
    }

    (nodeData && nodeData.empalmes || []).forEach(empalme => {
      let aEl = null;
      if (empalme.fibra_a_id && empalme.fibra_a_id > 0) {
        if (empalme.extremo_a) {
          aEl = world.querySelector(`[data-port-type="cable"][data-fibra-id="${empalme.fibra_a_id}"][data-lado="${empalme.extremo_a}"]`);
        }
        if (!aEl) {
          aEl = world.querySelector(`[data-port-type="cable"][data-fibra-id="${empalme.fibra_a_id}"]`);
        }
      } else {
        const pOrigId = empalme.puerto_origen_id || (empalme.propiedades && empalme.propiedades.puerto_origen_id) || (empalme.fibra_a_id < 0 ? -empalme.fibra_a_id : null);
        if (pOrigId) aEl = world.querySelector(`[data-port-type="device"][data-port-id="${pOrigId}"]`);
      }
      let bEl = null;
      const pDestId = empalme.puerto_id || empalme.puerto_destino_id || (empalme.propiedades && empalme.propiedades.puerto_destino_id);
      if (pDestId) {
        bEl = world.querySelector(`[data-port-type="device"][data-port-id="${pDestId}"]`);
      } else if (empalme.fibra_b_id) {
        if (empalme.extremo_b) {
          bEl = world.querySelector(`[data-port-type="cable"][data-fibra-id="${empalme.fibra_b_id}"][data-lado="${empalme.extremo_b}"]`);
        }
        if (!bEl) {
          bEl = world.querySelector(`[data-port-type="cable"][data-fibra-id="${empalme.fibra_b_id}"]`);
        }
      }
      if (!aEl || !bEl) return;

      const fA = empalme.fibra_a_id > 0 ? Number(empalme.fibra_a_id) : null;
      const fB = empalme.fibra_b_id > 0 ? Number(empalme.fibra_b_id) : null;
      const pOrig = empalme.puerto_origen_id || (empalme.propiedades && empalme.propiedades.puerto_origen_id) || (empalme.fibra_a_id < 0 ? -Number(empalme.fibra_a_id) : null);
      const pDest = pDestId ? Number(pDestId) : null;

      const aIsLit = (fA && allLitFibers.has(fA)) || (pOrig && allLitPorts.has(pOrig));
      const bIsLit = (fB && allLitFibers.has(fB)) || (pDest && allLitPorts.has(pDest));

      const fDataA = (nodeData && nodeData.hilos || []).find(h => h.fibra_id === empalme.fibra_a_id);
      const fDataB = (nodeData && nodeData.hilos || []).find(h => h.fibra_id === empalme.fibra_b_id);
      const connKey = `emp_${empalme.id || (empalme.fibra_a_id + '_' + (empalme.puerto_id || empalme.fibra_b_id))}`;
      const tieneLuz = lampOn ||
        (activeTorchKeys && activeTorchKeys.has(connKey)) ||
        (torchActiva && (aIsLit || bIsLit)) ||
        (fDataA && (fDataA.potencia_dbm != null || fDataA.estado_luz === 'iluminado')) ||
        (fDataB && (fDataB.potencia_dbm != null || fDataB.estado_luz === 'iluminado'));
      crearLinea(aEl, bEl, tieneLuz, connKey, empalme);
    });

    world.querySelectorAll('.pop-paper-cable').forEach(cEl => {
      const cId = Number(cEl.dataset.itemId);
      const cableHilos = (nodeData && nodeData.hilos || []).filter(h => Number(h.cable_id) === cId);
      const hasTorchConn = cableHilos.some(h => allLitFibers.has(Number(h.fibra_id || h.id)));
      const isGlobalCable = globalCableIds.has(cId);
      const hasSig = !torchActiva || isGlobalCable || hasTorchConn;
      cEl.classList.toggle('has-torch-signal', hasSig);
      cEl.classList.toggle('tlit', torchActiva && (isGlobalCable || hasTorchConn));
    });

    world.querySelectorAll('.pop-paper-device, .pop-paper-cable--splitter').forEach(dEl => {
      const dId = Number(dEl.dataset.itemId);
      const devPorts = (nodeData && nodeData.puertos || []).filter(p => Number(p.dispositivo_id) === dId);
      const hasTorchConn = devPorts.some(p => allLitPorts.has(Number(p.id)));
      const hasSig = !torchActiva || hasTorchConn;
      dEl.classList.toggle('has-torch-signal', hasSig);
      dEl.classList.toggle('tlit', torchActiva && hasTorchConn);
    });

    world.querySelectorAll('.pop-paper-cable-row').forEach(row => {
      const pCable = row.querySelector('[data-port-type="cable"]');
      const pDev = row.querySelector('[data-port-type="device"]');
      let isRowLit = false;
      if (pCable && pCable.dataset.fibraId) {
        const fid = Number(pCable.dataset.fibraId);
        if (torchActiva && allLitFibers.has(fid)) {
          isRowLit = true;
          pCable.classList.add('is-torched-port');
        } else {
          pCable.classList.remove('is-torched-port');
        }
      }
      if (pDev && pDev.dataset.portId) {
        const pid = Number(pDev.dataset.portId);
        if (torchActiva && allLitPorts.has(pid)) {
          isRowLit = true;
          pDev.classList.add('is-torched-port');
        } else {
          pDev.classList.remove('is-torched-port');
        }
      }
      row.classList.toggle('is-torched-row', torchActiva && isRowLit);
    });

    world.querySelectorAll('.pop-paper-cable-port.left[data-port-type="device"]').forEach(pIn => {
      const pid = Number(pIn.dataset.portId);
      const isLit = torchActiva && allLitPorts.has(pid);
      pIn.classList.toggle('is-torched-port', isLit);
    });

    world.querySelectorAll('.pop-paper-port[data-port-type="device"]').forEach(pPort => {
      const pid = Number(pPort.dataset.portId);
      const isLit = torchActiva && allLitPorts.has(pid);
      pPort.classList.toggle('is-torched-port', isLit);
    });

    const label = modal && modal.querySelector('[data-zoom-label]');
    if (label) label.textContent = `${Math.round(zoom * 100)}%`;
  }
  function centrarLienzo() {
    const world = modal && modal.querySelector('#pop-paper-world');
    if (!world || !world.parentElement) return;
    const scrollContainer = world.parentElement;
    const items = Array.from(world.querySelectorAll('.pop-paper-cable, .pop-paper-device'));
    if (!items.length) return;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    items.forEach(el => {
      const x = parseFloat(el.style.left) || 0;
      const y = parseFloat(el.style.top) || 0;
      const w = el.offsetWidth || 120;
      const h = el.offsetHeight || 120;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + w > maxX) maxX = x + w;
      if (y + h > maxY) maxY = y + h;
    });

    // Si los elementos estaban pegados a la esquina superior izquierda (< 800px),
    // los trasladamos en bloque al centro del mundo (1900, 1400) para dar paneo libre en 360°
    if (minX < 800 || minY < 600) {
      const curCenterX = (minX + maxX) / 2;
      const curCenterY = (minY + maxY) / 2;
      const dx = Math.round(1900 - curCenterX);
      const dy = Math.round(1400 - curCenterY);
      Object.keys(cablePositions).forEach(k => {
        if (cablePositions[k] && typeof cablePositions[k].x === 'number') {
          cablePositions[k] = { x: cablePositions[k].x + dx, y: cablePositions[k].y + dy };
        }
      });
      Object.keys(devicePositions).forEach(k => {
        if (devicePositions[k] && typeof devicePositions[k].x === 'number') {
          devicePositions[k] = { x: devicePositions[k].x + dx, y: devicePositions[k].y + dy };
        }
      });
      Object.keys(connectionWaypoints).forEach(k => {
        if (Array.isArray(connectionWaypoints[k])) {
          connectionWaypoints[k] = connectionWaypoints[k].map(w => ({ ...w, x: w.x + dx, y: w.y + dy }));
        }
      });
      items.forEach(el => {
        const curX = parseFloat(el.style.left) || 0;
        const curY = parseFloat(el.style.top) || 0;
        const x = curX < 1200 ? (curX + dx) : curX;
        const y = curY < 900 ? (curY + dy) : curY;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        const kind = el.dataset.dragItem;
        if (kind === 'cable') {
          if (el.dataset.itemId) cablePositions[el.dataset.itemId] = { x, y };
          if (el.dataset.cableId) cablePositions[el.dataset.cableId] = { x, y };
        } else if (kind === 'device' && el.dataset.itemId) {
          devicePositions[Number(el.dataset.itemId)] = { x, y };
        }
      });
      minX += dx; maxX += dx;
      minY += dy; maxY += dy;
      dibujarConexiones();
      guardarEstadoCaja();
    }

    const contentCenterX = (minX + maxX) / 2;
    const contentCenterY = (minY + maxY) / 2;
    const viewW = scrollContainer.clientWidth || window.innerWidth || 1200;
    const viewH = scrollContainer.clientHeight || window.innerHeight || 800;
    scrollContainer.scrollLeft = Math.max(0, Math.round((contentCenterX * zoom) - (viewW / 2)));
    scrollContainer.scrollTop = Math.max(0, Math.round((contentCenterY * zoom) - (viewH / 2)));
  }
  function applyZoom() {
    const world = modal && modal.querySelector('#pop-paper-world');
    if (world) world.style.transform = `scale(${zoom})`;
  }
  function toggleBufferUI(headerEl) {
    const block = headerEl.closest('.pop-paper-buffer-block');
    if (!block) return;
    const cableId = block.dataset.cableId;
    const bNum = block.dataset.buffer;
    const bKey = `${cableId}-${bNum}`;
    const rows = block.querySelector('.pop-paper-buffer-rows');
    const arrow = block.querySelector('.buffer-arrow');
    if (!closedBuffers.has(bKey)) {
      closedBuffers.add(bKey);
      headerEl.classList.add('collapsed');
      if (rows) rows.style.display = 'none';
      if (arrow) arrow.textContent = '▶';
      headerEl.style.borderBottom = 'none';
    } else {
      closedBuffers.delete(bKey);
      headerEl.classList.remove('collapsed');
      if (rows) rows.style.display = '';
      if (arrow) arrow.textContent = '▼';
      headerEl.style.borderBottom = '1px solid #e2e8f0';
    }
    guardarEstadoCaja();
    dibujarConexiones();
  }
  function abrir(id, opciones = {}) {
    // Fase 1.4: con el interruptor apagado no se abre ningún diagrama.
    if (window.FTTH_FLAGS && window.FTTH_FLAGS.pop_v25_enabled === false) return;
    const esArmario = String(opciones.categoria || '').toLowerCase() === 'armario';
    current = { id, ...opciones };
    const saved = cargarEstadoCaja(id);

    // Si ya existe en caché, cargar inmediatamente para 0ms de espera
    const cachedData = !esArmario && nodeCache.get(id);
    if (cachedData) {
      nodeData = cachedData;
    } else {
      nodeData = null;
    }

    activeTab = (saved && saved.activeTab) ? saved.activeTab : 'rack';
    zoom = (saved && saved.zoom) ? saved.zoom : 1;

    // Respetar estado global de linterna si el usuario la tiene activa
    const luzGlobal = window.FTTHLuzGlobal && window.FTTHLuzGlobal.getEstado();
    if (luzGlobal && luzGlobal.activa) {
      torchDirection = luzGlobal.direccion || 'right';
      lampOn = true;
    } else {
      torchDirection = null;
      lampOn = false;
      activeTorchKeys = new Set();
      activeTorchTrace = null;
    }

    cablePositions = (saved && saved.cablePositions) ? saved.cablePositions : {};
    devicePositions = (saved && saved.devicePositions) ? saved.devicePositions : {};
    closedBuffers = new Set((saved && saved.closedBuffers) ? saved.closedBuffers : []);
    connectionWaypoints = (saved && saved.connectionWaypoints) ? saved.connectionWaypoints : {};
    depurarPuntos();
    activeLineKey = null;
    connectionSelection = null;
    activeRightTab = null;
    boxPropsData = null;
    ensureModal().classList.remove('hidden');

    if (nodeData) {
      adoptarLienzoServidor(nodeData);
      render();
      sincronizarLuzGlobal();
      setTimeout(centrarLienzo, 30);
    } else {
      render();
    }

    cargarNodo().catch(error => mostrarAviso(error.message, 'error'));
  }
  function cerrar() {
    if (modal) modal.classList.add('hidden');
    dragging = null;
  }
  window.addEventListener('ftth:luz-actualizada', () => {
    if (modal && !modal.classList.contains('hidden')) {
      sincronizarLuzGlobal();
    }
  });

  window.addEventListener('ftth:luz-apagada', () => {
    currentTorchSeq++;
    lampOn = false;
    torchDirection = null;
    activeTorchKeys = new Set();
    activeTorchTrace = null;
    if (modal) {
      modal.classList.remove('torchlock', 'torching-left', 'torching-right');
      modal.querySelectorAll('[data-action="lamp"]').forEach(b => b.classList.remove('is-on'));
      modal.querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]').forEach(b => b.classList.remove('is-active'));
    }
    dibujarConexiones();
  });

    async function recargarNodoActual() {
    if (current && current.id) {
      nodeCache.delete(current.id);
      try {
        await cargarNodo();
      } catch (e) {
        console.warn('Error recargando nodo actual:', e);
      }
    }
  }

  // Atajos de teclado para Deshacer (Ctrl+Z) y Rehacer (Ctrl+Y / Ctrl+Shift+Z)
  window.addEventListener('keydown', e => {
    const isUndo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey;
    const isRedo = (e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey));
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (isUndo) {
      if (modal && !modal.classList.contains('hidden')) {
        e.preventDefault();
        ejecutarUndo();
      }
    } else if (isRedo) {
      if (modal && !modal.classList.contains('hidden')) {
        e.preventDefault();
        ejecutarRedo();
      }
    }
  });

  // Vincular botones de barra legacy si existen en index.html
  document.querySelectorAll('[data-tooltip="Deshacer"]').forEach(b => {
    b.addEventListener('click', () => {
      if (window.FTTHPopPapel && window.FTTHPopPapel.ejecutarUndo) window.FTTHPopPapel.ejecutarUndo();
      else if (window.FTTHFusiones && window.FTTHFusiones.undo) window.FTTHFusiones.undo();
    });
  });
  document.querySelectorAll('[data-tooltip="Rehacer"]').forEach(b => {
    b.addEventListener('click', () => {
      if (window.FTTHPopPapel && window.FTTHPopPapel.ejecutarRedo) window.FTTHPopPapel.ejecutarRedo();
    });
  });

  return { abrir, cerrar, toggleBufferUI, recargarNodoActual, limpiarCache: () => nodeCache.clear(), ejecutarUndo, ejecutarRedo, undo: ejecutarUndo, redo: ejecutarRedo };
})();
window.FTTHPopPapel = FTTHPopPapel;
