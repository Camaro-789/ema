/**
 * torchTrace.ts
 * Controlador de Linterna (izq/der), propagación exacta de luz por fibra,
 * ventana de trazabilidad (`renderTorchWin`) y panel flotante de hover (`showHoverTrace`)
 * para el motor de Armario (POP v25).
 */
import { domEl, SVG_NS, v25eSvgEl } from '../engineDom'
import { DOMAIN, portInfo } from '../enginePure'
import type {
  OpticalConnection,
  OpticalDomain,
  OpticalEndpoint,
  OpticalEnergyEntry,
} from './opticalModel'
import type { RackCableLike, RackEquipmentLike } from './rackView'
import type { EditSessionRecord, LiveTraceRecord, PulseItemLike } from './traceSession'

export interface TorchState {
  dir: 'L' | 'R' | null
}

export interface TorchStepItem {
  tipo: 'FUSIÓN' | 'CONECTOR' | 'ODF' | 'SPLITTER'
  txt: string
}

export interface TorchLockState {
  label: string
  origin?: string
  seeds: string[]
  dir: 'L' | 'R'
  directConnId: number | null
  items: Array<{ cid: number; src: string; dst: string; root: number }>
  ids: Set<number>
  eps: Set<string>
  eqIds: Set<string>
  cableIds: Set<string>
  cabIds: Set<string>
  hilos: Set<string>
  fusionIds: Set<number>
  pasos: TorchStepItem[]
  roots: Set<number>
  originCid: number | null
  potencia?: number | string | null
  potVal?: number | null
}

export interface TorchUiBridgeLike {
  openTrace?: (payload: Record<string, unknown>) => void
  closeTrace?: () => void
}

export interface LuzGlobalModuleLike {
  getEstado?: () => (Record<string, unknown> & { activa?: boolean }) | null
  mostrarVentanaTorch?: (st: Record<string, unknown>) => void
}

export interface TorchTraceDeps {
  getById: (id: string) => HTMLElement | null
  getUiBridge: () => TorchUiBridgeLike | null
  getLuzGlobal: () => LuzGlobalModuleLike | null
  getTorch: () => TorchState
  getTorchLock: () => TorchLockState | null
  setTorchLock: (lock: TorchLockState | null) => void
  getEpByKey: (key: string) => OpticalEndpoint | undefined
  getConnections: () => OpticalConnection[]
  getEnergy: () => Map<number, OpticalEnergyEntry>
  getTraces: () => LiveTraceRecord[]
  getSession: () => EditSessionRecord | null
  getMatrixOpenPanels: () => Set<string>
  getMatrixOpenCabs: () => Set<string>
  isLuzDesdePadre: () => boolean
  post?: (type: string, payload?: Record<string, unknown>) => void
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: Record<string, unknown>
  ) => OpticalEndpoint
  oppFace: (ep: OpticalEndpoint) => OpticalEndpoint
  splitN: (id: string | number) => number
  cableById: (id: string | number) => RackCableLike | undefined
  hiloInfo: (k: RackCableLike, idx: number) => { nombre: string; hex: string }
  eqOf: (ep: OpticalEndpoint) => RackEquipmentLike | undefined
  epLabel: (ep: OpticalEndpoint) => string
  connOf: (ep: OpticalEndpoint) => OpticalConnection | null
  chainOf: (ep: OpticalEndpoint) => Set<string>
  originConnOf: (ep: OpticalEndpoint) => OpticalConnection | null
  chainDomain: (ep: OpticalEndpoint) => OpticalDomain | null
  portXEst: (ep: OpticalEndpoint) => number
  pulseItems: () => PulseItemLike[]
  chainDirection: (
    rootCid: number
  ) => { kind: 'PON' | 'Datos'; dir: string; txt: string } | null
  metroRowsNodes: (t: LiveTraceRecord, live: boolean) => HTMLElement[]
  lightEnsure: () => void
  toast: (msg: string, kind?: string) => void
  updateUI: () => void
}

