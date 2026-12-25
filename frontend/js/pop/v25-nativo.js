/**
 * v25-nativo.js — Gestor de Armario 100% Nativo con paridad total v25.
 * Cero iframe, cero postMessage cruzado.
 * Renderiza el DOM, CSS y lógica gráfica de pop_gestor_v25.html directamente
 * en la aplicación principal.
 */

const V25_BODY_ARBOL = [["svg",{"class":"cables-svg","id":"cablesOverlay"},1,[["defs",{},1,[["filter",{"id":"glow","x":"-20%","y":"-20%","width":"140%","height":"140%"},1,[["feGaussianBlur",{"stddeviation":"3","result":"blur"},1,[]],["feComposite",{"in":"SourceGraphic","in2":"blur","operator":"over"},1,[]]]]]]]],"\n\n",["div",{"class":"top"},0,["\n  ",["div",{"class":"brand","style":"padding:0 16px;display:flex;flex-direction:row;align-items:center;border-right:1px solid #E5E5EA;"},0,[["div",{"id":"popBrandInfo","style":"display:flex;flex-direction:column;justify-content:center;"},0,[["b",{},0,["POP · CO_1"]],["small",{"style":"color:#666;font-size:9.5px;margin-top:1px;"},0,["Central Office Principal · BASTIDOR_A1"]]]],["button",{"type":"button","class":"btn-pop-edit-props","id":"btnEditArmarioProps","title":"Editar propiedades del POP / Armario","data-v25-click":"abrir-props","style":"background:#0284c7;border:1px solid #0284c7;color:#ffffff;border-radius:6px;width:30px;height:30px;min-width:30px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 1px 4px rgba(2,132,199,0.3);transition:all 0.15s;margin-left:10px;"},0,[["svg",{"width":"15","height":"15","viewbox":"0 0 24 24","fill":"none","stroke":"#ffffff","stroke-width":"2.3","stroke-linecap":"round","stroke-linejoin":"round"},1,[["path",{"d":"M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"},1,[]]]]]]]],"\n  ",["div",{"class":"tab","id":"tRack","style":"display:none","data-v25-click":"switch-dyn"},0,["RACK 19\""]],"\n  ",["div",{"class":"tab on","id":"tDyn","data-v25-click":"switch-dyn"},0,["PANEL DINÁMICO"]],"\n  ",["div",{"class":"tab","id":"tTree","data-v25-click":"switch-tree"},0,["MATRIZ"]],"\n  ",["div",{"class":"spacer"},0,[]],"\n  ",["button",{"class":"btn sm","id":"animToggle","data-v25-click":"toggle-comm","title":"Envía pulsos de luz de ida y vuelta (origen ⇄ destino) por todas las rutas con señal, cada 1.5 s, hasta que lo apagues."},0,["VER COMUNICACIÓN"]],"\n  ",["label",{"class":"eqc","style":"display:none"},0,["COLOR EQUIPOS ",["input",{"type":"color","id":"equipColor","value":"#dae2e1","data-v25-input":"equip-color"},0,[]]]],"\n  ",["button",{"class":"btn sm","id":"pop-v25-host-close","style":"margin-right:8px;background:#fff;color:#000;border-color:#000;font-weight:700"},0,["CERRAR"]],"\n  ",["button",{"class":"btn dark","data-v25-click":"open-modal"},0,["+ EQUIPO"]],"\n"]],"\n\n",["div",{"id":"editBar","class":"hidden","style":"display:none !important"},0,[]],"\n",["div",{"class":"body"},0,["\n  ",["aside",{"class":"side hidden","id":"leftPanel","style":"display:none"},0,["\n    ",["div",{"class":"sh","id":"cablesHead"},0,["Cables"]],"\n    ",["div",{"class":"list","id":"cablesList","data-v25-scroll":"redraw"},0,[]],"\n    ",["div",{"class":"help"},0,[]],"\n  "]],"\n\n  ",["section",{"id":"stage","data-v25-scroll":"redraw"},0,["\n    ",["div",{"id":"viewRack","class":"rackwrap hidden","style":"display:none"},0,["\n      ",["div",{"id":"cabBar"},0,[]],"\n      ",["div",{"class":"rack","id":"rackArea"},0,["\n        ",["div",{"class":"rack-h","id":"rackHead"},0,[]],"\n        ",["div",{"id":"rackUnitsList"},0,[]],"\n      "]],"\n    "]],"\n\n    ",["div",{"id":"dynWrap"},0,["\n      ",["div",{"class":"dbar"},0,["\n        ",["div",{"style":"display:flex;align-items:center;gap:6px;flex-wrap:wrap;"},0,["\n          ",["button",{"class":"btn sm","data-v25-click":"dyn-auto-layout","title":"Ordenar automáticamente todos los elementos"},0,["AUTO-ORDENAR"]],"\n          ",["button",{"class":"btn sm","id":"btnDynUndo","data-v25-click":"dyn-undo","title":"Deshacer cambio (Ctrl+Z)","style":"opacity:0.45;cursor:not-allowed;","disabled":""},0,["↶ DESHACER"]],"\n          ",["button",{"class":"btn sm","id":"btnDynRedo","data-v25-click":"dyn-redo","title":"Rehacer cambio (Ctrl+Y)","style":"opacity:0.45;cursor:not-allowed;","disabled":""},0,["↷ REHACER"]],"\n          ",["button",{"class":"btn sm","id":"btnDynCutMode","data-v25-click":"dyn-cut-mode","title":"Modo Cortar: haz clic en una línea para desconectarla o en un elemento para eliminarlo"},0,["✂ CORTAR"]],"\n          ",["button",{"class":"btn sm","data-v25-click":"open-modal","title":"Agregar OLT, ODF, Switch o Splitter"},0,["+ EQUIPO"]],"\n          ",["button",{"class":"btn sm","data-v25-click":"open-cable-modal","title":"Seleccionar o vincular Cable"},0,["+ CABLE"]],"\n          ",["span",{"id":"dynCabs","class":"dcabs","style":"display:none"},0,[]],"\n        "]],"\n        ",["div",{"class":"r"},0,[["button",{"class":"btn sm tb","id":"torchL","data-v25-click":"torch","data-v25-arg":"L","title":"Linterna izquierda: pasa la luz hacia la IZQUIERDA"},0,[["svg",{"viewbox":"0 0 26 24","width":"22","height":"18","fill":"none","stroke":"currentColor","stroke-width":"1.7","style":"transform:scaleX(-1)"},1,[["rect",{"x":"2","y":"9","width":"9","height":"6","fill":"currentColor"},1,[]],["path",{"d":"M11 8 L15 6 V18 L11 16Z","fill":"currentColor"},1,[]],["path",{"d":"M18 8 L23 5 M19 12 H25 M18 16 L23 19"},1,[]]]]]],["button",{"class":"btn sm tb","id":"torchR","data-v25-click":"torch","data-v25-arg":"R","title":"Linterna derecha: pasa la luz hacia la DERECHA"},0,[["svg",{"viewbox":"0 0 26 24","width":"22","height":"18","fill":"none","stroke":"currentColor","stroke-width":"1.7"},1,[["rect",{"x":"2","y":"9","width":"9","height":"6","fill":"currentColor"},1,[]],["path",{"d":"M11 8 L15 6 V18 L11 16Z","fill":"currentColor"},1,[]],["path",{"d":"M18 8 L23 5 M19 12 H25 M18 16 L23 19"},1,[]]]]]],["button",{"class":"btn sm tb","id":"popOtdrL","data-v25-click":"otdr","data-v25-arg":"L","title":"OTDR Izquierda: Localizar falla hacia la IZQUIERDA (origen/OLT)","style":"border-radius:0;"},0,[["svg",{"viewbox":"0 0 28 24","width":"20","height":"17","fill":"none","stroke":"currentColor","stroke-linecap":"round","stroke-linejoin":"round"},1,[["rect",{"x":"1.5","y":"2","width":"25","height":"20","stroke-width":"1.8"},1,[]],["polyline",{"points":"5,5 5,18 23,18","stroke-width":"1.1","opacity":"0.5"},1,[]],["path",{"d":"M13 6H7M7 6L9.5 4M7 6L9.5 8","stroke-width":"1.6"},1,[]]]]]],["button",{"class":"btn sm tb","id":"popOtdrR","data-v25-click":"otdr","data-v25-arg":"R","title":"OTDR Derecha: Localizar falla hacia la DERECHA (clientes/distribución)","style":"border-radius:0;"},0,[["svg",{"viewbox":"0 0 28 24","width":"20","height":"17","fill":"none","stroke":"currentColor","stroke-linecap":"round","stroke-linejoin":"round"},1,[["rect",{"x":"1.5","y":"2","width":"25","height":"20","stroke-width":"1.8"},1,[]],["polyline",{"points":"5,5 5,18 23,18","stroke-width":"1.1","opacity":"0.5"},1,[]],["path",{"d":"M7 6h6M13 6l-2.5-2M13 6l-2.5 2","stroke-width":"1.6"},1,[]]]]]],["span",{"style":"width:10px"},0,[]],["button",{"class":"btn sm","data-v25-click":"zoom","data-v25-arg":"-0.1"},0,["−"]],["span",{"class":"zl","id":"zoomLbl"},0,["100%"]],["button",{"class":"btn sm","data-v25-click":"zoom","data-v25-arg":"0.1"},0,["+"]]]],"\n      "]],"\n      ",["div",{"id":"dynScroll"},0,[["div",{"id":"dynSizer"},0,[["div",{"id":"dynWorld"},0,[["svg",{"id":"dynSvg","style":"position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none"},1,[["defs",{},1,[["filter",{"id":"glow2","x":"-20%","y":"-20%","width":"140%","height":"140%"},1,[["feGaussianBlur",{"stddeviation":"3","result":"blur"},1,[]],["feComposite",{"in":"SourceGraphic","in2":"blur","operator":"over"},1,[]]]]]]]]]]]]]],"\n    "]],"\n\n    ",["div",{"id":"viewTree","class":"mx hidden"},0,[["div",{"class":"card"},0,[["div",{"class":"sh"},0,["Matriz de conexiones"]],["div",{"id":"treeViewList"},0,[]]]]]],"\n  "]],"\n\n  ",["aside",{"class":"v25-right-dock is-collapsed","id":"v25RightDock"},0,["\n    ",["div",{"class":"v25-dock-resizer","id":"v25DockResizer"},0,[]],"\n    ",["div",{"class":"v25-dock-header"},0,["\n      ",["div",{"class":"v25-dock-tabs","id":"v25DockTabs"},0,["\n        ",["button",{"type":"button","class":"v25-dock-tab is-active","data-dock-tab":"info"},0,["INFORMACIÓN"]],"\n        ",["button",{"type":"button","class":"v25-dock-tab","data-dock-tab":"history"},0,["HISTORIAL"]],"\n        ",["button",{"type":"button","class":"v25-dock-tab","data-dock-tab":"images"},0,["FOTOS"]],"\n      "]],"\n      ",["button",{"type":"button","class":"v25-dock-close-btn","data-v25-click":"toggle-dock","title":"Cerrar panel"},0,["✕"]],"\n    "]],"\n    ",["div",{"class":"v25-dock-content"},0,["\n      ",["div",{"class":"v25-dock-page is-active","id":"v25DockPageInfo"},0,["\n        ",["div",{"class":"v25-dock-card"},0,["\n          ",["b",{"id":"v25DockInfoTitle","style":"font-size:12px;color:#09192d;"},0,["Propiedades de Elemento"]],"\n          ",["small",{"id":"v25DockInfoDesc","style":"color:#64748b;"},0,["Selecciona un elemento en el diagrama para ver sus detalles"]],"\n        "]],"\n        ",["div",{"class":"v25-dock-card","id":"v25DockInfoDetails","style":"display:none; flex-direction:column; gap:6px;"},0,[]],"\n      "]],"\n      ",["div",{"class":"v25-dock-page","id":"v25DockPageHistory"},0,["\n        ",["div",{"class":"v25-dock-card"},0,["\n          ",["b",{"style":"font-size:12px;color:#09192d;"},0,["Historial de Modificaciones"]],"\n          ",["small",{"style":"color:#64748b"},0,["Registro de cambios en este elemento."]],"\n          ",["div",{"style":"margin-top:8px;font-size:10.5px;color:#334155;"},0,["Elemento activo y sincronizado en el armario."]],"\n        "]],"\n      "]],"\n      ",["div",{"class":"v25-dock-page","id":"v25DockPageImages"},0,["\n        ",["div",{"class":"v25-dock-card"},0,["\n          ",["b",{"style":"font-size:12px;color:#09192d;"},0,["Fotografías y Adjuntos"]],"\n          ",["input",{"type":"file","id":"v25DockFileInput","accept":"image/*","multiple":"","style":"margin-top:8px;font-size:10.5px;"},0,[]],"\n          ",["div",{"id":"v25DockImagesPreview","style":"display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;"},0,[]],"\n        "]],"\n      "]],"\n    "]],"\n  "]],"\n\n\n"]],"\n\n",["div",{"id":"lineMenu","class":"hidden"},0,[["div",{"class":"k"},0,["CONEXIÓN"]],["div",{"id":"lineMenuTxt"},0,[]],["div",{"id":"lineMenuExtra"},0,[]],"\n  ",["div",{"class":"bts"},0,[["button",{"class":"btn red","id":"lineMenuDel"},0,["✂ CORTAR / DESCONECTAR"]],["button",{"class":"btn","data-v25-click":"hide-line-menu"},0,["CERRAR"]]]]]],"\n",["div",{"id":"toast","class":"hidden"},0,[]],"\n\n",["div",{"class":"ov hidden","id":"equipmentModal"},0,[["div",{"class":"modal"},0,["\n  ",["h2",{},0,[["span",{},0,["Añadir equipo"]],["span",{"style":"cursor:pointer","data-v25-click":"close-modal"},0,["✕"]]]],"\n  ",["form",{"id":"equipmentForm","data-v25-submit":"save-equipment"},0,["\n    ",["div",{"class":"bd"},0,["\n      ",["div",{},0,[["label",{},0,["Gabinete"]],["select",{"id":"eqCab"},0,[]]]],"\n      ",["div",{},0,[["label",{},0,["Tipo de equipo"]],["select",{"id":"eqTipo"},0,[["option",{"value":"OLT"},0,["OLT"]],["option",{"value":"ODF"},0,["ODF"]],["option",{"value":"SWITCH"},0,["Switch"]],["option",{"value":"SPLITTER"},0,["Splitter"]]]]]],"\n      ",["div",{"id":"eqCatalogoGroup","style":"display:none;margin-top:2px;"},0,["\n        ",["label",{},0,["Modelo / Plantilla (Tipos de Objetos)"]],"\n        ",["select",{"id":"eqCatalogoTipo","data-v25-change":"catalogo-change"},0,[]],"\n      "]],"\n      ",["div",{"id":"eqSplit","style":"display:none;gap:10px;flex-direction:column"},0,[["div",{},0,[["label",{},0,["Clase de splitter"]],["select",{"id":"eqClase"},0,[["option",{"value":"AF"},0,["AF · Primario (feeder): recibe de PON o calle"]],["option",{"value":"AC"},0,["AC · Cliente: cuelga de un AF"]]]]]],["div",{},0,[["label",{},0,["Modelo (balanceado)"]],["select",{"id":"eqRatio"},0,[]]]]]],"\n      ",["div",{},0,[["label",{},0,["Nombre"]],["input",{"id":"eqNombre","required":"","placeholder":"Ej. OLT 2"},0,[]]]],"\n      ",["div",{},0,[["label",{},0,["Etiqueta (opcional)"]],["input",{"id":"eqEtiqueta","placeholder":"Ej. Nodo Norte"},0,[]]]],"\n      ",["div",{},0,[["label",{},0,["Estado"]],["select",{"id":"eqEstado"},0,[]]]],"\n      ",["div",{},0,[["label",{},0,["Tamaño (U)"]],["select",{"id":"eqTamano"},0,[["option",{"value":"1"},0,["1U"]],["option",{"value":"2"},0,["2U"]]]]]],"\n    "]],"\n    ",["div",{"class":"ft"},0,[["button",{"type":"button","class":"btn","data-v25-click":"close-modal"},0,["CANCELAR"]],["button",{"type":"submit","class":"btn dark"},0,["GUARDAR"]]]],"\n  "]],"\n"]]]],"\n"];

