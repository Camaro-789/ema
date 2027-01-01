/**
 * initEngine.ts
 * Motor nativo completo del Armario (POP v25) en TypeScript estricto.
 * Reemplaza definitivamente a `frontend/js/pop/v25-nativo-engine.js`
 * componiendo todos los controladores modulares de `ui/src/lib/pop/engine/**`.
 */
import { legacyContext } from '@/lib/legacy/registry'
import { applyCursor, syncCursorCssVars } from '@/lib/ui/cursors'
import { createUiIcon } from '@/lib/ui/icons'
import { hiloInfoConBuffer } from '../engineAdapterPure'
import {
  instalarDespachadorV25e,
  inyectarEstilosScrollbar,
  makeModalsDraggable,
  mkBtn,
  v25eSvgEl,
} from '../engineDom'
import { createDynModalController, createOzDynTipController } from '../engineModals'
import { triggerOtdrArmario } from '../engineOtdr'
import {
  CAB_COLORS,
  DOMAIN,
  LOSS,
  PULSE_LEN,
  SPLIT_LOSS,
  TYPE_COLOR,
  hiloInfo,
  midPoint,
  portInfo,
  powerState,
  roundedPath,
  v25eNum,
} from '../enginePure'
import {
  eqBadgesNodes as eqBadgesNodesTs,
  eqTagsNodes as eqTagsNodesTs,
  getEqTags,
  registrarColorEtiqueta,
} from '../engineTags'
import { createDynUndoController } from '../engineUndo'
import { createArmarioStateController } from './armarioState'
import { createCabCableModalsController } from './cabCableModals'
import { createDynViewController, type DynCableLike, type DynState, type DynViewScrollState } from './dynView'
import { installEngineInteractions } from './engineInteractions'
import { createEquipModalsController, type CatalogTipoItem } from './equipModals'
import { createMapOltAdapterController, type MapOltPayloadData } from './mapOltAdapter'
import { createMapOltLightSyncController, type ExternalTorchLock, type GlobalLightStateLike } from './mapOltLightSync'
import { createMatrixViewController } from './matrixView'
import {
  cableEnd,
  createOpticalModel,
  fmtDbm,
  type OpticalConnection,
  type OpticalDomain,
  type OpticalEndpoint,
  type OpticalEnergyEntry,
} from './opticalModel'
import { createPulseCommController } from './pulseComm'
import { createRackViewController, type RackCabinetLike, type RackEquipmentLike } from './rackView'
import { createTorchTraceController, type TorchState } from './torchTrace'
import { createTraceSessionController, type EditSessionRecord, type LiveTraceRecord } from './traceSession'
import { aplicarBuffersRackCables, aplicarLimpiezaUI } from './uiCleanup'

let installed = false

interface PopContextApi {
  [key: string]: unknown
  currentArmarioId?: string | number | null
  armarioDataCache?: Map<string, unknown>
  nodeCache?: Map<number, unknown>
  cargarDatosNodo?: (id: number | string) => Promise<MapOltPayloadData>
  cerrarArmarioNativo?: () => void
  v25SelectElement?: (item: unknown) => void
  catalogTypes?: Record<string, CatalogTipoItem[]>
  _rawMapOltData?: MapOltPayloadData | null
  _catalogoEtiquetas?: Array<{ nombre?: string; color?: string }>
  _mapaColoresEtiquetas?: Map<string, string>
  _setEdTab?: (tab: string) => void
  _removeModalTag?: (idx: number) => void
  __despachandoLuzNativa?: boolean
  __luzDesdePadre?: boolean
  __v25DespachadorNativo?: (
    type: string,
    payload?: Record<string, unknown>,
    requestId?: string
  ) => Promise<void>
  matrixClosedBuffers?: Set<string>
  dynClosedBuffers?: Set<string>
  rackClosedBuffers?: Set<string>
  commOn?: boolean
}

interface UiServiceApi {
  openLineMenu?: (opts: {
    x: number
    y: number
    connId: number
    fromLabel: string
    toLabel: string
    onLightLeft: () => void
    onLightRight: () => void
    onDelete: () => void
  }) => void
  closeLineMenu?: () => void
  openSignalConfig?: (opts: {
    epLabel: string
    initialType: OpticalDomain
    initialTx: number
    onConfirm: (sg: OpticalDomain, tx: number) => void
  }) => void
  closeSignalConfig?: () => void
  openSlotConfig?: (opts: {
    eqId: string | number
    slotIdx: number
    sNum: number
    tarjeta: string
    puertos: number
    potencia: number
    onSave: (data: { tarjeta: string; puertos: number; potencia: number }) => Promise<void>
  }) => void
  openTrace?: (payload: Record<string, unknown>) => void
  closeTrace?: () => void
  setCommData?: (datos: {
    commOn: boolean
    rows: Array<{ kind: string; txt: string; origin: string; end: string }>
  }) => void
}

interface TraceLogRow {
  n: number
  kind: string
  ts: Date
  connId: number
  origin: boolean
  from: string
  to: string
  fromKey: string
  fromType: string
  toType: string
  tx: number | null
}