export interface TorchTraceController {
  hov: { key: string | null; x: number; y: number }
  torchSvgEl: (d: 'L' | 'R' | null, width?: number, height?: number) => SVGElement
  torchCursor: (d: 'L' | 'R') => string
  applyTorchState: () => void
  setTorch: (d: 'L' | 'R' | null) => void
  partnersOf: (ep: OpticalEndpoint) => OpticalEndpoint[]
  epLuz: (ep: OpticalEndpoint) => string
  epRank: (ep: OpticalEndpoint | null | undefined) => number
  connFlow: (c: OpticalConnection) => [OpticalEndpoint, OpticalEndpoint]
  torchFill: (L: TorchLockState) => void
  torchSetLock: (target: { cid?: number; ep?: OpticalEndpoint }) => void
  torchClear: () => void
  torchSanitize: () => void
  torchTrace: (t: LiveTraceRecord) => boolean
  tl: (ep: OpticalEndpoint) => string
  pasosNodes: (L: TorchLockState) => HTMLElement[]
  renderTorchWin: () => void
  applyTorchMarks: () => void
  hoverEl: () => HTMLElement
  hideHoverTrace: () => void
  showHoverMsg: (msg: unknown) => void
  placeHover: (x: number, y: number) => void
  traceOfConn: (cid: number) => LiveTraceRecord | null
  showHoverTrace: (cid: number, x: number, y: number) => void
}