function crearNodoV25(nodo, svgPadre) {
  if (typeof nodo === 'string') return document.createTextNode(nodo);
  const [tag, attrs, svg, hijos] = nodo;
  const esSvg = !!svg || svgPadre;
  const el = esSvg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null) continue;
    if (k === 'class') el.setAttribute('class', String(v));
    else if (k === 'for') el.setAttribute('for', String(v));
    else el.setAttribute(k, String(v));
  }
  for (const h of hijos || []) el.appendChild(crearNodoV25(h, esSvg));
  return el;
}

function crearV25BodyDom() {
  const frag = document.createDocumentFragment();
  for (const nodo of V25_BODY_ARBOL) frag.appendChild(crearNodoV25(nodo, false));
  return frag;
}

export function asegurarCssV25() {
  let link = document.querySelector('link[data-pop-v25-css]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.dataset.popV25Css = '1';
    document.head.appendChild(link);
  }
  const targetHref = 'css/pop-diagrama.css?v=202611291235';
  if (!link.getAttribute('href') || !link.getAttribute('href').includes('202611291235')) {
    link.href = targetHref;
  }
}

let motorInyectado = false;
let modalNativo = null;
let currentArmarioId = null;
let lastRenderedArmarioId = null;
let lastDataSig = '';
let cachedCatalogs = null;
const armarioDataCache = new Map();
ctx.pop.armarioDataCache = armarioDataCache;
ctx.pop.cargarDatosNodo = cargarDatosNodo;

