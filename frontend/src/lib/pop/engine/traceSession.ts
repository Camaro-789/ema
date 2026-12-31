/**
 * traceSession.ts
 * Trazabilidad viva, sesión de edición de conexiones, diálogo de señal de origen
 * y utilidades de visualización de ruta (metroRowsNodes, traceCrumbsNodes, chainDirection)
 * para el motor de Armario (POP v25).
 */
import { domEl } from '../engineDom'
import { ATT_KM, EXT_TYPES, LOSS, portInfo, powerState } from '../enginePure'
import {
  fmtDbm,
  type OpticalConnection,
  type OpticalDomain,
  type OpticalEndpoint,
  type OpticalEnergyEntry,
  type TryConnectOptions,
  type TryConnectResult,
} from './opticalModel'
import type { RackCableLike, RackEquipmentLike } from './rackView'

export interface ExtHopEntry {
  type: string
  name: string
  km: number
  loss: number
}

export interface LiveTraceRecord {
  id: number
  origin: OpticalEndpoint
  domain: OpticalDomain | null
  copper: boolean
  connIds: number[]
  ext: Record<string, ExtHopEntry[]>
  status: 'open' | 'closed'
  created: Date
  updated: Date
}

export interface EditSessionRecord {
  trace: LiveTraceRecord
  origin: OpticalEndpoint
  cursor: OpticalEndpoint | null
  steps: number[]
  signal: OpticalDomain | null
  newOrigin: boolean
  exit: OpticalEndpoint | null
  final: boolean
  extSnap: string
}

export interface TraceNodeRow {
  key: string
  label: string
  power: number | null
  kind: 'origen' | 'punto' | 'calle'
  km?: number
  loss?: number
  copper: boolean
  hex: string | null
  state: 'ok' | 'low' | 'high'
}

export interface PulseItemLike {
  cid: number
  root: number
  parent?: number | null
  src: string
  dst: string
}

export interface TraceSignalUiBridgeLike {
  closeSignalConfig?: () => void
  openSignalConfig?: (opts: {
    epLabel: string
    initialType: OpticalDomain
    initialTx: number
    onConfirm: (sg: OpticalDomain, tx: number) => void
  }) => void
}

export interface TraceSessionDeps {
  getById: (id: string) => HTMLElement | null
  getUiBridge: () => TraceSignalUiBridgeLike | null
  getEpByKey: (key: string) => OpticalEndpoint | undefined
  getConnections: () => OpticalConnection[]
  setConnections: (conns: OpticalConnection[]) => void
  getEnergy: () => Map<number, OpticalEnergyEntry>
  getTraces: () => LiveTraceRecord[]
  nextTraceId: () => number
  getTraceLog: () => unknown[]
  getSession: () => EditSessionRecord | null
  setSession: (s: EditSessionRecord | null) => void
  getCabinetsCount: () => number
  getDynLayout: () => Record<string, { x: number; y: number }>
  getColX: () => Record<string, number>
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: Record<string, unknown>
  ) => OpticalEndpoint
  eqById: (id: string | number) => RackEquipmentLike | undefined
  eqOf: (ep: OpticalEndpoint) => RackEquipmentLike | undefined
  cableById: (id: string | number) => RackCableLike | undefined
  cabNameOf: (id: string) => string
  cabColorOf: (id: string) => string
  epLabel: (ep: OpticalEndpoint) => string
  connOf: (ep: OpticalEndpoint) => OpticalConnection | null
  chainOf: (ep: OpticalEndpoint) => Set<string>
  originsIn: (...eps: OpticalEndpoint[]) => OpticalEndpoint[]
  originConnOf: (ep: OpticalEndpoint) => OpticalConnection | null
  chainDomain: (ep: OpticalEndpoint) => OpticalDomain | null
  getTx: (ep: OpticalEndpoint) => number
  splitLoss: (id: string | number) => number
  tryConnect: (
    a: OpticalEndpoint,
    b: OpticalEndpoint,
    asOrigin?: boolean,
    opt?: TryConnectOptions
  ) => TryConnectResult
  pulseItems: () => PulseItemLike[]
  hideLineMenu: () => void
  showLineMenu: (cid: number, x: number, y: number) => void
  toast: (msg: string, kind?: string) => void
  updateUI: () => void
  renderTreeView: () => void
  triggerAutoSave: () => void
}