export function createTorchTraceController(deps: TorchTraceDeps): TorchTraceController {
  const $ = deps.getById
  const hov: { key: string | null; x: number; y: number } = { key: null, x: 0, y: 0 }

  const torchSvgEl = (d: 'L' | 'R' | null, width = 34, height = 28): SVGElement =>
    v25eSvgEl(
      'svg',
      {
        xmlns: SVG_NS,
        width: String(width),
        height: String(height),
        viewBox: '0 0 26 24',
        fill: 'none',
        stroke: '#000',
        'stroke-width': '1.7',
        transform: d === 'L' ? 'scale(-1,1)' : false,
      },
      v25eSvgEl('rect', { x: '2', y: '9', width: '9', height: '6', fill: '#f59e0b' }),
      v25eSvgEl('path', { d: 'M11 8 L15 6 V18 L11 16Z', fill: '#f59e0b' }),
      v25eSvgEl('path', { d: 'M18 8 L23 5 M19 12 H25 M18 16 L23 19' })
    )

  const torchCursor = (d: 'L' | 'R'): string =>
    `url("data:image/svg+xml;utf8,${encodeURIComponent(
      new XMLSerializer().serializeToString(torchSvgEl(d, 34, 28))
    )}") ${d === 'L' ? 6 : 28} 14, crosshair`

  const hoverEl = (): HTMLElement => {
    let d = $('hoverTrace')
    if (!d) {
      d = document.createElement('div')
      d.id = 'hoverTrace'
      d.className = 'hidden'
      document.body.appendChild(d)
    }
    return d
  }

  const hideHoverTrace = (): void => {
    const d = $('hoverTrace')
    if (d) d.classList.add('hidden')
    hov.key = null
  }

  const placeHover = (x: number, y: number): void => {
    const d = hoverEl()
    const w = d.offsetWidth
    const h = d.offsetHeight
    let L = x + 18
    let T = y + 14
    if (L + w > window.innerWidth - 8) L = x - w - 18
    if (T + h > window.innerHeight - 8) T = Math.max(8, window.innerHeight - h - 8)
    d.style.left = `${Math.max(8, L)}px`
    d.style.top = `${T}px`
  }

  const showHoverMsg = (msg: unknown): void => {
    const d = hoverEl()
    const c = document.createElement('div')
    c.className = 'ht-msg'
    c.textContent = String(msg ?? '')
    d.replaceChildren(c)
    d.classList.remove('hidden')
    hov.key = 'msg'
    placeHover(hov.x, hov.y)
  }

  const applyTorchState = (): void => {
    const torch = deps.getTorch()
    document.querySelectorAll('.torch-btn-l, #torchL, #topTorchL').forEach((b) => {
      b.classList.toggle('on', torch.dir === 'L')
    })
    document.querySelectorAll('.torch-btn-r, #torchR, #topTorchR').forEach((b) => {
      b.classList.toggle('on', torch.dir === 'R')
    })
    const dw = $('dynWorld')
    if (dw) dw.style.cursor = torch.dir ? torchCursor(torch.dir) : ''
    const vr = $('viewRack')
    if (vr) vr.style.cursor = torch.dir ? torchCursor(torch.dir) : ''
    document.body.classList.toggle('torching', Boolean(torch.dir))
    document.body.classList.toggle('torching-left', torch.dir === 'L')
    document.body.classList.toggle('torching-right', torch.dir === 'R')
  }

  const torchClear = (): void => {
    deps.setTorchLock(null)
    const torch = deps.getTorch()
    torch.dir = null
    applyTorchState()
    document
      .querySelectorAll('.torch-btn-l, #torchL, #topTorchL, .torch-btn-r, #torchR, #topTorchR')
      .forEach((b) => b.classList.remove('on'))
    document.body.classList.remove('torching', 'torching-left', 'torching-right', 'torchlock')
    deps.updateUI()
    if (!deps.isLuzDesdePadre()) {
      deps.post?.('torch-unlock', {})
    }
  }

  const setTorch = (d: 'L' | 'R' | null): void => {
    const torch = deps.getTorch()
    torch.dir = torch.dir === d ? null : d
    hideHoverTrace()
    applyTorchState()
    if (!torch.dir) {
      torchClear()
      deps.post?.('torch-unlock', {})
      deps.toast('Linterna apagada.')
    } else {
      deps.toast(
        torch.dir === 'L'
          ? 'Linterna IZQUIERDA (hacia origen) activa: haz clic en un puerto, hilo o conexión para pasar luz.'
          : 'Linterna DERECHA (hacia clientes) activa: haz clic en un puerto, hilo o conexión para pasar luz.'
      )
    }
  }

  const partnersOf = (ep: OpticalEndpoint): OpticalEndpoint[] => {
    if (ep.type === 'ODF') return [deps.oppFace(ep)]
    if (ep.type === 'SPLITTER') {
      return ep.port === 'IN'
        ? Array.from({ length: deps.splitN(ep.eqId) }, (_, i) =>
            deps.mkEp(ep.eqId, 'SPLITTER', `OUT ${i + 1}`)
          )
        : [deps.mkEp(ep.eqId, 'SPLITTER', 'IN')]
    }
    return []
  }

  const epLuz = (ep: OpticalEndpoint): string => {
    if (ep.type === 'CABLE') {
      const k = deps.cableById(ep.eqId)
      const m = /(\d+)/.exec(String(ep.port))
      if (k && m) {
        const h = deps.hiloInfo(k, Number(m[1]) - 1)
        return `${k.nombre} · Hilo ${m[1]}${h && h.nombre ? ` · ${h.nombre}` : ''}`
      }
    }
    return deps.epLabel(ep)
  }

  const epRank = (ep: OpticalEndpoint | null | undefined): number => {
    if (!ep) return 9
    if (ep.type === 'OLT') return 0
    if (ep.type === 'SWITCH') return 1
    if (ep.type === 'ODF') return ep.face === 'A' ? 2 : 3
    if (ep.type === 'SPLITTER') return ep.port === 'IN' ? 4 : 5
    return 6
  }

  const connFlow = (c: OpticalConnection): [OpticalEndpoint, OpticalEndpoint] => {
    const en = deps.getEnergy().get(c.id)
    if (en && en.start && en.end) return [en.start, en.end]
    if (c.origin) return [c.from, c.to]
    const rf = epRank(c.from)
    const rt = epRank(c.to)
    if (rf !== rt) return rf < rt ? [c.from, c.to] : [c.to, c.from]
    return deps.portXEst(c.from) <= deps.portXEst(c.to) ? [c.from, c.to] : [c.to, c.from]
  }

  const torchFill = (L: TorchLockState): void => {
    const dir: 'L' | 'R' = L.dir === 'L' || L.dir === 'R' ? L.dir : deps.getTorch().dir || 'R'
    const isLeft = dir === 'L'
    const vistos = new Set<string>()
    const vconn = new Set<number>()
    const vpaso = new Set<string>()
    const cola = [...(L.seeds || [])]

    L.items = []
    L.ids = new Set()
    L.eps = new Set()
    L.eqIds = new Set()
    L.cableIds = new Set()
    L.cabIds = new Set()
    L.hilos = new Set()
    L.fusionIds = new Set()
    L.pasos = []

    const empuja = (k: string) => {
      if (k && !vistos.has(k)) cola.push(k)
    }
    const paso = (a: string, b: string, tipo: TorchStepItem['tipo'], txt: string) => {
      const kk = [a, b].sort().join('~')
      if (vpaso.has(kk)) return
      vpaso.add(kk)
      L.pasos.push({ tipo, txt })
    }
    const markEp = (ep: OpticalEndpoint | null | undefined) => {
      if (!ep) return
      L.eps.add(ep.key)
      if (ep.type === 'CABLE') {
        L.cableIds.add(String(ep.eqId))
        const m = /(\d+)/.exec(String(ep.port))
        if (m) L.hilos.add(`${String(ep.eqId)}:${Number(m[1])}`)
        const kb = deps.cableById(ep.eqId)
        if (kb) L.cabIds.add(kb.cabId)
      } else {
        L.eqIds.add(String(ep.eqId))
        const q = deps.eqOf(ep)
        if (q) L.cabIds.add(q.cabId)
      }
    }

    const connections = deps.getConnections()

    if (L.directConnId) {
      const dc = connections.find((x) => x.id === L.directConnId)
      if (dc) {
        const [up, down] = connFlow(dc)
        vconn.add(dc.id)
        L.ids.add(dc.id)
        const fus = up.type === 'CABLE' || down.type === 'CABLE'
        if (fus) L.fusionIds.add(dc.id)
        L.items.push({ cid: dc.id, src: up.key, dst: down.key, root: dc.id })
        paso(up.key, down.key, fus ? 'FUSIÓN' : 'CONECTOR', `${epLuz(up)} ⇄ ${epLuz(down)}`)
        markEp(up)
        markEp(down)
      }
    }

    while (cola.length) {
      const key = cola.shift()
      if (!key || vistos.has(key)) continue
      vistos.add(key)
      const ep = deps.getEpByKey(key)
      if (!ep) continue
      markEp(ep)
      if (ep.type !== 'CABLE') {
        const q = deps.eqOf(ep)
        const nom = q ? q.nombre : ep.type
        const canCross =
          ep.type === 'ODF'
            ? isLeft
              ? ep.face === 'B'
              : ep.face === 'A'
            : ep.type === 'SPLITTER'
              ? isLeft
                ? ep.port !== 'IN'
                : ep.port === 'IN'
              : false
        if (canCross) {
          partnersOf(ep).forEach((pp) => {
            if (!deps.connOf(pp)) return
            paso(
              key,
              pp.key,
              ep.type === 'ODF' ? 'ODF' : 'SPLITTER',
              ep.type === 'ODF'
                ? `${nom} · P${String(ep.port)} · cara ${ep.face || ''} ➔ cara ${pp.face || ''}`
                : `${nom} · ${String(ep.port)} ➔ ${String(pp.port)}`
            )
            empuja(pp.key)
          })
        }
      }
      connections.forEach((c) => {
        const [up, down] = connFlow(c)
        const match = isLeft ? down.key === key : up.key === key
        if (!match) return
        const otro = isLeft ? up : down
        if (!vconn.has(c.id)) {
          vconn.add(c.id)
          L.ids.add(c.id)
          const fus = ep.type === 'CABLE' || otro.type === 'CABLE'
          if (fus) L.fusionIds.add(c.id)
          L.items.push({ cid: c.id, src: up.key, dst: down.key, root: c.id })
          paso(key, otro.key, fus ? 'FUSIÓN' : 'CONECTOR', `${epLuz(ep)} ⇄ ${epLuz(otro)}`)
        }
        empuja(otro.key)
      })
    }

    const all = deps.pulseItems()
    const roots = new Set<number>()
    L.items.forEach((i) => {
      const it = all.find((x) => x.cid === i.cid)
      if (it) roots.add(it.root)
    })
    L.roots = roots
    const oc = connections.find((c) => c.origin && L.eps.has(c.from.key))
    L.originCid = oc ? oc.id : null
  }

  const torchSetLock = (target: { cid?: number; ep?: OpticalEndpoint }): void => {
    const dir: 'L' | 'R' = deps.getTorch().dir || 'R'
    const seeds: string[] = []
    let label = ''
    let directConnId: number | null = null

    if (target.cid) {
      const c = deps.getConnections().find((x) => x.id === target.cid)
      if (!c) return
      const [up, down] = connFlow(c)
      seeds.push(dir === 'L' ? up.key : down.key)
      directConnId = c.id
      label = `Tramo · ${epLuz(up)} ⇄ ${epLuz(down)}`
    } else if (target.ep) {
      seeds.push(target.ep.key)
      label = `${target.ep.type === 'CABLE' ? 'Hilo · ' : 'Punto · '}${epLuz(target.ep)}`
    }

    if (!seeds.length) return

    const L: TorchLockState = {
      label,
      seeds,
      dir,
      directConnId,
      items: [],
      ids: new Set(),
      eps: new Set(),
      eqIds: new Set(),
      cableIds: new Set(),
      cabIds: new Set(),
      hilos: new Set(),
      fusionIds: new Set(),
      pasos: [],
      roots: new Set(),
      originCid: null,
    }
    torchFill(L)
    if (!L.ids.size && !L.cableIds.size) {
      deps.toast('Ese punto no tiene fibra conectada hacia esa dirección.', 'err')
      return
    }
    L.origin = label
    deps.setTorchLock(L)
    const openPanels = deps.getMatrixOpenPanels()
    const openCabs = deps.getMatrixOpenCabs()
    L.cableIds.forEach((id) => openPanels.add(`cable-${id}`))
    L.eqIds.forEach((id) => openPanels.add(id))
    L.cabIds.forEach((id) => openCabs.add(id))
    deps.updateUI()
  }

  const torchSanitize = (): void => {
    const lock = deps.getTorchLock()
    if (!lock) return
    torchFill(lock)
    if (!lock.ids.size && !lock.cableIds.size) deps.setTorchLock(null)
  }

  const torchTrace = (t: LiveTraceRecord): boolean => {
    const lock = deps.getTorchLock()
    return Boolean(lock && t.connIds.some((id) => lock.ids.has(id)))
  }

  const tl = (ep: OpticalEndpoint): string => {
    const lock = deps.getTorchLock()
    return lock && lock.eps.has(ep.key) ? ' tlit' : ''
  }

  const pasosNodes = (L: TorchLockState): HTMLElement[] => {
    const list = L.pasos || []
    if (!list.length) {
      return [domEl('div', { class: 'tw-step' }, domEl('em', { text: 'Sin empalmes: la luz no pasa de este punto.' }))]
    }
    return list.map((p, i) =>
      domEl(
        'div',
        { class: 'tw-step' },
        domEl('i', { text: String(i + 1) }),
        domEl('span', { class: p.tipo === 'FUSIÓN' ? 'fus' : p.tipo === 'CONECTOR' ? 'con' : '', text: p.tipo }),
        domEl('em', { text: p.txt })
      )
    )
  }

  const renderTorchWin = (): void => {
    const islands = deps.getUiBridge()
    let w = $('torchWin')
    if (!w && !islands) {
      w = document.createElement('div')
      w.id = 'torchWin'
      document.body.appendChild(w)
    }

    const luzGlobalMod = deps.getLuzGlobal()
    const luzGlobal =
      luzGlobalMod && typeof luzGlobalMod.getEstado === 'function' ? luzGlobalMod.getEstado() : null
    const globalActiva = Boolean(luzGlobal && luzGlobal.activa)
    const torchLock = deps.getTorchLock()
    document.body.classList.toggle('torchlock', Boolean(torchLock) || globalActiva)

    if (globalActiva && luzGlobal) {
      if (islands && typeof islands.openTrace === 'function') {
        islands.openTrace(luzGlobal)
        if (w) w.classList.add('hidden')
        deps.lightEnsure()
        return
      }
      if (luzGlobalMod && typeof luzGlobalMod.mostrarVentanaTorch === 'function') {
        luzGlobalMod.mostrarVentanaTorch(luzGlobal)
        deps.lightEnsure()
        return
      }
    }

    if (!torchLock) {
      if (islands && typeof islands.closeTrace === 'function' && !globalActiva) {
        islands.closeTrace()
      }
      if (w) w.classList.add('hidden')
      return
    }

    const L = torchLock
    if (islands && typeof islands.openTrace === 'function') {
      const rawSteps: string[] = []
      if (Array.isArray(L.pasos) && L.pasos.length) {
        L.pasos.forEach((p) => {
          if (p && p.txt) rawSteps.push(p.txt)
        })
      } else if (Array.isArray(L.items)) {
        const conns = deps.getConnections()
        L.items.forEach((it) => {
          const c = conns.find((x) => x.id === it.cid)
          const txt = c ? `${deps.epLabel(c.from)} → ${deps.epLabel(c.to)}` : `Tramo ${it.cid}`
          rawSteps.push(txt)
        })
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
          equipos: L.eqIds ? L.eqIds.size : 0,
        },
      })
      if (w) w.classList.add('hidden')
      deps.lightEnsure()
      return
    }

    if (w) {
      w.classList.remove('hidden')
      const r = L.roots && L.roots.size ? [...L.roots][0] : null
      const dir = r != null ? deps.chainDirection(r) : null
      w.replaceChildren(
        domEl(
          'div',
          { class: 'tw-h' },
          domEl('span', { class: 'tw-ic' }, torchSvgEl(L.dir || 'R', 24, 20)),
          domEl('b', { text: 'PASANDO LUZ · TRAMO EXACTO' }),
          domEl('button', { title: 'Apagar la luz', attrs: { 'data-v25e-click': 'torch-clear' }, text: 'DETENER' })
        ),
        domEl(
          'div',
          { class: 'tw-b' },
          domEl('small', { text: 'Punto pulsado' }),
          domEl('b', { text: L.label }),
          domEl('small', { text: 'Recorrido de la luz (solo esta fibra)' }),
          domEl('div', { class: 'tw-steps' }, ...pasosNodes(L)),
          dir ? domEl('div', { class: `dirbadge ${dir.kind === 'PON' ? 'pon' : 'dat'}`, text: dir.txt }) : null,
          domEl('em', {
            text: `${L.ids.size} tramo(s) · ${(L.fusionIds || new Set()).size} fusión(es) · ${L.cableIds.size} cable(s) · ${L.eqIds.size} equipo(s)`,
          })
        )
      )
    }
    deps.lightEnsure()
  }

  const applyTorchMarks = (): void => {
    document.querySelectorAll('.tlit-mark').forEach((n) => n.classList.remove('tlit', 'tlit-mark'))
    const lock = deps.getTorchLock()
    if (!lock) return
    const mark = (el: HTMLElement | null) => {
      if (el) el.classList.add('tlit', 'tlit-mark')
    }
    lock.eqIds.forEach((id) => mark($(`mxpanel-${id}`)))
    lock.cableIds.forEach((id) => mark($(`mxpanel-cable-${id}`)))
  }

  const traceOfConn = (cid: number): LiveTraceRecord | null => {
    const existing = deps.getTraces().find((x) => x.connIds.includes(cid))
    if (existing) return existing
    const connections = deps.getConnections()
    const c = connections.find((x) => x.id === cid)
    if (!c) return null
    const set = deps.chainOf(c.from)
    const ids = connections
      .filter((k) => set.has(k.from.key) || set.has(k.to.key))
      .map((k) => k.id)
      .sort((a, b) => a - b)
    const oc = deps.originConnOf(c.from)
    const o = oc ? oc.from : c.from
    return {
      id: 0,
      origin: o,
      domain: deps.chainDomain(c.from),
      copper: portInfo(o).media === 'cobre',
      connIds: ids,
      ext: {},
      status: 'closed',
      created: new Date(),
      updated: new Date(),
    }
  }

  const showHoverTrace = (cid: number, x: number, y: number): void => {
    const t = traceOfConn(cid)
    if (!t) return
    const session = deps.getSession()
    const live = Boolean(session && session.trace === t)
    const dom = t.domain && DOMAIN[t.domain] ? DOMAIN[t.domain].label : ''
    const d = hoverEl()
    d.replaceChildren(
      domEl(
        'div',
        { class: 'ht-h' },
        domEl('b', { text: `TRAZABILIDAD ${t.id ? `#${t.id}` : ''} · ${live ? 'EN CURSO' : 'CERRADA'}` }),
        dom ? domEl('span', { text: dom }) : null
      ),
      ...deps.metroRowsNodes(t, false)
    )
    d.classList.remove('hidden')
    placeHover(x, y)
  }

  return {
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
  }
}
