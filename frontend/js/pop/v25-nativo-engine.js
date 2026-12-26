// --- MOTOR GRAFICO Y CONEXIONES DE POP_GESTOR_V25.HTML ---

const $=id=>((document.getElementById("popModalV25Native")&&document.getElementById("popModalV25Native").querySelector("#"+id))||document.getElementById(id));
let triggerAutoSave = () => {};
const {
  domEl,
  v25eSvgEl,
  v25eOpcion,
  v25eFijarBoton,
  mkBtn,
  clearSvg,
  makeModalsDraggable,
  instalarDespachadorV25e,
  instalarPanScroll,
  inyectarEstilosScrollbar,
  matrixPanelHeader,
  eqActionsNodes,
  SVG_NS: NS,
} = ctx.pop.engineDom;
const v25eEl = domEl;
const svgEl = v25eSvgEl;
const {
  FIBER_COLORS,
  CAB_CATALOG,
  CAB_COLORS,
  CABLE_SIZES,
  TYPE_COLOR,
  LINE_COLOR,
  PORT_BG,
  SPLIT_CLASS,
  SPLIT_LOSS,
  SPLIT_MODELS,
  ESTADOS,
  LOSS,
  TX_DEFAULT,
  TX_KIND,
  PORT_TABLE,
  DOMAIN,
  DOMAIN_MSG,
  EXT_TYPES,
  ATT_KM,
  PULSE_SPEED,
  PULSE_GAP,
  PULSE_LEN,
  v25eNum,
  esc,
  splitName,
  portInfo,
  powerState,
  roundedPath,
  midPoint,
  getOltSlots,
  repartoOdf,
  hiloInfo,
  OZ_BUF_HEX,
  ozStroke,
  ozFg,
} = ctx.pop.enginePure;
const {
  ORT_EPS,
  tramoOrtogonal,
  orientacionDeSalida,
  limpiarTrazado,
  calcularRutaOrtogonal,
  depurarListaWaypoints,
} = ctx.pop.engineRouting;
const {
  getEqTags,
  registrarColorEtiqueta,
  cargarCatalogoEtiquetasEngine: _cargarCatalogoEtiquetasEngineTs,
  getTagColor: _getTagColorTs,
  eqTagsNodes: _eqTagsNodesTs,
  eqBadgesNodes: _eqBadgesNodesTs,
  eqMeta,
} = ctx.pop.engineTags;
const _onTagsUpdated = () => { if (typeof updateUI === 'function') updateUI(); };
const cargarCatalogoEtiquetasEngine = () => _cargarCatalogoEtiquetasEngineTs(_onTagsUpdated);
const getTagColor = (name, entity) => _getTagColorTs(name, entity, _onTagsUpdated);
const eqTagsNodes = (e) => _eqTagsNodesTs(e, _onTagsUpdated);
const eqBadgesNodes = (e) => _eqBadgesNodesTs(e, _onTagsUpdated);
ctx.pop.registrarColorEtiqueta = registrarColorEtiqueta;
const {
  closeDynModal,
  openDynModal,
  askConfirm,
  askSelect,
} = ctx.pop.createDynModalController($);
const {
  tipOf,
  setOzTip,
  showOzDynTip,
  hideOzDynTip,
} = ctx.pop.createOzDynTipController(() => Boolean(typeof dyn !== 'undefined' && (dyn.nodeDrag || dyn.waypointDrag || dyn.link)));
const frameLight = ctx.pop.frameLight;
const {
  loadWaypointsFor,
  saveWaypointsFor,
  loadBandejasFor,
  saveBandejasFor,
  loadDynLayoutFor,
  saveDynLayoutFor,
} = ctx.pop.engineStorage;
const {
  EIA598_BUFFERS,
  portLabel,
  deviceType,
  normalizarTextoPuerto: normalizar,
  digitoNumero,
  construirIndicesPuertosFibras,
  hiloInfoConBuffer,
  resolverPuertoId,
  resolverFibraDe,
  etiquetaUiDePuerto,
} = ctx.pop.engineAdapterPure;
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
    case 'set-ed-tab': if(typeof ctx.pop._setEdTab==='function')ctx.pop._setEdTab(arg); break;
    case 'remove-modal-tag': if(typeof ctx.pop._removeModalTag==='function')ctx.pop._removeModalTag(v25eNum(arg)); break;
    case 'toggle-comm': toggleComm(); break;
    case 'remove-edit-slot-modal': {const m=$('editSlotModal');if(m)m.remove();break;}
    case 'matrix-expand-buffers': ev.preventDefault(); if(typeof ctx.pop.matrixExpandBuffers==='function')ctx.pop.matrixExpandBuffers(arg,v25eNum(arg2),arg3==='1'); break;
    case 'toggle-matrix-buffer-ui': if(typeof ctx.pop.toggleMatrixBufferUI==='function')ctx.pop.toggleMatrixBufferUI(el,arg,v25eNum(arg2)); break;
    case 'toggle-rack-buffer-ui': if(typeof ctx.pop.toggleRackBufferUI==='function')ctx.pop.toggleRackBufferUI(arg,v25eNum(arg2)); break;
    default: break;
  }
}
instalarDespachadorV25e(v25eEjecutar);
/* ---- gabinetes y cables (POP → Gabinete → Equipo) ---- */

let cabinets=[{id:'g1',nombre:'Gabinete 1',tipo:'Rack de piso 19"',u:12}];

let cables=[];

let currentCabId='g1',currentCableId='C-GEN',matrixCab='all',dynCab='all';

let equipmentData=[];

equipmentData.forEach(e=>{e.cabId='g1';e.etiqueta='';e.estado='Implementado';});

/* ---- catálogo de splitters: AF = primario (feeder, recibe de PON/calle) · AC = cliente (cuelga de un AF) ---- */

{const sp=equipmentData.find(e=>e.tipo==='SPLITTER');if(sp){sp.clase='AF';sp.ratio=16;sp.loss=null;sp.nota='';}}

const eqById=id=>equipmentData.find(e=>String(e.id)===String(id));

const splitN=id=>{const e=eqById(id);return e&&e.ratio?e.ratio:8;};

