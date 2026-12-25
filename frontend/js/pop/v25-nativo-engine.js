// --- MOTOR GRAFICO Y CONEXIONES DE POP_GESTOR_V25.HTML ---

const $=id=>((document.getElementById("popModalV25Native")&&document.getElementById("popModalV25Native").querySelector("#"+id))||document.getElementById(id));
let triggerAutoSave = () => {};
function domEl(tag, props, ...hijos) {
  const el = document.createElement(tag);
  if (props) {
    for (const k of Object.keys(props)) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'text') el.textContent = String(v);
      else if (k === 'attrs') {
        for (const [a, val] of Object.entries(v)) {
          if (val != null && val !== false) el.setAttribute(a, String(val));
        }
      } else if (k in el && k !== 'list') {
        try { el[k] = v; } catch (_) { el.setAttribute(k, String(v)); }
      } else {
        el.setAttribute(k, String(v));
      }
    }
  }
  for (const h of hijos.flat()) {
    if (h == null || h === false) continue;
    el.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
  return el;
}


const v25eNum=v=>{const s=String(v??'').trim();if(s!==''&&/^-?\d+$/.test(s)){const n=Number(s);if(Number.isSafeInteger(n))return n;}return v;};
function v25eEjecutar(accion,el,ev,arg,arg2,arg3){
  switch(accion){
    case 'go-cab': goCab(arg); break;
    case 'open-cable-modal': openCableModal(); break;
    case 'select-cable': selectCable(arg); break;
    case 'move-cable': moveCable(arg); break;
    case 'delete-cable': deleteCable(arg); break;
    case 'select-cab': selectCab(arg); break;
    case 'open-cab-modal': openCabModal(); break;
    case 'edit-current-cab': openCabModal(currentCabId); break;
    case 'delete-current-cab': deleteCabinet(currentCabId); break;
    case 'move-equipment': moveEquipment(v25eNum(arg)); break;
    case 'delete-equipment': deleteEquipment(v25eNum(arg)); break;
    case 'edit-olt-slot': editOltSlot(v25eNum(arg),v25eNum(arg2)); break;
    case 'toggle-odf-tray': toggleDynBandejaOdf(v25eNum(arg),v25eNum(arg2)); break;
    case 'toggle-odf-face-b': toggleODFFaceB(v25eNum(arg)); break;
    case 'open-cable-props': openCablePropsModal(arg); break;
    case 'toggle-all-odf-trays': toggleAllOdfTrays(v25eNum(arg),v25eNum(arg2)); break;
    case 'select-dyn-cab': selectDynCab(arg); break;
    case 'close-dyn-modal': closeDynModal(); break;
    case 'torch-clear': torchClear(); break;
    case 'matrix-cancel-selection': matrixCancelSelection(); break;
    case 'eliminar-conexion-menu': eliminarConexionDelMenu(); break;
    case 'editar-trazabilidad-menu': editarTrazabilidadDelMenu(); break;
    case 'toggle-matrix-panel':
      if(ev.type==='keydown'){if(ev.key!=='Enter'&&ev.key!==' ')break;ev.preventDefault();}
      toggleMatrixPanel(arg); break;
    case 'open-edit-modal': openEditModal(v25eNum(arg)); break;
    case 'focus-matrix-panel': focusMatrixPanel(arg); break;
    case 'set-matrix-cab': setMatrixCab(arg); break;
    case 'toggle-matrix-cab': toggleMatrixCab(arg); break;
    case 'torch-lock-cid': if(typeof torchSetLock==='function')torchSetLock({cid:v25eNum(arg)}); break;
    case 'clear-history': clearHistory(); break;
    case 'filter-matrix-items': filterMatrixItems(el.value); break;
    case 'clear-matrix-search': {filterMatrixItems('');const i=document.getElementById('matrixSearchInput');if(i)i.value='';break;}
    case 'set-matrix-status': setMatrixStatusFilter(arg); break;
    case 'matrix-expand-all': matrixExpandAll(); break;
    case 'matrix-collapse-all': matrixCollapseAll(); break;
    case 'set-ed-tab': if(typeof window._setEdTab==='function')window._setEdTab(arg); break;
    case 'remove-modal-tag': if(typeof window._removeModalTag==='function')window._removeModalTag(v25eNum(arg)); break;
    case 'toggle-comm': toggleComm(); break;
    case 'remove-edit-slot-modal': {const m=$('editSlotModal');if(m)m.remove();break;}
    case 'matrix-expand-buffers': ev.preventDefault(); if(typeof window.matrixExpandBuffers==='function')window.matrixExpandBuffers(arg,v25eNum(arg2),arg3==='1'); break;
    case 'toggle-matrix-buffer-ui': if(typeof window.toggleMatrixBufferUI==='function')window.toggleMatrixBufferUI(el,arg,v25eNum(arg2)); break;
    case 'toggle-rack-buffer-ui': if(typeof window.toggleRackBufferUI==='function')window.toggleRackBufferUI(arg,v25eNum(arg2)); break;
    default: break;
  }
}
function v25eDespachar(ev){
  const objetivo=ev.target instanceof Element?ev.target:null;
  if(!objetivo||!objetivo.closest)return;
  const attr='data-v25e-'+ev.type;
  const stopEl=objetivo.closest('[data-v25e-stop]');
  let accionEl=objetivo.closest('['+attr+']');
  if(accionEl&&stopEl&&!stopEl.contains(accionEl))accionEl=null;
  if(!accionEl&&!stopEl)return;
  if(accionEl){
    v25eEjecutar(accionEl.getAttribute(attr),accionEl,ev,accionEl.getAttribute('data-v25e-arg'),accionEl.getAttribute('data-v25e-arg2'),accionEl.getAttribute('data-v25e-arg3'));
  }
  if(stopEl){ev.stopPropagation();ev.stopImmediatePropagation();}
}
['click','keydown','input'].forEach(tipo=>document.addEventListener(tipo,v25eDespachar,true));
function v25eOpcion(valor,texto,seleccionado){
  const o=document.createElement('option');
  o.value=String(valor);
  o.textContent=String(texto??'');
  if(seleccionado)o.selected=true;
  return o;
}
function v25eFijarBoton(btn,icono,texto){
  const s=document.createElement('span');
  s.textContent=icono;
  btn.replaceChildren(s,document.createTextNode(' '+texto));
}
function v25eEl(tag,props,...hijos){
  const el=document.createElement(tag);
  if(props){
    for(const k of Object.keys(props)){
      const v=props[k];
      if(v==null||v===false)continue;
      if(k==='class')el.className=v;
      else if(k==='style')el.style.cssText=v;
      else if(k==='text')el.textContent=String(v);
      else if(k==='attrs'){for(const [a,val] of Object.entries(v)){if(val!=null&&val!==false)el.setAttribute(a,String(val));}}
      else if(k in el&&k!=='list'){try{el[k]=v;}catch(_){el.setAttribute(k,String(v));}}
      else el.setAttribute(k,String(v));
    }
  }
  for(const h of hijos.flat()){if(h==null||h===false)continue;el.append(h instanceof Node?h:document.createTextNode(String(h)));}
  return el;
}
function v25eSvgEl(tag,attrs){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  if(attrs)for(const [k,v] of Object.entries(attrs)){if(v!=null&&v!==false)el.setAttribute(k,String(v));}
  return el;
}


const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

const FIBER_COLORS=[

 {nombre:'Azul',hex:'#3b82f6',t:'#fff'},{nombre:'Naranja',hex:'#f97316',t:'#000'},{nombre:'Verde',hex:'#16a34a',t:'#fff'},{nombre:'Marrón',hex:'#92400e',t:'#fff'},

 {nombre:'Gris',hex:'#9ca3af',t:'#000'},{nombre:'Blanco',hex:'#ffffff',t:'#000'},{nombre:'Rojo',hex:'#ef4444',t:'#fff'},{nombre:'Negro',hex:'#111111',t:'#fff'},

 {nombre:'Amarillo',hex:'#facc15',t:'#000'},{nombre:'Violeta',hex:'#a855f7',t:'#fff'},{nombre:'Rosa',hex:'#f472b6',t:'#000'},{nombre:'Cian',hex:'#22d3ee',t:'#000'},

 {nombre:'Reserva',hex:'#cbd5e1',t:'#000'},{nombre:'Reserva',hex:'#cbd5e1',t:'#000'},{nombre:'Reserva',hex:'#cbd5e1',t:'#000'},{nombre:'Reserva',hex:'#cbd5e1',t:'#000'}];

/* ---- gabinetes y cables (POP → Gabinete → Equipo) ---- */

const CAB_CATALOG=[{tipo:'Rack de piso 19"',sizes:[42,24,12]},{tipo:'Rack mural',sizes:[12,9,6]},{tipo:'Gabinete exterior / poste',sizes:[6,4]}];

const CAB_COLORS=['#2563eb','#0891b2','#059669','#d97706','#7c3aed','#db2777','#475569'];

const CABLE_SIZES=[4,8,12,16,24,48,96];

let cabinets=[{id:'g1',nombre:'Gabinete 1',tipo:'Rack de piso 19"',u:12}];

let cables=[];

let currentCabId='g1',currentCableId='C-GEN',matrixCab='all',dynCab='all';

const TYPE_COLOR={CABLE:'#e08600',OLT:'#09192d',SWITCH:'#1fa84f',SPLITTER:'#e08600',ODF:'#0071e3'};

const LINE_COLOR={SWITCH:'#0071e3',OLT:'#1fa84f',SPLITTER:'#e08600'};

const PORT_BG={OLT:'#d9f2e4',SWITCH:'#d6ebfb',SPLITTER:'#fde9c4',ODF:'#e3ecff'};



let equipmentData=[];

equipmentData.forEach(e=>{e.cabId='g1';e.etiqueta='';e.estado='Implementado';});

/* ---- catálogo de splitters: AF = primario (feeder, recibe de PON/calle) · AC = cliente (cuelga de un AF) ---- */

const SPLIT_CLASS={AF:'AF · Primario (feeder)',AC:'AC · Cliente'};

const SPLIT_LOSS={2:3.7,4:7.3,8:10.7,16:14.0,32:17.5,64:21.0};   // dB típicos de splitter PLC balanceado 1:N (editables por equipo)

const SPLIT_MODELS=[2,4,8,16,32,64];

const ESTADOS=['Implementado','En proyecto','Certificado'];

{const sp=equipmentData.find(e=>e.tipo==='SPLITTER');if(sp){sp.clase='AF';sp.ratio=16;sp.loss=null;sp.nota='';}}

const eqById=id=>equipmentData.find(e=>String(e.id)===String(id));

const splitN=id=>{const e=eqById(id);return e&&e.ratio?e.ratio:8;};

const splitLoss=id=>{const e=eqById(id);return e?(e.loss!=null?e.loss:(SPLIT_LOSS[e.ratio]??LOSS.splitter)):LOSS.splitter;};

const splitName=(clase,ratio)=>`Splitter ${clase} 1:${ratio}`;

function getEqTags(e){

  if(!e) return [];

  const set = new Set();

  if(Array.isArray(e.etiquetas)) e.etiquetas.forEach(t => { if(t && typeof t==='string' && t.trim()) set.add(t.trim()); });

  if(e.etiqueta && typeof e.etiqueta==='string' && e.etiqueta.trim()) set.add(e.etiqueta.trim());

  if(e.propiedades){

    if(Array.isArray(e.propiedades.etiquetas)) e.propiedades.etiquetas.forEach(t => { if(t && typeof t==='string' && t.trim()) set.add(t.trim()); });

    if(e.propiedades.etiqueta && typeof e.propiedades.etiqueta==='string' && e.propiedades.etiqueta.trim()) set.add(e.propiedades.etiqueta.trim());

  }

  return [...set];

}


window._mapaColoresEtiquetas = window._mapaColoresEtiquetas || new Map();
var _mapaColoresEtiquetas = window._mapaColoresEtiquetas;

function registrarColorEtiqueta(nombre, color) {
  if (!nombre || !color) return;
  const mapa = window._mapaColoresEtiquetas || (window._mapaColoresEtiquetas = new Map());
  mapa.set(String(nombre).trim().toLowerCase(), color);
}
window.registrarColorEtiqueta = registrarColorEtiqueta;

async function cargarCatalogoEtiquetasEngine() {
  try {
    const pid = window.currentProjectId || 1;
    const res = await fetch(`/api/etiquetas?proyecto_id=${pid}`);
    if (res.ok) {
      const list = await res.json();
      window._catalogoEtiquetas = list;
      if (window.parent) window.parent._catalogoEtiquetas = list;
      const mapa = window._mapaColoresEtiquetas || (window._mapaColoresEtiquetas = new Map());
      list.forEach(e => {
        if (e.nombre && e.color) {
          mapa.set(String(e.nombre).trim().toLowerCase(), e.color);
        }
      });
      if (typeof updateUI === 'function') updateUI();
    }
  } catch (_) {}
}

function getTagColor(name, entity) {
  if (!name) return '#0284c7';
  const norm = String(name).trim().toLowerCase();
  if (entity) {
    if (entity.etiquetas_colores && entity.etiquetas_colores[name]) return entity.etiquetas_colores[name];
    if (entity.etiquetas_colores && entity.etiquetas_colores[norm]) return entity.etiquetas_colores[norm];
    if (entity.cable_tipo && entity.cable_tipo.etiquetas_colores && entity.cable_tipo.etiquetas_colores[name]) return entity.cable_tipo.etiquetas_colores[name];
    if (entity.cable_tipo && entity.cable_tipo.etiquetas_colores && entity.cable_tipo.etiquetas_colores[norm]) return entity.cable_tipo.etiquetas_colores[norm];
    if (entity.propiedades && entity.propiedades.etiquetas_colores && entity.propiedades.etiquetas_colores[name]) return entity.propiedades.etiquetas_colores[name];
  }
  const mapa = window._mapaColoresEtiquetas || (window.parent && window.parent._mapaColoresEtiquetas);
  if (mapa && mapa.has && mapa.has(norm)) {
    return mapa.get(norm);
  }
  const list = window._catalogoEtiquetas || (window.parent && window.parent._catalogoEtiquetas);
  if (Array.isArray(list)) {
    const f = list.find(x => (x.nombre || '').trim().toLowerCase() === norm);
    if (f && f.color) {
      if (mapa && mapa.set) mapa.set(norm, f.color);
      return f.color;
    }
  }
  if ((!mapa || mapa.size === 0) && !window.__cargandoEtiquetasEngine) {
    window.__cargandoEtiquetasEngine = true;
    cargarCatalogoEtiquetasEngine().finally(() => { window.__cargandoEtiquetasEngine = false; });
  }
  return '#0284c7';
}

function eqTagsHtml(e){
  const tags = getEqTags(e);
  if(!tags.length) return '';
  return tags.map(t => {
    const col = getTagColor(t, e);
    return `<span class="eqtag" title="Etiqueta: ${escapeMatrixText(t)}" style="display:inline-flex;align-items:center;gap:4.5px;background:#ffffff;border:1px solid #cbd5e1;padding:2px 7px;border-radius:6px;margin:1px;box-shadow:0 1px 2px rgba(0,0,0,0.05);"><span style="width:7px;height:7px;border-radius:50%;background:${col};display:inline-block;flex-shrink:0;"></span><span style="color:#0f172a;font-size:9.5px;font-weight:700;">${escapeMatrixText(t)}</span></span>`;
  }).join('');
}

function eqTagsNodes(e){
  const tags = getEqTags(e);
  if(!tags.length) return [];
  return tags.map(t => {
    const col = getTagColor(t, e);
    return domEl('span', {
      class: 'eqtag',
      title: `Etiqueta: ${t}`,
      style: 'display:inline-flex;align-items:center;gap:4.5px;background:#ffffff;border:1px solid #cbd5e1;padding:2px 7px;border-radius:6px;margin:1px;box-shadow:0 1px 2px rgba(0,0,0,0.05);',
    },
      domEl('span', { style: `width:7px;height:7px;border-radius:50%;background:${col};display:inline-block;flex-shrink:0;` }),
      domEl('span', { style: 'color:#0f172a;font-size:9.5px;font-weight:700;', text: t }));
  });
}

function eqBadgesNodes(e){
  const estado = e.estado || 'Implementado';
  return [
    ...eqTagsNodes(e),
    domEl('span', { class: `est e-${estado.replace(/\s/g,'')}`, text: estado }),
  ];
}

const eqMeta=e=>`${e.estado||'Implementado'}${getEqTags(e).length?' · '+getEqTags(e).join(', '):''}`;

let EQUIP_COLOR='#dae2e1';   // un solo color para todo lo que va del origen / cara A hacia equipos (editable arriba)

const LOSS={conn:0.3,splice:0.1,splitter:10.7};          // dB teóricos (editables)

const TX_DEFAULT={OLT:3,SWITCH:-2,SPLITTER:0,ODF:0,CABLE:0};   // dBm por defecto en un origen

const originTx={};

let energy=new Map();

let connections=[],connSeq=0,selectedEndpoint=null,forcedOrigin=null,currentView='dyn';



/* ---------- modelo ---------- */

const EP=new Map();

function mkEp(eqId,type,port,face=null,extra={}){const key=`${eqId}|${type}|${face||'-'}|${port}`;const ep={eqId,type,port,face,extra,key};EP.set(key,ep);return ep;}

const eqOf=ep=>equipmentData.find(e=>String(e.id)===String(ep.eqId));

const cableById=id=>cables.find(c=>String(c.id)===String(id));
window.cableById=cableById;
try { Object.defineProperty(window, 'cables', { get: () => cables, set: (v) => { cables = v; }, configurable: true }); } catch(_) { window.cables = cables; }
try { Object.defineProperty(window, 'equipmentData', { get: () => equipmentData, set: (v) => { equipmentData = v; }, configurable: true }); } catch(_) { window.equipmentData = equipmentData; }
window.cableById = cableById;
window.updateUI = updateUI;
window.updateUI=updateUI;

const cabById=id=>cabinets.find(c=>c.id===id);

const cabNameOf=id=>{const c=cabById(id);return c?c.nombre:'—';};

const cabColorOf=id=>CAB_COLORS[Math.max(0,cabinets.findIndex(c=>c.id===id))%CAB_COLORS.length];

const eqsOf=cabId=>equipmentData.filter(e=>e.cabId===cabId);

const cabUsed=id=>eqsOf(id).reduce((n,e)=>n+e.tamano,0);

function hiloInfo(cable,i){
  if(cable && Array.isArray(cable.fibras) && cable.fibras[i]){
    const f=cable.fibras[i];
    if(f && f.color_hex){
      const tuboStr=f.tubo_no!=null?` · Tubo ${f.tubo_no}`:'';
      return {nombre:(f.color||f.nombre||`Hilo ${i+1}`)+tuboStr, hex:f.color_hex, t:1};
    }
  }
  if(cable && cable.hilos===16)return FIBER_COLORS[i%16]||FIBER_COLORS[i%12];
  const perBuf=Number(cable && cable.cable_tipo && cable.cable_tipo.propiedades && (cable.cable_tipo.propiedades.fibrasLoose||cable.cable_tipo.propiedades.fibras_por_tubo))||12;
  const c=FIBER_COLORS[i%perBuf]||FIBER_COLORS[i%12];
  const tubo=Math.floor(i/perBuf)+1;
  return{nombre:c.nombre+(cable && cable.hilos>perBuf?` · Tubo ${tubo}`:''),hex:c.hex,t:c.t};
}

function hiloEp(cable,i){const h=hiloInfo(cable,i);return mkEp(cable.id,'CABLE',`Hilo ${i+1}`,null,{name:cable.nombre,hex:h.hex});}

/* Identificador global de gabinete de un extremo: cable → su gabinete dueño · equipo → su gabinete */

const rackIdOf=ep=>{if(!ep)return null;if(ep.type==='CABLE'){const k=cableById(ep.eqId);return k?k.cabId:null;}const e=eqOf(ep);return e?e.cabId:null;};

const connMeta=c=>{const s=rackIdOf(c.from),t=rackIdOf(c.to);return{source_rack_id:s,target_rack_id:t,inter:!!(s&&t&&s!==t)};};

const cableUsedCount=k=>connections.filter(c=>(c.from.type==='CABLE'&&String(c.from.eqId)===String(k.id))||(c.to.type==='CABLE'&&String(c.to.eqId)===String(k.id))).length;

function epLabel(ep){

  if(ep.type==='CABLE')return `${cableById(ep.eqId)?cableById(ep.eqId).nombre:'Cable'} · ${ep.port}`;

  const eq0=eqOf(ep),n=(cabinets.length>1&&eq0&&cabById(eq0.cabId)?cabById(eq0.cabId).nombre+' › ':'')+(eq0?eq0.nombre:ep.type);

  return ep.type==='ODF'?`${n} · P${ep.port} cara ${ep.face}`:`${n} · ${ep.port}`;

}

const connOf=ep=>connections.find(c=>c.from.key===ep.key||c.to.key===ep.key)||null;

const otherEnd=ep=>{const c=connOf(ep);return c?(c.from.key===ep.key?c.to:c.from):null};

const typeColor=ep=>ep.type==='CABLE'&&ep.extra.hex?ep.extra.hex:TYPE_COLOR[ep.type]||'#666';

function baseColor(a,b){

  for(const t of ['SWITCH','OLT','SPLITTER']) if(a.type===t||b.type===t) return LINE_COLOR[t];

  if(a.type==='CABLE'&&a.extra.hex) return a.extra.hex;

  if(b.type==='CABLE'&&b.extra.hex) return b.extra.hex;

  return '#666';

}

function connColor(c){const ce=cableEnd(c);return ce?ce.extra.hex:EQUIP_COLOR;}   // hilo→cara B: color del hilo · resto: color de equipos

const TX_KIND={PON:3,SFP:-2,RJ45:0,HILO:-2};   // dBm por defecto en un origen según el tipo de puerto

const getTx=ep=>originTx[ep.key]!==undefined?originTx[ep.key]:(TX_KIND[portInfo(ep).kind]??0);

const fmt=v=>`${v>0?'+':''}${v.toFixed(1)}`;

const isOriginEp=ep=>connections.some(c=>c.origin&&c.from.key===ep.key);

/* Recorre la red desde cada puerto marcado ORIGEN y calcula la potencia que llega a cada tramo */

function computeEnergy(){

  const res=new Map();

  const walk=(cur,p,seen,dom,cu)=>{

    const c=connOf(cur);if(!c||seen.has(c.id))return;seen.add(c.id);

    const end=c.from.key===cur.key?c.to:c.from,pw=p-LOSS.conn;

    if(!res.has(c.id))res.set(c.id,{start:cur,end,power:pw,domain:dom,copper:cu});

    if(end.type==='ODF')walk(mkEp(end.eqId,'ODF',end.port,end.face==='A'?'B':'A',end.extra),pw-LOSS.splice,seen,dom,cu);

    else if(end.type==='SPLITTER'&&end.port==='IN')for(let i=1;i<=splitN(end.eqId);i++)walk(mkEp(end.eqId,'SPLITTER',`OUT ${i}`),pw-splitLoss(end.eqId),seen,dom,cu);

  };

  connections.filter(c=>c.origin).forEach(oc=>walk(oc.from,getTx(oc.from),new Set(),domainOfOrigin(oc),portInfo(oc.from).media==='cobre'));

  return res;

}

/* cadena = todo lo alcanzable: conexiones + paso interno ODF (A↔B) + splitter (IN↔OUT) */

function chainOf(ep){

  const seen=new Set([ep.key]),q=[ep],add=e=>{if(!seen.has(e.key)){seen.add(e.key);q.push(e);}};

  while(q.length){const e=q.pop(),o=otherEnd(e);if(o)add(o);

    if(e.type==='ODF')add(mkEp(e.eqId,'ODF',e.port,e.face==='A'?'B':'A',e.extra));

    if(e.type==='SPLITTER'){if(e.port==='IN'){for(let i=1;i<=splitN(e.eqId);i++)add(mkEp(e.eqId,'SPLITTER',`OUT ${i}`));}else add(mkEp(e.eqId,'SPLITTER','IN'));}}

  return seen;

}

const originsIn=(...eps)=>{const out=new Map();eps.forEach(ep=>{const s=chainOf(ep);connections.filter(c=>c.origin&&s.has(c.from.key)).forEach(c=>out.set(c.from.key,c.from));});return[...out.values()];};

/* =====================================================================

   NÚCLEO DE CONEXIONES  (sin DOM · portable a Map OLT)

   1) PORT_TABLE: rol y dominio de cada puerto  → agregar un equipo/marca = agregar filas aquí

   2) validateStep(a,b,opt): ÚNICO validador (hover, clic, arrastre, edición, carga de proyecto)

   3) dominios: ACCESO (PON) y ENLACE (datos). Una cadena hereda el dominio de su origen.

   ===================================================================== */

const PORT_TABLE=[

 {type:'OLT',   match:/^PON/,  kind:'PON',  domain:'ACCESO',active:true, origin:true, media:'fibra'},

 {type:'OLT',   match:/^SFP/,  kind:'SFP',  domain:'ENLACE',active:true, origin:true, media:'fibra'},

 {type:'OLT',   match:/^RJ45/, kind:'RJ45', domain:'ENLACE',active:true, origin:true, media:'cobre'},

 {type:'SWITCH',match:/^SFP/,  kind:'SFP',  domain:'ENLACE',active:true, origin:true, media:'fibra'},

 {type:'SWITCH',match:/^RJ45/, kind:'RJ45', domain:'ENLACE',active:true, origin:true, media:'cobre'},

 {type:'CABLE', match:/./,     kind:'HILO', domain:null,    active:false,origin:true, needsSignal:true},

 {type:'ODF',   match:/./,     kind:'ODF',  domain:null,    active:false,origin:false},

 {type:'SPLITTER',match:/./,   kind:'SPLITTER',domain:null, active:false,origin:false}];

const portInfo=ep=>PORT_TABLE.find(r=>r.type===ep.type&&r.match.test(String(ep.port)))||{kind:'?',domain:null,active:false,origin:false};

/* umbrales de potencia por dominio (dBm): fuera de rango = chip rojo */

const DOMAIN={ACCESO:{label:'ACCESO · PON',min:-28,max:null},ENLACE:{label:'ENLACE · datos',min:-14.4,max:0.5}};

const DOMAIN_MSG='No se pueden mezclar señales de ACCESO (PON) con ENLACE de datos. Una PON nunca va directo al switch/core: el core solo recibe señal de los SFP de la OLT.';

const bad=msg=>({ok:false,msg});

function powerState(en){

  if(!en||en.copper)return'ok';const t=DOMAIN[en.domain]||DOMAIN.ACCESO;

  if(t.min!=null&&en.power<t.min)return'low';if(t.max!=null&&en.power>t.max)return'high';return'ok';

}

function originConnOf(ep){const s=chainOf(ep);return connections.find(c=>c.origin&&s.has(c.from.key))||null;}

const domainOfOrigin=oc=>portInfo(oc.from).domain||oc.signal||null;

const chainDomain=ep=>{const oc=originConnOf(ep);return oc?domainOfOrigin(oc):null;};

function activeDomains(ep){const out=new Set();chainOf(ep).forEach(k=>{const e=EP.get(k);if(e){const pi=portInfo(e);if(pi.active&&pi.domain)out.add(pi.domain);}});return out;}

function canBeOrigin(ep,signal){

  const pi=portInfo(ep);

  if(!pi.origin)return bad('El origen debe ser una PON/SFP/RJ45 de OLT o switch, o un hilo de cable. El ODF y el splitter solo transmiten la señal.');

  if(isOriginEp(ep))return{ok:true};

  const o=originsIn(ep).filter(x=>portInfo(x).active||!pi.active);
  if(o.length)return bad(`Ya existe un origen en esta cadena (${epLabel(o[0])}). Solo un origen inicia la potencia.`);

  if(pi.needsSignal&&!signal)return bad('Indica qué tipo de señal entra por este hilo (acceso o enlace).');

  const d=pi.domain||signal,act=activeDomains(ep);

  if(d&&[...act].some(x=>x!==d))return bad(DOMAIN_MSG);

  return{ok:true};

}

const cableEnd=c=>c.from.type==='CABLE'?c.from:c.to.type==='CABLE'?c.to:null;

const odfPortColor=(id,n)=>{const c=connOf(mkEp(id,'ODF',n,'B'))||connOf(mkEp(id,'ODF',n,'A'));return c?connColor(c):null};

const role = ep => ep.type === 'CABLE' ? 'cable' : ep.type === 'ODF' ? 'odf' : ep.type === 'SPLITTER' ? 'splitter' : (ep.type === 'SWITCH' ? 'switch' : 'olt');

const rank = ep => ({ olt: 10, switch: 9, splitter: 8, odf: 6, cable: 1 })[role(ep)] || 2;

function validateStep(a, b, opt = {}) {
  let asOrigin = !!opt.asOrigin;

  if (a.key === b.key) return bad('Origen y destino son el mismo puerto.');

  const pa = portInfo(a), pb = portInfo(b);

  // 1. Verificación de medio físico: Cobre (RJ45) vs Fibra
  const ka = pa.kind, kb = pb.kind;
  const isCopperA = ka === 'RJ45' || pa.media === 'cobre';
  const isCopperB = kb === 'RJ45' || pb.media === 'cobre';

  if (isCopperA !== isCopperB) {
    return bad('Incompatibilidad de medio físico: un puerto RJ45 (cobre) no puede unirse a un puerto óptico (PON, SFP, ODF, Splitter o Hilo).');
  }

  // 2. Si ambos son cobre (RJ45)
  if (isCopperA && isCopperB) {
    if (a.type === 'ODF' || b.type === 'ODF' || a.type === 'SPLITTER' || b.type === 'SPLITTER' || a.type === 'CABLE' || b.type === 'CABLE') {
      return bad('Un puerto RJ45 de cobre no puede conectarse a ODF, splitters ni cables de fibra.');
    }
  }

  // 3. No colisión de emisores activos PON
  if (pa.kind === 'PON' && pb.kind === 'PON') {
    return bad('Colisión óptica: no se pueden conectar dos puertos PON transmisores entre sí.');
  }

  // 4. Puertos ya ocupados (físico 1:1)
  for (const ep of [a, b]) {
    const o = otherEnd(ep);
    if (o) return bad(`${epLabel(ep)} ya está conectado con ${epLabel(o)}. Desconéctalo primero (clic sobre la línea).`);
  }

  // 5. Mismo equipo en puertos que son el mismo punto interno
  if (a.type === b.type && String(a.eqId) === String(b.eqId)) {
    if (a.type === 'ODF' && a.port === b.port) {
      return bad('Las caras A y B del mismo puerto del ODF ya están unidas internamente por su acoplador.');
    }
  }

  // Helper para verificar si un camino óptico termina entrando en un splitter
  function forwardWalkToSplitter(startEp) {
    const seen = new Set();
    function check(cur) {
      const c = connOf(cur);
      if (!c || seen.has(c.id)) return null;
      seen.add(c.id);
      const end = c.from.key === cur.key ? c.to : c.from;
      if (end.type === 'SPLITTER') return end;
      if (end.type === 'ODF') {
        const oppFace = end.face === 'A' ? 'B' : 'A';
        return check(mkEp(end.eqId, 'ODF', end.port, oppFace, end.extra));
      }
      return null;
    }
    if (startEp.type === 'ODF') {
      const oppFace = startEp.face === 'A' ? 'B' : 'A';
      return check(mkEp(startEp.eqId, 'ODF', startEp.port, oppFace, startEp.extra));
    }
    return check(startEp);
  }

  // 6. Reglas universales de Splitter
  const spl = [a, b].filter(e => e.type === 'SPLITTER');
  if (spl.length) {
    const okOther = ep => ep.type === 'SPLITTER' || ep.type === 'ODF' || ep.type === 'CABLE' || (ep.type === 'OLT' && portInfo(ep).kind === 'PON');
    if (!okOther(a) || !okOther(b)) {
      return bad('Un splitter óptico solo se conecta a puertos PON, a otros splitters, a ODF o a cables de fibra.');
    }

    const isIn = ep => ep.type === 'SPLITTER' && ep.port === 'IN';

    for (const x of spl) {
      const y = x === a ? b : a;
      // Si el otro extremo es directamente una PON o ya transporta luz de PON:
      const hasPonSource = portInfo(y).kind === 'PON' || originsIn(y).some(o => portInfo(o).kind === 'PON');
      if (hasPonSource) {
        if (!isIn(x)) {
          return bad(`Colisión óptica: la potencia de la PON no puede entrar por una salida (${x.port}) del splitter. Debe entrar por la entrada IN.`);
        }
        const q = eqOf(x);
        if (q && q.clase === 'AC' && portInfo(y).kind === 'PON') {
          return bad('Una PON solo puede conectarse a un splitter AF (primario), no a un AC (cliente).');
        }
      }
    }

    // Entre dos splitters: cascada OUT -> IN
    if (spl.length === 2 && isIn(a) === isIn(b)) {
      return bad('Entre splitters conecta una salida OUT con una entrada IN (cascada).');
    }
  }

  // 7. PON como origen o destino: prevenir alimentación inversa
  if (pa.kind === 'PON' || pb.kind === 'PON') {
    const ponEp = pa.kind === 'PON' ? a : b;
    const otherEp = ponEp === a ? b : a;
    const hitSpl = forwardWalkToSplitter(otherEp);
    if (hitSpl && hitSpl.port !== 'IN') {
      return bad(`Colisión óptica: la potencia de la PON entraría por una salida (${hitSpl.port}) del splitter a través del ODF. La señal de la OLT solo puede alimentar la entrada IN.`);
    }
  }

  if (pb.kind === 'PON') {
    const oc = originConnOf(a);
    const upstream = asOrigin ? (pa.kind === 'HILO' && (opt.signal || 'ACCESO') === 'ACCESO') : !!(oc && portInfo(oc.from).kind === 'HILO' && (chainDomain(a) || 'ACCESO') === 'ACCESO');
    if (!upstream && pa.kind !== 'ODF' && pa.kind !== 'SPLITTER' && pa.kind !== 'HILO') {
      return bad('Una PON es origen. Solo puede recibir una conexión desde ODF, Splitter o hilo de red de acceso.');
    }
  }
  if (pa.kind === 'PON' && !asOrigin) {
    asOrigin = true;
  }

  // Estilo OZMap: ODF y Splitter son pasivos (nunca son origen por sí mismos).
  // Si se inicia un tramo desde ODF/Splitter o si el cable se une a una cadena con origen, es un tramo pasivo.
  if (!pa.origin) {
    asOrigin = false;
    if (opt) opt.asOrigin = false;
  } else if (asOrigin && !pa.active && (originsIn(b).length > 0 || pb.active)) {
    asOrigin = false;
    if (opt) opt.asOrigin = false;
  }

  if (asOrigin) {
    const co = canBeOrigin(a, opt.signal || (pa.needsSignal ? 'ACCESO' : null));
    if (!co.ok) return co;
  }

  // 8. Lazos dentro de la misma cadena
  if (chainOf(a).has(b.key)) {
    return bad('Esta conexión cerraría un lazo dentro de la misma cadena.');
  }

  // 9. Dominios (ACCESO vs ENLACE)
  const doms = new Set([...activeDomains(a), ...activeDomains(b)]);
  const dA = asOrigin ? (pa.domain || opt.signal || null) : chainDomain(a);
  const dB = chainDomain(b) || pb.domain;
  if (dA) doms.add(dA);
  if (dB) doms.add(dB);

  if (doms.size > 1 && doms.has('ACCESO') && doms.has('ENLACE')) {
    return bad(DOMAIN_MSG);
  }

  if (doms.has('ENLACE') && [a, b].some(ep => [...chainOf(ep)].some(k => { const e = EP.get(k); return e && e.type === 'SPLITTER'; }))) {
    return bad('Los splitters solo transportan señal PON (ACCESO). No se pueden usar en una cadena de enlace de datos.');
  }

  // 10. Orígenes activos (Estilo OZMap: un origen activo OLT/Switch promueve y reemplaza orígenes provisionales de cable)
  const activeOrigA = originsIn(a).filter(o => portInfo(o).active);
  const activeOrigB = originsIn(b).filter(o => portInfo(o).active);
  if (pa.active && !activeOrigA.some(o => o.key === a.key)) activeOrigA.push(a);
  if (pb.active && !activeOrigB.some(o => o.key === b.key)) activeOrigB.push(b);

  if (activeOrigA.length > 0 && activeOrigB.length > 0) {
    const diffActive = activeOrigA.some(oa => !activeOrigB.some(ob => ob.key === oa.key));
    if (diffActive) {
      return bad(`Colisión de fuentes activas: esta conexión uniría dos orígenes transmisores (${epLabel(activeOrigA[0])} y ${epLabel(activeOrigB[0])}).`);
    }
  }

  return { ok: true };
}

const canConnect=(a,b,asOrigin=false)=>validateStep(a,b,{asOrigin});

function tryConnect(a,b,asOrigin=false,opt={}){
  // Estilo OZMap: si cualquiera de los dos extremos es un puerto activo (PON/SFP/RJ45)
  // o si se conecta de un pasivo (ODF/Splitter) hacia un puerto con capacidad de origen,
  // orientamos el tramo desde el origen activo y promovemos la fuente de luz.
  const pa0 = portInfo(a), pb0 = portInfo(b);
  if (pb0.active && !pa0.active) {
    const t = a; a = b; b = t;
    asOrigin = true;
  } else if (pa0.active) {
    asOrigin = true;
  } else if (!pa0.origin && pb0.origin && originsIn(a, b).length === 0) {
    const t = a; a = b; b = t;
    asOrigin = true;
  } else if (!pa0.origin && !pb0.origin) {
    asOrigin = false;
  }

  const sig = opt.signal || (portInfo(a).needsSignal ? 'ACCESO' : null);
  const vOpt = { asOrigin, signal: sig };
  const r = validateStep(a, b, vOpt);
  if (!r.ok) return r;
  asOrigin = !!vOpt.asOrigin;

  let from = a, to = b;
  if (!opt.keepDir && !asOrigin && rank(a) > rank(b)) { from = b; to = a; }

  const c = { id: ++connSeq, from, to, origin: asOrigin };

  if (asOrigin && portInfo(from).needsSignal) c.signal = sig;

  if (typeof pushUndoState === 'function') pushUndoState();
  connections.push(c);

  // Reconciliación automática de origen en la cadena (Estilo OZMap):
  // Si la cadena ahora tiene un transmisor activo (OLT/Switch), cualquier origen
  // provisional en un hilo de cable dentro de la misma cadena pasa a pasivo (origin = false).
  const chain = chainOf(c.from);
  const chainConns = connections.filter(x => chain.has(x.from.key) || chain.has(x.to.key));
  let activeOrigConn = chainConns.find(x => x.origin && portInfo(x.from).active);
  if (!activeOrigConn) {
    // Verificar si en la cadena hay un puerto activo conectado cuyo tramo quedó con origin=false o invertido
    const connWithActive = chainConns.find(x => portInfo(x.from).active || portInfo(x.to).active);
    if (connWithActive) {
      if (!portInfo(connWithActive.from).active && portInfo(connWithActive.to).active) {
        const tmp = connWithActive.from;
        connWithActive.from = connWithActive.to;
        connWithActive.to = tmp;
      }
      connWithActive.origin = true;
      activeOrigConn = connWithActive;
    }
  }
  if (activeOrigConn) {
    chainConns.forEach(x => {
      if (x !== activeOrigConn && x.origin && !portInfo(x.from).active) {
        x.origin = false;
      }
    });
    traces.forEach(t => {
      if (t.connIds && t.connIds.some(id => chainConns.some(cc => cc.id === id))) {
        t.origin = activeOrigConn.from;
        t.domain = portInfo(activeOrigConn.from).domain || t.domain || 'ACCESO';
      }
    });
  } else {
    const passiveOrigs = chainConns.filter(x => x.origin);
    if (passiveOrigs.length > 1) {
      passiveOrigs.slice(1).forEach(x => { x.origin = false; });
    }
  }

  if (!opt.silent) logTrace('add', c);
  if (typeof triggerAutoSave === 'function') triggerAutoSave();

  return { ok: true, conn: c, msg: `Conectado: ${epLabel(c.from)} → ${epLabel(c.to)}${c.origin ? ` · origen TX ${fmt(getTx(c.from))} dBm` : ''}` };
}

function logTrace(kind,c){traceLog.push({n:++traceN,kind,ts:new Date(),connId:c.id,origin:!!c.origin,from:epLabel(c.from),to:epLabel(c.to),fromKey:c.from.key,fromType:c.from.type,toType:c.to.type,tx:c.origin?getTx(c.from):null});}

const traceLog=[];let traceN=0;

const removeConnection=id=>{
  if(typeof pushUndoState==='function')pushUndoState();
  const c=connections.find(x=>x.id===id);if(c)logTrace('del',c);

  connections=connections.filter(x=>x.id!==id);

  traces.forEach(t=>{t.connIds=t.connIds.filter(x=>x!==id);if(c)[c.from,c.to].forEach(e=>{if(e.type==='CABLE')delete t.ext[e.key];});});

  for(let i=traces.length-1;i>=0;i--)if(!traces[i].connIds.length&&!(session&&session.trace===traces[i]))traces.splice(i,1);

  if(typeof triggerAutoSave === 'function') triggerAutoSave();

};



/* ---------- UI común ---------- */

function toast(msg,kind='ok'){const t=$('toast');t.textContent=msg;t.className=kind==='err'?'err':'';clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.add('hidden'),3800);}

let lastMenu={id:0,x:0,y:0};

function setOrigin(id,which){

  const c=connections.find(k=>k.id===id);if(!c)return;

  const cand=which==='to'?c.to:c.from,pi=portInfo(cand);

  const go=sig=>{

    const ck=canBeOrigin(cand,sig);if(!ck.ok){toast(ck.msg,'err');return;}

    if(which==='to'){const t=c.from;c.from=c.to;c.to=t;}

    c.origin=true;if(sig)c.signal=sig;hideLineMenu();toast(`Origen marcado: ${epLabel(c.from)} · TX ${fmt(getTx(c.from))} dBm`);updateUI();

  };

  if(pi.needsSignal&&!pi.origin===false&&!isOriginEp(cand))askSignal(cand,(sg,tx)=>{originTx[cand.key]=tx;go(sg);});else go(null);

}

function clearOrigin(id){const c=connections.find(k=>k.id===id);if(c){c.origin=false;hideLineMenu();toast('Origen quitado');updateUI();}}

function mkBtn(txt,fn,cls=''){const b=document.createElement('button');b.className='btn sm '+cls;b.textContent=txt;b.onclick=fn;return b;}

function showLineMenu(id,x,y){

  const c=connections.find(k=>k.id===id);if(!c)return;lastMenu={id,x,y};

  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);

  if (islands && typeof islands.openLineMenu === 'function') {
    islands.openLineMenu({
      x,
      y,
      connId: id,
      fromLabel: epLabel(c.from),
      toLabel: epLabel(c.to),
      onLightLeft: () => {
        torch.dir = 'L';
        applyTorchState();
        torchSetLock({ cid: id });
      },
      onLightRight: () => {
        torch.dir = 'R';
        applyTorchState();
        torchSetLock({ cid: id });
      },
      onDelete: () => {
        removeConnection(id);
        toast('Conexión eliminada');
        updateUI();
      }
    });
    return;
  }

  const en=energy.get(id);

  const lmTxt=$('lineMenuTxt');
  if(lmTxt){
    lmTxt.replaceChildren(
      document.createTextNode(epLabel(c.from)),
      document.createElement('br'),
      Object.assign(document.createElement('span'),{style:'color:#888',textContent:'↓'}),
      document.createElement('br'),
      document.createTextNode(epLabel(c.to))
    );
    const pot=document.createElement('div');
    pot.style.cssText=en?'margin-top:6px;font-weight:700;color:#0a74ff':'margin-top:6px;color:#888';
    pot.textContent=en?`${en.copper?'Enlace de datos (cobre)':`Potencia que llega al destino: ${fmt(en.power)} dBm`} · ${(DOMAIN[en.domain]||{label:''}).label}`:'Sin origen aguas arriba: sin potencia';
    lmTxt.appendChild(pot);
  }

  const ex=$('lineMenuExtra');if(ex)ex.replaceChildren();

  if(c.origin){

    const l=document.createElement('label');l.textContent='TX DEL ORIGEN (dBm, + o −)';

    const inp=document.createElement('input');inp.type='number';inp.step='0.1';inp.value=getTx(c.from);

    inp.onchange=()=>{const v=parseFloat(inp.value);if(!isNaN(v)){originTx[c.from.key]=v;updateUI();showLineMenu(id,lastMenu.x,lastMenu.y);}};

    ex.append(l,inp,mkBtn('QUITAR ORIGEN',()=>clearOrigin(id)));

  }else{

    const l=document.createElement('label');l.textContent='MARCAR ORIGEN EN…';

    ex.append(l,mkBtn(epLabel(c.from),()=>setOrigin(id,'from')),mkBtn(epLabel(c.to),()=>setOrigin(id,'to')));

  }

  {const rowLuz=document.createElement('div');rowLuz.style.cssText='display:flex;gap:4px;margin-top:6px;flex-wrap:wrap';
    rowLuz.append(mkBtn('⇐ LUZ IZQ',()=>{torch.dir='L';applyTorchState();torchSetLock({cid:id});hideLineMenu();}),
                  mkBtn('⇒ LUZ DER',()=>{torch.dir='R';applyTorchState();torchSetLock({cid:id});hideLineMenu();}));
    rowLuz.append(mkBtn('🎯 OTDR IZQ',()=>{triggerOtdrArmario('L',id);hideLineMenu();}),
                  mkBtn('🎯 OTDR DER',()=>{triggerOtdrArmario('R',id);hideLineMenu();}));
    const wk=typeof keyOfId==='function'?keyOfId(id):null;
    if(wk&&typeof dyn!=='undefined'&&dyn.waypoints&&dyn.waypoints[wk]){
      rowLuz.append(mkBtn('↺ FORMA AUTO',()=>{delete dyn.waypoints[wk];saveWaypoints();drawDyn();hideLineMenu();toast('Forma de línea restablecida.');}));
    }
    ex.append(rowLuz);}
  $('lineMenuDel').onclick=()=>{removeConnection(id);hideLineMenu();toast('Conexión eliminada');updateUI();};

  const m=$('lineMenu');m.classList.remove('hidden');

  m.style.left=Math.min(x+8,innerWidth-m.offsetWidth-8)+'px';m.style.top=Math.min(y+8,innerHeight-m.offsetHeight-8)+'px';

}

const hideLineMenu=()=>{
  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);
  if (islands && typeof islands.closeLineMenu === 'function') {
    islands.closeLineMenu();
  }
  const m=$('lineMenu');
  if(m)m.classList.add('hidden');
};

const selCls=ep=>`${tl(ep)} ${isOriginEp(ep)?'is-origin':''} ${selectedEndpoint&&selectedEndpoint.key===ep.key?'sel':''} ${(forcedOrigin&&forcedOrigin.key===ep.key)||(session&&session.origin.key===ep.key&&!connOf(ep))?'org':''} ${connOf(ep)?'linked':''}`;

const lcStyle=ep=>{const c=connOf(ep);return c?`--lc:${connColor(c)};`:''};



/* ---------- línea ortogonal con esquinas redondeadas, borde negro ---------- */

function roundedPath(pts,r=6){

  const p=[pts[0]];for(let i=1;i<pts.length;i++)if(Math.hypot(pts[i].x-p[p.length-1].x,pts[i].y-p[p.length-1].y)>.5)p.push(pts[i]);

  let d=`M ${p[0].x} ${p[0].y}`;

  for(let i=1;i<p.length;i++) d+=` L ${p[i].x} ${p[i].y}`;

  return d;

}

const NS='http://www.w3.org/2000/svg';

const svgEl=(t,a,...hijos)=>{
  const e=document.createElementNS(NS,t);
  if(a){for(const k in a){if(a[k]!=null&&a[k]!==false)e.setAttribute(k,String(a[k]));}}
  for(const h of hijos.flat()){if(h==null||h===false)continue;e.append(h instanceof Node?h:document.createTextNode(String(h)));}
  return e;
};

function midPoint(pts){   // centro del tramo recto más largo (no cae en una esquina)

  let best=0,bi=1;for(let i=1;i<pts.length;i++){const l=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);if(l>best){best=l;bi=i;}}

  return{x:(pts[bi-1].x+pts[bi].x)/2,y:(pts[bi-1].y+pts[bi].y)/2};

}

const CHIPS=[];

const flushChips=svg=>{CHIPS.splice(0).forEach(ch=>svg.appendChild(ch));};

/* pts siempre en el sentido ORIGEN → DESTINO cuando hay potencia, así los paquetes avanzan hacia el destino */

function addConnGroup(svg,pts,c,r,glowId,startKey){

  const en=energy.get(c.id);let sk=startKey||c.from.key;      // sk = extremo donde EMPIEZA el trazo (pts[0])

  if(en&&sk!==en.start.key){pts=[...pts].reverse();sk=sk===c.from.key?c.to.key:c.from.key;}   // el trazo siempre empieza donde entra la señal

  const d=roundedPath(pts,r),color=connColor(c),g=svgEl('g',{class:'conn','data-id':c.id});

  g.appendChild(svgEl('path',{d,fill:'none',stroke:'transparent','stroke-width':14,class:'hit'}));

  if(connMeta(c).inter){g.classList.add('xc');g.appendChild(svgEl('path',{d,fill:'none',stroke:'#f59e0b','stroke-width':11,'stroke-linejoin':'round',opacity:.38,class:'xglow'}));}

  g.appendChild(svgEl('path',{d,fill:'none',stroke:'#111','stroke-width':commOn&&en?5.4:4.6,'stroke-linejoin':'round',opacity:.9,class:'under'}));

  g.appendChild(svgEl('path',{d,fill:'none',stroke:color,'stroke-width':commOn&&en?3.6:2.6,'stroke-linejoin':'round',class:'core'}));

  if(torchLock&&torchLock.ids.has(c.id)){

    g.classList.add('lit');

    if(torchLock.fusionIds&&torchLock.fusionIds.has(c.id))g.classList.add('fus');   // empalme de fibra

    g.insertBefore(svgEl('path',{d,fill:'none',stroke:'#f59e0b','stroke-width':5,'stroke-linejoin':'round',opacity:.9,class:'tg'}),g.children[1]);

  }

  if(commOn&&!en)g.style.opacity='.28';                       // "Ver comunicación": lo que no tiene señal se atenúa

  if(commOn&&en)g.appendChild(svgEl('path',{d,fill:'none',stroke:'#fff','stroke-width':3.8,'stroke-linecap':'round','stroke-linejoin':'round',class:'sw','data-cid':c.id,'data-rev':sk!==en.start.key?'1':'0','stroke-dasharray':`${PULSE_LEN} 99999`,style:'visibility:hidden'}));

  if(currentView!=='dyn')[pts[0],pts[pts.length-1]].forEach(p=>g.appendChild(svgEl('circle',{cx:p.x,cy:p.y,r:3.6,fill:color,stroke:'#111','stroke-width':1.2})));

  if(currentView==='dyn'&&(c.from.type==='CABLE'||c.to.type==='CABLE')){
    const mf=midPoint(pts);
    const fusTxt=svgEl('text',{x:mf.x,y:mf.y-(en?10:3),'text-anchor':'middle','font-size':'7.5','font-weight':'800',fill:'#ef4444',style:'pointer-events:all;cursor:pointer'});
    fusTxt.textContent='FUS';
    g.appendChild(fusTxt);
  }
  if(en){
    const m=midPoint(pts),txt=en.copper?'ETH':`${fmt(en.power)} dBm`,w=txt.length*5.4+10,bad=powerState(en)!=='ok';
    const ch=svgEl('g',{class:'chip conn-chip'+(bad?' bad':''),'data-id':c.id,style:'cursor:pointer;pointer-events:all'});
    ch.appendChild(svgEl('rect',{x:m.x-w/2,y:m.y-8,width:w,height:16}));
    const t=svgEl('text',{x:m.x,y:m.y+3.2,'text-anchor':'middle'});t.textContent=txt;ch.appendChild(t);CHIPS.push(ch);
  }
  svg.appendChild(g);

  /* Fusión (empalme de fibra) por donde pasa la luz: se marca con un rombo y su nombre */

  if(torchLock&&torchLock.fusionIds&&torchLock.fusionIds.has(c.id)){

    const m=midPoint(pts),mk=svgEl('g',{class:'fusmark',transform:`translate(${Math.round(m.x)},${Math.round(m.y)})`});

    mk.appendChild(svgEl('rect',{x:-6.5,y:-6.5,width:13,height:13,transform:'rotate(45)'}));

    const tt=svgEl('text',{x:0,y:-11,'text-anchor':'middle'});tt.textContent='FUSIÓN';mk.appendChild(tt);

    svg.appendChild(mk);

  }

}

const clearSvg=svg=>Array.from(svg.children).forEach(c=>{if(c.tagName!=='defs'&&c.id!=='liveLine')c.remove();});

const isFast=c=>c.from.type==='SWITCH'||c.to.type==='SWITCH';

const lineR=c=>isFast(c)?8:(energy.has(c.id)&&!cableEnd(c)?16:36);



/* ---------- eventos globales ---------- */

function handleEndpointClick(ep,isRight,ev){

  if(isRight)return rightClickEndpoint(ep);

  if(session)return sessionClick(ep,ev);

  const c=connOf(ep);if(c)return showLineMenu(c.id,ev.clientX,ev.clientY);

  rightClickEndpoint(ep);   // todo clic parte de una trazabilidad: el primer punto debe ser un origen

}

document.addEventListener('click',e=>{

  hideCableConnMenu();

  const xt=e.target.closest&&e.target.closest('.xtag');

  if(xt){if(xt.dataset.cab){currentCabId=xt.dataset.cab;}if(xt.dataset.cable){const k=cableById(xt.dataset.cable);if(k){currentCabId=k.cabId;currentCableId=k.id;}}updateUI();return;}



  // --- LINTERNA / PASAR LUZ ACTIVO EN CUALQUIER VISTA (RACK, PAPEL O MATRIZ) ---

  if(typeof torch!=='undefined'&&torch.dir){

    const connEl=e.target.closest&&e.target.closest('.conn');

    if(connEl){

      const cid=+connEl.getAttribute('data-id');

      if(cid){ torchSetLock({cid}); return; }

    }

    const epEl=e.target.closest&&e.target.closest('[data-ep]');

    if(epEl&&typeof EP!=='undefined'){

      const ep=EP.get(epEl.dataset.ep);

      if(ep){ torchSetLock({ep}); return; }

    }

    const traceCard=e.target.closest&&e.target.closest('.mx-trace-event');

    if(traceCard){

      const tStep=traceCard.querySelector('.mx-trace-step span');

      const tid=tStep?+tStep.textContent:null;

      const t=traces.find(x=>x.id===tid);

      if(t&&t.connIds&&t.connIds.length){ torchSetLock({cid:t.connIds[0]}); return; }

    }

  }



  if(!e.target.closest('#ozDynNodeMenu')&&typeof hideOzDynNodeMenu==='function')hideOzDynNodeMenu();
  if(typeof dyn!=='undefined'&&dyn.cutMode&&e.target.closest('#dynWrap')&&!e.target.closest('.dbar,button')){
    const gCut=e.target.closest('.conn,.conn-chip');
    if(gCut){
        const cid=+gCut.getAttribute('data-id');
        if(cid){
          const c=connections.find(x=>x.id===cid);
          const hasSignal = typeof energy !== 'undefined' && energy && energy.has(cid);
          const doCut = () => {
            removeConnection(cid);
            toast('✂ Conexión cortada. Puedes pulsar Deshacer (Ctrl+Z) para recuperarla.');
            updateUI();
            if (typeof toggleDynCutMode === 'function') toggleDynCutMode();
          };
          if(hasSignal && c){
            askConfirm('Cortar conexión activa',
              `Esta línea entre <b>${escapeMatrixText(epLabel(c.from))}</b> y <b>${escapeMatrixText(epLabel(c.to))}</b> transporta señal activa hacia elementos dependientes.<br>¿Confirmas desconectarla?`,
              'CORTAR', doCut);
          } else {
            doCut();
          }
        }
        return;
      }
      const nCut=e.target.closest('.dnode');
      if(nCut){
        const nid=nCut.dataset.node;
        const k=cableById(nid);
        const eq=!k?equipmentData.find(e=>String(e.id)===String(nid)):null;
        if(k){
          deleteCable(nid);
          if (typeof toggleDynCutMode === 'function') toggleDynCutMode();
        } else if(eq){
          deleteEquipment(nid);
          if (typeof toggleDynCutMode === 'function') toggleDynCutMode();
        }
        return;
      }
      // Clic en vacío mientras cortar está activo: desactivar cortar
      if (typeof toggleDynCutMode === 'function') toggleDynCutMode();
      return;
  }

  // Clic en vacío mientras la linterna/luz está activa: apagarla
  if(typeof torch!=='undefined'&&torch.dir&&e.target.closest('#dynWrap')&&!e.target.closest('.conn,.conn-chip,[data-ep],.mx-trace-event,.dnode,.dbar,button,input,select,.v25-right-dock')){
    if (typeof torchClear === 'function') torchClear();
    return;
  }
  const g=e.target.closest&&e.target.closest('.conn,.conn-chip');
  if(g&&(currentView==='rack'||torch.dir))return;
  if(g){
    if(dyn._ignorarMenuLinea){dyn._ignorarMenuLinea=false;return;}
    showLineMenu(+g.getAttribute('data-id'),e.clientX,e.clientY);return;
  }

  if(e.target.closest('#lineMenu')||e.target.closest('.dport'))return;

  hideLineMenu();

  const el=e.target.closest('[data-ctx="rack"][data-ep]');if(el&&!el.closest('#viewRack,#leftPanel'))handleEndpointClick(EP.get(el.dataset.ep),false,e);

});

document.addEventListener('contextmenu',e=>{

  const el=e.target.closest('[data-ep]');

  if(el&&el.closest('#viewRack,#leftPanel')){e.preventDefault();return;}

  if(el&&EP.get(el.dataset.ep)){

    e.preventDefault();

    const ep=EP.get(el.dataset.ep);

    /* Matriz (panel izquierdo de cables y paneles): sobre un punto CON conexión

       se abre el menú de la conexión; si está libre, el de siempre. */

    if(el.closest('#treeViewList')&&connOf(ep))return showCableConnMenu(ep,e.clientX,e.clientY);

    rightClickEndpoint(ep);

    return;

  }

  if(currentView==='dyn'){

    const wpWrap=e.target.closest('.conn-handle-wrap');

    if(wpWrap){

      e.preventDefault();e.stopPropagation();

      const wk=wpWrap.dataset.wk,idx=+wpWrap.dataset.idx;

      if(dyn.waypoints[wk]){

        dyn.waypoints[wk].splice(idx,1);

        // Si solo quedan anclas invisibles, la conexión vuelve al trazo automático.

        if(!dyn.waypoints[wk].some(w=>!w.auto))delete dyn.waypoints[wk];

        saveWaypoints();drawDyn();toast('Punto de control eliminado.');

      }

      return;

    }

    const g=e.target.closest('.conn,.conn-chip');
    if(g){
      e.preventDefault();e.stopPropagation();
      showLineMenu(+g.getAttribute('data-id'),e.clientX,e.clientY);
      return;
    }
    const dn=e.target.closest('.dnode');
    if(dn&&typeof showOzDynNodeMenu==='function'){
      e.preventDefault();e.stopPropagation();
      showOzDynNodeMenu(dn.dataset.node,e.clientX,e.clientY);
      return;
    }

  }

});

document.addEventListener('keydown',e=>{

  const typing=/INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target&&e.target.tagName)||'');

  if(e.key==='Escape'){

    if($('cableConnMenu')){hideCableConnMenu();return;}

    if(torch.dir){setTorch(torch.dir);return;}

    if($('dynModal')){closeDynModal();return;}

    if($('sigModal')){closeSignal();return;}

    if(session){if(!session.steps.length)cancelSession();else toast('Hay tramos sin guardar: pulsa TERMINAR para conservarlos o CANCELAR para descartarlos.','err');return;}

    selectedEndpoint=null;forcedOrigin=null;hideLineMenu();cancelLink();updateUI();

  }else if(session&&e.key==='Enter'&&!typing&&!$('sigModal')){finishSession();}

  else if(session&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!typing){e.preventDefault();undoStep();}

});



/* =================== RACK =================== */

function cableDestinations(k){

  const frag=document.createDocumentFragment();

  const m=new Map();

  connections.forEach(c=>{[[c.from,c.to],[c.to,c.from]].forEach(([a,b])=>{

    if(a.type==='CABLE'&&String(a.eqId)===String(k.id)&&b.type!=='CABLE'){const e=eqOf(b);if(!e)return;const nm=e.cabId===k.cabId?e.nombre:`${cabNameOf(e.cabId)} › ${e.nombre}`;m.set(nm,(m.get(nm)||0)+1);}});});

  [...m.entries()].forEach(([n,c])=>{const sp=document.createElement('span');sp.className='dchip';sp.textContent=`${n} × ${c}`;frag.appendChild(sp);});

  return frag;

}

/* chip [↗ Gabinete 2 ➔ ODF-02:P4] con el destino de cada hilo conectado; clic = saltar a ese gabinete */

function hiloChip(ep){

  const c=connOf(ep);if(!c)return null;

  const peer=c.from.key===ep.key?c.to:c.from;if(peer.type==='CABLE')return null;

  const eq=eqOf(peer);if(!eq)return null;

  const own=cableById(ep.eqId),inter=own&&own.cabId!==eq.cabId;

  const port=peer.type==='ODF'?`P${peer.port}${peer.face||''}`:String(peer.port).replace(/\s+/g,'');

  const short=n=>{const m=/^gabinete\s*(\d+)$/i.exec(n);return m?'Gab'+m[1]:n;};

  const txt=`${inter?'↗ '+short(cabNameOf(eq.cabId))+' ➔ ':'➔ '}${eq.nombre.replace(/\s*\(.*\)$/,'')}:${port}`;

  const em=document.createElement('em');
  em.className=`hchip${inter?' x':''}`;
  em.title=`${cabNameOf(eq.cabId)} › ${eq.nombre} · ${peer.port}`;
  em.setAttribute('data-v25e-click','go-cab');em.setAttribute('data-v25e-arg',String(eq.cabId));em.setAttribute('data-v25e-stop','1');
  em.textContent=txt;
  return em;

}

const goCab=id=>{currentCabId=id;updateUI();};

function renderCables(){

  const cab=cabById(currentCabId),list=$('cablesList'),prev=list.scrollTop,esc=escapeMatrixText;

  const mine=cables.filter(c=>c.cabId===currentCabId);

  if(!mine.find(c=>c.id===currentCableId))currentCableId=mine[0]?mine[0].id:null;

  const cHead=$('cablesHead');
  if(cHead){
    const headSpan=document.createElement('span');headSpan.textContent=`Cables · ${cab.nombre}`;
    const headBtn=document.createElement('button');headBtn.className='btn sm';headBtn.setAttribute('data-v25e-click','open-cable-modal');headBtn.textContent='+ CABLE';
    cHead.replaceChildren(headSpan,headBtn);
  }

  if(!mine.length){const emptyCable=document.createElement('div');emptyCable.className='cable';const emptySmall=document.createElement('small');emptySmall.textContent='Este gabinete no tiene cables de entrada. Crea uno con + CABLE, o mueve un equipo que esté conectado a un cable.';emptyCable.appendChild(emptySmall);list.replaceChildren(emptyCable);return;}

  const cur=cableById(currentCableId);

  const ctabs=document.createElement('div');ctabs.className='ctabs';
  mine.forEach(c=>{
    const b=document.createElement('button');
    b.className=`ctab ${c.id===currentCableId?'on':''}${torchLock&&torchLock.cableIds.has(String(c.id))?' tlit':''}`;
    b.setAttribute('data-v25e-click','select-cable');b.setAttribute('data-v25e-arg',String(c.id));
    b.appendChild(document.createTextNode(c.nombre));
    const cnt=document.createElement('i');cnt.textContent=`${cableUsedCount(c)}/${c.hilos}`;b.appendChild(cnt);
    ctabs.appendChild(b);
  });
  const cableBox=document.createElement('div');cableBox.className='cable';
  const cbName=document.createElement('b');cbName.textContent=cur.nombre;
  const cbSub=document.createElement('small');cbSub.textContent=`${cur.sub||'Cable de entrada'} · ${cur.hilos} hilos`;
  const cdest=document.createElement('div');cdest.className='cdest';
  const cdestLbl=document.createElement('small');cdestLbl.textContent='VA A:';
  cdest.appendChild(cdestLbl);
  const destinos=cableDestinations(cur);
  if(destinos.childNodes.length)cdest.appendChild(destinos);
  else{const em=document.createElement('em');em.textContent='sin conexiones todavía';cdest.appendChild(em);}
  const cact=document.createElement('div');cact.className='cact';
  [['move-cable','⇄ MOVER'],['delete-cable','✕ ELIMINAR']].forEach(([accion,txt])=>{
    const b=document.createElement('button');b.setAttribute('data-v25e-click',accion);b.setAttribute('data-v25e-arg',String(cur.id));b.textContent=txt;cact.appendChild(b);
  });
  const hilos=document.createElement('div');hilos.className='hilos';
  for(let i=0;i<cur.hilos;i++){
    const h=hiloInfo(cur,i),ep=hiloEp(cur,i);
    const row=document.createElement('div');row.className=`hl ${selCls(ep)}`;row.setAttribute('data-ep',ep.key);row.setAttribute('data-ctx','rack');row.style.cssText=lcStyle(ep);
    const sw=document.createElement('span');sw.className='sw';sw.style.background=h.hex;
    const hlt=document.createElement('span');hlt.className='hlt';
    const hltTxt=document.createElement('span');hltTxt.textContent=`Hilo ${i+1} · ${h.nombre}`;hlt.appendChild(hltTxt);
    const chip=hiloChip(ep);if(chip)hlt.appendChild(chip);
    const pp=document.createElement('span');pp.className='pp';
    row.append(sw,hlt,pp);hilos.appendChild(row);
  }
  cableBox.append(cbName,cbSub,cdest,cact,hilos);
  list.replaceChildren(ctabs,cableBox);

  list.scrollTop=prev;

}

const selectCable=id=>{currentCableId=id;renderCables();redraw();};

function selectCab(id){currentCabId=id;updateUI();}

function renderCabBar(){

  const esc=escapeMatrixText;

  const cabBar=$('cabBar');if(!cabBar)return;
  const cabTabs=document.createElement('div');cabTabs.className='cabtabs';
  cabinets.forEach((c,i)=>{
    const u=cabUsed(c.id);
    const btn=document.createElement('button');
    btn.className=`cabtab ${c.id===currentCabId?'on':''}${torchLock&&torchLock.cabIds.has(c.id)?' tlit':''}`;
    btn.style.setProperty('--cc',CAB_COLORS[i%CAB_COLORS.length]);
    btn.setAttribute('data-v25e-click','select-cab');btn.setAttribute('data-v25e-arg',String(c.id));
    const b=document.createElement('b');b.textContent=c.nombre;
    const it=document.createElement('i');it.className=u>c.u?'over':'';it.textContent=`${u}/${c.u}U`;
    btn.append(b,it);cabTabs.appendChild(btn);
  });
  const cabAct=document.createElement('div');cabAct.className='cabact';
  [['btn sm dark','open-cab-modal','+ GABINETE'],['btn sm','edit-current-cab','EDITAR'],['btn sm red','delete-current-cab','ELIMINAR']].forEach(([cls,act,txt])=>{
    const b=document.createElement('button');b.className=cls;b.setAttribute('data-v25e-click',act);b.textContent=txt;cabAct.appendChild(b);
  });
  cabBar.replaceChildren(cabTabs,cabAct);

}

function rport(ep){return `<span class="pt ${selCls(ep)}" data-ep="${ep.key}" data-ctx="rack" style="--pb:${PORT_BG[ep.type]};${lcStyle(ep)}" title="${ep.port}"></span>`;}

function rportEl(ep){
  return domEl('span', {
    class: `pt ${selCls(ep)}`,
    title: ep.port,
    style: `--pb:${PORT_BG[ep.type]};${lcStyle(ep)}`,
    attrs: { 'data-ep': ep.key, 'data-ctx': 'rack' },
  });
}

function renderRackView(){

  const cab=cabById(currentCabId)||cabinets[0],esc=escapeMatrixText;

  let used=0;
  const nodes=[];

  eqsOf(cab.id).forEach(item=>{

    const top=cab.u-used,lo=top-item.tamano+1,over=lo<1;

    const lbl=over?'EXCEDE':(item.tamano>1?`${top}–${lo}U`:`${top}U`);used+=item.tamano;

    nodes.push(chassis(item,lbl,over));

  });

  if(used<cab.u)nodes.push(domEl('div',{class:'free',text:`${cab.u-used}U LIBRES`}));

  $('rackUnitsList').replaceChildren(...nodes);

  const rh=$('rackHead');
  if(rh){
    const rb=document.createElement('b');const led=document.createElement('span');led.className='led';
    rb.append(led,document.createTextNode(`${cab.nombre} · ${cab.tipo} · ${cab.u}U`));
    const rs=document.createElement('small');
    if(used>cab.u)rs.style.cssText='color:#dc2626;font-weight:800';
    rs.textContent=`${used}/${cab.u}U en uso${used>cab.u?` · ⚠ excede ${used-cab.u}U`:''}`;
    rh.replaceChildren(rb,rs);
  }

}

const scrEls=()=>['tl','tr','bl','br'].map(pos=>domEl('span',{class:`scr ${pos}`}));

function railEl(lbl,n){
  const holes=[];
  const total=Math.max(1,n)*2;
  for(let i=0;i<total;i++) holes.push(domEl('i'));
  return domEl('div',{class:'rail'},
    domEl('span',{class:'u',text:lbl}),
    domEl('div',{class:'hs'},...holes));
}

function eqBtnsEl(item){
  const id=String(item.id);
  return domEl('span',{class:'eqact'},
    domEl('button',{title:'Mover a otro gabinete',attrs:{'data-v25e-click':'move-equipment','data-v25e-arg':id},text:'⇄'}),
    domEl('button',{title:'Eliminar equipo',attrs:{'data-v25e-click':'delete-equipment','data-v25e-arg':id},text:'✕'}));
}

function getOltSlots(item){

  if(item && item.slots_detalle && item.slots_detalle.length){

    return item.slots_detalle;

  }

  const totalPon = Math.max(1, Number(item && item.pon) || 8);

  const marca = String((item && item.marca) || (item && item.propiedades && item.propiedades.marca) || '').toLowerCase();

  const modelo = String((item && item.modelo) || (item && item.propiedades && item.propiedades.modelo) || '').toLowerCase();

  const esHuawei = marca.includes('huawei') || modelo.includes('ma5800') || modelo.includes('ma5608');

  const esZte = marca.includes('zte') || modelo.includes('c300') || modelo.includes('c320') || modelo.includes('c600');

  const esVsol = marca.includes('vsol') || marca.includes('v-sol') || modelo.includes('1600');



  const nSlots = Math.max(1, Number(item && item.slots) || (totalPon > 16 ? Math.ceil(totalPon / 16) : (totalPon > 8 ? 2 : 1)));

  const puertosPorSlot = Math.ceil(totalPon / nSlots);

  const slots = [];

  let restantes = totalPon;



  for(let s = 1; s <= nSlots; s++){

    const pEnEste = Math.min(puertosPorSlot, restantes);

    restantes -= pEnEste;

    let cardName = '';

    if(esHuawei){

      cardName = pEnEste >= 16 ? 'H901GPHF 16P' : (pEnEste === 8 ? 'GPBD 8P' : `Huawei GPON ${pEnEste}P`);

    }else if(esZte){

      cardName = pEnEste >= 16 ? 'GTGH 16P' : (pEnEste === 8 ? 'GTGO 8P' : `ZTE GPON ${pEnEste}P`);

    }else if(esVsol){

      cardName = `VSOL EPON ${pEnEste}P`;

    }else{

      cardName = `Tarjeta GPON ${pEnEste}P`;

    }

    slots.push({ slot: s, tarjeta: cardName, puertos: pEnEste, indice: 1 });

  }

  return slots;

}



function oltChassis(item,lbl,tag,over){
  const H=`min-height:${item.tamano*44}px`;
  const handle=()=>domEl('div',{class:'handle'});
  const esModular=(item.formato==='modular'||(item.slots_detalle&&item.slots_detalle.length>1)||item.tamano>1);
  const nSfp=Number.isFinite(Number(item.sfp))?Number(item.sfp):2;
  const nRj45=Number.isFinite(Number(item.rj45))?Number(item.rj45):0;
  const hasMgmt=item.mgmt!==false;
  const hasConsole=item.console!==false;

  const upNodes=[];
  for(let i=1;i<=nSfp;i++) upNodes.push(domEl('span',{class:'portnum'},String(i),rportEl(mkEp(item.id,'OLT',`SFP+ ${i}`))));
  for(let i=1;i<=nRj45;i++) upNodes.push(domEl('span',{class:'portnum'},String(i),rportEl(mkEp(item.id,'OLT',`RJ45 ${i}`))));
  if(hasMgmt) upNodes.push(domEl('span',{class:'portnum',style:'color:#38bdf8'},'M',rportEl(mkEp(item.id,'OLT','RJ45 MGMT'))));
  if(hasConsole) upNodes.push(domEl('span',{class:'portnum',style:'color:#94a3b8'},'C',rportEl(mkEp(item.id,'OLT','RJ45 CONSOLE'))));
  const upSection=domEl('div',{class:'pgrp'},domEl('span',{text:'UPLINK / CTRL'}),...upNodes);

  if(!esModular){
    const nPon=Math.max(1,Number(item.pon)||8);
    const ponNodes=[];
    for(let i=1;i<=nPon;i++) ponNodes.push(rportEl(mkEp(item.id,'OLT',`PON ${i}`)));
    const ponGroup=domEl('div',{class:'pgrp'},domEl('span',{text:`PON (${nPon})`}),...ponNodes);
    return domEl('div',{class:`eqp${over?' over':''}`,style:H},
      railEl(lbl,item.tamano),
      domEl('div',{class:'fp'},
        ...scrEls(),
        domEl('div',{class:'eb'},
          domEl('div',{style:'display:flex;align-items:center'},
            handle(),tag,domEl('span',{class:'ename',text:item.nombre}),...eqBadgesNodes(item),eqBtnsEl(item)),
          domEl('div',{class:'well'},ponGroup,upSection))),
      railEl('',item.tamano));
  }

  const slots=getOltSlots(item);
  const trayNodes=[];
  let ponGlobal=1;
  slots.forEach((s,idx)=>{
    const sNum=s.slot!==undefined?s.slot:(idx+1);
    const sName=s.tarjeta||(s.puertos===0?'Vacío':`Tarjeta ${sNum}`);
    const sPuertos=Number(s.puertos)||0;
    let slotPortsNode;
    if(sPuertos>0){
      const topRow=[];
      const botRow=[];
      for(let p=1;p<=sPuertos;p++){
        const ep=mkEp(item.id,'OLT',`PON ${ponGlobal}`);
        const portItem=domEl('span',{class:'portnum',style:'min-width:24px'},
          domEl('span',{class:'olt-bay-num',text:String(p)}),rportEl(ep));
        if(p%2!==0) topRow.push(portItem); else botRow.push(portItem);
        ponGlobal++;
      }
      slotPortsNode=domEl('div',{class:'olt-bay-rows',style:'background:#ffffff; border:1px solid #cbd5e1; padding:4px 8px; border-radius:4px;'},
        domEl('div',{class:'olt-bay-row top',style:'display:flex; gap:6px; align-items:center;'},...topRow),
        domEl('div',{class:'olt-bay-row bottom',style:'display:flex; gap:6px; align-items:center; margin-top:2px;'},...botRow));
    }else{
      slotPortsNode=domEl('span',{class:'olt-slot-empty',style:'color:#64748b; font-size:10px; font-style:italic;',text:'Slot libre / sin tarjeta'});
    }
    const editBtn=domEl('button',{
      class:'olt-slot-edit',
      title:`Editar propiedades del Slot ${sNum}`,
      attrs:{'data-v25e-click':'edit-olt-slot','data-v25e-arg':String(item.id),'data-v25e-arg2':String(idx)},
      text:'✎',
    });
    trayNodes.push(domEl('div',{
      class:'olt-slot-tray',
      style:'background:#f8fafc; border:1px solid #cbd5e1; border-radius:4px; padding:6px 10px; margin-bottom:6px; display:flex; align-items:center; gap:12px;',
    },
      domEl('div',{class:'olt-slot-h',style:'font:700 10.5px/1 var(--mono, monospace); color:#0369a1; min-width:130px;'},
        domEl('span',{text:`SLOT ${sNum} · ${sName}`}),' ',editBtn),
      domEl('div',{class:'olt-slot-ports',style:'display:flex; align-items:center; flex:1; overflow-x:auto;'},slotPortsNode)));
  });

  const cableManagerNode=domEl('div',{
    class:'olt-wire-guide',
    style:'width:72px; background:#1e293b; border-left:2px solid #334155; border-radius:0 4px 4px 0; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:4px; flex-shrink:0;',
  },
    domEl('span',{style:'font:700 7.5px var(--mono, monospace); color:#94a3b8; text-transform:uppercase; letter-spacing:0.05em; text-align:center; margin-bottom:4px;',text:'PASAHILOS'}),
    domEl('div',{style:'display:flex; flex-direction:column; gap:4px; align-items:center; width:100%;'},
      domEl('div',{style:'width:80%; height:3px; background:#475569; border-radius:2px;'}),
      domEl('div',{style:'width:80%; height:3px; background:#475569; border-radius:2px;'}),
      domEl('div',{style:'width:80%; height:3px; background:#475569; border-radius:2px;'}),
      domEl('div',{style:'width:80%; height:3px; background:#475569; border-radius:2px;'})));

  return domEl('div',{class:`eqp${over?' over':''}`,style:H},
    railEl(lbl,item.tamano),
    domEl('div',{class:'fp',style:'display:flex; flex-direction:column;'},
      ...scrEls(),
      domEl('div',{class:'eb',style:'padding-bottom:4px; border-bottom:1px solid #cbd5e1;'},
        domEl('div',{style:'display:flex; align-items:center;'},
          handle(),tag,domEl('span',{class:'ename',text:item.nombre}),...eqBadgesNodes(item),eqBtnsEl(item)),
        domEl('div',{class:'well'},upSection)),
      domEl('div',{class:'olt-slots-chassis',style:'display:flex; background:#ffffff; border:1px solid #cbd5e1; margin:4px 26px 8px; border-radius:4px; overflow:hidden; flex:1;'},
        domEl('div',{style:'flex:1; padding:8px; display:flex; flex-direction:column; gap:6px; overflow-x:auto;'},...trayNodes),
        cableManagerNode)),
    railEl('',item.tamano));
}



function chassis(item,lbl,over){
  const H=`min-height:${item.tamano*44}px`;
  const tag=domEl('span',{class:'tag',style:`background:${TYPE_COLOR[item.tipo]}`,text:item.tipo});
  if(item.tipo==='ODF')return odfChassis(item,lbl,tag,over);
  if(item.tipo==='OLT')return oltChassis(item,lbl,tag,over);
  let portsNodes;
  if(item.tipo==='SWITCH'){
    const sf=[],rj=[];
    for(let i=1;i<=4;i++)sf.push(domEl('span',{class:'portnum'},String(i),rportEl(mkEp(item.id,'SWITCH',`SFP+ ${i}`))));
    for(let i=1;i<=8;i++)rj.push(domEl('span',{class:'portnum'},String(i),rportEl(mkEp(item.id,'SWITCH',`RJ45 ${i}`))));
    portsNodes=[
      domEl('div',{class:'pgrp'},domEl('span',{text:'SFP+'}),...sf),
      domEl('div',{class:'pgrp'},domEl('span',{text:'RJ45'}),...rj),
    ];
  }else{
    const outs=[];
    for(let i=1;i<=splitN(item.id);i++)outs.push(rportEl(mkEp(item.id,'SPLITTER',`OUT ${i}`)));
    portsNodes=[
      domEl('div',{class:'pgrp'},domEl('span',{text:'IN'}),rportEl(mkEp(item.id,'SPLITTER','IN'))),
      domEl('div',{class:'pgrp'},domEl('span',{text:'OUT'}),...outs),
    ];
  }
  return domEl('div',{class:`eqp${over?' over':''}`,style:H},
    railEl(lbl,item.tamano),
    domEl('div',{class:'fp'},
      ...scrEls(),
      domEl('div',{class:'eb'},
        domEl('div',{style:'display:flex;align-items:center'},
          tag,domEl('span',{class:'ename',text:item.nombre}),...eqBadgesNodes(item),eqBtnsEl(item)),
        domEl('div',{class:'well'},...portsNodes))),
    railEl('',item.tamano));
}

/* Reparto de un ODF: bandejas × puertos por bandeja = total. Si el tipo no trae

   el reparto (tipos viejos) se deduce para no dejar puertos sin bandeja. */

function repartoOdf(item){
  const props=(item&&item.propiedades)||{};
  let total=Math.max(1,Number(item.puertos)||Number(props.puertos)||12);
  let n=Math.max(0,Number(item.bandejas)||Number(props.bandejas)||0);
  let por=Math.max(0,Number(item.puertosBandeja)||Number(item.puertos_bandeja)||Number(props.puertos_bandeja)||0);
  if(n&&por){ total=n*por; }
  else if(n){ por=Math.max(1,Math.ceil(total/n)); total=n*por; }
  else { por=Math.min(12,total); n=Math.max(1,Math.ceil(total/por)); total=n*por; }
  return{total,por,n};
}

function odfChassis(item,lbl,tag,over){
  const rep=repartoOdf(item),nU=Math.max(1,Number(item.tamano)||1);
  const colsB=[],strip=[];
  let fused=0,hechos=0;

  for(let t=1;t<=rep.n;t++){
    const desde=hechos+1;
    const cerrada=dyn.bandejasCerradas.has(item.id+':'+t);
    const cT=[],sT=[];

    for(let k=0;k<rep.por&&hechos<rep.total;k++){
      const n=++hechos;
      const eB=mkEp(item.id,'ODF',n,'B',{name:item.nombre}),eA=mkEp(item.id,'ODF',n,'A',{name:item.nombre});
      const o=otherEnd(eB),d=otherEnd(eA);if(o&&d)fused++;
      const lc=odfPortColor(item.id,n);
      const cbNodes=o
        ? [
            domEl('div',{class:'dot',style:`background:${typeColor(o)}`}),
            domEl('span',{text:eqOf(o)?eqOf(o).nombre.split(' ')[0]:(cableById(o.eqId)?cableById(o.eqId).nombre:'Cable')}),
            domEl('span',{class:'m',text:String(o.port).replace('Hilo ','H')}),
          ]
        : [domEl('span',{text:'LIBRE'})];
      const caNodes=d
        ? [
            domEl('span',{text:`P${n}`}),
            domEl('span',{class:'m',text:eqOf(d)?eqOf(d).nombre.split(' ')[0]:''}),
            domEl('span',{class:'m',text:String(d.port)}),
          ]
        : [
            domEl('span',{text:`P${n}`}),
            domEl('span',{class:'m',text:'—'}),
          ];
      cT.push(domEl('div',{class:'col'},
        domEl('div',{class:`cell ${o?'':'free2'} ${selCls(eB)}`,attrs:{'data-ep':eB.key,'data-ctx':'rack'}},...cbNodes),
        domEl('div',{class:'splice'},domEl('i',{class:(o||d)?'on':'',style:lc?`--lc:${lc}`:''})),
        domEl('div',{class:`cell ${selCls(eA)}`,style:d?'':'color:#999',attrs:{'data-ep':eA.key,'data-ctx':'rack'}},...caNodes)));
      sT.push(domEl('div',{class:'pn'},
        domEl('span',{class:`pt ${selCls(eA)}`,style:`--pb:${PORT_BG.ODF};${lcStyle(eA)}`,attrs:{'data-ep':eA.key,'data-ctx':'rack'}}),
        domEl('span',{class:'n',text:String(n)})));
    }

    if(!cT.length)break;
    const trayAttrs={'data-v25e-click':'toggle-odf-tray','data-v25e-arg':String(item.id),'data-v25e-arg2':String(t),'data-v25e-stop':'1'};
    colsB.push(domEl('div',{class:'odf-tray'},
      domEl('div',{class:'odf-tray-h',style:'cursor:pointer',attrs:trayAttrs,text:`${cerrada?'▸':'▾'} B${t} · P${desde}-P${hechos}`}),
      ...(cerrada?[]:[domEl('div',{class:'grid16'},...cT)])));
    strip.push(domEl('div',{class:'odf-tr'},
      domEl('span',{class:'lb',style:'cursor:pointer',attrs:trayAttrs,text:`${cerrada?'▸':'▾'} B${t}`}),
      ...(cerrada?[]:sT)));
  }

  const ex=item.faceBExpanded;
  return domEl('div',{class:`eqp${over?' over':''}`,style:`min-height:${nU*44}px`},
    railEl(lbl,nU),
    domEl('div',{class:'fp'},
      ...scrEls(),
      domEl('div',{class:'odf-h'},
        tag,
        domEl('span',{class:'ename',text:item.nombre}),
        ...eqBadgesNodes(item),
        eqBtnsEl(item),
        domEl('span',{class:'cnt',text:`${fused}/${rep.total} ENLAZADOS · ${rep.total*2} PUNTOS · ${rep.n}×${rep.por} · ${nU}U${ex?' · ▲ CARA B (cables) · ▼ CARA A (equipos)':''}`}),
        domEl('span',{class:'sp'}),
        domEl('button',{
          class:'btn sm',
          attrs:{'data-v25e-click':'toggle-odf-face-b','data-v25e-arg':String(item.id)},
          text:ex?'OCULTAR CARA B':'VER CARA B (CABLES)',
        })),
      ex
        ? domEl('div',{class:'odfx'},...colsB)
        : domEl('div',{class:'odf-strip'},domEl('span',{class:'lb',text:'CARA A'}),...strip)),
    railEl('',nU));
}

const toggleODFFaceB=id=>{const e=equipmentData.find(x=>x.id===id);if(e){e.faceBExpanded=!e.faceBExpanded;updateUI();}};



function rackAnchor(ep){

  const el=document.querySelector(`[data-ctx="rack"][data-ep="${ep.key}"]`);if(!el)return null;

  const r=el.getBoundingClientRect();if(!r.width||!r.height)return null;

  const side=ep.type==='CABLE'?'right':ep.type==='ODF'?(ep.face==='B'?'top':'bottom'):'right';

  const box=(ep.type==='CABLE'?$('cablesList'):$('stage')).getBoundingClientRect(),cy=r.top+r.height/2;

  if(cy<box.top||cy>box.bottom)return null;

  return{x:side==='right'?r.right:r.left+r.width/2,y:side==='right'?cy:(side==='top'?r.top:r.bottom),side,ep};

}

function rackPoints(A,B,i){

  const R=$('rackArea').getBoundingClientRect(),L=$('leftPanel').getBoundingClientRect();

  const lx=e=>e.ep.type==='CABLE'?L.right+4+(i%6)*4:R.right+10+(i%8)*6;

  const ly=e=>{const k=((+e.ep.port||1)-1)%8;return e.side==='top'?e.y-6-k*3:e.y+6+k*3;};

  if(A.side==='right'&&B.side==='right'){const X=Math.max(lx(A),lx(B));return[A,{x:X,y:A.y},{x:X,y:B.y},B];}

  if(A.side==='right'||B.side==='right'){const v=A.side==='right'?A:B,h=v===A?B:A,X=lx(v),Y=ly(h);return[v,{x:X,y:v.y},{x:X,y:Y},{x:h.x,y:Y},h];}

  if(A.side===B.side){const Y=A.side==='top'?Math.min(ly(A),ly(B)):Math.max(ly(A),ly(B));return[A,{x:A.x,y:Y},{x:B.x,y:Y},B];}

  const X=R.right+10+(i%8)*6;return[A,{x:A.x,y:ly(A)},{x:X,y:ly(A)},{x:X,y:ly(B)},{x:B.x,y:ly(B)},B];

}

function clearOverlay(){clearSvg($('cablesOverlay'));}

const rackHas=ep=>!!document.querySelector(`#rackUnitsList [data-ep="${ep.key}"],#cablesList [data-ep="${ep.key}"]`);

function drawRackCables(){

  clearOverlay();if(currentView!=='rack')return;

  const svg=$('cablesOverlay'),R=$('rackArea').getBoundingClientRect();

  connections.forEach((c,i)=>{

    const A=rackAnchor(c.from),B=rackAnchor(c.to);

    if(A&&B){const rp=rackPoints(A,B,i);addConnGroup(svg,rp,c,lineR(c),'glow',(rp[0]===A?A:B).ep.key);return;}

    const vis=A||B;if(!vis)return;

    const other=A?c.to:c.from;if(rackHas(other))return;           // el otro extremo está en pantalla pero fuera del scroll

    const X=R.right+10+(i%8)*6;let pts;                                // el otro extremo está en OTRO gabinete / pestaña de cable

    if(vis.ep.type==='CABLE')pts=[vis,{x:vis.x+30,y:vis.y}];

    else if(vis.side==='right')pts=[vis,{x:X,y:vis.y},{x:X+34,y:vis.y}];

    else{const k=((+vis.ep.port||1)-1)%8,Y=vis.side==='top'?vis.y-6-k*3:vis.y+6+k*3;pts=[vis,{x:vis.x,y:Y},{x:X,y:Y},{x:X+34,y:Y}];}

    addConnGroup(svg,pts,c,lineR(c),'glow',vis.ep.key);

    const e=pts[pts.length-1],raw=(other.type==='CABLE'?'◀ ':'→ ')+epLabel(other),txt=raw.length>34?raw.slice(0,33)+'…':raw,w=txt.length*5.3+14;

    const g=svgEl('g',{class:'xtag'});

    if(other.type==='CABLE'){g.dataset.cable=other.eqId;}else{const eq=eqOf(other);if(eq)g.dataset.cab=eq.cabId;}

    const dy=vis.ep.type==='CABLE'?13:0;g.appendChild(svgEl('rect',{x:e.x+4,y:e.y-8+dy,width:w,height:16}));

    const t=svgEl('text',{x:e.x+10,y:e.y+3.6+dy});t.textContent=txt;g.appendChild(t);svg.appendChild(g);

  });

  flushChips(svg);buildPulse();

}



/* =================== PANEL DINÁMICO =================== */

const dyn={scale:1,layout:{},link:null,nodeDrag:null,raf:0,waypoints:{},waypointDrag:null,puntoPendiente:null,activeKey:null,routes:{},hasSavedLayout:false,_wpFor:null,_layFor:null,bandejasCerradas:new Set(),_bdFor:null};

function getStorageArmarioId(){

  if(window.currentArmarioId) return window.currentArmarioId;

  try{

    const p = new URLSearchParams(window.location.search);

    const arm = p.get('armario');

    if(arm) return arm;

  }catch(e){}

  return currentCabId || 'default';

}

/* Clave estable de una conexion (no depende del id numerico, que puede cambiar al re-sincronizar). */

const connKey=c=>[c.from.key,c.to.key].sort().join('~');

const keyOfId=id=>{const c=connections.find(k=>k.id===id);return c?connKey(c):null;};

function loadWaypoints(){

  const aid=getStorageArmarioId();if(dyn._wpFor===aid)return;   // se carga una sola vez por armario (no pisa lo que se esta editando)

  dyn._wpFor=aid;

  try{const raw=localStorage.getItem('popDynWaypoints2_'+aid);dyn.waypoints=raw?JSON.parse(raw):{};}catch(e){dyn.waypoints={};}

  depurarWaypoints();

}

function saveWaypoints(){

  try{localStorage.setItem('popDynWaypoints2_'+getStorageArmarioId(),JSON.stringify(dyn.waypoints));}catch(e){}

}

function saveDynLayout(){

  try{localStorage.setItem('popDynLayout_'+getStorageArmarioId(),JSON.stringify(dyn.layout));}catch(e){}

}

/* Bandejas de ODF plegadas en el panel dinámico (por equipo + número de bandeja).

   Se guardan aparte del layout y también viajan al servidor con el lienzo. */

function loadBandejas(){

  const aid=getStorageArmarioId();if(dyn._bdFor===aid)return;

  dyn._bdFor=aid;

  try{const raw=localStorage.getItem('popDynBandejas_'+aid);dyn.bandejasCerradas=new Set(raw?JSON.parse(raw):[]);}catch(e){dyn.bandejasCerradas=new Set();}

}

function saveBandejas(){

  try{localStorage.setItem('popDynBandejas_'+getStorageArmarioId(),JSON.stringify(Array.from(dyn.bandejasCerradas)));}catch(e){}

}

function toggleDynBandejaOdf(id,t){

  const k=id+':'+t;

  if(dyn.bandejasCerradas.has(k))dyn.bandejasCerradas.delete(k);else dyn.bandejasCerradas.add(k);

  saveBandejas();
  if(currentView==='tree'&&typeof renderTreeView==='function')renderTreeView();
  else if(currentView==='rack'&&typeof renderRackView==='function')renderRackView();
  else renderDyn();

}

function toggleAllOdfTrays(id,n){

  const claves=[];
  let todasCerradas=true;
  for(let t=1;t<=n;t++){
    const k=id+':'+t;claves.push(k);
    if(!dyn.bandejasCerradas.has(k))todasCerradas=false;
  }
  claves.forEach(k=>{if(todasCerradas)dyn.bandejasCerradas.delete(k);else dyn.bandejasCerradas.add(k);});
  saveBandejas();
  if(currentView==='tree'&&typeof renderTreeView==='function')renderTreeView();
  else renderDyn();

}

function loadDynLayout(){

  const aid=getStorageArmarioId();if(dyn._layFor===aid)return;

  dyn._layFor=aid;

  try{

    const raw=localStorage.getItem('popDynLayout_'+aid);

    if(raw){const l=JSON.parse(raw);if(l&&typeof l==='object'){Object.assign(dyn.layout,l);dyn.hasSavedLayout=Object.keys(l).length>0;}}

  }catch(e){}

}

const COLX={dev:1260,odf:1520,spl:1710,cable:1920};

function ozDynPortEl(ep,side,extraCls,style,tipBuilder,...hijos){
  const c=connOf(ep);
  const org=(forcedOrigin&&forcedOrigin.key===ep.key)||(session&&session.origin.key===ep.key&&!c);
  const cls=`dport ${side}${extraCls?' '+extraCls:''} ${c?'linked':''}${tl(ep)} ${isOriginEp(ep)?'is-origin':''} ${org?'org':''}`.trim();
  const el=domEl('div',{
    class:cls,
    style,
    attrs:{'data-ep':ep.key,'data-ctx':'dyn','data-side':side},
  },...hijos);
  return tipBuilder?setOzTip(el,tipBuilder):el;
}
function ozHiddenPortEl(ep,side,extraCls,left,top){
  return domEl('div',{
    class:`dport ${side}${extraCls?' '+extraCls:''}`,
    style:`position:absolute;left:${left}px;top:${top}px;opacity:0;pointer-events:none`,
    attrs:{'data-ep':ep.key,'data-ctx':'dyn','data-side':side},
  });
}

function selectDynCab(id){dynCab=id;renderDyn();}

const OZ_BUF_HEX=['#009fe3','#f39200','#009640','#8b4513','#878787','#ffffff','#e30613','#1d1d1b','#ffed00','#951b81','#e6007e','#00b1eb'];
function ozStroke(hex){const h=String(hex||'').toLowerCase();if(h==='#ffffff'||h==='#f8fafc')return '#94a3b8';if(h==='#ffed00'||h==='#eab308')return '#ca8a04';return hex||'#475569';}
function ozFg(hex){const h=String(hex||'').toLowerCase();return ['#ffffff','#f8fafc','#eab308','#ffed00','#ffc107'].includes(h)?'#111111':'#ffffff';}
let _ozDynTip=null;
const tipOf=new WeakMap();
function setOzTip(el,builder){
  if(el&&builder){el.setAttribute('data-oz-tip','1');tipOf.set(el,builder);}
  return el;
}
function showOzDynTip(e,content){
  if(!content||(typeof dyn!=='undefined'&&(dyn.nodeDrag||dyn.waypointDrag||dyn.link)))return;
  const resolved=typeof content==='function'?content():content;
  if(!resolved)return;
  if(!_ozDynTip||!document.body.contains(_ozDynTip)){_ozDynTip=document.createElement('div');_ozDynTip.className='oz-dyn-tooltip';document.body.appendChild(_ozDynTip);}
  const nodos=Array.isArray(resolved)?resolved:[resolved];
  _ozDynTip.replaceChildren(...nodos.filter(n=>n!=null&&n!==false).map(n=>n instanceof Node?n:document.createTextNode(String(n))));
  _ozDynTip.classList.add('visible');
  const r=_ozDynTip.getBoundingClientRect();
  let x=e.clientX+12,y=e.clientY+12;
  if(x+r.width>window.innerWidth-8)x=e.clientX-r.width-10;
  if(y+r.height>window.innerHeight-8)y=e.clientY-r.height-10;
  _ozDynTip.style.left=Math.max(6,x)+'px';_ozDynTip.style.top=Math.max(6,y)+'px';
}
function hideOzDynTip(){if(_ozDynTip)_ozDynTip.classList.remove('visible');}

function isCableOnLeft(k){
  const posLayout=dyn&&dyn.layout&&dyn.layout[k.id];
  if(!posLayout)return false;
  const eqXs=[];
  equipmentData.filter(e=>dynCab==='all'||e.cabId===dynCab).forEach(e=>{
    const l=dyn.layout&&dyn.layout[e.id];
    if(l&&Number.isFinite(l.x))eqXs.push(l.x);
  });
  const refX=eqXs.length?(eqXs.reduce((a,b)=>a+b,0)/eqXs.length):1520;
  return posLayout.x<refX-40;
}

function renderOzDynCable(k){
  const total=Math.max(1,Number(k.hilos)||1);
  const perBuf=Number(k.cable_tipo&&k.cable_tipo.propiedades&&(k.cable_tipo.propiedades.fibrasLoose||k.cable_tipo.propiedades.fibras_por_tubo))||(Number(k.cable_tipo&&k.cable_tipo.fibrasLoose)||12);
  const numBufs=Math.ceil(total/perBuf);
  const isLeft=isCableOnLeft(k);
  const sideLetter=isLeft?'L':'R';
  const portSide=isLeft?'right':'left';
  const units=[];
  for(let b=0;b<numBufs;b++){
    const bHex=OZ_BUF_HEX[b%12];
    const startIdx=b*perBuf;
    const endIdx=Math.min(total,startIdx+perBuf);
    const bCount=endIdx-startIdx;
    const rows=[];
    for(let i=startIdx;i<endIdx;i++){
      const h=hiloInfo(k,i),ep=hiloEp(k,i),c=connOf(ep),used=!!c;
      const strokeCol=ozStroke(h.hex);
      const bg=used?h.hex:'#f8fafc';
      const fg=used?ozFg(h.hex):'#111111';
      const pw=(c&&typeof energy!=='undefined'&&energy&&energy.has(c.id))?energy.get(c.id).power:null;
      const tipBuilder=()=>[
        domEl('span',{class:'oz-tip-dot',style:`background:${h.hex}`}),
        domEl('b',{text:`${sideLetter}${i+1}`}),
        ` (${k.nombre})`,
        ...(pw!=null?[' · ',domEl('b',{text:`${pw>=0?'+':''}${pw.toFixed(2)} dBm`})]:[]),
      ];
      const arrow=used?domEl('span',{class:`oz-dyn-strand-arrow ${isLeft?'is-left':'is-right'}`}):null;
      const portNode=ozDynPortEl(
        ep,
        portSide,
        'oz-dyn-strand-port',
        `background:${bg};border-color:${strokeCol};color:${fg};--pc:${c?connColor(c):'#fff'}`,
        tipBuilder,
        String(i+1),
        arrow
      );
      const dotNode=domEl('span',{class:'oz-dyn-dotted',style:`border-top-color:${strokeCol}`});
      const rowNode=domEl('div',{class:'drow oz-dyn-strand-row'},...(isLeft?[dotNode,portNode]:[portNode,dotNode]));
      setOzTip(rowNode,tipBuilder);
      rows.push(rowNode);
    }
    const subCode=`${bCount}-${k.nombre} ${b+1}`;
    const acts=b===0?domEl('span',{class:'dacts oz-dyn-acts'},
      domEl('button',{title:'Editar nombre y etiquetas del cable',attrs:{'data-v25e-click':'open-cable-props','data-v25e-arg':String(k.id)},text:'✎'}),
      domEl('button',{title:'Mover a otro gabinete',attrs:{'data-v25e-click':'move-cable','data-v25e-arg':String(k.id)},text:'⇄'}),
      domEl('button',{title:'Quitar cable',attrs:{'data-v25e-click':'delete-cable','data-v25e-arg':String(k.id)},text:'✕'})):null;
    const sheath=domEl('div',{
      class:`oz-dyn-sheath ${isLeft?'is-left':'is-right'}`,
      title:'Propiedades del cable',
      style:'cursor:pointer;',
      attrs:{'data-v25e-click':'open-cable-props','data-v25e-arg':String(k.id)},
    },domEl('div',{class:'oz-dyn-sheath-text'},domEl('b',{text:k.nombre}),domEl('small',{text:subCode}),acts));
    const bar=domEl('div',{class:'oz-dyn-buffer-bar',style:`background:${bHex}`});
    const col=domEl('div',{class:'oz-dyn-strands-col'},...rows);
    units.push(domEl('div',{class:'oz-dyn-cable-unit'},...(isLeft?[sheath,bar,col]:[col,bar,sheath])));
  }
  const tagsNodes=eqTagsNodes(k);
  const caption=tagsNodes.length?domEl('div',{
    class:'oz-dyn-cable-caption',
    style:'margin-top:5px;display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center;',
  },domEl('div',{
    class:'oz-dyn-tags-row',
    style:'display:flex;flex-wrap:wrap;gap:4px;align-items:center;justify-content:center;margin-top:2px;',
  },...tagsNodes)):null;
  return domEl('div',{class:'dnode oz-dyn-cable',attrs:{'data-node':String(k.id)}},...units,caption);
}

function renderOzDynSplitter(eq){
  const outCount=Math.max(2,splitN(eq.id));
  const SPL_W=38;
  const STEP_OUT=outCount>32?6.5:(outCount>16?8.5:10.5);
  const SPL_H=Math.max(78,Math.round((outCount-1)*STEP_OUT+14));
  const inY=Math.round(SPL_H/2);
  const inEp=mkEp(eq.id,'SPLITTER','IN');
  const cIn=connOf(inEp);
  const pIn=(cIn&&typeof energy!=='undefined'&&energy&&energy.has(cIn.id))?energy.get(cIn.id).power:null;
  const pOut=pIn!=null?(pIn-splitLoss(eq.id)):null;
  const inPotStr=pIn!=null?`${pIn>=0?'+':''}${pIn.toFixed(2)} dBm`:'— dBm';
  const outPotStr=pOut!=null?`${pOut>=0?'+':''}${pOut.toFixed(2)} dBm`:'— dBm';
  const inPortNode=ozDynPortEl(
    inEp,'left','oz-dyn-spl-in',
    `position:absolute;left:-4px;top:${inY-4}px;--pc:${cIn?connColor(cIn):'#fff'}`,
    ()=>[domEl('b',{text:`${eq.nombre} · IN`}),' · Potencia: ',domEl('b',{text:inPotStr})]
  );
  const outPorts=[];
  for(let i=1;i<=outCount;i++){
    const oy=Math.round(7+(i-1)*STEP_OUT);
    const outEp=mkEp(eq.id,'SPLITTER',`OUT ${i}`);
    const cOut=connOf(outEp);
    outPorts.push(ozDynPortEl(
      outEp,'right','oz-dyn-spl-out',
      `position:absolute;left:${SPL_W-4}px;top:${oy-4}px;--pc:#fff`,
      ()=>[domEl('b',{text:`${eq.nombre} · OUT ${i}`}),` · ${cOut?'Conectado':'Libre'} · Potencia: `,domEl('b',{text:outPotStr})]
    ));
  }
  const divStr=`01x${String(outCount).padStart(2,'0')} ${eq.clase||'AF'}`;
  const stage=domEl('div',{class:'oz-dyn-spl-stage',style:`position:relative;width:${SPL_W}px;height:${SPL_H}px`},
    svgEl('svg',{width:SPL_W,height:SPL_H,viewBox:`0 0 ${SPL_W} ${SPL_H}`,style:'overflow:visible;display:block'},
      svgEl('polygon',{points:`0,${inY} ${SPL_W},0 ${SPL_W},${SPL_H}`,class:'oz-dyn-spl-poly'})),
    inPortNode,
    ...outPorts);
  setOzTip(stage,()=>[domEl('b',{text:eq.nombre}),` (${divStr}) · -${splitLoss(eq.id).toFixed(1)} dB`]);
  return domEl('div',{class:'dnode oz-dyn-splitter',attrs:{'data-node':String(eq.id)}},
    stage,
    domEl('div',{class:'oz-dyn-spl-caption'},
      domEl('b',{text:eq.nombre}),
      domEl('small',{text:`(${divStr})`}),
      domEl('div',{class:'oz-dyn-tags-row',style:'display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:2px;'},...eqTagsNodes(eq)),
      domEl('span',{class:'dacts oz-dyn-acts'},...eqActionsNodes(eq))));
}

function renderOzDynOdf(eq){
  const rep=repartoOdf(eq);
  const ODF_W=56;
  let curY=4;
  const rows=[];
  let hechos=0,fused=0;
  for(let t=1;t<=rep.n;t++){
    const desde=hechos+1,hasta=Math.min(rep.total,hechos+rep.por);
    const cerrada=dyn.bandejasCerradas.has(eq.id+':'+t);
    const hdrY=curY;
    rows.push({kind:'hdr',t,desde,hasta,cerrada,y:hdrY});
    curY+=13;
    for(let k=0;k<rep.por&&hechos<rep.total;k++){
      const n=++hechos;
      const eA=mkEp(eq.id,'ODF',n,'A',{name:eq.nombre});
      const eB=mkEp(eq.id,'ODF',n,'B',{name:eq.nombre});
      const cA=connOf(eA),cB=connOf(eB);
      if(cA&&cB)fused++;
      if(!cerrada){
        rows.push({kind:'port',t,n,eA,eB,cA,cB,y:curY});
        curY+=11.5;
      }else{
        rows.push({kind:'hidden_port',t,n,eA,eB,cA,cB,y:hdrY+5});
      }
    }
    if(!cerrada)curY+=2;
  }
  const ODF_H=Math.max(44,Math.round(curY+2));
  const svgKids=[svgEl('rect',{x:0,y:0,width:ODF_W,height:ODF_H,rx:4,fill:'rgba(255,255,255,0.68)',stroke:'#000000','stroke-width':1.5})];
  const portNodes=[];
  rows.forEach(r=>{
    if(r.kind==='hdr'){
      const g=svgEl('g',{
        class:'oz-dyn-slot-hit',
        'data-v25e-click':'toggle-odf-tray',
        'data-v25e-arg':String(eq.id),
        'data-v25e-arg2':String(r.t),
        'data-v25e-stop':'1',
      },
        svgEl('rect',{x:2,y:r.y,width:ODF_W-4,height:10.5,rx:2,fill:r.cerrada?'#f8fafc':'#e2e8f0',stroke:'#cbd5e1','stroke-width':0.7}),
        svgEl('text',{x:ODF_W/2,y:r.y+7.5,'text-anchor':'middle','font-size':7,'font-weight':800,fill:'#0f172a'},`${r.cerrada?'▸':'▾'} S${r.t} · P${r.desde}–${r.hasta}`));
      setOzTip(g,()=>[domEl('b',{text:`${eq.nombre} · Slot ${r.t} (Puertos ${r.desde}–${r.hasta})`}),` · Clic para ${r.cerrada?'desplegar':'plegar'}`]);
      svgKids.push(g);
    }else if(r.kind==='port'){
      const py=r.y+4.5;
      const linked=!!(r.cA||r.cB);
      svgKids.push(
        svgEl('line',{x1:0,y1:py,x2:ODF_W,y2:py,stroke:linked?'#1e293b':'#cbd5e1','stroke-width':1.1,'stroke-dasharray':'2 2'}),
        svgEl('text',{x:ODF_W/2,y:py+2.5,'text-anchor':'middle','font-size':7.2,'font-weight':700,fill:'#1d1d1f'},`P${r.n}`));
      const pA=(r.cA&&typeof energy!=='undefined'&&energy&&energy.has(r.cA.id))?energy.get(r.cA.id).power:null;
      const pB=(r.cB&&typeof energy!=='undefined'&&energy&&energy.has(r.cB.id))?energy.get(r.cB.id).power:null;
      portNodes.push(
        ozDynPortEl(r.eA,'left','oz-dyn-odf-port',`position:absolute;left:-4px;top:${py-4}px;--pc:#fff`,
          ()=>[domEl('b',{text:`${eq.nombre} · S${r.t} · P${r.n} Cara A (Equipos)`}),` · ${r.cA?'Conectado':'Libre'}`,...(pA!=null?[' · Potencia: ',domEl('b',{text:`${pA>=0?'+':''}${pA.toFixed(2)} dBm`})]:[])]),
        ozDynPortEl(r.eB,'right','oz-dyn-odf-port',`position:absolute;left:${ODF_W-4}px;top:${py-4}px;--pc:#fff`,
          ()=>[domEl('b',{text:`${eq.nombre} · S${r.t} · P${r.n} Cara B (Cables)`}),` · ${r.cB?'Conectado':'Libre'}`,...(pB!=null?[' · Potencia: ',domEl('b',{text:`${pB>=0?'+':''}${pB.toFixed(2)} dBm`})]:[])]));
    }else if(r.kind==='hidden_port'){
      portNodes.push(
        ozHiddenPortEl(r.eA,'left','oz-dyn-odf-port',-4,r.y-4),
        ozHiddenPortEl(r.eB,'right','oz-dyn-odf-port',ODF_W-4,r.y-4));
    }
  });
  const todasCerradas=Array.from({length:rep.n},(_,i)=>dyn.bandejasCerradas.has(eq.id+':'+(i+1))).every(Boolean);
  const stage=domEl('div',{style:`position:relative;width:${ODF_W}px;height:${ODF_H}px`},
    svgEl('svg',{width:ODF_W,height:ODF_H,viewBox:`0 0 ${ODF_W} ${ODF_H}`,style:'overflow:visible;display:block'},...svgKids),
    ...portNodes);
  setOzTip(stage,()=>[domEl('b',{text:eq.nombre}),` (ODF ${rep.total}P · ${rep.n} Slot${rep.n>1?'s':''}) · ${fused}/${rep.total} enlazados`]);
  return domEl('div',{class:'dnode oz-dyn-odf',attrs:{'data-node':String(eq.id)}},
    stage,
    domEl('div',{class:'oz-dyn-spl-caption'},
      domEl('b',{text:eq.nombre}),
      domEl('small',{text:`(ODF ${rep.total}P · ${rep.n} Slot${rep.n>1?'s':''})`}),
      domEl('div',{class:'oz-dyn-tags-row',style:'display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:2px;'},...eqTagsNodes(eq)),
      domEl('span',{class:'dacts oz-dyn-acts'},
        ...eqActionsNodes(eq),
        domEl('button',{
          type:'button',
          class:'btn sm',
          title:'Plegar o desplegar todas las bandejas',
          attrs:{'data-v25e-click':'toggle-all-odf-trays','data-v25e-arg':String(eq.id),'data-v25e-arg2':String(rep.n),'data-v25e-stop':'1'},
          text:`Bandejas ${todasCerradas?'▸':'▾'}`,
        }))));
}

function renderOzDynOlt(eq){
  const W=104,rowH=11.5,bevel=10;
  const esMod=(eq.formato==='modular'||(eq.slots_detalle&&eq.slots_detalle.length>1)||eq.tamano>1||Number(eq.slots)>1);
  const nPon=Math.max(1,Number(eq.pon)||8);
  const nSfp=Number.isFinite(Number(eq.sfp))?Number(eq.sfp):2;
  const nRj45=Number.isFinite(Number(eq.rj45))?Number(eq.rj45):0;
  const hasMgmt=eq.mgmt!==false,hasConsole=eq.console!==false;
  const slots=esMod?getOltSlots(eq):[{slot:1,tarjeta:`GPON ${nPon}P`,puertos:nPon}];
  let curY=6;
  const rows=[];
  let pGlobal=1;
  slots.forEach((s,sIdx)=>{
    const sNum=s.slot!==undefined?s.slot:(sIdx+1);
    const sName=s.tarjeta||(s.puertos===0?'Vacío':`Tarjeta ${sNum}`);
    const sPuertos=Number(s.puertos)||0;
    const slotKey=`olt_${eq.id}:${sNum}`;
    const cerrada=dyn.bandejasCerradas.has(slotKey);
    const hdrY=curY;
    rows.push({kind:'slot_hdr',sNum,sName,sPuertos,sIdx,slotKey,cerrada,y:hdrY});
    curY+=13;
    for(let p=1;p<=sPuertos;p++){
      const ep=mkEp(eq.id,'OLT',`PON ${pGlobal}`);
      const c=connOf(ep);
      if(!cerrada){
        rows.push({kind:'pon',sNum,p,pGlobal,ep,c,esMod,y:curY});
        curY+=rowH;
      }else{
        rows.push({kind:'hidden_port',ep,y:hdrY+5});
      }
      pGlobal++;
    }
    if(!cerrada&&sPuertos>0)curY+=2;
  });
  const extras=[];
  for(let i=1;i<=nSfp;i++)extras.push({ep:mkEp(eq.id,'OLT',`SFP+ ${i}`),lbl:`SFP+ ${i} · uplink`,kind:'SFP'});
  for(let i=1;i<=nRj45;i++)extras.push({ep:mkEp(eq.id,'OLT',`RJ45 ${i}`),lbl:`RJ45 ${i} · datos`,kind:'RJ45'});
  if(hasMgmt)extras.push({ep:mkEp(eq.id,'OLT','RJ45 MGMT'),lbl:'RJ45 MGMT',kind:'MGMT'});
  if(hasConsole)extras.push({ep:mkEp(eq.id,'OLT','RJ45 CONSOLE'),lbl:'CONSOLE · CLI',kind:'CON'});
  if(extras.length){
    const upKey=`olt_up_${eq.id}:1`;
    const upCerrada=dyn.bandejasCerradas.has(upKey);
    const upHdrY=curY;
    rows.push({kind:'uplink_hdr',upKey,upCerrada,count:extras.length,y:upHdrY});
    curY+=13;
    extras.forEach(ex=>{
      const c=connOf(ex.ep);
      if(!upCerrada){
        rows.push({kind:'extra',ex,c,y:curY});
        curY+=rowH;
      }else{
        rows.push({kind:'hidden_port',ep:ex.ep,y:upHdrY+5});
      }
    });
  }
  const totalH=Math.max(58,Math.round(curY+4));
  const polyPts=`0,${bevel} ${bevel},0 ${W},0 ${W},${totalH} ${bevel},${totalH} 0,${totalH-bevel}`;
  const svgKids=[
    svgEl('polygon',{points:polyPts,fill:'rgba(255,255,255,0.68)',stroke:'#000000','stroke-width':1.6,'stroke-linejoin':'round'}),
    svgEl('line',{x1:bevel,y1:0,x2:bevel,y2:totalH,stroke:'#cbd5e1','stroke-width':1}),
  ];
  const portNodes=[],editBtns=[];
  rows.forEach(r=>{
    if(r.kind==='slot_hdr'){
      const shortCard=r.sName.length>11?r.sName.slice(0,11):r.sName;
      const g=svgEl('g',{
        class:'oz-dyn-slot-hit',
        'data-v25e-click':'toggle-odf-tray',
        'data-v25e-arg':`olt_${eq.id}`,
        'data-v25e-arg2':String(r.sNum),
        'data-v25e-stop':'1',
      },
        svgEl('rect',{x:12,y:r.y-1,width:W-16,height:11,rx:2.5,fill:r.cerrada?'#f8fafc':'#f1f5f9',stroke:'#cbd5e1','stroke-width':0.8}),
        svgEl('text',{x:15,y:r.y+7.2,'font-size':7.2,'font-weight':800,fill:'#0f172a'},`${r.cerrada?'▸':'▾'} SLOT ${r.sNum} · ${shortCard}`));
      setOzTip(g,()=>[domEl('b',{text:`${eq.nombre} · Slot ${r.sNum} (${r.sName})`}),` · Clic en la flechita para ${r.cerrada?'mostrar':'ocultar'} sus ${r.sPuertos} puertos PON`]);
      svgKids.push(g);
      editBtns.push(domEl('button',{
        type:'button',
        class:'oz-dyn-slot-edit-btn',
        style:`left:${W-18}px;top:${r.y-1}px`,
        title:`Editar propiedades del Slot ${r.sNum}`,
        attrs:{'data-v25e-click':'edit-olt-slot','data-v25e-arg':String(eq.id),'data-v25e-arg2':String(r.sIdx),'data-v25e-stop':'1'},
        text:'✎',
      }));
    }else if(r.kind==='pon'){
      const py=r.y+4.5;
      const lbl=r.esMod?`S${r.sNum} · PON ${r.pGlobal}`:`PON ${r.pGlobal}`;
      const txVal=getTx(r.ep);
      svgKids.push(
        svgEl('text',{x:15,y:py+2.5,'font-size':7.6,'font-weight':600,fill:'#1e293b'},lbl),
        svgEl('line',{x1:W-18,y1:py,x2:W-2,y2:py,stroke:'#94a3b8','stroke-width':1,'stroke-dasharray':'2 2'}));
      portNodes.push(ozDynPortEl(
        r.ep,'right','oz-dyn-olt-port',
        `position:absolute;left:${W-6}px;top:${py-4}px;--pc:#fff`,
        ()=>[domEl('b',{text:`${eq.nombre} · ${lbl}`}),` · ${r.c?'Conectado':'Libre'} · TX: `,domEl('b',{text:`${fmt(txVal)} dBm`})]
      ));
    }else if(r.kind==='uplink_hdr'){
      const g=svgEl('g',{
        class:'oz-dyn-slot-hit',
        'data-v25e-click':'toggle-odf-tray',
        'data-v25e-arg':`olt_up_${eq.id}`,
        'data-v25e-arg2':'1',
        'data-v25e-stop':'1',
      },
        svgEl('rect',{x:12,y:r.y-1,width:W-16,height:11,rx:2.5,fill:r.upCerrada?'#f8fafc':'#f1f5f9',stroke:'#cbd5e1','stroke-width':0.8}),
        svgEl('text',{x:15,y:r.y+7.2,'font-size':7.2,'font-weight':800,fill:'#334155'},`${r.upCerrada?'▸':'▾'} UPLINK / CTRL`),
        svgEl('text',{x:W-7,y:r.y+7.2,'text-anchor':'end','font-size':6.8,'font-weight':700,fill:'#64748b'},`${r.count}P`));
      setOzTip(g,()=>[domEl('b',{text:`${eq.nombre} · Uplink / Datos / Control`}),` · Clic para ${r.upCerrada?'desplegar':'plegar'} (${r.count} puertos)`]);
      svgKids.push(g);
    }else if(r.kind==='extra'){
      const py=r.y+4.5;
      const colTxt=r.ex.kind==='MGMT'?'#0284c7':(r.ex.kind==='CON'?'#64748b':'#1e293b');
      svgKids.push(
        svgEl('text',{x:15,y:py+2.5,'font-size':7.3,'font-weight':600,fill:colTxt},r.ex.lbl),
        svgEl('line',{x1:W-16,y1:py,x2:W-2,y2:py,stroke:'#cbd5e1','stroke-width':1,'stroke-dasharray':'2 2'}));
      portNodes.push(ozDynPortEl(
        r.ex.ep,'right','oz-dyn-olt-port',
        `position:absolute;left:${W-6}px;top:${py-4}px;--pc:#fff`,
        ()=>[domEl('b',{text:`${eq.nombre} · ${r.ex.lbl}`}),` · ${r.c?'Conectado':'Libre'}`]
      ));
    }else if(r.kind==='hidden_port'){
      portNodes.push(ozHiddenPortEl(r.ep,'right','oz-dyn-olt-port',W-6,r.y-4));
    }
  });
  const stage=domEl('div',{style:`position:relative;width:${W}px;height:${totalH}px`},
    svgEl('svg',{width:W,height:totalH,viewBox:`0 0 ${W} ${totalH}`,style:'overflow:visible;display:block'},...svgKids),
    ...editBtns,
    ...portNodes);
  setOzTip(stage,()=>[domEl('b',{text:eq.nombre}),` (OLT · ${eq.tamano}U · ${nPon} PON)`]);
  return domEl('div',{class:'dnode oz-dyn-olt',attrs:{'data-node':String(eq.id)}},
    stage,
    domEl('div',{class:'oz-dyn-spl-caption'},
      domEl('b',{text:eq.nombre}),
      domEl('small',{text:`(OLT · ${eq.tamano}U)`}),
      domEl('div',{class:'oz-dyn-tags-row',style:'display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:2px;'},...eqTagsNodes(eq)),
      domEl('span',{class:'dacts oz-dyn-acts'},...eqActionsNodes(eq))));
}

function renderOzDynSwitch(eq){
  const W=96,rowH=11.5,bevel=8;
  let curY=6;
  const rows=[];
  const sfpKey=`sw_sfp_${eq.id}:1`;
  const sfpCerrada=dyn.bandejasCerradas.has(sfpKey);
  rows.push({kind:'hdr',key:'sw_sfp_'+eq.id,t:1,lbl:'SFP+ (1–4)',cerrada:sfpCerrada,y:curY});
  curY+=13;
  for(let i=1;i<=4;i++){
    const ep=mkEp(eq.id,'SWITCH',`SFP+ ${i}`),c=connOf(ep);
    if(!sfpCerrada){rows.push({kind:'port',ep,c,lbl:`SFP+ ${i}`,y:curY});curY+=rowH;}
    else rows.push({kind:'hidden_port',ep,y:curY-8});
  }
  const rjKey=`sw_rj_${eq.id}:1`;
  const rjCerrada=dyn.bandejasCerradas.has(rjKey);
  rows.push({kind:'hdr',key:'sw_rj_'+eq.id,t:1,lbl:'RJ45 (1–8)',cerrada:rjCerrada,y:curY});
  curY+=13;
  for(let i=1;i<=8;i++){
    const ep=mkEp(eq.id,'SWITCH',`RJ45 ${i}`),c=connOf(ep);
    if(!rjCerrada){rows.push({kind:'port',ep,c,lbl:`RJ45 ${i}`,y:curY});curY+=rowH;}
    else rows.push({kind:'hidden_port',ep,y:curY-8});
  }
  const totalH=Math.max(50,Math.round(curY+4));
  const polyPts=`0,${bevel} ${bevel},0 ${W},0 ${W},${totalH} ${bevel},${totalH} 0,${totalH-bevel}`;
  const svgKids=[
    svgEl('polygon',{points:polyPts,fill:'rgba(255,255,255,0.68)',stroke:'#000000','stroke-width':1.5,'stroke-linejoin':'round'}),
    svgEl('line',{x1:bevel,y1:0,x2:bevel,y2:totalH,stroke:'#cbd5e1','stroke-width':1}),
  ];
  const portNodes=[];
  rows.forEach(r=>{
    if(r.kind==='hdr'){
      svgKids.push(svgEl('g',{
        class:'oz-dyn-slot-hit',
        'data-v25e-click':'toggle-odf-tray',
        'data-v25e-arg':String(r.key),
        'data-v25e-arg2':String(r.t),
        'data-v25e-stop':'1',
      },
        svgEl('rect',{x:11,y:r.y-1,width:W-15,height:11,rx:2.5,fill:r.cerrada?'#f8fafc':'#f1f5f9',stroke:'#cbd5e1','stroke-width':0.8}),
        svgEl('text',{x:14,y:r.y+7.2,'font-size':7.2,'font-weight':800,fill:'#0f172a'},`${r.cerrada?'▸':'▾'} ${r.lbl}`)));
    }else if(r.kind==='port'){
      const py=r.y+4.5;
      svgKids.push(
        svgEl('text',{x:14,y:py+2.5,'font-size':7.5,'font-weight':600,fill:'#1e293b'},r.lbl),
        svgEl('line',{x1:W-16,y1:py,x2:W,y2:py,stroke:'#cbd5e1','stroke-width':1,'stroke-dasharray':'2 2'}));
      portNodes.push(ozDynPortEl(
        r.ep,'right','oz-dyn-olt-port',
        `position:absolute;left:${W-4}px;top:${py-4}px;--pc:#fff`,
        ()=>[domEl('b',{text:`${eq.nombre} · ${r.lbl}`}),` · ${r.c?'Conectado':'Libre'}`]
      ));
    }else if(r.kind==='hidden_port'){
      portNodes.push(ozHiddenPortEl(r.ep,'right','oz-dyn-olt-port',W-6,r.y-4));
    }
  });
  return domEl('div',{class:'dnode oz-dyn-switch',attrs:{'data-node':String(eq.id)}},
    domEl('div',{style:`position:relative;width:${W}px;height:${totalH}px`},
      svgEl('svg',{width:W,height:totalH,viewBox:`0 0 ${W} ${totalH}`,style:'overflow:visible;display:block'},...svgKids),
      ...portNodes),
    domEl('div',{class:'oz-dyn-spl-caption'},
      domEl('b',{text:eq.nombre}),
      domEl('small',{text:`(SWITCH · ${eq.tamano}U)`}),
      domEl('div',{class:'oz-dyn-tags-row',style:'display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:2px;'},...eqTagsNodes(eq)),
      domEl('span',{class:'dacts oz-dyn-acts'},...eqActionsNodes(eq))));
}

function renderDyn(){
  loadWaypoints();
  loadDynLayout();
  loadBandejas();
  const dynCabsEl=$('dynCabs');
  if(dynCabsEl){
    dynCabsEl.replaceChildren();
    const todos=document.createElement('button');todos.className=`dcab ${dynCab==='all'?'on':''}`;todos.setAttribute('data-v25e-click','select-dyn-cab');todos.setAttribute('data-v25e-arg','all');todos.textContent='Todos';dynCabsEl.appendChild(todos);
    cabinets.forEach((c,i)=>{
      const b=document.createElement('button');b.className=`dcab ${dynCab===c.id?'on':''}`;b.style.setProperty('--cc',CAB_COLORS[i%CAB_COLORS.length]);b.setAttribute('data-v25e-click','select-dyn-cab');b.setAttribute('data-v25e-arg',String(c.id));b.textContent=c.nombre;dynCabsEl.appendChild(b);
    });
  }
  const world=$('dynWorld');if(!world)return;
  world.querySelectorAll('.dnode').forEach(n=>n.remove());
  const dnodes=[];
  cables.filter(k=>dynCab==='all'||k.cabId===dynCab).forEach(k=>{dnodes.push(renderOzDynCable(k));});
  equipmentData.filter(e=>dynCab==='all'||e.cabId===dynCab).forEach(eq=>{
    if(eq.tipo==='ODF')dnodes.push(renderOzDynOdf(eq));
    else if(eq.tipo==='OLT')dnodes.push(renderOzDynOlt(eq));
    else if(eq.tipo==='SWITCH')dnodes.push(renderOzDynSwitch(eq));
    else dnodes.push(renderOzDynSplitter(eq));
  });
  world.append(...dnodes);
  if(!world.__ozTipBound){
    world.__ozTipBound=true;
    world.addEventListener('mousemove',ev=>{const t=ev.target.closest('[data-oz-tip]');const tip=t?tipOf.get(t):null;if(tip)showOzDynTip(ev,tip);else hideOzDynTip();});
    world.addEventListener('mouseleave',hideOzDynTip);
  }
  const nodes=[...world.querySelectorAll('.dnode')];
  nodes.forEach(n=>{
    const id=n.dataset.node;
    if(!dyn.layout[id]){
      const eq=equipmentData.find(e=>String(e.id)===id);
      const col=cableById(id)?'cable':eq&&eq.tipo==='ODF'?'odf':eq&&eq.tipo==='SPLITTER'?'spl':'dev';
      let y=920;
      nodes.forEach(m=>{
        const l=dyn.layout[m.dataset.node];
        if(l&&Math.abs(l.x-COLX[col])<50)y=Math.max(y,l.y+(m.offsetHeight||120)+32);
      });
      dyn.layout[id]={x:COLX[col],y};
    }
    n.style.left=dyn.layout[id].x+'px';
    n.style.top=dyn.layout[id].y+'px';
  });
  // Si el layout cargado tenía coordenadas antiguas en la esquina superior izquierda (< 400px),
  // trasladar todos los nodos y puntos de control al centro del lienzo (1600, 1080)
  if(nodes.length){
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    nodes.forEach(n=>{
      const l=dyn.layout[n.dataset.node];
      if(!l)return;
      const w=n.offsetWidth||100,h=n.offsetHeight||120;
      if(l.x<minX)minX=l.x;
      if(l.y<minY)minY=l.y;
      if(l.x+w>maxX)maxX=l.x+w;
      if(l.y+h>maxY)maxY=l.y+h;
    });
    if(minX<400||minY<220){
      const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
      const dx=Math.round(1600-cx),dy=Math.round(1080-cy);
      nodes.forEach(n=>{
        const id=n.dataset.node;
        if(dyn.layout[id]){
          dyn.layout[id].x+=dx;
          dyn.layout[id].y+=dy;
          n.style.left=dyn.layout[id].x+'px';
          n.style.top=dyn.layout[id].y+'px';
        }
      });
      Object.keys(dyn.waypoints||{}).forEach(wk=>{
        if(Array.isArray(dyn.waypoints[wk])){
          dyn.waypoints[wk]=dyn.waypoints[wk].map(w=>({...w,x:Math.round(w.x+dx),y:Math.round(w.y+dy)}));
        }
      });
      saveWaypoints();
    }
  }
  applyZoom();
  drawDyn();
  saveDynLayout();
  if(!dynView._centeredOnce){
    dynView._centeredOnce=true;
    setTimeout(()=>centrarDynArmario(false),40);
  }
}

function centrarDynArmario(forzarScroll){
  const sc=$('dynScroll'),world=$('dynWorld');
  if(!sc||!world)return;
  const nodes=[...world.querySelectorAll('.dnode')];
  if(!nodes.length)return;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  nodes.forEach(n=>{
    const x=n.offsetLeft||0,y=n.offsetTop||0,w=n.offsetWidth||100,h=n.offsetHeight||120;
    if(x<minX)minX=x;if(y<minY)minY=y;
    if(x+w>maxX)maxX=x+w;if(y+h>maxY)maxY=y+h;
  });
  const scale=dyn.scale||1;
  const viewW=sc.clientWidth||1000,viewH=sc.clientHeight||700;
  const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  const targetL=Math.max(0,Math.round(cx*scale-viewW/2));
  const targetT=Math.max(0,Math.round(cy*scale-viewH/2));
  if(forzarScroll||(dynView.l<150&&dynView.t<150)){
    dynView.l=targetL;dynView.t=targetT;
    sc.scrollLeft=targetL;sc.scrollTop=targetT;
    saveDynView();
  }
}
window.centrarDynArmario=centrarDynArmario;

const dynAutoLayout=()=>{dyn.layout={};dyn.hasSavedLayout=false;try{localStorage.removeItem('popDynLayout_'+getStorageArmarioId());}catch(e){}dyn.waypoints={};saveWaypoints();renderDyn();setTimeout(()=>centrarDynArmario(true),40);};

function toggleDynCutMode(){
  dyn.cutMode=!dyn.cutMode;
  const btn=$('btnDynCutMode');
  if(btn)btn.classList.toggle('on',!!dyn.cutMode);
  document.body.classList.toggle('dyn-cutting',!!dyn.cutMode);
  if(dyn.cutMode){
    if(torch.dir)setTorch(torch.dir);
    toast('✂ Modo CORTAR activo: haz clic en una línea para desconectarla o en un elemento para eliminarlo.');
  }else{
    toast('Modo CORTAR desactivado.');
  }
}
window.toggleDynCutMode=toggleDynCutMode;

function openAddSplitterQuick(){
  openModal();
  const sel=$('eqTipo');
  if(sel){sel.value='SPLITTER';syncAddModal();}
}
window.openAddSplitterQuick=openAddSplitterQuick;

function hideOzDynNodeMenu(){const m=$('ozDynNodeMenu');if(m)m.remove();}
function showOzDynNodeMenu(nodeId,x,y){
  hideOzDynNodeMenu();hideLineMenu();
  const k=cableById(nodeId);
  const eq=!k?equipmentData.find(e=>String(e.id)===String(nodeId)):null;
  if(!k&&!eq)return;
  const m=document.createElement('div');
  m.id='ozDynNodeMenu';
  const title=k?`${k.nombre} (${k.hilos}H)`:`${eq.nombre} (${eq.tipo})`;
  const hdr=document.createElement('div');hdr.className='oz-ctx-hdr';hdr.textContent=String(title??'');
  const bEdit=document.createElement('button');bEdit.type='button';bEdit.id='ozCtxEdit';bEdit.textContent='✎ Propiedades y Etiquetas';
  const bMove=document.createElement('button');bMove.type='button';bMove.id='ozCtxMove';bMove.textContent='⇄ Mover / Ordenar';
  const bDel=document.createElement('button');bDel.type='button';bDel.className='danger';bDel.id='ozCtxDel';bDel.textContent='✂ Eliminar';
  m.append(hdr,bEdit,bMove,bDel);
  document.body.appendChild(m);
  m.style.left=Math.max(8,Math.min(x+6,window.innerWidth-210))+'px';
  m.style.top=Math.max(8,Math.min(y+6,window.innerHeight-150))+'px';
  $('ozCtxEdit').onclick=()=>{hideOzDynNodeMenu();if(k)openCablePropsModal(k.id);else openEditModal(eq.id);};
  $('ozCtxMove').onclick=()=>{hideOzDynNodeMenu();if(k)moveCable(k.id);else moveEquipment(eq.id);};
  $('ozCtxDel').onclick=()=>{hideOzDynNodeMenu();if(k)deleteCable(k.id);else deleteEquipment(eq.id);};
}
window.showOzDynNodeMenu=showOzDynNodeMenu;
window.hideOzDynNodeMenu=hideOzDynNodeMenu;

function openCablePropsModal(cableId){
  const k=cableById(cableId);if(!k)return;
  const cId = Number(k.id);
  const inspector = window.FTTHFibraInspector || (window.parent && window.parent.FTTHFibraInspector);
  if(cId && inspector && typeof inspector.abrir === 'function'){
    inspector.abrir(cId);
    return;
  }
  const curTags=getEqTags(k);
  openDynModal(`<div class="modal" style="width:410px"><h2><span>Propiedades · ${escapeMatrixText(k.nombre)}</span><span style="cursor:pointer" data-v25e-click="close-dyn-modal">✕</span></h2>
    <div class="bd">
      <div><label>Nombre del Cable</label><input id="edCabNombre" value="${escapeMatrixText(k.nombre)}"></div>
      <div><label>Etiquetas (separadas por coma)</label><input id="edCabTags" value="${escapeMatrixText(curTags.join(', '))}" placeholder="Ej. TRONCAL, NORTE"></div>
    </div>
    <div class="ft"><button class="btn" data-v25e-click="close-dyn-modal">CANCELAR</button><button class="btn dark" id="edCabOk">GUARDAR</button></div></div>`);
  $('edCabOk').onclick=async ()=>{
    const nv=($('edCabNombre').value||'').trim();
    if(!nv){toast('El nombre no puede estar vacío.','err');return;}
    const tArr=($('edCabTags').value||'').split(',').map(s=>s.trim()).filter(Boolean);
    k.nombre=nv;k.etiquetas=tArr;k.etiqueta=tArr[0]||'';
    if(Number(k.id)){
      try{
        await fetch('/api/elementos/'+k.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({nombre:nv,propiedades_instancia:{etiquetas:tArr,etiqueta:k.etiqueta}})});
      }catch(_){}
    }
    closeDynModal();updateUI();toast('Propiedades del cable actualizadas.');
  };
}
window.openCablePropsModal=openCablePropsModal;

function applyZoom(){
  const w=$('dynWorld');let W=3200,H=2400;
  w.querySelectorAll('.dnode').forEach(n=>{W=Math.max(W,n.offsetLeft+n.offsetWidth+800);H=Math.max(H,n.offsetTop+n.offsetHeight+600);});
  w.style.width=W+'px';w.style.height=H+'px';w.style.transform=`scale(${dyn.scale})`;
  $('dynSizer').style.width=W*dyn.scale+'px';$('dynSizer').style.height=H*dyn.scale+'px';$('zoomLbl').textContent=Math.round(dyn.scale*100)+'%';
}

/* ---- persistencia de la vista (zoom + posición) ---- */
const dynView={l:0,t:0,loaded:false,_centeredOnce:false};

function saveDynView(){
  const sc=$('dynScroll');if(!sc||currentView!=='dyn')return;
  dynView.l=sc.scrollLeft;dynView.t=sc.scrollTop;
  try{localStorage.setItem('popDynView_'+getStorageArmarioId(),JSON.stringify({scale:dyn.scale,l:dynView.l,t:dynView.t}));}catch(e){}
}

function restoreDynView(){
  if(!dynView.loaded){dynView.loaded=true;try{const v=JSON.parse(localStorage.getItem('popDynView_'+getStorageArmarioId())||'null');if(v&&v.scale){dyn.scale=Math.min(2.5,Math.max(.25,v.scale));dynView.l=v.l||0;dynView.t=v.t||0;applyZoom();}}catch(e){}}
  if(dynView.l<150&&dynView.t<150){setTimeout(()=>centrarDynArmario(true),30);return;}
  const sc=$('dynScroll'),go=()=>{sc.scrollLeft=dynView.l;sc.scrollTop=dynView.t;};
  go();requestAnimationFrame(()=>{go();requestAnimationFrame(go);});
}

$('dynScroll').addEventListener('scroll',()=>{if(currentView==='dyn'){const sc=$('dynScroll');dynView.l=sc.scrollLeft;dynView.t=sc.scrollTop;}});

/* ---- paneo: arrastrar el fondo (o botón central) ---- */

let pan=null;

$('dynScroll').addEventListener('mousedown',e=>{

  const bg=!e.target.closest('.dnode,.conn,.dport,.xtag,.dhead,button');

  if(!((e.button===0&&bg)||e.button===1))return;

  if(e.button===1)e.preventDefault();

  const sc=$('dynScroll');pan={x:e.clientX,y:e.clientY,l:sc.scrollLeft,t:sc.scrollTop};document.body.classList.add('panning');

});

document.addEventListener('mousemove',e=>{if(!pan)return;const sc=$('dynScroll');sc.scrollLeft=pan.l-(e.clientX-pan.x);sc.scrollTop=pan.t-(e.clientY-pan.y);});

document.addEventListener('mouseup',()=>{if(pan){pan=null;document.body.classList.remove('panning');saveDynView();}});

window.addEventListener('beforeunload',saveDynView);

const ZMIN=.25,ZMAX=2.5;

const dynZoom=d=>{dyn.scale=Math.min(ZMAX,Math.max(ZMIN,+(dyn.scale+d).toFixed(2)));applyZoom();drawDyn();saveDynView();};

$('dynScroll').addEventListener('wheel',e=>{

  if(currentView!=='dyn')return;e.preventDefault();

  const sc=$('dynScroll'),r=sc.getBoundingClientRect(),old=dyn.scale,nw=Math.min(ZMAX,Math.max(ZMIN,+(old*(e.deltaY<0?1.1:1/1.1)).toFixed(3)));

  if(nw===old)return;

  const wx=(sc.scrollLeft+e.clientX-r.left)/old,wy=(sc.scrollTop+e.clientY-r.top)/old;

  dyn.scale=nw;applyZoom();

  sc.scrollLeft=wx*nw-(e.clientX-r.left);sc.scrollTop=wy*nw-(e.clientY-r.top);

  drawDyn();saveDynView();

},{passive:false});

function portCenter(el){const r=el.getBoundingClientRect(),w=$('dynWorld').getBoundingClientRect();return{x:(r.left+r.width/2-w.left)/dyn.scale,y:(r.top+r.height/2-w.top)/dyn.scale};}

/* ---------- Geometría ortogonal compartida ---------- */

const ORT_EPS = 0.5;

/* Une a→b con tramos a 90°. `oa`/`ob` son las orientaciones con las que hay que

   SALIR de a y ENTRAR en b ('h' horizontal · 'v' vertical). Devuelve los puntos

   intermedios y el destino. */

function tramoOrtogonal(a, oa, b, ob) {

  const sale = oa || 'h', entra = ob || 'h';

  if (Math.abs(a.x - b.x) < ORT_EPS || Math.abs(a.y - b.y) < ORT_EPS) {

    return [{ x: b.x, y: b.y }];

  }

  if (sale === 'h' && entra === 'v') return [{ x: b.x, y: a.y }, { x: b.x, y: b.y }];

  if (sale === 'v' && entra === 'h') return [{ x: a.x, y: b.y }, { x: b.x, y: b.y }];

  if (sale === 'h') {

    const mx = (a.x + b.x) / 2;

    return [{ x: mx, y: a.y }, { x: mx, y: b.y }, { x: b.x, y: b.y }];

  }

  const my = (a.y + b.y) / 2;

  return [{ x: a.x, y: my }, { x: b.x, y: my }, { x: b.x, y: b.y }];

}

/* Orientación del tramo que SALE del punto i de una polilínea. */

function orientacionDeSalida(pts, i) {

  const a = pts[i], b = pts[i + 1];

  if (!a || !b) return 'h';

  return Math.abs(a.y - b.y) < ORT_EPS ? 'h' : 'v';

}

/* Deja el trazo limpio: quita puntos repetidos, colineales y los «picos» de ida y

   vuelta que dejan las anclas cuando la geometría cambia. No altera la forma. */

function limpiarTrazado(pts, iv) {

  const salida = [{ x: pts[0].x, y: pts[0].y }];

  const ivSalida = iv ? [] : null;

  for (let k = 1; k < pts.length; k++) {

    salida.push({ x: pts[k].x, y: pts[k].y });

    if (ivSalida) ivSalida.push(iv[k - 1]);

    while (salida.length >= 3) {

      const c = salida[salida.length - 1], b = salida[salida.length - 2], a = salida[salida.length - 3];

      const mismaRecta = (Math.abs(a.x - b.x) < ORT_EPS && Math.abs(b.x - c.x) < ORT_EPS)

                      || (Math.abs(a.y - b.y) < ORT_EPS && Math.abs(b.y - c.y) < ORT_EPS);

      if (!mismaRecta) break;

      salida.splice(salida.length - 2, 1);

      if (ivSalida) ivSalida.splice(ivSalida.length - 2, 1);

    }

  }

  return iv ? { pts: salida, iv: ivSalida } : salida;

}

/* Suelta las anclas invisibles de una conexión: solo quedan los puntos del usuario.

   Se usa cuando la geometría de los nodos cambia (las anclas quedarían obsoletas). */

function soltarAnclasAutoDe(idsNodo) {

  const ids = new Set([].concat(idsNodo).map(String));

  connections.forEach(c => {

    const key = connKey(c);

    if (!ids.has(String(c.from.eqId)) && !ids.has(String(c.to.eqId))) return;

    const lista = dyn.waypoints[key];

    if (!lista) return;

    const utiles = lista.filter(w => !w.auto);

    if (utiles.length) dyn.waypoints[key] = utiles;

    else delete dyn.waypoints[key];

  });

}

/* Convierte cada codo del trazo dibujado en un punto interno de la cadena (los que

   ya eran del usuario se conservan). Así CUALQUIER codo se puede agarrar, aunque lo

   haya generado el ruteo, y la forma no se descuadra al moverlo. */

function materializarCodos(key) {

  const r = dyn.routes[key];

  if (!r || !r.pts || r.pts.length < 3) return;

  const lista = dyn.waypoints[key] || [];

  const nueva = [];

  r.pts.slice(1, -1).forEach((p, i) => {

    const previo = lista.find(w => Math.abs(w.x - p.x) < 1 && Math.abs(w.y - p.y) < 1);

    nueva.push(previo ? { ...previo } : { x: p.x, y: p.y, o: orientacionDeSalida(r.pts, i + 1), auto: true });

  });

  if (nueva.length) dyn.waypoints[key] = nueva;

}

/* Ruteo ortogonal profesional sin esquinas ficticias.

   Los waypoints en dyn.waypoints son EXCLUSIVAMENTE los puntos que el usuario ha creado

   (más anclas invisibles que congelan los codos para que añadir un control no mueva la línea).

   La linea se conecta ortogonalmente siempre a 90 grados entre los puertos y esos puntos. */

function routeDyn(p1, s1, p2, s2, i, key) {

  const wps = (key && dyn.waypoints[key]) || [];

  const d = 26, dir = s => s === 'right' ? 1 : -1;

  const e1 = { x: p1.x + dir(s1) * d, y: p1.y };

  const e2 = { x: p2.x + dir(s2) * d, y: p2.y };



  let pts;

  if (!wps.length) {

    if (s1 !== s2 && ((s1 === 'right' && e1.x <= e2.x) || (s1 === 'left' && e2.x <= e1.x))) {

      const mx = (e1.x + e2.x) / 2 + ((i % 5) - 2) * 5;

      pts = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2];

    } else if (s1 === s2) {

      const X = s1 === 'right' ? Math.max(e1.x, e2.x) : Math.min(e1.x, e2.x);

      pts = [p1, { x: X, y: p1.y }, { x: X, y: p2.y }, p2];

    } else {

      const ym = (p1.y + p2.y) / 2;

      pts = [p1, { x: e1.x, y: p1.y }, { x: e1.x, y: ym }, { x: e2.x, y: ym }, { x: e2.x, y: p2.y }, p2];

    }

  } else {

    /* Cadena obligatoria: puerto → puntos de control → puerto.

       Cada punto trae `o` = orientación del tramo al que pertenece ('h' | 'v').

       Con ella el trazo pasa EXACTAMENTE por donde estaba la línea y al arrastrar

       el punto los codos siguen a 90° (nunca «cae» en vertical sobre la caja). */

    const cadena = [{ x: p1.x, y: p1.y, o: 'h' },

                    ...wps.map(w => ({ x: w.x, y: w.y, o: w.o || 'h' })),

                    { x: p2.x, y: p2.y, o: 'h' }];

    pts = [{ x: p1.x, y: p1.y }];

    for (let k = 0; k < cadena.length - 1; k++) {

      const a = pts[pts.length - 1];

      const b = cadena[k + 1];

      pts.push(...tramoOrtogonal(a, cadena[k].o, b, b.o));

    }

  }



  // Limpiar colineales consecutivos (y picos de ida y vuelta)

  const clean = limpiarTrazado(pts);



  if (key) dyn.routes[key] = { pts: clean, p1, p2, s1, s2 };

  return clean;

}

function drawDyn(){

  const svg=$('dynSvg');clearSvg(svg);if(currentView!=='dyn')return;

  dyn.routes={};

  connections.forEach((c,i)=>{

    const a=document.querySelector(`[data-ctx="dyn"][data-ep="${c.from.key}"]`),b=document.querySelector(`[data-ctx="dyn"][data-ep="${c.to.key}"]`);if(!a||!b)return;

    const p1=portCenter(a),p2=portCenter(b);addConnGroup(svg,routeDyn(p1,a.dataset.side,p2,b.dataset.side,i,connKey(c)),c,lineR(c),'glow2');

  });

  flushChips(svg);drawWaypoints(svg);buildPulse();}

function drawWaypoints(svg){

  // Los puntos de control son INTERNOS: no se dibujan. Se dan forma arrastrando la línea.

  svg.querySelectorAll('.conn-handle-wrap').forEach(n=>n.remove());

}

/* Inserta EXACTAMENTE UN punto de control en la posición proyectada del clic sobre la línea.

   La línea NO se deforma: el punto cae sobre el tramo (misma y si es horizontal, misma x

   si es vertical) y los codos que ya existían se congelan como anclas invisibles. */

function addWaypointAt(key, wx, wy) {

  const r = dyn.routes[key]; if (!r || !r.pts || r.pts.length < 2) return -1;

  const pts = r.pts;

  // Antes de tocar nada: todos los codos del trazo pasan a ser puntos internos.

  materializarCodos(key);

  let bestDist = 1e9, punto = null, bestS = 0;

  for (let s = 0; s < pts.length - 1; s++) {

    const a = pts[s], b = pts[s + 1];

    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;

    if (L2 < 0.25) continue;

    const tt = Math.max(0, Math.min(1, ((wx - a.x) * dx + (wy - a.y) * dy) / L2));

    const px = a.x + tt * dx, py = a.y + tt * dy;

    const d = Math.hypot(wx - px, wy - py);

    if (d < bestDist) {

      bestDist = d;

      bestS = s;

      const horizontal = Math.abs(dy) < ORT_EPS;

      punto = horizontal

        ? { x: Math.round(px), y: a.y, o: 'h' }

        : { x: a.x, y: Math.round(py), o: 'v' };

    }

  }

  if (!punto) return -1;



  let lista = dyn.waypoints[key];

  if (!lista) {

    // Primera vez: los codos del trazo automático pasan a ser anclas invisibles.

    lista = pts.slice(1, -1).map((p, k) => ({

      x: p.x, y: p.y, o: orientacionDeSalida(pts, k + 1), auto: true,

    }));

    dyn.waypoints[key] = lista;

  }



  /* Si el clic cayó ENCIMA de un codo que ya existe, se agarra ESE codo (y pasa a

     ser un punto del usuario). Así el codo se mueve y no se duplica nada. */

  /* Tolerancia para «agarrar» un codo que ya existe (los puntos no se ven). */

  const TOL = 10;

  let cerca = -1, distancia = TOL;

  lista.forEach((w, i) => {

    const d = Math.hypot(w.x - wx, w.y - wy);

    if (d <= distancia) { distancia = d; cerca = i; }

  });

  if (cerca >= 0) {

    if (lista[cerca].auto) lista[cerca] = { ...lista[cerca], auto: false };

    return cerca;

  }



  // El tramo `bestS` termina en pts[bestS + 1]; el punto nuevo entra justo antes.

  const indice = Math.min(bestS, lista.length);

  const copia = [...lista];

  copia.splice(indice, 0, punto);

  dyn.waypoints[key] = copia;

  return indice;

}

/* Se queda con un solo punto cuando hay varios clavados en el mismo sitio

   (los que dejaba la versión anterior al pulsar sobre un codo). */

function depurarWaypoints() {

  Object.keys(dyn.waypoints || {}).forEach(k => {

    const lista = dyn.waypoints[k];

    if (!Array.isArray(lista)) { delete dyn.waypoints[k]; return; }

    const limpia = [];

    lista.forEach(w => {

      const dup = limpia.findIndex(o => Math.abs(o.x - w.x) < 1 && Math.abs(o.y - w.y) < 1);

      if (dup < 0) { limpia.push(w); return; }

      if (limpia[dup].auto && !w.auto) limpia[dup] = w;   // manda el punto del usuario

    });

    if (limpia.length) dyn.waypoints[k] = limpia; else delete dyn.waypoints[k];

  });

}

/* ---------- LINTERNA (izq/der) y TRAZABILIDAD AL PASAR EL CURSOR · Panel dinámico ---------- */

const torch={dir:null};                 // dir = linterna armada (solo cambia el cursor) · torchLock = trazabilidad que se queda iluminada

let torchLock=null;                      // {label,origin,roots:Set,items,ids,eps,eqIds,cableIds,cabIds}

function torchSvgEl(d,width=34,height=28){
  return svgEl('svg',{
    xmlns:NS,
    width:String(width),
    height:String(height),
    viewBox:'0 0 26 24',
    fill:'none',
    stroke:'#000',
    'stroke-width':'1.7',
    transform:d==='L'?'scale(-1,1)':false,
  },
    svgEl('rect',{x:'2',y:'9',width:'9',height:'6',fill:'#f59e0b'}),
    svgEl('path',{d:'M11 8 L15 6 V18 L11 16Z',fill:'#f59e0b'}),
    svgEl('path',{d:'M18 8 L23 5 M19 12 H25 M18 16 L23 19'}));
}

const torchCursor=d=>`url("data:image/svg+xml;utf8,${encodeURIComponent(new XMLSerializer().serializeToString(torchSvgEl(d,34,28)))}") ${d==='L'?6:28} 14, crosshair`;

function applyTorchState(){

  document.querySelectorAll('.torch-btn-l, #torchL, #topTorchL').forEach(b => b.classList.toggle('on', torch.dir === 'L'));

  document.querySelectorAll('.torch-btn-r, #torchR, #topTorchR').forEach(b => b.classList.toggle('on', torch.dir === 'R'));

  const dw = $('dynWorld');

  if (dw) dw.style.cursor = torch.dir ? torchCursor(torch.dir) : '';

  const vr = $('viewRack');

  if (vr) vr.style.cursor = torch.dir ? torchCursor(torch.dir) : '';

  document.body.classList.toggle('torching', !!torch.dir);

  document.body.classList.toggle('torching-left', torch.dir === 'L');

  document.body.classList.toggle('torching-right', torch.dir === 'R');

}

function setTorch(d){

  torch.dir = torch.dir === d ? null : d;

  hideHoverTrace();

  applyTorchState();

  if (!torch.dir) {

    torchClear();

    if (typeof post === 'function') post('torch-unlock', {});

    if (typeof toast === 'function') toast('Linterna apagada.');

  } else {

    if (typeof toast === 'function') {

      toast(torch.dir === 'L' ? 'Linterna IZQUIERDA (hacia origen) activa: haz clic en un puerto, hilo o conexión para pasar luz.' : 'Linterna DERECHA (hacia clientes) activa: haz clic en un puerto, hilo o conexión para pasar luz.');

    }

  }

}

window.setTorch = setTorch;

window.torch = torch;

const partnersOf=ep=>ep.type==='ODF'?[oppFace(ep)]:ep.type==='SPLITTER'?(ep.port==='IN'?Array.from({length:splitN(ep.eqId)},(_,i)=>mkEp(ep.eqId,'SPLITTER',`OUT ${i+1}`)):[mkEp(ep.eqId,'SPLITTER','IN')]):[];

/* Nombres con el color del hilo, para que el recorrido de la luz se lea completo */

const epLuz=ep=>{

  if(ep.type==='CABLE'){

    const k=cableById(ep.eqId),m=/(\d+)/.exec(String(ep.port));

    if(k&&m){const h=hiloInfo(k,Number(m[1])-1);return `${k.nombre} · Hilo ${m[1]}${h&&h.nombre?' · '+h.nombre:''}`;}

  }

  return epLabel(ep);

};

/* ── PASAR LUZ **EXACTO** ─────────────────────────────────────────────────────

   La luz sale del punto pulsado y recorre SOLO esa fibra:

     · sus fusiones (las conexiones del dibujo),

     · el paso interno del ODF (cara A ⇄ cara B),

     · el paso del splitter (IN ⇄ OUT, en cualquier sentido).

   No se ilumina la trazabilidad entera: si el hilo termina en una caja sin

   empalme, la luz se apaga ahí. De cada tramo se guarda si es FUSIÓN o

   CONECTOR para poder resaltar la fusión en el dibujo. */

function epRank(ep){

  if(!ep)return 9;

  if(ep.type==='OLT')return 0;

  if(ep.type==='SWITCH')return 1;

  if(ep.type==='ODF')return ep.face==='A'?2:3;

  if(ep.type==='SPLITTER')return ep.port==='IN'?4:5;

  return 6;

}

function connFlow(c){

  const en=energy.get(c.id);

  if(en&&en.start&&en.end)return[en.start,en.end];

  if(c.origin)return[c.from,c.to];

  const rf=epRank(c.from),rt=epRank(c.to);

  if(rf!==rt)return rf<rt?[c.from,c.to]:[c.to,c.from];

  return portXEst(c.from)<=portXEst(c.to)?[c.from,c.to]:[c.to,c.from];

}

function torchFill(L){

  const dir=(L.dir==='L'||L.dir==='R')?L.dir:((typeof torch!=='undefined'&&torch.dir)||'R');

  const isLeft=dir==='L';

  const vistos=new Set(),vconn=new Set(),vpaso=new Set(),cola=[...(L.seeds||[])];

  L.items=[];L.ids=new Set();L.eps=new Set();L.eqIds=new Set();L.cableIds=new Set();L.cabIds=new Set();

  L.hilos=new Set();L.fusionIds=new Set();L.pasos=[];

  const empuja=k=>{if(k&&!vistos.has(k))cola.push(k);};

  const paso=(a,b,tipo,txt)=>{const kk=[a,b].sort().join('~');if(vpaso.has(kk))return;vpaso.add(kk);L.pasos.push({tipo,txt});};

  const markEp=ep=>{

    if(!ep)return;

    L.eps.add(ep.key);

    if(ep.type==='CABLE'){

      L.cableIds.add(String(ep.eqId));

      const m=/(\d+)/.exec(String(ep.port));if(m)L.hilos.add(String(ep.eqId)+':'+Number(m[1]));

      const kb=cableById(ep.eqId);if(kb)L.cabIds.add(kb.cabId);

    }else{

      L.eqIds.add(String(ep.eqId));const q=eqOf(ep);if(q)L.cabIds.add(q.cabId);

    }

  };

  if(L.directConnId){

    const dc=connections.find(x=>x.id===L.directConnId);

    if(dc){

      const[up,down]=connFlow(dc);

      vconn.add(dc.id);L.ids.add(dc.id);

      const fus=up.type==='CABLE'||down.type==='CABLE';

      if(fus)L.fusionIds.add(dc.id);

      L.items.push({cid:dc.id,src:up.key,dst:down.key,root:dc.id});

      paso(up.key,down.key,fus?'FUSIÓN':'CONECTOR',`${epLuz(up)} ⇄ ${epLuz(down)}`);

      markEp(up);markEp(down);

    }

  }

  while(cola.length){

    const key=cola.shift();if(vistos.has(key))continue;vistos.add(key);

    const ep=EP.get(key);if(!ep)continue;

    markEp(ep);

    if(ep.type!=='CABLE'){

      const q=eqOf(ep),nom=q?q.nombre:ep.type;

      const canCross=ep.type==='ODF'?(isLeft?ep.face==='B':ep.face==='A'):(ep.type==='SPLITTER'?(isLeft?ep.port!=='IN':ep.port==='IN'):false);

      if(canCross){

        partnersOf(ep).forEach(pp=>{                       // ODF A->B (R) / B->A (L) · splitter IN->OUT (R) / OUT->IN (L)

          if(!connOf(pp))return;

          paso(key,pp.key,ep.type==='ODF'?'ODF':'SPLITTER',

            ep.type==='ODF'?`${nom} · P${ep.port} · cara ${ep.face} ➔ cara ${pp.face}`:`${nom} · ${ep.port} ➔ ${pp.port}`);

          empuja(pp.key);

        });

      }

    }

    connections.forEach(c=>{

      const[up,down]=connFlow(c);

      const match=isLeft?(down.key===key):(up.key===key);

      if(!match)return;

      const otro=isLeft?up:down;

      if(!vconn.has(c.id)){

        vconn.add(c.id);L.ids.add(c.id);

        const fus=ep.type==='CABLE'||otro.type==='CABLE';   // se empalma una fibra → FUSIÓN

        if(fus)L.fusionIds.add(c.id);

        L.items.push({cid:c.id,src:up.key,dst:down.key,root:c.id});

        paso(key,otro.key,fus?'FUSIÓN':'CONECTOR',`${epLuz(ep)} ⇄ ${epLuz(otro)}`);

      }

      empuja(otro.key);

    });

  }

  const all=pulseItems(),roots=new Set();

  L.items.forEach(i=>{const it=all.find(x=>x.cid===i.cid);if(it)roots.add(it.root);});

  L.roots=roots;

  const oc=connections.find(c=>c.origin&&L.eps.has(c.from.key));

  L.originCid=oc?oc.id:null;

}

function torchSetLock(target){

  const dir = (typeof torch !== 'undefined' && torch.dir) || 'R';

  const seeds = []; let label = ''; let directConnId = null;

  if(target.cid){

    const c = connections.find(x => x.id === target.cid); if(!c) return;

    const[up,down] = connFlow(c);

    seeds.push(dir === 'L' ? up.key : down.key);

    directConnId = c.id;

    label = 'Tramo · ' + epLuz(up) + ' ⇄ ' + epLuz(down);

  } else if(target.ep){

    seeds.push(target.ep.key); label = (target.ep.type === 'CABLE' ? 'Hilo · ' : 'Punto · ') + epLuz(target.ep);

  }

  if(!seeds.length) return;

  const L = {label, seeds, dir, directConnId}; torchFill(L);

  if(!L.ids.size && !L.cableIds.size){ toast('Ese punto no tiene fibra conectada hacia esa dirección.', 'err'); return; }

  L.origin = label; torchLock = L;

  window.torchLock = L;

  L.cableIds.forEach(id => matrixOpenPanels.add('cable-' + id)); L.eqIds.forEach(id => matrixOpenPanels.add(id)); L.cabIds.forEach(id => matrixOpenCabs.add(id));

  updateUI();

}

window.torchSetLock = torchSetLock;

function torchClear(){

  torchLock = null;

  window.torchLock = null;

  if (typeof torch !== 'undefined' && torch) { torch.dir = null; }

  if (typeof applyTorchState === 'function') applyTorchState();

  if (typeof torch !== 'undefined') torch.dir = null;

  document.querySelectorAll('.torch-btn-l, #torchL, #topTorchL, .torch-btn-r, #torchR, #topTorchR').forEach(b => b.classList.remove('on'));

  document.body.classList.remove('torching', 'torching-left', 'torching-right', 'torchlock');

  updateUI();

  if (!window.__luzDesdePadre && typeof post === 'function') {

    post('torch-unlock', {});

  }

}

window.torchClear = torchClear;

function torchSanitize(){

  if(!torchLock)return;

  torchFill(torchLock);

  if(!torchLock.ids.size&&!torchLock.cableIds.size)torchLock=null;

}

const torchTrace=t=>!!(torchLock&&t.connIds.some(id=>torchLock.ids.has(id)));

const tl=ep=>torchLock&&torchLock.eps.has(ep.key)?' tlit':'';

const pasosNodes=L=>{
  const list=(L.pasos||[]);
  if(!list.length)return [domEl('div',{class:'tw-step'},domEl('em',{text:'Sin empalmes: la luz no pasa de este punto.'}))];
  return list.map((p,i)=>domEl('div',{class:'tw-step'},
    domEl('i',{text:String(i+1)}),
    domEl('span',{class:p.tipo==='FUSIÓN'?'fus':(p.tipo==='CONECTOR'?'con':''),text:p.tipo}),
    domEl('em',{text:p.txt})));
};

function renderTorchWin(){
  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);

  let w=$('torchWin');
  if(!w && !islands){w=document.createElement('div');w.id='torchWin';document.body.appendChild(w);}

  const luzGlobal = (typeof window !== 'undefined' && window.FTTHLuzGlobal && typeof window.FTTHLuzGlobal.getEstado === 'function')
    ? window.FTTHLuzGlobal.getEstado()
    : ((window.parent && window.parent.FTTHLuzGlobal && typeof window.parent.FTTHLuzGlobal.getEstado === 'function')
        ? window.parent.FTTHLuzGlobal.getEstado()
        : null);

  const globalActiva = !!(luzGlobal && luzGlobal.activa);
  document.body.classList.toggle('torchlock', !!torchLock || globalActiva);

  // Si hay una trazabilidad global activa (por ej. desde una Caja o mapa exterior),
  // la ventana FTTHLuzGlobal conserva la prioridad absoluta y muestra la ruta completa intacta.
  if (globalActiva) {
    if (islands && typeof islands.openTrace === 'function') {
      islands.openTrace(luzGlobal);
      if (w) w.classList.add('hidden');
      lightEnsure();
      return;
    }
    const targetLuz = (window.FTTHLuzGlobal && typeof window.FTTHLuzGlobal.mostrarVentanaTorch === 'function')
      ? window.FTTHLuzGlobal
      : ((window.parent && window.parent.FTTHLuzGlobal && typeof window.parent.FTTHLuzGlobal.mostrarVentanaTorch === 'function')
          ? window.parent.FTTHLuzGlobal
          : null);
    if (targetLuz) {
      targetLuz.mostrarVentanaTorch(luzGlobal);
      lightEnsure();
      return;
    }
  }

  if(!torchLock){
    if (islands && typeof islands.closeTrace === 'function' && !globalActiva) {
      islands.closeTrace();
    }
    if (w) w.classList.add('hidden');
    return;
  }

  const L=torchLock;
  if (islands && typeof islands.openTrace === 'function') {
    const rawSteps = [];
    if (Array.isArray(L.pasos) && L.pasos.length) {
      L.pasos.forEach(p => { if (p && p.txt) rawSteps.push(p.txt); });
    } else if (Array.isArray(L.items) && typeof conns !== 'undefined') {
      L.items.forEach(it => {
        const c = conns.find(x => x.id === it.cid);
        const txt = c && typeof epLabel === 'function' ? `${epLabel(c.from)} → ${epLabel(c.to)}` : `Tramo ${it.cid}`;
        rawSteps.push(txt);
      });
    }
    islands.openTrace({
      activa: true,
      direccion: L.dir || 'R',
      origen: L.label,
      color: '#f59e0b',
      potencia: L.potencia || (L.potVal != null ? L.potVal : null),
      items: rawSteps,
      summary: {
        tramos: L.ids ? L.ids.size : 0,
        fusiones: (L.fusionIds || new Set()).size,
        cables: L.cableIds ? L.cableIds.size : 0,
        equipos: L.eqIds ? L.eqIds.size : 0
      }
    });
    if (w) w.classList.add('hidden');
    lightEnsure();
    return;
  }

  if (w) {
    w.classList.remove('hidden');
    const r = L.roots && L.roots.size ? [...L.roots][0] : null;
    const dir = r != null ? chainDirection(r) : null;
    w.replaceChildren(
      domEl('div', { class: 'tw-h' },
        domEl('span', { class: 'tw-ic' }, torchSvgEl(L.dir || 'R', 24, 20)),
        domEl('b', { text: 'PASANDO LUZ · TRAMO EXACTO' }),
        domEl('button', { title: 'Apagar la luz', attrs: { 'data-v25e-click': 'torch-clear' }, text: 'DETENER' })),
      domEl('div', { class: 'tw-b' },
        domEl('small', { text: 'Punto pulsado' }),
        domEl('b', { text: L.label }),
        domEl('small', { text: 'Recorrido de la luz (solo esta fibra)' }),
        domEl('div', { class: 'tw-steps' }, ...pasosNodes(L)),
        dir ? domEl('div', { class: `dirbadge ${dir.kind === 'PON' ? 'pon' : 'dat'}`, text: dir.txt }) : null,
        domEl('em', { text: `${L.ids.size} tramo(s) · ${(L.fusionIds || new Set()).size} fusión(es) · ${L.cableIds.size} cable(s) · ${L.eqIds.size} equipo(s)` })));
  }
  lightEnsure();
}

function applyTorchMarks(){

  document.querySelectorAll('.tlit-mark').forEach(n=>n.classList.remove('tlit','tlit-mark'));

  if(!torchLock)return;

  const mark=el=>{if(el){el.classList.add('tlit','tlit-mark');}};

  torchLock.eqIds.forEach(id=>mark($('mxpanel-'+id)));

  torchLock.cableIds.forEach(id=>mark($('mxpanel-cable-'+id)));

}

/* --- panel flotante: historial de trazabilidad de la línea bajo el cursor --- */

function hoverEl(){let d=$('hoverTrace');if(!d){d=document.createElement('div');d.id='hoverTrace';d.className='hidden';document.body.appendChild(d);}return d;}

function hideHoverTrace(){const d=$('hoverTrace');if(d)d.classList.add('hidden');hov.key=null;}

function showHoverMsg(msg){const d=hoverEl();const c=document.createElement('div');c.className='ht-msg';c.textContent=String(msg??'');d.replaceChildren(c);d.classList.remove('hidden');hov.key='msg';placeHover(hov.x,hov.y);}

const hov={key:null,x:0,y:0};

function placeHover(x,y){const d=hoverEl(),w=d.offsetWidth,h=d.offsetHeight;let L=x+18,T=y+14;if(L+w>innerWidth-8)L=x-w-18;if(T+h>innerHeight-8)T=Math.max(8,innerHeight-h-8);d.style.left=Math.max(8,L)+'px';d.style.top=T+'px';}

function traceOfConn(cid){

  let t=traces.find(x=>x.connIds.includes(cid));if(t)return t;

  const c=connections.find(x=>x.id===cid);if(!c)return null;

  const set=chainOf(c.from),ids=connections.filter(k=>set.has(k.from.key)||set.has(k.to.key)).map(k=>k.id).sort((a,b)=>a-b);

  const oc=originConnOf(c.from),o=oc?oc.from:c.from;

  return{id:'—',origin:o,domain:chainDomain(c.from),copper:portInfo(o).media==='cobre',connIds:ids,ext:{},status:'closed',created:new Date(),updated:new Date()};

}

function showHoverTrace(cid,x,y){

  const t=traceOfConn(cid);if(!t)return;

  const live=session&&session.trace===t,dom=t.domain&&DOMAIN[t.domain]?DOMAIN[t.domain].label:'';

  const d=hoverEl();

  d.replaceChildren(
    domEl('div',{class:'ht-h'},
      domEl('b',{text:`TRAZABILIDAD ${t.id!=='—'?'#'+t.id:''} · ${live?'EN CURSO':'CERRADA'}`}),
      dom?domEl('span',{text:dom}):null),
    ...metroRowsNodes(t,false));

  d.classList.remove('hidden');placeHover(x,y);

}

$('dynWrap').addEventListener('mousemove',e=>{

  if (typeof session !== 'undefined' && session && session.cursor) {
    const ptEl = e.target.closest && e.target.closest('[data-ep]');
    const curHover = document.querySelector('.tgt-hover-target');
    if (curHover && curHover !== ptEl) {
      curHover.classList.remove('tgt-hover-target');
      if (curHover.dataset.t0 !== undefined) curHover.title = curHover.dataset.t0;
    }
    if (ptEl) {
      const ep = EP.get(ptEl.dataset.ep);
      if (ep && ep.key !== session.cursor.key) {
        const first = session.newOrigin && !session.steps.length;
        const r = validateStep(session.cursor, ep, { asOrigin: first, signal: session.signal });
        if (r.ok) {
          ptEl.classList.add('tgt-hover-target');
        } else {
          ptEl.title = r.msg;
        }
      }
    }
  }


  hov.x=e.clientX;hov.y=e.clientY;

  if(currentView==='dyn'&&!dyn.waypointDrag){

    const connEl=e.target.closest('.conn');

    if(connEl){const k=keyOfId(+connEl.getAttribute('data-id'));if(k&&dyn.activeKey!==k){dyn.activeKey=k;drawWaypoints($('dynSvg'));}}

  }

  if(dyn.link||dyn.nodeDrag||currentView!=='dyn'){hideHoverTrace();return;}

  const g=e.target.closest('.conn'),pt=e.target.closest('.dport'),pEp=pt&&EP.get(pt.dataset.ep);

  if(torch.dir){hideHoverTrace();return;}

  let cid=g?+g.getAttribute('data-id'):null;

  if(cid==null&&pEp){const c=connOf(pEp);if(c)cid=c.id;}

  if(cid==null){hideHoverTrace();return;}

  if(hov.key!=='t'+cid){hov.key='t'+cid;showHoverTrace(cid,e.clientX,e.clientY);}else placeHover(e.clientX,e.clientY);

});

$('dynWrap').addEventListener('mouseleave',()=>{hideHoverTrace();});

$('dynWrap').addEventListener('click',e=>{

  if(currentView==='dyn'&&!e.target.closest('.conn,.conn-handle-wrap')){

    if(dyn.activeKey!==null){dyn.activeKey=null;drawWaypoints($('dynSvg'));}

  }

  if(!torch.dir||dyn.link||dyn.nodeDrag)return;

  const g=e.target.closest('.conn'),pt=e.target.closest('.dport'),pEp=pt&&EP.get(pt.dataset.ep);

  if(g)torchSetLock({cid:+g.getAttribute('data-id')});else if(pEp)torchSetLock({ep:pEp});

});

$('dynWorld').addEventListener('mousedown',e=>{

  if(e.button!==0)return;

  const wpWrap=e.target.closest('.conn-handle-wrap');

  if(wpWrap){

    e.preventDefault();e.stopPropagation();

    const key=wpWrap.dataset.wk,idx=+wpWrap.dataset.idx,wp=dyn.waypoints[key]&&dyn.waypoints[key][idx];

    if(wp){

      if(wp.auto)dyn.waypoints[key][idx]={...wp,auto:false};   // al moverlo pasa a ser tuyo

      dyn.waypointDrag={key,idx,sx:e.clientX,sy:e.clientY,ox:wp.x,oy:wp.y};document.body.style.cursor='grabbing';

    }

    return;

  }

  /* ── Agarrar la línea con el botón IZQUIERDO ────────────────────────────────

     Se recuerda dónde se pulsó; en cuanto el puntero se mueve, la línea «viene»

     con el ratón desde ese punto (se crea ahí el punto de control y se arrastra).

     Un clic sin mover sigue abriendo el menú de la conexión, como siempre. */

  const linea=e.target.closest&&e.target.closest('.conn');

  if(linea&&!torch.dir){

    const key=keyOfId(+linea.getAttribute('data-id'));

    if(key){

      const w=$('dynWorld').getBoundingClientRect();

      dyn._ignorarMenuLinea=false;

      dyn.puntoPendiente={key,sx:e.clientX,sy:e.clientY,

        wx:(e.clientX-w.left)/dyn.scale, wy:(e.clientY-w.top)/dyn.scale};

      e.preventDefault();

    }

    return;

  }

  if(torch.dir&&!e.target.closest('.dhead'))return;

  const p=e.target.closest('.dport');

  if(p){e.preventDefault();const ep=EP.get(p.dataset.ep),c=connOf(ep);if(c){showLineMenu(c.id,e.clientX,e.clientY);return;}

    dyn.link={ep,from:portCenter(p),asOrigin:startsAsOrigin(ep)};document.body.classList.add('linking');

    document.querySelectorAll('.dport').forEach(o=>{if(o!==p)o.classList.add(validateStep(ep,EP.get(o.dataset.ep),{asOrigin:dyn.link.asOrigin,signal:session&&session.signal}).ok?'ok':'dim');});

    $('dynSvg').appendChild(svgEl('path',{id:'liveLine',fill:'none',stroke:'#000','stroke-width':2,'stroke-dasharray':'6 5','stroke-linejoin':'round'}));return;}

  const n=e.target.closest('.dnode');

  if(n&&!e.target.closest('.dacts,.dport,.conn,button,input,select')){

    const id=n.dataset.node;

    if(typeof window.v25SelectElement === 'function'){
      const k=cableById(id);
      const eq=!k?equipmentData.find(e=>String(e.id)===String(id)):null;
      window.v25SelectElement(k || eq);
    }

    if(id&&dyn.layout&&dyn.layout[id]){

      dyn.nodeDrag={id,n,sx:e.clientX,sy:e.clientY,ox:dyn.layout[id].x,oy:dyn.layout[id].y};

    }

  }

});

document.addEventListener('mousemove',e=>{

  /* El clic sobre la línea «agarra» en cuanto el puntero se mueve unos píxeles. */

  if(dyn.puntoPendiente&&!dyn.waypointDrag){

    const p=dyn.puntoPendiente;

    if(Math.hypot(e.clientX-p.sx,e.clientY-p.sy)>=3){

      const idx=addWaypointAt(p.key,p.wx,p.wy);

      dyn.puntoPendiente=null;

      if(idx>=0){

        const wp=dyn.waypoints[p.key][idx];

        dyn.activeKey=p.key;

        dyn.waypointDrag={key:p.key,idx,sx:p.sx,sy:p.sy,ox:wp.x,oy:wp.y};

        document.body.style.cursor='grabbing';

        drawDyn();

      }

    }

  }

  if(dyn.waypointDrag){

    const d=dyn.waypointDrag,wps=dyn.waypoints[d.key],r=dyn.routes[d.key];

    if(wps&&wps[d.idx]&&r){

      let nx=d.ox+(e.clientX-d.sx)/dyn.scale,ny=d.oy+(e.clientY-d.sy)/dyn.scale;

      // Se pega a la x/y de los vecinos para dejar el tramo recto y a plomo.

      const P=d.idx>0?wps[d.idx-1]:r.p1,N=d.idx<wps.length-1?wps[d.idx+1]:r.p2,S=10;

      let sx=false,sy=false;

      [P,N].forEach(q=>{

        if(q){

          if(!sx&&Math.abs(nx-q.x)<S){nx=q.x;sx=true;}

          if(!sy&&Math.abs(ny-q.y)<S){ny=q.y;sy=true;}

        }

      });

      wps[d.idx]={...wps[d.idx],x:Math.round(nx),y:Math.round(ny)};

      if(!dyn.raf)dyn.raf=requestAnimationFrame(()=>{dyn.raf=0;drawDyn();});

    }

    return;

  }

  if(dyn.link){const w=$('dynWorld').getBoundingClientRect(),x=(e.clientX-w.left)/dyn.scale,y=(e.clientY-w.top)/dyn.scale,f=dyn.link.from,mx=(f.x+x)/2;

    $('liveLine').setAttribute('d',roundedPath([f,{x:mx,y:f.y},{x:mx,y},{x,y}]));}

  else if(dyn.nodeDrag){const d=dyn.nodeDrag,nx=Math.max(0,d.ox+(e.clientX-d.sx)/dyn.scale),ny=Math.max(0,d.oy+(e.clientY-d.sy)/dyn.scale);

    dyn.layout[d.id]={x:nx,y:ny};d.n.style.left=nx+'px';d.n.style.top=ny+'px';if(!dyn.raf)dyn.raf=requestAnimationFrame(()=>{dyn.raf=0;drawDyn();});}

});

function cancelLink(){dyn.link=null;document.body.classList.remove('linking');document.querySelectorAll('.dport.ok,.dport.dim').forEach(o=>o.classList.remove('ok','dim'));const l=$('liveLine');if(l)l.remove();}

document.addEventListener('mouseup',e=>{

  dyn.puntoPendiente=null;              // clic sin arrastre: la línea no se toca

  if(dyn.waypointDrag){

    const clave=dyn.waypointDrag.key;

    dyn.waypointDrag=null;document.body.style.cursor='';

    drawDyn();materializarCodos(clave);saveWaypoints();drawDyn();

    dyn._ignorarMenuLinea=true;         // el clic que sigue no debe abrir el menú

    return;

  }

  if(dyn.link){const ep=dyn.link.ep,asO=dyn.link.asOrigin,t=document.elementFromPoint(e.clientX,e.clientY),tp=t&&t.closest&&t.closest('.dport');cancelLink();

    if(tp&&tp.dataset.ep!==ep.key){

      const tgt=EP.get(tp.dataset.ep);

      if(session){

        if(!(session.cursor&&session.cursor.key===ep.key)){

          if(openEnds().some(x=>x.key===ep.key))session.cursor=ep;

          else{toast('En edición solo puedes continuar desde un punto libre de la cadena (azul).','err');updateUI();return;}

        }

        sessionStep(tgt);return;

      }

      const pi=portInfo(ep);

      if(connOf(ep)){toast('Ese puerto ya está conectado. Desconéctalo primero.','err');}
      else{beginSession(ep,pi.needsSignal?'ACCESO':null);sessionStep(tgt);return;}

    }else if(tp&&tp.dataset.ep===ep.key){handleEndpointClick(ep,false,e);return;}

    updateUI();}

  if(dyn.nodeDrag){const id=dyn.nodeDrag.id;dyn.nodeDrag=null;soltarAnclasAutoDe(id);saveDynLayout();if(cableById(id))renderDyn();else{applyZoom();drawDyn();}}

});



/* =================== MATRIZ =================== */

function routeHistory(ep){

  const seen=new Set(),q=[],ordered=[];

  const add=e=>{if(e&&!seen.has(e.key)){seen.add(e.key);q.push(e);}};

  add(ep);

  while(q.length){

    const e=q.shift();ordered.push(e);

    const c=connOf(e);if(c)add(c.from.key===e.key?c.to:c.from);

    if(e.type==='ODF')add(mkEp(e.eqId,'ODF',e.port,e.face==='A'?'B':'A',e.extra));

    if(e.type==='SPLITTER'){if(e.port==='IN')for(let i=1;i<=splitN(e.eqId);i++)add(mkEp(e.eqId,'SPLITTER',`OUT ${i}`));else add(mkEp(e.eqId,'SPLITTER','IN'));}

  }

  return ordered;

}

function matrixPort(ep,label,color){

  const c=connOf(ep),peer=c?(c.from.key===ep.key?c.to:c.from):null;

  const swatch=color?`<span class="mx-swatch" style="background:${color}"></span>`:'';

  return `<div class="mx-port ${c?'is-linked':''}${tl(ep)}" data-ep="${ep.key}" title="Clic derecho: eliminar conexión o editar trazabilidad">${swatch}${rport(ep)}<div class="mx-port-text"><b>${label}</b><small>${peer?'Conectado a: '+epLabel(peer):'Puerto libre'}</small></div>${c?'<span class="mx-status">CONECTADO</span>':'<span class="mx-status free">LIBRE</span>'}</div>`;

}

let matrixOpenPanels=new Set(),matrixOpenCabs=new Set();

let matrixCablesAutoOpened=false;

let matrixSearch='', matrixStatusFilter='all';

function escapeMatrixText(v){return String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}

function matrixExpandAll(){

  matrixOpenCabs=new Set(cabinets.map(c=>c.id));matrixOpenPanels=new Set([...cables.map(k=>'cable-'+k.id),...equipmentData.map(e=>String(e.id))]);

  renderTreeView();

}

function matrixCollapseAll(){matrixOpenPanels.clear();matrixOpenCabs.clear();renderTreeView();}

function toggleMatrixCab(id){if(matrixOpenCabs.has(id))matrixOpenCabs.delete(id);else matrixOpenCabs.add(id);renderTreeView();}

function matrixCancelSelection(){selectedEndpoint=null;forcedOrigin=null;updateUI();}

function matrixConnectionPrompt(){

  if(session)return `<div class="mx-connect-prompt origin"><span class="mx-prompt-icon">✎</span><div><b>Trazabilidad #${session.trace.id} en curso · origen ${escapeMatrixText(epLabel(session.origin))}</b><small>Puertos verdes = destinos válidos · azul punteado = puntos libres de la cadena. FINALIZAR TRAZABILIDAD la cierra; CANCELAR la descarta (barra superior).</small></div></div>`;

  if(forcedOrigin)return `<div class="mx-connect-prompt origin"><span class="mx-prompt-icon">1</span><div><b>Origen seleccionado</b><small>${escapeMatrixText(epLabel(forcedOrigin))} · Ahora selecciona el puerto de destino.</small></div><button class="btn sm" data-v25e-click="matrix-cancel-selection">Cancelar</button></div>`;

  if(selectedEndpoint)return `<div class="mx-connect-prompt selected"><span class="mx-prompt-icon">1</span><div><b>Primer puerto seleccionado</b><small>${escapeMatrixText(epLabel(selectedEndpoint))} · Ahora elige el segundo puerto compatible.</small></div><button class="btn sm" data-v25e-click="matrix-cancel-selection">Cancelar selección</button></div>`;

  return `<div class="mx-connect-prompt"><span class="mx-prompt-icon">↔</span><div><b>Crear una conexión</b><small>Haz clic en un puerto libre y después en otro puerto compatible. Los puertos conectados muestran su destino.</small></div></div>`;

}

function filterMatrixItems(query){

  matrixSearch=String(query||'').trim().toLowerCase();

  applyMatrixFilters();

}

function setMatrixStatusFilter(value){

  matrixStatusFilter=value;

  document.querySelectorAll('[data-mx-filter]').forEach(b=>b.classList.toggle('active',b.dataset.mxFilter===value));

  applyMatrixFilters();

}

function applyMatrixFilters(){

  const q=matrixSearch;

  document.querySelectorAll('#treeViewList .mx-inventory-item').forEach(el=>{

    const match=(!q||el.textContent.toLowerCase().includes(q));

    const linked=el.dataset.mxLinked==='true';

    const status=matrixStatusFilter==='all'||(matrixStatusFilter==='connected'&&linked)||(matrixStatusFilter==='free'&&!linked);

    el.style.display=match&&status?'':'none';

  });

  document.querySelectorAll('#treeViewList .mx-accordion').forEach(el=>{

    const match=(!q||el.textContent.toLowerCase().includes(q));

    const linked=el.dataset.mxLinked==='true';

    const status=matrixStatusFilter==='all'||(matrixStatusFilter==='connected'&&linked)||(matrixStatusFilter==='free'&&!linked);

    el.style.display=match&&status?'':'none';

  });

}

/* ---- menú de una conexión (hilo) en la matriz: eliminar / editar trazabilidad ---- */

let cableMenuCtx=null;

function hideCableConnMenu(){
  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);
  if (islands && typeof islands.closeLineMenu === 'function') {
    islands.closeLineMenu();
  }
  const m=$('cableConnMenu');if(m)m.remove();cableMenuCtx=null;
}

function showCableConnMenu(ep,x,y){

  const c=connOf(ep);

  if(!c)return rightClickEndpoint(ep);

  hideCableConnMenu();

  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);

  if (islands && typeof islands.openLineMenu === 'function') {
    islands.openLineMenu({
      x,
      y,
      connId: c.id,
      fromLabel: epLabel(c.from),
      toLabel: epLabel(c.to),
      onLightLeft: () => {
        torch.dir = 'L';
        applyTorchState();
        torchSetLock({ cid: c.id });
      },
      onLightRight: () => {
        torch.dir = 'R';
        applyTorchState();
        torchSetLock({ cid: c.id });
      },
      onDelete: () => {
        removeConnection(c.id);
        toast('Conexión eliminada');
        updateUI();
      }
    });
    return;
  }

  const t=traceOfConn(c.id);

  const dom=t&&t.domain&&DOMAIN[t.domain]?DOMAIN[t.domain].label:'';

  const m=document.createElement('div');m.id='cableConnMenu';

  m.style.cssText=`position:fixed;z-index:130050;background:#fff;border:1px solid #000;box-shadow:5px 5px 0 #000;padding:9px;width:238px;font-size:11px;left:${Math.max(6,Math.min(x+8,innerWidth-256))}px;top:${Math.max(6,Math.min(y+8,innerHeight-176))}px`;

  const cbTitle=document.createElement('b');cbTitle.style.cssText='display:block;margin-bottom:4px;line-height:1.3';cbTitle.textContent=epLabel(ep);
  const cbSub=document.createElement('small');cbSub.style.cssText='display:block;color:#555;margin-bottom:8px';cbSub.textContent=t&&t.id!=='—'?`Trazabilidad #${t.id}${dom?' · '+dom:''}`:'Conexión sin trazabilidad';
  const cbDel=document.createElement('button');cbDel.className='btn sm red';cbDel.style.cssText='width:100%;margin-bottom:6px';cbDel.setAttribute('data-v25e-click','eliminar-conexion-menu');cbDel.textContent='ELIMINAR CONEXIÓN';
  const cbEdit=document.createElement('button');cbEdit.className='btn sm dark';cbEdit.style.cssText='width:100%';cbEdit.setAttribute('data-v25e-click','editar-trazabilidad-menu');cbEdit.textContent='EDITAR TRAZABILIDAD';
  m.replaceChildren(cbTitle,cbSub,cbDel,cbEdit);

  document.body.appendChild(m);

  cableMenuCtx={connId:c.id,traceId:(t&&t.id!=='—')?t.id:null};

}

function eliminarConexionDelMenu(){

  const ctx=cableMenuCtx;hideCableConnMenu();if(!ctx)return;

  removeConnection(ctx.connId);toast('Conexión eliminada');updateUI();

}

function editarTrazabilidadDelMenu(){

  const ctx=cableMenuCtx;hideCableConnMenu();if(!ctx)return;

  const t=(ctx.traceId&&traces.find(x=>x.id===ctx.traceId))||traceOfConn(ctx.connId);

  if(!t||!t.origin){toast('Esa conexión no tiene trazabilidad que editar.','err');return;}

  if(currentView!=='tree')switchView('tree');

  startContinue(t.origin,null);   // panel de trazabilidad abierto, con DESHACER

  toast(`Editando la trazabilidad #${t.id}: usa DESHACER o agrega puntos.`);

}

function matrixPanelHeader(id,title,subtitle,type,count,open,actions,tagsHtml=''){

  return `<div class="mx-accordion-head ${open?'open':''}" role="button" tabindex="0" data-v25e-click="toggle-matrix-panel" data-v25e-keydown="toggle-matrix-panel" data-v25e-arg="${escapeMatrixText(id)}" aria-expanded="${open?'true':'false'}"><span class="mx-acc-type" style="background:${TYPE_COLOR[type]||'#475569'};flex-shrink:0;">${type}</span><span class="mx-acc-title" style="display:flex;flex-direction:column;gap:2px;flex:1 1 auto;min-width:0;overflow:hidden;"><b style="font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;max-width:100%;">${title} ${tagsHtml}</b><small style="font-size:9.5px;opacity:0.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;max-width:100%;">${subtitle}</small></span><span class="mx-acc-count" style="flex-shrink:0;white-space:nowrap;">${count}</span>${actions?`<span class="mx-acc-actions" style="flex-shrink:0;display:flex;gap:3px;" data-v25e-stop="1">${actions}</span>`:''}<span class="mx-acc-chevron" style="flex-shrink:0;">${open?'−':'+'}</span></div>`;

}

const eqActions=eq=>`<button title="Editar nombre, etiqueta, estado y propiedades" data-v25e-click="open-edit-modal" data-v25e-arg="${escapeMatrixText(eq.id)}">✎</button>`+`<button title="Mover a otro gabinete" data-v25e-click="move-equipment" data-v25e-arg="${escapeMatrixText(eq.id)}">⇄</button><button title="Eliminar equipo" data-v25e-click="delete-equipment" data-v25e-arg="${escapeMatrixText(eq.id)}">✕</button>`;
function eqActionsNodes(eq){
  const id=String(eq.id);
  return [
    domEl('button',{title:'Editar nombre, etiqueta, estado y propiedades',attrs:{'data-v25e-click':'open-edit-modal','data-v25e-arg':id},text:'✎'}),
    domEl('button',{title:'Mover a otro gabinete',attrs:{'data-v25e-click':'move-equipment','data-v25e-arg':id},text:'⇄'}),
    domEl('button',{title:'Eliminar equipo',attrs:{'data-v25e-click':'delete-equipment','data-v25e-arg':id},text:'✕'}),
  ];
}

function matrixCableCard(k){

  const pid='cable-'+k.id,open=matrixOpenPanels.has(pid),linked=cableUsedCount(k);

  const ports=Array.from({length:k.hilos},(_,i)=>{const h=hiloInfo(k,i);return matrixPort(hiloEp(k,i),`Hilo ${i+1} · ${h.nombre}`,h.hex);}).join('');

  return `<section class="mx-accordion" id="mxpanel-${pid}" data-mx-linked="${linked>0?'true':'false'}">${matrixPanelHeader(pid,escapeMatrixText(k.nombre),`Cable de entrada · ${k.hilos} hilos · ${escapeMatrixText(cabNameOf(k.cabId))}`,'CABLE',`${linked} enlaces`,open,`<button title="Mover a otro gabinete" data-v25e-click="move-cable" data-v25e-arg="${escapeMatrixText(k.id)}">⇄</button><button title="Eliminar cable" data-v25e-click="delete-cable" data-v25e-arg="${escapeMatrixText(k.id)}">✕</button>`)}<div class="mx-accordion-body ${open?'':'collapsed'}"><div class="mx-device-ports">${ports}</div></div></section>`;

}

const setMatrixCab=id=>{matrixCab=(matrixCab===id)?'all':id;renderTreeView();};

function matrixOltPort(ep, label, kind){

  const c = connOf(ep), peer = c ? (c.from.key === ep.key ? c.to : c.from) : null;

  const isLinked = !!c;

  const kindCls = kind || 'pon';

  const peerText = peer ? ('Conectado a: ' + epLabel(peer)) : 'Puerto libre';

  return `<div class="olt-ch-port ${kindCls} ${isLinked ? 'is-linked' : ''}${tl(ep)}" data-ep="${ep.key}" title="${escapeMatrixText(label)} · ${escapeMatrixText(peerText)}&#10;(Clic: seleccionar/conectar · Clic derecho: opciones)">

    ${rport(ep)}

    <span class="olt-ch-port-lbl">${escapeMatrixText(label)}</span>

    <span class="olt-ch-dot ${isLinked ? 'on' : ''}"></span>

  </div>`;

}

function matrixEquipmentCard(eq){

  const id=String(eq.id),open=matrixOpenPanels.has(id);

  let ports='',subtitle=`${eq.tipo} · ${eq.tamano}U`;

  if(eq.tipo==='ODF'){

    const rep=repartoOdf(eq);

    let a='',b='',hechos=0;

    for(let t=1;t<=rep.n;t++){

      const desde=hechos+1;

      const cerrada=dyn.bandejasCerradas.has(eq.id+':'+t);

      const rot=`<span class="mx-tray" style="cursor:pointer" data-v25e-click="toggle-odf-tray" data-v25e-arg="${escapeMatrixText(eq.id)}" data-v25e-arg2="${escapeMatrixText(t)}" data-v25e-stop="1">${cerrada?'▸':'▾'} B${t} · P${desde}–P${Math.min(rep.total,hechos+rep.por)}</span>`;

      let ca='',cb='';

      for(let k=0;k<rep.por&&hechos<rep.total;k++){

        const n=++hechos;

        ca+=matrixPort(mkEp(eq.id,'ODF',n,'A',{name:eq.nombre}),`Cara A · Puerto ${n}`);

        cb+=matrixPort(mkEp(eq.id,'ODF',n,'B',{name:eq.nombre}),`Cara B · Puerto ${n}`);

      }

      a+=rot+`<div class="mx-tray-ports" style="${cerrada?'display:none':''}">${ca}</div>`;
      b+=rot+`<div class="mx-tray-ports" style="${cerrada?'display:none':''}">${cb}</div>`;

    }

    ports=`<div class="mx-face"><h4>CARA A · EQUIPOS</h4>${a}</div><div class="mx-face"><h4>CARA B · CABLES</h4>${b}</div>`;

    subtitle=`${rep.total} puertos · ${rep.n}×${rep.por} por cara · ${rep.total*2} puntos · ${eq.tamano}U`;

  }else if(eq.tipo==='OLT'){

    const esMod = (eq.formato === 'modular' || (eq.slots_detalle && eq.slots_detalle.length > 1) || eq.tamano > 1);

    const nPon = Math.max(1, Number(eq.pon)||8), nSfp = Number.isFinite(Number(eq.sfp))?Number(eq.sfp):2, nRj45 = Number.isFinite(Number(eq.rj45))?Number(eq.rj45):0;

    const hasMgmt = eq.mgmt !== false, hasConsole = eq.console !== false;



    // OPCIÓN 3: Frontal Real Huawei/ZTE en Blanco con Colores Predeterminados

    // 1. Slots de Servicio PON (2 niveles pareados: Impares arriba, Pares abajo)

    let slotsHtml = '';

    if(!esMod){

      let topPorts = '', botPorts = '';

      for(let i=1; i<=nPon; i++){

        const ep = mkEp(eq.id, 'OLT', `PON ${i}`);

        const pEl = matrixOltPort(ep, `P${i}`, 'pon');

        if(i % 2 !== 0) topPorts += pEl;

        else botPorts += pEl;

      }

      slotsHtml = `

        <div class="olt-ch-slot-card">

          <div class="olt-ch-slot-head">

            <span>PUERTOS GPON (1–${nPon})</span>

          </div>

          <div class="olt-ch-slot-grid">

            <div class="olt-ch-row top">${topPorts}</div>

            <div class="olt-ch-row bottom">${botPorts}</div>

          </div>

        </div>`;

    } else {

      const slots = getOltSlots(eq);

      let pGlobal = 1;

      slots.forEach((s, sIdx) => {

        const sNum = s.slot !== undefined ? s.slot : (sIdx + 1);

        const sName = s.tarjeta || (s.puertos === 0 ? 'Vacío' : `Tarjeta ${sNum}`);

        const sPuertos = Number(s.puertos) || 0;

        let topPorts = '', botPorts = '';

        for(let p=1; p<=sPuertos; p++){

          const ep = mkEp(eq.id, 'OLT', `PON ${pGlobal}`);

          const pEl = matrixOltPort(ep, `P${p}`, 'pon');

          if(p % 2 !== 0) topPorts += pEl;

          else botPorts += pEl;

          pGlobal++;

        }

        slotsHtml += `

          <div class="olt-ch-slot-card">

            <div class="olt-ch-slot-head">

              <span>SLOT ${sNum} · ${esc(sName)} (${sPuertos} PON)</span>

              <button class="olt-slot-edit" data-v25e-click="edit-olt-slot" data-v25e-arg="${escapeMatrixText(eq.id)}" data-v25e-arg2="${escapeMatrixText(sIdx)}" title="Editar slot">✎</button>

            </div>

            <div class="olt-ch-slot-grid">

              <div class="olt-ch-row top">${topPorts || '<span class="olt-ch-empty">Sin puertos</span>'}</div>

              <div class="olt-ch-row bottom">${botPorts}</div>

            </div>

          </div>`;

      });

    }



    // 2. Tarjeta de Control / Uplink & Gestión (SFP+ y RJ45 integrados horizontalmente)

    let sfpPortsHtml = '';

    for(let i=1; i<=nSfp; i++){

      sfpPortsHtml += matrixOltPort(mkEp(eq.id, 'OLT', `SFP+ ${i}`), `SFP+ ${i}`, 'sfp');

    }

    let rj45PortsHtml = '';

    for(let i=1; i<=nRj45; i++){

      rj45PortsHtml += matrixOltPort(mkEp(eq.id, 'OLT', `RJ45 ${i}`), `RJ45 ${i}`, 'rj45');

    }

    if(hasMgmt){

      rj45PortsHtml += matrixOltPort(mkEp(eq.id, 'OLT', 'RJ45 MGMT'), 'MGMT', 'rj45');

    }

    if(hasConsole){

      rj45PortsHtml += matrixOltPort(mkEp(eq.id, 'OLT', 'RJ45 CONSOLE'), 'CONSOLE', 'rj45');

    }



    const controlCardHtml = `

      <div class="olt-ch-ctrl-card">

        <div class="olt-ch-ctrl-head">

          <span>UPLINK & CONTROL</span>

        </div>

        <div class="olt-ch-ctrl-body">

          ${sfpPortsHtml ? `<div class="olt-ctrl-grp"><span class="olt-ctrl-title">10G Uplink (SFP+)</span><div class="olt-ch-ctrl-ports">${sfpPortsHtml}</div></div>` : ''}

          ${rj45PortsHtml ? `<div class="olt-ctrl-grp"><span class="olt-ctrl-title">Datos & Gestión (RJ45)</span><div class="olt-ch-ctrl-ports">${rj45PortsHtml}</div></div>` : ''}

        </div>

      </div>`;



    ports = `

      <div class="olt-white-chassis">

        <div class="olt-ch-slots-col">${slotsHtml}</div>

        <div class="olt-ch-ctrl-col">${controlCardHtml}</div>

      </div>`;

    subtitle = `${nPon} PON · ${nSfp} SFP+ uplink · ${nRj45} RJ45 datos${esMod ? ' · Modular' : ''}`;

  }else if(eq.tipo==='SWITCH'){

    let sf='',rj='';

    for(let i=1;i<=4;i++)sf+=matrixPort(mkEp(eq.id,'SWITCH',`SFP+ ${i}`),`SFP+ ${i}`);

    for(let i=1;i<=8;i++)rj+=matrixPort(mkEp(eq.id,'SWITCH',`RJ45 ${i}`),`RJ45 ${i}`);

    ports=`<div class="mx-face"><h4>SFP+ · 1–4</h4>${sf}</div><div class="mx-face"><h4>RJ45 · 1–8</h4>${rj}</div>`;

    subtitle='4 puertos SFP+ · 8 puertos RJ45';

  }else if(eq.tipo==='SPLITTER'){

    ports+=matrixPort(mkEp(eq.id,'SPLITTER','IN'),'ENTRADA · IN');

    for(let i=1;i<=splitN(eq.id);i++)ports+=matrixPort(mkEp(eq.id,'SPLITTER',`OUT ${i}`),`SALIDA · OUT ${i}`);

    subtitle=`${eq.clase} · 1:${eq.ratio} · ${splitLoss(eq.id).toFixed(1)} dB`;

  }

  const total=(ports.match(/class="[^"]*olt-ch-port/g)||ports.match(/class="mx-port /g)||[]).length;

  const connected=(ports.match(/is-linked/g)||[]).length;

  return `<section class="mx-accordion" id="mxpanel-${id}" data-mx-linked="${connected>0?'true':'false'}">${matrixPanelHeader(id,eq.nombre,subtitle,eq.tipo,`${connected}/${total} conectados`,open,eqActions(eq),eqTagsHtml(eq))}<div class="mx-accordion-body ${open?'':'collapsed'}"><div class="mx-device-ports ${eq.tipo==='ODF'||eq.tipo==='SWITCH'?'two-faces':(eq.tipo==='OLT'?'olt-chassis-ports':'')}">${ports}</div></div></section>`;

}

function toggleMatrixPanel(id){

  id=String(id);

  if(matrixOpenPanels.has(id))matrixOpenPanels.delete(id);else matrixOpenPanels.add(id);

  renderTreeView();

}

function focusMatrixPanel(id){

  id=String(id);matrixOpenPanels.add(id);{const eq=equipmentData.find(e=>String(e.id)===id);if(eq){matrixOpenCabs.add(eq.cabId);if(matrixCab!=='all'&&matrixCab!==eq.cabId)matrixCab=eq.cabId;}}renderTreeView();

  requestAnimationFrame(()=>{const el=document.getElementById('mxpanel-'+id);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});});

}



function renderTreeView(){

  const box=$('treeViewList');

  const esc=escapeMatrixText;

  const visCables=cables.filter(k=>matrixCab==='all'||k.cabId===matrixCab);

  // Los cables se abren solos la primera vez: así sus hilos quedan a la vista

  // (clic derecho sobre el hilo = eliminar conexión / editar trazabilidad).

  if(!matrixCablesAutoOpened){visCables.forEach(k=>matrixOpenPanels.add('cable-'+k.id));matrixCablesAutoOpened=true;}

  const cablePanels=visCables.map(matrixCableCard).join('');

  const cabList=cabinets.map((cab,ci)=>{

    const eqs=eqsOf(cab.id),act=matrixCab===cab.id,u=cabUsed(cab.id);

    const items=eqs.map(eq=>{const count=connections.filter(c=>String(c.from.eqId)===String(eq.id)||String(c.to.eqId)===String(eq.id)).length;

      return `<button class="mx-inventory-item" data-mx-linked="${count>0?'true':'false'}" data-v25e-click="focus-matrix-panel" data-v25e-arg="${escapeMatrixText(String(eq.id))}"><span class="mx-inv-type" style="background:${TYPE_COLOR[eq.tipo]||'#475569'}">${esc(eq.tipo)}</span><span class="mx-inv-name">${esc(eq.nombre)}</span><span class="mx-inv-count" title="${count} conexiones">${count}</span><span class="mx-inv-arrow">›</span></button>`;}).join('');

    return `<div class="mx-cab ${act?'active':''}" style="--cc:${CAB_COLORS[ci%CAB_COLORS.length]}"><button class="mx-cab-h" data-v25e-click="set-matrix-cab" data-v25e-arg="${escapeMatrixText(cab.id)}" title="Clic para ver solo este gabinete"><b>${esc(cab.nombre)}</b><small>${esc(cab.tipo)} · <span class="${u>cab.u?'over':''}">${u}/${cab.u}U</span></small><span class="mx-inv-count">${eqs.length}</span></button>${items||'<div class="mx-inv-footer">Sin equipos</div>'}</div>`;}).join('');

  const deviceCards=(matrixCab==='all'?cabinets:cabinets.filter(c=>c.id===matrixCab)).map(cab=>{

    const eqs=eqsOf(cab.id),u=cabUsed(cab.id);

    const open=matrixOpenCabs.has(cab.id),over=u>cab.u,nLink=eqs.reduce((n,e)=>n+connections.filter(c=>String(c.from.eqId)===String(e.id)||String(c.to.eqId)===String(e.id)).length,0);

    return `<section class="mx-cabsec ${open?'open':''}" style="--cc:${cabColorOf(cab.id)}"><button type="button" class="mx-cab-title" data-v25e-click="toggle-matrix-cab" data-v25e-arg="${escapeMatrixText(cab.id)}" aria-expanded="${open}"><span class="car">${open?'▾':'▸'}</span><b>${esc(cab.nombre)}</b><small>${esc(cab.tipo)} · <span class="${over?'over':''}">${u}/${cab.u}U${over?' · ⚠ excede '+(u-cab.u)+'U':''}</span></small><span class="sp"></span><em>${eqs.length} equipo(s) · ${nLink} enlaces</em></button>${open?`<div class="mx-cabbody">${eqs.length?eqs.map(matrixEquipmentCard).join(''):'<div class="mx-empty">Gabinete vacío. Usa + EQUIPO para agregar uno.</div>'}</div>`:''}</section>`;}).join('');

  const tm=d=>d.toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});

  const liveT=session&&session.trace;

  const items=[];

  traces.forEach(t=>{

    const live=liveT===t,nodes=traceNodes(t),dom=t.domain&&DOMAIN[t.domain]?DOMAIN[t.domain].label:'';

    const rows=metroRows(t,live);

    const last=nodes[nodes.length-1],foot=live?`<div class="tn-foot">${session.exit?'▸ Sale a la calle: agrega puntos en la barra superior':session.final?'▸ Puerto final alcanzado: pulsa FINALIZAR TRAZABILIDAD':session.cursor?'▸ Continúa desde '+esc(epLabel(session.cursor)):'▸ Elige un punto libre (azul punteado)'}</div>`:(last&&last.power!=null?`<div class="tn-foot end">Potencia al final: <b>${last.copper?'ETH':fmt(last.power)+' dBm'}</b></div>`:'');

    const btnLuzTrace = (t.connIds && t.connIds.length) ? `<button class="btn sm" data-v25e-click="torch-lock-cid" data-v25e-arg="${escapeMatrixText(t.connIds[0])}" data-v25e-stop="1" style="background:#f59e0b;color:#000;font-weight:800;font-size:9px;padding:2px 8px;margin-left:auto;border:1px solid #d97706;cursor:pointer" title="Pasar luz por esta trazabilidad">PASAR LUZ</button>` : '';



    items.push({ts:live?Infinity:t.updated.getTime(),html:`<div class="mx-trace-event add${live?' live':''}${torchTrace(t)?' tlit':''}"><div class="mx-trace-step"><span>${t.id}</span><i></i></div><div class="mx-trace-content"><div class="mx-trace-event-head"><b><span class="mx-trace-kind ${live?'live':'add'}">${live?'EN CURSO':'CERRADA'}</span>${dom?`<span class="mx-trace-tag">${esc(dom)}</span>`:''}</b>${btnLuzTrace}<small>${tm(t.updated)}</small></div><div class="tnl">${rows}</div>${foot}</div></div>`});

  });

  traceLog.filter(e=>e.kind==='del').forEach(e=>items.push({ts:e.ts.getTime(),html:`<div class="mx-trace-event del"><div class="mx-trace-step"><span>✕</span><i></i></div><div class="mx-trace-content"><div class="mx-trace-event-head"><b><span class="mx-trace-kind del">DESCONECTADO</span></b><small>${tm(e.ts)}</small></div><div class="mx-trace-endpoint"><span class="mx-trace-dot"></span><div>${esc(e.from)}</div></div><div class="mx-trace-linkline"></div><div class="mx-trace-endpoint"><span class="mx-trace-dot target"></span><div>${esc(e.to)}</div></div></div></div>`}));

  items.sort((x,y)=>y.ts-x.ts);

  const traceItems=items.length?items.map(x=>x.html).join(''):`<div class="mx-trace-empty"><span class="mx-trace-empty-icon">⇄</span><b>Sin trazabilidades todavía</b><p>Haz clic derecho en un origen (PON, SFP, RJ45 o hilo). La trazabilidad aparecerá aquí y crecerá con cada punto que agregues, hasta que pulses FINALIZAR.</p></div>`;

  const tracePanel=`<aside class="mx-trace-panel"><div class="mx-trace-header"><div class="mx-trace-title"><span class="mx-trace-live-dot"></span><div><b>HISTORIAL Y TRAZABILIDAD</b><small>Se actualiza con cada conexión</small></div></div><span class="mx-trace-total" title="Trazabilidades">${traces.length}</span></div><div class="mx-trace-legend"><span><i class="mx-legend-origin"></i>Desde</span><span><i class="mx-legend-dest"></i>Hacia</span><span><i style="background:#d97706"></i>Calle</span><span><i style="background:#dc2626"></i>Desconectado</span></div><div class="mx-trace-list">${traceItems}</div><div class="mx-trace-footer"><span>${connections.length} enlaces activos</span><button class="mx-trace-clear" data-v25e-click="clear-history">Limpiar historial</button></div></aside>`;

  box.replaceChildren(crearFragmentoLegacy(`<div class="mx-toolbar"><label class="mx-search"><span>⌕</span><input id="matrixSearchInput" type="search" placeholder="Buscar cable, equipo o puerto…" value="${escapeMatrixText(matrixSearch)}" data-v25e-input="filter-matrix-items"><button type="button" data-v25e-click="clear-matrix-search" title="Limpiar búsqueda">×</button></label><div class="mx-filter-group"><button data-mx-filter="all" class="${matrixStatusFilter==='all'?'active':''}" data-v25e-click="set-matrix-status" data-v25e-arg="all">Todos</button><button data-mx-filter="connected" class="${matrixStatusFilter==='connected'?'active':''}" data-v25e-click="set-matrix-status" data-v25e-arg="connected">Con enlaces</button><button data-mx-filter="free" class="${matrixStatusFilter==='free'?'active':''}" data-v25e-click="set-matrix-status" data-v25e-arg="free">Sin enlaces</button></div><div class="mx-bulk-actions"><button class="btn sm" data-v25e-click="matrix-expand-all">Abrir todos</button><button class="btn sm" data-v25e-click="matrix-collapse-all">Cerrar todos</button></div></div><div class="mx-workspace"><aside class="mx-inventory"><div class="mx-inv-heading"><div><b>CABLES</b><small>${visCables.length} cable(s)${matrixCab!=='all'?' · '+esc(cabNameOf(matrixCab)):''}</small></div><button class="btn sm" data-v25e-click="open-cable-modal">+ CABLE</button></div>${cablePanels||'<div class="mx-inv-footer">Este gabinete no tiene cables.</div>'}<div class="mx-inv-heading rack-heading"><div><b>GABINETES</b><small>${cabinets.length} · clic en uno para filtrar</small></div><button class="btn sm" data-v25e-click="open-cab-modal">+ GABINETE</button></div>${cabList}<div class="mx-inv-footer">Pulsa un equipo para abrir su panel en el área de trabajo.</div></aside><main class="mx-workarea"><div class="mx-panels">${deviceCards}</div></main>${tracePanel}</div>`));

  applyMatrixFilters();

}



/* =================== TRAZABILIDAD VIVA + SESIÓN DE EDICIÓN =================== */

/* La trazabilidad es un OBJETO que crece con cada clic (se ve en el panel derecho mientras se construye)

   y solo se cierra con FINALIZAR TRAZABILIDAD. El hilo nunca es final: sigue "hacia la calle".

   Estados:  REPOSO ─origen→ EN CURSO ─FINALIZAR→ CERRADA        EN CURSO ─CANCELAR→ descartada        */

const traces=[];let traceSeq=0;

let session=null;   // {trace, origin, cursor, steps:[connId], signal, newOrigin, exit:ep|null, final:bool, extSnap}

const EXT_TYPES={fusion:{label:'Fusión',loss:0.1},conector:{label:'Conector',loss:0.3},manga:{label:'Manga',loss:0},caja:{label:'Caja / CTO',loss:0},

  s12:{label:'Splitter 1:2',loss:3.7},s14:{label:'Splitter 1:4',loss:7.3},s18:{label:'Splitter 1:8',loss:10.7},s116:{label:'Splitter 1:16',loss:14.0}};

const ATT_KM=0.35;   // dB por km de fibra (editable; en Map OLT vendrá del catálogo de cable)

const oppFace=e=>mkEp(e.eqId,'ODF',e.port,e.face==='A'?'B':'A',e.extra);

const isSplitOut=e=>e.type==='SPLITTER'&&/^OUT/.test(String(e.port));

const startsAsOrigin=ep=>{const pi=portInfo(ep);if(!pi.origin)return false;return pi.active||!!(session&&session.newOrigin&&!session.steps.length&&session.origin.key===ep.key);};

function openEnds(){

  if(!session)return[];

  const out=[],set=chainOf(session.origin);

  set.forEach(k=>{const e=EP.get(k);if(!e||connOf(e))return;

    if(e.key===session.origin.key){out.push(e);return;}

    const pi=portInfo(e);if(pi.kind==='ODF'||pi.kind==='SPLITTER')out.push(e);});

  return out;

}

function sessionDomain(){

  if(!session)return null;

  return chainDomain(session.origin)||portInfo(session.origin).domain||session.signal||session.trace.domain||null;

}

function powerAtOpenEnd(e){

  if(session&&e.key===session.origin.key&&!connOf(e))return getTx(e);

  let partner=null,loss=0;

  if(e.type==='ODF'){partner=oppFace(e);loss=LOSS.splice;}

  else if(isSplitOut(e)){partner=mkEp(e.eqId,'SPLITTER','IN');loss=splitLoss(e.eqId);}

  if(!partner)return null;

  const c=connOf(partner),en=c&&energy.get(c.id);return en?en.power-loss:null;

}

/* lista ordenada de puntos de una trazabilidad con la potencia en cada uno (incluye el camino por la calle) */

function traceNodes(t){

  const nodes=[],dom=t.domain,cu=!!t.copper;

  const mk=(ep,power,kind)=>({key:ep.key,label:epLabel(ep),power,kind,copper:cu,hex:ep.type==='CABLE'&&ep.extra&&ep.extra.hex||null,state:power==null?'ok':powerState({power,domain:dom,copper:cu})});

  const cs=t.connIds.map(id=>connections.find(c=>c.id===id)).filter(Boolean);

  if(!cs.length){if(t.origin)nodes.push(mk(t.origin,getTx(t.origin),'origen'));return nodes;}

  cs.forEach((c,i)=>{

    const en=energy.get(c.id),a=en?en.start:c.from,b=en?en.end:c.to;

    if(!nodes.length||nodes[nodes.length-1].key!==a.key)nodes.push(mk(a,en?en.power+LOSS.conn:null,c.origin?'origen':'punto'));

    nodes.push(mk(b,en?en.power:null,'punto'));

    if(b.type==='CABLE'&&t.ext[b.key]){

      let p=en?en.power:null;

      t.ext[b.key].forEach(x=>{const l=x.loss+(x.km||0)*ATT_KM;if(p!=null)p-=l;

        nodes.push({key:'ext|'+b.key+'|'+nodes.length,label:`${EXT_TYPES[x.type].label} · ${x.name}`,power:p,kind:'calle',km:x.km,loss:l,copper:false,hex:null,state:p==null?'ok':powerState({power:p,domain:dom,copper:false})});});

    }

  });

  return nodes;

}

/* posición X estimada de un puerto en el Panel dinámico (con o sin DOM) */

function portXEst(ep){
  const id=String(ep.eqId),eq=eqById(id),isCable=ep.type==='CABLE',col=isCable?'cable':eq&&eq.tipo==='ODF'?'odf':eq&&eq.tipo==='SPLITTER'?'spl':'dev';
  const w=isCable?118:col==='odf'?56:col==='spl'?38:104,x0=dyn.layout[id]?dyn.layout[id].x:COLX[col];
  const right=(!isCable&&ep.type!=='ODF'&&ep.type!=='SPLITTER')||(ep.type==='ODF'&&ep.face==='B')||(ep.type==='SPLITTER'&&/^OUT/.test(String(ep.port)));
  return right?x0+w:x0;
}

/* sentido de la comunicación de una cadena: origen → final, izquierda o derecha en el Panel dinámico */

function chainDirection(rootCid){

  const items=pulseItems().filter(i=>i.root===rootCid);if(!items.length)return null;

  const by=new Map(items.map(i=>[i.cid,i])),depth=i=>{let d=0,g=0;while(i.parent!=null&&by.has(i.parent)&&g++<200){i=by.get(i.parent);d++;}return d;};

  const first=by.get(rootCid),last=items.reduce((m,i)=>depth(i)>=depth(m)?i:m,first);

  const o=EP.get(first.src),f=EP.get(last.dst);if(!o||!f)return null;

  const dx=portXEst(f)-portXEst(o),dir=Math.abs(dx)<8?'vertical':dx>0?'derecha':'izquierda';

  const en=energy.get(rootCid),kind=en&&en.domain==='ACCESO'?'PON':'Datos';

  return{kind,dir,txt:`${kind} ${dir==='derecha'?'▶':dir==='izquierda'?'◀':'▼'} ${dir}`,origin:epLabel(o),end:epLabel(f)};

}

function traceCrumbsNodes(t){
  const nodes=traceNodes(t),out=[];let calle=false;
  const short=n=>{const m=/^gabinete\s*(\d+)$/i.exec(n);return m?'Gab'+m[1]:n;};
  nodes.forEach(n=>{
    if(n.kind==='calle'){if(!calle){out.push({t:'Calle',cls:'calle'});calle=true;}return;}
    const ep=EP.get(n.key);if(!ep)return;
    let name,cab=null;
    if(ep.type==='CABLE'){const k=cableById(ep.eqId);name=k?k.nombre:'Cable';cab=k?k.cabId:null;}
    else{const e=eqOf(ep);name=e?e.nombre.replace(/\s*\(.*\)$/,''):ep.type;cab=e?e.cabId:null;}
    const id=ep.type+'|'+ep.eqId;if(out.length&&out[out.length-1].id===id)return;
    out.push({id,t:name+(cab&&cabinets.length>1?' '+short(cabNameOf(cab)):''),cab,cls:ep.type==='CABLE'?'cable':''});
  });
  const oc=t.origin&&connections.find(c=>c.origin&&c.from.key===t.origin.key),dr=oc&&energy.has(oc.id)?chainDirection(oc.id):null;
  const crumbKids=[];
  out.forEach((x,i)=>{
    if(i>0)crumbKids.push(domEl('i',{text:'➔'}));
    crumbKids.push(domEl('span',{class:`cr ${x.cls}`.trim(),style:x.cab?`--cc:${cabColorOf(x.cab)}`:'',text:x.t}));
  });
  return [
    ...(dr?[domEl('div',{class:`dirbadge ${dr.kind==='PON'?'pon':'dat'}`,text:dr.txt})]:[]),
    domEl('div',{class:'crumbs'},...crumbKids),
  ];
}

function metroRowsNodes(t,live){
  const nodes=traceNodes(t);
  return [
    ...traceCrumbsNodes(t),
    domEl('div',{class:'metro'},...nodes.map((n,i)=>{
      const sub=n.kind==='calle'?`CALLE · ${n.km?n.km+' km · ':''}pérdida ${n.loss.toFixed(1)} dB`:n.kind==='origen'?'ORIGEN · gabinete':(n.hex?'sale del gabinete':'GABINETE');
      return domEl('div',{class:`mrow ${n.kind} st-${n.state}${live&&i===nodes.length-1?' new':''}`},
        domEl('span',{class:'c',style:n.hex?`background:${n.hex}`:''}),
        domEl('div',{class:'lb'},n.label,domEl('small',{text:sub})),
        domEl('span',{class:'mp',text:n.power==null?'—':n.copper?'ETH':fmt(n.power)+' dBm'}));
    })),
  ];
}

function traceCrumbs(t){

  const nodes=traceNodes(t),out=[];let calle=false;

  const short=n=>{const m=/^gabinete\s*(\d+)$/i.exec(n);return m?'Gab'+m[1]:n;};

  nodes.forEach(n=>{

    if(n.kind==='calle'){if(!calle){out.push({t:'Calle',cls:'calle'});calle=true;}return;}

    const ep=EP.get(n.key);if(!ep)return;

    let name,cab=null;

    if(ep.type==='CABLE'){const k=cableById(ep.eqId);name=k?k.nombre:'Cable';cab=k?k.cabId:null;}

    else{const e=eqOf(ep);name=e?e.nombre.replace(/\s*\(.*\)$/,''):ep.type;cab=e?e.cabId:null;}

    const id=ep.type+'|'+ep.eqId;if(out.length&&out[out.length-1].id===id)return;

    out.push({id,t:name+(cab&&cabinets.length>1?' '+short(cabNameOf(cab)):''),cab,cls:ep.type==='CABLE'?'cable':''});

  });

  const oc=t.origin&&connections.find(c=>c.origin&&c.from.key===t.origin.key),dr=oc&&energy.has(oc.id)?chainDirection(oc.id):null;

  return (dr?`<div class="dirbadge ${dr.kind==='PON'?'pon':'dat'}">${dr.txt}</div>`:'')+`<div class="crumbs">${out.map(x=>`<span class="cr ${x.cls}" ${x.cab?`style="--cc:${cabColorOf(x.cab)}"`:''}>${escapeMatrixText(x.t)}</span>`).join('<i>➔</i>')}</div>`;

}

function metroRows(t,live){

  const nodes=traceNodes(t);

  return traceCrumbs(t)+`<div class="metro">${nodes.map((n,i)=>{

    const sub=n.kind==='calle'?`CALLE · ${n.km?n.km+' km · ':''}pérdida ${n.loss.toFixed(1)} dB`:n.kind==='origen'?'ORIGEN · gabinete':(n.hex?'sale del gabinete':'GABINETE');

    return `<div class="mrow ${n.kind} st-${n.state}${live&&i===nodes.length-1?' new':''}"><span class="c" ${n.hex?`style="background:${n.hex}"`:''}></span><div class="lb">${escapeMatrixText(n.label)}<small>${sub}</small></div><span class="mp">${n.power==null?'—':n.copper?'ETH':fmt(n.power)+' dBm'}</span></div>`;}).join('')}</div>`;

}

let dockOpen=true;

function toggleDock(){dockOpen=!dockOpen;renderDock();renderEditBar();}

function renderDock(){
  const d=$('traceDock');
  if(d){d.classList.add('hidden');d.style.display='none';}
}

function beginSession(ep,signal){
  hideLineMenu();
  const t={id:++traceSeq,origin:ep,domain:portInfo(ep).domain||signal||'ACCESO',copper:portInfo(ep).media==='cobre',connIds:[],ext:{},status:'open',created:new Date(),updated:new Date()};
  traces.push(t);
  session={trace:t,origin:ep,cursor:ep,steps:[],signal:signal||'ACCESO',newOrigin:!originsIn(ep).length,exit:null,final:false,extSnap:'{}'};
  toast(`Conectando ${epLabel(ep)} → Selecciona el puerto destino (verde) o pulsa ESC para cancelar.`);
  updateUI();
}

function startContinue(originEp,cursor){
  hideLineMenu();
  const set=chainOf(originEp),ids=connections.filter(c=>set.has(c.from.key)||set.has(c.to.key)).map(c=>c.id).sort((x,y)=>x-y);
  let t=traces.find(x=>x.connIds.some(id=>ids.includes(id)));
  if(!t){const oc=originConnOf(originEp),o=oc?oc.from:originEp;
    t={id:++traceSeq,origin:o,domain:chainDomain(originEp),copper:portInfo(o).media==='cobre',connIds:ids,ext:{},status:'closed',created:new Date(),updated:new Date()};traces.push(t);}
  t.status='open';
  session={trace:t,origin:originEp,cursor:cursor||null,steps:[],signal:null,newOrigin:false,exit:null,final:false,extSnap:JSON.stringify(t.ext)};
  const ends=openEnds();if(!session.cursor&&ends.length===1)session.cursor=ends[0];
  updateUI();
}

function rightClickEndpoint(ep){
  const pi=portInfo(ep),c=connOf(ep);
  if(session){
    if(session.cursor&&ep.key===session.cursor.key){
      cancelSession(true);
      toast('Selección cancelada.');
      updateUI();
      return;
    }
    if(openEnds().some(e=>e.key===ep.key)){session.cursor=ep;session.exit=null;session.final=false;updateUI();return;}
    toast('Ya hay una conexión en curso. Selecciona un puerto libre o pulsa ESC para cancelar.','err');return;}
  if(c){
    toast('Ese puerto ya está conectado. Usa el modo cortar (✂) o selecciónalo para ver sus opciones.','err');return;}
  beginSession(ep, pi.needsSignal ? 'ACCESO' : null);
}

function sessionClick(ep,ev){
  if(session.cursor&&ep.key===session.cursor.key){
    cancelSession(true);
    toast('Selección cancelada.');
    updateUI();
    return;
  }
  const c=connOf(ep);if(c)return showLineMenu(c.id,ev.clientX,ev.clientY);
  sessionStep(ep);
}

function sessionStep(target){
  const s=session;
  if(!s||!s.cursor){
    if(typeof cancelSession==='function')cancelSession(true);
    return;
  }
  let first = s.newOrigin && !s.steps.length;
  const piCursor = portInfo(s.cursor);
  const piTarget = portInfo(target);
  if (!piCursor.origin && !piTarget.origin) {
    first = false;
    s.newOrigin = false;
  } else if (first && originsIn(target).length > 0 && originsIn(s.cursor).length === 0 && !piCursor.active) {
    first = false;
    s.newOrigin = false;
    const realOrig = originsIn(target)[0];
    if(realOrig) s.trace.origin = realOrig;
  }
  let fromEp = s.cursor, toEp = target, isOrig = first;
  if (piTarget.active && !piCursor.active) {
    fromEp = target;
    toEp = s.cursor;
    isOrig = true;
  } else if (!piCursor.origin && piTarget.origin && originsIn(s.cursor, target).length === 0) {
    fromEp = target;
    toEp = s.cursor;
    isOrig = true;
  }
  const r = tryConnect(fromEp, toEp, isOrig, {keepDir: true, silent: true, signal: s.signal});
  if(!r.ok){toast(r.msg,'err');return;}
  s.steps.push(r.conn.id);s.trace.connIds.push(r.conn.id);s.trace.updated=new Date();
  finishSession(true);
  updateUI();
  if(typeof triggerAutoSave === 'function') triggerAutoSave();
  toast(`✓ Conectado: ${epLabel(r.conn.from)} → ${epLabel(r.conn.to)} (Guardado automático)`);
}

function addExt(){

  if(!session||!session.exit){toast('Los puntos de la calle se agregan después de un hilo (salida del gabinete).','err');return;}

  const type=$('extType').value,name=($('extName').value||'').trim(),km=Math.max(0,parseFloat($('extKm').value)||0),d=EXT_TYPES[type];

  const k=session.exit.key,arr=session.trace.ext[k]=session.trace.ext[k]||[];

  arr.push({type,name:name||`${d.label} ${arr.length+1}`,km,loss:d.loss});

  session.trace.updated=new Date();updateUI();

}

function undoStep(){

  if(!session)return;

  if(session.exit){const arr=session.trace.ext[session.exit.key];if(arr&&arr.length){arr.pop();session.trace.updated=new Date();toast('Último punto de la calle deshecho');updateUI();return;}}

  if(!session.steps.length){toast('No hay tramos que deshacer.','err');return;}

  const id=session.steps.pop(),c=connections.find(x=>x.id===id);

  session.trace.connIds=session.trace.connIds.filter(x=>x!==id);

  connections=connections.filter(x=>x.id!==id);

  if(c)[c.from,c.to].forEach(e=>{if(e.type==='CABLE')delete session.trace.ext[e.key];});

  session.exit=null;session.final=false;

  const ends=openEnds();

  session.cursor=(c&&ends.find(e=>e.key===c.from.key))||(ends.length===1?ends[0]:null);

  session.trace.updated=new Date();toast('Último tramo deshecho');updateUI();

}

function finishSession(silent=false){
  if(!session)return;const t=session.trace;
  if(!t.connIds.length){traces.splice(traces.indexOf(t),1);session=null;if(!silent)toast('Trazabilidad vacía descartada.');return updateUI();}
  t.status='closed';t.updated=new Date();session=null;
  if(!silent)toast(`Trazabilidad #${t.id} finalizada.`);updateUI();
}

function cancelSession(silent=false){
  if(!session)return;const s=session,t=s.trace,ids=new Set(s.steps),n=s.steps.length;
  connections=connections.filter(c=>!ids.has(c.id));t.connIds=t.connIds.filter(id=>!ids.has(id));
  if(s.newOrigin){const i=traces.indexOf(t);if(i>=0)traces.splice(i,1);}else{t.ext=JSON.parse(s.extSnap);t.status='closed';}
  session=null;if(!silent)toast(n?`Conexión cancelada: ${n} tramo(s) descartado(s).`:'Conexión cancelada.');updateUI();
}

function clearHistory(){traceLog.length=0;for(let i=traces.length-1;i>=0;i--)if(traces[i].status==='closed'&&!(session&&session.trace===traces[i]))traces.splice(i,1);renderTreeView();}

function sessionSanitize(){

  if(!session)return;

  session.steps=session.steps.filter(id=>connections.some(c=>c.id===id));

  if(session.exit&&!connOf(session.exit))session.exit=null;

  const ends=openEnds();

  if(session.cursor&&!ends.some(e=>e.key===session.cursor.key))session.cursor=(session.exit||session.final)?null:(ends.length===1?ends[0]:null);

}

/* ---- diálogo: tipo de señal de un hilo marcado como origen ---- */

const closeSignal=()=>{
  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);
  if (islands && typeof islands.closeSignalConfig === 'function') {
    islands.closeSignalConfig();
  }
  const m=$('sigModal');if(m)m.remove();
};

function askSignal(ep,cb){

  closeSignal();

  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);

  if (islands && typeof islands.openSignalConfig === 'function') {
    islands.openSignalConfig({
      epLabel: epLabel(ep),
      initialType: 'ENLACE',
      initialTx: -2,
      onConfirm: (sg, tx) => {
        cb(sg, tx);
      }
    });
    return;
  }

  const m=document.createElement('div');m.id='sigModal';m.className='ov';m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:510000 !important;display:flex;align-items:center;justify-content:center;';

  const sgTitle=epLabel(ep);
  const opcionSenal=(value,checked,titulo,desc)=>{
    const r=v25eEl('input',{type:'radio',name:'sg',value,checked});
    return v25eEl('label',{class:'sg'},r,v25eEl('span',null,v25eEl('b',{text:titulo}),v25eEl('br'),v25eEl('small',{text:desc})));
  };
  m.appendChild(v25eEl('div',{class:'modal',style:'width:470px'},
    v25eEl('div',{class:'sh',text:`Origen en ${sgTitle}`}),
    v25eEl('div',{style:'padding:14px;display:flex;flex-direction:column;gap:10px;font-size:11px'},
      v25eEl('b',{style:'font-size:12px',text:'¿Qué señal entra por este hilo?'}),
      opcionSenal('ENLACE',true,'ENLACE de datos','Viene de un SFP (OLT, switch o core). Podrá conectarse a puertos de switch, core u OLT.'),
      opcionSenal('ACCESO',false,'ACCESO (PON)','Señal de la red de acceso. Podrá terminar en una PON (vista de subida), pero nunca en un puerto de enlace (switch/core).'),
      v25eEl('label',null,v25eEl('b',{text:'POTENCIA QUE LLEGA AL HILO (dBm, + o −)'}),v25eEl('input',{id:'sgTx',type:'number',step:'0.1',value:'-2',style:'width:100%;border:1px solid #000;padding:7px;margin-top:5px'})),
      v25eEl('div',{style:'display:flex;gap:8px;justify-content:flex-end'},
        v25eEl('button',{class:'btn',id:'sgNo',text:'CANCELAR'}),
        v25eEl('button',{class:'btn dark',id:'sgOk',text:'EMPEZAR'})
      )
    )
  ));

  document.body.appendChild(m);

  let touched=false;const tx=$('sgTx');tx.oninput=()=>{touched=true;};

  m.querySelectorAll('input[name=sg]').forEach(r=>r.onchange=()=>{if(!touched)tx.value=r.value==='ACCESO'?0:-2;});

  $('sgNo').onclick=closeSignal;

  $('sgOk').onclick=()=>{const v=parseFloat(tx.value),sg=m.querySelector('input[name=sg]:checked').value;closeSignal();cb(sg,isNaN(v)?0:v);};

  $('sgOk').focus();

}

/* ---- barra de edición ---- */

function renderEditBar(){
  const b=$('editBar');
  if(b){
    b.classList.add('hidden');
    b.style.display='none';
  }
}

function applySessionMarks(){

  document.body.classList.toggle('editing',!!session);

  document.querySelectorAll('.tgt-ok,.tgt-no,.tgt-tail,.tgt-cur,.tgt-hover-target').forEach(el=>{
    el.classList.remove('tgt-ok','tgt-no','tgt-tail','tgt-cur','tgt-hover-target');
    if(el.dataset.t0!==undefined){el.title=el.dataset.t0;}
  });

  if(!session)return;

  const ends=new Set(openEnds().map(e=>e.key));

  document.querySelectorAll('[data-ep]').forEach(el=>{

    const ep=EP.get(el.dataset.ep);if(!ep)return;

    // Solo el puerto de origen seleccionado resalta activamente (anillo azul)
    if(session.cursor&&ep.key===session.cursor.key){el.classList.add('tgt-cur');return;}

    // Extremos libres de la traza actual
    if(ends.has(ep.key)){el.classList.add('tgt-tail');return;}

    if(el.dataset.t0===undefined)el.dataset.t0=el.title||'';
  });

}



/* =================== ORQUESTA =================== */

function redraw(){energy=computeEnergy();if(currentView==='rack')drawRackCables();else{clearOverlay();if(currentView==='dyn')drawDyn();}}

function updateUI(){document.documentElement.style.setProperty('--eq',EQUIP_COLOR);if(!cabById(currentCabId))currentCabId=cabinets[0].id;sessionSanitize();energy=computeEnergy();torchSanitize();if(currentView==='tree')renderTreeView();if(currentView==='dyn')renderDyn();renderEditBar();renderDock();applySessionMarks();applyTorchMarks();renderTorchWin();renderCommLegend();requestAnimationFrame(()=>requestAnimationFrame(redraw));}

function switchView(v){
  if(v==='rack')v='dyn';

  if(currentView==='dyn'&&v!=='dyn')saveDynView();

  applyTorchState();hideHoverTrace();

  currentView=v;cancelLink();hideLineMenu();

  [['rack','tRack','viewRack'],['dyn','tDyn','dynWrap'],['tree','tTree','viewTree']].forEach(([k,t,c])=>{$(t).classList.toggle('on',k===v);$(c).classList.toggle('hidden',k!==v);});

  $('leftPanel').classList.toggle('hidden',v==='dyn'||v==='tree');

  $('stage').style.overflow=v==='dyn'?'hidden':'auto';

  if(v==='tree')renderTreeView();if(v==='dyn'){renderDyn();restoreDynView();}renderEditBar();renderDock();applySessionMarks();setTimeout(redraw,60);

}

function openModal(){

  syncAddModal();

  const eqCabSel=$('eqCab');
  if(eqCabSel){
    const selCab=currentView==='tree'&&matrixCab!=='all'?matrixCab:currentCabId;
    eqCabSel.replaceChildren(...cabinets.map(c=>v25eOpcion(c.id,`${c.nombre} · ${cabUsed(c.id)}/${c.u}U`,c.id===selCab)));
  }

  $('equipmentModal').classList.remove('hidden');

}

const closeModal=()=>$('equipmentModal').classList.add('hidden');

function onCatalogoTipoChange(){

  const sel=$('eqCatalogoTipo');

  if(!sel||!sel.value)return;

  const t=$('eqTipo').value, catKey=t==='SWITCH'?'switches':t.toLowerCase();

  const pid = window.currentProjectId || 1;
  const cacheKey = catKey + '_' + pid;
  const list=(window.catalogTypes&&(window.catalogTypes[cacheKey]||window.catalogTypes[catKey]))||[];

  const el=list.find(x=>String(x.id)===String(sel.value));

  if(!el)return;

  const p=el.propiedades||{};

  $('eqNombre').value=el.nombre_id||p.codigo||`${t} 1`;

  if(p.tamano&&$('eqTamano'))$('eqTamano').value=String(p.tamano);

  if(t==='SPLITTER'){

    const div=p.relacion_division||p.division||'1x8';

    const r=parseInt(div.split('x')[1])||8;

    if($('eqRatio'))$('eqRatio').value=String(r);

    if(p.clase&&$('eqClase'))$('eqClase').value=p.clase;

  }

}



async function cargarCatalogoParaTipo(catKey){

  const pid = window.currentProjectId || 1;
  const cacheKey = catKey + '_' + pid;
  if(window.catalogTypes&&window.catalogTypes[cacheKey]&&window.catalogTypes[cacheKey].length)return window.catalogTypes[cacheKey];

  try{

    const res=await fetch('/api/tipos/'+catKey+'?proyecto_id=' + pid);

    if(res.ok){

      const data=await res.json();

      window.catalogTypes=window.catalogTypes||{};

      window.catalogTypes[cacheKey]=data;

      return data;

    }

  }catch(_){}

  return (window.catalogTypes&&window.catalogTypes[cacheKey])||[];

}



function syncAddModal(){

  const t=$('eqTipo').value,sp=t==='SPLITTER';

  $('eqSplit').style.display=sp?'flex':'none';

  if(!$('eqRatio').options.length)$('eqRatio').replaceChildren(...SPLIT_MODELS.map(n=>v25eOpcion(n,`1:${n} · ${SPLIT_LOSS[n].toFixed(1)} dB`,n===8)));

  if(!$('eqEstado').options.length)$('eqEstado').replaceChildren(...ESTADOS.map(x=>v25eOpcion(x,x,false)));

  if(sp&&(!$('eqNombre').value||/^Splitter (AF|AC) 1:\d+$/.test($('eqNombre').value)))$('eqNombre').value=splitName($('eqClase').value,$('eqRatio').value);



  const catKey=t==='SWITCH'?'switches':t.toLowerCase();

  cargarCatalogoParaTipo(catKey).then(list=>{

    const sel=$('eqCatalogoTipo');

    if(!sel)return;

    if(list&&list.length){

      if(t==='SPLITTER'){
        const salidas = item => {
          const p = item.propiedades || {};
          if (p.salidas) return Number(p.salidas);
          const rel = String(p.relacion_division || p.division || item.nombre_id || '');
          const m = rel.match(/(\d+)\s*[xX:]\s*(\d+)/);
          return m ? Number(m[2]) : 999;
        };
        const isAC = item => {
          const p = item.propiedades || {};
          const n = String(item.nombre_id || '').toUpperCase();
          if (n.endsWith('AF')) return false;
          if (n.endsWith('AC')) return true;
          return String(p.clase || '').toUpperCase() === 'AC' || p.cliente === true;
        };
        const afList = list.filter(x => !isAC(x)).sort((a,b) => salidas(a) - salidas(b) || String(a.nombre_id).localeCompare(String(b.nombre_id)));
        const acList = list.filter(isAC).sort((a,b) => salidas(a) - salidas(b) || String(a.nombre_id).localeCompare(String(b.nombre_id)));
        const optGroup = (label,grupo) => {
          const og=document.createElement('optgroup');og.label=label;
          grupo.forEach(item=>{
            const p=item.propiedades||{};
            const det=` (${p.relacion_division || p.division || '1x8'})`;
            og.appendChild(v25eOpcion(item.id,`${item.nombre_id || p.codigo || `Tipo #${item.id}`}${det}`,false));
          });
          return og;
        };
        const nodos=[v25eOpcion('',`-- Seleccionar plantilla de SPLITTER (${list.length}) --`,false)];
        if(afList.length)nodos.push(optGroup('SPLITTER AF · PRIMARIO',afList));
        if(acList.length)nodos.push(optGroup('SPLITTER AC · CLIENTES',acList));
        sel.replaceChildren(...nodos);
      } else {
        const nodos=[v25eOpcion('',`-- Seleccionar plantilla de ${t} (${list.length}) --`,false)];
        list.forEach(item=>{
          const p=item.propiedades||{};
          let det='';
          if(t==='OLT'){
            det=` (${p.puertos_pon||8} PON, ${p.puertos_sfp||2} SFP · ${p.tamano||1}U)`;
          } else if(t==='SWITCH'||t==='ODF'){
            det=` (${p.puertos||24}P · ${p.tamano||1}U)`;
          }
          nodos.push(v25eOpcion(item.id,`${item.nombre_id||p.codigo||`Tipo #${item.id}`}${det}`,false));
        });
        sel.replaceChildren(...nodos);
      }

      $('eqCatalogoGroup').style.display='block';

    } else {

      sel.replaceChildren(v25eOpcion('',`(No hay plantillas de ${t} en Tipos de Objetos)`,false));

      $('eqCatalogoGroup').style.display='block';

    }

  });

}

function handleSaveEquipment(e){

  e.preventDefault();

  const cabId=$('eqCab').value,cab=cabById(cabId),size=parseInt($('eqTamano').value);

  if(cabUsed(cabId)+size>cab.u){toast(`${cab.nombre} no tiene espacio: ${cab.u-cabUsed(cabId)}U libres y el equipo necesita ${size}U. Elige otro gabinete.`,'err');return;}

  const catTipoId = $('eqCatalogoTipo') && $('eqCatalogoTipo').value ? Number($('eqCatalogoTipo').value) : null;

  const tipo=$('eqTipo').value,ne={id:Date.now(),cabId,tipo,tipo_id:catTipoId,nombre:$('eqNombre').value,tamano:size,faceBExpanded:false,etiqueta:$('eqEtiqueta').value.trim(),estado:$('eqEstado').value};

  if(tipo==='SPLITTER'){ne.clase=$('eqClase').value;ne.ratio=parseInt($('eqRatio').value);ne.loss=null;ne.nota='';}

  equipmentData.push(ne);

  currentCabId=cabId;updateUI();closeModal();$('equipmentForm').reset();

}

/* ---- modales dinámicos ---- */

const closeDynModal=()=>{const m=$('dynModal');if(m)m.remove();};

function openDynModal(html){

  closeDynModal();

  const m=document.createElement('div');

  m.id='dynModal';

  m.className='ov';

  m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:510000 !important;display:flex;align-items:center;justify-content:center;';

  m.replaceChildren(crearFragmentoLegacy(html));

  const parent = document.getElementById('popModalV25Native') || document.body;

  parent.appendChild(m);

  if(typeof makeModalsDraggable === 'function') makeModalsDraggable();

  let mDown = false;

  const openTime = Date.now();

  m.addEventListener('mousedown', e => { mDown = (e.target === m); });

  m.addEventListener('click', e => {

    if (Date.now() - openTime < 350) return;

    if (e.target === m && mDown) closeDynModal();

    mDown = false;

  });

  return m;

}

function askConfirm(title,text,okLabel,cb){

  openDynModal(`<div class="modal" style="width:430px"><div class="sh">${escapeMatrixText(title)}</div><div style="padding:14px;font-size:11.5px;line-height:1.6">${text}</div><div class="ft"><button class="btn" id="dmNo">CANCELAR</button><button class="btn red" id="dmOk">${okLabel}</button></div></div>`);

  $('dmNo').onclick=closeDynModal;$('dmOk').onclick=()=>{closeDynModal();cb();};

}

function askSelect(title,label,opts,noteFn,okLabel,cb){

  openDynModal(`<div class="modal" style="width:450px"><div class="sh">${escapeMatrixText(title)}</div><div style="padding:14px;font-size:11.5px;display:flex;flex-direction:column;gap:8px"><label><b>${label}</b></label><select id="dmSel" style="border:1px solid #000;padding:7px">${opts.map(o=>`<option value="${o.v}">${escapeMatrixText(o.t)}</option>`).join('')}</select><div id="dmNote" style="min-height:30px;font-size:10.5px;line-height:1.5"></div></div><div class="ft"><button class="btn" id="dmNo">CANCELAR</button><button class="btn dark" id="dmOk">${okLabel}</button></div></div>`);

  const upd=()=>{const n=$('dmNote');if(n)n.textContent=noteFn?String(noteFn($('dmSel').value)??''):'';};$('dmSel').onchange=upd;upd();

  $('dmNo').onclick=closeDynModal;$('dmOk').onclick=()=>{const v=$('dmSel').value;closeDynModal();cb(v);};

}

/* ---- potencia de salida por puerto (PON / SFP) ---- */

function powerPorts(eq){

  const o=[];

  if(eq.tipo==='OLT'){

    const nPon=Math.max(1,Number(eq.pon)||8),nSfp=Number.isFinite(Number(eq.sfp))?Number(eq.sfp):2;

    for(let i=1;i<=nPon;i++)o.push(mkEp(eq.id,'OLT',`PON ${i}`));

    for(let i=1;i<=nSfp;i++)o.push(mkEp(eq.id,'OLT',`SFP+ ${i}`));

  }

  else if(eq.tipo==='SWITCH'){for(let i=1;i<=4;i++)o.push(mkEp(eq.id,'SWITCH',`SFP+ ${i}`));}

  return o;

}

function openEditModal(id){

  const eq=eqById(id);if(!eq)return;

  // Si el elemento es un SPLITTER, abrir el inspector oficial idéntico al de Caja NAP
  if(eq.tipo==='SPLITTER'){
    const inspector = window.FTTHSplitterInspector || (window.parent && window.parent.FTTHSplitterInspector);
    if(inspector && typeof inspector.abrir === 'function'){
      const aid = (typeof currentArmarioId !== 'undefined' && currentArmarioId) ? currentArmarioId : (window.currentArmarioId || getStorageArmarioId());
      inspector.abrir(eq.id, { elemId: aid, onUpdated: () => { if(typeof renderDyn==='function') renderDyn(); } });
      return;
    }
  }

  const esc=escapeMatrixText;

  const ports=powerPorts(eq);

  const sp=eq.tipo==='SPLITTER';

  const isOlt=eq.tipo==='OLT';

  const splitHtml=sp?`<div class="ed-sec"><b>Splitter</b>

    <div><label>Clase</label><select id="edClase">${Object.entries(SPLIT_CLASS).map(([k,v])=>`<option value="${k}" ${eq.clase===k?'selected':''}>${v}</option>`).join('')}</select></div>

    <div><label>Modelo (balanceado)</label><select id="edRatio">${SPLIT_MODELS.map(n=>`<option value="${n}" ${eq.ratio===n?'selected':''}>1:${n} · ${SPLIT_LOSS[n].toFixed(1)} dB predefinidos</option>`).join('')}</select></div>

    <div><label>Atenuación / pérdida (dB) <small id="edLossHint"></small></label><div style="display:flex;gap:6px"><input id="edLoss" type="number" step="0.1" min="0" max="40" value="${splitLoss(eq.id)}" style="flex:1"><button type="button" class="btn sm" id="edLossReset">RESTAURAR</button></div></div>

    <div><label>Nota / observaciones</label><textarea id="edNota" rows="2" style="border:1px solid #000;padding:6px;font:inherit">${esc(eq.nota||'')}</textarea></div></div>`:'';

  const oltHtml=isOlt?`<div class="ed-sec"><b>Plantilla / Tipo de OLT</b>

    <div><label>Tipo de OLT (Tipos de Objetos)</label>

      <select id="edOltTipo" style="width:100%;border:1px solid #000;padding:6px;font-size:11px;">

        <option value="">(Cargando tipos de OLT...)</option>

      </select>

    </div>

  </div>`:'';

  const hasPortsTab = ports.length > 0;

  const tabsNavHtml = hasPortsTab ? `

    <div class="ed-tabs" style="display:flex;background:#f8fafc;border-bottom:1px solid #e2e8f0;padding:0 12px;gap:6px;">

      <button type="button" id="edTabGenBtn" data-v25e-click="set-ed-tab" data-v25e-arg="gen" style="padding:9px 14px;border:none;background:transparent;border-bottom:3px solid #0284c7;color:#0284c7;font-weight:700;font-size:12px;cursor:pointer;">⚙️ Propiedades Generales</button>

      <button type="button" id="edTabPortsBtn" data-v25e-click="set-ed-tab" data-v25e-arg="ports" style="padding:9px 14px;border:none;background:transparent;border-bottom:3px solid transparent;color:#64748b;font-weight:600;font-size:12px;cursor:pointer;">🔌 Puertos y Potencias (${ports.length})</button>

    </div>` : '';



  const pwHtml=ports.length?`<div class="ed-sec" style="border-top:none;padding-top:0"><b style="font-size:12px;">Potencia de salida (dBm)</b><small style="color:#64748b;font-size:10.5px;">TX con la que cada puerto inicia una trazabilidad (−40 a +10 dBm).</small><div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">${ports.map(ep=>`<label class="pwr-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;"><b>${esc(ep.port)}</b><span style="font-size:11px;color:#64748b;">${portInfo(ep).kind==='PON'?'PON · acceso':'SFP · enlace'}</span><div style="display:flex;align-items:center;gap:4px;"><input type="number" step="0.1" min="-40" max="10" data-k="${ep.key}" value="${getTx(ep)}" style="width:65px;padding:3px 5px;font-size:11px;text-align:right;border:1px solid #cbd5e1;border-radius:3px;"><i style="font-size:10px;color:#64748b;">dBm</i></div></label>`).join('')}</div></div>`:'';



  openDynModal(`<div class="modal" style="width:480px;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 12px 28px rgba(0,0,0,0.25);border-radius:8px;overflow:hidden;background:#fff;">

    <h2 style="margin:0;padding:12px 16px;background:#1e293b;color:#fff;display:flex;justify-content:space-between;align-items:center;font-size:13.5px;">

      <span>✎ Editar · ${esc(eq.nombre)}</span>

      <span style="cursor:pointer;font-size:16px;line-height:1;opacity:0.8;" title="Cerrar" data-v25e-click="close-dyn-modal">✕</span>

    </h2>

    ${tabsNavHtml}

    <div class="bd" style="flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:12px;max-height:55vh;">

      <div id="edPaneGen" style="display:flex;flex-direction:column;gap:10px;">

        <div><label style="display:block;font-weight:600;font-size:11.5px;margin-bottom:3px;">Nombre</label><input id="edNombre" value="${esc(eq.nombre)}" style="width:100%;box-sizing:border-box;padding:6px;border:1px solid #cbd5e1;border-radius:4px;font-size:12px;"></div>

        <div>

          <label style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;font-weight:600;font-size:11.5px;">

            <span>Etiquetas / Tags</span>

            <button type="button" class="btn sm" id="edTagToggleNew" style="padding:2px 8px;font-size:10px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;">+ Nueva</button>

          </label>

          <div id="edTagBadges" style="display:flex;flex-wrap:wrap;gap:4px;min-height:22px;margin-bottom:6px;align-items:center;"></div>

          <div style="display:flex;gap:6px;align-items:center;">

            <select id="edTagSelect" style="flex:1;padding:5px 8px;font-size:11px;border:1px solid #cbd5e1;border-radius:4px;background:#fff;">

              <option value="">-- Seleccionar etiqueta existente --</option>

            </select>

            <button type="button" class="btn sm" id="edTagAddBtn" style="padding:5px 10px;font-size:11px;background:#0284c7;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;">Añadir</button>

          </div>

          <div id="edTagNewBox" style="display:none;margin-top:6px;padding:8px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:6px;">

            <div style="display:flex;gap:6px;align-items:center;">

              <input id="edTagNewName" placeholder="Nombre de etiqueta" style="flex:1;padding:5px 8px;font-size:11px;border:1px solid #cbd5e1;border-radius:4px;">

              <input id="edTagNewColor" type="color" value="#0ea5e9" style="width:32px;height:26px;border:none;cursor:pointer;background:none;">

              <button type="button" class="btn sm dark" id="edTagCreateBtn" style="padding:5px 10px;font-size:11px;background:#1e293b;color:#fff;border:none;border-radius:4px;cursor:pointer;">Crear</button>

            </div>

          </div>

        </div>

        <div><label style="display:block;font-weight:600;font-size:11.5px;margin-bottom:3px;">Estado</label><select id="edEstado" style="width:100%;box-sizing:border-box;padding:6px;border:1px solid #cbd5e1;border-radius:4px;font-size:12px;">${ESTADOS.map(x=>`<option ${eq.estado===x?'selected':''}>${x}</option>`).join('')}</select></div>

        ${oltHtml}${splitHtml}

      </div>

      ${hasPortsTab ? `<div id="edPanePorts" style="display:none;flex-direction:column;gap:10px;">${pwHtml}</div>` : ''}

    </div>

    <div class="ft" style="margin:0;padding:10px 16px;background:#f8fafc;border-top:1px solid #cbd5e1;display:flex;justify-content:flex-end;gap:8px;align-items:center;">

      <button class="btn" id="edNo" style="padding:6px 14px;border:1px solid #cbd5e1;background:#fff;border-radius:4px;cursor:pointer;">CANCELAR</button>

      <button class="btn dark" id="edOk" style="padding:6px 16px;background:#0284c7;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:700;">GUARDAR</button>

    </div>

  </div>`);



  window._setEdTab = function(tab){

    const pGen = $('edPaneGen');

    const pPorts = $('edPanePorts');

    const bGen = $('edTabGenBtn');

    const bPorts = $('edTabPortsBtn');

    if(!pGen || !pPorts) return;

    if(tab === 'ports'){

      pGen.style.display = 'none';

      pPorts.style.display = 'flex';

      if(bGen){ bGen.style.borderBottomColor = 'transparent'; bGen.style.color = '#64748b'; bGen.style.fontWeight = '600'; }

      if(bPorts){ bPorts.style.borderBottomColor = '#0284c7'; bPorts.style.color = '#0284c7'; bPorts.style.fontWeight = '700'; }

    } else {

      pGen.style.display = 'flex';

      pPorts.style.display = 'none';

      if(bGen){ bGen.style.borderBottomColor = '#0284c7'; bGen.style.color = '#0284c7'; bGen.style.fontWeight = '700'; }

      if(bPorts){ bPorts.style.borderBottomColor = 'transparent'; bPorts.style.color = '#64748b'; bPorts.style.fontWeight = '600'; }

    }

  };

  if(isOlt){

    cargarCatalogoParaTipo('olt').then(list=>{

      const sel=$('edOltTipo');

      if(!sel)return;

      const curTipoId = eq.tipo_id || eq.mapoltTipoId;

      if(list&&list.length){

        sel.replaceChildren(...list.map(item=>{
          const p=item.propiedades||{};
          const det=` (${p.puertos_pon||8} PON, ${p.puertos_sfp!==undefined?p.puertos_sfp:2} SFP · ${p.tamano||1}U)`;
          return v25eOpcion(item.id,`${item.nombre_id||p.codigo||('Tipo #'+item.id)}${det}`,String(item.id)===String(curTipoId));
        }));
      } else {
        sel.replaceChildren(v25eOpcion('','(No hay plantillas de OLT en catálogo)',false));

      }

    });

  }

  if(sp){

    const hint=()=>{$('edLossHint').textContent=`(predefinido 1:${$('edRatio').value} = ${SPLIT_LOSS[$('edRatio').value].toFixed(1)} dB)`;};

    hint();$('edRatio').onchange=()=>{$('edLoss').value=SPLIT_LOSS[$('edRatio').value];hint();};

    $('edLossReset').onclick=()=>{$('edLoss').value=SPLIT_LOSS[$('edRatio').value];};

  }

  // Inicializar Tags y Badges para este equipo
  let currentModalTags = Array.isArray(eq.etiquetas) ? [...eq.etiquetas] : (eq.etiqueta ? [eq.etiqueta] : (eq.propiedades && Array.isArray(eq.propiedades.etiquetas) ? [...eq.propiedades.etiquetas] : (eq.propiedades && eq.propiedades.etiqueta ? [eq.propiedades.etiqueta] : [])));
  const eqGrupoTags = eq.tipo === 'OLT' ? 'olts' : eq.tipo === 'ODF' ? 'odfs' : eq.tipo === 'SWITCH' ? 'switches' : 'splitters';
  let availableTagsList = [];

  const getEffectiveProjectId = () => {
    return window.currentProjectId || (window.parent && window.parent.currentProjectId) || (typeof currentArmarioId !== 'undefined' && currentArmarioId ? 5 : 1);
  };

  function renderModalTagBadges(){
    const cont = $('edTagBadges');
    if(!cont) return;
    if(!currentModalTags.length){
      const vacio=document.createElement('span');vacio.style.cssText='font-size:11px;color:#94a3b8;font-style:italic;';vacio.textContent='(Sin etiquetas)';
      cont.replaceChildren(vacio);
      return;
    }
    cont.replaceChildren();
    currentModalTags.forEach((tagStr, idx) => {
      const match = availableTagsList.find(t => t.nombre.toLowerCase() === tagStr.toLowerCase());
      const col = match ? match.color : '#0284c7';
      const badge=document.createElement('span');
      badge.style.cssText=`display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:12px;background:${col}22;color:${col};border:1px solid ${col}55;font-size:10.5px;font-weight:600;`;
      const txt=document.createElement('span');txt.textContent=tagStr;
      const x=document.createElement('span');x.style.cssText='cursor:pointer;font-weight:bold;margin-left:2px;';x.setAttribute('data-v25e-click','remove-modal-tag');x.setAttribute('data-v25e-arg',String(idx));x.textContent='×';
      badge.append(txt,x);cont.appendChild(badge);
    });
  }

  window._removeModalTag = function(idx){
    currentModalTags.splice(idx, 1);
    renderModalTagBadges();
  };

  const pid = getEffectiveProjectId();
  fetch(`/api/etiquetas?grupo=${eqGrupoTags}&proyecto_id=${pid}`).then(r => r.json()).then(data => {
    availableTagsList = Array.isArray(data) ? data : [];
    const sel = $('edTagSelect');
    if(sel){
      const opciones=[v25eOpcion('','-- Seleccionar etiqueta existente --',false)];
      availableTagsList.forEach(t=>{const op=v25eOpcion(t.nombre,t.nombre,false);op.setAttribute('data-color',t.color||'');opciones.push(op);});
      sel.replaceChildren(...opciones);
    }
    renderModalTagBadges();
  }).catch(() => { renderModalTagBadges(); });

  const btnToggleNew = $('edTagToggleNew');
  const boxNew = $('edTagNewBox');
  if(btnToggleNew && boxNew){
    btnToggleNew.onclick = (e) => {
      if(e) { e.preventDefault(); e.stopPropagation(); }
      boxNew.style.display = boxNew.style.display === 'none' ? 'block' : 'none';
      if(boxNew.style.display === 'block'){
        const inp = $('edTagNewName');
        if(inp) inp.focus();
      }
    };
  }

  const btnAdd = $('edTagAddBtn');
  if(btnAdd){
    btnAdd.onclick = (e) => {
      if(e) { e.preventDefault(); e.stopPropagation(); }
      const sel = $('edTagSelect');
      if(!sel) return;
      const val = sel.value.trim();
      if(val && !currentModalTags.some(t => t.toLowerCase() === val.toLowerCase())){
        currentModalTags.push(val);
        renderModalTagBadges();
      }
    };
  }

  const btnCreate = $('edTagCreateBtn');
  if(btnCreate){
    btnCreate.onclick = async (e) => {
      if(e) { e.preventDefault(); e.stopPropagation(); }
      const nameInp = $('edTagNewName');
      const colorInp = $('edTagNewColor');
      if(!nameInp) return;
      const val = nameInp.value.trim();
      if(!val) return;
      const color = colorInp ? colorInp.value : '#0ea5e9';
      try{
        const r = await fetch('/api/etiquetas', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ nombre: val, color: color, grupo: eqGrupoTags, proyecto_id: getEffectiveProjectId() })
        });
        const created = await r.json().catch(()=>({}));
        availableTagsList.push({ nombre: val, color: color });

        // Registrar en mapas de color global para que se pinte de inmediato en el lienzo
        if(window._mapaColoresEtiquetas) window._mapaColoresEtiquetas.set(val.toLowerCase(), color);
        if(window.parent && window.parent._mapaColoresEtiquetas) window.parent._mapaColoresEtiquetas.set(val.toLowerCase(), color);

        const sel = $('edTagSelect');
        if(sel){
          const op=v25eOpcion(val,val,true);op.setAttribute('data-color',color);sel.appendChild(op);
        }
        if(!currentModalTags.some(t => t.toLowerCase() === val.toLowerCase())){
          currentModalTags.push(val);
        }
        nameInp.value = '';
        if(boxNew) boxNew.style.display = 'none';
        renderModalTagBadges();
      }catch(err){ console.warn('Error al crear etiqueta:', err); }
    };
  }

  $('edNo').onclick = closeDynModal;
  $('edOk').onclick = async () => {
    const nombre = $('edNombre').value.trim();
    if(!nombre){ toast('El nombre no puede estar vacío.', 'err'); return; }
    if(sp){
      const ratio = parseInt($('edRatio').value), clase = $('edClase').value, loss = parseFloat($('edLoss').value);
      if(isNaN(loss) || loss < 0 || loss > 40){ toast('La atenuación debe estar entre 0 y 40 dB.', 'err'); return; }
      const maxOut = Math.max(0, ...connections.flatMap(c => [c.from, c.to]).filter(e => e.type === 'SPLITTER' && String(e.eqId) === String(eq.id) && /^OUT/.test(e.port)).map(e => +String(e.port).replace(/\D/g, '')));
      if(ratio < maxOut){ toast(`No puedes bajar a 1:${ratio}: la salida OUT ${maxOut} está conectada.`, 'err'); return; }
      const inC = connOf(mkEp(eq.id, 'SPLITTER', 'IN'));
      if(clase === 'AC' && inC){
        const o = inC.from.key === `${eq.id}|SPLITTER|-|IN` ? inC.to : inC.from;
        if(portInfo(o).kind === 'PON'){ toast('Un splitter con una PON conectada directo debe ser AF; desconecta la PON para cambiarlo a AC.', 'err'); return; }
      }
      eq.ratio = ratio; eq.clase = clase; eq.loss = Math.abs(loss - SPLIT_LOSS[ratio]) < 1e-9 ? null : loss; eq.nota = $('edNota').value.trim();
    }
    document.querySelectorAll('#dynModal input[data-k]').forEach(i => {
      const v = parseFloat(i.value);
      if(!isNaN(v) && v >= -40 && v <= 10) originTx[i.dataset.k] = v;
    });

    eq.nombre = nombre;
    eq.etiqueta = (currentModalTags && currentModalTags.length) ? currentModalTags[0] : '';
    eq.etiquetas = [...currentModalTags];
    eq.estado = $('edEstado').value;

    let nuevoTipoId = null;
    if(isOlt && $('edOltTipo') && $('edOltTipo').value){
      const elegido = Number($('edOltTipo').value);
      if(elegido && elegido !== Number(eq.tipo_id || eq.mapoltTipoId)){
        const popId = typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : (window.currentArmarioId || 130);
        if(popId){
          try{
            const r = await fetch(`/api/contenedores/${popId}/dispositivos/${eq.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tipo_id: elegido })
            });
            if(!r.ok){
              const d = await r.json().catch(() => ({}));
              toast(d.mensaje_es || d.detail || 'No se pudo cambiar el tipo de OLT.', 'err');
              return;
            }
          }catch(err){ toast('No se pudo cambiar el tipo de OLT: ' + err.message, 'err'); return; }
        }
        nuevoTipoId = elegido;
        eq.tipo_id = elegido;
        eq.mapoltTipoId = elegido;
        const list = (window.catalogTypes && window.catalogTypes['olt']) || [];
        const tObj = list.find(x => Number(x.id) === elegido);
        if(tObj){
          const p = tObj.propiedades || {};
          eq.tamano = Number(p.tamano || 1);
          eq.formato = p.formato || (eq.tamano > 1 ? 'modular' : 'compacto');
          eq.slots_detalle = p.slots_detalle || null;
          eq.slots = Number(p.slots) || (Array.isArray(p.slots_detalle) ? p.slots_detalle.length : 1);
          eq.pon = Number(p.puertos_pon) || (eq.slots_detalle ? eq.slots_detalle.reduce((a, b) => a + (Number(b.puertos) || 0), 0) : 8);
          eq.sfp = p.puertos_sfp !== undefined ? Number(p.puertos_sfp) : 2;
          eq.rj45 = p.puertos_rj45_datos !== undefined ? Number(p.puertos_rj45_datos) : 0;
          eq.mgmt = p.puerto_mgmt !== undefined ? Boolean(p.puerto_mgmt) : true;
          eq.console = p.puerto_console !== undefined ? Boolean(p.puerto_console) : true;
        }
      }
    }

    // Persistir nombre, etiquetas, estado en el backend (compatible con ventana modal o iframe)
    const popId = (typeof currentArmarioId !== 'undefined' && currentArmarioId) ? currentArmarioId : (typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : (window.currentArmarioId || 130));
    if(popId && eq.id){
      try{
        const fetchFn = (window.parent && window.parent.fetch) ? window.parent.fetch : fetch;
        await fetchFn(`/api/contenedores/${popId}/dispositivos/${eq.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: eq.nombre,
            etiqueta: eq.etiqueta,
            etiquetas: eq.etiquetas,
            estado: eq.estado
          })
        });

        // Invalidar cachés para que refresque inmediatamente
        if (window.armarioDataCache && typeof window.armarioDataCache.delete === 'function') {
          window.armarioDataCache.delete(String(popId));
        }
        if (window.parent && window.parent.armarioDataCache && typeof window.parent.armarioDataCache.delete === 'function') {
          window.parent.armarioDataCache.delete(String(popId));
        }
        if (window.nodeCache && typeof window.nodeCache.delete === 'function') {
          window.nodeCache.delete(Number(popId));
        }
      }catch(err){ console.warn('Error al persistir cambios del equipo:', err); }
    }

    closeDynModal();
    updateUI();
    toast(`${nombre} actualizado.`);
  };
}

const openPowerModal=openEditModal;

/* ---- gabinetes ---- */

function openCabModal(id){

  const ed=id?cabById(id):null,esc=escapeMatrixText;

  const m=openDynModal(`<div class="modal" style="width:450px"><h2><span>${ed?'Editar gabinete':'Nuevo gabinete'}</span><span style="cursor:pointer" data-v25e-click="close-dyn-modal">✕</span></h2><div class="bd">

    <div><label>Nombre</label><input id="cbNombre" value="${esc(ed?ed.nombre:'Gabinete '+(cabinets.length+1))}"></div>

    <div><label>Tipo de gabinete</label><select id="cbTipo">${CAB_CATALOG.map(t=>`<option value="${esc(t.tipo)}">${esc(t.tipo)}</option>`).join('')}<option value="__c">Personalizado…</option></select><input id="cbTipoC" placeholder="Nombre del tipo" style="display:none;margin-top:6px"></div>

    <div><label>Tamaño (U)</label><select id="cbU"></select><input id="cbUC" type="number" min="1" max="60" placeholder="Número de U" style="display:none;margin-top:6px"></div></div>

    <div class="ft"><button class="btn" id="cbNo">CANCELAR</button><button class="btn dark" id="cbOk">GUARDAR</button></div></div>`);

  const fill=()=>{const t=CAB_CATALOG.find(x=>x.tipo===$('cbTipo').value),sizes=t?t.sizes:[12];

    $('cbU').replaceChildren(...sizes.map(u=>v25eOpcion(u,`${u}U`,false)),v25eOpcion('__o','Otro tamaño…',false));

    $('cbTipoC').style.display=$('cbTipo').value==='__c'?'':'none';$('cbUC').style.display='none';};

  $('cbTipo').onchange=fill;fill();

  $('cbU').onchange=()=>{$('cbUC').style.display=$('cbU').value==='__o'?'':'none';};

  if(ed){const known=CAB_CATALOG.find(x=>x.tipo===ed.tipo);if(known){$('cbTipo').value=ed.tipo;fill();}else{$('cbTipo').value='__c';fill();$('cbTipoC').value=ed.tipo;}

    if([...$('cbU').options].some(o=>o.value===String(ed.u)))$('cbU').value=String(ed.u);else{$('cbU').value='__o';$('cbUC').style.display='';$('cbUC').value=ed.u;}}

  $('cbNo').onclick=closeDynModal;

  $('cbOk').onclick=()=>{

    const nombre=$('cbNombre').value.trim();if(!nombre){toast('Escribe un nombre para el gabinete.','err');return;}

    const tipo=$('cbTipo').value==='__c'?($('cbTipoC').value.trim()||'Gabinete'):$('cbTipo').value;

    const u=$('cbU').value==='__o'?parseInt($('cbUC').value):parseInt($('cbU').value);

    if(!(u>=1&&u<=60)){toast('Indica un tamaño válido en U (1–60).','err');return;}

    if(ed){if(u<cabUsed(ed.id)){toast(`${ed.nombre} tiene ${cabUsed(ed.id)}U instaladas; no puedes reducirlo a ${u}U.`,'err');return;}ed.nombre=nombre;ed.tipo=tipo;ed.u=u;}

    else{const nc={id:'g'+Date.now(),nombre,tipo,u};cabinets.push(nc);currentCabId=nc.id;}

    closeDynModal();updateUI();toast(ed?'Gabinete actualizado.':`Gabinete "${nombre}" creado (${u}U).`);

  };

}

function deleteCabinet(id){

  const cab=cabById(id);if(!cab)return;

  if(cabinets.length<=1){toast('Debe existir al menos un gabinete.','err');return;}

  const ne=eqsOf(id).length,nc=cables.filter(k=>k.cabId===id).length;

  if(ne||nc){toast(`No se puede eliminar ${cab.nombre}: tiene ${ne} equipo(s) y ${nc} cable(s). Muévelos primero (⇄).`,'err');return;}

  askConfirm('Eliminar gabinete',`¿Eliminar <b>${escapeMatrixText(cab.nombre)}</b>? Está vacío.`,'ELIMINAR',()=>{

    cabinets=cabinets.filter(c=>c.id!==id);if(currentCabId===id)currentCabId=cabinets[0].id;if(matrixCab===id)matrixCab='all';if(dynCab===id)dynCab='all';updateUI();toast('Gabinete eliminado.');});

}

/* ---- cables ---- */

function openCableModal(){

  const esc=escapeMatrixText;

  openDynModal(`<div class="modal" style="width:450px"><h2><span>Nuevo cable de entrada</span><span style="cursor:pointer" data-v25e-click="close-dyn-modal">✕</span></h2><div class="bd">

    <div><label>Nombre</label><input id="kNombre" value="Cable ${cables.length+1}"></div>

    <div><label>Número de hilos</label><select id="kHilos">${CABLE_SIZES.map(n=>`<option value="${n}" ${n===12?'selected':''}>${n} hilos</option>`).join('')}</select></div>

    <div><label>Gabinete al que llega</label><select id="kCab">${cabinets.map(c=>`<option value="${c.id}" ${c.id===(currentView==='tree'&&matrixCab!=='all'?matrixCab:currentCabId)?'selected':''}>${esc(c.nombre)}</option>`).join('')}</select></div></div>

    <div class="ft"><button class="btn" id="kNo">CANCELAR</button><button class="btn dark" id="kOk">CREAR CABLE</button></div></div>`);

  $('kNo').onclick=closeDynModal;

  $('kOk').onclick=()=>{const nombre=$('kNombre').value.trim();if(!nombre){toast('Escribe un nombre para el cable.','err');return;}

    if(cables.some(k=>k.nombre.toLowerCase()===nombre.toLowerCase())){toast('Ya existe un cable con ese nombre.','err');return;}

    const k={id:'K'+Date.now(),nombre,hilos:parseInt($('kHilos').value),cabId:$('kCab').value,sub:'Entrada'};

    cables.push(k);currentCabId=k.cabId;currentCableId=k.id;matrixOpenPanels.add('cable-'+k.id);closeDynModal();updateUI();toast(`Cable "${nombre}" creado (${k.hilos} hilos).`);};

}

function moveCable(id){

  const k=cableById(id);if(!k)return;

  const dests=cabinets.filter(c=>c.id!==k.cabId);if(!dests.length){toast('Crea otro gabinete para poder mover el cable.','err');return;}

  askSelect(`Mover ${k.nombre}`,'Gabinete destino',dests.map(c=>({v:c.id,t:c.nombre})),()=>`Las conexiones del cable se mantienen; las que lleguen a equipos de otro gabinete se verán como enlaces entre gabinetes.`,'MOVER',v=>{

    k.cabId=v;currentCabId=v;currentCableId=k.id;updateUI();toast(`${k.nombre} ahora entra a ${cabNameOf(v)}.`);});

}

function deleteCable(id){
  const k=cableById(id);if(!k)return;
  const n=cableUsedCount(k);
  const confirmMsg = n > 0
    ? `¿Eliminar <b>${escapeMatrixText(k.nombre)}</b> (${k.hilos} hilos)?<br><span style="color:#d97706;font-size:11px;">Se desconectará(n) automáticamente su(s) ${n} hilo(s) conectado(s).</span>`
    : `¿Eliminar <b>${escapeMatrixText(k.nombre)}</b> (${k.hilos} hilos)?`;

  askConfirm('Eliminar cable', confirmMsg, 'ELIMINAR', () => {
    const toRemove = connections.filter(c => (c.from.type === 'CABLE' && String(c.from.eqId) === String(k.id)) || (c.to.type === 'CABLE' && String(c.to.eqId) === String(k.id)));
    toRemove.forEach(c => removeConnection(c.id));
    cables = cables.filter(x => x.id !== id);
    delete dyn.layout[String(k.id)];
    updateUI();
    if (typeof triggerAutoSave === 'function') triggerAutoSave();
    toast('Cable eliminado.');
  });
}

/* ---- equipos: mover / eliminar ---- */

function attachedCables(eq){

  const out=new Map();

  connections.forEach(c=>{[[c.from,c.to],[c.to,c.from]].forEach(([a,b])=>{if(String(a.eqId)===String(eq.id)&&b.type==='CABLE'){const k=cableById(b.eqId);if(k)out.set(k.id,k);}});});

  return[...out.values()];

}

function cableOtherUsers(k,eq){

  const names=new Set();

  connections.forEach(c=>{[[c.from,c.to],[c.to,c.from]].forEach(([a,b])=>{if(a.type==='CABLE'&&String(a.eqId)===String(k.id)&&b.type!=='CABLE'&&String(b.eqId)!==String(eq.id)){const e=eqOf(b);if(e)names.add(e.nombre);}});});

  return[...names];

}

function moveEquipment(id){

  if(session){toast('Finaliza la trazabilidad en curso antes de mover equipos.','err');return;}

  const eq=equipmentData.find(e=>String(e.id)===String(id));if(!eq)return;

  const dests=cabinets.filter(c=>c.id!==eq.cabId);

  const cs=attachedCables(eq);

  const esc=escapeMatrixText;



  const cabEqs = equipmentData.filter(e => e.cabId === eq.cabId);

  const idxEnCab = cabEqs.indexOf(eq);



  let reorderHtml = `

    <div style="border-top:1px solid #ddd;padding-top:10px;margin-top:10px;">

      <label><b>Posición en el Rack 19" (${esc(cabNameOf(eq.cabId))})</b></label>

      <div style="display:flex;gap:8px;margin-top:6px;">

        <button type="button" class="btn sm" id="btnSubirRack" ${idxEnCab <= 0 ? 'disabled style="opacity:0.5"' : ''}>▲ Subir Posición</button>

        <button type="button" class="btn sm" id="btnBajarRack" ${idxEnCab >= cabEqs.length - 1 ? 'disabled style="opacity:0.5"' : ''}>▼ Bajar Posición</button>

      </div>

    </div>`;



  let destOptionsHtml = dests.length ? `

    <div>

      <label><b>Gabinete destino</b></label>

      <select id="dmSel" style="border:1px solid #000;padding:7px;width:100%;margin-top:4px;">

        ${dests.map(c=>`<option value="${c.id}">${esc(c.nombre)} · ${cabUsed(c.id)}/${c.u}U</option>`).join('')}

      </select>

      <div id="dmNote" style="min-height:24px;font-size:10.5px;line-height:1.4;margin-top:4px;color:#555;"></div>

    </div>` : `

    <div>

      <p style="font-size:11px;color:#666;line-height:1.5;">Actualmente hay un solo gabinete en este armario. Puedes reordenar este equipo en el rack o crear un nuevo gabinete.</p>

      <button type="button" class="btn sm dark" id="btnCrearGabMover" style="margin-top:6px;">+ Crear Gabinete y Mover</button>

    </div>`;



  openDynModal(`<div class="modal" style="width:460px">

    <div class="sh">Mover ${esc(eq.nombre)}</div>

    <div style="padding:14px;font-size:11.5px;display:flex;flex-direction:column;gap:10px;">

      ${destOptionsHtml}

      ${reorderHtml}

    </div>

    <div class="ft">

      <button class="btn" id="dmNo">CERRAR</button>

      ${dests.length ? `<button class="btn dark" id="dmOk">MOVER DE GABINETE</button>` : ''}

    </div>

  </div>`);



  $('dmNo').onclick = closeDynModal;



  const btnSubir = $('btnSubirRack');

  if(btnSubir){

    btnSubir.onclick = () => {

      const globalIdx = equipmentData.indexOf(eq);

      const prevEq = cabEqs[idxEnCab - 1];

      if(!prevEq) return;

      const prevGlobalIdx = equipmentData.indexOf(prevEq);

      equipmentData[globalIdx] = prevEq;

      equipmentData[prevGlobalIdx] = eq;

      closeDynModal();

      updateUI();

      if(typeof publicarLienzoSiCambio === 'function') publicarLienzoSiCambio(300);

      toast(`${eq.nombre} subió una posición en el rack.`);

    };

  }



  const btnBajar = $('btnBajarRack');

  if(btnBajar){

    btnBajar.onclick = () => {

      const globalIdx = equipmentData.indexOf(eq);

      const nextEq = cabEqs[idxEnCab + 1];

      if(!nextEq) return;

      const nextGlobalIdx = equipmentData.indexOf(nextEq);

      equipmentData[globalIdx] = nextEq;

      equipmentData[nextGlobalIdx] = eq;

      closeDynModal();

      updateUI();

      if(typeof publicarLienzoSiCambio === 'function') publicarLienzoSiCambio(300);

      toast(`${eq.nombre} bajó una posición en el rack.`);

    };

  }



  const btnCrearGab = $('btnCrearGabMover');

  if(btnCrearGab){

    btnCrearGab.onclick = () => {

      closeDynModal();

      openCabModal();

    };

  }



  if(dests.length && $('dmSel')){

    const upd = () => {

      const v = $('dmSel').value;

      const d = cabById(v), free = d.u - cabUsed(v), ex = eq.tamano - free;

      const moved = cs.filter(k=>k.cabId!==v&&!cableOtherUsers(k,eq).length);

      const stay = cs.filter(k=>k.cabId!==v&&cableOtherUsers(k,eq).length);

      const nota=$('dmNote');
      if(nota){
        const nodos=[];
        if(ex>0){
          const sp=document.createElement('span');sp.style.color='#b91c1c';
          const b=document.createElement('b');b.textContent='⚠ Sin espacio suficiente:';
          sp.append(b,document.createTextNode(` quedará excedido por ${ex}U; se coloca igual.`));
          nodos.push(sp,document.createElement('br'));
        }else{
          nodos.push(document.createTextNode(`Espacio libre en destino: ${free}U.`),document.createElement('br'));
        }
        if(moved.length){
          const b=document.createElement('b');b.textContent=moved.map(k=>k.nombre).join(', ');
          nodos.push(document.createTextNode('Se moverán también los cables: '),b,document.createTextNode('.'));
        }else{
          nodos.push(document.createTextNode('No hay cables que mover con este equipo.'));
        }
        if(stay.length){
          nodos.push(document.createElement('br'));
          const sp=document.createElement('span');sp.style.color='#92400e';
          const b=document.createElement('b');b.textContent='Cable compartido:';
          const det=stay.map(k=>`${k.nombre} (también conecta con ${cableOtherUsers(k,eq).join(', ')})`).join('; ');
          sp.append(b,document.createTextNode(` ${det} se queda en su gabinete; esos hilos pasan a ser enlaces entre gabinetes.`));
          nodos.push(sp);
        }
        nota.replaceChildren(...nodos);
      }

    };

    $('dmSel').onchange = upd;

    upd();



    const dmOk = $('dmOk');

    if(dmOk){

      dmOk.onclick = () => {

        const v = $('dmSel').value;

        const moved = cs.filter(k=>k.cabId!==v&&!cableOtherUsers(k,eq).length);

        eq.cabId = v;

        moved.forEach(k => { k.cabId = v; });

        currentCabId = v;

        if(matrixCab!=='all') matrixCab = v;

        if(moved.length) currentCableId = moved[0].id;

        closeDynModal();

        updateUI();

        const over = cabUsed(v) > cabById(v).u;

        toast(`${eq.nombre} movido a ${cabNameOf(v)}${moved.length?` junto con ${moved.length} cable(s)`:''}${over?` · ⚠ excede ${cabUsed(v)-cabById(v).u}U`:''}.`, over?'err':'ok');

      };

    }

  }

}

function deleteEquipment(id){
  if(session){toast('Finaliza la trazabilidad en curso antes de eliminar equipos.','err');return;}
  const eq=equipmentData.find(e=>String(e.id)===String(id));if(!eq)return;
  const n=connections.filter(c=>String(c.from.eqId)===String(eq.id)||String(c.to.eqId)===String(eq.id)).length;
  const confirmMsg = n > 0
    ? `¿Eliminar <b>${escapeMatrixText(eq.nombre)}</b>?<br><span style="color:#d97706;font-size:11px;">Se desconectará(n) automáticamente su(s) ${n} conexión(es) activa(s).</span>`
    : `¿Eliminar <b>${escapeMatrixText(eq.nombre)}</b> de ${escapeMatrixText(cabNameOf(eq.cabId))}?`;

  askConfirm('Eliminar equipo', confirmMsg, 'ELIMINAR', () => {
    const toRemove = connections.filter(c => String(c.from.eqId) === String(eq.id) || String(c.to.eqId) === String(eq.id));
    toRemove.forEach(c => removeConnection(c.id));
    equipmentData=equipmentData.filter(e=>String(e.id)!==String(eq.id));
    delete dyn.layout[String(eq.id)];
    matrixOpenPanels.delete(String(eq.id));
    updateUI();
    if(typeof triggerAutoSave === 'function') triggerAutoSave();
    if(typeof post === 'function') post('equipment-delete', { dispositivo_id: Number(eq.id), conexiones: listaDeConexiones() });
    toast(`Equipo "${eq.nombre}" eliminado.`);
  });
}

window.addEventListener('resize',redraw);

/* ===== PULSO DE LUZ ÚNICO (VER COMUNICACIÓN y linternas) =====

   Un pulso corto que SALE DEL ORIGEN de cada trazabilidad y recorre la cadena hasta el final (solo ida, sin regresar).

   Todas las cadenas salen a la vez y el ciclo se repite cada 1.5 s. Un solo requestAnimationFrame, solo mientras algo está encendido. */

const PULSE_SPEED=300,PULSE_GAP=1500,PULSE_LEN=26;   // px/s · ms · px

let commOn=false;const light={raf:0};

const partnerOfEp=ep=>ep.type==='ODF'?oppFace(ep):(ep.type==='SPLITTER'&&/^OUT/.test(String(ep.port))?mkEp(ep.eqId,'SPLITTER','IN'):null);

/* todos los tramos con señal, en orden de recorrido: {cid,src,dst,parent,root} (root = conexión de origen de la cadena) */

function pulseItems(){

  if(pulseItems.e===energy&&pulseItems.c)return pulseItems.c;

  const items=[],by=new Map();

  energy.forEach((en,cid)=>{const it={cid,src:en.start.key,dst:en.end.key,parent:null,root:cid,off:0,len:0};by.set(cid,it);items.push(it);});

  items.forEach(it=>{const c=connections.find(x=>x.id===it.cid);if(c&&!c.origin){const pr=partnerOfEp(EP.get(it.src)),pc=pr&&connOf(pr);if(pc&&by.has(pc.id))it.parent=pc.id;}});

  items.forEach(it=>{let r=it,g=0;while(r.parent!=null&&by.has(r.parent)&&g++<200)r=by.get(r.parent);it.root=r.cid;});

  pulseItems.e=energy;pulseItems.c=items;return items;

}

const lenOfEl=el=>{if(!el._len)el._len=el.getTotalLength();return el._len;};

function frameLight(t,items,sel){

  const els=new Map();document.querySelectorAll(sel).forEach(el=>{if(!el.closest('.hidden'))els.set(+el.dataset.cid,el);});

  if(!els.size)return;

  const by=new Map(items.map(i=>[i.cid,i]));

  items.forEach(i=>{const el=els.get(i.cid);i.len=el?lenOfEl(el):0;});

  const offOf=(i,g=0)=>{const pr=i.parent!=null&&by.get(i.parent);return pr&&g<200?offOf(pr,g+1)+pr.len:0;};

  let total=0;items.forEach(i=>{i.off=offOf(i);total=Math.max(total,i.off+i.len);});

  const v=PULSE_SPEED/1000,dur=total/v,tc=t%(dur+PULSE_GAP);

  items.forEach(i=>{const el=els.get(i.cid);if(!el)return;

    const s=v*tc-i.off,rev=el.dataset.rev==='1';let vis=false;

    if(tc<dur&&s>=0&&s<=i.len+PULSE_LEN){vis=true;el.style.strokeDashoffset=rev?(s-i.len):(PULSE_LEN-s);}

    el.style.visibility=vis?'visible':'hidden';});

}

function lightTick(t){

  if(!commOn){light.raf=0;return;}

  if(commOn)frameLight(t,pulseItems(),'path.sw');

  light.raf=requestAnimationFrame(lightTick);

}

const lightEnsure=()=>{if(commOn&&!light.raf)light.raf=requestAnimationFrame(lightTick);};

function buildPulse(){}   // (compatibilidad: ya no hace falta precalcular)

function renderCommLegend(){
  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);

  let w=$('commLegend');
  if(!commOn){
    if (islands && typeof islands.setCommData === 'function') {
      islands.setCommData({ commOn: false, rows: [] });
    }
    if (w) w.classList.add('hidden');
    return;
  }

  const roots=[...new Set(pulseItems().map(i=>i.root))],rows=roots.map(r=>chainDirection(r)).filter(Boolean);

  if (islands && typeof islands.setCommData === 'function') {
    islands.setCommData({
      commOn: true,
      rows: rows.map(d => ({
        kind: d.kind,
        txt: d.txt,
        origin: d.origin,
        end: d.end
      }))
    });
    if (w) w.classList.add('hidden');
    return;
  }

  if(!w){w=document.createElement('div');w.id='commLegend';document.body.appendChild(w);}
  w.classList.remove('hidden');
  const clH=document.createElement('div');clH.className='cl-h';clH.style.cssText='display:flex;align-items:center;justify-content:space-between;';
  const clTitle=document.createElement('span');clTitle.textContent='COMUNICACIÓN · sentido de cada trazabilidad';
  const clClose=document.createElement('button');clClose.type='button';clClose.setAttribute('data-v25e-click','toggle-comm');clClose.title='Cerrar leyenda';clClose.style.cssText='background:none;border:none;color:#fff;cursor:pointer;font-weight:800;font-size:11px;padding:0 4px;';clClose.textContent='✕';
  clH.append(clTitle,clClose);
  const nodos=[clH];
  if(rows.length){
    rows.forEach(d=>{
      const r=document.createElement('div');r.className='cl-r';
      const badge=document.createElement('span');badge.className=`dirbadge ${d.kind==='PON'?'pon':'dat'}`;badge.textContent=d.txt;
      const t=document.createElement('span');t.className='cl-t';t.textContent=`${d.origin} → ${d.end}`;
      r.append(badge,t);nodos.push(r);
    });
  }else{
    const r=document.createElement('div');r.className='cl-r';
    const t=document.createElement('span');t.className='cl-t';t.textContent='Sin trazabilidades con señal.';
    r.appendChild(t);nodos.push(r);
  }
  w.replaceChildren(...nodos);
}

function toggleComm(){

  commOn=!commOn;const b=$('animToggle');

  b.textContent=commOn?'VER COMUNICACIÓN ✓':'VER COMUNICACIÓN';b.classList.toggle('dark',commOn);

  renderCommLegend();redraw();lightEnsure();

}

function editOltSlot(eqId, slotIdx){

  const eq = equipmentData.find(e => Number(e.id) === Number(eqId));

  if(!eq) return;

  const slots = getOltSlots(eq);

  const s = slots[slotIdx] || { slot: slotIdx + 1, tarjeta: 'Tarjeta GPON', puertos: 16, indice: 1 };

  const sNum = s.slot !== undefined ? s.slot : (slotIdx + 1);

  const islands = (typeof window !== 'undefined' && window.ShadcnIslands)
    || (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands);

  if (islands && typeof islands.openSlotConfig === 'function') {
    islands.openSlotConfig({
      eqId,
      slotIdx,
      sNum,
      tarjeta: s.tarjeta || 'GTGH 16P',
      puertos: s.puertos !== undefined ? s.puertos : 16,
      potencia: s.potencia !== undefined ? s.potencia : 6,
      onSave: async (data) => {
        s.tarjeta = data.tarjeta;
        s.puertos = data.puertos;
        s.potencia = data.potencia;
        slots[slotIdx] = s;
        eq.slots_detalle = slots;

        let suma = 0;
        slots.forEach(x => { suma += (Number(x.puertos) || 0); });
        eq.pon = suma;

        if (window.parent && window.parent.fetch) {
          const popId = typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : null;
          if (popId && eq.id) {
            try {
              await window.parent.fetch(`/api/contenedores/${popId}/dispositivos/${eq.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slots_detalle: slots })
              });
            } catch (err) { console.warn('No se pudo sincronizar el slot con el backend:', err); }
          }
        }
        updateUI();
        toast(`Slot ${sNum} actualizado: ${s.tarjeta} (${s.puertos} PON)`);
      }
    });
    return;
  }

  const prevModal = $('editSlotModal');

  if(prevModal) prevModal.remove();



  const m = document.createElement('div');

  m.id = 'editSlotModal';

  m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:510000 !important;display:flex;align-items:center;justify-content:center;';

  const styleLabel='display:block;font-size:10px;font-weight:700;color:#555;margin-bottom:3px;';
  const styleInput='width:100%;border:1px solid #000;padding:5px 7px;font-size:11px;';
  m.appendChild(v25eEl('div',{style:'background:#fff;border:2px solid #000;box-shadow:8px 8px 0 rgba(0,0,0,0.4);width:320px;padding:16px;'},
    v25eEl('h3',{style:'font-size:13px;font-weight:700;margin-bottom:12px;border-bottom:1px solid #ddd;padding-bottom:6px;',text:`Editar Propiedades Slot ${sNum}`}),
    v25eEl('div',{style:'margin-bottom:10px;'},
      v25eEl('label',{style:styleLabel,text:'Tarjeta / Modelo:'}),
      v25eEl('input',{type:'text',id:'slotTarjetaInput',value:s.tarjeta || 'GTGH 16P',style:styleInput})
    ),
    v25eEl('div',{style:'margin-bottom:10px;'},
      v25eEl('label',{style:styleLabel,text:'Puertos PON del Slot:'}),
      v25eEl('input',{type:'number',id:'slotPuertosInput',value:s.puertos !== undefined ? s.puertos : 16,min:'0',max:'64',style:styleInput})
    ),
    v25eEl('div',{style:'margin-bottom:14px;'},
      v25eEl('label',{style:styleLabel,text:'Potencia TX estándar (dBm):'}),
      v25eEl('input',{type:'number',id:'slotPotenciaInput',step:'0.1',value:s.potencia !== undefined ? s.potencia : 6,style:styleInput})
    ),
    v25eEl('div',{style:'display:flex;gap:8px;justify-content:flex-end;'},
      v25eEl('button',{class:'btn sm','data-v25e-click':'remove-edit-slot-modal',text:'Cancelar'}),
      v25eEl('button',{class:'btn sm dark',id:'btnGuardarSlot',text:'Guardar Slot'})
    )
  ));

  const parentContainer = document.getElementById('popModalV25Native') || document.body;

  parentContainer.appendChild(m);



  $('btnGuardarSlot').onclick = async () => {

    const nuevaTarjeta = ($('slotTarjetaInput').value || '').trim() || 'Vacío';

    const nuevosPuertos = Math.max(0, parseInt($('slotPuertosInput').value, 10) || 0);

    const nuevaPotencia = parseFloat($('slotPotenciaInput').value) || 6;



    s.tarjeta = nuevaTarjeta;

    s.puertos = nuevosPuertos;

    s.potencia = nuevaPotencia;

    slots[slotIdx] = s;

    eq.slots_detalle = slots;



    // Recalcular el total de PON del equipo

    let suma = 0;

    slots.forEach(x => { suma += (Number(x.puertos) || 0); });

    eq.pon = suma;



    // Persistir si estamos bajo el puente MapOLT

    if(window.parent && window.parent.fetch){

      const popId = typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : null;

      if(popId && eq.id){

        try{

          await window.parent.fetch(`/api/contenedores/${popId}/dispositivos/${eq.id}`, {

            method: 'PATCH',

            headers: { 'Content-Type': 'application/json' },

            body: JSON.stringify({ slots_detalle: slots })

          });

        }catch(err){ console.warn('No se pudo sincronizar el slot con el backend:', err); }

      }

    }



    $('editSlotModal').remove();

    updateUI();

    toast(`Slot ${sNum} actualizado: ${nuevaTarjeta} (${nuevosPuertos} PON)`);

  };

}



['eqTipo','eqClase','eqRatio'].forEach(id=>$(id).addEventListener('change',()=>{if(id!=='eqTipo'&&$('eqTipo').value==='SPLITTER')$('eqNombre').value=splitName($('eqClase').value,$('eqRatio').value);syncAddModal();}));

window.onload=()=>{switchView('dyn');updateUI();};





// --- ADAPTADOR MAPOLT NATIVO ---

(function () {

  'use strict';

  var _mapaColoresEtiquetas = window._mapaColoresEtiquetas || (window.parent && window.parent._mapaColoresEtiquetas) || (window._mapaColoresEtiquetas = new Map());



  function post(type, payload, requestId) {

    if (typeof window.__v25DespachadorNativo === 'function') {

      window.__v25DespachadorNativo(type, payload, requestId);

    }

  }



  function portLabel(port) {

    return String(port.etiqueta || `${port.direccion || 'PORT'} ${port.puerto_no || port.numero || ''}`).trim();

  }



  function deviceType(device) {

    const type = String(device.tipo || device.clase || '').toLowerCase();

    if (type === 'switches' || type === 'switch') return 'SWITCH';

    if (type === 'olt') return 'OLT';

    if (type === 'odf') return 'ODF';

    return 'SPLITTER';

  }



  /* ── Traducción extremo del HTML v25 → IDs reales de Map OLT ───────────────

     El HTML v25 vuelve a crear sus extremos con `mkEp(...)` cada vez que se

     redibuja (y lo hace SIN el `extra` que traía el puente). Por eso los IDs no

     se pueden leer de `ep.extra`: se resuelven aquí, contra los puertos y los

     hilos que devolvió el servidor, usando la etiqueta que pinta el v25

     («PON 1», «SFP+ 1», «OUT 2», «Hilo 7», «ODF 3 cara A»…).

     Sin esto, el POST viajaba con `from/to` vacíos y el backend guardaba 0.  */

  function normalizar(texto) {

    return String(texto == null ? '' : texto)

      .trim().toUpperCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');

  }



  function digitoNumero(texto) {

    const digitos = String(texto == null ? '' : texto).replace(/\D+/g, '');

    return digitos ? Number(digitos) : 0;

  }



  let puertosPorEquipo = new Map();   // equipoId -> [puerto, ...] en orden de creación

  let fibrasPorCable = new Map();     // cableId -> [{ n, fibraId, extremo }, ...]

  let etiquetasPorEquipo = new Map(); // equipoId -> Map(etiqueta normalizada -> puertoId)

  let tiposPorId = new Map();         // tipo_id -> tipo del catálogo (con sus propiedades)



  function construirIndices(ports, fibers) {

    puertosPorEquipo = new Map();

    ports.forEach((port) => {

      const equipoId = Number(port.dispositivo_id);

      if (!equipoId) return;

      if (!puertosPorEquipo.has(equipoId)) puertosPorEquipo.set(equipoId, []);

      puertosPorEquipo.get(equipoId).push(port);

    });

    puertosPorEquipo.forEach((lista) => lista.sort(

      (a, b) => (Number(a.id) || 0) - (Number(b.id) || 0),

    ));



    fibrasPorCable = new Map();

    fibers.forEach((fiber) => {

      const cableId = Number(fiber.cable_id);

      const fibraId = Number(fiber.fibra_id);

      if (!cableId || !fibraId) return;

      if (!fibrasPorCable.has(cableId)) fibrasPorCable.set(cableId, []);

      const lista = fibrasPorCable.get(cableId);

      lista.push({

        n: Number(fiber.hilo_global_no || fiber.global || lista.length + 1),

        fibraId,

        extremo: fiber.extremo || null,

      });

    });

  }



  /** Puerto real que corresponde a la etiqueta que pinta el HTML v25. */

  function puertoIdDe(ep) {

    const lista = puertosPorEquipo.get(Number(ep.eqId)) || [];

    if (!lista.length) return null;

    const tipo = String(ep.type || '').toUpperCase();

    const texto = normalizar(ep.port);

    // Primero, el mapa exacto que se armó con las etiquetas del propio equipo

    // (sirve para cualquier preset: 4 PON, 16 PON, 48 puertos de ODF…).

    const mapa = etiquetasPorEquipo.get(Number(ep.eqId));

    const delMapa = mapa && mapa.get(String(texto));

    if (delMapa) return delMapa;

    const porNumero = (n) => lista.find((p) => Number(p.puerto_no) === Number(n));

    const porIndice = (n) => (n >= 1 && n <= lista.length ? lista[n - 1] : null);

    const idDe = (fila) => (fila ? Number(fila.id) : null);

    let m = null;



    if (tipo === 'SPLITTER') {

      if (texto === 'IN') {

        return idDe(lista.find((p) => normalizar(p.direccion) === 'IN') || porIndice(1));

      }

      m = /^OUT (\d+)$/.exec(texto);

      if (m) {

        const n = Number(m[1]);

        return idDe(lista.find(

          (p) => normalizar(p.direccion) === 'OUT' && Number(p.puerto_no) === n,

        ) || porIndice(n));

      }

    }



    if (tipo === 'ODF') {

      m = /^(?:BIDI|ODF|PUERTO)? ?(\d+)$/.exec(texto);

      if (m) return idDe(porNumero(Number(m[1])) || porIndice(Number(m[1])));

    }



    if (tipo === 'OLT') {

      const p = propsDe(device) || {};

      const pon = Number(p.puertos_pon) || 8;

      const sfp = p.puertos_sfp !== undefined ? Number(p.puertos_sfp) : 2;

      m = /^PON (\d+)$/.exec(texto);

      if (m) return idDe(porIndice(Number(m[1])) || porNumero(Number(m[1])));

      m = /^SFP\+? (\d+)$/.exec(texto);

      if (m) return idDe(porIndice(pon + Number(m[1])));

      m = /^RJ45 (\d+)$/.exec(texto);

      if (m) return idDe(porIndice(pon + sfp + Number(m[1])));

      if (texto === 'RJ45 MGMT' || texto === 'MGMT') {

        const found = lista.find(p => normalizar(p.etiqueta).includes('MGMT'));

        if (found) return Number(found.id);

      }

      if (texto === 'RJ45 CONSOLE' || texto === 'CONSOLE') {

        const found = lista.find(p => normalizar(p.etiqueta).includes('CONSOLE'));

        if (found) return Number(found.id);

      }

    }



    if (tipo === 'SWITCH') {

      m = /^SFP\+? (\d+)$/.exec(texto);

      if (m) return idDe(porIndice(Number(m[1])));

      m = /^RJ45 (\d+)$/.exec(texto);

      if (m) return idDe(porIndice(4 + Number(m[1])));

    }



    // Etiquetas del DTO (OUT-3, BIDI-7, IN-1…) y último recurso por número.

    const exacto = lista.find((p) => normalizar(p.etiqueta) === texto

      || normalizar(`${p.direccion} ${p.puerto_no}`) === texto);

    if (exacto) return Number(exacto.id);

    m = /^(\w+) (\d+)$/.exec(texto);

    if (m && normalizar(lista[0].direccion) === m[1]) return idDe(porNumero(Number(m[2])));

    const n = digitoNumero(texto);

    return idDe((n && porNumero(n)) || null);

  }



  /** Hilo de cable real que corresponde a «Hilo N» del HTML v25. */

  function fibraDe(ep) {

    const lista = fibrasPorCable.get(Number(ep.eqId)) || [];

    if (!lista.length) return null;

    const n = digitoNumero(ep.port);

    if (!n) return null;

    return lista.find((fila) => fila.n === n) || lista[n - 1] || null;

  }



  /** Completa el `extra` del extremo con los IDs reales de Map OLT. */

  function enriquecer(ep) {

    if (!ep) return {};

    const extra = ep.extra || (ep.extra = {});

    if (String(ep.type || '').toUpperCase() === 'CABLE') {

      if (!extra.mapoltFibraId) {

        const fibra = fibraDe(ep);

        if (fibra) {

          extra.mapoltFibraId = fibra.fibraId;

          extra.mapoltExtremo = fibra.extremo;

        }

      }

    } else if (!extra.mapoltPortId) {

      const puertoId = puertoIdDe(ep);

      if (puertoId) extra.mapoltPortId = puertoId;

    }

    return extra;

  }



  /** Extremo tal como lo espera el backend: IDs reales + identidad legible. */

  function extremoParaGuardar(ep) {

    if (!ep) return {};

    const { mapoltPort, ...resto } = enriquecer(ep);

    return {

      ...resto,

      eqId: Number(ep.eqId),

      type: String(ep.type || '').toUpperCase(),

      port: ep.port,

      face: ep.face == null ? null : ep.face,

    };

  }



  /** Etiqueta con la que el HTML v25 pinta el puerto (la que usa su validador).

      Las cantidades salen del TIPO real del equipo (props), no de la plantilla fija. */

  function etiquetaUiDePuerto(device, port, indice, props) {

    const tipo = deviceType(device);

    const p = props || {};

    if (tipo === 'ODF') {

      return Number(port.puerto_no) || Number(String(port.etiqueta).replace(/\D/g, '')) || indice;

    }

    if (tipo === 'SPLITTER') {

      return normalizar(port.direccion) === 'IN'

        ? 'IN'

        : `OUT ${Number(port.puerto_no) || indice}`;

    }

    if (tipo === 'OLT') {

      // Orden real del backend: PON → SFP → RJ45 → MGMT → CONSOLE.

      const pon = Number(p.puertos_pon) || 8;

      const sfp = p.puertos_sfp !== undefined ? Number(p.puertos_sfp) : 2;

      const rj45 = p.puertos_rj45_datos !== undefined ? Number(p.puertos_rj45_datos) : 1;

      if (indice <= pon) return `PON ${indice}`;

      if (indice <= pon + sfp) return `SFP+ ${indice - pon}`;

      if (indice <= pon + sfp + rj45) return `RJ45 ${indice - pon - sfp}`;

      if (indice === pon + sfp + rj45 + 1) return 'RJ45 MGMT';

      return 'RJ45 CONSOLE';

    }

    if (tipo === 'SWITCH') {

      return indice <= 4 ? `SFP+ ${indice}` : `RJ45 ${indice - 4}`;

    }

    return portLabel(port);

  }



  /** Rearma el historial del panel derecho (traces) desde lo guardado. */

  function reconstruirTrazas() {

    try {

      if (typeof traces === 'undefined' || typeof chainOf !== 'function') return;

      // Si hay una trazabilidad en curso no se toca el historial.

      if (typeof session !== 'undefined' && session) return;

      traces.length = 0;

      if (typeof traceSeq !== 'undefined') traceSeq = 0;

    } catch (error) {

      return;

    }

    const usadas = new Set();

    connections.forEach((conexion) => {

      if (!conexion.origin || usadas.has(conexion.id)) return;

      const alcanzables = chainOf(conexion.from);

      const ids = connections

        .filter((c) => alcanzables.has(c.from.key) || alcanzables.has(c.to.key))

        .map((c) => c.id)

        .sort((a, b) => a - b);

      if (!ids.length) return;

      ids.forEach((id) => usadas.add(id));

      const info = typeof portInfo === 'function' ? portInfo(conexion.from) : {};

      traces.push({

        id: traces.length + 1,

        origin: conexion.from,

        domain: info.domain || conexion.signal || null,

        copper: info.media === 'cobre',

        connIds: ids,

        ext: {},

        status: 'closed',

        created: new Date(),

        updated: new Date(),

      });

    });

    if (typeof traceSeq !== 'undefined') traceSeq = traces.length;

  }



  function applyMapOltData(data) {
    window._rawMapOltData = data;

    if (data.catalogTypes) {

      window.catalogTypes = data.catalogTypes;

      if (typeof window.syncAddModal === 'function') {

        try { window.syncAddModal(); } catch (_) {}

      }

    }

    if (Array.isArray(data.etiquetas_catalogo)) {
      window._catalogoEtiquetas = data.etiquetas_catalogo;
      if (window.parent) window.parent._catalogoEtiquetas = data.etiquetas_catalogo;
      const mapa = window._mapaColoresEtiquetas || (window.parent && window.parent._mapaColoresEtiquetas) || (window._mapaColoresEtiquetas = new Map());
      data.etiquetas_catalogo.forEach((it) => {
        if (it && it.nombre && it.color) {
          mapa.set(String(it.nombre).trim().toLowerCase(), it.color);
        }
      });
    }
    const devices = Array.isArray(data.dispositivos) ? data.dispositivos : [];

    const ports = Array.isArray(data.puertos) ? data.puertos : [];

    const fibers = Array.isArray(data.hilos) ? data.hilos : [];

    const byDevice = new Map();

    devices.forEach((device) => byDevice.set(Number(device.id), device));



    /* Catálogo indexado por tipo_id: cada equipo usa SUS propiedades. Antes se

       tomaba el primer tipo de la categoría y un ODF de 48P/2U salía con la

       plantilla de otro ODF (12 puertos y 1U). */

    tiposPorId = new Map();

    Object.values(data.catalogTypes || {}).forEach((lista) => {

      (Array.isArray(lista) ? lista : []).forEach((t) => {

        if (t && t.id) tiposPorId.set(Number(t.id), t);

      });

    });

    Object.values(data.catalogos || {}).forEach((t) => {

      if (t && t.id) tiposPorId.set(Number(t.id), t);

    });

    const propsDe = (device) => {

      const tipo = tiposPorId.get(Number(device && device.tipo_id));

      const pt = (tipo && tipo.propiedades) || (device && device.propiedades_tipo) || {};

      const pi = (device && device.propiedades) || {};

      return Object.assign({}, pt, pi);

    };



    cabinets = [{ id: 'mapolt', nombre: data.armario_nombre || (data.nodo && data.nodo.nombre) || 'Armario #61', tipo: 'Rack de piso 19"', u: Number((data.nodo && data.nodo.u) || 12) }];

    currentCabId = 'mapolt';

    cables = [];

    const cableMap = new Map();

    fibers.forEach((fiber) => {

      const id = Number(fiber.cable_id);

      if (!id) return;

      if (!cableMap.has(id)) {
        const tagsC = (fiber.cable_tipo && fiber.cable_tipo.etiquetas) || fiber.etiquetas || [];
        const tagC = (fiber.cable_tipo && fiber.cable_tipo.etiqueta) || fiber.etiqueta || (Array.isArray(tagsC) && tagsC[0]) || '';
        const tagsCol = (fiber.cable_tipo && fiber.cable_tipo.etiquetas_colores) || fiber.etiquetas_colores || {};
        cableMap.set(id, {
          id,
          nombre: fiber.cable || `Cable #${id}`,
          hilos: 0,
          cabId: 'mapolt',
          sub: (fiber.cable_tipo && fiber.cable_tipo.nombre) || '',
          etiquetas: Array.isArray(tagsC) ? [...tagsC] : (tagsC ? [tagsC] : []),
          etiqueta: tagC,
          etiquetas_colores: tagsCol,
          cable_tipo: fiber.cable_tipo,
          mapolt: true,
          fibras: []
        });
      }

      const cable = cableMap.get(id);

      cable.hilos += 1;

      cable.fibras.push(fiber);

    });

    cables = Array.from(cableMap.values());



    equipmentData = devices.map((device, index) => {

      const type = deviceType(device);

      const props = propsDe(device);

      const suyos = ports.filter((port) => Number(port.dispositivo_id) === Number(device.id));

      const outputCount = suyos.filter((port) => String(port.direccion).toUpperCase() === 'OUT').length;

      const division = device.division || props.relacion_division || props.division || '';

      const ratio = Number(String(division).split('x')[1]) || outputCount || 8;

      // Materialización visual: TODO sale del equipo real y de su tipo guardado.

      // Para el ODF manda lo MATERIALIZADO (`puertos_out`): si el tipo cambió

      // después de instalarlo, se sigue dibujando lo que existe en la base.

      const nPuertos = Number(device.puertos_out) || Number(props.puertos) || outputCount || 0;

      const bandejas = Number(props.bandejas) || 0;

      const porBandeja = Number(props.puertos_bandeja) || 0;

      const rawEtiquetas = Array.isArray(device.etiquetas) ? device.etiquetas :

        (device.propiedades && Array.isArray(device.propiedades.etiquetas) ? device.propiedades.etiquetas :

        (Array.isArray(props.etiquetas) ? props.etiquetas :

        (device.etiqueta ? [device.etiqueta] :

        (device.propiedades && device.propiedades.etiqueta ? [device.propiedades.etiqueta] : []))));

      const rawEtiqueta = device.etiqueta ||

        (device.propiedades && device.propiedades.etiqueta) ||

        (props && props.etiqueta) ||

        (rawEtiquetas.length ? rawEtiquetas[0] : '') ||

        device.nota || '';



      return {

        id: Number(device.id),

        tipo: type,

        nombre: device.serie || `${type} #${device.id}`,

        tamano: Number(props.tamano || (type === 'OLT' ? 2 : 1)),

        cabId: 'mapolt',

        faceBExpanded: type === 'ODF',

        etiqueta: rawEtiqueta,

        etiquetas: rawEtiquetas,

        propiedades: { ...props, ...(device.propiedades || {}) },

        estado: device.estado || 'Implementado',

        clase: String(props.clase || '').toUpperCase() === 'AC' || props.cliente === true ? 'AC' : 'AF',

        ratio,

        // Puertos que debe pintar cada familia (rack, papel y matriz los leen de aquí).

        puertos: type === 'ODF' ? (nPuertos || 12) : nPuertos,

        bandejas,

        puertosBandeja: porBandeja,

        marca: props.marca || '',

        modelo: props.modelo || '',

        formato: props.formato || (type === 'OLT' && Number(props.tamano) > 1 ? 'modular' : 'compacto'),

        slots: Number(props.slots) || (Array.isArray(props.slots_detalle) ? props.slots_detalle.length : 1),

        slots_detalle: props.slots_detalle || null,

        mgmt: props.puerto_mgmt !== undefined ? Boolean(props.puerto_mgmt) : true,

        console: props.puerto_console !== undefined ? Boolean(props.puerto_console) : true,

        pon: Number(props.puertos_pon) || Number(props.cantidad_puertos_pon) || (type === 'OLT' ? 8 : 0),

        sfp: props.puertos_sfp !== undefined ? Number(props.puertos_sfp) : (type === 'OLT' ? (props.uplink_sfp !== undefined ? Number(props.uplink_sfp) : 2) : 0),

        rj45: props.puertos_rj45_datos !== undefined ? Number(props.puertos_rj45_datos) : (type === 'OLT' ? (props.uplink_rj45 !== undefined ? Number(props.uplink_rj45) : 1) : 0),

        loss: device.atenuacion_db == null ? null : Number(device.atenuacion_db),

        mapolt: true,

        mapoltTipoId: device.tipo_id || null,

        index

      };

    });



    EP.clear();

    etiquetasPorEquipo = new Map();

    construirIndices(ports, fibers);

    const endpointForPort = new Map();

    const endpointForPortCara = new Map();

    ports.forEach((port) => {

      const device = byDevice.get(Number(port.dispositivo_id));

      if (!device) return;

      const type = deviceType(device);

      const listaEquipo = puertosPorEquipo.get(Number(device.id)) || [];

      const indice = listaEquipo.indexOf(port) + 1;

      const etiqueta = etiquetaUiDePuerto(device, port, indice || listaEquipo.length + 1, propsDe(device));

      if (!etiquetasPorEquipo.has(Number(device.id))) etiquetasPorEquipo.set(Number(device.id), new Map());

      etiquetasPorEquipo.get(Number(device.id)).set(normalizar(etiqueta), Number(port.id));

      const extra = { mapoltPortId: Number(port.id), mapoltPort: port };



      if (type === 'ODF') {

        const epA = mkEp(Number(device.id), 'ODF', etiqueta, 'A', extra);

        const epB = mkEp(Number(device.id), 'ODF', etiqueta, 'B', extra);

        endpointForPortCara.set(Number(port.id), { A: epA, B: epB });

        endpointForPort.set(Number(port.id), epA);

      } else {

        const ep = mkEp(Number(device.id), type, etiqueta, null, extra);

        endpointForPort.set(Number(port.id), ep);

      }

    });



    /** Cara correcta de un puerto: los cables SIEMPRE entran por la cara B del ODF. */

    const puertoDe = (puertoId, cara, forzarB) => {

      const caras = endpointForPortCara.get(Number(puertoId));

      if (!caras) return endpointForPort.get(Number(puertoId));

      return (forzarB || String(cara || '').toUpperCase() === 'B') ? caras.B : caras.A;

    };



    const endpointForFiber = new Map();

    fibers.forEach((fiber) => {

      const cable = cableMap.get(Number(fiber.cable_id));

      if (!cable) return;

      const index = Number(fiber.global || fiber.hilo_global_no || cable.fibras.indexOf(fiber) + 1);

      const endpoint = hiloEp({ id: cable.id, nombre: cable.nombre, hilos: cable.hilos }, index - 1);

      endpoint.extra.mapoltFibraId = Number(fiber.fibra_id);

      endpoint.extra.mapoltExtremo = fiber.extremo || null;

      endpointForFiber.set(Number(fiber.fibra_id), endpoint);

    });



    connections = [];

    connSeq = 0;

    (data.empalmes || []).forEach((empalme) => {

      const props = empalme.propiedades || {};

      let from;

      let to;

      const pOrigen = empalme.puerto_origen_id || props.puerto_origen_id || (empalme.fibra_a_id < 0 ? -empalme.fibra_a_id : null);

      if (pOrigen && empalme.puerto_id) {

        // Jumper puerto ↔ puerto: cara A para el equipo y la guardada para el ODF.

        from = puertoDe(pOrigen, props.fromFace || 'A');

        to = puertoDe(empalme.puerto_id, props.toFace || 'A');

      } else if (empalme.puerto_id) {

        // Conector puerto ↔ hilo: si el puerto es de un ODF, el cable va por cara B

        // (convención del v25), aunque se hubiera guardado en la cara A.

        const fibra = endpointForFiber.get(Number(empalme.fibra_a_id));

        const puerto = puertoDe(empalme.puerto_id, null, true);

        const desdeFibra = props.desde_fibra !== false;

        from = desdeFibra ? fibra : puerto;

        to = desdeFibra ? puerto : fibra;

      } else {

        from = endpointForFiber.get(Number(empalme.fibra_a_id));

        to = endpointForFiber.get(Number(empalme.fibra_b_id));

      }

      if (!from || !to) return;

      connections.push({

        id: Number(empalme.id) || ++connSeq,

        from,

        to,

        origin: !!props.isOrigin,

        signal: props.signal || null,

        mapoltId: empalme.id,

      });

      connSeq = Math.max(connSeq, Number(empalme.id) || connSeq);

    });



    reconstruirTrazas();

    if (typeof dyn !== 'undefined') {

      dyn._wpFor = null;

      dyn._layFor = null;

      dyn._bdFor = null;

    }

    if (typeof loadWaypoints === 'function') loadWaypoints();

    if (typeof loadDynLayout === 'function') loadDynLayout();

    restaurarEstadoArmario();

    // Si este navegador no tenía nada guardado, se recupera la disposición que

    // quedó en el servidor (así «salir y entrar» no reinicia el diagrama).

    const propsNodo = (data.nodo && data.nodo.propiedades_instancia) || {};

    aplicarLienzoServidor(propsNodo.diagrama_lienzo || data.diagrama_lienzo || null);

    updateUI();
    if (typeof switchView === 'function') {
      setTimeout(() => switchView('dyn'), 40);
      setTimeout(() => { if (typeof redraw === 'function') redraw(); }, 90);
    }
    ensureSaveButton();

  }



  function notifyEquipment(payload) {

    post('equipment-add', payload);

  }



  /** Lienzo del panel dinámico tal como está ahora (para guardarlo con el armario). */

  function lienzoActual() {

    if (typeof dyn === 'undefined') return null;

    return {

      vista: 'v25',

      layout: dyn.layout || {},

      waypoints: dyn.waypoints || {},

      bandejas: (dyn.bandejasCerradas && typeof dyn.bandejasCerradas.forEach === 'function')

        ? Array.from(dyn.bandejasCerradas) : [],

      scale: dyn.scale || 1,

      guardado: new Date().toISOString(),

    };

  }



  /** Si el navegador no tiene nada guardado, se adopta lo que dejó el servidor. */

  function aplicarLienzoServidor(lienzo) {

    if (!lienzo || typeof lienzo !== 'object' || typeof dyn === 'undefined') return false;

    if (lienzo.vista && lienzo.vista !== 'v25') return false;

    let aplicado = false;

    if (lienzo.layout && Object.keys(lienzo.layout).length

        && Object.keys(dyn.layout || {}).length === 0) {

      dyn.layout = JSON.parse(JSON.stringify(lienzo.layout));

      dyn.hasSavedLayout = true;

      aplicado = true;

    }

    if (lienzo.waypoints && Object.keys(lienzo.waypoints).length

        && Object.keys(dyn.waypoints || {}).length === 0) {

      dyn.waypoints = JSON.parse(JSON.stringify(lienzo.waypoints));

      aplicado = true;

    }

    // Bandejas plegadas del ODF: se recuperan igual que el resto del lienzo.

    if (Array.isArray(lienzo.bandejas) && lienzo.bandejas.length

        && !(dyn.bandejasCerradas && dyn.bandejasCerradas.size)) {

      dyn.bandejasCerradas = new Set(lienzo.bandejas);

      if (typeof saveBandejas === 'function') saveBandejas();

      aplicado = true;

    }

    const escala = Number(lienzo.scale);

    if (escala) dyn.scale = Math.min(2.5, Math.max(0.25, escala));

    if (aplicado) {

      if (typeof saveDynLayout === 'function') saveDynLayout();

      if (typeof saveWaypoints === 'function') saveWaypoints();

      if (typeof saveDynView === 'function') saveDynView();

      guardarEstadoArmario();

    }

    return aplicado;

  }



  /* El lienzo también viaja al servidor cuando cambia (mover un nodo, mover un

     punto de control o cambiar el zoom), sin re-sincronizar las conexiones. */

  let temporizadorLienzo = null;

  let firmaLienzo = '';

  function publicarLienzoSiCambio(retardo) {

    const lienzo = lienzoActual();

    if (!lienzo) return;

    const firma = JSON.stringify({ l: lienzo.layout, w: lienzo.waypoints, s: lienzo.scale, b: lienzo.bandejas });

    if (firma === firmaLienzo) return;

    clearTimeout(temporizadorLienzo);

    temporizadorLienzo = setTimeout(() => {

      const actual = lienzoActual();

      firmaLienzo = JSON.stringify({ l: actual.layout, w: actual.waypoints, s: actual.scale, b: actual.bandejas });

      post('save-lienzo', { lienzo: actual });

    }, retardo || 900);

  }



  /** Lista de conexiones en el formato que guarda el padre (se reutiliza al borrar). */

  function listaDeConexiones() {

    return connections.map((c) => {

      const from = extremoParaGuardar(c.from);

      const to = extremoParaGuardar(c.to);

      // Convención del v25: el cable siempre entra por la cara B del ODF.

      if (from.type === 'ODF' && to.type === 'CABLE') from.face = 'B';

      if (to.type === 'ODF' && from.type === 'CABLE') to.face = 'B';

      return {

        id: c.id,

        from,

        to,

        fromType: c.from && c.from.type,

        toType: c.to && c.to.type,

        fromFace: from.face,

        toFace: to.face,

        fromPort: c.from && c.from.port,

        toPort: c.to && c.to.port,

        fromEqId: c.from && c.from.eqId,

        toEqId: c.to && c.to.eqId,

        origin: !!c.origin,

        signal: c.signal || null,

      };

    });

  }



  function sendAllConnections(requestId) {
    const reqId = requestId || ('auto-' + Date.now());
    post('sync-connections', { conexiones: listaDeConexiones(), lienzo: lienzoActual() }, reqId);
  }

  let saveDebounceTimer = null;
  triggerAutoSave = function () {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(() => {
      sendAllConnections();
    }, 350);
  };

  let guardadoPendiente = null;

  function terminarGuardado(resultado, manual) {
    const pendiente = guardadoPendiente;
    const ok = !!(resultado && resultado.ok);
    if (manual) {
      guardadoPendiente = null;
      if (pendiente && pendiente.timer) clearTimeout(pendiente.timer);
    }
    const btn = document.getElementById('btnGuardarMapOlt');
    if (btn) {
      btn.disabled = false;
      v25eFijarBoton(btn,ok?'✓':'✗',ok?'GUARDADO':'NO GUARDADO');
      btn.style.background = ok ? '#059669' : '#dc2626';
      setTimeout(() => {
        v25eFijarBoton(btn,'💾','GUARDAR');
        btn.style.background = '#16a34a';
      }, 2600);
    }
    if (typeof window.toast === 'function' && manual) {
      if (ok) {
        window.toast(`✓ ${Number(resultado.guardadas) || 0} conexión(es) guardadas en Map OLT.`);
      } else {
        window.toast((resultado && resultado.error) || 'No se pudo guardar en Map OLT.', 'err');
      }
    }
  }

  window.handleSaveResult = function (requestId, resultado) {
    const manual = !!(guardadoPendiente && requestId && requestId === guardadoPendiente.requestId);
    terminarGuardado(resultado, manual);
  };

  function pedirGuardado(btn) {

    if (guardadoPendiente && guardadoPendiente.timer) clearTimeout(guardadoPendiente.timer);

    if (btn) {

      btn.disabled = true;

      v25eFijarBoton(btn,'⏳','Guardando...');

      btn.style.background = '#ca8a04';

    }

    const requestId = `save-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    guardadoPendiente = {

      requestId,

      btn: btn || document.getElementById('btnGuardarMapOlt'),

      timer: setTimeout(

        () => terminarGuardado({ ok: false, error: 'Map OLT no respondió al guardado.' }, true),

        15000,

      ),

    };

    sendAllConnections(requestId);

  }



  function ensureSaveButton() {

    if (document.getElementById('btnGuardarMapOlt')) return;

    const topBar = document.querySelector('.top');

    if (!topBar) return;



    const btn = document.createElement('button');

    btn.id = 'btnGuardarMapOlt';

    btn.className = 'btn dark';

    btn.style.cssText = 'background:#16a34a;border:1px solid #15803d;color:#fff;font-weight:700;display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin:7px 10px;padding:6px 14px;letter-spacing:0.04em;';

    v25eFijarBoton(btn,'💾','GUARDAR');

    btn.title = 'Guarda todas las conexiones y trazabilidad de este armario en Map OLT';



    btn.onclick = () => pedirGuardado(btn);



    const btnAddEq = topBar.querySelector('.btn.dark');

    if (btnAddEq) {

      topBar.insertBefore(btn, btnAddEq);

    } else {

      topBar.appendChild(btn);

    }

  }



  const originalSaveEquipment = window.handleSaveEquipment;

  window.handleSaveEquipment = function (event) {

    const type = String(document.getElementById('eqTipo').value || '').toUpperCase();

    const selCat = document.getElementById('eqCatalogoTipo');

    const tipoId = selCat && selCat.value ? Number(selCat.value) : null;

    const payload = {

      tipo: type,

      tipo_id: tipoId,

      nombre: document.getElementById('eqNombre').value.trim(),

      etiqueta: document.getElementById('eqEtiqueta').value.trim(),

      estado: document.getElementById('eqEstado').value,

      tamano: Number(document.getElementById('eqTamano').value || 1),

      clase: type === 'SPLITTER' ? document.getElementById('eqClase').value : null,

      ratio: type === 'SPLITTER' ? Number(document.getElementById('eqRatio').value) : null

    };

    notifyEquipment(payload);

    if (typeof originalSaveEquipment === 'function') originalSaveEquipment(event);

  };



  const originalTryConnect = window.tryConnect;

  window.tryConnect = function (from, to, asOrigin, options) {

    const result = originalTryConnect(from, to, asOrigin, options);

    if (result && result.ok) {

      triggerAutoSave();

    }

    return result;

  };



  const originalRemoveConn = window.removeConnection;

  window.removeConnection = function (id) {

    if (typeof originalRemoveConn === 'function') originalRemoveConn(id);

    triggerAutoSave();

  };



  /* ── Eliminar equipo / cable: el v25 solo borraba en MEMORIA ───────────────

     Por eso el elemento «volvía» al cerrar y abrir el diagrama. Aquí se manda

     al padre, que lo borra en el BACKEND y recarga los datos del nodo. */

  window.deleteEquipment = function (id) {

    if (typeof session !== 'undefined' && session) {

      toast('Finaliza la trazabilidad en curso antes de eliminar equipos.', 'err');

      return;

    }

    const eq = equipmentData.find((e) => String(e.id) === String(id));

    if (!eq) return;

    const n = connections.filter((c) => String(c.from.eqId) === String(eq.id)

      || String(c.to.eqId) === String(eq.id)).length;

    const confirmMsg = n > 0

      ? `¿Eliminar <b>${escapeMatrixText(eq.nombre)}</b>?<br><small style="color:#d97706;font-size:11px;">Se desconectará(n) automáticamente su(s) ${n} conexión(es) activa(s).</small>`

      : `¿Eliminar <b>${escapeMatrixText(eq.nombre)}</b> de ${escapeMatrixText(cabNameOf(eq.cabId))}?`;

    askConfirm('Eliminar equipo', confirmMsg, 'ELIMINAR', () => {

      // Desconectar automáticamente las conexiones asociadas al equipo

      const toRemove = connections.filter(c => String(c.from.eqId) === String(eq.id) || String(c.to.eqId) === String(eq.id));

      toRemove.forEach(c => removeConnection(c.id));

      equipmentData = equipmentData.filter((e) => String(e.id) !== String(eq.id));

      delete dyn.layout[String(eq.id)];

      matrixOpenPanels.delete(String(eq.id));

      updateUI();

      if (typeof triggerAutoSave === 'function') triggerAutoSave();

      post('equipment-delete', { dispositivo_id: Number(eq.id), conexiones: listaDeConexiones() });

      toast(`Equipo "${eq.nombre}" eliminado.`);

    });

  };



  window.deleteCable = function (id) {

    const k = cableById(id);

    if (!k) return;

    const n = cableUsedCount(k);

    const confirmMsg = n > 0

      ? `¿Quitar <b>${escapeMatrixText(k.nombre)}</b> (${k.hilos} hilos) de este armario?<br><small style="color:#d97706;font-size:11px;">Se desconectará(n) automáticamente su(s) ${n} hilo(s) conectado(s).</small>`

      : `¿Quitar <b>${escapeMatrixText(k.nombre)}</b> (${k.hilos} hilos) de este armario? El cable sigue existiendo en el mapa; solo se suelta de este nodo.`;

    askConfirm('Quitar cable del armario', confirmMsg, 'QUITAR', () => {

      // Desconectar automáticamente las conexiones asociadas a los hilos del cable

      const toRemove = connections.filter(c => String(c.from.eqId) === String(k.id) || String(c.to.eqId) === String(k.id));

      toRemove.forEach(c => removeConnection(c.id));

      cables = cables.filter((x) => x.id !== id);

      if (currentCableId === id) currentCableId = cables[0] ? cables[0].id : null;

      updateUI();

      if (typeof triggerAutoSave === 'function') triggerAutoSave();

      post('cable-delete', { cable_id: Number(k.id), conexiones: listaDeConexiones() });

      toast(`Cable "${k.nombre}" quitado del armario.`);

      });

  };



  window.openCableModal = async function () {
    const idsEnDiagrama = new Set(cables.map(c => Number(c.id)));
    const armarioId = Number(currentArmarioId || (window._rawMapOltData && window._rawMapOltData.armario_id) || 130);
    const porId = new Map();

    // 1. Revisar cables_divisibles del nodo (en memoria y fresco del servidor)
    const agregarDivisible = (c) => {
      const cid = Number(c.cable_id || c.id);
      if (!cid || idsEnDiagrama.has(cid)) return;
      porId.set(cid, {
        id: cid,
        nombre: c.nombre || `Cable #${cid}`,
        hilos: (c.fibras && c.fibras.length) || c.hilos || 2,
        accion: c.accion,
        extremo: c.extremo
      });
    };

    if (window._rawMapOltData && Array.isArray(window._rawMapOltData.cables_divisibles)) {
      window._rawMapOltData.cables_divisibles.forEach(agregarDivisible);
    }

    // 2. Consultar endpoint oficial del contenedor para obtener cables disponibles en tiempo real
    try {
      const res = await fetch(`/api/contenedores/${armarioId}/cables`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const lista = (data && Array.isArray(data.cables)) ? data.cables : [];
        lista.forEach(c => {
          const cid = Number(c.id);
          if (!cid || idsEnDiagrama.has(cid) || porId.has(cid)) return;
          if (c.anclable || c.libre_a || c.libre_b) {
            porId.set(cid, {
              id: cid,
              nombre: c.nombre || `Cable #${cid}`,
              hilos: Number(c.hilos) || 2,
              accion: 'asignar_extremo',
              extremo: (c.libre_b || !c.libre_a) ? 'B' : 'A',
              libre_a: Boolean(c.libre_a),
              libre_b: Boolean(c.libre_b)
            });
          }
        });
      }
    } catch (e) {
      console.warn('[openCableModal] Error consultando cables del contenedor:', e);
    }

    const unadded = Array.from(porId.values()).filter(c => !idsEnDiagrama.has(Number(c.id)));
    let options = '';
    if (!unadded.length) {
      options = '<option disabled selected>(Todos los cables ya están en el diagrama)</option>';
    } else {
      options = unadded.map(c => `<option value="${c.id}">${escapeMatrixText(c.nombre)} · ${c.hilos} hilos</option>`).join('');
    }

    openDynModal(`<div class="modal" style="width:450px"><h2><span>Cable real de Map OLT</span><span style="cursor:pointer" data-v25e-click="close-dyn-modal">✕</span></h2>
      <div class="bd"><div><label>Seleccione un cable ya existente</label>
      <select id="mapoltCableSelect">${options}</select></div>
      <div style="font-size:10px;color:#555">${unadded.length ? 'Selecciona un cable para incorporarlo al diagrama.' : 'No hay cables pendientes: todos los cables existentes ya forman parte del diagrama.'}</div></div>
      <div class="ft"><button class="btn" id="kNo">CANCELAR</button><button class="btn dark" id="kOk" ${unadded.length ? '' : 'disabled style="opacity:0.5;cursor:not-allowed;"'}>USAR CABLE</button></div></div>`);

    $('kNo').onclick = closeDynModal;
    $('kOk').onclick = async () => {
      const selectVal = $('mapoltCableSelect')?.value;
      if (!selectVal || !unadded.length) return;
      const cid = Number(selectVal);
      const chosen = unadded.find(c => Number(c.id) === cid);
      if (!chosen) return;
      closeDynModal();
      toast(`Vinculando cable "${chosen.nombre}" al armario...`);
      try {
        const ext = String(chosen.extremo || ((chosen.libre_a && !chosen.libre_b) ? 'A' : 'B')).toUpperCase();
        const payload = ext === 'A'
          ? { extremo_A_id: armarioId, propiedades_instancia: { extremo_A_id: armarioId } }
          : { extremo_B_id: armarioId, propiedades_instancia: { extremo_B_id: armarioId } };
        const putRes = await fetch(`/api/elementos/${cid}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!putRes.ok) {
          const errData = await putRes.json().catch(() => ({}));
          throw new Error(errData.detail || 'No se pudo vincular el cable.');
        }
        if (window.armarioDataCache) window.armarioDataCache.delete(String(armarioId));
        if (window.parent && typeof window.parent.cargarDatosNodo === 'function') {
          const nuevosDatos = await window.parent.cargarDatosNodo(armarioId);
          applyMapOltData(nuevosDatos);
        } else if (typeof window.cargarDatosNodo === 'function') {
          const nuevosDatos = await window.cargarDatosNodo(armarioId);
          applyMapOltData(nuevosDatos);
        }
        toast(`✓ Cable "${chosen.nombre}" agregado al diagrama.`);
      } catch (err) {
        toast(`Error agregando cable: ${err.message}`, 'err');
      }
    };
  };



  /* La TRAZABILIDAD (marcar/quitar origen, deshacer, cancelar) también se

     autoguarda, pero envolviendo SOLO esas acciones: NO se toca updateUI() ni

     el render, para que el estado que ve el validador sea el de siempre. */

  let guardadoTrazabilidad = null;

  function programarGuardadoTrazabilidad(retardo) {

    clearTimeout(guardadoTrazabilidad);

    guardadoTrazabilidad = setTimeout(() => triggerAutoSave(), retardo);

  }



  function vigilarTrazabilidad() {

    const envolver = (nombre, retardo) => {

      const original = window[nombre];

      if (typeof original !== 'function') return;

      window[nombre] = function (...args) {

        const resultado = original.apply(this, args);

        programarGuardadoTrazabilidad(retardo);

        return resultado;

      };

    };

    envolver('setOrigin', 1200);

    envolver('clearOrigin', 250);

    envolver('undoStep', 250);

    envolver('cancelSession', 250);



    /* Lee las variables `let` del HTML v25 (no cuelgan de window). */

    const v25 = {

      lock: () => { try { return typeof torchLock !== 'undefined' ? torchLock : null; } catch (_) { return null; } },

      conns: () => { try { return typeof connections !== 'undefined' ? connections : []; } catch (_) { return []; } },

      energia: () => { try { return typeof energy !== 'undefined' ? energy : null; } catch (_) { return null; } },

    };

    const hiloDeEp = (ep) => {

      if (!ep || ep.type !== 'CABLE') return null;

      const m = /(\d+)/.exec(String(ep.port || ''));

      return m ? { cableId: ep.eqId, hiloNum: Number(m[1]) } : null;

    };

    const origTorchLock = window.torchSetLock;

    if (typeof origTorchLock === 'function') {

      window.torchSetLock = function (target) {

        const res = origTorchLock.apply(this, arguments);

        // Si la luz la ordenó el mapa/caja (sincronización), NO se devuelve

        // eco al padre: evita el bucle que pisaba el hilo elegido.

        if (window.__luzDesdePadre) return res;

        try {

          const conns = v25.conns();

          let L = v25.lock();

          // Si el hilo/puerto en el armario está conectado (ej. a un ODF o cable) pero aún no nace en un puerto PON de OLT,

          // construimos igualmente su cadena física local para iluminar el hilo y su cable en el mapa exterior.

          if (!L && target && conns && conns.length) {

            let startCid = target.cid || null;

            if (!startCid && target.ep) {

              const cDirect = conns.find(x => (x.from && x.from.key === target.ep.key) || (x.to && x.to.key === target.ep.key));

              if (cDirect) startCid = cDirect.id;

            }

            if (startCid) {

              const ids = new Set(), items = [], eps = new Set(), eqIds = new Set(), cIds = new Set(), cabIds = new Set();

              const cola = [startCid];

              const vis = new Set(cola);

              while (cola.length) {

                const cid = cola.shift();

                const cn = conns.find(x => x.id === cid);

                if (!cn) continue;

                ids.add(cid);

                items.push({ cid, src: cn.from.key, dst: cn.to.key, root: startCid, parent: null, off: 0, len: 0 });

                [cn.from, cn.to].forEach(ep => {

                  if (!ep) return;

                  eps.add(ep.key);

                  if (ep.type === 'CABLE') { cIds.add(String(ep.eqId)); return; }

                  eqIds.add(String(ep.eqId));

                  const partners = typeof partnersOf === 'function' ? partnersOf(ep) : [];

                  partners.forEach(opp => {

                    const oc = conns.find(c => c.from.key === opp.key || c.to.key === opp.key);

                    if (oc && !vis.has(oc.id)) { vis.add(oc.id); cola.push(oc.id); eps.add(opp.key); }

                  });

                });

              }

              const firstConn = conns.find(x => x.id === startCid);

              const lbl = (target.ep && typeof epLabel === 'function')

                ? epLabel(target.ep)

                : (firstConn && typeof epLabel === 'function' ? `${epLabel(firstConn.from)} ⇄ ${epLabel(firstConn.to)}` : 'Traza óptica');

              L = {

                label: lbl,

                origin: firstConn && typeof epLabel === 'function' ? epLabel(firstConn.from) : lbl,

                roots: new Set([startCid]),

                originCid: startCid,

                ids, items, eps, eqIds, cableIds: cIds, cabIds, __externo: true

              };

              try { torchLock = L; if (typeof updateUI === 'function') updateUI(); } catch (_) {}

            } else if (target.ep && target.ep.type === 'CABLE') {

              const hSolo = hiloDeEp(target.ep);

              if (hSolo && hSolo.cableId) {

                const eps = new Set([target.ep.key]);

                const cIds = new Set([String(hSolo.cableId)]);

                const lbl = typeof epLabel === 'function' ? `Hilo · ${epLabel(target.ep)}` : `Cable #${hSolo.cableId} · Hilo ${hSolo.hiloNum}`;

                L = {

                  label: lbl,

                  origin: lbl,

                  roots: new Set(),

                  originCid: null,

                  ids: new Set(), items: [], eps, eqIds: new Set(), cableIds: cIds, cabIds: new Set(['mapolt']), __externo: true

                };

                try { torchLock = L; if (typeof updateUI === 'function') updateUI(); } catch (_) {}

              }

            }

          }

          if (L) {

            const cableIds = Array.from(L.cableIds || []).map(Number).filter(Number.isFinite);

            const en = v25.energia();

            const enTarget = (en && target && target.cid && en.get(target.cid))
              || (en && L.originCid && en.get(L.originCid))
              || null;
            const potVal = (enTarget && enTarget.power != null)
              ? enTarget.power
              : ((enTarget && enTarget.tx != null) ? enTarget.tx : null);

            // Hilo exacto que pulsó el usuario dentro del armario (o el hilo de salida de esa cadena)

            let hilo = null;

            if (target && target.ep) hilo = hiloDeEp(target.ep);

            if (!hilo && target && target.cid) {

              const c = conns.find(x => x.id === target.cid);

              if (c) hilo = hiloDeEp(c.from) || hiloDeEp(c.to);

            }

            if (!hilo && Array.isArray(L.items)) {

              for (const it of L.items) {

                const c = conns.find(x => x.id === it.cid);

                if (c) {

                  hilo = hiloDeEp(c.from) || hiloDeEp(c.to);

                  if (hilo) break;

                }

              }

            }

            let color = '#f59e0b';

            if (hilo) {

              const c = conns.find(x => (hiloDeEp(x.from) || {}).hiloNum === hilo.hiloNum && String(x.from.eqId) === String(hilo.cableId))

                || conns.find(x => (hiloDeEp(x.to) || {}).hiloNum === hilo.hiloNum && String(x.to.eqId) === String(hilo.cableId));

              if (c && typeof connColor === 'function') color = connColor(c);

            }

            const steps = [];

            if (L.label) {

              const cleanOrigin = L.label.replace(/^Tramo · /, '').replace(/^Hilo · /, '').replace(/^Punto · /, '');

              steps.push(cleanOrigin);

            }

            if (Array.isArray(L.pasos) && L.pasos.length) {

              L.pasos.forEach(p => {

                if (p && p.txt && !steps.includes(p.txt)) steps.push(p.txt);

              });

            } else if (Array.isArray(L.items)) {

              L.items.forEach(it => {

                const c = conns.find(x => x.id === it.cid);

                const txt = c && typeof epLabel === 'function' ? `${epLabel(c.from)} → ${epLabel(c.to)}` : `Tramo ${it.cid}`;

                if (!steps.includes(txt)) steps.push(txt);

              });

            }

            const dirTorch = (L && L.dir) || (typeof torch !== 'undefined' && torch.dir) || 'R';

            const fibraReal = hilo ? fibraDe({ type: 'CABLE', eqId: hilo.cableId, port: `Hilo ${hilo.hiloNum}` }) : null;

            const basePayload = {

              dir: dirTorch,

              direccion: dirTorch === 'L' ? 'left' : 'right',

              origin: L.label || L.origin,

              origen: L.label || L.origin,

              potVal,

              potencia: potVal,

              color,

              cableIds,

              cableId: hilo ? Number(hilo.cableId) : null,

              hiloNum: hilo ? hilo.hiloNum : null,

              fibraId: fibraReal ? Number(fibraReal.fibraId) : null,

              // TODOS los hilos por los que viaja la luz (cadena exacta), para que

              // el mapa y las demás cajas iluminen justo esa fibra y no el cable entero

              hilosIluminados: Array.from(L.hilos || []).map((s) => {

                const p = String(s).split(':');

                return { cableId: Number(p[0]), hiloNum: Number(p[1]) };

              }).filter((h) => Number.isFinite(h.cableId) && Number.isFinite(h.hiloNum)),

              items: steps

            };

            post('torch-lock', basePayload);



            // Consultar al servidor la continuidad multi-caja (ej. cable -> NAP -> cable 12H -> Caja #41 -> splitters)

            let puertoRealId = null;

            if (!fibraReal) {

              if (target && target.ep && target.ep.type !== 'CABLE') puertoRealId = puertoIdDe(target.ep);

              if (!puertoRealId && L.eps && typeof EP !== 'undefined') {

                for (const k of L.eps) {

                  const epObj = EP.get(k);

                  if (epObj && epObj.type !== 'CABLE') {

                    puertoRealId = puertoIdDe(epObj);

                    if (puertoRealId) break;

                  }

                }

              }

            }

            if ((fibraReal && fibraReal.fibraId) || puertoRealId) {

              const q = new URLSearchParams({ direccion: dirTorch === 'L' ? 'left' : 'right' });

              if (fibraReal && fibraReal.fibraId) q.set('fibra_id', fibraReal.fibraId);

              else q.set('puerto_id', puertoRealId);

              const url = (window.parent && typeof window.parent.apiUrl === 'function')

                ? window.parent.apiUrl('/api/traza-luz?' + q.toString())

                : ('/api/traza-luz?' + q.toString());

              const lockRef = L;

              fetch(url)

                .then((r) => (r.ok ? r.json() : null))

                .then((data) => {

                  if (!data || v25.lock() !== lockRef) return;

                  const mergedCables = Array.from(new Set([

                    ...basePayload.cableIds,

                    ...((data.cable_ids || []).map(Number).filter(Number.isFinite))

                  ]));

                  const mergedItems = (data.pasos && data.pasos.length)

                    ? Array.from(new Set([...steps, ...data.pasos]))

                    : steps;

                  if (data.pasos && data.pasos.length) {

                    L.pasos = mergedItems.map(p => ({ tipo: 'RUTA', txt: p }));

                    if (typeof renderTorchWin === 'function') renderTorchWin();

                  }

                  post('torch-lock', {

                    ...basePayload,

                    cableIds: mergedCables,

                    nodosIds: data.nodos_ids || [],

                    litFibers: data.fibras_ids || [],

                    litPorts: data.puertos_ids || [],

                    connKeys: (data.empalmes_ids || []).map((id) => `emp_${id}`),

                    hilosIluminados: data.hilos_iluminados || [],

                    items: mergedItems

                  });

                })

                .catch(() => {});

            }

          }

        } catch (e) {

          console.warn('Error en puente torchSetLock:', e);

        }

        return res;

      };

    }



    // Permitir en el diagrama del armario hacer clic sobre cualquier parte de la fila (.drow)

    // cuando la linterna está activa, no solo en el cuadrito pequeño (.dport)

    const dynWrapEl = document.getElementById('dynWrap');

    if (dynWrapEl && !dynWrapEl.__torchRowBound) {

      dynWrapEl.__torchRowBound = true;

      dynWrapEl.addEventListener('click', e => {

        try {

          if (typeof torch === 'undefined' || !torch.dir) return;

          if (typeof dyn !== 'undefined' && (dyn.link || dyn.nodeDrag)) return;

          if (e.target.closest('.conn, .dport')) return; // ya lo maneja pop_gestor_v25

          const row = e.target.closest('.drow');

          if (!row) return;

          const pt = row.querySelector('.dport');

          const pEp = pt && typeof EP !== 'undefined' && EP.get(pt.dataset.ep);

          if (pEp && typeof window.torchSetLock === 'function') {

            window.torchSetLock({ ep: pEp });

          }

        } catch (_) {}

      });

    }



    const origTorchClear = window.torchClear;

    if (typeof origTorchClear === 'function') {

      window.torchClear = function () {

        const res = origTorchClear.apply(this, arguments);

        if (!window.__luzDesdePadre) { try { post('torch-unlock', {}); } catch (_) {} }

        return res;

      };

    }



    const origToggleComm = window.toggleComm;

    if (typeof origToggleComm === 'function') {

      window.toggleComm = function () {

        const res = origToggleComm.apply(this, arguments);

        try { post('comm-toggle', { commOn: !!window.commOn }); } catch (_) {}

        return res;

      };

    }

  }





  (function protegerTrazaExterna() {

    const orig = window.torchSanitize;

    if (typeof orig !== 'function') return;

    window.torchSanitize = function () {

      try { if (typeof torchLock !== 'undefined' && torchLock && torchLock.__externo) return; } catch (_) {}

      return orig.apply(this, arguments);

    };

  })();



  function sincronizarLuzDesdePadre(luzEstado) {

    if (!luzEstado) {

      if (window.parent && window.parent.FTTHLuzGlobal && typeof window.parent.FTTHLuzGlobal.getEstado === 'function') {

        luzEstado = window.parent.FTTHLuzGlobal.getEstado();

      }

    }

    const lockActual = (() => { try { return typeof torchLock !== 'undefined' ? torchLock : null; } catch (_) { return null; } })();

    window.__luzDesdePadre = true;

    try {

      if (!luzEstado || !luzEstado.activa) {

        if (lockActual && typeof torchClear === 'function') torchClear();

        return;

      }

      // La luz nació dentro de este mismo armario: ya está pintada, no se toca.

      if (luzEstado.fuente === 'armario' && lockActual) return;



      const cableList = (typeof cables !== 'undefined' && Array.isArray(cables)) ? cables : [];

      const connList = (typeof connections !== 'undefined' && Array.isArray(connections)) ? connections : [];

      if (!connList.length || !cableList.length) return;



      const cableIds = (luzEstado.cableIds || []).map(String);

      const cableObjetivo = luzEstado.cableId != null ? String(luzEstado.cableId) : null;

      const hiloNum = Number(luzEstado.hiloNum) || null;



      // 1. Cable y Hilo EXACTO en el armario (incluyendo hilos que entraron por empalme en cajas intermedias)

      let elegido = null;

      const paresCandidatos = [];

      if (Array.isArray(luzEstado.hilosIluminados) && luzEstado.hilosIluminados.length) {

        luzEstado.hilosIluminados.forEach(hi => {

          if (hi && hi.cableId != null && hi.hiloNum != null) {

            paresCandidatos.push({ cableId: String(hi.cableId), hiloNum: Number(hi.hiloNum) });

          }

        });

      }

      if (cableObjetivo && hiloNum) {

        paresCandidatos.push({ cableId: cableObjetivo, hiloNum });

      }

      const litFibers = (luzEstado.litFibers || []).map(Number);

      const litPorts = (luzEstado.litPorts || []).map(Number);

      const connKeys = (luzEstado.connKeys || []).map(String);



      if (litFibers.length) {

        cableList.forEach(c => {

          (c.fibras || []).forEach((f, idx) => {

            const fid = Number(f.fibra_id || f.id);

            if (fid && litFibers.includes(fid)) {

              const hNum = Number(f.global || f.hilo_global_no || (idx + 1));

              if (!paresCandidatos.some(p => p.cableId === String(c.id) && p.hiloNum === hNum)) {

                paresCandidatos.push({ cableId: String(c.id), hiloNum: hNum });

              }

            }

          });

        });

      }



      cableIds.forEach(cid => {

        if (hiloNum && !paresCandidatos.some(p => p.cableId === cid && p.hiloNum === hiloNum)) {

          paresCandidatos.push({ cableId: cid, hiloNum });

        }

      });



      for (const par of paresCandidatos) {

        const c = cableList.find(item => String(item.id) === par.cableId);

        if (!c || !par.hiloNum) continue;

        const ep = typeof hiloEp === 'function' ? hiloEp(c, par.hiloNum - 1) : null;

        const conn = ep ? connList.find(cn => (cn.from && cn.from.key === ep.key) || (cn.to && cn.to.key === ep.key)) : null;

        if (conn) {

          elegido = { conn, cable: c, hiloNum: par.hiloNum };

          break;

        }

      }



      const dirLuz = (luzEstado.direccion === 'left' || luzEstado.dir === 'L') ? 'L' : 'R';

      if (typeof torch !== 'undefined') torch.dir = dirLuz;



      if (!elegido && (connKeys.length || litPorts.length || litFibers.length)) {

        const sortedConns = [...connList].sort((a, b) => {

          const maxRankA = Math.max(typeof epRank === 'function' ? epRank(a.from) : 0, typeof epRank === 'function' ? epRank(a.to) : 0);

          const maxRankB = Math.max(typeof epRank === 'function' ? epRank(b.from) : 0, typeof epRank === 'function' ? epRank(b.to) : 0);

          return dirLuz === 'L' ? (maxRankB - maxRankA) : (maxRankA - maxRankB);

        });

        for (const cn of sortedConns) {

          const empKey = 'emp_' + cn.id;

          if (connKeys.includes(empKey) || connKeys.includes(String(cn.id))) {

            elegido = { conn: cn, cable: cableList[0] || { id: 0, nombre: 'Empalme' }, hiloNum: 1 };

            break;

          }

          const pA = cn.from && cn.from.extra && (cn.from.extra.mapoltPortId || cn.from.extra.mapoltFibraId);

          const pB = cn.to && cn.to.extra && (cn.to.extra.mapoltPortId || cn.to.extra.mapoltFibraId);

          if (pA && (litPorts.includes(pA) || litFibers.includes(pA))) {

            elegido = { conn: cn, cable: cableList[0] || { id: 0, nombre: 'Traza' }, hiloNum: 1 };

            break;

          }

          if (pB && (litPorts.includes(pB) || litFibers.includes(pB))) {

            elegido = { conn: cn, cable: cableList[0] || { id: 0, nombre: 'Traza' }, hiloNum: 1 };

            break;

          }

        }

      }



      if (!elegido) {

        // Si este contenedor no forma parte de la traza activa, NO apagamos la luz global;

        // solo limpiamos la seleccion local si existia una traza externa previa.

        if (lockActual && lockActual.__externo) {

          torchLock = null;

          window.torchLock = null;

          if (typeof updateUI === 'function') updateUI();

        }

        return;

      }



      // 3. Si ya está iluminado ese mismo tramo, no se repinta

      if (lockActual && lockActual.ids && lockActual.ids.has(elegido.conn.id) && lockActual.__hilo === `${elegido.cable.id}:${elegido.hiloNum}`) return;



      if (typeof torchSetLock === 'function') {

        try { torchSetLock({ cid: elegido.conn.id }); } catch (_) {}

      }

      let L = (() => { try { return typeof torchLock !== 'undefined' ? torchLock : null; } catch (_) { return null; } })();

      if (!L || !L.ids || !L.ids.has(elegido.conn.id)) {

        // Sin origen local: se ilumina solo la cadena física de ESE hilo.

        const ids = new Set(), items = [], eps = new Set(), eqIds = new Set(), cIds = new Set(), cabIds = new Set();

        const cola = [elegido.conn.id];

        const vis = new Set(cola);

        while (cola.length) {

          const cid = cola.shift();

          const cn = connList.find(x => x.id === cid);

          if (!cn) continue;

          ids.add(cid);

          items.push({ cid, src: cn.from.key, dst: cn.to.key, root: cid, parent: null, off: 0, len: 0 });

          [cn.from, cn.to].forEach(ep => {

            if (!ep) return;

            eps.add(ep.key);

            if (ep.type === 'CABLE') { cIds.add(String(ep.eqId)); return; }

            eqIds.add(String(ep.eqId));

            const partners = typeof partnersOf === 'function' ? partnersOf(ep) : [];

            partners.forEach(opp => {

              const oc = connList.find(c => c.from.key === opp.key || c.to.key === opp.key);

              if (oc && !vis.has(oc.id)) { vis.add(oc.id); cola.push(oc.id); eps.add(opp.key); }

            });

          });

        }

        L = {

          label: `${elegido.cable.nombre} · Hilo ${elegido.hiloNum}`,

          origin: luzEstado.origen || 'Fibra óptica',

          roots: new Set(), originCid: elegido.conn.id,

          ids, items, eps, eqIds, cableIds: cIds, cabIds, __externo: true

        };

        try { torchLock = L; } catch (_) {}

      }

      if (L) { L.__hilo = `${elegido.cable.id}:${elegido.hiloNum}`; L.__externo = true; }

      document.body.classList.add('torchlock');

      if (typeof updateUI === 'function') updateUI();

    } finally {

      window.__luzDesdePadre = false;

    }

  }



  window.addEventListener('message', (event) => {

    if (event.origin !== window.location.origin) return;

    const message = event.data || {};

    if (message.source !== 'mapolt-pop-v25-parent') return;

    if (message.type === 'init') {

      const payload = message.payload || {};

      if (payload.armario_id) {

        currentArmarioId = String(payload.armario_id);

        window.currentArmarioId = currentArmarioId;

      }

      applyMapOltData(payload);

      setTimeout(ensureSaveButton, 100);

      setTimeout(() => { sincronizarLuzDesdePadre(); }, 250);

      return;

    }

    if (message.type === 'save-result') {

      const resultado = message.payload || {};

      const manual = !!(guardadoPendiente && message.requestId

        && message.requestId === guardadoPendiente.requestId);

      terminarGuardado(resultado, manual);

      return;

    }

    if (message.type === 'trigger-save') {

      pedirGuardado(document.getElementById('btnGuardarMapOlt'));

      return;

    }

    if (message.type === 'sync-luz') {

      sincronizarLuzDesdePadre(message.payload);

      return;

    }

  });



  vigilarTrazabilidad();



  

  /* ── PERSISTENCIA DE ESTADO UI DEL ARMARIO (localStorage por armario) ───── */

  let currentArmarioId = (typeof getStorageArmarioId === 'function') ? getStorageArmarioId() : null;

  const STORAGE_KEY_ARMARIO = 'mapolt_pop_armario_state_';



  function guardarEstadoArmario() {

    const aid = currentArmarioId || (typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : null);

    if (!aid) return;

    currentArmarioId = String(aid);

    try {

      if (typeof saveDynLayout === 'function') saveDynLayout();

      if (typeof saveWaypoints === 'function') saveWaypoints();

      if (typeof saveDynView === 'function') saveDynView();

      const state = {

        currentView: typeof currentView !== 'undefined' && currentView !== 'rack' ? currentView : 'dyn',

        matrixClosedBuffers: Array.from(window.matrixClosedBuffers || []),

        dynClosedBuffers: Array.from(window.dynClosedBuffers || []),

        rackClosedBuffers: Array.from(window.rackClosedBuffers || []),

        matrixOpenPanels: (typeof matrixOpenPanels !== 'undefined' && matrixOpenPanels) ? Array.from(matrixOpenPanels) : [],

        matrixOpenCabs: (typeof matrixOpenCabs !== 'undefined' && matrixOpenCabs) ? Array.from(matrixOpenCabs) : [],

        dynLayout: (typeof dyn !== 'undefined' && dyn.layout) ? dyn.layout : {},

        dynWaypoints: (typeof dyn !== 'undefined' && dyn.waypoints) ? dyn.waypoints : {},

        dynScale: (typeof dyn !== 'undefined' && dyn.scale) ? dyn.scale : 1,

        scroll: (typeof dynView !== 'undefined') ? { l: dynView.l, t: dynView.t } : { l: 0, t: 0 }

      };

      localStorage.setItem(STORAGE_KEY_ARMARIO + currentArmarioId, JSON.stringify(state));

    } catch (e) {

      console.warn('Error guardando estado UI del armario:', e);

    }

  }



  function restaurarEstadoArmario() {

    const aid = currentArmarioId || (typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : null);

    if (!aid) return;

    currentArmarioId = String(aid);

    try {

      const raw = localStorage.getItem(STORAGE_KEY_ARMARIO + currentArmarioId);

      if (!raw) return;

      const state = JSON.parse(raw);

      if (!state) return;



      if (Array.isArray(state.matrixClosedBuffers)) {

        window.matrixClosedBuffers = new Set(state.matrixClosedBuffers);

      }

      if (Array.isArray(state.dynClosedBuffers)) {

        window.dynClosedBuffers = new Set(state.dynClosedBuffers);

      }

      if (Array.isArray(state.rackClosedBuffers)) {

        window.rackClosedBuffers = new Set(state.rackClosedBuffers);

      }

      if (Array.isArray(state.matrixOpenPanels) && typeof matrixOpenPanels !== 'undefined') {

        matrixOpenPanels.clear();

        state.matrixOpenPanels.forEach(id => matrixOpenPanels.add(id));

      }

      if (Array.isArray(state.matrixOpenCabs) && typeof matrixOpenCabs !== 'undefined') {

        matrixOpenCabs.clear();

        state.matrixOpenCabs.forEach(id => matrixOpenCabs.add(id));

      }

      if (state.dynLayout && typeof dyn !== 'undefined' && Object.keys(state.dynLayout).length > 0) {

        dyn.layout = Object.assign(dyn.layout || {}, state.dynLayout);

        dyn.hasSavedLayout = true;

      }

      if (state.dynWaypoints && typeof dyn !== 'undefined' && Object.keys(state.dynWaypoints).length > 0 && Object.keys(dyn.waypoints || {}).length === 0) {

        dyn.waypoints = Object.assign({}, state.dynWaypoints);

      }

      if (state.dynScale && typeof dyn !== 'undefined') {

        dyn.scale = state.dynScale;

      }

      if (state.scroll && typeof dynView !== 'undefined' && (state.scroll.l > 150 || state.scroll.t > 150)) {
        dynView.l = state.scroll.l;
        dynView.t = state.scroll.t;
        dynView.loaded = true;
      }
      const targetView = (!state.currentView || state.currentView === 'rack') ? 'dyn' : state.currentView;
      if (typeof switchView === 'function' && targetView !== currentView) {
        setTimeout(() => switchView(targetView), 40);
      }

    } catch (e) {

      console.warn('Error restaurando estado UI del armario:', e);

    }

  }



  window.addEventListener('mouseup', () => {

    // Guardar si hubo paneo, arrastre de nodo en dynWorld o clics en paneles

    setTimeout(guardarEstadoArmario, 120);

    setTimeout(() => publicarLienzoSiCambio(), 200);

  });

  window.addEventListener('beforeunload', guardarEstadoArmario);



  /* Cada vez que el v25 persiste su lienzo en el navegador, se publica también

     en el servidor (con retardo) para que no se pierda al cambiar de equipo. */

  (function vigilarLienzo() {

    const envolver = (nombre) => {

      const original = window[nombre];

      if (typeof original !== 'function') return;

      window[nombre] = function (...args) {

        const resultado = original.apply(this, args);

        publicarLienzoSiCambio();

        return resultado;

      };

    };

    envolver('saveDynLayout');

    envolver('saveWaypoints');

    envolver('saveBandejas');

  })();



    /* ── EIA-598-A BUFFER & FIBER STANDARDS (MODELO A) ───────────────────────── */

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



  window.matrixClosedBuffers = window.matrixClosedBuffers || new Set();

  window.dynClosedBuffers = window.dynClosedBuffers || new Set();



  // Helper para hiloInfo con terminología BUFFER

  const originalHiloInfo = window.hiloInfo;

  window.hiloInfo = function (cable, i) {

    const fiberColors = (typeof FIBER_COLORS !== 'undefined') ? FIBER_COLORS : EIA598_BUFFERS;

    const c = fiberColors[i % 12];

    const bufferNum = Math.floor(i / 12) + 1;

    const bufColor = EIA598_BUFFERS[(bufferNum - 1) % 12];

    const padB = String(bufferNum).padStart(2, '0');

    const padH = String((i % 12) + 1).padStart(2, '0');

    return {

      nombre: cable.hilos > 12 ? `${c.nombre} (B${padB}-H${padH})` : c.nombre,

      hex: c.hex,

      t: c.t,

      bufferNum,

      bufferName: bufColor.name,

      bufferHex: bufColor.hex,

      hiloEnBuffer: (i % 12) + 1

    };

  };



  // MODELO A PARA LA MATRIZ: Cables agrupados en BUFFERS con alto contraste

  window.toggleMatrixBufferUI = function (header, cableId, bufferNum) {

    const key = `${cableId}-${bufferNum}`;

    if (window.matrixClosedBuffers.has(key)) {

      window.matrixClosedBuffers.delete(key);

    } else {

      window.matrixClosedBuffers.add(key);

    }

    guardarEstadoArmario();

    if (typeof renderTreeView === 'function') renderTreeView();

  };



  window.matrixExpandBuffers = function (cableId, totalBuffers, expand) {

    for (let b = 1; b <= totalBuffers; b++) {

      const key = `${cableId}-${b}`;

      if (expand) window.matrixClosedBuffers.delete(key);

      else window.matrixClosedBuffers.add(key);

    }

    guardarEstadoArmario();

    if (typeof renderTreeView === 'function') renderTreeView();

  };



  window.matrixCableCard = function (k) {

    const pid = 'cable-' + k.id;

    const open = matrixOpenPanels.has(pid);

    const linked = typeof cableUsedCount === 'function' ? cableUsedCount(k) : 0;

    const bufferSize = 12;

    const numBuffers = Math.ceil(k.hilos / bufferSize);



    let buffersHtml = '';

    if (k.hilos >= 12) {

      buffersHtml = `

        <div style="padding:6px 12px; background:#f8fafc; border-bottom:1.5px solid #334155; font-size:10px; font-family:var(--mono); display:flex; justify-content:space-between; color:#64748b;">

          <span>Estructura TIA/EIA-598-A (${numBuffers} Buffers × 12 hilos)</span>

          <div style="display:flex; gap:8px;">

            <a href="#" data-v25e-click="matrix-expand-buffers" data-v25e-arg="${escapeMatrixText(k.id)}" data-v25e-arg2="${escapeMatrixText(numBuffers)}" data-v25e-arg3="1" style="color:#2563eb; text-decoration:none; font-weight:700;">Expandir buffers</a>

            <span>·</span>

            <a href="#" data-v25e-click="matrix-expand-buffers" data-v25e-arg="${escapeMatrixText(k.id)}" data-v25e-arg2="${escapeMatrixText(numBuffers)}" data-v25e-arg3="0" style="color:#2563eb; text-decoration:none; font-weight:700;">Colapsar buffers</a>

          </div>

        </div>

      `;



      for (let b = 1; b <= numBuffers; b++) {

        const buf = EIA598_BUFFERS[(b - 1) % 12];

        const key = `${k.id}-${b}`;

        // Buffer 1 abierto por defecto la primera vez

        // Todos los buffers inician contraídos por defecto

        // Buffers abiertos por defecto

        const isBufferOpen = !window.matrixClosedBuffers.has(key);



        const start = (b - 1) * bufferSize + 1;

        const end = Math.min(b * bufferSize, k.hilos);



        let portsInBuf = '';

        let enlacesEnBuf = 0;

        if (isBufferOpen) {

          for (let i = start - 1; i < end; i++) {

            const h = window.hiloInfo(k, i);

            const ep = hiloEp(k, i);

            if (typeof connOf === 'function' && connOf(ep)) enlacesEnBuf++;

            portsInBuf += matrixPort(ep, `Hilo ${i + 1} (B${String(b).padStart(2,'0')}-H${String((i%12)+1).padStart(2,'0')}) · ${h.nombre.split(' ')[0]}`, h.hex);

          }

        }



        // Franja continua de 6px del color del buffer que cubre cabecera y cuerpo

        buffersHtml += `

          <div style="border-left: 6px solid ${buf.hex}; border-top: 1.5px solid #334155; border-bottom: 1.5px solid #334155; margin-bottom: -1.5px; background: #fff;">

            <div class="mx-buffer-header" data-v25e-click="toggle-matrix-buffer-ui" data-v25e-arg="${escapeMatrixText(k.id)}" data-v25e-arg2="${escapeMatrixText(b)}" style="display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background:#f8fafc; cursor:pointer; user-select:none; transition:background 0.15s; border-bottom: ${isBufferOpen ? '1px solid #e2e8f0' : 'none'};">

              <div style="display:flex; align-items:center; gap:8px;">

                <span style="width:10px; height:10px; border-radius:2px; background:${buf.hex}; border:1px solid rgba(0,0,0,0.2);"></span>

                <span style="font-family:var(--mono); font-weight:800; font-size:11px;">BUFFER ${b} · ${buf.name.toUpperCase()}</span>

                <span style="font-size:9.5px; font-family:var(--mono); background:#e2e8f0; padding:2px 6px; border-radius:10px; color:#475569; font-weight:700;">Hilos ${start} a ${end}</span>

              </div>

              <div style="display:flex; align-items:center; gap:8px;">

                <span class="mx-status ${enlacesEnBuf > 0 ? '' : 'free'}">${enlacesEnBuf > 0 ? enlacesEnBuf + ' ENLACE(S)' : '12 LIBRES'}</span>

                <span style="font-size:10px; color:#64748b; font-family:var(--mono); font-weight:800;">${isBufferOpen ? '▲' : '▼'}</span>

              </div>

            </div>

            ${isBufferOpen ? `<div class="mx-device-ports" style="border-left: none;">${portsInBuf}</div>` : ''}

          </div>

        `;

      }

    } else {

      const ports = Array.from({ length: k.hilos }, (_, i) => {

        const h = window.hiloInfo(k, i);

        return matrixPort(hiloEp(k, i), `Hilo ${i + 1} · ${h.nombre}`, h.hex);

      }).join('');

      buffersHtml = `<div class="mx-device-ports">${ports}</div>`;

    }



    return `<section class="mx-accordion" id="mxpanel-${pid}" data-mx-linked="${linked > 0 ? 'true' : 'false'}">

      ${matrixPanelHeader(pid, escapeMatrixText(k.nombre), `Cable de entrada · ${k.hilos} hilos (${numBuffers} Buffers) · ${escapeMatrixText(cabNameOf(k.cabId))}`, 'CABLE', `${linked} enlaces`, open, `<button title="Ver propiedades del cable" data-v25e-click="open-cable-props" data-v25e-arg="${escapeMatrixText(k.id)}">✎</button><button title="Mover a otro gabinete" data-v25e-click="move-cable" data-v25e-arg="${escapeMatrixText(k.id)}">⇄</button><button title="Eliminar cable" data-v25e-click="delete-cable" data-v25e-arg="${escapeMatrixText(k.id)}">✕</button>`)}

      <div class="mx-accordion-body ${open ? '' : 'collapsed'}">

        ${buffersHtml}

      </div>

    </section>`;

  };



  // MODELO A PARA PAPEL DINÁMICO: Cable con sub-cabeceras de BUFFER con alto contraste

  window.toggleDynBufferUI = function (header, cableId, bufferNum) {

    const key = `${cableId}-${bufferNum}`;

    if (window.dynClosedBuffers.has(key)) {

      window.dynClosedBuffers.delete(key);

    } else {

      window.dynClosedBuffers.add(key);

    }

    guardarEstadoArmario();

    if (typeof renderDyn === 'function') renderDyn();

  };



  

  // Inyectar estilos para scrollbars finas y transparentes que no tapen puertos

  function inyectarEstilosScrollbar() {

    if (document.getElementById('mapolt-slim-scroll-style')) return;

    const st = document.createElement('style');

    st.id = 'mapolt-slim-scroll-style';

    st.textContent = `

      * {

        scrollbar-width: none !important;

        -ms-overflow-style: none !important;

      }

      ::-webkit-scrollbar {

        display: none !important;

        width: 0px !important;

        height: 0px !important;

      }

      .dnode {

        overflow: visible !important;

      }

      .dnode .drow {

        overflow: visible !important;

      }

      

      .mx-device-ports {

        overflow-y: auto !important;

        overflow-x: hidden !important;

      }

    `;

    document.head.appendChild(st);

  }

  inyectarEstilosScrollbar();



  function centrarDynWorld() {
    if (typeof window.centrarDynArmario === 'function') {
      window.centrarDynArmario(false);
    }
  }

  function aplicarLimpiezaUI() {

    const topBar = document.querySelector('.top');

    if (!topBar) return;



    // 1. Remove "COLOR EQUIPOS" label from top bar

    const eqcLabel = topBar.querySelector('.eqc');

    if (eqcLabel) eqcLabel.style.display = 'none';



    // 2. Move "+ GABINETE" button from cabBar to top bar (next to tabs)

    //    We'll do this after renderCabBar runs, so we observe #cabBar

    moverBotonGabinete();



    // 3. Hide "Armario OLT HUB" from cabBar (it's redundant - already shown in rack header)

    //    The cabBar shows cabinet tabs like "Gabinete 1" - we hide the entire cabBar

    //    because with MapOLT there's only one gabinete and it's already shown in rackHead

    ocultarCabBarRedundante();



    // 4. Fix overlapping save button - ensure only one exists and is properly positioned

    arreglarBotonGuardar();



    // 5. Hide help text in Rack left panel

    ocultarTextoAyuda();



    // 6. Hide dynCabs (HUB OLT / Todos) in Papel Dinámico

    ocultarDynCabs();

  }



  function moverBotonGabinete() {

    const topBar = document.querySelector('.top');

    if (!topBar) return;

    // Remove any previously moved button

    const prev = document.getElementById('btnGabineteTop');

    if (prev) prev.remove();

    // Find the "+ GABINETE" button in cabBar

    const cabBar = document.getElementById('cabBar');

    if (!cabBar) return;

    const cabActDiv = cabBar.querySelector('.cabact');

    if (!cabActDiv) return;

    const gabBtn = cabActDiv.querySelector('.btn.sm.dark');

    if (!gabBtn || !gabBtn.textContent.includes('GABINETE')) return;

    // Clone it to top bar

    const clone = gabBtn.cloneNode(true);

    clone.id = 'btnGabineteTop';

    clone.className = 'btn sm';

    clone.style.cssText = 'margin:7px 4px;';

    // Insert before the spacer

    const spacer = topBar.querySelector('.spacer');

    if (spacer) {

      topBar.insertBefore(clone, spacer);

    }

    // Hide original cabact buttons (they're redundant with single cabinet)

    cabActDiv.style.display = 'none';

  }



  function ocultarCabBarRedundante() {

    // With MapOLT, there's typically only one gabinete - hide cabtabs (redundant)

    const cabBar = document.getElementById('cabBar');

    if (!cabBar) return;

    // Only hide if there's a single cabinet

    if (cabinets && cabinets.length <= 1) {

      const cabtabs = cabBar.querySelector('.cabtabs');

      if (cabtabs) cabtabs.style.display = 'none';

    }

  }



  function arreglarBotonGuardar() {

    const topBar = document.querySelector('.top');

    if (!topBar) return;

    // Find all green save buttons

    const allBtns = topBar.querySelectorAll('#btnGuardarMapOlt');

    if (allBtns.length > 1) {

      // Keep only the first, remove the rest

      for (let i = 1; i < allBtns.length; i++) allBtns[i].remove();

    }

    // Also ensure the "+ EQUIPO" button doesn't overlap with save button

    const saveBtn = document.getElementById('btnGuardarMapOlt');

    const addEqBtn = topBar.querySelector('.btn.dark:not(#btnGuardarMapOlt):not(#btnGabineteTop)');

    if (saveBtn && addEqBtn) {

      saveBtn.style.marginRight = '4px';

      addEqBtn.style.marginLeft = '4px';

    }

  }



  function ocultarTextoAyuda() {

    const leftPanel = document.getElementById('leftPanel');

    if (!leftPanel) return;

    const helpDiv = leftPanel.querySelector('.help');

    if (helpDiv) helpDiv.style.display = 'none';

  }



  function ocultarDynCabs() {

    // Hide the dynCabs selector (HUB OLT / Todos buttons) in Papel Dinámico

    const dynCabs = document.getElementById('dynCabs');

    if (dynCabs) dynCabs.style.display = 'none';

    // Also hide the long instruction text in dbar

    const dbar = document.querySelector('.dbar');

    if (dbar) {

      const instrSpan = dbar.querySelector('span:first-child');

      if (instrSpan && instrSpan.textContent.includes('Arrastra de un puerto')) {

        instrSpan.style.display = 'none';

      }

    }

  }



  /* ── RACK LEFT PANEL: Buffer grouping (same visual as Papel Dinámico) ────── */

  window.rackClosedBuffers = window.rackClosedBuffers || new Set();



  window.toggleRackBufferUI = function (cableId, bufferNum) {

    const key = cableId + '-' + bufferNum;

    if (window.rackClosedBuffers.has(key)) {

      window.rackClosedBuffers.delete(key);

    } else {

      window.rackClosedBuffers.add(key);

    }

    guardarEstadoArmario();

    // Re-render cables in left panel

    if (typeof renderCables === 'function') renderCables();

  };



  // Override renderCables to add buffer grouping to the Rack left panel

  const originalRenderCables = window.renderCables;

  window.renderCables = function () {

    if (typeof originalRenderCables === 'function') originalRenderCables();



    // After original render, transform the hilos section to group by buffers

    const cablesList = document.getElementById('cablesList');

    if (!cablesList) return;



    const cur = (typeof currentCableId !== 'undefined') ? cableById(currentCableId) : null;

    if (!cur || cur.hilos < 12) return;



    // Find the .hilos container inside cablesList

    const hilosDiv = cablesList.querySelector('.hilos');

    if (!hilosDiv) return;



    const bufferSize = 12;

    const numBuffers = Math.ceil(cur.hilos / bufferSize);

    const buffersFrag=document.createDocumentFragment();

    for (let b = 1; b <= numBuffers; b++) {

      const buf = EIA598_BUFFERS[(b - 1) % 12];

      const key = cur.id + '-' + b;

      const isOpen = !window.rackClosedBuffers.has(key);

      const start = (b - 1) * bufferSize + 1;

      const end = Math.min(b * bufferSize, cur.hilos);

      const borderBot = isOpen ? '1px solid #e2e8f0' : 'none';

      const wrapper=document.createElement('div');
      wrapper.style.cssText=`border-left:6px solid ${buf.hex}; border-bottom:1px solid #222; background:#fff;`;
      const header=document.createElement('div');
      header.setAttribute('data-v25e-click','toggle-rack-buffer-ui');
      header.setAttribute('data-v25e-arg',String(cur.id));
      header.setAttribute('data-v25e-arg2',String(b));
      header.style.cssText=`display:flex; align-items:center; justify-content:space-between; padding:5px 8px; background:#1a1a2e; cursor:pointer; user-select:none; border-bottom:${borderBot};`;
      const left=document.createElement('span');
      left.style.cssText='font-size:10px; font-weight:800; display:flex; align-items:center; gap:5px; color:#fff;';
      const arrow=document.createElement('span');arrow.style.fontSize='9px';arrow.textContent=isOpen?'▼':'▶';
      left.append(arrow,document.createTextNode(` BUFFER ${b} · ${buf.name.toUpperCase()}`));
      const right=document.createElement('span');
      right.style.cssText='font-size:8.5px; background:#000; color:#fff; padding:1px 5px; border-radius:2px; border:1px solid #555;';
      right.textContent=`H${start}–H${end}`;
      header.append(left,right);
      wrapper.appendChild(header);
      if (isOpen) {
        const body=document.createElement('div');
        for (let i = start - 1; i < end; i++) {
          const h = window.hiloInfo(cur, i);
          const ep = hiloEp(cur, i);
          const padB = String(b).padStart(2, '0');
          const padH = String((i % 12) + 1).padStart(2, '0');
          const selClass = (typeof selCls === 'function') ? selCls(ep) : '';
          const lc = (typeof lcStyle === 'function') ? lcStyle(ep) : '';
          const row=document.createElement('div');
          row.className=`hl ${selClass}`;
          row.setAttribute('data-ep',ep.key);row.setAttribute('data-ctx','rack');row.style.cssText=lc;
          const sw=document.createElement('span');sw.className='sw';sw.style.background=h.hex;
          const hlt=document.createElement('span');hlt.className='hlt';
          const hltTxt=document.createElement('span');hltTxt.textContent=`H${i+1} (B${padB}-H${padH}) · ${h.nombre.split(' ')[0]}`;hlt.appendChild(hltTxt);
          const chip=(typeof hiloChip === 'function') ? hiloChip(ep) : null;if(chip)hlt.appendChild(chip);
          const pp=document.createElement('span');pp.className='pp';
          row.append(sw,hlt,pp);body.appendChild(row);
        }
        wrapper.appendChild(body);
      }
      buffersFrag.appendChild(wrapper);
    }

    hilosDiv.replaceChildren(buffersFrag);

    hilosDiv.style.border = '1px solid #000';



    // Re-apply session marks and redraw cables after modifying DOM

    if (typeof applySessionMarks === 'function') applySessionMarks();

    if (typeof redraw === 'function') setTimeout(redraw, 30);

  };



  // Hook into updateUI to apply our cleanup after each render

  const originalUpdateUI = window.updateUI;

  window.updateUI = function () {

    if (typeof originalUpdateUI === 'function') originalUpdateUI();

    setTimeout(aplicarLimpiezaUI, 50);

  };



  // Also hook into switchView to apply cleanup when switching views

  const originalSwitchView = window.switchView;

  window.switchView = function (v) {

    if (typeof originalSwitchView === 'function') originalSwitchView(v);

    guardarEstadoArmario();

    setTimeout(aplicarLimpiezaUI, 80);

  };



  // Initial cleanup on load

  setTimeout(aplicarLimpiezaUI, 200);



  post('ready');

  window.applyMapOltData = applyMapOltData;

  window.sincronizarLuzDesdePadre = sincronizarLuzDesdePadre;

  window.addEventListener('ftth:luz-actualizada', (e) => {

    if (window.__despachandoLuzNativa) return;

    if (e.detail && e.detail.fuente === 'armario') return;

    sincronizarLuzDesdePadre(e.detail);

  });

  window.addEventListener('ftth:luz-apagada', () => {

    if (window.__despachandoLuzNativa) return;

    window.__luzDesdePadre = true;

    try {

      if (typeof torchClear === 'function') torchClear();

    } finally {

      window.__luzDesdePadre = false;

    }

  });



  window.MapOltV25 = { applyMapOltData, sendAllConnections, ensureSaveButton, pedirGuardado };

})();



function makeModalsDraggable(){
  document.querySelectorAll('.modal h2').forEach(h2=>{
    if(h2.__dragInit) return;
    h2.__dragInit = true;
    h2.style.cursor = 'grab';
    h2.title = 'Arrastra para mover la ventana';
    let isDragging = false, startX = 0, startY = 0, initLeft = 0, initTop = 0;
    const modal = h2.closest('.modal');
    if(!modal) return;
    h2.addEventListener('mousedown', (e)=>{
      if(e.target.closest('button') || e.target.closest('input') || e.target.closest('span[onclick]')) return;
      isDragging = true;
      h2.style.cursor = 'grabbing';
      startX = e.clientX; startY = e.clientY;
      const r = modal.getBoundingClientRect();
      initLeft = r.left; initTop = r.top;
      modal.style.position = 'fixed';
      modal.style.left = initLeft + 'px';
      modal.style.top = initTop + 'px';
      modal.style.margin = '0';
      modal.style.transform = 'none';
      const onMove = (ev)=>{
        if(!isDragging) return;
        const dx = ev.clientX - startX, dy = ev.clientY - startY;
        modal.style.left = Math.max(10, Math.min(window.innerWidth - modal.offsetWidth - 10, initLeft + dx)) + 'px';
        modal.style.top = Math.max(10, Math.min(window.innerHeight - 60, initTop + dy)) + 'px';
      };
      const onUp = ()=>{
        isDragging = false;
        h2.style.cursor = 'grab';
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  });
}
document.addEventListener('DOMContentLoaded', makeModalsDraggable);
setTimeout(makeModalsDraggable, 500);


/* ---------- SISTEMA DE DESHACER Y REHACER (UNDO / REDO) ---------- */
const dynUndoStack = [];
const dynRedoStack = [];

function captureDynSnapshot() {
  return {
    connections: JSON.parse(JSON.stringify(connections)),
    traces: JSON.parse(JSON.stringify(traces)),
    connSeq,
    traceSeq,
    originTx: JSON.parse(JSON.stringify(typeof originTx !== 'undefined' ? originTx : {})),
    waypoints: JSON.parse(JSON.stringify(dyn && dyn.waypoints ? dyn.waypoints : {}))
  };
}

function pushUndoState() {
  dynUndoStack.push(captureDynSnapshot());
  if (dynUndoStack.length > 50) dynUndoStack.shift();
  dynRedoStack.length = 0;
  updateUndoRedoBtns();
}
window.pushUndoState = pushUndoState;

function dynUndo() {
  if (!dynUndoStack.length) {
    toast('No hay acciones para deshacer.', 'err');
    return;
  }
  const current = captureDynSnapshot();
  dynRedoStack.push(current);
  const prev = dynUndoStack.pop();
  applyDynSnapshot(prev);
  toast('↶ Acción deshecha.');
}
window.dynUndo = dynUndo;

function dynRedo() {
  if (!dynRedoStack.length) {
    toast('No hay acciones para rehacer.', 'err');
    return;
  }
  const current = captureDynSnapshot();
  dynUndoStack.push(current);
  const next = dynRedoStack.pop();
  applyDynSnapshot(next);
  toast('↷ Acción rehecha.');
}
window.dynRedo = dynRedo;

function applyDynSnapshot(snap) {
  connections = JSON.parse(JSON.stringify(snap.connections));
  traces = JSON.parse(JSON.stringify(snap.traces));
  if (snap.connSeq) connSeq = snap.connSeq;
  if (snap.traceSeq) traceSeq = snap.traceSeq;
  if (snap.originTx && typeof originTx !== 'undefined') originTx = JSON.parse(JSON.stringify(snap.originTx));
  if (snap.waypoints && dyn) dyn.waypoints = JSON.parse(JSON.stringify(snap.waypoints));
  updateUI();
  updateUndoRedoBtns();
  if (typeof triggerAutoSave === 'function') triggerAutoSave();
}

function updateUndoRedoBtns() {
  const btnU = $('btnDynUndo');
  const btnR = $('btnDynRedo');
  if (btnU) {
    btnU.disabled = dynUndoStack.length === 0;
    btnU.style.opacity = dynUndoStack.length === 0 ? '0.45' : '1';
    btnU.style.cursor = dynUndoStack.length === 0 ? 'not-allowed' : 'pointer';
  }
  if (btnR) {
    btnR.disabled = dynRedoStack.length === 0;
    btnR.style.opacity = dynRedoStack.length === 0 ? '0.45' : '1';
    btnR.style.cursor = dynRedoStack.length === 0 ? 'not-allowed' : 'pointer';
  }
}
window.updateUndoRedoBtns = updateUndoRedoBtns;

// Listener de atajos de teclado globales: Ctrl+Z, Ctrl+Y, Escape
document.addEventListener('keydown', (e) => {
  // ESC: Cerrar cualquier modal abierto, salir de modo cortar o cancelar sesión de trazabilidad
  if (e.key === 'Escape') {
    let handled = false;
    if ($('dynModal') && !$('dynModal').classList.contains('hidden')) { closeDynModal(); handled = true; }
    if ($('equipmentModal') && !$('equipmentModal').classList.contains('hidden')) { closeModal(); handled = true; }
    if ($('popPropArmarioOverlay') && !$('popPropArmarioOverlay').classList.contains('hidden')) {
      if (window.FTTHArmarioPropsModal && typeof window.FTTHArmarioPropsModal.cerrar === 'function') window.FTTHArmarioPropsModal.cerrar();
      else $('popPropArmarioOverlay').classList.add('hidden');
      handled = true;
    }
    if ($('fsi-history-modal-root')) { document.getElementById('fsi-history-modal-root')?.remove(); handled = true; }
    if ($('pop-port-edit-modal-wrap')) { document.getElementById('pop-port-edit-modal-wrap')?.remove(); handled = true; }
    if (document.getElementById('ozDynNodeMenu')) { hideOzDynNodeMenu(); handled = true; }
    if (document.getElementById('lineMenu') && !document.getElementById('lineMenu').classList.contains('hidden')) { hideLineMenu(); handled = true; }
    if (document.getElementById('cableConnMenu')) { hideCableConnMenu(); handled = true; }
    if (typeof dyn !== 'undefined' && dyn && dyn.cutMode) {
      toggleDynCutMode();
      handled = true;
    }
    if (typeof session !== 'undefined' && session) {
      cancelSession();
      handled = true;
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
  }

  // Atajos de deshacer / rehacer
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      if (e.shiftKey) dynRedo();
      else dynUndo();
    } else if (e.key === 'y' || e.key === 'Y') {
      e.preventDefault();
      dynRedo();
    }
  }
});


/* ---- LOCALIZADOR OTDR EN ARMARIO / POP (PAPEL DINAMICO) ---- */
function triggerOtdrArmario(dir, connId, cableId) {
  const aid = (typeof currentArmarioId !== 'undefined' && currentArmarioId) ? currentArmarioId : (typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : (window.currentArmarioId || 130));
  const isLeft = (dir === 'L' || dir === 'left');
  const dirNorm = isLeft ? 'left' : 'right';

  let listaCables = [];
  if (Array.isArray(cables) && cables.length) {
    listaCables = cables.map(c => ({
      id: Number(c.id),
      nombre: c.nombre || ('Cable #' + c.id),
      hilos: c.hilos || 0,
      tipo_nombre: c.tipo_nombre || 'Cable'
    }));
  }
  if (window.FTTHMapa && typeof window.FTTHMapa.obtenerCablesDeNodo === 'function') {
    const mapaCabs = window.FTTHMapa.obtenerCablesDeNodo(aid);
    mapaCabs.forEach(mc => {
      if (!listaCables.some(c => c.id === Number(mc.id))) {
        listaCables.push({
          id: Number(mc.id),
          nombre: mc.nombre || ('Cable #' + mc.id),
          hilos: mc.capacidad || mc.hilos || 0,
          tipo_nombre: mc.tipo_nombre || 'Cable'
        });
      }
    });
  }

  let preId = cableId ? Number(cableId) : null;
  if (!preId && connId) {
    const conn = (typeof connections !== 'undefined' && connections) ? connections.find(x => x.id === connId) : null;
    if (conn) {
      const epCab = [conn.from, conn.to].find(ep => ep && ep.type === 'CABLE');
      if (epCab && epCab.eqId) preId = Number(epCab.eqId);
    }
  }
  if (!preId && typeof currentCableId !== 'undefined' && currentCableId) {
    preId = Number(currentCableId);
  }
  if (!preId && listaCables.length) {
    preId = listaCables[0].id;
  }

  if (!listaCables.length) {
    if (typeof toast === 'function') toast('No hay cables de fibra registrados o conectados a este armario/POP.');
    return;
  }

  const prevModal = document.getElementById('oz-pop-otdr-dialog');
  if (prevModal) prevModal.remove();

  const dlg = document.createElement('div');
  dlg.id = 'oz-pop-otdr-dialog';
  dlg.style.cssText = 'position:fixed; inset:0; z-index:100050; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.65); backdrop-filter:blur(2px);';

  const svgOt=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [k,v] of Object.entries({viewBox:'0 0 28 24',width:'18',height:'15',fill:'none',stroke:'#38bdf8','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'}))svgOt.setAttribute(k,v);
  svgOt.append(
    v25eSvgEl('rect',{x:'1.5',y:'2',width:'25',height:'20','stroke-width':'1.8'}),
    v25eSvgEl('polyline',{points:'5,5 5,18 23,18','stroke-width':'1.1',opacity:'0.5'}),
    v25eSvgEl('path',{d:isLeft ? 'M13 6H7M7 6L9.5 4M7 6L9.5 8' : 'M7 6h6M13 6l-2.5-2M13 6l-2.5 2','stroke-width':'1.6'})
  );
  const selOt=v25eEl('select',{id:'oz-pop-otdr-sel',style:'width:100%; padding:7px 10px; font-size:12px; border:1px solid #cbd5e1; border-radius:0; background:#ffffff; font-weight:600; color:#0f172a;'},
    ...listaCables.map(c=>v25eOpcion(c.id,`${c.nombre} (${c.hilos} hilos)`,Boolean(preId && c.id===preId)))
  );
  dlg.appendChild(v25eEl('div',{style:'background:#ffffff; border:1px solid #cbd5e1; box-shadow:0 20px 25px -5px rgba(0,0,0,0.3); width:90%; max-width:540px; border-radius:0; overflow:hidden; font-family:Inter,system-ui,sans-serif;'},
    v25eEl('div',{style:'background:#09192d; color:#ffffff; padding:10px 14px; display:flex; align-items:center; justify-content:space-between; border-bottom:2px solid #0085c8;'},
      v25eEl('div',{style:'font-weight:800; font-size:12px; display:flex; align-items:center; gap:8px; text-transform:uppercase; letter-spacing:0.5px;'},
        svgOt,
        v25eEl('span',{text:`OTDR — ${isLeft ? 'Sentido Izquierda (Hacia Origen/OLT)' : 'Sentido Derecha (Hacia Clientes/Red)'}`})
      ),
      v25eEl('button',{type:'button',id:'oz-pop-otdr-close',style:'background:none; border:none; color:#94a3b8; font-size:16px; cursor:pointer; line-height:1; font-weight:700;',text:'✕'})
    ),
    v25eEl('div',{style:'padding:14px;'},
      v25eEl('div',{style:'background:#fef2f2; border:1px solid #fecaca; padding:10px 12px; margin-bottom:12px; border-radius:0;'},
        v25eEl('div',{style:'font-size:11.5px; color:#991b1b; font-weight:700; margin-bottom:3px;',text:'Localizador Geográfico de Fallas en Red Óptica (OTDR)'}),
        v25eEl('div',{style:'font-size:11px; color:#7f1d1d;',text:'Ingresa los metros de distancia medidos desde el puerto/hilo para proyectar con precisión el punto sobre el cable en el mapa exterior.'})
      ),
      v25eEl('div',{style:'margin-bottom:12px;'},
        v25eEl('label',{style:'display:block; font-size:11px; font-weight:700; color:#334155; margin-bottom:4px;',text:'1. Selecciona el Cable:'}),
        selOt
      ),
      v25eEl('div',{style:'margin-bottom:12px;'},
        v25eEl('label',{style:'display:block; font-size:11px; font-weight:700; color:#334155; margin-bottom:4px;',text:'2. Distancia OTDR (metros):'}),
        v25eEl('input',{type:'number',id:'oz-pop-otdr-dist',placeholder:'Ej: 420',min:'0',step:'1',style:'width:100%; padding:7px 10px; font-size:13px; border:1px solid #cbd5e1; border-radius:0; background:#ffffff; font-weight:800; color:#0f172a; box-sizing:border-box;'})
      ),
      v25eEl('div',{id:'oz-pop-otdr-prev',style:'background:#f0f9ff; border:1px solid #bae6fd; padding:8px 10px; font-size:11px; color:#0369a1; border-radius:0; margin-bottom:14px;',text:'💡 Ingresa la distancia en metros para calcular el vano y poste más cercano.'}),
      v25eEl('div',{style:'display:flex; justify-content:flex-end; gap:8px;'},
        v25eEl('button',{type:'button',id:'oz-pop-otdr-cancel',style:'padding:6px 14px; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:11px; font-weight:700; cursor:pointer; border-radius:0; text-transform:uppercase;',text:'Cancelar'}),
        v25eEl('button',{type:'button',id:'oz-pop-otdr-submit',style:'padding:6px 16px; background:#dc2626; color:#ffffff; border:none; font-size:11px; font-weight:800; cursor:pointer; border-radius:0; text-transform:uppercase; display:inline-flex; align-items:center; gap:6px; box-shadow:0 1px 3px rgba(0,0,0,0.2);',text:'🎯 Localizar en Mapa'})
      )
    )
  ));

  document.body.appendChild(dlg);

  const sel = dlg.querySelector('#oz-pop-otdr-sel');
  const inp = dlg.querySelector('#oz-pop-otdr-dist');
  const prev = dlg.querySelector('#oz-pop-otdr-prev');
  const btnClose = dlg.querySelector('#oz-pop-otdr-close');
  const btnCancel = dlg.querySelector('#oz-pop-otdr-cancel');
  const btnSubmit = dlg.querySelector('#oz-pop-otdr-submit');

  const closeDlg = () => dlg.remove();
  btnClose.onclick = closeDlg;
  btnCancel.onclick = closeDlg;

  const updatePreview = () => {
    if (!prev) return;
    const cId = parseInt(sel?.value, 10);
    const d = parseFloat(inp?.value);
    if (!cId || isNaN(d) || d <= 0) {
      prev.textContent = '💡 Ingresa la distancia en metros para calcular el vano y poste más cercano.';
      return;
    }
    if (window.FTTHMapa && typeof window.FTTHMapa.calcularEventoOTDR === 'function') {
      const calc = window.FTTHMapa.calcularEventoOTDR(cId, d, aid, dirNorm);
      if (calc) {
        const vano = calc.postePrev ? ('Cerca de Poste #' + calc.postePrev.numero) : 'Sobre el tendido del cable';
        const negrita=document.createElement('b');negrita.textContent='Punto a ' + d.toFixed(1) + ' m';
        prev.replaceChildren('📍 ',negrita,' (Total cable: ' + calc.totalM.toFixed(1) + ' m) · ' + vano + ' · Pérdida est.: -' + calc.atenuacionEstimadaDb + ' dB');
      }
    }
  };

  inp.addEventListener('input', updatePreview);
  sel.addEventListener('change', updatePreview);

  btnSubmit.onclick = () => {
    const cId = parseInt(sel?.value, 10);
    const dist = parseFloat(inp?.value);
    if (!cId || isNaN(dist) || dist <= 0) {
      if (typeof toast === 'function') toast('Ingresa una distancia válida en metros.');
      return;
    }
    closeDlg();
    if (typeof window.cerrarArmarioNativo === 'function') {
      window.cerrarArmarioNativo();
    }
    if (window.FTTHMapa && typeof window.FTTHMapa.localizarEventoOTDR === 'function') {
      window.FTTHMapa.localizarEventoOTDR(cId, dist, aid, dirNorm);
    }
  };

  inp.focus();
}
window.triggerOtdrArmario = triggerOtdrArmario;