async function obtenerCatalogosNativo() {
  if (cachedCatalogs) return cachedCatalogs;
  const catalogTypes = {};
  const catalogos = {};
  const cats = ['olt', 'odf', 'switches', 'splitter'];
  await Promise.all(cats.map(async (cat) => {
    const tipos = ctx.services.tipos && ctx.services.tipos.getTipos
      ? await ctx.services.tipos.getTipos(cat)
      : [];
    catalogTypes[cat] = tipos;
    catalogos[cat === 'switches' ? 'switch' : cat] = tipos[0] || {};
  }));
  cachedCatalogs = { catalogTypes, catalogos };
  return cachedCatalogs;
}

export async function cargarDatosNodo(id) {
  const [resp, cats] = await Promise.all([
    fetch('/api/elementos/' + id + '/nodo', { cache: 'no-store' }),
    obtenerCatalogosNativo(),
  ]);
  if (!resp.ok) throw new Error('No se pudo cargar el armario #' + id);
  const nodo = await resp.json();
  const res = {
    ...nodo,
    armario_id: id,
    armario_nombre: (nodo.nodo && nodo.nodo.nombre) || ('Armario #' + id),
    catalogTypes: cats.catalogTypes,
    catalogos: cats.catalogos,
  };
  armarioDataCache.set(String(id), res);
  return res;
}