const splitLoss=id=>{const e=eqById(id);return e?(e.loss!=null?e.loss:(SPLIT_LOSS[e.ratio]??LOSS.splitter)):LOSS.splitter;};


ctx.pop._mapaColoresEtiquetas = ctx.pop._mapaColoresEtiquetas || new Map();
var _mapaColoresEtiquetas = ctx.pop._mapaColoresEtiquetas;

let EQUIP_COLOR='#dae2e1';   // un solo color para todo lo que va del origen / cara A hacia equipos (editable arriba)



const originTx={};

let energy=new Map();

let connections=[],connSeq=0,selectedEndpoint=null,forcedOrigin=null,currentView='dyn';



/* ---------- modelo ---------- */

const EP=new Map();

function mkEp(eqId,type,port,face=null,extra={}){const key=`${eqId}|${type}|${face||'-'}|${port}`;const ep={eqId,type,port,face,extra,key};EP.set(key,ep);return ep;}

const eqOf=ep=>equipmentData.find(e=>String(e.id)===String(ep.eqId));

const cableById=id=>cables.find(c=>String(c.id)===String(id));
ctx.pop.cableById=cableById;
try { Object.defineProperty(window, 'cables', { get: () => cables, set: (v) => { cables = v; }, configurable: true }); } catch(_) { ctx.pop.cables = cables; }
try { Object.defineProperty(ctx.pop, 'equipmentData', { get: () => equipmentData, set: (v) => { equipmentData = v; }, configurable: true }); } catch(_) { ctx.pop.equipmentData = equipmentData; }
ctx.pop.cableById = cableById;
ctx.pop.updateUI = updateUI;
ctx.pop.updateUI=updateUI;

const cabById=id=>cabinets.find(c=>c.id===id);

const cabNameOf=id=>{const c=cabById(id);return c?c.nombre:'—';};

const cabColorOf=id=>CAB_COLORS[Math.max(0,cabinets.findIndex(c=>c.id===id))%CAB_COLORS.length];

const eqsOf=cabId=>equipmentData.filter(e=>e.cabId===cabId);

const cabUsed=id=>eqsOf(id).reduce((n,e)=>n+e.tamano,0);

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

const typeColor=ep=>ep.type==='CABLE'&&ep.extra.hex?ep.extra.hex:TYPE_COLOR[ep.type]||'#666';

const {
  baseColor,
  cableEnd,
  fmtDbm: fmt,
  roleOfEp: role,
  rankOfEp: rank,
  createOpticalModel,
} = ctx.pop.engineOpticalModel;

const {
  connOf,
  otherEnd,
  connColor,
  getTx,
  isOriginEp,
  domainOfOrigin,
  computeEnergy,
  chainOf,
  originsIn,
  originConnOf,
  chainDomain,
  activeDomains,
  canBeOrigin,
  odfPortColor,
  validateStep,
  canConnect,
  tryConnect,
} = createOpticalModel({
  getConnections: () => connections,
  getEpByKey: (k) => EP.get(k),
  mkEp,
  splitN,
  splitLoss,
  eqOf,
  epLabel,
  getOriginTx: (k) => originTx[k],
  getEquipColor: () => EQUIP_COLOR,
  nextConnId: () => ++connSeq,
  getTraces: () => (typeof traces !== 'undefined' ? traces : []),
  onBeforeMutate: () => { if (typeof pushUndoState === 'function') pushUndoState(); },
  onAfterConnect: (c, silent) => {
    if (!silent) logTrace('add', c);
    if (typeof triggerAutoSave === 'function') triggerAutoSave();
  },
});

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


function showLineMenu(id,x,y){

  const c=connections.find(k=>k.id===id);if(!c)return;lastMenu={id,x,y};

  const islands = ctx.services.ui;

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
  const islands = ctx.services.ui;
  if (islands && typeof islands.closeLineMenu === 'function') {
    islands.closeLineMenu();
  }
  const m=$('lineMenu');
  if(m)m.classList.add('hidden');
};

const selCls=ep=>`${tl(ep)} ${isOriginEp(ep)?'is-origin':''} ${selectedEndpoint&&selectedEndpoint.key===ep.key?'sel':''} ${(forcedOrigin&&forcedOrigin.key===ep.key)||(session&&session.origin.key===ep.key&&!connOf(ep))?'org':''} ${connOf(ep)?'linked':''}`;

const lcStyle=ep=>{const c=connOf(ep);return c?`--lc:${connColor(c)};`:''};



/* ---------- línea ortogonal con esquinas redondeadas, borde negro ---------- */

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
            askConfirm('Cortar conexión activa',[
              'Esta línea entre ',
              domEl('b',{text:epLabel(c.from)}),
              ' y ',
              domEl('b',{text:epLabel(c.to)}),
              ' transporta señal activa hacia elementos dependientes.',
              domEl('br'),
              '¿Confirmas desconectarla?',
            ],'CORTAR', doCut);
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

const {
  cableDestinations,
  hiloChip,
  goCab,
  renderCables,
  selectCable,
  selectCab,
  renderCabBar,
  rportEl,
  renderRackView,
  scrEls,
  railEl,
  eqBtnsEl,
  oltChassis,
  chassis,
  odfChassis,
  toggleODFFaceB,
  rackAnchor,
  rackPoints,
  clearOverlay,
  rackHas,
  drawRackCables,
} = ctx.pop.createRackViewController({
  getById: $,
  getCabinets: () => cabinets,
  getCables: () => cables,
  getEquipmentData: () => equipmentData,
  getConnections: () => connections,
  getCurrentCabId: () => currentCabId,
  setCurrentCabId: (id) => { currentCabId = id; },
  getCurrentCableId: () => currentCableId,
  setCurrentCableId: (id) => { currentCableId = id; },
  getCurrentView: () => currentView,
  getTorchLock: () => (typeof torchLock !== 'undefined' ? torchLock : null),
  getBandejasCerradas: () => dyn.bandejasCerradas,
  cabById,
  cabNameOf,
  cabUsed,
  eqsOf,
  eqOf,
  cableById,
  cableUsedCount,
  hiloInfo,
  hiloEp,
  mkEp,
  connOf,
  otherEnd,
  typeColor,
  odfPortColor,
  epLabel,
  splitN,
  selCls: (ep) => selCls(ep),
  lcStyle: (ep) => lcStyle(ep),
  eqBadgesNodes,
  lineR: (c) => lineR(c),
  addConnGroup: (svg, pts, c, r, glow, epKey) => addConnGroup(svg, pts, c, r, glow, epKey),
  flushChips: (svg) => flushChips(svg),
  buildPulse: () => buildPulse(),
  updateUI: () => updateUI(),
  redraw: () => redraw(),
});