export interface TraceSessionController {
  oppFace: (e: OpticalEndpoint) => OpticalEndpoint
  isSplitOut: (e: OpticalEndpoint) => boolean
  startsAsOrigin: (ep: OpticalEndpoint) => boolean
  openEnds: () => OpticalEndpoint[]
  sessionDomain: () => OpticalDomain | null
  powerAtOpenEnd: (e: OpticalEndpoint) => number | null
  traceNodes: (t: LiveTraceRecord) => TraceNodeRow[]
  portXEst: (ep: OpticalEndpoint) => number
  chainDirection: (
    rootCid: number
  ) => { kind: 'PON' | 'Datos'; dir: 'vertical' | 'derecha' | 'izquierda'; txt: string; origin: string; end: string } | null
  traceCrumbsNodes: (t: LiveTraceRecord) => HTMLElement[]
  metroRowsNodes: (t: LiveTraceRecord, live: boolean) => HTMLElement[]
  toggleDock: () => void
  renderDock: () => void
  beginSession: (ep: OpticalEndpoint, signal?: OpticalDomain | null) => void
  startContinue: (originEp: OpticalEndpoint, cursor?: OpticalEndpoint | null) => void
  rightClickEndpoint: (ep: OpticalEndpoint) => void
  sessionClick: (ep: OpticalEndpoint, ev: MouseEvent) => void
  sessionStep: (target: OpticalEndpoint) => void
  addExt: () => void
  undoStep: () => void
  finishSession: (silent?: boolean) => void
  cancelSession: (silent?: boolean) => void
  clearHistory: () => void
  sessionSanitize: () => void
  closeSignal: () => void
  askSignal: (ep: OpticalEndpoint, cb: (sg: OpticalDomain, tx: number) => void) => void
  renderEditBar: () => void
  applySessionMarks: () => void
}

