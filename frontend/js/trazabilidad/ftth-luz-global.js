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

  function ensureTorchWin() {
    let win = document.getElementById('torchWin');
    if (!win) {
      win = document.createElement('div');
      win.id = 'torchWin';
      win.className = 'torch-win-floating hidden';
      document.body.appendChild(win);
    }
    return win;
  }

  function mostrarVentanaTorch(datos) {
    const win = ensureTorchWin();
    const dirTexto = (datos.direccion === 'left' || datos.direccion === 'L') ? 'IZQUIERDA (HACIA ORIGEN)' : 'DERECHA (HACIA CLIENTES)';
    const dirFlecha = (datos.direccion === 'left' || datos.direccion === 'L') ? '◄' : '►';
    const potStr = (datos.potencia != null && datos.potencia !== '')
      ? `${Number(datos.potencia) > 0 ? '+' : ''}${Number(datos.potencia).toFixed(2)} dBm`
      : 'Sin lectura dBm';
    const colorHex = datos.color || '#f59e0b';

    const saltosHtml = (datos.items && datos.items.length)
      ? datos.items.map((it, idx) => `
          <div class="tw-step-item">
            <span class="tw-step-num">${idx + 1}</span>
            <span class="tw-step-name">${it.nombre || it.label || it}</span>
          </div>
        `).join('')
      : '<div class="tw-step-empty">Trazabilidad óptica directa</div>';

    win.innerHTML = `
      <div class="tw-h" style="display:flex; align-items:center; gap:6px;">
        <div class="tw-ic"><span class="tw-arrow">${dirFlecha}</span></div>
        <b style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11px;">TRAZABILIDAD EN CURSO · LINTERNA ${dirTexto}</b>
        <button type="button" class="tw-btn-detener" title="Detener el paso de luz" style="background:#ef4444; color:#ffffff; border:1px solid #b91c1c; border-radius:4px; font-weight:800; font-size:10px; padding:3px 9px; cursor:pointer; text-transform:uppercase; margin-left:6px; margin-right:4px; display:inline-flex; align-items:center; gap:4px; line-height:1.2; box-shadow:0 1px 3px rgba(0,0,0,0.25); flex-shrink:0;">■ DETENER LUZ</button>
        <button type="button" class="tw-close-btn" title="Apagar linterna y cerrar trazabilidad">✕</button>
      </div>
      <div class="tw-b">
        <div class="tw-row-head">
          <small>SEÑAL Y ORIGEN</small>
          <span class="tw-badge ${datos.potencia != null ? 'pon' : 'opt'}">${datos.potencia != null ? 'SEÑAL ACTIVA' : 'TRAZA ÓPTICA'}</span>
        </div>
        <b class="tw-origin-title" style="color: ${colorHex}">${datos.origen || 'Hilo / Puerto óptico'}</b>
        <div class="tw-meta-line">
          <em>Potencia: <strong>${potStr}</strong></em>
          <span class="tw-color-pill" style="background: ${colorHex}"></span>
        </div>
        <div class="tw-trajectory">
          <small>RECORRIDO ÓPTICO:</small>
          <div class="tw-steps-list">
            ${saltosHtml}
          </div>
        </div>
      </div>
    `;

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