/* =================== PANEL DINÁMICO =================== */

const dyn={scale:1,layout:{},link:null,nodeDrag:null,raf:0,waypoints:{},waypointDrag:null,puntoPendiente:null,activeKey:null,routes:{},hasSavedLayout:false,_wpFor:null,_layFor:null,bandejasCerradas:new Set(),_bdFor:null};
const dynView={l:0,t:0,loaded:false,_centeredOnce:false};

const {
  COLX,
  getStorageArmarioId,
  connKey,
  keyOfId,
  loadWaypoints,
  saveWaypoints,
  saveDynLayout,
  loadBandejas,
  saveBandejas,
  toggleDynBandejaOdf,
  toggleAllOdfTrays,
  loadDynLayout,
  selectDynCab,
  renderDyn,
  centrarDynArmario,
  dynAutoLayout,
  toggleDynCutMode,
  openAddSplitterQuick,
  hideOzDynNodeMenu,
  showOzDynNodeMenu,
  openCablePropsModal,
  applyZoom,
  saveDynView,
  restoreDynView,
  dynZoom,
  portCenter,
  soltarAnclasAutoDe,
  materializarCodos,
  routeDyn,
  drawDyn,
  drawWaypoints,
  addWaypointAt,
  depurarWaypoints,
} = ctx.pop.createDynViewController({
  getById: $,
  getDyn: () => dyn,
  getDynView: () => dynView,
  getCurrentArmarioId: () => ctx.pop.currentArmarioId,
  getCurrentCabId: () => currentCabId,
  getCurrentView: () => currentView,
  getDynCab: () => dynCab,
  setDynCab: (id) => { dynCab = id; },
  getCabinets: () => cabinets,
  getCables: () => cables,
  getEquipmentData: () => equipmentData,
  getConnections: () => connections,
  getEnergy: () => energy,
  getForcedOrigin: () => forcedOrigin,
  getSession: () => (typeof session !== 'undefined' ? session : null),
  getTorchDir: () => (typeof torch !== 'undefined' ? torch.dir : null),
  setTorch: (d) => setTorch(d),
  getFibraInspector: () => ctx.services.fibraInspector,
  tipOf,
  setOzTip,
  showOzDynTip,
  hideOzDynTip,
  openDynModal,
  closeDynModal,
  openModal: () => openModal(),
  syncAddModal: () => syncAddModal(),
  hideLineMenu,
  openEditModal: (id) => openEditModal(id),
  moveCable: (id) => moveCable(id),
  deleteCable: (id) => deleteCable(id),
  moveEquipment: (id) => moveEquipment(id),
  deleteEquipment: (id) => deleteEquipment(id),
  cableById,
  hiloInfo,
  hiloEp,
  mkEp,
  connOf,
  connColor,
  isOriginEp,
  getTx,
  splitN,
  splitLoss,
  tl: (ep) => tl(ep),
  getEqTags,
  eqTagsNodes,
  lineR: (c) => lineR(c),
  addConnGroup: (svg, pts, c, r, glow) => addConnGroup(svg, pts, c, r, glow),
  flushChips: (svg) => flushChips(svg),
  buildPulse: () => buildPulse(),
  renderTreeView: () => renderTreeView(),
  renderRackView,
  toast,
  updateUI: () => updateUI(),
});

ctx.pop.centrarDynArmario=centrarDynArmario;
ctx.pop.toggleDynCutMode=toggleDynCutMode;
ctx.pop.openAddSplitterQuick=openAddSplitterQuick;
ctx.pop.showOzDynNodeMenu=showOzDynNodeMenu;
ctx.pop.hideOzDynNodeMenu=hideOzDynNodeMenu;
ctx.pop.openCablePropsModal=openCablePropsModal;

/* ---------- LINTERNA (izq/der) y TRAZABILIDAD AL PASAR EL CURSOR · Panel dinámico ---------- */

const torch={dir:null};
let torchLock=null;

const {
  hov,
  torchSvgEl,
  torchCursor,
  applyTorchState,
  setTorch,
  partnersOf,
  epLuz,
  epRank,
  connFlow,
  torchFill,
  torchSetLock,
  torchClear,
  torchSanitize,
  torchTrace,
  tl,
  pasosNodes,
  renderTorchWin,
  applyTorchMarks,
  hoverEl,
  hideHoverTrace,
  showHoverMsg,
  placeHover,
  traceOfConn,
  showHoverTrace,
} = ctx.pop.createTorchTraceController({
  getById: $,
  getUiBridge: () => ctx.services.ui,
  getLuzGlobal: () => ctx.modules.FTTHLuzGlobal,
  getTorch: () => torch,
  getTorchLock: () => torchLock,
  setTorchLock: (lock) => { torchLock = lock; ctx.pop.torchLock = lock; },
  getEpByKey: (k) => EP.get(k),
  getConnections: () => connections,
  getEnergy: () => energy,
  getTraces: () => traces,
  getSession: () => session,
  getMatrixOpenPanels: () => matrixOpenPanels,
  getMatrixOpenCabs: () => matrixOpenCabs,
  isLuzDesdePadre: () => Boolean(ctx.pop.__luzDesdePadre),
  post: (t, p) => { if (typeof post === 'function') post(t, p); },
  mkEp,
  oppFace: (ep) => oppFace(ep),
  splitN,
  cableById,
  hiloInfo,
  eqOf,
  epLabel,
  connOf,
  chainOf,
  originConnOf,
  chainDomain,
  portXEst: (ep) => portXEst(ep),
  pulseItems: () => pulseItems(),
  chainDirection: (r) => chainDirection(r),
  metroRowsNodes: (t, live) => metroRowsNodes(t, live),
  lightEnsure: () => lightEnsure(),
  toast,
  updateUI: () => updateUI(),
});

