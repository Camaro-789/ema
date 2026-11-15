/**
 * v25-nativo.js — Gestor de Armario 100% Nativo con paridad total v25.
 * Cero iframe, cero postMessage cruzado.
 * Renderiza el DOM, CSS y lógica gráfica de pop_gestor_v25.html directamente
 * en la aplicación principal.
 */

export const V25_BODY_DOM = '<svg class="cables-svg" id="cablesOverlay"><defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" result="blur"/><feComposite in="SourceGraphic" in2="blur" operator="over"/></filter></defs></svg>\n\n<div class="top">\n  <div class="brand" style="padding:0 16px;display:flex;flex-direction:row;align-items:center;border-right:1px solid #E5E5EA;"><div id="popBrandInfo" style="display:flex;flex-direction:column;justify-content:center;"><b>POP · CO_1</b><small style="color:#666;font-size:9.5px;margin-top:1px;">Central Office Principal · BASTIDOR_A1</small></div><button type="button" class="btn-pop-edit-props" id="btnEditArmarioProps" title="Editar propiedades del POP / Armario" onclick="abrirPropsArmario(event)" style="background:#0284c7;border:1px solid #0284c7;color:#ffffff;border-radius:6px;width:30px;height:30px;min-width:30px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 1px 4px rgba(2,132,199,0.3);transition:all 0.15s;margin-left:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg></button></div>\n  <div class="tab on" id="tRack" onclick="switchView(\'rack\')">RACK 19"</div>\n  <div class="tab" id="tDyn" onclick="switchView(\'dyn\')">PANEL DINÁMICO</div>\n  <div class="tab" id="tTree" onclick="switchView(\'tree\')">MATRIZ</div>\n  <div class="spacer"></div>\n  <button class="btn sm" id="pop-v25-host-close" style="margin-right:8px;background:#fff;color:#000;border-color:#000;font-weight:700">CERRAR</button>\n  <button class="btn sm" id="animToggle" onclick="toggleComm()" title="Envía pulsos de luz de ida y vuelta (origen ⇄ destino) por todas las rutas con señal, cada 1.5 s, hasta que lo apagues.">VER COMUNICACIÓN</button>\n  <button class="btn sm tb torch-btn-l" id="topTorchL" onclick="setTorch(\'L\')" title="Pasar luz hacia la izquierda (Armario / Origen)" style="margin-left:6px;margin-right:2px;font-weight:700"><svg viewBox="0 0 26 24" width="16" height="14" fill="none" stroke="currentColor" stroke-width="1.7" style="transform:scaleX(-1);vertical-align:middle;margin-right:2px"><rect x="2" y="9" width="9" height="6" fill="currentColor"/><path d="M11 8 L15 6 V18 L11 16Z" fill="currentColor"/><path d="M18 8 L23 5 M19 12 H25 M18 16 L23 19"/></svg>⇐ LUZ IZQ</button>\n  <button class="btn sm tb torch-btn-r" id="topTorchR" onclick="setTorch(\'R\')" title="Pasar luz hacia la derecha (Clientes / Destino)" style="margin-left:2px;margin-right:8px;font-weight:700"><svg viewBox="0 0 26 24" width="16" height="14" fill="none" stroke="currentColor" stroke-width="1.7" style="vertical-align:middle;margin-right:2px"><rect x="2" y="9" width="9" height="6" fill="currentColor"/><path d="M11 8 L15 6 V18 L11 16Z" fill="currentColor"/><path d="M18 8 L23 5 M19 12 H25 M18 16 L23 19"/></svg>⇒ LUZ DER</button>\n  <label class="eqc">COLOR EQUIPOS <input type="color" id="equipColor" value="#dae2e1" oninput="EQUIP_COLOR=this.value;updateUI()"></label>\n  <button class="btn dark" onclick="openModal()">+ EQUIPO</button>\n</div>\n\n<div id="editBar" class="hidden"></div>\n<div class="body">\n  <aside class="side" id="leftPanel">\n    <div class="sh" id="cablesHead">Cables</div>\n    <div class="list" id="cablesList" onscroll="redraw()"></div>\n    <div class="help"><b>Vista de solo lectura:</b> aquí se ve cómo quedó el gabinete.<br>Para crear, editar o desconectar conexiones usa el <b>PANEL DINÁMICO</b> o la <b>MATRIZ</b>.<br><b>↗ chip</b> en un hilo o etiqueta en una línea: saltar al otro gabinete<br><b>=</b> color del hilo = cable → cara B<br><b>Esc</b>: cancelar</div>\n  </aside>\n\n  <section id="stage" onscroll="redraw()">\n    <div id="viewRack" class="rackwrap">\n      <div id="cabBar"></div>\n      <div class="rack" id="rackArea">\n        <div class="rack-h" id="rackHead"></div>\n        <div id="rackUnitsList"></div>\n      </div>\n    </div>\n\n    <div id="dynWrap" class="hidden">\n      <div class="dbar">\n        <span>Arrastra de un puerto a otro para trazar · cabecera = mover · clic en línea = desconectar · pasa el cursor por una línea para ver su trazabilidad · rueda = zoom · arrastra el fondo = mover la vista</span><span id="dynCabs" class="dcabs"></span>\n        <div class="r"><button class="btn sm tb" id="torchL" onclick="setTorch(\'L\')" title="Linterna izquierda: pasa el cursor sobre una línea o puerto y la luz recorre las conexiones hacia la IZQUIERDA"><svg viewBox="0 0 26 24" width="22" height="18" fill="none" stroke="currentColor" stroke-width="1.7" style="transform:scaleX(-1)"><rect x="2" y="9" width="9" height="6" fill="currentColor"/><path d="M11 8 L15 6 V18 L11 16Z" fill="currentColor"/><path d="M18 8 L23 5 M19 12 H25 M18 16 L23 19"/></svg></button><button class="btn sm tb" id="torchR" onclick="setTorch(\'R\')" title="Linterna derecha: pasa el cursor sobre una línea o puerto y la luz recorre las conexiones hacia la DERECHA"><svg viewBox="0 0 26 24" width="22" height="18" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="9" width="9" height="6" fill="currentColor"/><path d="M11 8 L15 6 V18 L11 16Z" fill="currentColor"/><path d="M18 8 L23 5 M19 12 H25 M18 16 L23 19"/></svg></button><span style="width:10px"></span><button class="btn sm" onclick="dynZoom(-0.1)">−</button><span class="zl" id="zoomLbl">100%</span><button class="btn sm" onclick="dynZoom(0.1)">+</button><button class="btn sm" style="margin-left:8px;border-right:1px solid #000" onclick="dynAutoLayout()">AUTO-ORDENAR</button></div>\n      </div>\n      <div id="dynScroll"><div id="dynSizer"><div id="dynWorld"><svg id="dynSvg" style="position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none"><defs><filter id="glow2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" result="blur"/><feComposite in="SourceGraphic" in2="blur" operator="over"/></filter></defs></svg></div></div></div>\n    </div>\n\n    <div id="viewTree" class="mx hidden"><div class="card"><div class="sh">Matriz de conexiones</div><div id="treeViewList"></div></div></div>\n  </section>\n</div>\n\n<div id="lineMenu" class="hidden"><div class="k">CONEXIÓN</div><div id="lineMenuTxt"></div><div id="lineMenuExtra"></div>\n  <div class="bts"><button class="btn red" id="lineMenuDel">DESCONECTAR</button><button class="btn" onclick="hideLineMenu()">CERRAR</button></div></div>\n<div id="toast" class="hidden"></div>\n\n<div class="ov hidden" id="equipmentModal"><div class="modal">\n  <h2><span>Añadir equipo</span><span style="cursor:pointer" onclick="closeModal()">✕</span></h2>\n  <form id="equipmentForm" onsubmit="handleSaveEquipment(event)">\n    <div class="bd">\n      <div><label>Gabinete</label><select id="eqCab"></select></div>\n      <div><label>Tipo de equipo</label><select id="eqTipo"><option value="OLT">OLT</option><option value="ODF">ODF</option><option value="SWITCH">Switch</option><option value="SPLITTER">Splitter</option></select></div>\n      <div id="eqCatalogoGroup" style="display:none;margin-top:2px;">\n        <label>Modelo / Plantilla (Tipos de Objetos)</label>\n        <select id="eqCatalogoTipo" onchange="onCatalogoTipoChange()"></select>\n      </div>\n      <div id="eqSplit" style="display:none;gap:10px;flex-direction:column"><div><label>Clase de splitter</label><select id="eqClase"><option value="AF">AF · Primario (feeder): recibe de PON o calle</option><option value="AC">AC · Cliente: cuelga de un AF</option></select></div><div><label>Modelo (balanceado)</label><select id="eqRatio"></select></div></div>\n      <div><label>Nombre</label><input id="eqNombre" required placeholder="Ej. OLT 2"></div>\n      <div><label>Etiqueta (opcional)</label><input id="eqEtiqueta" placeholder="Ej. Nodo Norte"></div>\n      <div><label>Estado</label><select id="eqEstado"></select></div>\n      <div><label>Tamaño (U)</label><select id="eqTamano"><option value="1">1U</option><option value="2">2U</option></select></div>\n    </div>\n    <div class="ft"><button type="button" class="btn" onclick="closeModal()">CANCELAR</button><button type="submit" class="btn dark">GUARDAR</button></div>\n  </form>\n</div></div>\n\n';