export function initV25Engine(): void {
  if (installed) return
  installed = true

  const pop = legacyContext.pop as PopContextApi
  const services = legacyContext.services as {
    ui?: UiServiceApi
    project?: { getId?: () => number | string | null }
    fibraInspector?: { abrir?: (id: number) => void }
    splitterInspector?: {
      abrir?: (id: string | number, opts?: { elemId?: string | number; onUpdated?: () => void }) => void
    }
    armarioProps?: { cerrar?: () => void }
    events?: EventTarget
  }
  const modules = legacyContext.modules as {
    FTTHLuzGlobal?: {
      getEstado?: () => (GlobalLightStateLike & Record<string, unknown>) | null
      mostrarVentanaTorch?: (st: Record<string, unknown>) => void
    }
  }

  const $ = (id: string): HTMLElement | null => {
    const modal = document.getElementById('popModalV25Native')
    return (modal ? modal.querySelector<HTMLElement>(`#${id}`) : null) || document.getElementById(id)
  }

  // ---- Estado central del motor ----
  let cabinets: RackCabinetLike[] = [{ id: 'g1', nombre: 'Gabinete 1', tipo: 'Rack de piso 19"', u: 12 }]
  let cables: DynCableLike[] = []
  let equipmentData: RackEquipmentLike[] = []
  let currentCabId = 'g1'
  let currentCableId: string | number | null = 'C-GEN'
  let matrixCab = 'all'
  let dynCab = 'all'
  const EQUIP_COLOR = '#dae2e1'
  let originTx: Record<string, number> = {}
  let energy: Map<number, OpticalEnergyEntry> = new Map()
  let connections: OpticalConnection[] = []
  let connSeq = 0
  let selectedEndpoint: OpticalEndpoint | null = null
  let forcedOrigin: OpticalEndpoint | null = null
  let currentView = 'dyn'
  const EP = new Map<string, OpticalEndpoint>()
  const traceLog: TraceLogRow[] = []
  let traceN = 0
  let traces: LiveTraceRecord[] = []
  let traceSeq = 0
  let session: EditSessionRecord | null = null
  let matrixOpenPanels = new Set<string>()
  let matrixOpenCabs = new Set<string>()
  const torch: TorchState = { dir: null }
  let torchLock: ExternalTorchLock | null = null
  let commOn = false
  let currentArmarioId: string | null = null
  let lastMenu = { id: 0, x: 0, y: 0 }
  let toastTimer: ReturnType<typeof setTimeout> | null = null

  const dyn: DynState = {
    scale: 1,
    layout: {},
    link: null,
    nodeDrag: null,
    raf: 0,
    waypoints: {},
    waypointDrag: null,
    puntoPendiente: null,
    activeKey: null,
    routes: {},
    hasSavedLayout: false,
    _wpFor: null,
    _layFor: null,
    bandejasCerradas: new Set(),
    _bdFor: null,
  }
  const dynView: DynViewScrollState = { l: 0, t: 0, loaded: false, _centeredOnce: false }

  pop._mapaColoresEtiquetas = pop._mapaColoresEtiquetas || new Map<string, string>()
  pop.matrixClosedBuffers = pop.matrixClosedBuffers || new Set<string>()
  pop.dynClosedBuffers = pop.dynClosedBuffers || new Set<string>()
  pop.rackClosedBuffers = pop.rackClosedBuffers || new Set<string>()
  pop.registrarColorEtiqueta = registrarColorEtiqueta
  pop.hiloInfo = hiloInfoConBuffer

  const post = (type: string, payload?: Record<string, unknown>, requestId?: string): void => {
    if (typeof pop.__v25DespachadorNativo === 'function') {
      void pop.__v25DespachadorNativo(type, payload, requestId)
    }
  }

  // ---- Helpers base del modelo ----
  const mkEp = (
    eqId: string | number,
    type: string,
    port: string | number,
    face: string | null = null,
    extra: Record<string, unknown> = {}
  ): OpticalEndpoint => {
    const key = `${String(eqId)}|${type}|${face || '-'}|${String(port)}`
    const ep: OpticalEndpoint = { eqId, type, port, face, extra, key }
    EP.set(key, ep)
    return ep
  }

  const eqById = (id: string | number): RackEquipmentLike | undefined =>
    equipmentData.find((e) => String(e.id) === String(id))
  const eqOf = (ep: OpticalEndpoint): RackEquipmentLike | undefined => eqById(ep.eqId)
  const cableById = (id: string | number): DynCableLike | undefined =>
    cables.find((c) => String(c.id) === String(id))
  const cabById = (id: string): RackCabinetLike | undefined => cabinets.find((c) => c.id === id)
  const cabNameOf = (id: string): string => cabById(id)?.nombre || '—'
  const cabColorOf = (id: string): string =>
    CAB_COLORS[Math.max(0, cabinets.findIndex((c) => c.id === id)) % CAB_COLORS.length]
  const eqsOf = (cabId: string): RackEquipmentLike[] => equipmentData.filter((e) => e.cabId === cabId)
  const cabUsed = (id: string): number => eqsOf(id).reduce((n, e) => n + e.tamano, 0)
  const splitN = (id: string | number): number => {
    const e = eqById(id)
    return e && Number(e.ratio) ? Number(e.ratio) : 8
  }
  const splitLoss = (id: string | number): number => {
    const e = eqById(id)
    if (!e) return LOSS.splitter
    return e.loss != null ? Number(e.loss) : (SPLIT_LOSS[Number(e.ratio)] ?? LOSS.splitter)
  }

  const hiloEp = (cable: { id: string | number; nombre: string; hilos: number }, i: number): OpticalEndpoint => {
    const h = hiloInfo(cable, i)
    return mkEp(cable.id, 'CABLE', `Hilo ${i + 1}`, null, { name: cable.nombre, hex: h.hex })
  }

  const rackIdOf = (ep: OpticalEndpoint | null | undefined): string | null => {
    if (!ep) return null
    if (ep.type === 'CABLE') return cableById(ep.eqId)?.cabId ?? null
    return eqOf(ep)?.cabId ?? null
  }
  const connMeta = (c: OpticalConnection) => {
    const s = rackIdOf(c.from)
    const t = rackIdOf(c.to)
    return { source_rack_id: s, target_rack_id: t, inter: Boolean(s && t && s !== t) }
  }
  const cableUsedCount = (k: DynCableLike): number =>
    connections.filter(
      (c) =>
        (c.from.type === 'CABLE' && String(c.from.eqId) === String(k.id)) ||
        (c.to.type === 'CABLE' && String(c.to.eqId) === String(k.id))
    ).length

  const epLabel = (ep: OpticalEndpoint): string => {
    if (ep.type === 'CABLE') {
      const k = cableById(ep.eqId)
      return `${k ? k.nombre : 'Cable'} · ${String(ep.port)}`
    }
    const eq0 = eqOf(ep)
    const cabPrefix =
      cabinets.length > 1 && eq0 && cabById(eq0.cabId) ? `${cabById(eq0.cabId)!.nombre} › ` : ''
    const n = cabPrefix + (eq0 ? eq0.nombre : ep.type)
    return ep.type === 'ODF' ? `${n} · P${String(ep.port)} cara ${ep.face || ''}` : `${n} · ${String(ep.port)}`
  }

  const typeColor = (ep: OpticalEndpoint): string =>
    ep.type === 'CABLE' && typeof ep.extra.hex === 'string'
      ? ep.extra.hex
      : TYPE_COLOR[ep.type] || '#666'

  const toast = (msg: string, kind = 'ok'): void => {
    const t = $('toast')
    if (!t) return
    t.textContent = msg
    t.className = kind === 'err' ? 'err' : ''
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => t.classList.add('hidden'), 3800)
  }

  // Forward declarations for mutually recursive controllers
  let updateUI = (): void => {}
  let redraw = (): void => {}
  let switchView = (_v: string): void => {}
  let triggerAutoSaveFn = (): void => {}
  let pushUndoStateFn = (): void => {}

  const _onTagsUpdated = () => updateUI()
  const eqTagsNodes = (e: unknown) => eqTagsNodesTs(e as Parameters<typeof eqTagsNodesTs>[0], _onTagsUpdated)
  const eqBadgesNodes = (e: unknown) => eqBadgesNodesTs(e as Parameters<typeof eqBadgesNodesTs>[0], _onTagsUpdated)

  const { closeDynModal, openDynModal, askConfirm, askSelect } = createDynModalController($)
  const { tipOf, setOzTip, showOzDynTip, hideOzDynTip } = createOzDynTipController(() =>
    Boolean(dyn.nodeDrag || dyn.waypointDrag || dyn.link)
  )

  const logTrace = (kind: string, c: OpticalConnection): void => {
    traceLog.push({
      n: ++traceN,
      kind,
      ts: new Date(),
      connId: c.id,
      origin: Boolean(c.origin),
      from: epLabel(c.from),
      to: epLabel(c.to),
      fromKey: c.from.key,
      fromType: c.from.type,
      toType: c.to.type,
      tx: c.origin ? optical.getTx(c.from) : null,
    })
  }

  const optical = createOpticalModel({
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
    getTraces: () => traces,
    onBeforeMutate: () => pushUndoStateFn(),
    onAfterConnect: (c, silent) => {
      if (!silent) logTrace('add', c)
      triggerAutoSaveFn()
    },
  })

  const removeConnection = (id: number): void => {
    pushUndoStateFn()
    const c = connections.find((x) => x.id === id)
    if (c) logTrace('del', c)
    connections = connections.filter((x) => x.id !== id)
    traces.forEach((t) => {
      t.connIds = t.connIds.filter((x) => x !== id)
      if (c) {
        ;[c.from, c.to].forEach((e) => {
          if (e.type === 'CABLE') delete t.ext[e.key]
        })
      }
    })
    for (let i = traces.length - 1; i >= 0; i--) {
      if (!traces[i].connIds.length && !(session && session.trace === traces[i])) {
        traces.splice(i, 1)
      }
    }
    triggerAutoSaveFn()
  }

  // ---- Menú de línea y renderizado SVG de conexiones ----
  const hideLineMenu = (): void => {
    services.ui?.closeLineMenu?.()
    $('lineMenu')?.classList.add('hidden')
  }

  const clearOrigin = (id: number): void => {
    const c = connections.find((k) => k.id === id)
    if (c) {
      c.origin = false
      hideLineMenu()
      toast('Origen quitado')
      updateUI()
    }
  }

  const setOrigin = (id: number, which: 'from' | 'to'): void => {
    const c = connections.find((k) => k.id === id)
    if (!c) return
    const cand = which === 'to' ? c.to : c.from
    const pi = portInfo(cand)
    const go = (sig: OpticalDomain | null) => {
      const ck = optical.canBeOrigin(cand, sig)
      if (!ck.ok) {
        toast(ck.msg || 'No puede ser origen.', 'err')
        return
      }
      if (which === 'to') {
        const tmp = c.from
        c.from = c.to
        c.to = tmp
      }
      c.origin = true
      if (sig) c.signal = sig
      hideLineMenu()
      toast(`Origen marcado: ${epLabel(c.from)} · TX ${fmtDbm(optical.getTx(c.from))} dBm`)
      updateUI()
    }
    if (pi.needsSignal && !optical.isOriginEp(cand)) {
      traceSession.askSignal(cand, (sg, tx) => {
        originTx[cand.key] = tx
        go(sg)
      })
    } else {
      go(null)
    }
  }

  const triggerOtdr = (dir: string | null | undefined, connId?: number | null, cableId?: number | null): void => {
    const aid = currentArmarioId || dynViewCtrl.getStorageArmarioId() || pop.currentArmarioId || 130
    triggerOtdrArmario(dir, connId, cableId, {
      armarioId: aid,
      cables,
      connections,
      currentCableId,
      toast,
      cerrarArmarioNativo: pop.cerrarArmarioNativo,
    })
  }

  const showLineMenu = (id: number, x: number, y: number): void => {
    const c = connections.find((k) => k.id === id)
    if (!c) return
    lastMenu = { id, x, y }
    const islands = services.ui
    if (islands && typeof islands.openLineMenu === 'function') {
      islands.openLineMenu({
        x,
        y,
        connId: id,
        fromLabel: epLabel(c.from),
        toLabel: epLabel(c.to),
        onLightLeft: () => {
          torch.dir = 'L'
          torchCtrl.applyTorchState()
          lightSync.torchSetLockWrapped({ cid: id })
        },
        onLightRight: () => {
          torch.dir = 'R'
          torchCtrl.applyTorchState()
          lightSync.torchSetLockWrapped({ cid: id })
        },
        onDelete: () => {
          removeConnection(id)
          toast('Conexión eliminada')
          updateUI()
        },
      })
      return
    }

    const en = energy.get(id)
    const lmTxt = $('lineMenuTxt')
    if (lmTxt) {
      lmTxt.replaceChildren(
        document.createTextNode(epLabel(c.from)),
        document.createElement('br'),
        Object.assign(document.createElement('span'), { style: 'color:#888', textContent: '↓' }),
        document.createElement('br'),
        document.createTextNode(epLabel(c.to))
      )
      const pot = document.createElement('div')
      pot.style.cssText = en ? 'margin-top:6px;font-weight:700;color:#0a74ff' : 'margin-top:6px;color:#888'
      const domLabel = en && en.domain && DOMAIN[en.domain] ? DOMAIN[en.domain].label : ''
      pot.textContent = en
        ? `${en.copper ? 'Enlace de datos (cobre)' : `Potencia que llega al destino: ${fmtDbm(en.power)} dBm`} · ${domLabel}`
        : 'Sin origen aguas arriba: sin potencia'
      lmTxt.appendChild(pot)
    }

    const ex = $('lineMenuExtra')
    if (ex) {
      ex.replaceChildren()
      if (c.origin) {
        const l = document.createElement('label')
        l.textContent = 'TX DEL ORIGEN (dBm, + o −)'
        const inp = document.createElement('input')
        inp.type = 'number'
        inp.step = '0.1'
        inp.value = String(optical.getTx(c.from))
        inp.onchange = () => {
          const v = parseFloat(inp.value)
          if (!Number.isNaN(v)) {
            originTx[c.from.key] = v
            updateUI()
            showLineMenu(id, lastMenu.x, lastMenu.y)
          }
        }
        ex.append(l, inp, mkBtn('QUITAR ORIGEN', () => clearOrigin(id)))
      } else {
        const l = document.createElement('label')
        l.textContent = 'MARCAR ORIGEN EN…'
        ex.append(
          l,
          mkBtn(epLabel(c.from), () => setOrigin(id, 'from')),
          mkBtn(epLabel(c.to), () => setOrigin(id, 'to'))
        )
      }
      const rowLuz = document.createElement('div')
      rowLuz.style.cssText = 'display:flex;gap:4px;margin-top:6px;flex-wrap:wrap'
      rowLuz.append(
        mkBtn([createUiIcon('linterna-izq', { size: 16 }), 'LUZ IZQ'], () => {
          torch.dir = 'L'
          torchCtrl.applyTorchState()
          lightSync.torchSetLockWrapped({ cid: id })
          hideLineMenu()
        }),
        mkBtn([createUiIcon('linterna-der', { size: 16 }), 'LUZ DER'], () => {
          torch.dir = 'R'
          torchCtrl.applyTorchState()
          lightSync.torchSetLockWrapped({ cid: id })
          hideLineMenu()
        }),
        mkBtn([createUiIcon('otdr-left', { size: 16 }), 'OTDR IZQ'], () => {
          triggerOtdr('L', id)
          hideLineMenu()
        }),
        mkBtn([createUiIcon('otdr-right', { size: 16 }), 'OTDR DER'], () => {
          triggerOtdr('R', id)
          hideLineMenu()
        })
      )
      const wk = dynViewCtrl.keyOfId(id)
      if (wk && dyn.waypoints[wk]) {
        rowLuz.append(
          mkBtn([createUiIcon('undo', { size: 16 }), 'FORMA AUTO'], () => {
            delete dyn.waypoints[wk]
            dynViewCtrl.saveWaypoints()
            dynViewCtrl.drawDyn()
            hideLineMenu()
            toast('Forma de línea restablecida.')
          })
        )
      }
      ex.append(rowLuz)
    }

    const delBtn = $('lineMenuDel')
    if (delBtn) {
      delBtn.onclick = () => {
        removeConnection(id)
        hideLineMenu()
        toast('Conexión eliminada')
        updateUI()
      }
    }
    const m = $('lineMenu')
    if (m) {
      m.classList.remove('hidden')
      m.style.left = `${Math.min(x + 8, window.innerWidth - m.offsetWidth - 8)}px`
      m.style.top = `${Math.min(y + 8, window.innerHeight - m.offsetHeight - 8)}px`
    }
  }

  const selCls = (ep: OpticalEndpoint): string =>
    `${torchCtrl.tl(ep)} ${optical.isOriginEp(ep) ? 'is-origin' : ''} ${selectedEndpoint && selectedEndpoint.key === ep.key ? 'sel' : ''} ${(forcedOrigin && forcedOrigin.key === ep.key) || (session && session.origin.key === ep.key && !optical.connOf(ep)) ? 'org' : ''} ${optical.connOf(ep) ? 'linked' : ''}`

  const lcStyle = (ep: OpticalEndpoint): string => {
    const c = optical.connOf(ep)
    return c ? `--lc:${optical.connColor(c)};` : ''
  }

  const CHIPS: SVGElement[] = []
  const flushChips = (svg: Element): void => {
    CHIPS.splice(0).forEach((ch) => svg.appendChild(ch))
  }

  const addConnGroup = (
    svg: Element,
    ptsIn: Array<{ x: number; y: number }>,
    c: OpticalConnection,
    _r: number,
    _glowId: string,
    startKey?: string
  ): void => {
    let pts = ptsIn
    const en = energy.get(c.id)
    let sk = startKey || c.from.key
    if (en && sk !== en.start.key) {
      pts = [...pts].reverse()
      sk = sk === c.from.key ? c.to.key : c.from.key
    }
    const d = roundedPath(pts)
    const color = optical.connColor(c)
    const g = v25eSvgEl('g', { class: 'conn', 'data-id': c.id })
    g.appendChild(v25eSvgEl('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 14, class: 'hit' }))
    if (connMeta(c).inter) {
      g.classList.add('xc')
      g.appendChild(
        v25eSvgEl('path', {
          d,
          fill: 'none',
          stroke: '#f59e0b',
          'stroke-width': 11,
          'stroke-linejoin': 'round',
          opacity: 0.38,
          class: 'xglow',
        })
      )
    }
    g.appendChild(
      v25eSvgEl('path', {
        d,
        fill: 'none',
        stroke: '#111',
        'stroke-width': commOn && en ? 5.4 : 4.6,
        'stroke-linejoin': 'round',
        opacity: 0.9,
        class: 'under',
      })
    )
    g.appendChild(
      v25eSvgEl('path', {
        d,
        fill: 'none',
        stroke: color,
        'stroke-width': commOn && en ? 3.6 : 2.6,
        'stroke-linejoin': 'round',
        class: 'core',
      })
    )
    if (torchLock && torchLock.ids.has(c.id)) {
      g.classList.add('lit')
      if (torchLock.fusionIds && torchLock.fusionIds.has(c.id)) g.classList.add('fus')
      g.insertBefore(
        v25eSvgEl('path', {
          d,
          fill: 'none',
          stroke: '#f59e0b',
          'stroke-width': 5,
          'stroke-linejoin': 'round',
          opacity: 0.9,
          class: 'tg',
        }),
        g.children[1]
      )
    }
    if (commOn && !en) g.setAttribute('style', 'opacity:.28')
    if (commOn && en) {
      g.appendChild(
        v25eSvgEl('path', {
          d,
          fill: 'none',
          stroke: '#fff',
          'stroke-width': 3.8,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          class: 'sw',
          'data-cid': c.id,
          'data-rev': sk !== en.start.key ? '1' : '0',
          'stroke-dasharray': `${PULSE_LEN} 99999`,
          style: 'visibility:hidden',
        })
      )
    }
    if (currentView !== 'dyn' && pts.length) {
      ;[pts[0], pts[pts.length - 1]].forEach((p) =>
        g.appendChild(v25eSvgEl('circle', { cx: p.x, cy: p.y, r: 3.6, fill: color, stroke: '#111', 'stroke-width': 1.2 }))
      )
    }
    if (currentView === 'dyn' && (c.from.type === 'CABLE' || c.to.type === 'CABLE')) {
      const mf = midPoint(pts)
      const fusTxt = v25eSvgEl('text', {
        x: mf.x,
        y: mf.y - (en ? 10 : 3),
        'text-anchor': 'middle',
        'font-size': '7.5',
        'font-weight': '800',
        fill: '#ef4444',
        style: 'pointer-events:all;cursor:pointer',
      })
      fusTxt.textContent = 'FUS'
      g.appendChild(fusTxt)
    }
    if (en) {
      const m = midPoint(pts)
      const txt = en.copper ? 'ETH' : `${fmtDbm(en.power)} dBm`
      const w = txt.length * 5.4 + 10
      const bad = powerState(en) !== 'ok'
      const ch = v25eSvgEl('g', {
        class: `chip conn-chip${bad ? ' bad' : ''}`,
        'data-id': c.id,
        style: 'cursor:pointer;pointer-events:all',
      })
      ch.appendChild(v25eSvgEl('rect', { x: m.x - w / 2, y: m.y - 8, width: w, height: 16 }))
      const t = v25eSvgEl('text', { x: m.x, y: m.y + 3.2, 'text-anchor': 'middle' })
      t.textContent = txt
      ch.appendChild(t)
      CHIPS.push(ch)
    }
    svg.appendChild(g)

    if (torchLock && torchLock.fusionIds && torchLock.fusionIds.has(c.id)) {
      const m = midPoint(pts)
      const mk = v25eSvgEl('g', {
        class: 'fusmark',
        transform: `translate(${Math.round(m.x)},${Math.round(m.y)})`,
      })
      mk.appendChild(v25eSvgEl('rect', { x: -6.5, y: -6.5, width: 13, height: 13, transform: 'rotate(45)' }))
      const tt = v25eSvgEl('text', { x: 0, y: -11, 'text-anchor': 'middle' })
      tt.textContent = 'FUSIÓN'
      mk.appendChild(tt)
      svg.appendChild(mk)
    }
  }

  const isFast = (c: OpticalConnection): boolean => c.from.type === 'SWITCH' || c.to.type === 'SWITCH'
  const lineR = (c: OpticalConnection): number => (isFast(c) ? 8 : energy.has(c.id) && !cableEnd(c) ? 16 : 36)

  // ---- Controladores de vistas y modales ----
  const rackCtrl = createRackViewController({
    getById: $,
    getCabinets: () => cabinets,
    getCables: () => cables,
    getEquipmentData: () => equipmentData,
    getConnections: () => connections,
    getCurrentCabId: () => currentCabId,
    setCurrentCabId: (id) => { currentCabId = id },
    getCurrentCableId: () => currentCableId,
    setCurrentCableId: (id) => { currentCableId = id },
    getCurrentView: () => currentView,
    getTorchLock: () => torchLock,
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
    connOf: optical.connOf,
    otherEnd: optical.otherEnd,
    typeColor,
    odfPortColor: optical.odfPortColor,
    epLabel,
    splitN,
    selCls,
    lcStyle,
    eqBadgesNodes,
    lineR,
    addConnGroup,
    flushChips,
    buildPulse: () => pulseCtrl.buildPulse(),
    updateUI: () => updateUI(),
    redraw: () => redraw(),
  })

  const dynViewCtrl = createDynViewController({
    getById: $,
    getDyn: () => dyn,
    getDynView: () => dynView,
    getCurrentArmarioId: () => pop.currentArmarioId,
    getCurrentCabId: () => currentCabId,
    getCurrentView: () => currentView,
    getDynCab: () => dynCab,
    setDynCab: (id) => { dynCab = id },
    getCabinets: () => cabinets,
    getCables: () => cables,
    getEquipmentData: () => equipmentData,
    getConnections: () => connections,
    getEnergy: () => energy,
    getForcedOrigin: () => forcedOrigin,
    getSession: () => session,
    getTorchDir: () => torch.dir,
    setTorch: (d) => torchCtrl.setTorch(d),
    getFibraInspector: () => services.fibraInspector || null,
    tipOf,
    setOzTip,
    showOzDynTip,
    hideOzDynTip,
    openDynModal,
    closeDynModal,
    openModal: () => equipModals.openModal(),
    syncAddModal: () => equipModals.syncAddModal(),
    hideLineMenu,
    openEditModal: (id) => equipModals.openEditModal(id),
    moveCable: (id) => cabCableModals.moveCable(id),
    deleteCable: (id) => adapter.deleteCableBackend(id),
    moveEquipment: (id) => cabCableModals.moveEquipment(id),
    deleteEquipment: (id) => adapter.deleteEquipmentBackend(id),
    cableById,
    hiloInfo,
    hiloEp,
    mkEp,
    connOf: optical.connOf,
    connColor: optical.connColor,
    isOriginEp: optical.isOriginEp,
    getTx: optical.getTx,
    splitN,
    splitLoss,
    tl: (ep) => torchCtrl.tl(ep),
    getEqTags,
    eqTagsNodes,
    lineR,
    addConnGroup,
    flushChips,
    buildPulse: () => pulseCtrl.buildPulse(),
    renderTreeView: () => matrixCtrl.renderTreeView(),
    renderRackView: () => rackCtrl.renderRackView(),
    toast,
    updateUI: () => updateUI(),
  })

  const torchCtrl = createTorchTraceController({
    getById: $,
    getUiBridge: () => services.ui || null,
    getLuzGlobal: () => modules.FTTHLuzGlobal || null,
    getTorch: () => torch,
    getTorchLock: () => torchLock,
    setTorchLock: (lock) => {
      torchLock = lock
      pop.torchLock = lock
    },
    getEpByKey: (k) => EP.get(k),
    getConnections: () => connections,
    getEnergy: () => energy,
    getTraces: () => traces,
    getSession: () => session,
    getMatrixOpenPanels: () => matrixOpenPanels,
    getMatrixOpenCabs: () => matrixOpenCabs,
    isLuzDesdePadre: () => Boolean(pop.__luzDesdePadre),
    post,
    mkEp,
    oppFace: (ep) => traceSession.oppFace(ep),
    splitN,
    cableById,
    hiloInfo,
    eqOf,
    epLabel,
    connOf: optical.connOf,
    chainOf: optical.chainOf,
    originConnOf: optical.originConnOf,
    chainDomain: optical.chainDomain,
    portXEst: (ep) => traceSession.portXEst(ep),
    pulseItems: () => pulseCtrl.pulseItems(),
    chainDirection: (r) => traceSession.chainDirection(r),
    metroRowsNodes: (t, live) => traceSession.metroRowsNodes(t, live),
    lightEnsure: () => pulseCtrl.lightEnsure(),
    toast,
    updateUI: () => updateUI(),
  })

  const matrixCtrl = createMatrixViewController({
    getById: $,
    getUiBridge: () => services.ui || null,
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
    setMatrixCab: (id) => { matrixCab = id },
    getMatrixOpenPanels: () => matrixOpenPanels,
    setMatrixOpenPanels: (s) => { matrixOpenPanels = s },
    getMatrixOpenCabs: () => matrixOpenCabs,
    setMatrixOpenCabs: (s) => { matrixOpenCabs = s },
    getMatrixClosedBuffers: () => pop.matrixClosedBuffers || new Set<string>(),
    getBandejasCerradas: () => dyn.bandejasCerradas,
    clearSelection: () => {
      selectedEndpoint = null
      forcedOrigin = null
    },
    cabNameOf,
    cabColorOf,
    cabUsed,
    eqsOf,
    cableUsedCount,
    hiloInfo,
    hiloInfoWithBuffers: (k, i) => hiloInfoConBuffer(k, i),
    hiloEp,
    mkEp,
    connOf: optical.connOf,
    epLabel,
    splitN,
    splitLoss,
    rportEl: rackCtrl.rportEl,
    tl: (ep) => torchCtrl.tl(ep),
    eqTagsNodes,
    traceOfConn: (cid) => torchCtrl.traceOfConn(cid),
    traceNodes: (t) => traceSession.traceNodes(t as LiveTraceRecord),
    torchTrace: (t) => torchCtrl.torchTrace(t as LiveTraceRecord),
    metroRowsNodes: (t, live) => traceSession.metroRowsNodes(t as LiveTraceRecord, live),
    rightClickEndpoint: (ep) => traceSession.rightClickEndpoint(ep),
    setTorchDirAndLock: (dir, cid) => {
      torch.dir = dir
      torchCtrl.applyTorchState()
      lightSync.torchSetLockWrapped({ cid })
    },
    removeConnection,
    startContinue: (origin, opt) => traceSession.startContinue(origin, opt),
    toast,
    updateUI: () => updateUI(),
  })

  const traceSession = createTraceSessionController({
    getById: $,
    getUiBridge: () => services.ui || null,
    getEpByKey: (k) => EP.get(k),
    getConnections: () => connections,
    setConnections: (next) => { connections = next },
    getEnergy: () => energy,
    getTraces: () => traces,
    nextTraceId: () => ++traceSeq,
    getTraceLog: () => traceLog,
    getSession: () => session,
    setSession: (s) => { session = s },
    getCabinetsCount: () => cabinets.length,
    getDynLayout: () => dyn.layout,
    getColX: () => dynViewCtrl.COLX,
    mkEp,
    eqById,
    eqOf,
    cableById,
    cabNameOf,
    cabColorOf,
    epLabel,
    connOf: optical.connOf,
    chainOf: optical.chainOf,
    originsIn: optical.originsIn,
    originConnOf: optical.originConnOf,
    chainDomain: optical.chainDomain,
    getTx: optical.getTx,
    splitLoss,
    tryConnect: optical.tryConnect,
    pulseItems: () => pulseCtrl.pulseItems(),
    hideLineMenu,
    showLineMenu,
    toast,
    updateUI: () => updateUI(),
    renderTreeView: () => matrixCtrl.renderTreeView(),
    triggerAutoSave: () => triggerAutoSaveFn(),
  })

  const equipModals = createEquipModalsController({
    getById: $,
    getProjectId: () => services.project?.getId?.(),
    getCurrentArmarioId: () => currentArmarioId || pop.currentArmarioId,
    getStorageArmarioId: () => dynViewCtrl.getStorageArmarioId(),
    getCatalogTypes: () => pop.catalogTypes || {},
    setCatalogTypes: (map) => { pop.catalogTypes = map },
    getMapaColoresEtiquetas: () => pop._mapaColoresEtiquetas,
    getSplitterInspector: () => services.splitterInspector || null,
    invalidateCaches: (popId) => {
      pop.armarioDataCache?.delete(String(popId))
      pop.nodeCache?.delete(Number(popId))
    },
    setEdTabHook: (fn) => { pop._setEdTab = fn },
    setRemoveModalTagHook: (fn) => { pop._removeModalTag = fn },
    getCabinets: () => cabinets,
    getEquipmentData: () => equipmentData,
    getConnections: () => connections,
    getCurrentView: () => currentView,
    getCurrentCabId: () => currentCabId,
    setCurrentCabId: (id) => { currentCabId = id },
    getMatrixCab: () => matrixCab,
    cabById,
    cabUsed,
    eqById,
    mkEp,
    connOf: optical.connOf,
    getTx: optical.getTx,
    setOriginTx: (k, v) => { originTx[k] = v },
    splitLoss,
    openDynModal,
    closeDynModal,
    renderDyn: () => dynViewCtrl.renderDyn(),
    toast,
    updateUI: () => updateUI(),
  })

  const cabCableModals = createCabCableModalsController({
    getById: $,
    getCabinets: () => cabinets,
    setCabinets: (next) => { cabinets = next },
    getCables: () => cables,
    setCables: (next) => { cables = next },
    getEquipmentData: () => equipmentData,
    setEquipmentData: (next) => { equipmentData = next },
    getConnections: () => connections,
    getSession: () => session,
    getCurrentView: () => currentView,
    getCurrentCabId: () => currentCabId,
    setCurrentCabId: (id) => { currentCabId = id },
    getCurrentCableId: () => currentCableId,
    setCurrentCableId: (id) => { currentCableId = id },
    getMatrixCab: () => matrixCab,
    setMatrixCab: (id) => { matrixCab = id },
    getDynCab: () => dynCab,
    setDynCab: (id) => { dynCab = id },
    getMatrixOpenPanels: () => matrixOpenPanels,
    deleteDynLayoutKey: (id) => { delete dyn.layout[id] },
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
    publicarLienzoSiCambio: (d) => adapter.publicarLienzoSiCambio(d),
    triggerAutoSave: () => triggerAutoSaveFn(),
    post,
    listaDeConexiones: () => adapter.listaDeConexiones(),
    toast,
    updateUI: () => updateUI(),
  })

  const pulseCtrl = createPulseCommController({
    getById: $,
    getUiBridge: () => services.ui || null,
    getConnections: () => connections,
    getEnergy: () => energy,
    getEpByKey: (k) => EP.get(k),
    getEquipmentData: () => equipmentData,
    getStorageArmarioId: () => dynViewCtrl.getStorageArmarioId(),
    mkEp,
    oppFace: (ep) => traceSession.oppFace(ep),
    connOf: optical.connOf,
    chainDirection: (r) => traceSession.chainDirection(r),
    redraw: () => redraw(),
    updateUI: () => updateUI(),
    toast,
    onCommChange: (v) => {
      commOn = v
      pop.commOn = v
    },
  })

  const armarioState = createArmarioStateController({
    getArmarioId: () => currentArmarioId,
    setArmarioId: (id) => { currentArmarioId = id },
    getStorageArmarioId: () => dynViewCtrl.getStorageArmarioId(),
    getCurrentView: () => currentView,
    switchView: (v) => switchView(v),
    saveDynLayout: () => dynViewCtrl.saveDynLayout(),
    saveWaypoints: () => dynViewCtrl.saveWaypoints(),
    saveDynView: () => dynViewCtrl.saveDynView(),
    getMatrixClosedBuffers: () => pop.matrixClosedBuffers,
    setMatrixClosedBuffers: (s) => { pop.matrixClosedBuffers = s },
    getDynClosedBuffers: () => pop.dynClosedBuffers,
    setDynClosedBuffers: (s) => { pop.dynClosedBuffers = s },
    getRackClosedBuffers: () => pop.rackClosedBuffers,
    setRackClosedBuffers: (s) => { pop.rackClosedBuffers = s },
    getMatrixOpenPanels: () => matrixOpenPanels,
    getMatrixOpenCabs: () => matrixOpenCabs,
    getDyn: () => dyn,
    getDynView: () => dynView,
    publicarLienzoSiCambio: () => adapter.publicarLienzoSiCambio(),
  })

  const adapter = createMapOltAdapterController({
    getById: $,
    post,
    getCurrentArmarioId: () => currentArmarioId,
    getRawMapOltData: () => pop._rawMapOltData || null,
    setRawMapOltData: (d) => { pop._rawMapOltData = d },
    setCatalogTypes: (cats) => { pop.catalogTypes = cats as Record<string, CatalogTipoItem[]> },
    syncAddModal: () => equipModals.syncAddModal(),
    setCatalogoEtiquetas: (list) => { pop._catalogoEtiquetas = list },
    getMapaColoresEtiquetas: () => pop._mapaColoresEtiquetas || (pop._mapaColoresEtiquetas = new Map()),
    invalidateArmarioCache: (aid) => { pop.armarioDataCache?.delete(aid) },
    cargarDatosNodo: pop.cargarDatosNodo,
    getCabinets: () => cabinets,
    setCabinets: (next) => { cabinets = next },
    getCurrentCabId: () => currentCabId,
    setCurrentCabId: (id) => { currentCabId = id },
    getCables: () => cables,
    setCables: (next) => { cables = next },
    getCurrentCableId: () => currentCableId,
    setCurrentCableId: (id) => { currentCableId = id },
    getEquipmentData: () => equipmentData,
    setEquipmentData: (next) => { equipmentData = next },
    getConnections: () => connections,
    setConnections: (next) => { connections = next },
    getConnSeq: () => connSeq,
    setConnSeq: (n) => { connSeq = n },
    getTraces: () => traces,
    setTraceSeq: (n) => { traceSeq = n },
    getSession: () => session,
    getMatrixOpenPanels: () => matrixOpenPanels,
    clearEpMap: () => EP.clear(),
    getDyn: () => dyn,
    eqById,
    cableById,
    cableUsedCount,
    cabNameOf,
    mkEp,
    hiloEp,
    chainOf: optical.chainOf,
    removeConnection,
    loadWaypoints: () => dynViewCtrl.loadWaypoints(),
    loadDynLayout: () => dynViewCtrl.loadDynLayout(),
    saveDynLayout: () => dynViewCtrl.saveDynLayout(),
    saveWaypoints: () => dynViewCtrl.saveWaypoints(),
    saveBandejas: () => dynViewCtrl.saveBandejas(),
    saveDynView: () => dynViewCtrl.saveDynView(),
    restaurarEstadoArmario: () => armarioState.restaurarEstadoArmario(),
    guardarEstadoArmario: () => armarioState.guardarEstadoArmario(),
    openDynModal,
    closeDynModal,
    askConfirm,
    switchView: (v) => switchView(v),
    redraw: () => redraw(),
    updateUI: () => updateUI(),
    toast,
  })
  triggerAutoSaveFn = adapter.triggerAutoSave

  const lightSync = createMapOltLightSyncController({
    getTorch: () => torch,
    getTorchLock: () => torchLock,
    setTorchLock: (lock) => {
      torchLock = lock
      pop.torchLock = lock
    },
    getConnections: () => connections,
    getEnergy: () => energy,
    getCables: () => cables as Parameters<typeof createMapOltLightSyncController>[0]['getCables'] extends () => infer R ? R : never,
    getEpByKey: (k) => EP.get(k),
    isDynBusy: () => Boolean(dyn.link || dyn.nodeDrag),
    isLuzDesdePadre: () => Boolean(pop.__luzDesdePadre),
    setLuzDesdePadre: (v) => { pop.__luzDesdePadre = v },
    getLuzGlobalEstado: () => modules.FTTHLuzGlobal?.getEstado?.() || null,
    getCommOn: () => commOn,
    partnersOf: torchCtrl.partnersOf,
    epLabel,
    epRank: torchCtrl.epRank,
    connColor: optical.connColor,
    hiloEp,
    fibraDe: adapter.fibraDe,
    puertoIdDe: adapter.puertoIdDe,
    origTorchSetLock: torchCtrl.torchSetLock,
    origTorchClear: torchCtrl.torchClear,
    origToggleComm: pulseCtrl.toggleComm,
    origTorchSanitize: torchCtrl.torchSanitize,
    renderTorchWin: torchCtrl.renderTorchWin,
    updateUI: () => updateUI(),
    post,
  })
  lightSync.bindDynRowClick()

  syncCursorCssVars(document.documentElement)

  const cancelLink = (): void => {
    dyn.link = null
    document.body.classList.remove('linking')
    applyCursor(document.body, null)
    document.querySelectorAll('.dport.ok,.dport.dim').forEach((o) => o.classList.remove('ok', 'dim'))
    $('liveLine')?.remove()
  }

  // ---- Orquesta: redraw, updateUI, switchView ----
  redraw = () => {
    energy = optical.computeEnergy()
    if (currentView === 'rack') rackCtrl.drawRackCables()
    else {
      rackCtrl.clearOverlay()
      if (currentView === 'dyn') dynViewCtrl.drawDyn()
    }
  }

  const doCleanup = () => aplicarLimpiezaUI(cabinets.length)

  updateUI = () => {
    document.documentElement.style.setProperty('--eq', EQUIP_COLOR)
    if (!cabById(currentCabId) && cabinets[0]) currentCabId = cabinets[0].id
    traceSession.sessionSanitize()
    energy = optical.computeEnergy()
    lightSync.torchSanitizeWrapped()
    if (currentView === 'tree') matrixCtrl.renderTreeView()
    if (currentView === 'dyn') dynViewCtrl.renderDyn()
    traceSession.renderEditBar()
    traceSession.renderDock()
    traceSession.applySessionMarks()
    torchCtrl.applyTorchMarks()
    torchCtrl.renderTorchWin()
    pulseCtrl.renderCommLegend()
    requestAnimationFrame(() => {
      redraw()
      doCleanup()
    })
  }

  switchView = (vIn: string) => {
    const v = vIn === 'rack' ? 'dyn' : vIn
    if (currentView === 'dyn' && v !== 'dyn') dynViewCtrl.saveDynView()
    torchCtrl.applyTorchState()
    torchCtrl.hideHoverTrace()
    currentView = v
    cancelLink()
    hideLineMenu()
    ;(
      [
        ['rack', 'tRack', 'viewRack'],
        ['dyn', 'tDyn', 'dynWrap'],
        ['tree', 'tTree', 'viewTree'],
      ] as const
    ).forEach(([k, t, c]) => {
      $(t)?.classList.toggle('on', k === v)
      $(c)?.classList.toggle('hidden', k !== v)
    })
    $('leftPanel')?.classList.toggle('hidden', v === 'dyn' || v === 'tree')
    const st = $('stage')
    if (st) st.style.overflow = v === 'dyn' ? 'hidden' : 'auto'
    if (v === 'tree') matrixCtrl.renderTreeView()
    if (v === 'dyn') {
      dynViewCtrl.renderDyn()
      dynViewCtrl.restoreDynView()
    }
    traceSession.renderEditBar()
    traceSession.renderDock()
    traceSession.applySessionMarks()
    armarioState.guardarEstadoArmario()
    requestAnimationFrame(() => {
      redraw()
      doCleanup()
    })
  }

  // ---- Undo / Redo ----
  const undoCtrl = createDynUndoController({
    getState: () => ({
      connections,
      traces,
      connSeq,
      traceSeq,
      originTx,
      waypoints: dyn.waypoints,
    }),
    applyState: (snap) => {
      connections = snap.connections as OpticalConnection[]
      traces = snap.traces as LiveTraceRecord[]
      if (snap.connSeq) connSeq = snap.connSeq
      if (snap.traceSeq) traceSeq = snap.traceSeq
      if (snap.originTx) originTx = snap.originTx as Record<string, number>
      if (snap.waypoints) dyn.waypoints = snap.waypoints as DynState['waypoints']
    },
    getById: $,
    toast,
    updateUI,
    triggerAutoSave: () => triggerAutoSaveFn(),
    closeDynModal,
    closeModal: equipModals.closeModal,
    hideOzDynNodeMenu: dynViewCtrl.hideOzDynNodeMenu,
    hideLineMenu,
    hideCableConnMenu: matrixCtrl.hideCableConnMenu,
    isCutMode: () => Boolean(dyn.cutMode),
    toggleDynCutMode: dynViewCtrl.toggleDynCutMode,
    hasSession: () => Boolean(session),
    cancelSession: traceSession.cancelSession,
    closeArmarioProps: () => {
      if (services.armarioProps?.cerrar) services.armarioProps.cerrar()
      else $('popPropArmarioOverlay')?.classList.add('hidden')
    },
  })
  pushUndoStateFn = undoCtrl.pushUndoState

  // ---- Despachador declarativo data-v25e-* ----
  const renderCablesWithBuffers = () => {
    rackCtrl.renderCables()
    aplicarBuffersRackCables({
      getCurrentCable: () => (currentCableId !== null ? cableById(currentCableId) : null),
      getRackClosedBuffers: () => pop.rackClosedBuffers || new Set<string>(),
      hiloInfo: (k, i) => hiloInfoConBuffer(k, i),
      hiloEp: (k, i) => hiloEp({ id: k.id, nombre: String(k.id), hilos: k.hilos }, i),
      selCls: (ep) => selCls(ep as OpticalEndpoint),
      lcStyle: (ep) => lcStyle(ep as OpticalEndpoint),
      hiloChip: (ep) => rackCtrl.hiloChip(ep as OpticalEndpoint),
      applySessionMarks: traceSession.applySessionMarks,
      redraw,
    })
  }

  instalarDespachadorV25e((accion, el, ev, argIn, arg2In, arg3In) => {
    const arg = argIn ?? ''
    const arg2 = arg2In ?? ''
    const arg3 = arg3In ?? ''
    switch (accion) {
      case 'go-cab': rackCtrl.goCab(arg); break
      case 'open-cable-modal': void adapter.openMapOltCableModal(); break
      case 'select-cable': rackCtrl.selectCable(arg); break
      case 'move-cable': cabCableModals.moveCable(arg); break
      case 'delete-cable': adapter.deleteCableBackend(arg); break
      case 'select-cab': rackCtrl.selectCab(arg); break
      case 'open-cab-modal': cabCableModals.openCabModal(); break
      case 'edit-current-cab': cabCableModals.openCabModal(currentCabId); break
      case 'delete-current-cab': cabCableModals.deleteCabinet(currentCabId); break
      case 'move-equipment': cabCableModals.moveEquipment(v25eNum(arg) as string | number); break
      case 'delete-equipment': adapter.deleteEquipmentBackend(v25eNum(arg) as string | number); break
      case 'edit-olt-slot': pulseCtrl.editOltSlot(v25eNum(arg) as string | number, Number(v25eNum(arg2))); break
      case 'toggle-odf-tray': dynViewCtrl.toggleDynBandejaOdf(v25eNum(arg) as string | number, v25eNum(arg2) as string | number); break
      case 'toggle-odf-face-b': rackCtrl.toggleODFFaceB(v25eNum(arg) as string | number); break
      case 'open-cable-props': dynViewCtrl.openCablePropsModal(arg); break
      case 'toggle-all-odf-trays': dynViewCtrl.toggleAllOdfTrays(v25eNum(arg) as string | number, Number(v25eNum(arg2))); break
      case 'select-dyn-cab': dynViewCtrl.selectDynCab(arg); break
      case 'close-dyn-modal': closeDynModal(); break
      case 'torch-clear': lightSync.torchClearWrapped(); break
      case 'matrix-cancel-selection': matrixCtrl.matrixCancelSelection(); break
      case 'eliminar-conexion-menu': matrixCtrl.eliminarConexionDelMenu(); break
      case 'editar-trazabilidad-menu': matrixCtrl.editarTrazabilidadDelMenu(); break
      case 'toggle-matrix-panel':
        if (ev.type === 'keydown' && ev instanceof KeyboardEvent) {
          if (ev.key !== 'Enter' && ev.key !== ' ') break
          ev.preventDefault()
        }
        matrixCtrl.toggleMatrixPanel(arg)
        break
      case 'open-edit-modal': equipModals.openEditModal(v25eNum(arg) as string | number); break
      case 'focus-matrix-panel': matrixCtrl.focusMatrixPanel(arg); break
      case 'set-matrix-cab': matrixCtrl.setMatrixCab(arg); break
      case 'toggle-matrix-cab': matrixCtrl.toggleMatrixCab(arg); break
      case 'torch-lock-cid': lightSync.torchSetLockWrapped({ cid: Number(v25eNum(arg)) }); break
      case 'clear-history': traceSession.clearHistory(); break
      case 'filter-matrix-items':
        if (el instanceof HTMLInputElement) matrixCtrl.filterMatrixItems(el.value)
        break
      case 'clear-matrix-search': {
        matrixCtrl.filterMatrixItems('')
        const inp = document.getElementById('matrixSearchInput')
        if (inp instanceof HTMLInputElement) inp.value = ''
        break
      }
      case 'set-matrix-status': matrixCtrl.setMatrixStatusFilter(arg); break
      case 'matrix-expand-all': matrixCtrl.matrixExpandAll(); break
      case 'matrix-collapse-all': matrixCtrl.matrixCollapseAll(); break
      case 'set-ed-tab': pop._setEdTab?.(arg); break
      case 'remove-modal-tag': pop._removeModalTag?.(Number(v25eNum(arg))); break
      case 'toggle-comm': lightSync.toggleCommWrapped(); break
      case 'remove-edit-slot-modal': $('editSlotModal')?.remove(); break
      case 'matrix-expand-buffers': {
        ev.preventDefault()
        const total = Number(v25eNum(arg2))
        const expand = arg3 === '1'
        const set = pop.matrixClosedBuffers || (pop.matrixClosedBuffers = new Set())
        for (let b = 1; b <= total; b++) {
          const k = `${arg}-${b}`
          if (expand) set.delete(k)
          else set.add(k)
        }
        armarioState.guardarEstadoArmario()
        matrixCtrl.renderTreeView()
        break
      }
      case 'toggle-matrix-buffer-ui': {
        const set = pop.matrixClosedBuffers || (pop.matrixClosedBuffers = new Set())
        const k = `${arg}-${String(v25eNum(arg2))}`
        if (set.has(k)) set.delete(k)
        else set.add(k)
        armarioState.guardarEstadoArmario()
        matrixCtrl.renderTreeView()
        break
      }
      case 'toggle-rack-buffer-ui': {
        const set = pop.rackClosedBuffers || (pop.rackClosedBuffers = new Set())
        const k = `${arg}-${String(v25eNum(arg2))}`
        if (set.has(k)) set.delete(k)
        else set.add(k)
        armarioState.guardarEstadoArmario()
        renderCablesWithBuffers()
        break
      }
      default: break
    }
  })

  installEngineInteractions({
    getById: $,
    EP,
    dyn,
    torch,
    connections,
    energy,
    traces,
    equipmentData,
    pop,
    getCurrentView: () => currentView,
    getSession: () => session,
    setCurrentCabId: (id) => {
      currentCabId = id
    },
    setCurrentCableId: (id) => {
      currentCableId = id
    },
    clearSelectedEndpoint: () => {
      selectedEndpoint = null
    },
    clearForcedOrigin: () => {
      forcedOrigin = null
    },
    askConfirm,
    closeDynModal,
    optical,
    dynViewCtrl,
    matrixCtrl,
    torchCtrl,
    traceSession,
    equipModals,
    adapter,
    lightSync,
    cableById,
    epLabel,
    showLineMenu,
    hideLineMenu,
    removeConnection,
    cancelLink,
    toast,
    updateUI,
    redraw,
  })

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return
    const message = (event.data || {}) as {
      source?: string
      type?: string
      payload?: Record<string, unknown>
      requestId?: string
    }
    if (message.source !== 'mapolt-pop-v25-parent') return
    if (message.type === 'init') {
      const payload = (message.payload || {}) as MapOltPayloadData
      if (payload.armario_id) {
        currentArmarioId = String(payload.armario_id)
        pop.currentArmarioId = currentArmarioId
      }
      adapter.applyMapOltData(payload)
      requestAnimationFrame(() => {
        adapter.ensureSaveButton()
        lightSync.sincronizarLuzDesdePadre()
      })
      return
    }
    if (message.type === 'save-result') {
      const resultado = (message.payload || {}) as { ok?: boolean; guardadas?: number; error?: string }
      adapter.handleSaveResult(message.requestId, resultado)
      return
    }
    if (message.type === 'trigger-save') {
      adapter.pedirGuardado(document.getElementById('btnGuardarMapOlt'))
      return
    }
    if (message.type === 'sync-luz') {
      lightSync.sincronizarLuzDesdePadre(message.payload as GlobalLightStateLike)
    }
  })

  services.events?.addEventListener('ftth:luz-actualizada', (e) => {
    if (pop.__despachandoLuzNativa) return
    const detail = (e as CustomEvent<GlobalLightStateLike | null>).detail
    if (detail && detail.fuente === 'armario') return
    lightSync.sincronizarLuzDesdePadre(detail)
  })
  services.events?.addEventListener('ftth:luz-apagada', () => {
    if (pop.__despachandoLuzNativa) return
    pop.__luzDesdePadre = true
    try {
      lightSync.torchClearWrapped()
    } finally {
      pop.__luzDesdePadre = false
    }
  })

  // ---- Exposición limpia de API en ctx.pop (0 globals en window) ----
  const handleSaveEquipmentWrapped = (event: Event): void => {
    const tipoEl = document.getElementById('eqTipo')
    const selCat = document.getElementById('eqCatalogoTipo')
    const nomEl = document.getElementById('eqNombre')
    const etqEl = document.getElementById('eqEtiqueta')
    const estEl = document.getElementById('eqEstado')
    const tamEl = document.getElementById('eqTamano')
    const clsEl = document.getElementById('eqClase')
    const ratEl = document.getElementById('eqRatio')
    const type = String(tipoEl instanceof HTMLSelectElement ? tipoEl.value : '').toUpperCase()
    const tipoId = selCat instanceof HTMLSelectElement && selCat.value ? Number(selCat.value) : null
    adapter.notifyEquipment({
      tipo: type,
      tipo_id: tipoId,
      nombre: (nomEl instanceof HTMLInputElement ? nomEl.value : '').trim(),
      etiqueta: (etqEl instanceof HTMLInputElement ? etqEl.value : '').trim(),
      estado: estEl instanceof HTMLSelectElement ? estEl.value : 'Implementado',
      tamano: Number(tamEl instanceof HTMLInputElement ? tamEl.value : 1) || 1,
      clase: type === 'SPLITTER' && clsEl instanceof HTMLSelectElement ? clsEl.value : null,
      ratio: type === 'SPLITTER' && ratEl instanceof HTMLSelectElement ? Number(ratEl.value) : null,
    })
    equipModals.handleSaveEquipment(event)
  }

  Object.defineProperty(pop, 'cables', {
    get: () => cables,
    set: (v: DynCableLike[]) => { cables = v },
    configurable: true,
  })
  Object.defineProperty(pop, 'equipmentData', {
    get: () => equipmentData,
    set: (v: RackEquipmentLike[]) => { equipmentData = v },
    configurable: true,
  })
  Object.defineProperty(pop, 'connections', {
    get: () => connections,
    set: (v: OpticalConnection[]) => { connections = v },
    configurable: true,
  })

  pop.cableById = cableById
  pop.updateUI = updateUI
  pop.redraw = redraw
  pop.switchView = switchView
  pop.applyZoom = dynViewCtrl.applyZoom
  pop.dynZoom = dynViewCtrl.dynZoom
  pop.dynAutoLayout = dynViewCtrl.dynAutoLayout
  pop.centrarDynArmario = dynViewCtrl.centrarDynArmario
  pop.toggleDynCutMode = dynViewCtrl.toggleDynCutMode
  pop.openAddSplitterQuick = dynViewCtrl.openAddSplitterQuick
  pop.showOzDynNodeMenu = dynViewCtrl.showOzDynNodeMenu
  pop.hideOzDynNodeMenu = dynViewCtrl.hideOzDynNodeMenu
  pop.openCablePropsModal = dynViewCtrl.openCablePropsModal
  pop.openModal = equipModals.openModal
  pop.closeModal = equipModals.closeModal
  pop.syncAddModal = equipModals.syncAddModal
  pop.onCatalogoTipoChange = equipModals.onCatalogoTipoChange
  pop.handleSaveEquipment = handleSaveEquipmentWrapped
  pop.openEditModal = equipModals.openEditModal
  pop.openCableModal = () => void adapter.openMapOltCableModal()
  pop.deleteEquipment = adapter.deleteEquipmentBackend
  pop.deleteCable = adapter.deleteCableBackend
  pop.hideLineMenu = hideLineMenu
  pop.toast = toast
  pop.splitN = splitN
  pop.splitLoss = splitLoss
  pop.cabName = cabNameOf
  pop.cableUsedCount = cableUsedCount
  pop.setTorch = torchCtrl.setTorch
  pop.torch = torch
  pop.torchSetLock = lightSync.torchSetLockWrapped
  pop.torchClear = lightSync.torchClearWrapped
  pop.torchSanitize = lightSync.torchSanitizeWrapped
  pop.toggleComm = lightSync.toggleCommWrapped
  pop.renderCables = renderCablesWithBuffers
  pop.matrixCableCard = matrixCtrl.matrixCableCardBuffered
  pop.tryConnect = optical.tryConnect
  pop.removeConnection = removeConnection
  pop.pushUndoState = undoCtrl.pushUndoState
  pop.dynUndo = undoCtrl.dynUndo
  pop.dynRedo = undoCtrl.dynRedo
  pop.updateUndoRedoBtns = undoCtrl.updateUndoRedoBtns
  pop.triggerOtdrArmario = triggerOtdr
  pop.handleSaveResult = adapter.handleSaveResult
  pop.applyMapOltData = adapter.applyMapOltData
  pop.sincronizarLuzDesdePadre = lightSync.sincronizarLuzDesdePadre
  pop.MapOltV25 = {
    applyMapOltData: adapter.applyMapOltData,
    sendAllConnections: adapter.sendAllConnections,
    ensureSaveButton: adapter.ensureSaveButton,
    pedirGuardado: adapter.pedirGuardado,
  }
  pop.onEngineLoad = () => {
    switchView('dyn')
    updateUI()
  }

  inyectarEstilosScrollbar()
  requestAnimationFrame(() => {
    doCleanup()
    makeModalsDraggable()
  })
  post('ready')
}
