/**
 * ftth-luz-global.js
 * Gestor unificado de trazabilidad óptica, linterna y pulsos de luz.
 * Funciona de manera transversal en Armario (Rack), Cajas NAP, Mangas y en el Mapa principal.
 */
const FTTHLuzGlobal = (() => {
  let estado = {
    activa: false,
    direccion: null,      // 'left' | 'right'
    origen: '',           // Texto descriptivo del origen
    color: '#22c55e',     // Color óptico del hilo
    potencia: null,       // dBm estimado
    items: [],            // Pasos o saltos de la traza
    cableIds: [],         // IDs de cables físicos para el mapa
    nodosIds: [],         // IDs de nodos por los que cruza
    hilosIluminados: [],  // [{cableId, hiloNum}] fibra exacta por la que viaja la luz
    commOn: false,        // Modo "Ver Comunicación"
  };

  let pulseTimer = null;
  let animProgress = 0;
  let apagando = false;

  function initDragAndResize(win) {
    if (win.__dragInit) return;
    win.__dragInit = true;

    win.addEventListener('mousedown', (e) => {
      const header = e.target.closest('.tw-h');
      if (!header) return;
      if (e.target.closest('button')) return; // No interferir con los botones

      let isDragging = true;
      const rect = win.getBoundingClientRect();
      const initialLeft = rect.left;
      const initialTop = rect.top;
      const dragStartX = e.clientX;
      const dragStartY = e.clientY;

      // Fijar left/top explícitos para permitir mover libremente
      win.style.left = `${initialLeft}px`;
      win.style.top = `${initialTop}px`;
      win.style.right = 'auto';
      win.style.bottom = 'auto';

      document.body.style.userSelect = 'none';

      const onMouseMove = (ev) => {
        if (!isDragging) return;
        const dx = ev.clientX - dragStartX;
        const dy = ev.clientY - dragStartY;
        const newLeft = Math.max(5, Math.min(window.innerWidth - win.offsetWidth - 5, initialLeft + dx));
        const newTop = Math.max(5, Math.min(window.innerHeight - win.offsetHeight - 5, initialTop + dy));
        win.style.left = `${newLeft}px`;
        win.style.top = `${newTop}px`;
      };

      const onMouseUp = () => {
        isDragging = false;
        document.body.style.userSelect = '';
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
  }

  function ensureTorchWin() {
    let win = document.getElementById('torchWin');
    if (!win) {
      win = document.createElement('div');
      win.id = 'torchWin';
      win.className = 'torch-win-floating hidden';
      document.body.appendChild(win);
    }
    initDragAndResize(win);
    return win;
  }

  function mostrarVentanaTorch(datos) {
    const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
      || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);

    if (islands && typeof islands.openTrace === 'function') {
      islands.openTrace(datos);
      const oldWin = document.getElementById('torchWin');
      if (oldWin) oldWin.classList.add('hidden');
      return;
    }

    const win = ensureTorchWin();
    const dirTexto = (datos.direccion === 'left' || datos.direccion === 'L') ? 'IZQUIERDA (HACIA ORIGEN)' : 'DERECHA (HACIA CLIENTES)';
    const dirFlecha = (datos.direccion === 'left' || datos.direccion === 'L') ? '◄' : '►';
    const potStr = (datos.potencia != null && datos.potencia !== '')
      ? `${Number(datos.potencia) > 0 ? '+' : ''}${Number(datos.potencia).toFixed(2)} dBm`
      : 'Sin lectura dBm';
    const colorHex = datos.color || '#f59e0b';

    const rawItems = Array.isArray(datos.items) ? datos.items : [];
    // Filtrar puertos OUT desconectados de splitters si vinieran de clientes antiguos
    const items = rawItems.filter(it => {
      const s = String(it && (it.nombre || it.label) ? (it.nombre || it.label) : it);
      if (/splitter.*·\s*puerto\s*out\s*\d+$/i.test(s) && !s.includes('→') && !s.includes('➔') && !s.includes('<=>')) {
        return false;
      }
      return true;
    });

    const filaPaso = (it, idx) => {
      const rawName = String(it && (it.nombre || it.label) ? (it.nombre || it.label) : it);
      const isNap = rawName.toUpperCase().includes('CAJA NAP') || rawName.toUpperCase().startsWith('NAP');
      const isManga = rawName.toUpperCase().includes('MANGA');
      const isSplitter = rawName.toLowerCase().includes('splitter');
      const isIndented = rawName.startsWith('↳');
      const isOlt = rawName.toLowerCase().startsWith('olt');
      const isOdf = rawName.toLowerCase().includes('odf') || rawName.toLowerCase().startsWith('of');
      const isCable = rawName.toLowerCase().includes('hilo') || rawName.toLowerCase().includes('cable') || rawName.toLowerCase().includes('troncal') || rawName.toLowerCase().includes('drop');
      let iconText = '';
      let iconStyle = '';
      let rowStyle = '';
      let numStyle = '';
      let nameStyle = '';
      if (isNap) {
        iconText = 'NAP';
        iconStyle = 'font-size:8.5px; background:#cffafe; color:#0e7490; border:1px solid #67e8f9; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;';
        rowStyle = 'background:#f0fdfa; border:1px solid #99f6e4; font-weight:700; color:#0f766e;';
        numStyle = 'background:#0d9488;';
        nameStyle = 'font-weight:800; color:#115e59; font-size:10.5px;';
      } else if (isManga) {
        iconText = 'MGA';
        iconStyle = 'font-size:8.5px; background:#f3e8ff; color:#7e22ce; border:1px solid #d8b4fe; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;';
        rowStyle = 'background:#faf5ff; border:1px solid #e9d5ff; font-weight:700; color:#6b21a8;';
        numStyle = 'background:#7e22ce;';
        nameStyle = 'font-weight:800; color:#581c87; font-size:10.5px;';
      } else if (isSplitter) {
        iconText = 'SPL';
        iconStyle = 'font-size:8.5px; background:#dcfce7; color:#15803d; border:1px solid #86efac; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;';
        rowStyle = isIndented
          ? 'background:#f0fdf4; border:1px solid #bbf7d0; margin-left:10px;'
          : 'background:#f0fdf4; border:1px solid #bbf7d0;';
        numStyle = 'background:#16a34a;';
        nameStyle = 'font-weight:700; color:#14532d;';
      } else if (isOlt) {
        iconText = 'OLT';
        iconStyle = 'font-size:8.5px; background:#e0e7ff; color:#4338ca; border:1px solid #a5b4fc; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;';
      } else if (isOdf) {
        iconText = 'ODF';
        iconStyle = 'font-size:8.5px; background:#fef3c7; color:#b45309; border:1px solid #fde68a; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;';
      } else if (isCable) {
        iconText = 'FIB';
        iconStyle = 'font-size:8.5px; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;';
      }
      const row = document.createElement('div');
      row.className = 'tw-step-item';
      row.style.cssText = rowStyle;
      const num = document.createElement('span');
      num.className = 'tw-step-num';
      num.style.cssText = numStyle;
      num.textContent = String(idx + 1);
      const name = document.createElement('span');
      name.className = 'tw-step-name';
      name.style.cssText = nameStyle;
      if (iconText) {
        const icon = document.createElement('span');
        icon.style.cssText = iconStyle;
        icon.textContent = iconText;
        name.appendChild(icon);
      }
      name.appendChild(document.createTextNode(rawName));
      row.append(num, name);
      return row;
    };

    const h = document.createElement('div');
    h.className = 'tw-h';
    h.style.cssText = 'display:flex; align-items:center; gap:6px; cursor:move;';
    const ic = document.createElement('div');
    ic.className = 'tw-ic';
    const arrow = document.createElement('span');
    arrow.className = 'tw-arrow';
    arrow.textContent = dirFlecha;
    ic.appendChild(arrow);
    const title = document.createElement('b');
    title.style.cssText = 'flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11px;';
    title.textContent = `TRAZABILIDAD EN CURSO · LINTERNA ${dirTexto}`;
    const stopButton = document.createElement('button');
    stopButton.type = 'button';
    stopButton.className = 'tw-btn-detener';
    stopButton.title = 'Detener el paso de luz';
    stopButton.style.cssText = 'background:#ef4444; color:#ffffff; border:1px solid #b91c1c; border-radius:4px; font-weight:800; font-size:10px; padding:3px 9px; cursor:pointer; text-transform:uppercase; margin-left:6px; margin-right:4px; display:inline-flex; align-items:center; gap:4px; line-height:1.2; box-shadow:0 1px 3px rgba(0,0,0,0.25); flex-shrink:0;';
    stopButton.textContent = '■ DETENER LUZ';
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'tw-close-btn';
    closeButton.title = 'Apagar linterna y cerrar trazabilidad';
    closeButton.textContent = '✕';
    h.append(ic, title, stopButton, closeButton);

    const body = document.createElement('div');
    body.className = 'tw-b';
    const head = document.createElement('div');
    head.className = 'tw-row-head';
    const headLbl = document.createElement('small');
    headLbl.textContent = 'SEÑAL Y ORIGEN';
    const badge = document.createElement('span');
    badge.className = `tw-badge ${datos.potencia != null ? 'pon' : 'opt'}`;
    badge.textContent = datos.potencia != null ? 'SEÑAL ACTIVA' : 'TRAZA ÓPTICA';
    head.append(headLbl, badge);
    const origin = document.createElement('b');
    origin.className = 'tw-origin-title';
    origin.style.color = colorHex;
    origin.textContent = String(datos.origen || 'Hilo / Puerto óptico');
    const meta = document.createElement('div');
    meta.className = 'tw-meta-line';
    const potEm = document.createElement('em');
    potEm.append(document.createTextNode('Potencia: '));
    const potStrong = document.createElement('strong');
    potStrong.textContent = potStr;
    potEm.appendChild(potStrong);
    const pill = document.createElement('span');
    pill.className = 'tw-color-pill';
    pill.style.background = colorHex;
    meta.append(potEm, pill);
    const traj = document.createElement('div');
    traj.className = 'tw-trajectory';
    const trajLbl = document.createElement('small');
    trajLbl.textContent = 'RECORRIDO ÓPTICO:';
    const steps = document.createElement('div');
    steps.className = 'tw-steps-list';
    if (items && items.length) {
      items.forEach((it, idx) => steps.appendChild(filaPaso(it, idx)));
    } else {
      const empty = document.createElement('div');
      empty.className = 'tw-step-empty';
      empty.textContent = 'Trazabilidad óptica directa';
      steps.appendChild(empty);
    }
    traj.append(trajLbl, steps);
    body.append(head, origin, meta, traj);

    const grip = document.createElement('div');
    grip.className = 'tw-resize-grip';
    grip.title = 'Arrastrar para redimensionar';
    grip.style.cssText = 'position:absolute; right:2px; bottom:2px; width:12px; height:12px; pointer-events:none; opacity:0.4; font-size:10px; line-height:10px; text-align:right;';
    grip.textContent = '◢';
    win.replaceChildren(h, body, grip);

    win.classList.remove('hidden');

    const stopBtn = win.querySelector('.tw-btn-detener');
    if (stopBtn) {
      stopBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        apagar();
      };
      stopBtn.onmouseenter = () => { stopBtn.style.background = '#dc2626'; };
      stopBtn.onmouseleave = () => { stopBtn.style.background = '#ef4444'; };
    }

    const closeBtn = win.querySelector('.tw-close-btn');
    if (closeBtn) {
      closeBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        apagar();
      };
    }
  }

  function ocultarVentanaTorch() {
    const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
      || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);
    if (islands && typeof islands.closeTrace === 'function') {
      islands.closeTrace();
    }
    const win = document.getElementById('torchWin');
    if (win) win.classList.add('hidden');
  }

  function activar(info) {
    estado.activa = true;
    estado.direccion = info.direccion || (info.dir === 'L' ? 'left' : (info.dir === 'R' ? 'right' : null)) || 'right';
    estado.origen = info.origen || 'Fibra óptica';
    estado.color = info.color || '#22c55e';
    estado.potencia = info.potencia != null ? info.potencia : (info.potVal != null ? info.potVal : null);
    estado.items = info.items || [];
    estado.cableIds = (info.cableIds || []).map(Number).filter(Number.isFinite);
    estado.nodosIds = (info.nodosIds || []).map(Number).filter(Number.isFinite);
    estado.connKeys = info.connKeys ? Array.from(info.connKeys) : [];
    estado.litFibers = Array.isArray(info.litFibers) ? info.litFibers.map(Number) : [];
    estado.litPorts = Array.isArray(info.litPorts) ? info.litPorts.map(Number) : [];
    // Hilo EXACTO de la traza: lo usan armario/cajas para no adivinar (antes caía al hilo 1)
    estado.cableId = info.cableId != null ? Number(info.cableId) : null;
    estado.hiloNum = info.hiloNum != null ? Number(info.hiloNum) : null;
    estado.fibraId = info.fibraId != null ? Number(info.fibraId) : null;
    // Todos los hilos por los que viaja la luz (fibra exacta, no el cable completo)
    estado.hilosIluminados = Array.isArray(info.hilosIluminados)
      ? info.hilosIluminados
          .map((h) => ({
            cableId: Number(h && (h.cableId != null ? h.cableId : h.cable_id)),
            hiloNum: Number(h && (h.hiloNum != null ? h.hiloNum : h.hilo_num)),
            fibraId: Number(h && (h.fibraId != null ? h.fibraId : h.fibra_id)),
          }))
          .filter((h) => Number.isFinite(h.cableId) && Number.isFinite(h.hiloNum))
      : [];
    estado.fuente = info.fuente || null;   // 'caja' | 'armario'

    // 1. Mostrar ventana emergente global (visible sobre mapa y modales)
    mostrarVentanaTorch(estado);

    // 2. Iluminar en el mapa principal
    if (window.FTTHMapa && typeof window.FTTHMapa.iluminarTraza === 'function') {
      window.FTTHMapa.iluminarTraza(estado.cableIds, estado.color, estado.direccion);
    }

    // 3. Notificar a diagramas abiertos
    window.dispatchEvent(new CustomEvent('ftth:luz-actualizada', { detail: { ...estado } }));
  }

  function apagar() {
    // `ocultarVentanaTorch` notifica a la isla React, que vuelve a llamar a
    // `apagar`. El guard corta esa recursión (Maximum call stack size exceeded).
    if (apagando) return;
    apagando = true;
    try {
      estado.activa = false;
      estado.direccion = null;
      estado.origen = '';
      estado.potencia = null;
      estado.items = [];
      estado.cableIds = [];
      estado.nodosIds = [];
      estado.litFibers = [];
      estado.litPorts = [];
      estado.cableId = null;
      estado.hiloNum = null;
      estado.fibraId = null;
      estado.hilosIluminados = [];
      estado.fuente = null;

      // 1. Ocultar ventana emergente
      ocultarVentanaTorch();

      // 2. Limpiar traza en mapa
      if (window.FTTHMapa && typeof window.FTTHMapa.limpiarTraza === 'function') {
        window.FTTHMapa.limpiarTraza();
      }

      // 3. Notificar a diagramas para apagar linterna y desbloquear
      window.dispatchEvent(new CustomEvent('ftth:luz-apagada'));
    } finally {
      apagando = false;
    }
  }

  function toggleComunicacion() {
    estado.commOn = !estado.commOn;
    window.dispatchEvent(new CustomEvent('ftth:comunicacion-toggle', { detail: { commOn: estado.commOn } }));
    return estado.commOn;
  }

  // Escuchar mensajes del Armario v25 (si está en iframe)
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const msg = event.data || {};
    if (msg.source !== 'mapolt-pop-v25') return;

    if (msg.type === 'torch-lock') {
      const p = msg.payload || {};
      activar({
        direccion: (p.dir === 'L' || p.dir === 'left') ? 'left' : 'right',
        origen: p.origin || 'Armario OLT / Equipo',
        color: p.color || '#f59e0b',
        potencia: p.potVal,
        cableIds: p.cableIds || [],
        nodosIds: p.nodosIds || [],
        cableId: p.cableId,
        hiloNum: p.hiloNum,
        fibraId: p.fibraId || null,
        litFibers: p.litFibers || [],
        litPorts: p.litPorts || [],
        connKeys: p.connKeys || [],
        hilosIluminados: p.hilosIluminados || [],
        fuente: 'armario',
        items: p.items || []
      });
    } else if (msg.type === 'torch-unlock') {
      apagar();
    } else if (msg.type === 'comm-toggle') {
      estado.commOn = Boolean(msg.payload && msg.payload.commOn);
      window.dispatchEvent(new CustomEvent('ftth:comunicacion-toggle', { detail: { commOn: estado.commOn } }));
    }
  });

  return {
    activar,
    apagar,
    toggleComunicacion,
    getEstado: () => ({ ...estado }),
    mostrarVentanaTorch,
    ocultarVentanaTorch,
    isPuertoIluminado: (puertoId) => {
      if (!estado.activa || !puertoId) return false;
      return (estado.litPorts || []).includes(Number(puertoId));
    },
    isFibraIluminada: (fibraId) => {
      if (!estado.activa || !fibraId) return false;
      const fid = Number(fibraId);
      return (estado.litFibers || []).includes(fid) || estado.fibraId === fid;
    },
    isHiloIluminado: (cableId, hiloNum) => {
      if (!estado.activa) return false;
      const cid = Number(cableId), hnum = Number(hiloNum);
      if (estado.cableId === cid && estado.hiloNum === hnum) return true;
      return Array.isArray(estado.hilosIluminados) && estado.hilosIluminados.some(h => h.cableId === cid && h.hiloNum === hnum);
    },
    isCableIluminado: (cableId) => {
      if (!estado.activa || !cableId) return false;
      return (estado.cableIds || []).includes(Number(cableId));
    },
    isEmpalmeIluminado: (empalmeId) => {
      if (!estado.activa || !empalmeId) return false;
      const eid = String(empalmeId);
      return (estado.connKeys || []).includes('emp_' + eid) || (estado.connKeys || []).includes(eid);
    },
  };
})();

window.FTTHLuzGlobal = FTTHLuzGlobal;