ctx.pop.setTorch = setTorch;
ctx.pop.torch = torch;
ctx.pop.torchSetLock = torchSetLock;
ctx.pop.torchClear = torchClear;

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

    if(typeof ctx.pop.v25SelectElement === 'function'){
      const k=cableById(id);
      const eq=!k?equipmentData.find(e=>String(e.id)===String(id)):null;
      ctx.pop.v25SelectElement(k || eq);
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

let matrixOpenPanels=new Set(),matrixOpenCabs=new Set();

const {
  routeHistory,
  matrixPort,
  matrixExpandAll,
  matrixCollapseAll,
  toggleMatrixCab,
  matrixCancelSelection,
  filterMatrixItems,
  setMatrixStatusFilter,
  applyMatrixFilters,
  hideCableConnMenu,
  showCableConnMenu,
  eliminarConexionDelMenu,
  editarTrazabilidadDelMenu,
  matrixCableCard,
  matrixCableCardBuffered,
  setMatrixCab,
  matrixOltPort,
  matrixEquipmentCard,
  toggleMatrixPanel,
  focusMatrixPanel,
  renderTreeView,
} = ctx.pop.createMatrixViewController({
  getById: $,
  getUiBridge: () => ctx.services.ui,
  getCabinets: () => cabinets,
  getCables: () => cables,
  getEquipmentData: () => equipmentData,
  getConnections: () => connections,
  getTraces: () => traces,
  getTraceLog: () => traceLog,
  getSession: () => session,
  getCurrentView: () => currentView,
  switchView: (v) => switchView(v),
  getMatrixCab: () => matrixCab,
  setMatrixCab: (id) => { matrixCab = id; },
  getMatrixOpenPanels: () => matrixOpenPanels,
  setMatrixOpenPanels: (s) => { matrixOpenPanels = s; },
  getMatrixOpenCabs: () => matrixOpenCabs,
  setMatrixOpenCabs: (s) => { matrixOpenCabs = s; },
  getMatrixClosedBuffers: () => ctx.pop.matrixClosedBuffers || new Set(),
  getBandejasCerradas: () => dyn.bandejasCerradas,
  clearSelection: () => { selectedEndpoint = null; forcedOrigin = null; },
  cabNameOf,
  cabColorOf,
  cabUsed,
  eqsOf,
  cableUsedCount,
  hiloInfo,
  hiloInfoWithBuffers: (k, i) => ctx.pop.hiloInfo(k, i),
  hiloEp,
  mkEp,
  connOf,
  epLabel,
  splitN,
  splitLoss,
  rportEl,
  tl: (ep) => tl(ep),
  eqTagsNodes,
  traceOfConn: (cid) => traceOfConn(cid),
  traceNodes: (t) => traceNodes(t),
  torchTrace: (t) => torchTrace(t),
  metroRowsNodes: (t, live) => metroRowsNodes(t, live),
  rightClickEndpoint: (ep) => rightClickEndpoint(ep),
  setTorchDirAndLock: (dir, cid) => {
    torch.dir = dir;
    applyTorchState();
    torchSetLock({ cid });
  },
  removeConnection,
  startContinue: (origin, opt) => startContinue(origin, opt),
  toast,
  updateUI: () => updateUI(),
});



/* =================== TRAZABILIDAD VIVA + SESIÓN DE EDICIÓN =================== */

const traces=[];let traceSeq=0;
let session=null;

const {
  oppFace,
  isSplitOut,
  startsAsOrigin,
  openEnds,
  sessionDomain,
  powerAtOpenEnd,
  traceNodes,
  portXEst,
  chainDirection,
  traceCrumbsNodes,
  metroRowsNodes,
  toggleDock,
  renderDock,
  beginSession,
  startContinue,
  rightClickEndpoint,
  sessionClick,
  sessionStep,
  addExt,
  undoStep,
  finishSession,
  cancelSession,
  clearHistory,
  sessionSanitize,
  closeSignal,
  askSignal,
  renderEditBar,
  applySessionMarks,
} = ctx.pop.createTraceSessionController({
  getById: $,
  getUiBridge: () => ctx.services.ui,
  getEpByKey: (k) => EP.get(k),
  getConnections: () => connections,
  setConnections: (next) => { connections = next; },
  getEnergy: () => energy,
  getTraces: () => traces,
  nextTraceId: () => ++traceSeq,
  getTraceLog: () => traceLog,
  getSession: () => session,
  setSession: (s) => { session = s; },
  getCabinetsCount: () => cabinets.length,
  getDynLayout: () => dyn.layout,
  getColX: () => COLX,
  mkEp,
  eqById,
  eqOf,
  cableById,
  cabNameOf,
  cabColorOf,
  epLabel,
  connOf,
  chainOf,
  originsIn,
  originConnOf,
  chainDomain,
  getTx,
  splitLoss,
  tryConnect,
  pulseItems: () => pulseItems(),
  hideLineMenu,
  showLineMenu,
  toast,
  updateUI: () => updateUI(),
  renderTreeView,
  triggerAutoSave: () => { if (typeof triggerAutoSave === 'function') triggerAutoSave(); },
});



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

const {
  openModal,
  closeModal,
  onCatalogoTipoChange,
  cargarCatalogoParaTipo,
  syncAddModal,
  handleSaveEquipment,
  powerPorts,
  openEditModal,
} = ctx.pop.createEquipModalsController({
  getById: $,
  getProjectId: () => ctx.services.project.getId(),
  getCurrentArmarioId: () => (typeof currentArmarioId !== 'undefined' && currentArmarioId ? currentArmarioId : ctx.pop.currentArmarioId),
  getStorageArmarioId,
  getCatalogTypes: () => ctx.pop.catalogTypes || {},
  setCatalogTypes: (map) => { ctx.pop.catalogTypes = map; },
  getMapaColoresEtiquetas: () => ctx.pop._mapaColoresEtiquetas,
  getSplitterInspector: () => ctx.services.splitterInspector,
  invalidateCaches: (popId) => {
    if (ctx.pop.armarioDataCache && typeof ctx.pop.armarioDataCache.delete === 'function') {
      ctx.pop.armarioDataCache.delete(String(popId));
    }
    if (ctx.pop.nodeCache && typeof ctx.pop.nodeCache.delete === 'function') {
      ctx.pop.nodeCache.delete(Number(popId));
    }
  },
  setEdTabHook: (fn) => { ctx.pop._setEdTab = fn; },
  setRemoveModalTagHook: (fn) => { ctx.pop._removeModalTag = fn; },
  getCabinets: () => cabinets,
  getEquipmentData: () => equipmentData,
  getConnections: () => connections,
  getCurrentView: () => currentView,
  getCurrentCabId: () => currentCabId,
  setCurrentCabId: (id) => { currentCabId = id; },
  getMatrixCab: () => matrixCab,
  cabById,
  cabUsed,
  eqById,
  mkEp,
  connOf,
  getTx,
  setOriginTx: (k, v) => { originTx[k] = v; },
  splitLoss,
  openDynModal,
  closeDynModal,
  renderDyn,
  toast,
  updateUI,
});

const openPowerModal=openEditModal;

/* ---- gabinetes ---- */

const {
  openCabModal,
  deleteCabinet,
  openCableModal,
  moveCable,
  deleteCable,
  attachedCables,
  cableOtherUsers,
  moveEquipment,
  deleteEquipment,
} = ctx.pop.createCabCableModalsController({
  getById: $,
  getCabinets: () => cabinets,
  setCabinets: (next) => { cabinets = next; },
  getCables: () => cables,
  setCables: (next) => { cables = next; },
  getEquipmentData: () => equipmentData,
  setEquipmentData: (next) => { equipmentData = next; },
  getConnections: () => connections,
  getSession: () => session,
  getCurrentView: () => currentView,
  getCurrentCabId: () => currentCabId,
  setCurrentCabId: (id) => { currentCabId = id; },
  getCurrentCableId: () => currentCableId,
  setCurrentCableId: (id) => { currentCableId = id; },
  getMatrixCab: () => matrixCab,
  setMatrixCab: (id) => { matrixCab = id; },
  getDynCab: () => dynCab,
  setDynCab: (id) => { dynCab = id; },
  getMatrixOpenPanels: () => matrixOpenPanels,
  deleteDynLayoutKey: (id) => { delete dyn.layout[id]; },
  cabById,
  cabNameOf,
  cabUsed,
  eqsOf,
  eqOf,
  cableById,
  cableUsedCount,
  openDynModal,
  closeDynModal,
  askConfirm,
  askSelect,
  removeConnection,
  publicarLienzoSiCambio: (d) => { if (typeof publicarLienzoSiCambio === 'function') publicarLienzoSiCambio(d); },
  triggerAutoSave: () => { if (typeof triggerAutoSave === 'function') triggerAutoSave(); },
  post: (t, p) => { if (typeof post === 'function') post(t, p); },
  listaDeConexiones: () => (typeof listaDeConexiones === 'function' ? listaDeConexiones() : []),
  toast,
  updateUI: () => updateUI(),
});

window.addEventListener('resize',redraw);

let commOn=false;
const {
  pulseItems,
  lightTick,
  lightEnsure,
  buildPulse,
  renderCommLegend,
  toggleComm,
  editOltSlot,
} = ctx.pop.createPulseCommController({
  getById: $,
  getUiBridge: () => ctx.services.ui,
  getConnections: () => connections,
  getEnergy: () => energy,
  getEpByKey: (k) => EP.get(k),
  getEquipmentData: () => equipmentData,
  getStorageArmarioId,
  mkEp,
  oppFace,
  connOf,
  chainDirection,
  redraw: () => redraw(),
  updateUI: () => updateUI(),
  toast,
  onCommChange: (v) => { commOn = v; ctx.pop.commOn = v; },
});



['eqTipo','eqClase','eqRatio'].forEach(id=>$(id).addEventListener('change',()=>{if(id!=='eqTipo'&&$('eqTipo').value==='SPLITTER')$('eqNombre').value=splitName($('eqClase').value,$('eqRatio').value);syncAddModal();}));

ctx.pop.onEngineLoad = () => { switchView('dyn'); updateUI(); };





// --- ADAPTADOR MAPOLT NATIVO ---

(function () {

  'use strict';

  var _mapaColoresEtiquetas = ctx.pop._mapaColoresEtiquetas || (ctx.pop._mapaColoresEtiquetas = new Map());



  function post(type, payload, requestId) {

    if (typeof ctx.pop.__v25DespachadorNativo === 'function') {

      ctx.pop.__v25DespachadorNativo(type, payload, requestId);

    }

  }



  let puertosPorEquipo = new Map();   // equipoId -> [puerto, ...] en orden de creación

  let fibrasPorCable = new Map();     // cableId -> [{ n, fibraId, extremo }, ...]

  let etiquetasPorEquipo = new Map(); // equipoId -> Map(etiqueta normalizada -> puertoId)

  let tiposPorId = new Map();         // tipo_id -> tipo del catálogo (con sus propiedades)



  function construirIndices(ports, fibers) {
    const res = construirIndicesPuertosFibras(ports, fibers);
    puertosPorEquipo = res.puertosPorEquipo;
    fibrasPorCable = res.fibrasPorCable;
  }

  /** Puerto real que corresponde a la etiqueta que pinta el HTML v25. */

  function puertoIdDe(ep) {
    const eq = typeof eqById === 'function' ? eqById(ep.eqId) : null;
    const props = eq ? (eq.propiedades || null) : null;
    return resolverPuertoId(ep, puertosPorEquipo, etiquetasPorEquipo, props);
  }

  function fibraDe(ep) {
    return resolverFibraDe(ep, fibrasPorCable);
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
    ctx.pop._rawMapOltData = data;

    if (data.catalogTypes) {

      ctx.pop.catalogTypes = data.catalogTypes;

      if (typeof ctx.pop.syncAddModal === 'function') {

        try { ctx.pop.syncAddModal(); } catch (_) {}

      }

    }

    if (Array.isArray(data.etiquetas_catalogo)) {
      ctx.pop._catalogoEtiquetas = data.etiquetas_catalogo;
      ctx.pop._catalogoEtiquetas = data.etiquetas_catalogo;
      const mapa = ctx.pop._mapaColoresEtiquetas || (ctx.pop._mapaColoresEtiquetas = new Map());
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
    if (typeof ctx.pop.toast === 'function' && manual) {
      if (ok) {
        ctx.pop.toast(`✓ ${Number(resultado.guardadas) || 0} conexión(es) guardadas en Map OLT.`);
      } else {
        ctx.pop.toast((resultado && resultado.error) || 'No se pudo guardar en Map OLT.', 'err');
      }
    }
  }

  ctx.pop.handleSaveResult = function (requestId, resultado) {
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



  const originalSaveEquipment = ctx.pop.handleSaveEquipment;

  ctx.pop.handleSaveEquipment = function (event) {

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



  const originalTryConnect = ctx.pop.tryConnect;

  ctx.pop.tryConnect = function (from, to, asOrigin, options) {

    const result = originalTryConnect(from, to, asOrigin, options);

    if (result && result.ok) {

      triggerAutoSave();

    }

    return result;

  };



  const originalRemoveConn = ctx.pop.removeConnection;

  ctx.pop.removeConnection = function (id) {

    if (typeof originalRemoveConn === 'function') originalRemoveConn(id);

    triggerAutoSave();

  };



  /* ── Eliminar equipo / cable: el v25 solo borraba en MEMORIA ───────────────

     Por eso el elemento «volvía» al cerrar y abrir el diagrama. Aquí se manda

     al padre, que lo borra en el BACKEND y recarga los datos del nodo. */

  ctx.pop.deleteEquipment = function (id) {

    if (typeof session !== 'undefined' && session) {

      toast('Finaliza la trazabilidad en curso antes de eliminar equipos.', 'err');

      return;

    }

    const eq = equipmentData.find((e) => String(e.id) === String(id));

    if (!eq) return;

    const n = connections.filter((c) => String(c.from.eqId) === String(eq.id)

      || String(c.to.eqId) === String(eq.id)).length;

    const confirmMsg = n > 0
      ? ['¿Eliminar ',domEl('b',{text:eq.nombre}),'?',domEl('br'),domEl('small',{style:'color:#d97706;font-size:11px;',text:`Se desconectará(n) automáticamente su(s) ${n} conexión(es) activa(s).`})]
      : ['¿Eliminar ',domEl('b',{text:eq.nombre}),` de ${cabNameOf(eq.cabId)}?`];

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



  ctx.pop.deleteCable = function (id) {

    const k = cableById(id);

    if (!k) return;

    const n = cableUsedCount(k);

    const confirmMsg = n > 0
      ? ['¿Quitar ',domEl('b',{text:k.nombre}),` (${k.hilos} hilos) de este armario?`,domEl('br'),domEl('small',{style:'color:#d97706;font-size:11px;',text:`Se desconectará(n) automáticamente su(s) ${n} hilo(s) conectado(s).`})]
      : ['¿Quitar ',domEl('b',{text:k.nombre}),` (${k.hilos} hilos) de este armario? El cable sigue existiendo en el mapa; solo se suelta de este nodo.`];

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



  ctx.pop.openCableModal = async function () {
    const idsEnDiagrama = new Set(cables.map(c => Number(c.id)));
    const armarioId = Number(currentArmarioId || (ctx.pop._rawMapOltData && ctx.pop._rawMapOltData.armario_id) || 130);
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

    if (ctx.pop._rawMapOltData && Array.isArray(ctx.pop._rawMapOltData.cables_divisibles)) {
      ctx.pop._rawMapOltData.cables_divisibles.forEach(agregarDivisible);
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

    const unadded=Array.from(porId.values()).filter(c=>!idsEnDiagrama.has(Number(c.id)));
    const optNodes=unadded.length
      ? unadded.map(c=>v25eOpcion(c.id,`${c.nombre} · ${c.hilos} hilos`,false))
      : [domEl('option',{disabled:true,selected:true,text:'(Todos los cables ya están en el diagrama)'})];

    openDynModal(domEl('div',{class:'modal',style:'width:450px'},
      domEl('h2',null,
        domEl('span',{text:'Cable real de Map OLT'}),
        domEl('span',{style:'cursor:pointer',attrs:{'data-v25e-click':'close-dyn-modal'},text:'✕'})),
      domEl('div',{class:'bd'},
        domEl('div',null,
          domEl('label',{text:'Seleccione un cable ya existente'}),
          domEl('select',{id:'mapoltCableSelect'},...optNodes)),
        domEl('div',{style:'font-size:10px;color:#555',text:unadded.length?'Selecciona un cable para incorporarlo al diagrama.':'No hay cables pendientes: todos los cables existentes ya forman parte del diagrama.'})),
      domEl('div',{class:'ft'},
        domEl('button',{class:'btn',id:'kNo',text:'CANCELAR'}),
        domEl('button',{class:'btn dark',id:'kOk',disabled:!unadded.length,style:unadded.length?'':'opacity:0.5;cursor:not-allowed;',text:'USAR CABLE'}))));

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
        if (ctx.pop.armarioDataCache) ctx.pop.armarioDataCache.delete(String(armarioId));
        if (typeof ctx.pop.cargarDatosNodo === 'function') {
          const nuevosDatos = await ctx.pop.cargarDatosNodo(armarioId);
          applyMapOltData(nuevosDatos);
        } else if (typeof ctx.pop.cargarDatosNodo === 'function') {
          const nuevosDatos = await ctx.pop.cargarDatosNodo(armarioId);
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

    const origTorchLock = ctx.pop.torchSetLock;

    if (typeof origTorchLock === 'function') {

      ctx.pop.torchSetLock = function (target) {

        const res = origTorchLock.apply(this, arguments);

        // Si la luz la ordenó el mapa/caja (sincronización), NO se devuelve

        // eco al padre: evita el bucle que pisaba el hilo elegido.

        if (ctx.pop.__luzDesdePadre) return res;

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

              const url = ('/api/traza-luz?' + q.toString());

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

          if (pEp && typeof ctx.pop.torchSetLock === 'function') {

            ctx.pop.torchSetLock({ ep: pEp });

          }

        } catch (_) {}

      });

    }



    const origTorchClear = ctx.pop.torchClear;

    if (typeof origTorchClear === 'function') {

      ctx.pop.torchClear = function () {

        const res = origTorchClear.apply(this, arguments);

        if (!ctx.pop.__luzDesdePadre) { try { post('torch-unlock', {}); } catch (_) {} }

        return res;

      };

    }



    const origToggleComm = ctx.pop.toggleComm;

    if (typeof origToggleComm === 'function') {

      ctx.pop.toggleComm = function () {

        const res = origToggleComm.apply(this, arguments);

        try { post('comm-toggle', { commOn: !!ctx.pop.commOn }); } catch (_) {}

        return res;

      };

    }

  }





  (function protegerTrazaExterna() {

    const orig = ctx.pop.torchSanitize;

    if (typeof orig !== 'function') return;

    ctx.pop.torchSanitize = function () {

      try { if (typeof torchLock !== 'undefined' && torchLock && torchLock.__externo) return; } catch (_) {}

      return orig.apply(this, arguments);

    };

  })();



  function sincronizarLuzDesdePadre(luzEstado) {

    if (!luzEstado) {

      if (ctx.modules.FTTHLuzGlobal && typeof ctx.modules.FTTHLuzGlobal.getEstado === 'function') {

        luzEstado = ctx.modules.FTTHLuzGlobal.getEstado();

      }

    }

    const lockActual = (() => { try { return typeof torchLock !== 'undefined' ? torchLock : null; } catch (_) { return null; } })();

    ctx.pop.__luzDesdePadre = true;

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

          ctx.pop.torchLock = null;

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

      ctx.pop.__luzDesdePadre = false;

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

        ctx.pop.currentArmarioId = currentArmarioId;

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

  const {
    guardarEstadoArmario,
    restaurarEstadoArmario,
  } = ctx.pop.createArmarioStateController({
    getArmarioId: () => currentArmarioId,
    setArmarioId: (id) => { currentArmarioId = id; },
    getStorageArmarioId: () => (typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : null),
    getCurrentView: () => (typeof currentView !== 'undefined' ? currentView : 'dyn'),
    switchView: (v) => { if (typeof switchView === 'function') switchView(v); },
    saveDynLayout: () => { if (typeof saveDynLayout === 'function') saveDynLayout(); },
    saveWaypoints: () => { if (typeof saveWaypoints === 'function') saveWaypoints(); },
    saveDynView: () => { if (typeof saveDynView === 'function') saveDynView(); },
    getMatrixClosedBuffers: () => ctx.pop.matrixClosedBuffers,
    setMatrixClosedBuffers: (s) => { ctx.pop.matrixClosedBuffers = s; },
    getDynClosedBuffers: () => ctx.pop.dynClosedBuffers,
    setDynClosedBuffers: (s) => { ctx.pop.dynClosedBuffers = s; },
    getRackClosedBuffers: () => ctx.pop.rackClosedBuffers,
    setRackClosedBuffers: (s) => { ctx.pop.rackClosedBuffers = s; },
    getMatrixOpenPanels: () => (typeof matrixOpenPanels !== 'undefined' ? matrixOpenPanels : undefined),
    getMatrixOpenCabs: () => (typeof matrixOpenCabs !== 'undefined' ? matrixOpenCabs : undefined),
    getDyn: () => (typeof dyn !== 'undefined' ? dyn : undefined),
    getDynView: () => (typeof dynView !== 'undefined' ? dynView : undefined),
    publicarLienzoSiCambio: () => publicarLienzoSiCambio(),
  });



    /* ── EIA-598-A BUFFER & FIBER STANDARDS (MODELO A) ───────────────────────── */

  ctx.pop.matrixClosedBuffers = ctx.pop.matrixClosedBuffers || new Set();
  ctx.pop.dynClosedBuffers = ctx.pop.dynClosedBuffers || new Set();
  ctx.pop.hiloInfo = hiloInfoConBuffer;

  // MODELO A PARA LA MATRIZ: Cables agrupados en BUFFERS con alto contraste

  ctx.pop.toggleMatrixBufferUI = function (header, cableId, bufferNum) {

    const key = `${cableId}-${bufferNum}`;

    if (ctx.pop.matrixClosedBuffers.has(key)) {

      ctx.pop.matrixClosedBuffers.delete(key);

    } else {

      ctx.pop.matrixClosedBuffers.add(key);

    }

    guardarEstadoArmario();

    if (typeof renderTreeView === 'function') renderTreeView();

  };



  ctx.pop.matrixExpandBuffers = function (cableId, totalBuffers, expand) {

    for (let b = 1; b <= totalBuffers; b++) {

      const key = `${cableId}-${b}`;

      if (expand) ctx.pop.matrixClosedBuffers.delete(key);

      else ctx.pop.matrixClosedBuffers.add(key);

    }

    guardarEstadoArmario();

    if (typeof renderTreeView === 'function') renderTreeView();

  };



  ctx.pop.matrixCableCard = matrixCableCardBuffered;



  // MODELO A PARA PAPEL DINÁMICO: Cable con sub-cabeceras de BUFFER con alto contraste

  ctx.pop.toggleDynBufferUI = function (header, cableId, bufferNum) {

    const key = `${cableId}-${bufferNum}`;

    if (ctx.pop.dynClosedBuffers.has(key)) {

      ctx.pop.dynClosedBuffers.delete(key);

    } else {

      ctx.pop.dynClosedBuffers.add(key);

    }

    guardarEstadoArmario();

    if (typeof renderDyn === 'function') renderDyn();

  };



  

  // Inyectar estilos para scrollbars finas y transparentes que no tapen puertos

  inyectarEstilosScrollbar();



  function centrarDynWorld() {
    if (typeof ctx.pop.centrarDynArmario === 'function') {
      ctx.pop.centrarDynArmario(false);
    }
  }

  const aplicarLimpiezaUI = () => {
    ctx.pop.engineUiCleanup.aplicarLimpiezaUI(Array.isArray(cabinets) ? cabinets.length : 0);
  };

  /* ── RACK LEFT PANEL: Buffer grouping (same visual as Papel Dinámico) ────── */

  ctx.pop.rackClosedBuffers = ctx.pop.rackClosedBuffers || new Set();

  ctx.pop.toggleRackBufferUI = function (cableId, bufferNum) {
    const key = cableId + '-' + bufferNum;
    if (ctx.pop.rackClosedBuffers.has(key)) {
      ctx.pop.rackClosedBuffers.delete(key);
    } else {
      ctx.pop.rackClosedBuffers.add(key);
    }
    guardarEstadoArmario();
    if (typeof renderCables === 'function') renderCables();
  };

  const originalRenderCables = ctx.pop.renderCables;

  ctx.pop.renderCables = function () {
    if (typeof originalRenderCables === 'function') originalRenderCables();
    ctx.pop.engineUiCleanup.aplicarBuffersRackCables({
      getCurrentCable: () => (typeof currentCableId !== 'undefined' ? cableById(currentCableId) : null),
      getRackClosedBuffers: () => ctx.pop.rackClosedBuffers,
      hiloInfo: (k, i) => ctx.pop.hiloInfo(k, i),
      hiloEp,
      selCls: typeof selCls === 'function' ? selCls : undefined,
      lcStyle: typeof lcStyle === 'function' ? lcStyle : undefined,
      hiloChip: typeof hiloChip === 'function' ? hiloChip : undefined,
      applySessionMarks: typeof applySessionMarks === 'function' ? applySessionMarks : undefined,
      redraw: typeof redraw === 'function' ? redraw : undefined,
    });
  };



  // Hook into updateUI to apply our cleanup after each render

  const originalUpdateUI = ctx.pop.updateUI;

  ctx.pop.updateUI = function () {

    if (typeof originalUpdateUI === 'function') originalUpdateUI();

    setTimeout(aplicarLimpiezaUI, 50);

  };



  // Also hook into switchView to apply cleanup when switching views

  const originalSwitchView = ctx.pop.switchView;

  ctx.pop.switchView = function (v) {

    if (typeof originalSwitchView === 'function') originalSwitchView(v);

    guardarEstadoArmario();

    setTimeout(aplicarLimpiezaUI, 80);

  };



  // Initial cleanup on load

  setTimeout(aplicarLimpiezaUI, 200);



  post('ready');

  ctx.pop.applyMapOltData = applyMapOltData;

  ctx.pop.sincronizarLuzDesdePadre = sincronizarLuzDesdePadre;

  ctx.services.events.addEventListener('ftth:luz-actualizada', (e) => {

    if (ctx.pop.__despachandoLuzNativa) return;

    if (e.detail && e.detail.fuente === 'armario') return;

    sincronizarLuzDesdePadre(e.detail);

  });

  ctx.services.events.addEventListener('ftth:luz-apagada', () => {

    if (ctx.pop.__despachandoLuzNativa) return;

    ctx.pop.__luzDesdePadre = true;

    try {

      if (typeof torchClear === 'function') torchClear();

    } finally {

      ctx.pop.__luzDesdePadre = false;

    }

  });



  ctx.pop.MapOltV25 = { applyMapOltData, sendAllConnections, ensureSaveButton, pedirGuardado };

})();



setTimeout(makeModalsDraggable, 500);


const _dynUndoCtrl = ctx.pop.createDynUndoController({
  getState: () => ({
    connections,
    traces,
    connSeq,
    traceSeq,
    originTx: typeof originTx !== 'undefined' ? originTx : {},
    waypoints: dyn && dyn.waypoints ? dyn.waypoints : {},
  }),
  applyState: (snap) => {
    connections = snap.connections;
    traces = snap.traces;
    if (snap.connSeq) connSeq = snap.connSeq;
    if (snap.traceSeq) traceSeq = snap.traceSeq;
    if (snap.originTx && typeof originTx !== 'undefined') originTx = snap.originTx;
    if (snap.waypoints && dyn) dyn.waypoints = snap.waypoints;
  },
  getById: $,
  toast,
  updateUI,
  triggerAutoSave: () => { if (typeof triggerAutoSave === 'function') triggerAutoSave(); },
  closeDynModal,
  closeModal,
  hideOzDynNodeMenu,
  hideLineMenu,
  hideCableConnMenu,
  isCutMode: () => Boolean(typeof dyn !== 'undefined' && dyn && dyn.cutMode),
  toggleDynCutMode,
  hasSession: () => Boolean(typeof session !== 'undefined' && session),
  cancelSession,
  closeArmarioProps: () => {
    if (ctx.services.armarioProps && typeof ctx.services.armarioProps.cerrar === 'function') {
      ctx.services.armarioProps.cerrar();
    } else if ($('popPropArmarioOverlay')) {
      $('popPropArmarioOverlay').classList.add('hidden');
    }
  },
});
const captureDynSnapshot = _dynUndoCtrl.captureDynSnapshot;
const pushUndoState = _dynUndoCtrl.pushUndoState;
const dynUndo = _dynUndoCtrl.dynUndo;
const dynRedo = _dynUndoCtrl.dynRedo;
const applyDynSnapshot = _dynUndoCtrl.applyDynSnapshot;
const updateUndoRedoBtns = _dynUndoCtrl.updateUndoRedoBtns;
ctx.pop.pushUndoState = pushUndoState;
ctx.pop.dynUndo = dynUndo;
ctx.pop.dynRedo = dynRedo;
ctx.pop.updateUndoRedoBtns = updateUndoRedoBtns;

/* ---- LOCALIZADOR OTDR EN ARMARIO / POP (PAPEL DINAMICO) ---- */
function triggerOtdrArmario(dir, connId, cableId) {
  const aid = (typeof currentArmarioId !== 'undefined' && currentArmarioId)
    ? currentArmarioId
    : (typeof getStorageArmarioId === 'function' ? getStorageArmarioId() : (ctx.pop.currentArmarioId || 130));
  if (typeof ctx.pop.triggerOtdrArmarioImpl === 'function') {
    ctx.pop.triggerOtdrArmarioImpl(dir, connId, cableId, {
      armarioId: aid,
      cables: Array.isArray(cables) ? cables : [],
      connections: typeof connections !== 'undefined' && Array.isArray(connections) ? connections : [],
      currentCableId: typeof currentCableId !== 'undefined' ? currentCableId : null,
      toast: typeof toast === 'function' ? toast : undefined,
      cerrarArmarioNativo: ctx.pop.cerrarArmarioNativo,
    });
  }
}
ctx.pop.triggerOtdrArmario = triggerOtdrArmario;