function firmaDatosNodo(d) {
  if (!d) return '';
  return JSON.stringify({
    id: d.armario_id,
    n: d.armario_nombre,
    d: (d.dispositivos || []).map(x => [x.id, x.serie, x.tipo_id, x.puertos_out, x.etiqueta, x.etiquetas]),
    e: (d.empalmes || []).map(x => [x.id, x.fibra_a_id, x.fibra_b_id, x.puerto_id, x.puerto_origen_id, x.propiedades]),
    h: (d.hilos || []).length,
    cd: (d.cables_divisibles || []).map(x => [x.cable_id, x.accion, x.extremo]),
  });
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

function actualizarCabeceraArmario(datos) {
  const brandInfo = modalNativo && modalNativo.querySelector('#popBrandInfo');
  if (brandInfo && datos && datos.armario_nombre) {
    const brandTitle = document.createElement('b');
    brandTitle.textContent = 'POP · ' + datos.armario_nombre;
    const brandSub = document.createElement('small');
    brandSub.textContent = 'Central Office Principal · Armario #' + currentArmarioId;
    brandInfo.replaceChildren(brandTitle, brandSub);
  }
}

function sincronizarLuzAlAbrir() {
  if (ctx.modules.FTTHLuzGlobal && typeof ctx.modules.FTTHLuzGlobal.getEstado === 'function') {
    const st = ctx.modules.FTTHLuzGlobal.getEstado();
    if (st && st.activa && typeof ctx.pop.sincronizarLuzDesdePadre === 'function') {
      ctx.pop.sincronizarLuzDesdePadre(st);
    }
  }
}

function ejecutarAccionV25(el, tipo, event) {
  const accion = el.getAttribute(`data-v25-${tipo}`);
  const arg = el.getAttribute('data-v25-arg');
  switch (accion) {
    case 'abrir-props': ctx.pop.abrirPropsArmario?.(event); break;
    case 'switch-dyn': ctx.pop.switchView?.('dyn'); break;
    case 'switch-tree': ctx.pop.switchView?.('tree'); break;
    case 'toggle-comm': ctx.pop.toggleComm?.(); break;
    case 'equip-color': ctx.pop.EQUIP_COLOR = el.value; ctx.pop.updateUI?.(); break;
    case 'open-modal': ctx.pop.openModal?.(); break;
    case 'dyn-auto-layout': ctx.pop.dynAutoLayout?.(); break;
    case 'dyn-undo': ctx.pop.dynUndo?.(); break;
    case 'dyn-redo': ctx.pop.dynRedo?.(); break;
    case 'dyn-cut-mode': ctx.pop.toggleDynCutMode?.(); break;
    case 'open-cable-modal': ctx.pop.openCableModal?.(); break;
    case 'torch': ctx.pop.setTorch?.(arg); break;
    case 'otdr': ctx.pop.triggerOtdrArmario?.(arg); break;
    case 'zoom': ctx.pop.dynZoom?.(Number(arg)); break;
    case 'toggle-dock': ctx.pop.v25ToggleRightDock?.(false); break;
    case 'hide-line-menu': ctx.pop.hideLineMenu?.(); break;
    case 'close-modal': ctx.pop.closeModal?.(); break;
    case 'save-equipment': event.preventDefault(); ctx.pop.handleSaveEquipment?.(event); break;
    case 'catalogo-change': ctx.pop.onCatalogoTipoChange?.(); break;
    default: break;
  }
}

function configurarAccionesV25(modal) {
  if (!modal || modal.dataset.accionesV25) return;
  modal.dataset.accionesV25 = '1';
  const despachar = (tipo) => (event) => {
    const el = event.target instanceof Element ? event.target.closest(`[data-v25-${tipo}]`) : null;
    if (el && modal.contains(el)) ejecutarAccionV25(el, tipo, event);
  };
  modal.addEventListener('click', despachar('click'));
  modal.addEventListener('input', despachar('input'));
  modal.addEventListener('change', despachar('change'));
  modal.addEventListener('submit', despachar('submit'));
  modal.addEventListener('scroll', despachar('scroll'), true);
}

export function abrirArmarioNativo(armarioId, opciones = {}) {
  asegurarCssV25();
  currentArmarioId = armarioId;
  ctx.pop.currentArmarioId = armarioId;

  const oldBackdrop = document.getElementById('popModalV25Backdrop');
  if (oldBackdrop) oldBackdrop.remove();

  if (!modalNativo) {
    modalNativo = document.createElement('div');
    modalNativo.className = 'pop-modal-v25-native';
    modalNativo.id = 'popModalV25Native';
    modalNativo.replaceChildren(crearV25BodyDom());
    document.body.appendChild(modalNativo);
    configurarAccionesV25(modalNativo);
  }

  modalNativo.classList.remove('hidden');
  document.body.classList.add('pop-armario-open');
  inicializarVentanaArmario(modalNativo);

  const btnEditDirect = modalNativo.querySelector('#btnEditArmarioProps');
  if (btnEditDirect) {
    btnEditDirect.onclick = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      const target = ctx.services.armarioProps;
      if (target) target.abrir(currentArmarioId || 1);
    };
  }
  const btnClose = modalNativo.querySelector('#pop-v25-host-close');
  if (btnClose) btnClose.onclick = cerrarArmarioNativo;

  ctx.pop.__v25DespachadorNativo = async function (type, payload, requestId) {
    try {
      if (type === 'ready') {
        const datos = await cargarDatosNodo(currentArmarioId);
        actualizarCabeceraArmario(datos);
        const applyFn = ctx.pop.applyMapOltData || (ctx.pop.MapOltV25 && ctx.pop.MapOltV25.applyMapOltData);
        if (typeof applyFn === 'function') {
          lastRenderedArmarioId = String(currentArmarioId);
          lastDataSig = firmaDatosNodo(datos);
          applyFn(datos);
          setTimeout(() => {
            if (typeof ctx.pop.switchView === 'function') ctx.pop.switchView('dyn');
            else if (typeof ctx.pop.updateUI === 'function') ctx.pop.updateUI();
            sincronizarLuzAlAbrir();
          }, 40);
        }
      } else if (type === 'sync-connections') {
        const res = await sincronizarConexionesServidor(currentArmarioId, payload);
        armarioDataCache.delete(String(currentArmarioId));
        if (typeof ctx.pop.handleSaveResult === 'function') {
          ctx.pop.handleSaveResult(requestId, { ok: true, guardadas: res.guardadas || 0 });
        }
        if (requestId && !String(requestId).startsWith('auto-') && typeof ctx.pop.toast === 'function') {
          ctx.pop.toast('Conexiones guardadas exitosamente en el servidor');
        }
      } else if (type === 'save-lienzo') {
        await guardarLienzoServidor(currentArmarioId, payload.lienzo);
      } else if (type === 'torch-lock') {
        ctx.pop.__despachandoLuzNativa = true;
        try {
          payload.fuente = 'armario';
          payload.origen = payload.origen || payload.origin || 'Armario OLT / Equipo';
          if (payload.potencia == null && payload.potVal != null) {
            payload.potencia = payload.potVal;
          }
          if (ctx.modules.FTTHLuzGlobal) ctx.modules.FTTHLuzGlobal.activar(payload);
        } finally {
          ctx.pop.__despachandoLuzNativa = false;
        }
      } else if (type === 'torch-unlock') {
        ctx.pop.__despachandoLuzNativa = true;
        try {
          if (ctx.modules.FTTHLuzGlobal) ctx.modules.FTTHLuzGlobal.apagar();
        } finally {
          ctx.pop.__despachandoLuzNativa = false;
        }
      } else if (type === 'comm-toggle') {
        if (ctx.modules.FTTHLuzGlobal) ctx.modules.FTTHLuzGlobal.toggleComunicacion();
      } else if (type === 'equipment-add') {
        const p = payload || {};
        const tipoStr = String(p.tipo || '').toUpperCase();
        const cat = tipoStr === 'SWITCH' ? 'switches' : tipoStr.toLowerCase();
        const list = (ctx.pop.catalogTypes && ctx.pop.catalogTypes[cat]) || [];
        const ratio = Number(p.ratio) || 8;
        let plantilla = p.tipo_id ? (list.find(x => Number(x.id) === Number(p.tipo_id)) || null) : null;
        if (!plantilla) plantilla = list[0] || null;
        const propsP = (plantilla && plantilla.propiedades) || {};
        const puertosOut = tipoStr === 'SPLITTER' ? ratio : (Number(propsP.puertos_pon) || Number(propsP.cantidad_puertos) || Number(propsP.puertos) || (tipoStr === 'OLT' ? 8 : 12));
        const body = {
          tipo: tipoStr === 'SWITCH' ? 'switch' : tipoStr.toLowerCase(),
          tipo_id: p.tipo_id ? Number(p.tipo_id) : (plantilla ? Number(plantilla.id) : null),
          division: tipoStr === 'SPLITTER' ? ('1x' + ratio) : null,
          puertos_out: puertosOut,
          serie: p.nombre || undefined,
          estado: p.estado || 'Implementado',
          etiqueta: p.etiqueta || undefined,
          etiquetas: p.etiqueta ? [p.etiqueta] : undefined,
        };
        const resp = await fetch('/api/elementos/' + currentArmarioId + '/dispositivos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!resp.ok) {
          const errData = await resp.json().catch(() => ({}));
          throw new Error(errData.detail || 'No se pudo guardar el equipo.');
        }
        const datos = await cargarDatosNodo(currentArmarioId);
        const applyFn = ctx.pop.applyMapOltData || (ctx.pop.MapOltV25 && ctx.pop.MapOltV25.applyMapOltData);
        if (typeof applyFn === 'function') {
          lastRenderedArmarioId = String(currentArmarioId);
          lastDataSig = firmaDatosNodo(datos);
          applyFn(datos);
        }
      } else if (type === 'equipment-delete') {
        const p = payload || {};
        const id = Number(p.dispositivo_id);
        if (id) {
          // 1. Sincronizar conexiones restantes primero en el servidor
          if (Array.isArray(p.conexiones)) {
            await sincronizarConexionesServidor(currentArmarioId, { conexiones: p.conexiones }).catch((e) => {
              console.warn('[v25-nativo] Error sincronizando conexiones previas al borrado:', e);
            });
          }
          // 2. Eliminar el dispositivo en backend con forzar=true
          const resp = await fetch('/api/contenedores/' + currentArmarioId + '/dispositivos/' + id + '?forzar=true', { method: 'DELETE' });
          if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            console.error('[v25-nativo] Error al eliminar equipo:', errJson);
            if (typeof ctx.pop.toast === 'function') {
              ctx.pop.toast(errJson.detail || errJson.mensaje_es || 'No se pudo eliminar el equipo en el servidor.', 'err');
            }
          }
          // 3. Invalidar cache del armario y recargar datos limpios
          armarioDataCache.delete(String(currentArmarioId));
          const datos = await cargarDatosNodo(currentArmarioId);
          const applyFn = ctx.pop.applyMapOltData || (ctx.pop.MapOltV25 && ctx.pop.MapOltV25.applyMapOltData);
          if (typeof applyFn === 'function') {
            lastRenderedArmarioId = String(currentArmarioId);
            lastDataSig = firmaDatosNodo(datos);
            applyFn(datos);
          }
        }
      } else if (type === 'cable-delete') {
        const p = payload || {};
        const cid = Number(p.cable_id);
        if (cid) {
          if (Array.isArray(p.conexiones)) {
            await sincronizarConexionesServidor(currentArmarioId, { conexiones: p.conexiones }).catch(() => {});
          }
          const cuerpo = { extremo_A_id: null, extremo_B_id: null, propiedades_instancia: { lado_A: null, lado_B: null } };
          await fetch('/api/elementos/' + cid, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo),
          }).catch(() => {});
          armarioDataCache.delete(String(currentArmarioId));
          const datos = await cargarDatosNodo(currentArmarioId);
          const applyFn = ctx.pop.applyMapOltData || (ctx.pop.MapOltV25 && ctx.pop.MapOltV25.applyMapOltData);
          if (typeof applyFn === 'function') {
            lastRenderedArmarioId = String(currentArmarioId);
            lastDataSig = firmaDatosNodo(datos);
            applyFn(datos);
          }
        }
      }
    } catch (err) {
      console.error('[v25-nativo]', type, err);
      if (typeof ctx.pop.toast === 'function') ctx.pop.toast(err.message, 'err');
      if (type === 'sync-connections' && typeof ctx.pop.handleSaveResult === 'function') {
        ctx.pop.handleSaveResult(requestId, { ok: false, error: err.message });
      }
    }
  };

  ctx.pop._mapaColoresEtiquetas = ctx.pop._mapaColoresEtiquetas || new Map();
  if (!motorInyectado) {
    motorInyectado = true;
    if (typeof __mapoltInitV25Engine === 'function') __mapoltInitV25Engine();
  } else {
    const applyFn = ctx.pop.applyMapOltData || (ctx.pop.MapOltV25 && ctx.pop.MapOltV25.applyMapOltData);
    if (typeof applyFn === 'function') {
      const cached = armarioDataCache.get(String(currentArmarioId));
      if (cached) {
        actualizarCabeceraArmario(cached);
        lastRenderedArmarioId = String(currentArmarioId);
        lastDataSig = firmaDatosNodo(cached);
        applyFn(cached);
      }
      // Forzar montaje y dibujo inmediato del papel dinámico
      setTimeout(() => {
        if (typeof ctx.pop.switchView === 'function') {
          ctx.pop.switchView('dyn');
        } else if (typeof ctx.pop.updateUI === 'function') {
          ctx.pop.updateUI();
        }
        sincronizarLuzAlAbrir();
      }, 50);

      // Refrescar en segundo plano
      cargarDatosNodo(currentArmarioId).then(d => {
        actualizarCabeceraArmario(d);
        const nuevaFirma = firmaDatosNodo(d);
        if (nuevaFirma !== lastDataSig) {
          lastRenderedArmarioId = String(currentArmarioId);
          lastDataSig = nuevaFirma;
          applyFn(d);
        }
        sincronizarLuzAlAbrir();
        if (typeof ctx.pop.updateUI === 'function') ctx.pop.updateUI();
      }).catch(console.error);
    }
  }
}

