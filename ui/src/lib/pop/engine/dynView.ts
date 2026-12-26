/**
 * dynView.ts
 * Panel Dinámico (Papel Dinámico estilo OZMap) del motor de Armario (POP v25):
 * renderizado de nodos (Cable, Splitter, ODF, OLT, Switch), layout/auto-layout,
 * zoom/scroll persistente, modo cortar, menú contextual de nodo y ruteo ortogonal SVG.
 */
import { clearSvg, domEl, instalarPanScroll } from '../engineDom'
import { createDynEquipmentRenderer } from './dynEquipmentRender'
import type { OzTipBuilder } from '../engineModals'
import type { TaggedEntityLike } from '../engineTags'
import { CAB_COLORS } from '../enginePure'
import {
  ORT_EPS,
  calcularRutaOrtogonal,
  depurarListaWaypoints,
  orientacionDeSalida,
  type Punto2D as RoutePoint,
  type WaypointOrtogonal as RouteWaypoint,
} from '../engineRouting'
import {
  loadBandejasFor,
  loadDynLayoutFor,
  loadWaypointsFor,
  saveBandejasFor,
  saveDynLayoutFor,
  saveWaypointsFor,
} from '../engineStorage'
import type { OpticalConnection, OpticalEndpoint, OpticalEnergyEntry } from './opticalModel'
import type { RackCabinetLike, RackCableLike, RackEquipmentLike } from './rackView'
import type { EditSessionRecord } from './traceSession'

export interface DynCableLike extends RackCableLike {
  cable_tipo?: {
    fibrasLoose?: number
    etiquetas_colores?: Record<string, string> | null
    propiedades?: {
      fibrasLoose?: number
      fibras_por_tubo?: number
    }
  }
  etiquetas?: string[]
  etiqueta?: string
}

export interface DynState {
  scale: number
  layout: Record<string, { x: number; y: number }>
  link: unknown
  nodeDrag: unknown
  raf: number
  waypoints: Record<string, RouteWaypoint[]>
  waypointDrag: unknown
  puntoPendiente: unknown
  activeKey: string | null
  routes: Record<
    string,
    { pts: RoutePoint[]; p1: RoutePoint; p2: RoutePoint; s1: string; s2: string }
  >
  hasSavedLayout: boolean
  _wpFor: string | number | null
  _layFor: string | number | null
  bandejasCerradas: Set<string>
  _bdFor: string | number | null
  cutMode?: boolean
  _ignorarMenuLinea?: boolean
}

export interface DynViewScrollState {
  l: number
  t: number
  loaded: boolean
  _centeredOnce: boolean
}

export interface DynViewDeps {
  getById: (id: string) => HTMLElement | null
  getDyn: () => DynState
  getDynView: () => DynViewScrollState
  getCurrentArmarioId: () => string | number | null | undefined
  getCurrentCabId: () => string
  getCurrentView: () => string
  getDynCab: () => string
  setDynCab: (id: string) => void
  getCabinets: () => RackCabinetLike[]
  getCables: () => DynCableLike[]
  getEquipmentData: () => RackEquipmentLike[]
  getConnections: () => OpticalConnection[]
  getEnergy: () => Map<number, OpticalEnergyEntry>
  getForcedOrigin: () => OpticalEndpoint | null
  getSession: () => EditSessionRecord | null
  getTorchDir: () => 'L' | 'R' | null
  setTorch: (d: 'L' | 'R' | null) => void
  getFibraInspector: () => { abrir?: (id: number) => void } | null
  tipOf: WeakMap<Element, OzTipBuilder>
  setOzTip: <T extends Element>(el: T, builder: OzTipBuilder) => T
  showOzDynTip: (ev: MouseEvent, tip: OzTipBuilder) => void
  hideOzDynTip: () => void
  openDynModal: (node: Node) => HTMLElement
  closeDynModal: () => void
  openModal: () => void
  syncAddModal: () => void
  hideLineMenu: () => void
  openEditModal: (id: string | number) => void
  moveCable: (id: string | number) => void
  deleteCable: (id: string | number) => void
  moveEquipment: (id: string | number) => void
  deleteEquipment: (id: string | number) => void
  cableById: (id: string | number) => DynCableLike | undefined
  hiloInfo: (k: DynCableLike, idx: number) => { nombre: string; hex: string }
  hiloEp: (k: DynCableLike, idx: number) => OpticalEndpoint
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: Record<string, unknown>
  ) => OpticalEndpoint
  connOf: (ep: OpticalEndpoint) => OpticalConnection | null
  connColor: (c: OpticalConnection) => string
  isOriginEp: (ep: OpticalEndpoint) => boolean
  getTx: (ep: OpticalEndpoint) => number
  splitN: (id: string | number) => number
  splitLoss: (id: string | number) => number
  tl: (ep: OpticalEndpoint) => string
  getEqTags: (item: TaggedEntityLike | null | undefined) => string[]
  eqTagsNodes: (item: unknown) => Node[]
  lineR: (c: OpticalConnection) => number
  addConnGroup: (
    svg: Element,
    pts: RoutePoint[],
    c: OpticalConnection,
    r: number,
    glow: string
  ) => void
  flushChips: (svg: Element) => void
  buildPulse: () => void
  renderTreeView: () => void
  renderRackView: () => void
  toast: (msg: string, kind?: string) => void
  updateUI: () => void
}