export function createTraceSessionController(deps: TraceSessionDeps): TraceSessionController {
  const $ = deps.getById
  let dockOpen = true

  const oppFace = (e: OpticalEndpoint): OpticalEndpoint =>
    deps.mkEp(e.eqId, 'ODF', e.port, e.face === 'A' ? 'B' : 'A', e.extra)

  const isSplitOut = (e: OpticalEndpoint): boolean =>
    e.type === 'SPLITTER' && /^OUT/.test(String(e.port))

  const startsAsOrigin = (ep: OpticalEndpoint): boolean => {
    const pi = portInfo(ep)
    if (!pi.origin) return false
    const session = deps.getSession()
    return (
      pi.active ||
      Boolean(session && session.newOrigin && !session.steps.length && session.origin.key === ep.key)
    )
  }

  const openEnds = (): OpticalEndpoint[] => {
    const session = deps.getSession()
    if (!session) return []
    const out: OpticalEndpoint[] = []
    const set = deps.chainOf(session.origin)
    set.forEach((k) => {
      const e = deps.getEpByKey(k)
      if (!e || deps.connOf(e)) return
      if (e.key === session.origin.key) {
        out.push(e)
        return
      }
      const pi = portInfo(e)
      if (pi.kind === 'ODF' || pi.kind === 'SPLITTER') out.push(e)
    })
    return out
  }

  const sessionDomain = (): OpticalDomain | null => {
    const session = deps.getSession()
    if (!session) return null
    return (
      deps.chainDomain(session.origin) ||
      portInfo(session.origin).domain ||
      session.signal ||
      session.trace.domain ||
      null
    )
  }

  const powerAtOpenEnd = (e: OpticalEndpoint): number | null => {
    const session = deps.getSession()
    if (session && e.key === session.origin.key && !deps.connOf(e)) return deps.getTx(e)
    let partner: OpticalEndpoint | null = null
    let loss = 0
    if (e.type === 'ODF') {
      partner = oppFace(e)
      loss = LOSS.splice
    } else if (isSplitOut(e)) {
      partner = deps.mkEp(e.eqId, 'SPLITTER', 'IN')
      loss = deps.splitLoss(e.eqId)
    }
    if (!partner) return null
    const c = deps.connOf(partner)
    const en = c ? deps.getEnergy().get(c.id) : undefined
    return en ? en.power - loss : null
  }

  const traceNodes = (t: LiveTraceRecord): TraceNodeRow[] => {
    const nodes: TraceNodeRow[] = []
    const dom = t.domain
    const cu = Boolean(t.copper)
    const energy = deps.getEnergy()
    const connections = deps.getConnections()

    const mk = (
      ep: OpticalEndpoint,
      power: number | null,
      kind: 'origen' | 'punto'
    ): TraceNodeRow => ({
      key: ep.key,
      label: deps.epLabel(ep),
      power,
      kind,
      copper: cu,
      hex: ep.type === 'CABLE' && ep.extra && typeof ep.extra.hex === 'string' ? ep.extra.hex : null,
      state: power == null ? 'ok' : powerState({ power, domain: dom, copper: cu }),
    })

    const cs = t.connIds
      .map((id) => connections.find((c) => c.id === id))
      .filter((c): c is OpticalConnection => Boolean(c))

    if (!cs.length) {
      if (t.origin) nodes.push(mk(t.origin, deps.getTx(t.origin), 'origen'))
      return nodes
    }

    cs.forEach((c) => {
      const en = energy.get(c.id)
      const a = en ? en.start : c.from
      const b = en ? en.end : c.to
      if (!nodes.length || nodes[nodes.length - 1].key !== a.key) {
        nodes.push(mk(a, en ? en.power + LOSS.conn : null, c.origin ? 'origen' : 'punto'))
      }
      nodes.push(mk(b, en ? en.power : null, 'punto'))
      if (b.type === 'CABLE' && t.ext[b.key]) {
        let p = en ? en.power : null
        t.ext[b.key].forEach((x) => {
          const l = x.loss + (x.km || 0) * ATT_KM
          if (p != null) p -= l
          const extMeta = EXT_TYPES[x.type] || { label: x.type, loss: 0 }
          nodes.push({
            key: `ext|${b.key}|${nodes.length}`,
            label: `${extMeta.label} · ${x.name}`,
            power: p,
            kind: 'calle',
            km: x.km,
            loss: l,
            copper: false,
            hex: null,
            state: p == null ? 'ok' : powerState({ power: p, domain: dom, copper: false }),
          })
        })
      }
    })
    return nodes
  }

  const portXEst = (ep: OpticalEndpoint): number => {
    const id = String(ep.eqId)
    const eq = deps.eqById(id)
    const isCable = ep.type === 'CABLE'
    const col = isCable
      ? 'cable'
      : eq && eq.tipo === 'ODF'
        ? 'odf'
        : eq && eq.tipo === 'SPLITTER'
          ? 'spl'
          : 'dev'
    const w = isCable ? 118 : col === 'odf' ? 56 : col === 'spl' ? 38 : 104
    const layout = deps.getDynLayout()
    const colX = deps.getColX()
    const x0 = layout[id] ? layout[id].x : (colX[col] ?? 0)
    const right =
      (!isCable && ep.type !== 'ODF' && ep.type !== 'SPLITTER') ||
      (ep.type === 'ODF' && ep.face === 'B') ||
      (ep.type === 'SPLITTER' && /^OUT/.test(String(ep.port)))
    return right ? x0 + w : x0
  }

  const chainDirection = (
    rootCid: number
  ): {
    kind: 'PON' | 'Datos'
    dir: 'vertical' | 'derecha' | 'izquierda'
    txt: string
    origin: string
    end: string
  } | null => {
    const items = deps.pulseItems().filter((i) => i.root === rootCid)
    if (!items.length) return null
    const by = new Map(items.map((i) => [i.cid, i]))
    const depth = (item: PulseItemLike): number => {
      let cur = item
      let d = 0
      let g = 0
      while (cur.parent != null && by.has(cur.parent) && g++ < 200) {
        const next = by.get(cur.parent)
        if (!next) break
        cur = next
        d++
      }
      return d
    }
    const first = by.get(rootCid)
    if (!first) return null
    const last = items.reduce((m, i) => (depth(i) >= depth(m) ? i : m), first)
    const o = deps.getEpByKey(first.src)
    const f = deps.getEpByKey(last.dst)
    if (!o || !f) return null
    const dx = portXEst(f) - portXEst(o)
    const dir: 'vertical' | 'derecha' | 'izquierda' =
      Math.abs(dx) < 8 ? 'vertical' : dx > 0 ? 'derecha' : 'izquierda'
    const en = deps.getEnergy().get(rootCid)
    const kind: 'PON' | 'Datos' = en && en.domain === 'ACCESO' ? 'PON' : 'Datos'
    return {
      kind,
      dir,
      txt: `${kind} ${dir === 'derecha' ? '▶' : dir === 'izquierda' ? '◀' : '▼'} ${dir}`,
      origin: deps.epLabel(o),
      end: deps.epLabel(f),
    }
  }

  const traceCrumbsNodes = (t: LiveTraceRecord): HTMLElement[] => {
    const nodes = traceNodes(t)
    const out: Array<{ id?: string; t: string; cab?: string | null; cls: string }> = []
    let calle = false
    const shortName = (n: string): string => {
      const m = /^gabinete\s*(\d+)$/i.exec(n)
      return m ? `Gab${m[1]}` : n
    }
    const cabCount = deps.getCabinetsCount()
    nodes.forEach((n) => {
      if (n.kind === 'calle') {
        if (!calle) {
          out.push({ t: 'Calle', cls: 'calle' })
          calle = true
        }
        return
      }
      const ep = deps.getEpByKey(n.key)
      if (!ep) return
      let name: string
      let cab: string | null = null
      if (ep.type === 'CABLE') {
        const k = deps.cableById(ep.eqId)
        name = k ? k.nombre : 'Cable'
        cab = k ? k.cabId : null
      } else {
        const e = deps.eqOf(ep)
        name = e ? e.nombre.replace(/\s*\(.*\)$/, '') : ep.type
        cab = e ? e.cabId : null
      }
      const id = `${ep.type}|${String(ep.eqId)}`
      if (out.length && out[out.length - 1].id === id) return
      out.push({
        id,
        t: name + (cab && cabCount > 1 ? ` ${shortName(deps.cabNameOf(cab))}` : ''),
        cab,
        cls: ep.type === 'CABLE' ? 'cable' : '',
      })
    })
    const oc =
      t.origin &&
      deps.getConnections().find((c) => c.origin && c.from.key === t.origin.key)
    const dr = oc && deps.getEnergy().has(oc.id) ? chainDirection(oc.id) : null
    const crumbKids: HTMLElement[] = []
    out.forEach((x, i) => {
      if (i > 0) crumbKids.push(domEl('i', { text: '➔' }))
      crumbKids.push(
        domEl('span', {
          class: `cr ${x.cls}`.trim(),
          style: x.cab ? `--cc:${deps.cabColorOf(x.cab)}` : '',
          text: x.t,
        })
      )
    })
    return [
      ...(dr ? [domEl('div', { class: `dirbadge ${dr.kind === 'PON' ? 'pon' : 'dat'}`, text: dr.txt })] : []),
      domEl('div', { class: 'crumbs' }, ...crumbKids),
    ]
  }

  const metroRowsNodes = (t: LiveTraceRecord, live: boolean): HTMLElement[] => {
    const nodes = traceNodes(t)
    return [
      ...traceCrumbsNodes(t),
      domEl(
        'div',
        { class: 'metro' },
        ...nodes.map((n, i) => {
          const sub =
            n.kind === 'calle'
              ? `CALLE · ${n.km ? `${n.km} km · ` : ''}pérdida ${(n.loss ?? 0).toFixed(1)} dB`
              : n.kind === 'origen'
                ? 'ORIGEN · gabinete'
                : n.hex
                  ? 'sale del gabinete'
                  : 'GABINETE'
          return domEl(
            'div',
            { class: `mrow ${n.kind} st-${n.state}${live && i === nodes.length - 1 ? ' new' : ''}` },
            domEl('span', { class: 'c', style: n.hex ? `background:${n.hex}` : '' }),
            domEl('div', { class: 'lb' }, n.label, domEl('small', { text: sub })),
            domEl('span', {
              class: 'mp',
              text: n.power == null ? '—' : n.copper ? 'ETH' : `${fmtDbm(n.power)} dBm`,
            })
          )
        })
      ),
    ]
  }

  const renderDock = (): void => {
    const d = $('traceDock')
    if (d) {
      d.classList.add('hidden')
      d.style.display = 'none'
    }
  }

  const renderEditBar = (): void => {
    const b = $('editBar')
    if (b) {
      b.classList.add('hidden')
      b.style.display = 'none'
    }
  }

  const toggleDock = (): void => {
    dockOpen = !dockOpen
    void dockOpen
    renderDock()
    renderEditBar()
  }

  const beginSession = (ep: OpticalEndpoint, signal?: OpticalDomain | null): void => {
    deps.hideLineMenu()
    const t: LiveTraceRecord = {
      id: deps.nextTraceId(),
      origin: ep,
      domain: portInfo(ep).domain || signal || 'ACCESO',
      copper: portInfo(ep).media === 'cobre',
      connIds: [],
      ext: {},
      status: 'open',
      created: new Date(),
      updated: new Date(),
    }
    deps.getTraces().push(t)
    deps.setSession({
      trace: t,
      origin: ep,
      cursor: ep,
      steps: [],
      signal: signal || 'ACCESO',
      newOrigin: !deps.originsIn(ep).length,
      exit: null,
      final: false,
      extSnap: '{}',
    })
    deps.toast(`Conectando ${deps.epLabel(ep)} → Selecciona el puerto destino (verde) o pulsa ESC para cancelar.`)
    deps.updateUI()
  }

  const startContinue = (originEp: OpticalEndpoint, cursor?: OpticalEndpoint | null): void => {
    deps.hideLineMenu()
    const set = deps.chainOf(originEp)
    const ids = deps
      .getConnections()
      .filter((c) => set.has(c.from.key) || set.has(c.to.key))
      .map((c) => c.id)
      .sort((x, y) => x - y)
    const traces = deps.getTraces()
    let t = traces.find((x) => x.connIds.some((id) => ids.includes(id)))
    if (!t) {
      const oc = deps.originConnOf(originEp)
      const o = oc ? oc.from : originEp
      t = {
        id: deps.nextTraceId(),
        origin: o,
        domain: deps.chainDomain(originEp),
        copper: portInfo(o).media === 'cobre',
        connIds: ids,
        ext: {},
        status: 'closed',
        created: new Date(),
        updated: new Date(),
      }
      traces.push(t)
    }
    t.status = 'open'
    const newSession: EditSessionRecord = {
      trace: t,
      origin: originEp,
      cursor: cursor || null,
      steps: [],
      signal: null,
      newOrigin: false,
      exit: null,
      final: false,
      extSnap: JSON.stringify(t.ext),
    }
    deps.setSession(newSession)
    const ends = openEnds()
    if (!newSession.cursor && ends.length === 1) newSession.cursor = ends[0]
    deps.updateUI()
  }

  const finishSession = (silent = false): void => {
    const session = deps.getSession()
    if (!session) return
    const t = session.trace
    const traces = deps.getTraces()
    if (!t.connIds.length) {
      const idx = traces.indexOf(t)
      if (idx >= 0) traces.splice(idx, 1)
      deps.setSession(null)
      if (!silent) deps.toast('Trazabilidad vacía descartada.')
      deps.updateUI()
      return
    }
    t.status = 'closed'
    t.updated = new Date()
    deps.setSession(null)
    if (!silent) deps.toast(`Trazabilidad #${t.id} finalizada.`)
    deps.updateUI()
  }

  const cancelSession = (silent = false): void => {
    const s = deps.getSession()
    if (!s) return
    const t = s.trace
    const ids = new Set(s.steps)
    const n = s.steps.length
    deps.setConnections(deps.getConnections().filter((c) => !ids.has(c.id)))
    t.connIds = t.connIds.filter((id) => !ids.has(id))
    const traces = deps.getTraces()
    if (s.newOrigin) {
      const i = traces.indexOf(t)
      if (i >= 0) traces.splice(i, 1)
    } else {
      t.ext = JSON.parse(s.extSnap) as Record<string, ExtHopEntry[]>
      t.status = 'closed'
    }
    deps.setSession(null)
    if (!silent) deps.toast(n ? `Conexión cancelada: ${n} tramo(s) descartado(s).` : 'Conexión cancelada.')
    deps.updateUI()
  }

  const rightClickEndpoint = (ep: OpticalEndpoint): void => {
    const pi = portInfo(ep)
    const c = deps.connOf(ep)
    const session = deps.getSession()
    if (session) {
      if (session.cursor && ep.key === session.cursor.key) {
        cancelSession(true)
        deps.toast('Selección cancelada.')
        deps.updateUI()
        return
      }
      if (openEnds().some((e) => e.key === ep.key)) {
        session.cursor = ep
        session.exit = null
        session.final = false
        deps.updateUI()
        return
      }
      deps.toast('Ya hay una conexión en curso. Selecciona un puerto libre o pulsa ESC para cancelar.', 'err')
      return
    }
    if (c) {
      deps.toast('Ese puerto ya está conectado. Usa el modo cortar (✂) o selecciónalo para ver sus opciones.', 'err')
      return
    }
    beginSession(ep, pi.needsSignal ? 'ACCESO' : null)
  }

  const sessionStep = (target: OpticalEndpoint): void => {
    const s = deps.getSession()
    if (!s || !s.cursor) {
      cancelSession(true)
      return
    }
    let first = s.newOrigin && !s.steps.length
    const piCursor = portInfo(s.cursor)
    const piTarget = portInfo(target)
    if (!piCursor.origin && !piTarget.origin) {
      first = false
      s.newOrigin = false
    } else if (
      first &&
      deps.originsIn(target).length > 0 &&
      deps.originsIn(s.cursor).length === 0 &&
      !piCursor.active
    ) {
      first = false
      s.newOrigin = false
      const realOrig = deps.originsIn(target)[0]
      if (realOrig) s.trace.origin = realOrig
    }
    let fromEp = s.cursor
    let toEp = target
    let isOrig = first
    if (piTarget.active && !piCursor.active) {
      fromEp = target
      toEp = s.cursor
      isOrig = true
    } else if (
      !piCursor.origin &&
      piTarget.origin &&
      deps.originsIn(s.cursor, target).length === 0
    ) {
      fromEp = target
      toEp = s.cursor
      isOrig = true
    }
    const r = deps.tryConnect(fromEp, toEp, isOrig, {
      keepDir: true,
      silent: true,
      signal: s.signal,
    })
    if (!r.ok || !r.conn) {
      deps.toast(r.msg || 'No se pudo conectar.', 'err')
      return
    }
    s.steps.push(r.conn.id)
    s.trace.connIds.push(r.conn.id)
    s.trace.updated = new Date()
    finishSession(true)
    deps.updateUI()
    deps.triggerAutoSave()
    deps.toast(`✓ Conectado: ${deps.epLabel(r.conn.from)} → ${deps.epLabel(r.conn.to)} (Guardado automático)`)
  }

  const sessionClick = (ep: OpticalEndpoint, ev: MouseEvent): void => {
    const session = deps.getSession()
    if (session?.cursor && ep.key === session.cursor.key) {
      cancelSession(true)
      deps.toast('Selección cancelada.')
      deps.updateUI()
      return
    }
    const c = deps.connOf(ep)
    if (c) {
      deps.showLineMenu(c.id, ev.clientX, ev.clientY)
      return
    }
    sessionStep(ep)
  }

  const addExt = (): void => {
    const session = deps.getSession()
    if (!session || !session.exit) {
      deps.toast('Los puntos de la calle se agregan después de un hilo (salida del gabinete).', 'err')
      return
    }
    const typeEl = $('extType')
    const nameEl = $('extName')
    const kmEl = $('extKm')
    const type = typeEl instanceof HTMLSelectElement || typeEl instanceof HTMLInputElement ? typeEl.value : 'fusion'
    const name = (nameEl instanceof HTMLInputElement ? nameEl.value : '').trim()
    const km = Math.max(0, parseFloat(kmEl instanceof HTMLInputElement ? kmEl.value : '0') || 0)
    const d = EXT_TYPES[type] || { label: type, loss: 0 }
    const k = session.exit.key
    const arr = (session.trace.ext[k] = session.trace.ext[k] || [])
    arr.push({ type, name: name || `${d.label} ${arr.length + 1}`, km, loss: d.loss })
    session.trace.updated = new Date()
    deps.updateUI()
  }

  const undoStep = (): void => {
    const session = deps.getSession()
    if (!session) return
    if (session.exit) {
      const arr = session.trace.ext[session.exit.key]
      if (arr && arr.length) {
        arr.pop()
        session.trace.updated = new Date()
        deps.toast('Último punto de la calle deshecho')
        deps.updateUI()
        return
      }
    }
    if (!session.steps.length) {
      deps.toast('No hay tramos que deshacer.', 'err')
      return
    }
    const id = session.steps.pop()
    if (id === undefined) return
    const connections = deps.getConnections()
    const c = connections.find((x) => x.id === id)
    session.trace.connIds = session.trace.connIds.filter((x) => x !== id)
    deps.setConnections(connections.filter((x) => x.id !== id))
    if (c) {
      ;[c.from, c.to].forEach((e) => {
        if (e.type === 'CABLE') delete session.trace.ext[e.key]
      })
    }
    session.exit = null
    session.final = false
    const ends = openEnds()
    session.cursor =
      (c && ends.find((e) => e.key === c.from.key)) || (ends.length === 1 ? ends[0] : null)
    session.trace.updated = new Date()
    deps.toast('Último tramo deshecho')
    deps.updateUI()
  }

  const clearHistory = (): void => {
    deps.getTraceLog().length = 0
    const traces = deps.getTraces()
    const session = deps.getSession()
    for (let i = traces.length - 1; i >= 0; i--) {
      if (traces[i].status === 'closed' && !(session && session.trace === traces[i])) {
        traces.splice(i, 1)
      }
    }
    deps.renderTreeView()
  }

  const sessionSanitize = (): void => {
    const session = deps.getSession()
    if (!session) return
    const conns = deps.getConnections()
    session.steps = session.steps.filter((id) => conns.some((c) => c.id === id))
    if (session.exit && !deps.connOf(session.exit)) session.exit = null
    const ends = openEnds()
    if (session.cursor && !ends.some((e) => e.key === session.cursor?.key)) {
      session.cursor = session.exit || session.final ? null : ends.length === 1 ? ends[0] : null
    }
  }

  const closeSignal = (): void => {
    const islands = deps.getUiBridge()
    if (islands && typeof islands.closeSignalConfig === 'function') {
      islands.closeSignalConfig()
    }
    const m = $('sigModal')
    if (m) m.remove()
  }

  const askSignal = (
    ep: OpticalEndpoint,
    cb: (sg: OpticalDomain, tx: number) => void
  ): void => {
    closeSignal()
    const islands = deps.getUiBridge()
    if (islands && typeof islands.openSignalConfig === 'function') {
      islands.openSignalConfig({
        epLabel: deps.epLabel(ep),
        initialType: 'ENLACE',
        initialTx: -2,
        onConfirm: (sg, tx) => {
          cb(sg, tx)
        },
      })
      return
    }

    const m = document.createElement('div')
    m.id = 'sigModal'
    m.className = 'ov'
    m.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:510000 !important;display:flex;align-items:center;justify-content:center;'

    const sgTitle = deps.epLabel(ep)
    const opcionSenal = (value: string, checked: boolean, titulo: string, desc: string) => {
      const r = domEl('input', { type: 'radio', name: 'sg', value, checked })
      return domEl(
        'label',
        { class: 'sg' },
        r,
        domEl('span', null, domEl('b', { text: titulo }), domEl('br'), domEl('small', { text: desc }))
      )
    }

    m.appendChild(
      domEl(
        'div',
        { class: 'modal', style: 'width:470px' },
        domEl('div', { class: 'sh', text: `Origen en ${sgTitle}` }),
        domEl(
          'div',
          { style: 'padding:14px;display:flex;flex-direction:column;gap:10px;font-size:11px' },
          domEl('b', { style: 'font-size:12px', text: '¿Qué señal entra por este hilo?' }),
          opcionSenal(
            'ENLACE',
            true,
            'ENLACE de datos',
            'Viene de un SFP (OLT, switch o core). Podrá conectarse a puertos de switch, core u OLT.'
          ),
          opcionSenal(
            'ACCESO',
            false,
            'ACCESO (PON)',
            'Señal de la red de acceso. Podrá terminar en una PON (vista de subida), pero nunca en un puerto de enlace (switch/core).'
          ),
          domEl(
            'label',
            null,
            domEl('b', { text: 'POTENCIA QUE LLEGA AL HILO (dBm, + o −)' }),
            domEl('input', {
              id: 'sgTx',
              type: 'number',
              step: '0.1',
              value: '-2',
              style: 'width:100%;border:1px solid #000;padding:7px;margin-top:5px',
            })
          ),
          domEl(
            'div',
            { style: 'display:flex;gap:8px;justify-content:flex-end' },
            domEl('button', { class: 'btn', id: 'sgNo', text: 'CANCELAR' }),
            domEl('button', { class: 'btn dark', id: 'sgOk', text: 'EMPEZAR' })
          )
        )
      )
    )

    document.body.appendChild(m)

    let touched = false
    const tx = $('sgTx')
    if (tx instanceof HTMLInputElement) {
      tx.oninput = () => {
        touched = true
      }
    }
    m.querySelectorAll<HTMLInputElement>('input[name=sg]').forEach((r) => {
      r.onchange = () => {
        if (!touched && tx instanceof HTMLInputElement) {
          tx.value = r.value === 'ACCESO' ? '0' : '-2'
        }
      }
    })
    const btnNo = $('sgNo')
    if (btnNo) btnNo.onclick = closeSignal
    const btnOk = $('sgOk')
    if (btnOk) {
      btnOk.onclick = () => {
        const v = tx instanceof HTMLInputElement ? parseFloat(tx.value) : 0
        const checked = m.querySelector<HTMLInputElement>('input[name=sg]:checked')
        const sg: OpticalDomain = checked?.value === 'ACCESO' ? 'ACCESO' : 'ENLACE'
        closeSignal()
        cb(sg, Number.isNaN(v) ? 0 : v)
      }
      btnOk.focus()
    }
  }

  const applySessionMarks = (): void => {
    const session = deps.getSession()
    document.body.classList.toggle('editing', Boolean(session))
    document
      .querySelectorAll<HTMLElement>('.tgt-ok,.tgt-no,.tgt-tail,.tgt-cur,.tgt-hover-target')
      .forEach((el) => {
        el.classList.remove('tgt-ok', 'tgt-no', 'tgt-tail', 'tgt-cur', 'tgt-hover-target')
        if (el.dataset.t0 !== undefined) {
          el.title = el.dataset.t0
        }
      })
    if (!session) return
    const ends = new Set(openEnds().map((e) => e.key))
    document.querySelectorAll<HTMLElement>('[data-ep]').forEach((el) => {
      const epKey = el.dataset.ep
      if (!epKey) return
      const ep = deps.getEpByKey(epKey)
      if (!ep) return
      if (session.cursor && ep.key === session.cursor.key) {
        el.classList.add('tgt-cur')
        return
      }
      if (ends.has(ep.key)) {
        el.classList.add('tgt-tail')
        return
      }
      if (el.dataset.t0 === undefined) el.dataset.t0 = el.title || ''
    })
  }

  return {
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
  }
}