export function cerrarArmarioNativo() {
  document.body.classList.remove('pop-armario-open');
  if (modalNativo) modalNativo.classList.add('hidden');
  const backdrop = document.getElementById('popModalV25Backdrop');
  if (backdrop) backdrop.classList.add('hidden');
  // Ocultar leyendas y menús exclusivos del lienzo interno del armario para que no queden sobre el mapa
  if (ctx.services.ui) {
    if (typeof ctx.services.ui.setCommData === 'function') ctx.services.ui.setCommData({ commOn: false, rows: [] });
    if (typeof ctx.services.ui.closeSlotConfig === 'function') ctx.services.ui.closeSlotConfig();
    if (typeof ctx.services.ui.closeSignalConfig === 'function') ctx.services.ui.closeSignalConfig();
    if (typeof ctx.services.ui.closeLineMenu === 'function') ctx.services.ui.closeLineMenu();
  }
  ['commLegend', 'hoverTrace', 'lineMenu', 'cableConnMenu', 'ozDynNodeMenu'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
  if (ctx.modules.FTTHLuzGlobal && typeof ctx.modules.FTTHLuzGlobal.getEstado === 'function') {
    const st = ctx.modules.FTTHLuzGlobal.getEstado();
    if (st && st.activa && typeof ctx.modules.FTTHLuzGlobal.mostrarVentanaTorch === 'function') {
      ctx.modules.FTTHLuzGlobal.mostrarVentanaTorch(st);
    }
  }
}

ctx.pop.abrirPropsArmario = function(ev) {
  if (ev) {
    try { ev.preventDefault(); ev.stopPropagation(); } catch (_) {}
  }
  const aid = (typeof currentArmarioId !== 'undefined' && currentArmarioId) ? currentArmarioId : 1;
  const target = ctx.services.armarioProps;
  if (target) {
    target.abrir(aid);
  }
};
ctx.pop.abrirArmarioNativo = abrirArmarioNativo;
ctx.pop.cerrarArmarioNativo = cerrarArmarioNativo;


function inicializarVentanaArmario(el) {
  if (el.__ventanaInit) return;
  el.__ventanaInit = true;

  // 1. Maximizar / Reducir sin animación
  const btnMax = el.querySelector('#pop-v25-btn-maximize');
  if (btnMax) {
    btnMax.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const isMax = el.classList.toggle('is-maximized');
      const icono = document.createElement('i');
      icono.className = isMax
        ? 'fa-solid fa-down-left-and-up-right-to-center'
        : 'fa-solid fa-up-right-and-down-left-from-center';
      btnMax.replaceChildren(icono);
      btnMax.title = isMax ? 'Reducir ventana' : 'Maximizar ventana';
      if (typeof ctx.pop.redraw === 'function') ctx.pop.redraw();
      if (typeof ctx.pop.applyZoom === 'function') ctx.pop.applyZoom();
    };
  }

  // Modal en pantalla completa como antes (sin dragging de ventana)

  // 3. Panel lateral derecho (Right Dock)
  const dock = el.querySelector('#v25RightDock');
  const tabs = el.querySelectorAll('#v25DockTabs .v25-dock-tab');
  const pages = {
    info: el.querySelector('#v25DockPageInfo'),
    history: el.querySelector('#v25DockPageHistory'),
    images: el.querySelector('#v25DockPageImages'),
    pending: el.querySelector('#v25DockPagePending'),
  };

  tabs.forEach(tab => {
    tab.onclick = () => {
      const key = tab.dataset.dockTab;
      tabs.forEach(t => t.classList.toggle('is-active', t === tab));
      Object.entries(pages).forEach(([k, page]) => {
        if (page) page.classList.toggle('is-active', k === key);
      });
    };
  });

  // Dock Resizer
  const resizer = el.querySelector('#v25DockResizer');
  if (resizer && dock) {
    let isResizing = false, startRX = 0, startRW = 0;
    resizer.addEventListener('mousedown', (e) => {
      isResizing = true;
      startRX = e.clientX;
      startRW = dock.offsetWidth;
      document.body.style.cursor = 'ew-resize';
      const onMouseMove = (ev) => {
        if (!isResizing) return;
        const delta = startRX - ev.clientX;
        const newW = Math.max(240, Math.min(600, startRW + delta));
        dock.style.width = newW + 'px';
        if (typeof ctx.pop.applyZoom === 'function') ctx.pop.applyZoom();
      };
      const onMouseUp = () => {
        isResizing = false;
        document.body.style.cursor = '';
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
      };
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  }

  // File upload preview in Images tab
  const fileInput = el.querySelector('#v25DockFileInput');
  const preview = el.querySelector('#v25DockImagesPreview');
  if (fileInput && preview) {
    fileInput.onchange = (e) => {
      const files = Array.from(e.target.files || []);
      files.forEach(f => {
        const reader = new FileReader();
        reader.onload = (re) => {
          const img = document.createElement('img');
          img.src = re.target.result;
          img.style.cssText = 'width:64px;height:64px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;';
          preview.appendChild(img);
        };
        reader.readAsDataURL(f);
      });
      if (typeof ctx.pop.toast === 'function') ctx.pop.toast(`📷 ${files.length} imagen(es) agregada(s)`);
    };
  }
}

ctx.pop.v25ToggleRightDock = function(force) {
  const dock = document.getElementById('v25RightDock');
  if (!dock) return;
  const isCol = typeof force === 'boolean' ? !force : !dock.classList.contains('is-collapsed');
  dock.classList.toggle('is-collapsed', isCol);
  if (typeof ctx.pop.applyZoom === 'function') setTimeout(ctx.pop.applyZoom, 50);
};

ctx.pop.v25SelectElement = function(item) {
  const dock = document.getElementById('v25RightDock');
  if (dock && dock.classList.contains('is-collapsed')) {
    dock.classList.remove('is-collapsed');
  }
  const tabInfo = document.querySelector('#v25DockTabs [data-dock-tab="info"]');
  if (tabInfo) tabInfo.click();

  const titleEl = document.getElementById('v25DockInfoTitle');
  const descEl = document.getElementById('v25DockInfoDesc');
  const detEl = document.getElementById('v25DockInfoDetails');
  if (!titleEl || !detEl) return;

  if (!item) {
    titleEl.textContent = 'Propiedades de Splitter / Elemento';
    descEl.textContent = 'Haz clic en un splitter, cable u otro equipo del diagrama para ver y gestionar sus propiedades aquí.';
    detEl.style.display = 'none';
    detEl.replaceChildren();
    return;
  }

  detEl.style.display = 'flex';
  detEl.replaceChildren();

  const isSplitter = item.tipo === 'SPLITTER';
  const isCable = item.hilos != null || item.capacidad != null;
  const isEquipo = !isCable && item.tipo;

  titleEl.textContent = item.nombre || (isSplitter ? 'Splitter' : isCable ? 'Cable' : 'Equipo');
  descEl.textContent = isSplitter
    ? `Splitter ${item.clase || 'AF'} · División 1:${item.ratio || (typeof splitN === 'function' ? splitN(item.id) : 8)}`
    : isCable
    ? `Cable de ${item.hilos || 0} hilos`
    : `${item.tipo || 'Equipo'} (${item.tamano || 1}U)`;

  const addRow = (label, val) => {
    const row = document.createElement('div');
    row.className = 'v25-dock-prop-row';
    const labelEl = document.createElement('span');
    labelEl.className = 'v25-dock-prop-label';
    labelEl.textContent = String(label ?? '');
    const valEl = document.createElement('span');
    valEl.className = 'v25-dock-prop-val';
    valEl.textContent = String(val ?? '');
    row.replaceChildren(labelEl, valEl);
    detEl.appendChild(row);
  };

  if (isSplitter) {
    const outN = item.ratio || (typeof splitN === 'function' ? splitN(item.id) : 8);
    const loss = item.loss != null ? item.loss : (typeof splitLoss === 'function' ? splitLoss(item.id) : 10.7);
    addRow('Tipo', 'SPLITTER');
    addRow('Clase', item.clase || 'AF');
    addRow('División', `1:${outN}`);
    addRow('Atenuación', `-${Number(loss).toFixed(1)} dB`);
    addRow('Conexión Clientes', item.clase === 'AC' ? 'Permitida (AC)' : 'No permitida (AF Primario)');
    addRow('Estado', item.estado || 'Operativo');
    addRow('Gabinete', item.cabId && typeof cabName === 'function' ? cabName(item.cabId) : 'Rack');
  } else if (isCable) {
    addRow('Tipo', 'CABLE ÓPTICO');
    addRow('Hilos totales', item.hilos || 0);
    addRow('Hilos usados', typeof cableUsedCount === 'function' ? cableUsedCount(item) : '-');
    addRow('Gabinete / Pos', item.cabId && typeof cabName === 'function' ? cabName(item.cabId) : 'Entrada');
  } else if (isEquipo) {
    addRow('Tipo', item.tipo);
    addRow('Tamaño', `${item.tamano || 1}U`);
    addRow('Estado', item.estado || 'Operativo');
    addRow('Gabinete', item.cabId && typeof cabName === 'function' ? cabName(item.cabId) : 'Rack');
  }

  const btnEdit = document.createElement('button');
  btnEdit.type = 'button';
  btnEdit.className = 'btn dark sm';
  btnEdit.style.cssText = 'margin-top:10px;width:100%;padding:6px;';
  btnEdit.textContent = 'Editar propiedades del elemento';
  btnEdit.onclick = () => {
    if (isCable) {
      if (typeof openCablePropsModal === 'function') openCablePropsModal(item.id);
    } else {
      if (typeof openEditModal === 'function') openEditModal(item.id);
    }
  };
  detEl.appendChild(btnEdit);
};