export interface DynViewController {
  COLX: Record<'dev' | 'odf' | 'spl' | 'cable', number>
  getStorageArmarioId: () => string | number
  connKey: (c: OpticalConnection) => string
  keyOfId: (id: number) => string | null
  loadWaypoints: () => void
  saveWaypoints: () => void
  saveDynLayout: () => void
  loadBandejas: () => void
  saveBandejas: () => void
  toggleDynBandejaOdf: (id: string | number, t: string | number) => void
  toggleAllOdfTrays: (id: string | number, n: number) => void
  loadDynLayout: () => void
  selectDynCab: (id: string) => void
  renderDyn: () => void
  centrarDynArmario: (forzarScroll: boolean) => void
  dynAutoLayout: () => void
  toggleDynCutMode: () => void
  openAddSplitterQuick: () => void
  hideOzDynNodeMenu: () => void
  showOzDynNodeMenu: (nodeId: string | number, x: number, y: number) => void
  openCablePropsModal: (cableId: string | number) => void
  applyZoom: () => void
  saveDynView: () => void
  restoreDynView: () => void
  dynZoom: (d: number) => void
  portCenter: (el: Element) => RoutePoint
  soltarAnclasAutoDe: (idsNodo: string | number | Array<string | number>) => void
  materializarCodos: (key: string) => void
  routeDyn: (
    p1: RoutePoint,
    s1: string,
    p2: RoutePoint,
    s2: string,
    i: number,
    key?: string | null
  ) => RoutePoint[]
  drawDyn: () => void
  drawWaypoints: (svg: Element | null) => void
  addWaypointAt: (key: string, wx: number, wy: number) => number
  depurarWaypoints: () => void
}

