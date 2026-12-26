/**
 * dynView.ts
 * Panel Dinámico (Papel Dinámico estilo OZMap) del motor de Armario (POP v25):
 * renderizado de nodos (Cable, Splitter, ODF, OLT, Switch), layout/auto-layout,
 * zoom/scroll persistente, modo cortar, menú contextual de nodo y ruteo ortogonal SVG.
 */
import { clearSvg, domEl, eqActionsNodes, instalarPanScroll, v25eSvgEl } from '../engineDom'
import type { OzTipBuilder } from '../engineModals'
import type { TaggedEntityLike } from '../engineTags'
import {
  CAB_COLORS,
  OZ_BUF_HEX,
  getOltSlots,
  ozFg,
  ozStroke,
  repartoOdf,
} from '../enginePure'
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
import { fmtDbm, type OpticalConnection, type OpticalEndpoint, type OpticalEnergyEntry } from './opticalModel'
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

  const ozDynPortEl = (
    ep: OpticalEndpoint,
    side: 'left' | 'right',
    extraCls: string,
    style: string,
    tipBuilder?: () => Node | string | Array<Node | string>,
    ...hijos: Array<Node | string | null | undefined | false>
  ): HTMLElement => {
    const c = deps.connOf(ep)
    const forcedOrigin = deps.getForcedOrigin()
    const session = deps.getSession()
    const org =
      (forcedOrigin && forcedOrigin.key === ep.key) ||
      (session && session.origin.key === ep.key && !c)
    const cls = `dport ${side}${extraCls ? ` ${extraCls}` : ''} ${c ? 'linked' : ''}${deps.tl(ep)} ${deps.isOriginEp(ep) ? 'is-origin' : ''} ${org ? 'org' : ''}`.trim()
    const el = domEl(
      'div',
      {
        class: cls,
        style,
        attrs: { 'data-ep': ep.key, 'data-ctx': 'dyn', 'data-side': side },
      },
      ...hijos
    )
    return tipBuilder ? deps.setOzTip(el, tipBuilder) : el
  }

  const ozHiddenPortEl = (
    ep: OpticalEndpoint,
    side: 'left' | 'right',
    extraCls: string,
    left: number,
    top: number
  ): HTMLElement =>
    domEl('div', {
      class: `dport ${side}${extraCls ? ` ${extraCls}` : ''}`,
      style: `position:absolute;left:${left}px;top:${top}px;opacity:0;pointer-events:none`,
      attrs: { 'data-ep': ep.key, 'data-ctx': 'dyn', 'data-side': side },
    })

  const isCableOnLeft = (k: DynCableLike): boolean => {
    const dyn = deps.getDyn()
    const posLayout = dyn.layout[String(k.id)]
    if (!posLayout) return false
    const dynCab = deps.getDynCab()
    const eqXs: number[] = []
    deps
      .getEquipmentData()
      .filter((e) => dynCab === 'all' || e.cabId === dynCab)
      .forEach((e) => {
        const l = dyn.layout[String(e.id)]
        if (l && Number.isFinite(l.x)) eqXs.push(l.x)
      })
    const refX = eqXs.length ? eqXs.reduce((a, b) => a + b, 0) / eqXs.length : 1520
    return posLayout.x < refX - 40
  }

  const renderOzDynCable = (k: DynCableLike): HTMLElement => {
    const total = Math.max(1, Number(k.hilos) || 1)
    const perBuf =
      Number(
        k.cable_tipo?.propiedades?.fibrasLoose || k.cable_tipo?.propiedades?.fibras_por_tubo
      ) ||
      Number(k.cable_tipo?.fibrasLoose) ||
      12
    const numBufs = Math.ceil(total / perBuf)
    const isLeft = isCableOnLeft(k)
    const sideLetter = isLeft ? 'L' : 'R'
    const portSide: 'left' | 'right' = isLeft ? 'right' : 'left'
    const energy = deps.getEnergy()
    const units: HTMLElement[] = []

    for (let b = 0; b < numBufs; b++) {
      const bHex = OZ_BUF_HEX[b % 12]
      const startIdx = b * perBuf
      const endIdx = Math.min(total, startIdx + perBuf)
      const bCount = endIdx - startIdx
      const rows: HTMLElement[] = []
      for (let i = startIdx; i < endIdx; i++) {
        const h = deps.hiloInfo(k, i)
        const ep = deps.hiloEp(k, i)
        const c = deps.connOf(ep)
        const used = Boolean(c)
        const strokeCol = ozStroke(h.hex)
        const bg = used ? h.hex : '#f8fafc'
        const fg = used ? ozFg(h.hex) : '#111111'
        const pw = c && energy.has(c.id) ? (energy.get(c.id)?.power ?? null) : null
        const tipBuilder = () => [
          domEl('span', { class: 'oz-tip-dot', style: `background:${h.hex}` }),
          domEl('b', { text: `${sideLetter}${i + 1}` }),
          ` (${k.nombre})`,
          ...(pw != null ? [' · ', domEl('b', { text: `${pw >= 0 ? '+' : ''}${pw.toFixed(2)} dBm` })] : []),
        ]
        const arrow = used
          ? domEl('span', { class: `oz-dyn-strand-arrow ${isLeft ? 'is-left' : 'is-right'}` })
          : null
        const portNode = ozDynPortEl(
          ep,
          portSide,
          'oz-dyn-strand-port',
          `background:${bg};border-color:${strokeCol};color:${fg};--pc:${c ? deps.connColor(c) : '#fff'}`,
          tipBuilder,
          String(i + 1),
          arrow
        )
        const dotNode = domEl('span', {
          class: 'oz-dyn-dotted',
          style: `border-top-color:${strokeCol}`,
        })
        const rowNode = domEl(
          'div',
          { class: 'drow oz-dyn-strand-row' },
          ...(isLeft ? [dotNode, portNode] : [portNode, dotNode])
        )
        deps.setOzTip(rowNode, tipBuilder)
        rows.push(rowNode)
      }
      const subCode = `${bCount}-${k.nombre} ${b + 1}`
      const acts =
        b === 0
          ? domEl(
              'span',
              { class: 'dacts oz-dyn-acts' },
              domEl('button', {
                title: 'Editar nombre y etiquetas del cable',
                attrs: { 'data-v25e-click': 'open-cable-props', 'data-v25e-arg': String(k.id) },
                text: '✎',
              }),
              domEl('button', {
                title: 'Mover a otro gabinete',
                attrs: { 'data-v25e-click': 'move-cable', 'data-v25e-arg': String(k.id) },
                text: '⇄',
              }),
              domEl('button', {
                title: 'Quitar cable',
                attrs: { 'data-v25e-click': 'delete-cable', 'data-v25e-arg': String(k.id) },
                text: '✕',
              })
            )
          : null
      const sheath = domEl(
        'div',
        {
          class: `oz-dyn-sheath ${isLeft ? 'is-left' : 'is-right'}`,
          title: 'Propiedades del cable',
          style: 'cursor:pointer;',
          attrs: { 'data-v25e-click': 'open-cable-props', 'data-v25e-arg': String(k.id) },
        },
        domEl('div', { class: 'oz-dyn-sheath-text' }, domEl('b', { text: k.nombre }), domEl('small', { text: subCode }), acts)
      )
      const bar = domEl('div', { class: 'oz-dyn-buffer-bar', style: `background:${bHex}` })
      const col = domEl('div', { class: 'oz-dyn-strands-col' }, ...rows)
      units.push(
        domEl('div', { class: 'oz-dyn-cable-unit' }, ...(isLeft ? [sheath, bar, col] : [col, bar, sheath]))
      )
    }

    const tagsNodes = deps.eqTagsNodes(k)
    const caption = tagsNodes.length
      ? domEl(
          'div',
          {
            class: 'oz-dyn-cable-caption',
            style:
              'margin-top:5px;display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center;',
          },
          domEl(
            'div',
            {
              class: 'oz-dyn-tags-row',
              style: 'display:flex;flex-wrap:wrap;gap:4px;align-items:center;justify-content:center;margin-top:2px;',
            },
            ...tagsNodes
          )
        )
      : null

    return domEl('div', { class: 'dnode oz-dyn-cable', attrs: { 'data-node': String(k.id) } }, ...units, caption)
  }

  const renderOzDynSplitter = (eq: RackEquipmentLike): HTMLElement => {
    const outCount = Math.max(2, deps.splitN(eq.id))
    const SPL_W = 38
    const STEP_OUT = outCount > 32 ? 6.5 : outCount > 16 ? 8.5 : 10.5
    const SPL_H = Math.max(78, Math.round((outCount - 1) * STEP_OUT + 14))
    const inY = Math.round(SPL_H / 2)
    const inEp = deps.mkEp(eq.id, 'SPLITTER', 'IN')
    const cIn = deps.connOf(inEp)
    const energy = deps.getEnergy()
    const pIn = cIn && energy.has(cIn.id) ? (energy.get(cIn.id)?.power ?? null) : null
    const pOut = pIn != null ? pIn - deps.splitLoss(eq.id) : null
    const inPotStr = pIn != null ? `${pIn >= 0 ? '+' : ''}${pIn.toFixed(2)} dBm` : '— dBm'
    const outPotStr = pOut != null ? `${pOut >= 0 ? '+' : ''}${pOut.toFixed(2)} dBm` : '— dBm'

    const inPortNode = ozDynPortEl(
      inEp,
      'left',
      'oz-dyn-spl-in',
      `position:absolute;left:-4px;top:${inY - 4}px;--pc:${cIn ? deps.connColor(cIn) : '#fff'}`,
      () => [domEl('b', { text: `${eq.nombre} · IN` }), ' · Potencia: ', domEl('b', { text: inPotStr })]
    )
    const outPorts: HTMLElement[] = []
    for (let i = 1; i <= outCount; i++) {
      const oy = Math.round(7 + (i - 1) * STEP_OUT)
      const outEp = deps.mkEp(eq.id, 'SPLITTER', `OUT ${i}`)
      const cOut = deps.connOf(outEp)
      outPorts.push(
        ozDynPortEl(
          outEp,
          'right',
          'oz-dyn-spl-out',
          `position:absolute;left:${SPL_W - 4}px;top:${oy - 4}px;--pc:#fff`,
          () => [
            domEl('b', { text: `${eq.nombre} · OUT ${i}` }),
            ` · ${cOut ? 'Conectado' : 'Libre'} · Potencia: `,
            domEl('b', { text: outPotStr }),
          ]
        )
      )
    }

    const divStr = `01x${String(outCount).padStart(2, '0')} ${String(eq.clase || 'AF')}`
    const stage = domEl(
      'div',
      { class: 'oz-dyn-spl-stage', style: `position:relative;width:${SPL_W}px;height:${SPL_H}px` },
      v25eSvgEl(
        'svg',
        {
          width: SPL_W,
          height: SPL_H,
          viewBox: `0 0 ${SPL_W} ${SPL_H}`,
          style: 'overflow:visible;display:block',
        },
        v25eSvgEl('polygon', {
          points: `0,${inY} ${SPL_W},0 ${SPL_W},${SPL_H}`,
          class: 'oz-dyn-spl-poly',
        })
      ),
      inPortNode,
      ...outPorts
    )
    deps.setOzTip(stage, () => [
      domEl('b', { text: eq.nombre }),
      ` (${divStr}) · -${deps.splitLoss(eq.id).toFixed(1)} dB`,
    ])

    return domEl(
      'div',
      { class: 'dnode oz-dyn-splitter', attrs: { 'data-node': String(eq.id) } },
      stage,
      domEl(
        'div',
        { class: 'oz-dyn-spl-caption' },
        domEl('b', { text: eq.nombre }),
        domEl('small', { text: `(${divStr})` }),
        domEl(
          'div',
          { class: 'oz-dyn-tags-row', style: 'display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:2px;' },
          ...deps.eqTagsNodes(eq)
        ),
        domEl('span', { class: 'dacts oz-dyn-acts' }, ...eqActionsNodes(eq))
      )
    )
  }

  const renderOzDynOdf = (eq: RackEquipmentLike): HTMLElement => {
    const dyn = deps.getDyn()
    const rep = repartoOdf(eq)
    const ODF_W = 56
    let curY = 4
    type OdfRow =
      | { kind: 'hdr'; t: number; desde: number; hasta: number; cerrada: boolean; y: number }
      | {
          kind: 'port' | 'hidden_port'
          t: number
          n: number
          eA: OpticalEndpoint
          eB: OpticalEndpoint
          cA: OpticalConnection | null
          cB: OpticalConnection | null
          y: number
        }
    const rows: OdfRow[] = []
    let hechos = 0
    let fused = 0

    for (let t = 1; t <= rep.n; t++) {
      const desde = hechos + 1
      const hasta = Math.min(rep.total, hechos + rep.por)
      const cerrada = dyn.bandejasCerradas.has(`${String(eq.id)}:${t}`)
      const hdrY = curY
      rows.push({ kind: 'hdr', t, desde, hasta, cerrada, y: hdrY })
      curY += 13
      for (let k = 0; k < rep.por && hechos < rep.total; k++) {
        const n = ++hechos
        const eA = deps.mkEp(eq.id, 'ODF', n, 'A', { name: eq.nombre })
        const eB = deps.mkEp(eq.id, 'ODF', n, 'B', { name: eq.nombre })
        const cA = deps.connOf(eA)
        const cB = deps.connOf(eB)
        if (cA && cB) fused++
        if (!cerrada) {
          rows.push({ kind: 'port', t, n, eA, eB, cA, cB, y: curY })
          curY += 11.5
        } else {
          rows.push({ kind: 'hidden_port', t, n, eA, eB, cA, cB, y: hdrY + 5 })
        }
      }
      if (!cerrada) curY += 2
    }

    const ODF_H = Math.max(44, Math.round(curY + 2))
    const svgKids: SVGElement[] = [
      v25eSvgEl('rect', {
        x: 0,
        y: 0,
        width: ODF_W,
        height: ODF_H,
        rx: 4,
        fill: 'rgba(255,255,255,0.68)',
        stroke: '#000000',
        'stroke-width': 1.5,
      }),
    ]
    const portNodes: HTMLElement[] = []
    const energy = deps.getEnergy()

    rows.forEach((r) => {
      if (r.kind === 'hdr') {
        const g = v25eSvgEl(
          'g',
          {
            class: 'oz-dyn-slot-hit',
            'data-v25e-click': 'toggle-odf-tray',
            'data-v25e-arg': String(eq.id),
            'data-v25e-arg2': String(r.t),
            'data-v25e-stop': '1',
          },
          v25eSvgEl('rect', {
            x: 2,
            y: r.y,
            width: ODF_W - 4,
            height: 10.5,
            rx: 2,
            fill: r.cerrada ? '#f8fafc' : '#e2e8f0',
            stroke: '#cbd5e1',
            'stroke-width': 0.7,
          }),
          v25eSvgEl(
            'text',
            {
              x: ODF_W / 2,
              y: r.y + 7.5,
              'text-anchor': 'middle',
              'font-size': 7,
              'font-weight': 800,
              fill: '#0f172a',
            },
            `${r.cerrada ? '▸' : '▾'} S${r.t} · P${r.desde}–${r.hasta}`
          )
        )
        deps.setOzTip(g, () => [
          domEl('b', { text: `${eq.nombre} · Slot ${r.t} (Puertos ${r.desde}–${r.hasta})` }),
          ` · Clic para ${r.cerrada ? 'desplegar' : 'plegar'}`,
        ])
        svgKids.push(g)
      } else if (r.kind === 'port') {
        const py = r.y + 4.5
        const linked = Boolean(r.cA || r.cB)
        svgKids.push(
          v25eSvgEl('line', {
            x1: 0,
            y1: py,
            x2: ODF_W,
            y2: py,
            stroke: linked ? '#1e293b' : '#cbd5e1',
            'stroke-width': 1.1,
            'stroke-dasharray': '2 2',
          }),
          v25eSvgEl(
            'text',
            {
              x: ODF_W / 2,
              y: py + 2.5,
              'text-anchor': 'middle',
              'font-size': 7.2,
              'font-weight': 700,
              fill: '#1d1d1f',
            },
            `P${r.n}`
          )
        )
        const pA = r.cA && energy.has(r.cA.id) ? (energy.get(r.cA.id)?.power ?? null) : null
        const pB = r.cB && energy.has(r.cB.id) ? (energy.get(r.cB.id)?.power ?? null) : null
        portNodes.push(
          ozDynPortEl(
            r.eA,
            'left',
            'oz-dyn-odf-port',
            `position:absolute;left:-4px;top:${py - 4}px;--pc:#fff`,
            () => [
              domEl('b', { text: `${eq.nombre} · S${r.t} · P${r.n} Cara A (Equipos)` }),
              ` · ${r.cA ? 'Conectado' : 'Libre'}`,
              ...(pA != null ? [' · Potencia: ', domEl('b', { text: `${pA >= 0 ? '+' : ''}${pA.toFixed(2)} dBm` })] : []),
            ]
          ),
          ozDynPortEl(
            r.eB,
            'right',
            'oz-dyn-odf-port',
            `position:absolute;left:${ODF_W - 4}px;top:${py - 4}px;--pc:#fff`,
            () => [
              domEl('b', { text: `${eq.nombre} · S${r.t} · P${r.n} Cara B (Cables)` }),
              ` · ${r.cB ? 'Conectado' : 'Libre'}`,
              ...(pB != null ? [' · Potencia: ', domEl('b', { text: `${pB >= 0 ? '+' : ''}${pB.toFixed(2)} dBm` })] : []),
            ]
          )
        )
      } else {
        portNodes.push(
          ozHiddenPortEl(r.eA, 'left', 'oz-dyn-odf-port', -4, r.y - 4),
          ozHiddenPortEl(r.eB, 'right', 'oz-dyn-odf-port', ODF_W - 4, r.y - 4)
        )
      }
    })

    const todasCerradas = Array.from({ length: rep.n }, (_, i) =>
      dyn.bandejasCerradas.has(`${String(eq.id)}:${i + 1}`)
    ).every(Boolean)
    const stage = domEl(
      'div',
      { style: `position:relative;width:${ODF_W}px;height:${ODF_H}px` },
      v25eSvgEl(
        'svg',
        {
          width: ODF_W,
          height: ODF_H,
          viewBox: `0 0 ${ODF_W} ${ODF_H}`,
          style: 'overflow:visible;display:block',
        },
        ...svgKids
      ),
      ...portNodes
    )
    deps.setOzTip(stage, () => [
      domEl('b', { text: eq.nombre }),
      ` (ODF ${rep.total}P · ${rep.n} Slot${rep.n > 1 ? 's' : ''}) · ${fused}/${rep.total} enlazados`,
    ])

    return domEl(
      'div',
      { class: 'dnode oz-dyn-odf', attrs: { 'data-node': String(eq.id) } },
      stage,
      domEl(
        'div',
        { class: 'oz-dyn-spl-caption' },
        domEl('b', { text: eq.nombre }),
        domEl('small', { text: `(ODF ${rep.total}P · ${rep.n} Slot${rep.n > 1 ? 's' : ''})` }),
        domEl(
          'div',
          { class: 'oz-dyn-tags-row', style: 'display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:2px;' },
          ...deps.eqTagsNodes(eq)
        ),
        domEl(
          'span',
          { class: 'dacts oz-dyn-acts' },
          ...eqActionsNodes(eq),
          domEl('button', {
            type: 'button',
            class: 'btn sm',
            title: 'Plegar o desplegar todas las bandejas',
            attrs: {
              'data-v25e-click': 'toggle-all-odf-trays',
              'data-v25e-arg': String(eq.id),
              'data-v25e-arg2': String(rep.n),
              'data-v25e-stop': '1',
            },
            text: `Bandejas ${todasCerradas ? '▸' : '▾'}`,
          })
        )
      )
    )
  }

  const renderOzDynOlt = (eq: RackEquipmentLike): HTMLElement => {
    const dyn = deps.getDyn()
    const W = 104
    const rowH = 11.5
    const bevel = 10
    const esMod =
      eq.formato === 'modular' ||
      Boolean(eq.slots_detalle && eq.slots_detalle.length > 1) ||
      eq.tamano > 1 ||
      Number(eq.slots) > 1
    const nPon = Math.max(1, Number(eq.pon) || 8)
    const nSfp = Number.isFinite(Number(eq.sfp)) ? Number(eq.sfp) : 2
    const nRj45 = Number.isFinite(Number(eq.rj45)) ? Number(eq.rj45) : 0
    const hasMgmt = eq.mgmt !== false
    const hasConsole = eq.console !== false
    const slots = esMod ? getOltSlots(eq) : [{ slot: 1, tarjeta: `GPON ${nPon}P`, puertos: nPon }]

    type OltRow =
      | {
          kind: 'slot_hdr'
          sNum: number
          sName: string
          sPuertos: number
          sIdx: number
          slotKey: string
          cerrada: boolean
          y: number
        }
      | {
          kind: 'pon'
          sNum: number
          p: number
          pGlobal: number
          ep: OpticalEndpoint
          c: OpticalConnection | null
          esMod: boolean
          y: number
        }
      | { kind: 'uplink_hdr'; upKey: string; upCerrada: boolean; count: number; y: number }
      | {
          kind: 'extra'
          ex: { ep: OpticalEndpoint; lbl: string; kind: string }
          c: OpticalConnection | null
          y: number
        }
      | { kind: 'hidden_port'; ep: OpticalEndpoint; y: number }

    let curY = 6
    const rows: OltRow[] = []
    let pGlobal = 1

    slots.forEach((s, sIdx) => {
      const sNum = s.slot !== undefined ? s.slot : sIdx + 1
      const sName = s.tarjeta || (s.puertos === 0 ? 'Vacío' : `Tarjeta ${sNum}`)
      const sPuertos = Number(s.puertos) || 0
      const slotKey = `olt_${String(eq.id)}:${sNum}`
      const cerrada = dyn.bandejasCerradas.has(slotKey)
      const hdrY = curY
      rows.push({ kind: 'slot_hdr', sNum, sName, sPuertos, sIdx, slotKey, cerrada, y: hdrY })
      curY += 13
      for (let p = 1; p <= sPuertos; p++) {
        const ep = deps.mkEp(eq.id, 'OLT', `PON ${pGlobal}`)
        const c = deps.connOf(ep)
        if (!cerrada) {
          rows.push({ kind: 'pon', sNum, p, pGlobal, ep, c, esMod, y: curY })
          curY += rowH
        } else {
          rows.push({ kind: 'hidden_port', ep, y: hdrY + 5 })
        }
        pGlobal++
      }
      if (!cerrada && sPuertos > 0) curY += 2
    })

    const extras: Array<{ ep: OpticalEndpoint; lbl: string; kind: string }> = []
    for (let i = 1; i <= nSfp; i++) {
      extras.push({ ep: deps.mkEp(eq.id, 'OLT', `SFP+ ${i}`), lbl: `SFP+ ${i} · uplink`, kind: 'SFP' })
    }
    for (let i = 1; i <= nRj45; i++) {
      extras.push({ ep: deps.mkEp(eq.id, 'OLT', `RJ45 ${i}`), lbl: `RJ45 ${i} · datos`, kind: 'RJ45' })
    }
    if (hasMgmt) extras.push({ ep: deps.mkEp(eq.id, 'OLT', 'RJ45 MGMT'), lbl: 'RJ45 MGMT', kind: 'MGMT' })
    if (hasConsole) {
      extras.push({ ep: deps.mkEp(eq.id, 'OLT', 'RJ45 CONSOLE'), lbl: 'CONSOLE · CLI', kind: 'CON' })
    }
    if (extras.length) {
      const upKey = `olt_up_${String(eq.id)}:1`
      const upCerrada = dyn.bandejasCerradas.has(upKey)
      const upHdrY = curY
      rows.push({ kind: 'uplink_hdr', upKey, upCerrada, count: extras.length, y: upHdrY })
      curY += 13
      extras.forEach((ex) => {
        const c = deps.connOf(ex.ep)
        if (!upCerrada) {
          rows.push({ kind: 'extra', ex, c, y: curY })
          curY += rowH
        } else {
          rows.push({ kind: 'hidden_port', ep: ex.ep, y: upHdrY + 5 })
        }
      })
    }

    const totalH = Math.max(58, Math.round(curY + 4))
    const polyPts = `0,${bevel} ${bevel},0 ${W},0 ${W},${totalH} ${bevel},${totalH} 0,${totalH - bevel}`
    const svgKids: SVGElement[] = [
      v25eSvgEl('polygon', {
        points: polyPts,
        fill: 'rgba(255,255,255,0.68)',
        stroke: '#000000',
        'stroke-width': 1.6,
        'stroke-linejoin': 'round',
      }),
      v25eSvgEl('line', { x1: bevel, y1: 0, x2: bevel, y2: totalH, stroke: '#cbd5e1', 'stroke-width': 1 }),
    ]
    const portNodes: HTMLElement[] = []
    const editBtns: HTMLElement[] = []

    rows.forEach((r) => {
      if (r.kind === 'slot_hdr') {
        const shortCard = r.sName.length > 11 ? r.sName.slice(0, 11) : r.sName
        const g = v25eSvgEl(
          'g',
          {
            class: 'oz-dyn-slot-hit',
            'data-v25e-click': 'toggle-odf-tray',
            'data-v25e-arg': `olt_${String(eq.id)}`,
            'data-v25e-arg2': String(r.sNum),
            'data-v25e-stop': '1',
          },
          v25eSvgEl('rect', {
            x: 12,
            y: r.y - 1,
            width: W - 16,
            height: 11,
            rx: 2.5,
            fill: r.cerrada ? '#f8fafc' : '#f1f5f9',
            stroke: '#cbd5e1',
            'stroke-width': 0.8,
          }),
          v25eSvgEl(
            'text',
            { x: 15, y: r.y + 7.2, 'font-size': 7.2, 'font-weight': 800, fill: '#0f172a' },
            `${r.cerrada ? '▸' : '▾'} SLOT ${r.sNum} · ${shortCard}`
          )
        )
        deps.setOzTip(g, () => [
          domEl('b', { text: `${eq.nombre} · Slot ${r.sNum} (${r.sName})` }),
          ` · Clic en la flechita para ${r.cerrada ? 'mostrar' : 'ocultar'} sus ${r.sPuertos} puertos PON`,
        ])
        svgKids.push(g)
        editBtns.push(
          domEl('button', {
            type: 'button',
            class: 'oz-dyn-slot-edit-btn',
            style: `left:${W - 18}px;top:${r.y - 1}px`,
            title: `Editar propiedades del Slot ${r.sNum}`,
            attrs: {
              'data-v25e-click': 'edit-olt-slot',
              'data-v25e-arg': String(eq.id),
              'data-v25e-arg2': String(r.sIdx),
              'data-v25e-stop': '1',
            },
            text: '✎',
          })
        )
      } else if (r.kind === 'pon') {
        const py = r.y + 4.5
        const lbl = r.esMod ? `S${r.sNum} · PON ${r.pGlobal}` : `PON ${r.pGlobal}`
        const txVal = deps.getTx(r.ep)
        svgKids.push(
          v25eSvgEl('text', { x: 15, y: py + 2.5, 'font-size': 7.6, 'font-weight': 600, fill: '#1e293b' }, lbl),
          v25eSvgEl('line', {
            x1: W - 18,
            y1: py,
            x2: W - 2,
            y2: py,
            stroke: '#94a3b8',
            'stroke-width': 1,
            'stroke-dasharray': '2 2',
          })
        )
        portNodes.push(
          ozDynPortEl(
            r.ep,
            'right',
            'oz-dyn-olt-port',
            `position:absolute;left:${W - 6}px;top:${py - 4}px;--pc:#fff`,
            () => [
              domEl('b', { text: `${eq.nombre} · ${lbl}` }),
              ` · ${r.c ? 'Conectado' : 'Libre'} · TX: `,
              domEl('b', { text: `${fmtDbm(txVal)} dBm` }),
            ]
          )
        )
      } else if (r.kind === 'uplink_hdr') {
        const g = v25eSvgEl(
          'g',
          {
            class: 'oz-dyn-slot-hit',
            'data-v25e-click': 'toggle-odf-tray',
            'data-v25e-arg': `olt_up_${String(eq.id)}`,
            'data-v25e-arg2': '1',
            'data-v25e-stop': '1',
          },
          v25eSvgEl('rect', {
            x: 12,
            y: r.y - 1,
            width: W - 16,
            height: 11,
            rx: 2.5,
            fill: r.upCerrada ? '#f8fafc' : '#f1f5f9',
            stroke: '#cbd5e1',
            'stroke-width': 0.8,
          }),
          v25eSvgEl(
            'text',
            { x: 15, y: r.y + 7.2, 'font-size': 7.2, 'font-weight': 800, fill: '#334155' },
            `${r.upCerrada ? '▸' : '▾'} UPLINK / CTRL`
          ),
          v25eSvgEl(
            'text',
            { x: W - 7, y: r.y + 7.2, 'text-anchor': 'end', 'font-size': 6.8, 'font-weight': 700, fill: '#64748b' },
            `${r.count}P`
          )
        )
        deps.setOzTip(g, () => [
          domEl('b', { text: `${eq.nombre} · Uplink / Datos / Control` }),
          ` · Clic para ${r.upCerrada ? 'desplegar' : 'plegar'} (${r.count} puertos)`,
        ])
        svgKids.push(g)
      } else if (r.kind === 'extra') {
        const py = r.y + 4.5
        const colTxt = r.ex.kind === 'MGMT' ? '#0284c7' : r.ex.kind === 'CON' ? '#64748b' : '#1e293b'
        svgKids.push(
          v25eSvgEl('text', { x: 15, y: py + 2.5, 'font-size': 7.3, 'font-weight': 600, fill: colTxt }, r.ex.lbl),
          v25eSvgEl('line', {
            x1: W - 16,
            y1: py,
            x2: W - 2,
            y2: py,
            stroke: '#cbd5e1',
            'stroke-width': 1,
            'stroke-dasharray': '2 2',
          })
        )
        portNodes.push(
          ozDynPortEl(
            r.ex.ep,
            'right',
            'oz-dyn-olt-port',
            `position:absolute;left:${W - 6}px;top:${py - 4}px;--pc:#fff`,
            () => [domEl('b', { text: `${eq.nombre} · ${r.ex.lbl}` }), ` · ${r.c ? 'Conectado' : 'Libre'}`]
          )
        )
      } else {
        portNodes.push(ozHiddenPortEl(r.ep, 'right', 'oz-dyn-olt-port', W - 6, r.y - 4))
      }
    })

    const stage = domEl(
      'div',
      { style: `position:relative;width:${W}px;height:${totalH}px` },
      v25eSvgEl(
        'svg',
        { width: W, height: totalH, viewBox: `0 0 ${W} ${totalH}`, style: 'overflow:visible;display:block' },
        ...svgKids
      ),
      ...editBtns,
      ...portNodes
    )
    deps.setOzTip(stage, () => [domEl('b', { text: eq.nombre }), ` (OLT · ${eq.tamano}U · ${nPon} PON)`])

    return domEl(
      'div',
      { class: 'dnode oz-dyn-olt', attrs: { 'data-node': String(eq.id) } },
      stage,
      domEl(
        'div',
        { class: 'oz-dyn-spl-caption' },
        domEl('b', { text: eq.nombre }),
        domEl('small', { text: `(OLT · ${eq.tamano}U)` }),
        domEl(
          'div',
          { class: 'oz-dyn-tags-row', style: 'display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:2px;' },
          ...deps.eqTagsNodes(eq)
        ),
        domEl('span', { class: 'dacts oz-dyn-acts' }, ...eqActionsNodes(eq))
      )
    )
  }

  const renderOzDynSwitch = (eq: RackEquipmentLike): HTMLElement => {
    const dyn = deps.getDyn()
    const W = 96
    const rowH = 11.5
    const bevel = 8
    let curY = 6
    type SwRow =
      | { kind: 'hdr'; key: string; t: number; lbl: string; cerrada: boolean; y: number }
      | { kind: 'port'; ep: OpticalEndpoint; c: OpticalConnection | null; lbl: string; y: number }
      | { kind: 'hidden_port'; ep: OpticalEndpoint; y: number }
    const rows: SwRow[] = []

    const sfpKey = `sw_sfp_${String(eq.id)}:1`
    const sfpCerrada = dyn.bandejasCerradas.has(sfpKey)
    rows.push({ kind: 'hdr', key: `sw_sfp_${String(eq.id)}`, t: 1, lbl: 'SFP+ (1–4)', cerrada: sfpCerrada, y: curY })
    curY += 13
    for (let i = 1; i <= 4; i++) {
      const ep = deps.mkEp(eq.id, 'SWITCH', `SFP+ ${i}`)
      const c = deps.connOf(ep)
      if (!sfpCerrada) {
        rows.push({ kind: 'port', ep, c, lbl: `SFP+ ${i}`, y: curY })
        curY += rowH
      } else {
        rows.push({ kind: 'hidden_port', ep, y: curY - 8 })
      }
    }

    const rjKey = `sw_rj_${String(eq.id)}:1`
    const rjCerrada = dyn.bandejasCerradas.has(rjKey)
    rows.push({ kind: 'hdr', key: `sw_rj_${String(eq.id)}`, t: 1, lbl: 'RJ45 (1–8)', cerrada: rjCerrada, y: curY })
    curY += 13
    for (let i = 1; i <= 8; i++) {
      const ep = deps.mkEp(eq.id, 'SWITCH', `RJ45 ${i}`)
      const c = deps.connOf(ep)
      if (!rjCerrada) {
        rows.push({ kind: 'port', ep, c, lbl: `RJ45 ${i}`, y: curY })
        curY += rowH
      } else {
        rows.push({ kind: 'hidden_port', ep, y: curY - 8 })
      }
    }

    const totalH = Math.max(50, Math.round(curY + 4))
    const polyPts = `0,${bevel} ${bevel},0 ${W},0 ${W},${totalH} ${bevel},${totalH} 0,${totalH - bevel}`
    const svgKids: SVGElement[] = [
      v25eSvgEl('polygon', {
        points: polyPts,
        fill: 'rgba(255,255,255,0.68)',
        stroke: '#000000',
        'stroke-width': 1.5,
        'stroke-linejoin': 'round',
      }),
      v25eSvgEl('line', { x1: bevel, y1: 0, x2: bevel, y2: totalH, stroke: '#cbd5e1', 'stroke-width': 1 }),
    ]
    const portNodes: HTMLElement[] = []

    rows.forEach((r) => {
      if (r.kind === 'hdr') {
        svgKids.push(
          v25eSvgEl(
            'g',
            {
              class: 'oz-dyn-slot-hit',
              'data-v25e-click': 'toggle-odf-tray',
              'data-v25e-arg': String(r.key),
              'data-v25e-arg2': String(r.t),
              'data-v25e-stop': '1',
            },
            v25eSvgEl('rect', {
              x: 11,
              y: r.y - 1,
              width: W - 15,
              height: 11,
              rx: 2.5,
              fill: r.cerrada ? '#f8fafc' : '#f1f5f9',
              stroke: '#cbd5e1',
              'stroke-width': 0.8,
            }),
            v25eSvgEl(
              'text',
              { x: 14, y: r.y + 7.2, 'font-size': 7.2, 'font-weight': 800, fill: '#0f172a' },
              `${r.cerrada ? '▸' : '▾'} ${r.lbl}`
            )
          )
        )
      } else if (r.kind === 'port') {
        const py = r.y + 4.5
        svgKids.push(
          v25eSvgEl('text', { x: 14, y: py + 2.5, 'font-size': 7.5, 'font-weight': 600, fill: '#1e293b' }, r.lbl),
          v25eSvgEl('line', {
            x1: W - 16,
            y1: py,
            x2: W,
            y2: py,
            stroke: '#cbd5e1',
            'stroke-width': 1,
            'stroke-dasharray': '2 2',
          })
        )
        portNodes.push(
          ozDynPortEl(
            r.ep,
            'right',
            'oz-dyn-olt-port',
            `position:absolute;left:${W - 4}px;top:${py - 4}px;--pc:#fff`,
            () => [domEl('b', { text: `${eq.nombre} · ${r.lbl}` }), ` · ${r.c ? 'Conectado' : 'Libre'}`]
          )
        )
      } else {
        portNodes.push(ozHiddenPortEl(r.ep, 'right', 'oz-dyn-olt-port', W - 6, r.y - 4))
      }
    })

    return domEl(
      'div',
      { class: 'dnode oz-dyn-switch', attrs: { 'data-node': String(eq.id) } },
      domEl(
        'div',
        { style: `position:relative;width:${W}px;height:${totalH}px` },
        v25eSvgEl(
          'svg',
          { width: W, height: totalH, viewBox: `0 0 ${W} ${totalH}`, style: 'overflow:visible;display:block' },
          ...svgKids
        ),
        ...portNodes
      ),
      domEl(
        'div',
        { class: 'oz-dyn-spl-caption' },
        domEl('b', { text: eq.nombre }),
        domEl('small', { text: `(SWITCH · ${eq.tamano}U)` }),
        domEl(
          'div',
          { class: 'oz-dyn-tags-row', style: 'display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-top:2px;' },
          ...deps.eqTagsNodes(eq)
        ),
        domEl('span', { class: 'dacts oz-dyn-acts' }, ...eqActionsNodes(eq))
      )
    )
  }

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