export function asegurarCssV25() {
  if (document.querySelector('link[data-pop-v25-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'css/pop-diagrama.css?v=' + Date.now();
  link.dataset.popV25Css = '1';
  document.head.appendChild(link);
}

let motorInyectado = false;
let modalNativo = null;
let currentArmarioId = null;

export async function cargarDatosNodo(id) {
  const resp = await fetch('/api/elementos/' + id + '/nodo', { cache: 'no-store' });
  if (!resp.ok) throw new Error('No se pudo cargar el armario #' + id);
  const nodo = await resp.json();
  const catalogTypes = {};
  const catalogos = {};
  for (const cat of ['olt', 'odf', 'switches', 'splitter']) {
    const tipos = window.FTTHTipos && window.FTTHTipos.getTipos
      ? await window.FTTHTipos.getTipos(cat)
      : [];
    catalogTypes[cat] = tipos;
    catalogos[cat === 'switches' ? 'switch' : cat] = tipos[0] || {};
  }
  return {
    ...nodo,
    armario_id: id,
    armario_nombre: (nodo.nodo && nodo.nodo.nombre) || ('Armario #' + id),
    catalogTypes,
    catalogos,
  };
}

export async function sincronizarConexionesServidor(armarioId, payload) {
  const resp = await fetch('/api/elementos/' + armarioId + '/conexiones-sincronizar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.detail || data.mensaje_es || 'Error sincronizando conexiones.');
  }
  if (payload.lienzo) {
    await fetch('/api/elementos/' + armarioId, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propiedades_instancia: { diagrama_lienzo: payload.lienzo } }),
    }).catch(() => {});
  }
  return data;
}