export function createDynViewController(deps: DynViewDeps): DynViewController {
  const $ = deps.getById
  const COLX: Record<'dev' | 'odf' | 'spl' | 'cable', number> = {
    dev: 1260,
    odf: 1520,
    spl: 1710,
    cable: 1920,
  }
  const boundTipWorlds = new WeakSet<HTMLElement>()
  const ZMIN = 0.25
  const ZMAX = 2.5

  const getStorageArmarioId = (): string | number => {
    const cur = deps.getCurrentArmarioId()
    if (cur) return cur
    try {
      const p = new URLSearchParams(window.location.search)
      const arm = p.get('armario')
      if (arm) return arm
    } catch {
      // ignore
    }
    return deps.getCurrentCabId() || 'default'
  }

  const connKey = (c: OpticalConnection): string => [c.from.key, c.to.key].sort().join('~')

  const keyOfId = (id: number): string | null => {
    const c = deps.getConnections().find((k) => k.id === id)
    return c ? connKey(c) : null
  }

  const depurarWaypoints = (): void => {
    const dyn = deps.getDyn()
    Object.keys(dyn.waypoints || {}).forEach((k) => {
      const lista = dyn.waypoints[k]
      if (!Array.isArray(lista)) {
        delete dyn.waypoints[k]
        return
      }
      const limpia = depurarListaWaypoints(lista)
      if (limpia.length) dyn.waypoints[k] = limpia
      else delete dyn.waypoints[k]
    })
  }

  const loadWaypoints = (): void => {
    const dyn = deps.getDyn()
    const aid = getStorageArmarioId()
    if (dyn._wpFor === aid) return
    dyn._wpFor = aid
    const raw = loadWaypointsFor(String(aid))
    const next: Record<string, RouteWaypoint[]> = {}
    Object.keys(raw).forEach((k) => {
      const lista = raw[k]
      if (Array.isArray(lista)) {
        const limpia = depurarListaWaypoints(lista as RouteWaypoint[])
        if (limpia.length) next[k] = limpia
      }
    })
    dyn.waypoints = next
  }

  const saveWaypoints = (): void => {
    saveWaypointsFor(String(getStorageArmarioId()), deps.getDyn().waypoints)
  }

  const saveDynLayout = (): void => {
    saveDynLayoutFor(String(getStorageArmarioId()), deps.getDyn().layout)
  }

  const loadBandejas = (): void => {
    const dyn = deps.getDyn()
    const aid = getStorageArmarioId()
    if (dyn._bdFor === aid) return
    dyn._bdFor = aid
    dyn.bandejasCerradas = loadBandejasFor(String(aid))
  }

  const saveBandejas = (): void => {
    saveBandejasFor(String(getStorageArmarioId()), deps.getDyn().bandejasCerradas)
  }

  const loadDynLayout = (): void => {
    const dyn = deps.getDyn()
    const aid = getStorageArmarioId()
    if (dyn._layFor === aid) return
    dyn._layFor = aid
    const l = loadDynLayoutFor(String(aid))
    if (l) {
      Object.assign(dyn.layout, l)
      dyn.hasSavedLayout = Object.keys(l).length > 0
    }
  }

  const {
    renderOzDynCable,
    renderOzDynSplitter,
    renderOzDynOdf,
    renderOzDynOlt,
    renderOzDynSwitch,
  } = createDynEquipmentRenderer(deps)

  const applyZoom = (): void => {
    const dyn = deps.getDyn()
    const w = $('dynWorld')
    if (!w) return
    let W = 3200
    let H = 2400
    w.querySelectorAll<HTMLElement>('.dnode').forEach((n) => {
      W = Math.max(W, n.offsetLeft + n.offsetWidth + 800)
      H = Math.max(H, n.offsetTop + n.offsetHeight + 600)
    })
    w.style.width = `${W}px`
    w.style.height = `${H}px`
    w.style.transform = `scale(${dyn.scale})`
    const sizer = $('dynSizer')
    if (sizer) {
      sizer.style.width = `${W * dyn.scale}px`
      sizer.style.height = `${H * dyn.scale}px`
    }
    const zoomLbl = $('zoomLbl')
    if (zoomLbl) zoomLbl.textContent = `${Math.round(dyn.scale * 100)}%`
  }

  const saveDynView = (): void => {
    const sc = $('dynScroll')
    if (!sc || deps.getCurrentView() !== 'dyn') return
    const dynView = deps.getDynView()
    dynView.l = sc.scrollLeft
    dynView.t = sc.scrollTop
    try {
      localStorage.setItem(
        `popDynView_${String(getStorageArmarioId())}`,
        JSON.stringify({ scale: deps.getDyn().scale, l: dynView.l, t: dynView.t })
      )
    } catch {
      // ignore
    }
  }

  const centrarDynArmario = (forzarScroll: boolean): void => {
    const sc = $('dynScroll')
    const world = $('dynWorld')
    if (!sc || !world) return
    const nodes = [...world.querySelectorAll<HTMLElement>('.dnode')]
    if (!nodes.length) return
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    nodes.forEach((n) => {
      const x = n.offsetLeft || 0
      const y = n.offsetTop || 0
      const w = n.offsetWidth || 100
      const h = n.offsetHeight || 120
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x + w > maxX) maxX = x + w
      if (y + h > maxY) maxY = y + h
    })
    const scale = deps.getDyn().scale || 1
    const viewW = sc.clientWidth || 1000
    const viewH = sc.clientHeight || 700
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const targetL = Math.max(0, Math.round(cx * scale - viewW / 2))
    const targetT = Math.max(0, Math.round(cy * scale - viewH / 2))
    const dynView = deps.getDynView()
    if (forzarScroll || (dynView.l < 150 && dynView.t < 150)) {
      dynView.l = targetL
      dynView.t = targetT
      sc.scrollLeft = targetL
      sc.scrollTop = targetT
      saveDynView()
    }
  }

  const restoreDynView = (): void => {
    const dyn = deps.getDyn()
    const dynView = deps.getDynView()
    if (!dynView.loaded) {
      dynView.loaded = true
      try {
        const raw = localStorage.getItem(`popDynView_${String(getStorageArmarioId())}`)
        const v = raw ? (JSON.parse(raw) as { scale?: number; l?: number; t?: number }) : null
        if (v && v.scale) {
          dyn.scale = Math.min(2.5, Math.max(0.25, v.scale))
          dynView.l = v.l || 0
          dynView.t = v.t || 0
          applyZoom()
        }
      } catch {
        // ignore
      }
    }
    if (dynView.l < 150 && dynView.t < 150) {
      setTimeout(() => centrarDynArmario(true), 30)
      return
    }
    const sc = $('dynScroll')
    if (!sc) return
    const go = () => {
      sc.scrollLeft = dynView.l
      sc.scrollTop = dynView.t
    }
    go()
    requestAnimationFrame(() => {
      go()
      requestAnimationFrame(go)
    })
  }

  const portCenter = (el: Element): RoutePoint => {
    const r = el.getBoundingClientRect()
    const world = $('dynWorld')
    const w = world ? world.getBoundingClientRect() : { left: 0, top: 0 }
    const scale = deps.getDyn().scale || 1
    return {
      x: (r.left + r.width / 2 - w.left) / scale,
      y: (r.top + r.height / 2 - w.top) / scale,
    }
  }

  const soltarAnclasAutoDe = (idsNodo: string | number | Array<string | number>): void => {
    const dyn = deps.getDyn()
    const ids = new Set((Array.isArray(idsNodo) ? idsNodo : [idsNodo]).map(String))
    deps.getConnections().forEach((c) => {
      const key = connKey(c)
      if (!ids.has(String(c.from.eqId)) && !ids.has(String(c.to.eqId))) return
      const lista = dyn.waypoints[key]
      if (!lista) return
      const utiles = lista.filter((w) => !w.auto)
      if (utiles.length) dyn.waypoints[key] = utiles
      else delete dyn.waypoints[key]
    })
  }

  const materializarCodos = (key: string): void => {
    const dyn = deps.getDyn()
    const r = dyn.routes[key]
    if (!r || !r.pts || r.pts.length < 3) return
    const lista = dyn.waypoints[key] || []
    const nueva: RouteWaypoint[] = []
    r.pts.slice(1, -1).forEach((p, i) => {
      const previo = lista.find((w) => Math.abs(w.x - p.x) < 1 && Math.abs(w.y - p.y) < 1)
      nueva.push(
        previo ? { ...previo } : { x: p.x, y: p.y, o: orientacionDeSalida(r.pts, i + 1), auto: true }
      )
    })
    if (nueva.length) dyn.waypoints[key] = nueva
  }

  const routeDyn = (
    p1: RoutePoint,
    s1: string,
    p2: RoutePoint,
    s2: string,
    i: number,
    key?: string | null
  ): RoutePoint[] => {
    const dyn = deps.getDyn()
    const wps = (key && dyn.waypoints[key]) || []
    const clean = calcularRutaOrtogonal(p1, s1, p2, s2, i, wps)
    if (key) dyn.routes[key] = { pts: clean, p1, p2, s1, s2 }
    return clean
  }

  const drawWaypoints = (svg: Element | null): void => {
    if (!svg) return
    svg.querySelectorAll('.conn-handle-wrap').forEach((n) => n.remove())
  }

  const drawDyn = (): void => {
    const svg = $('dynSvg')
    clearSvg(svg)
    if (!svg || deps.getCurrentView() !== 'dyn') return
    const dyn = deps.getDyn()
    dyn.routes = {}
    deps.getConnections().forEach((c, i) => {
      const a = document.querySelector<HTMLElement>(`[data-ctx="dyn"][data-ep="${c.from.key}"]`)
      const b = document.querySelector<HTMLElement>(`[data-ctx="dyn"][data-ep="${c.to.key}"]`)
      if (!a || !b) return
      const p1 = portCenter(a)
      const p2 = portCenter(b)
      deps.addConnGroup(
        svg,
        routeDyn(p1, a.dataset.side || 'right', p2, b.dataset.side || 'left', i, connKey(c)),
        c,
        deps.lineR(c),
        'glow2'
      )
    })
    deps.flushChips(svg)
    drawWaypoints(svg)
    deps.buildPulse()
  }

  const addWaypointAt = (key: string, wx: number, wy: number): number => {
    const dyn = deps.getDyn()
    const r = dyn.routes[key]
    if (!r || !r.pts || r.pts.length < 2) return -1
    const pts = r.pts
    materializarCodos(key)
    let bestDist = 1e9
    let punto: RouteWaypoint | null = null
    let bestS = 0
    for (let s = 0; s < pts.length - 1; s++) {
      const a = pts[s]
      const b = pts[s + 1]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const L2 = dx * dx + dy * dy
      if (L2 < 0.25) continue
      const tt = Math.max(0, Math.min(1, ((wx - a.x) * dx + (wy - a.y) * dy) / L2))
      const px = a.x + tt * dx
      const py = a.y + tt * dy
      const d = Math.hypot(wx - px, wy - py)
      if (d < bestDist) {
        bestDist = d
        bestS = s
        const horizontal = Math.abs(dy) < ORT_EPS
        punto = horizontal ? { x: Math.round(px), y: a.y, o: 'h' } : { x: a.x, y: Math.round(py), o: 'v' }
      }
    }
    if (!punto) return -1

    let lista = dyn.waypoints[key]
    if (!lista) {
      lista = pts.slice(1, -1).map((p, k) => ({
        x: p.x,
        y: p.y,
        o: orientacionDeSalida(pts, k + 1),
        auto: true,
      }))
      dyn.waypoints[key] = lista
    }

    const TOL = 10
    let cerca = -1
    let distancia = TOL
    lista.forEach((w, i) => {
      const d = Math.hypot(w.x - wx, w.y - wy)
      if (d <= distancia) {
        distancia = d
        cerca = i
      }
    })
    if (cerca >= 0) {
      if (lista[cerca].auto) lista[cerca] = { ...lista[cerca], auto: false }
      return cerca
    }

    const indice = Math.min(bestS, lista.length)
    const copia = [...lista]
    copia.splice(indice, 0, punto)
    dyn.waypoints[key] = copia
    return indice
  }

  const renderDyn = (): void => {
    loadWaypoints()
    loadDynLayout()
    loadBandejas()
    const dyn = deps.getDyn()
    const dynCab = deps.getDynCab()
    const dynCabsEl = $('dynCabs')
    if (dynCabsEl) {
      dynCabsEl.replaceChildren()
      const todos = document.createElement('button')
      todos.className = `dcab ${dynCab === 'all' ? 'on' : ''}`
      todos.setAttribute('data-v25e-click', 'select-dyn-cab')
      todos.setAttribute('data-v25e-arg', 'all')
      todos.textContent = 'Todos'
      dynCabsEl.appendChild(todos)
      deps.getCabinets().forEach((c, i) => {
        const b = document.createElement('button')
        b.className = `dcab ${dynCab === c.id ? 'on' : ''}`
        b.style.setProperty('--cc', CAB_COLORS[i % CAB_COLORS.length])
        b.setAttribute('data-v25e-click', 'select-dyn-cab')
        b.setAttribute('data-v25e-arg', String(c.id))
        b.textContent = c.nombre
        dynCabsEl.appendChild(b)
      })
    }

    const world = $('dynWorld')
    if (!world) return
    world.querySelectorAll('.dnode').forEach((n) => n.remove())

    const dnodes: HTMLElement[] = []
    deps
      .getCables()
      .filter((k) => dynCab === 'all' || k.cabId === dynCab)
      .forEach((k) => dnodes.push(renderOzDynCable(k)))
    deps
      .getEquipmentData()
      .filter((e) => dynCab === 'all' || e.cabId === dynCab)
      .forEach((eq) => {
        if (eq.tipo === 'ODF') dnodes.push(renderOzDynOdf(eq))
        else if (eq.tipo === 'OLT') dnodes.push(renderOzDynOlt(eq))
        else if (eq.tipo === 'SWITCH') dnodes.push(renderOzDynSwitch(eq))
        else dnodes.push(renderOzDynSplitter(eq))
      })
    world.append(...dnodes)

    if (!boundTipWorlds.has(world)) {
      boundTipWorlds.add(world)
      world.addEventListener('mousemove', (ev) => {
        const target = ev.target instanceof Element ? ev.target.closest('[data-oz-tip]') : null
        const tip = target ? deps.tipOf.get(target) : null
        if (tip) deps.showOzDynTip(ev, tip)
        else deps.hideOzDynTip()
      })
      world.addEventListener('mouseleave', deps.hideOzDynTip)
    }

    const nodes = [...world.querySelectorAll<HTMLElement>('.dnode')]
    const equipmentData = deps.getEquipmentData()
    nodes.forEach((n) => {
      const id = n.dataset.node
      if (!id) return
      if (!dyn.layout[id]) {
        const eq = equipmentData.find((e) => String(e.id) === id)
        const col: 'cable' | 'odf' | 'spl' | 'dev' = deps.cableById(id)
          ? 'cable'
          : eq && eq.tipo === 'ODF'
            ? 'odf'
            : eq && eq.tipo === 'SPLITTER'
              ? 'spl'
              : 'dev'
        let y = 920
        nodes.forEach((m) => {
          const mid = m.dataset.node
          const l = mid ? dyn.layout[mid] : undefined
          if (l && Math.abs(l.x - COLX[col]) < 50) y = Math.max(y, l.y + (m.offsetHeight || 120) + 32)
        })
        dyn.layout[id] = { x: COLX[col], y }
      }
      n.style.left = `${dyn.layout[id].x}px`
      n.style.top = `${dyn.layout[id].y}px`
    })

    if (nodes.length) {
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      nodes.forEach((n) => {
        const id = n.dataset.node
        const l = id ? dyn.layout[id] : undefined
        if (!l) return
        const w = n.offsetWidth || 100
        const h = n.offsetHeight || 120
        if (l.x < minX) minX = l.x
        if (l.y < minY) minY = l.y
        if (l.x + w > maxX) maxX = l.x + w
        if (l.y + h > maxY) maxY = l.y + h
      })
      if (minX < 400 || minY < 220) {
        const cx = (minX + maxX) / 2
        const cy = (minY + maxY) / 2
        const dx = Math.round(1600 - cx)
        const dy = Math.round(1080 - cy)
        nodes.forEach((n) => {
          const id = n.dataset.node
          if (id && dyn.layout[id]) {
            dyn.layout[id].x += dx
            dyn.layout[id].y += dy
            n.style.left = `${dyn.layout[id].x}px`
            n.style.top = `${dyn.layout[id].y}px`
          }
        })
        Object.keys(dyn.waypoints || {}).forEach((wk) => {
          if (Array.isArray(dyn.waypoints[wk])) {
            dyn.waypoints[wk] = dyn.waypoints[wk].map((w) => ({
              ...w,
              x: Math.round(w.x + dx),
              y: Math.round(w.y + dy),
            }))
          }
        })
        saveWaypoints()
      }
    }

    applyZoom()
    drawDyn()
    saveDynLayout()
    const dynView = deps.getDynView()
    if (!dynView._centeredOnce) {
      dynView._centeredOnce = true
      setTimeout(() => centrarDynArmario(false), 40)
    }
  }

  const toggleDynBandejaOdf = (id: string | number, t: string | number): void => {
    const dyn = deps.getDyn()
    const k = `${String(id)}:${String(t)}`
    if (dyn.bandejasCerradas.has(k)) dyn.bandejasCerradas.delete(k)
    else dyn.bandejasCerradas.add(k)
    saveBandejas()
    const view = deps.getCurrentView()
    if (view === 'tree') deps.renderTreeView()
    else if (view === 'rack') deps.renderRackView()
    else renderDyn()
  }

  const toggleAllOdfTrays = (id: string | number, n: number): void => {
    const dyn = deps.getDyn()
    const claves: string[] = []
    let todasCerradas = true
    for (let t = 1; t <= n; t++) {
      const k = `${String(id)}:${t}`
      claves.push(k)
      if (!dyn.bandejasCerradas.has(k)) todasCerradas = false
    }
    claves.forEach((k) => {
      if (todasCerradas) dyn.bandejasCerradas.delete(k)
      else dyn.bandejasCerradas.add(k)
    })
    saveBandejas()
    if (deps.getCurrentView() === 'tree') deps.renderTreeView()
    else renderDyn()
  }

  const selectDynCab = (id: string): void => {
    deps.setDynCab(id)
    renderDyn()
  }

  const dynAutoLayout = (): void => {
    const dyn = deps.getDyn()
    dyn.layout = {}
    dyn.hasSavedLayout = false
    try {
      localStorage.removeItem(`popDynLayout_${String(getStorageArmarioId())}`)
    } catch {
      // ignore
    }
    dyn.waypoints = {}
    saveWaypoints()
    renderDyn()
    setTimeout(() => centrarDynArmario(true), 40)
  }

  const toggleDynCutMode = (): void => {
    const dyn = deps.getDyn()
    dyn.cutMode = !dyn.cutMode
    const btn = $('btnDynCutMode')
    if (btn) btn.classList.toggle('on', Boolean(dyn.cutMode))
    document.body.classList.toggle('dyn-cutting', Boolean(dyn.cutMode))
    if (dyn.cutMode) {
      const td = deps.getTorchDir()
      if (td) deps.setTorch(td)
      deps.toast(
        '✂ Modo CORTAR activo: haz clic en una línea para desconectarla o en un elemento para eliminarlo.'
      )
    } else {
      deps.toast('Modo CORTAR desactivado.')
    }
  }

  const openAddSplitterQuick = (): void => {
    deps.openModal()
    const sel = $('eqTipo')
    if (sel instanceof HTMLSelectElement) {
      sel.value = 'SPLITTER'
      deps.syncAddModal()
    }
  }

  const hideOzDynNodeMenu = (): void => {
    const m = $('ozDynNodeMenu')
    if (m) m.remove()
  }

  const showOzDynNodeMenu = (nodeId: string | number, x: number, y: number): void => {
    hideOzDynNodeMenu()
    deps.hideLineMenu()
    const k = deps.cableById(nodeId)
    const eq = !k ? deps.getEquipmentData().find((e) => String(e.id) === String(nodeId)) : null
    if (!k && !eq) return

    const m = document.createElement('div')
    m.id = 'ozDynNodeMenu'
    const title = k ? `${k.nombre} (${k.hilos}H)` : `${eq!.nombre} (${eq!.tipo})`
    const hdr = document.createElement('div')
    hdr.className = 'oz-ctx-hdr'
    hdr.textContent = String(title)
    const bEdit = document.createElement('button')
    bEdit.type = 'button'
    bEdit.id = 'ozCtxEdit'
    bEdit.textContent = '✎ Propiedades y Etiquetas'
    const bMove = document.createElement('button')
    bMove.type = 'button'
    bMove.id = 'ozCtxMove'
    bMove.textContent = '⇄ Mover / Ordenar'
    const bDel = document.createElement('button')
    bDel.type = 'button'
    bDel.className = 'danger'
    bDel.id = 'ozCtxDel'
    bDel.textContent = '✂ Eliminar'
    m.append(hdr, bEdit, bMove, bDel)
    document.body.appendChild(m)

    m.style.left = `${Math.max(8, Math.min(x + 6, window.innerWidth - 210))}px`
    m.style.top = `${Math.max(8, Math.min(y + 6, window.innerHeight - 150))}px`
    bEdit.onclick = () => {
      hideOzDynNodeMenu()
      if (k) openCablePropsModal(k.id)
      else if (eq) deps.openEditModal(eq.id)
    }
    bMove.onclick = () => {
      hideOzDynNodeMenu()
      if (k) deps.moveCable(k.id)
      else if (eq) deps.moveEquipment(eq.id)
    }
    bDel.onclick = () => {
      hideOzDynNodeMenu()
      if (k) deps.deleteCable(k.id)
      else if (eq) deps.deleteEquipment(eq.id)
    }
  }

  const openCablePropsModal = (cableId: string | number): void => {
    const k = deps.cableById(cableId)
    if (!k) return
    const cId = Number(k.id)
    const inspector = deps.getFibraInspector()
    if (cId && inspector && typeof inspector.abrir === 'function') {
      inspector.abrir(cId)
      return
    }
    const curTags = deps.getEqTags(k)
    deps.openDynModal(
      domEl(
        'div',
        { class: 'modal', style: 'width:410px' },
        domEl(
          'h2',
          null,
          domEl('span', { text: `Propiedades · ${k.nombre}` }),
          domEl('span', {
            style: 'cursor:pointer',
            attrs: { 'data-v25e-click': 'close-dyn-modal' },
            text: '✕',
          })
        ),
        domEl(
          'div',
          { class: 'bd' },
          domEl('div', null, domEl('label', { text: 'Nombre del Cable' }), domEl('input', { id: 'edCabNombre', value: k.nombre })),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Etiquetas (separadas por coma)' }),
            domEl('input', { id: 'edCabTags', value: curTags.join(', '), placeholder: 'Ej. TRONCAL, NORTE' })
          )
        ),
        domEl(
          'div',
          { class: 'ft' },
          domEl('button', { class: 'btn', attrs: { 'data-v25e-click': 'close-dyn-modal' }, text: 'CANCELAR' }),
          domEl('button', { class: 'btn dark', id: 'edCabOk', text: 'GUARDAR' })
        )
      )
    )
    const okBtn = $('edCabOk')
    if (okBtn) {
      okBtn.onclick = async () => {
        const nameEl = $('edCabNombre')
        const tagsEl = $('edCabTags')
        const nv = (nameEl instanceof HTMLInputElement ? nameEl.value : '').trim()
        if (!nv) {
          deps.toast('El nombre no puede estar vacío.', 'err')
          return
        }
        const tArr = (tagsEl instanceof HTMLInputElement ? tagsEl.value : '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
        k.nombre = nv
        k.etiquetas = tArr
        k.etiqueta = tArr[0] || ''
        if (Number(k.id)) {
          try {
            await fetch(`/api/elementos/${String(k.id)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                nombre: nv,
                propiedades_instancia: { etiquetas: tArr, etiqueta: k.etiqueta },
              }),
            })
          } catch {
            // ignore
          }
        }
        deps.closeDynModal()
        deps.updateUI()
        deps.toast('Propiedades del cable actualizadas.')
      }
    }
  }

  const dynZoom = (d: number): void => {
    const dyn = deps.getDyn()
    dyn.scale = Math.min(ZMAX, Math.max(ZMIN, +(dyn.scale + d).toFixed(2)))
    applyZoom()
    drawDyn()
    saveDynView()
  }

  const scrollEl = $('dynScroll')
  if (scrollEl) {
    scrollEl.addEventListener('scroll', () => {
      if (deps.getCurrentView() === 'dyn') {
        const dynView = deps.getDynView()
        dynView.l = scrollEl.scrollLeft
        dynView.t = scrollEl.scrollTop
      }
    })
    scrollEl.addEventListener(
      'wheel',
      (e) => {
        if (deps.getCurrentView() !== 'dyn') return
        e.preventDefault()
        const dyn = deps.getDyn()
        const r = scrollEl.getBoundingClientRect()
        const old = dyn.scale
        const nw = Math.min(ZMAX, Math.max(ZMIN, +(old * (e.deltaY < 0 ? 1.1 : 1 / 1.1)).toFixed(3)))
        if (nw === old) return
        const wx = (scrollEl.scrollLeft + e.clientX - r.left) / old
        const wy = (scrollEl.scrollTop + e.clientY - r.top) / old
        dyn.scale = nw
        applyZoom()
        scrollEl.scrollLeft = wx * nw - (e.clientX - r.left)
        scrollEl.scrollTop = wy * nw - (e.clientY - r.top)
        drawDyn()
        saveDynView()
      },
      { passive: false }
    )
  }

  instalarPanScroll(() => $('dynScroll'), saveDynView)
  window.addEventListener('beforeunload', saveDynView)

  return {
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
  }
}