export async function guardarLienzoServidor(armarioId, lienzo) {
  if (!lienzo) return;
  await fetch('/api/elementos/' + armarioId, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ propiedades_instancia: { diagrama_lienzo: lienzo } }),
  }).catch(() => {});
}

export function abrirArmarioNativo(armarioId, opciones = {}) {
  asegurarCssV25();
  currentArmarioId = armarioId;
  window.currentArmarioId = armarioId;

  if (!modalNativo) {
    modalNativo = document.createElement('div');
    modalNativo.className = 'pop-modal-v25-native';
    modalNativo.id = 'popModalV25Native';
    document.body.appendChild(modalNativo);
  }

  modalNativo.innerHTML = V25_BODY_DOM;
  modalNativo.classList.remove('hidden');
  const btnEditDirect = modalNativo.querySelector('#btnEditArmarioProps');
  if (btnEditDirect) {
    btnEditDirect.onclick = () => {
      const target = (window.parent && window.parent.FTTHArmarioPropsModal) || window.FTTHArmarioPropsModal;
      if (target) {
        target.abrir(currentArmarioId || 1);
      }
    };
  }

  // Configurar despachador de acciones
  window.__v25DespachadorNativo = async function (type, payload, requestId) {
    try {
      if (type === 'ready') {
        const datos = await cargarDatosNodo(currentArmarioId);
        const brandInfo = modalNativo && modalNativo.querySelector('#popBrandInfo');
        if (brandInfo && datos.armario_nombre) {
          brandInfo.innerHTML = '<b>POP · ' + datos.armario_nombre + '</b><small>Central Office Principal · Armario #' + currentArmarioId + '</small>';
        }
        const btnEdit = modalNativo && modalNativo.querySelector('#btnEditArmarioProps');
        if (btnEdit) {
          btnEdit.onclick = () => {
            const target = (window.parent && window.parent.FTTHArmarioPropsModal) || window.FTTHArmarioPropsModal;
            if (target) {
              target.abrir(currentArmarioId || 1);
            }
          };
        }
        const applyFn = window.applyMapOltData || (window.MapOltV25 && window.MapOltV25.applyMapOltData);
        if (typeof applyFn === 'function') {
          applyFn(datos);
          if (window.FTTHLuzGlobal && typeof window.FTTHLuzGlobal.getEstado === 'function') {
            const st = window.FTTHLuzGlobal.getEstado();
            if (st && st.activa && typeof window.sincronizarLuzDesdePadre === 'function') {
              setTimeout(() => window.sincronizarLuzDesdePadre(st), 50);
            }
          }
        }
      } else if (type === 'sync-connections') {
        const res = await sincronizarConexionesServidor(currentArmarioId, payload);
        if (typeof window.handleSaveResult === 'function') {
          window.handleSaveResult(requestId, { ok: true, guardadas: res.guardadas || 0 });
        }
        if (typeof window.toast === 'function') window.toast('Conexiones guardadas exitosamente en el servidor');
      } else if (type === 'save-lienzo') {
        await guardarLienzoServidor(currentArmarioId, payload.lienzo);
      } else if (type === 'torch-lock') {
        window.__despachandoLuzNativa = true;
        try {
          payload.fuente = 'armario';
          if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.activar(payload);
        } finally {
          window.__despachandoLuzNativa = false;
        }
      } else if (type === 'torch-unlock') {
        window.__despachandoLuzNativa = true;
        try {
          if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.apagar();
        } finally {
          window.__despachandoLuzNativa = false;
        }
      } else if (type === 'comm-toggle') {
        if (window.FTTHLuzGlobal) window.FTTHLuzGlobal.toggleComunicacion();
      }
    } catch (err) {
      console.error('[v25-nativo]', type, err);
      if (typeof window.toast === 'function') window.toast(err.message, 'err');
      if (type === 'sync-connections' && typeof window.handleSaveResult === 'function') {
        window.handleSaveResult(requestId, { ok: false, error: err.message });
      }
    }
  };

  // Inyectar el motor v25 si no está inyectado
  if (!motorInyectado) {
    const s = document.createElement('script');
    s.id = 'pop-v25-native-engine-script';
    s.src = 'js/pop/v25-nativo-engine.js?v=' + Date.now();
    document.body.appendChild(s);
    motorInyectado = true;
  } else {
    // Si ya estaba inyectado, inicializar y recargar datos para el nuevo armario
    const applyFn = window.applyMapOltData || (window.MapOltV25 && window.MapOltV25.applyMapOltData);
    if (typeof applyFn === 'function') {
      cargarDatosNodo(currentArmarioId).then(d => {
        applyFn(d);
        if (window.FTTHLuzGlobal && typeof window.FTTHLuzGlobal.getEstado === 'function') {
          const st = window.FTTHLuzGlobal.getEstado();
          if (st && st.activa && typeof window.sincronizarLuzDesdePadre === 'function') {
            setTimeout(() => window.sincronizarLuzDesdePadre(st), 200);
          }
        }
      }).catch(console.error);
    }
  }

  // Conectar botones superiores
  const btnClose = modalNativo.querySelector('#pop-v25-host-close');
  if (btnClose) btnClose.onclick = cerrarArmarioNativo;

  const btnSave = modalNativo.querySelector('#pop-v25-host-save');
  if (btnSave) {
    btnSave.onclick = () => {
      if (typeof window.syncConnectionsWithServer === 'function') {
        window.syncConnectionsWithServer();
      }
    };
  }
}

export function cerrarArmarioNativo() {
  if (modalNativo) modalNativo.classList.add('hidden');
  if (window.FTTHLuzGlobal && typeof window.FTTHLuzGlobal.getEstado === 'function') {
    const st = window.FTTHLuzGlobal.getEstado();
    if (st && st.activa && typeof window.FTTHLuzGlobal.mostrarVentanaTorch === 'function') {
      window.FTTHLuzGlobal.mostrarVentanaTorch(st);
    }
  }
}

window.abrirPropsArmario = function(ev) {
  if (ev) {
    try { ev.preventDefault(); ev.stopPropagation(); } catch (_) {}
  }
  const aid = (typeof currentArmarioId !== 'undefined' && currentArmarioId) ? currentArmarioId : 1;
  const target = (window.parent && window.parent.FTTHArmarioPropsModal) || window.FTTHArmarioPropsModal;
  if (target) {
    target.abrir(aid);
  }
};
window.abrirArmarioNativo = abrirArmarioNativo;
window.cerrarArmarioNativo = cerrarArmarioNativo;
