/**
 * matrixView.ts
 * Vista de Matriz del motor de Armario (POP v25):
 * panel de inventario, tarjetas de cables (con soporte EIA-598-A), tarjetas de equipos
 * (ODF, OLT modular/fija, Switch, Splitter), filtros, menú de conexión y panel de trazabilidad.
 */
import { EIA598_BUFFERS } from '../engineAdapterPure'
import { domEl, eqActionsNodes, matrixPanelHeader } from '../engineDom'
import {
  CAB_COLORS,
  DOMAIN,
  TYPE_COLOR,
  getOltSlots,
  repartoOdf,
} from '../enginePure'
import { fmtDbm, type OpticalConnection, type OpticalEndpoint } from './opticalModel'
import type { RackCabinetLike, RackCableLike, RackEquipmentLike } from './rackView'

export interface MatrixTraceNodeLike {
  power?: number | null
  copper?: boolean
}

export interface MatrixTraceLike {
  id: number | string
  domain?: 'ACCESO' | 'ENLACE' | null
  connIds?: number[]
  origin?: OpticalEndpoint
  updated: Date
}

export interface MatrixTraceLogEntry {
  kind: string
  ts: Date
  from: string
  to: string
}

export interface MatrixSessionLike {
  trace?: MatrixTraceLike
  exit?: boolean
  final?: boolean
  cursor?: OpticalEndpoint | null
}

export interface MatrixUiBridgeLike {
  closeLineMenu?: () => void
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
}

export interface MatrixViewDeps {
  getById: (id: string) => HTMLElement | null
  getUiBridge: () => MatrixUiBridgeLike | null
  getCabinets: () => RackCabinetLike[]
  getCables: () => RackCableLike[]
  getEquipmentData: () => RackEquipmentLike[]
  getConnections: () => OpticalConnection[]
  getTraces: () => MatrixTraceLike[]
  getTraceLog: () => MatrixTraceLogEntry[]
  getSession: () => MatrixSessionLike | null
  getCurrentView: () => string
  switchView: (v: string) => void
  getMatrixCab: () => string
  setMatrixCab: (id: string) => void
  getMatrixOpenPanels: () => Set<string>
  setMatrixOpenPanels: (s: Set<string>) => void
  getMatrixOpenCabs: () => Set<string>
  setMatrixOpenCabs: (s: Set<string>) => void
  getMatrixClosedBuffers: () => Set<string>
  getBandejasCerradas: () => Set<string>
  clearSelection: () => void
  cabNameOf: (id: string) => string
  cabColorOf: (id: string) => string
  cabUsed: (id: string) => number
  eqsOf: (cabId: string) => RackEquipmentLike[]
  cableUsedCount: (k: RackCableLike) => number
  hiloInfo: (k: RackCableLike, idx: number) => { nombre: string; hex: string }
  hiloInfoWithBuffers: (k: RackCableLike, idx: number) => { nombre: string; hex: string }
  hiloEp: (k: RackCableLike, idx: number) => OpticalEndpoint
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: Record<string, unknown>
  ) => OpticalEndpoint
  connOf: (ep: OpticalEndpoint) => OpticalConnection | null
  epLabel: (ep: OpticalEndpoint) => string
  splitN: (id: string | number) => number
  splitLoss: (id: string | number) => number
  rportEl: (ep: OpticalEndpoint) => HTMLElement
  tl: (ep: OpticalEndpoint) => string
  eqTagsNodes: (eq: RackEquipmentLike) => Node[]
  traceOfConn: (connId: number) => MatrixTraceLike | null
  traceNodes: (t: MatrixTraceLike) => MatrixTraceNodeLike[]
  torchTrace: (t: MatrixTraceLike) => boolean
  metroRowsNodes: (t: MatrixTraceLike, live: boolean) => Node[]
  rightClickEndpoint: (ep: OpticalEndpoint) => void
  setTorchDirAndLock: (dir: 'L' | 'R', connId: number) => void
  removeConnection: (connId: number) => void
  startContinue: (origin: OpticalEndpoint, opt: null) => void
  toast: (msg: string, kind?: string) => void
  updateUI: () => void
}

export interface MatrixViewController {
  routeHistory: (ep: OpticalEndpoint) => OpticalEndpoint[]
  matrixPort: (ep: OpticalEndpoint, label: string, color?: string) => HTMLElement
  matrixExpandAll: () => void
  matrixCollapseAll: () => void
  toggleMatrixCab: (id: string) => void
  matrixCancelSelection: () => void
  filterMatrixItems: (query: string) => void
  setMatrixStatusFilter: (value: string) => void
  applyMatrixFilters: () => void
  hideCableConnMenu: () => void
  showCableConnMenu: (ep: OpticalEndpoint, x: number, y: number) => void
  eliminarConexionDelMenu: () => void
  editarTrazabilidadDelMenu: () => void
  matrixCableCard: (k: RackCableLike) => HTMLElement
  matrixCableCardBuffered: (k: RackCableLike) => HTMLElement
  setMatrixCab: (id: string) => void
  matrixOltPort: (ep: OpticalEndpoint, label: string, kind?: string) => HTMLElement
  matrixEquipmentCard: (eq: RackEquipmentLike) => HTMLElement
  toggleMatrixPanel: (id: string | number) => void
  focusMatrixPanel: (id: string | number) => void
  renderTreeView: () => void
}

export function createMatrixViewController(deps: MatrixViewDeps): MatrixViewController {
  const $ = deps.getById
  let matrixCablesAutoOpened = false
  let matrixSearch = ''
  let matrixStatusFilter = 'all'
  let cableMenuCtx: { connId: number; traceId: number | string | null } | null = null

  const routeHistory = (ep: OpticalEndpoint): OpticalEndpoint[] => {
    const seen = new Set<string>()
    const q: OpticalEndpoint[] = []
    const ordered: OpticalEndpoint[] = []
    const add = (e: OpticalEndpoint | null | undefined) => {
      if (e && !seen.has(e.key)) {
        seen.add(e.key)
        q.push(e)
      }
    }
    add(ep)
    while (q.length) {
      const e = q.shift()
      if (!e) break
      ordered.push(e)
      const c = deps.connOf(e)
      if (c) add(c.from.key === e.key ? c.to : c.from)
      if (e.type === 'ODF') {
        add(deps.mkEp(e.eqId, 'ODF', e.port, e.face === 'A' ? 'B' : 'A', e.extra))
      }
      if (e.type === 'SPLITTER') {
        if (e.port === 'IN') {
          const n = deps.splitN(e.eqId)
          for (let i = 1; i <= n; i++) add(deps.mkEp(e.eqId, 'SPLITTER', `OUT ${i}`))
        } else {
          add(deps.mkEp(e.eqId, 'SPLITTER', 'IN'))
        }
      }
    }
    return ordered
  }

  const matrixPort = (ep: OpticalEndpoint, label: string, color?: string): HTMLElement => {
    const c = deps.connOf(ep)
    const peer = c ? (c.from.key === ep.key ? c.to : c.from) : null
    const swatch = color ? domEl('span', { class: 'mx-swatch', style: `background:${color}` }) : null
    return domEl(
      'div',
      {
        class: `mx-port ${c ? 'is-linked' : ''}${deps.tl(ep)}`,
        title: 'Clic derecho: eliminar conexión o editar trazabilidad',
        attrs: { 'data-ep': ep.key },
      },
      swatch,
      deps.rportEl(ep),
      domEl(
        'div',
        { class: 'mx-port-text' },
        domEl('b', { text: label }),
        domEl('small', { text: peer ? `Conectado a: ${deps.epLabel(peer)}` : 'Puerto libre' })
      ),
      domEl('span', { class: c ? 'mx-status' : 'mx-status free', text: c ? 'CONECTADO' : 'LIBRE' })
    )
  }

  const applyMatrixFilters = (): void => {
    const q = matrixSearch
    const apply = (selector: string) => {
      document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
        const match = !q || (el.textContent || '').toLowerCase().includes(q)
        const linked = el.dataset.mxLinked === 'true'
        const status =
          matrixStatusFilter === 'all' ||
          (matrixStatusFilter === 'connected' && linked) ||
          (matrixStatusFilter === 'free' && !linked)
        el.style.display = match && status ? '' : 'none'
      })
    }
    apply('#treeViewList .mx-inventory-item')
    apply('#treeViewList .mx-accordion')
  }

  const filterMatrixItems = (query: string): void => {
    matrixSearch = String(query || '').trim().toLowerCase()
    applyMatrixFilters()
  }

  const setMatrixStatusFilter = (value: string): void => {
    matrixStatusFilter = value
    document.querySelectorAll<HTMLElement>('[data-mx-filter]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mxFilter === value)
    })
    applyMatrixFilters()
  }

  const hideCableConnMenu = (): void => {
    const islands = deps.getUiBridge()
    if (islands && typeof islands.closeLineMenu === 'function') {
      islands.closeLineMenu()
    }
    const m = $('cableConnMenu')
    if (m) m.remove()
    cableMenuCtx = null
  }

  const showCableConnMenu = (ep: OpticalEndpoint, x: number, y: number): void => {
    const c = deps.connOf(ep)
    if (!c) {
      deps.rightClickEndpoint(ep)
      return
    }
    hideCableConnMenu()
    const islands = deps.getUiBridge()
    if (islands && typeof islands.openLineMenu === 'function') {
      islands.openLineMenu({
        x,
        y,
        connId: c.id,
        fromLabel: deps.epLabel(c.from),
        toLabel: deps.epLabel(c.to),
        onLightLeft: () => deps.setTorchDirAndLock('L', c.id),
        onLightRight: () => deps.setTorchDirAndLock('R', c.id),
        onDelete: () => {
          deps.removeConnection(c.id)
          deps.toast('Conexión eliminada')
          deps.updateUI()
        },
      })
      return
    }

    const t = deps.traceOfConn(c.id)
    const dom = t && t.domain && DOMAIN[t.domain] ? DOMAIN[t.domain].label : ''
    const m = document.createElement('div')
    m.id = 'cableConnMenu'
    m.style.cssText = `position:fixed;z-index:130050;background:#fff;border:1px solid #000;box-shadow:5px 5px 0 #000;padding:9px;width:238px;font-size:11px;left:${Math.max(6, Math.min(x + 8, window.innerWidth - 256))}px;top:${Math.max(6, Math.min(y + 8, window.innerHeight - 176))}px`

    const cbTitle = document.createElement('b')
    cbTitle.style.cssText = 'display:block;margin-bottom:4px;line-height:1.3'
    cbTitle.textContent = deps.epLabel(ep)
    const cbSub = document.createElement('small')
    cbSub.style.cssText = 'display:block;color:#555;margin-bottom:8px'
    cbSub.textContent =
      t && t.id !== '—'
        ? `Trazabilidad #${String(t.id)}${dom ? ` · ${dom}` : ''}`
        : 'Conexión sin trazabilidad'
    const cbDel = document.createElement('button')
    cbDel.className = 'btn sm red'
    cbDel.style.cssText = 'width:100%;margin-bottom:6px'
    cbDel.setAttribute('data-v25e-click', 'eliminar-conexion-menu')
    cbDel.textContent = 'ELIMINAR CONEXIÓN'
    const cbEdit = document.createElement('button')
    cbEdit.className = 'btn sm dark'
    cbEdit.style.cssText = 'width:100%'
    cbEdit.setAttribute('data-v25e-click', 'editar-trazabilidad-menu')
    cbEdit.textContent = 'EDITAR TRAZABILIDAD'
    m.replaceChildren(cbTitle, cbSub, cbDel, cbEdit)

    document.body.appendChild(m)
    cableMenuCtx = { connId: c.id, traceId: t && t.id !== '—' ? t.id : null }
  }

  const eliminarConexionDelMenu = (): void => {
    const ctx = cableMenuCtx
    hideCableConnMenu()
    if (!ctx) return
    deps.removeConnection(ctx.connId)
    deps.toast('Conexión eliminada')
    deps.updateUI()
  }

  const editarTrazabilidadDelMenu = (): void => {
    const ctx = cableMenuCtx
    hideCableConnMenu()
    if (!ctx) return
    const t =
      (ctx.traceId && deps.getTraces().find((x) => x.id === ctx.traceId)) ||
      deps.traceOfConn(ctx.connId)
    if (!t || !t.origin) {
      deps.toast('Esa conexión no tiene trazabilidad que editar.', 'err')
      return
    }
    if (deps.getCurrentView() !== 'tree') deps.switchView('tree')
    deps.startContinue(t.origin, null)
    deps.toast(`Editando la trazabilidad #${String(t.id)}: usa DESHACER o agrega puntos.`)
  }

  const matrixCableCard = (k: RackCableLike): HTMLElement => {
    const pid = `cable-${String(k.id)}`
    const open = deps.getMatrixOpenPanels().has(pid)
    const linked = deps.cableUsedCount(k)
    const portNodes = Array.from({ length: k.hilos }, (_, i) => {
      const h = deps.hiloInfo(k, i)
      return matrixPort(deps.hiloEp(k, i), `Hilo ${i + 1} · ${h.nombre}`, h.hex)
    })
    return domEl(
      'section',
      {
        class: 'mx-accordion',
        id: `mxpanel-${pid}`,
        attrs: { 'data-mx-linked': linked > 0 ? 'true' : 'false' },
      },
      matrixPanelHeader(
        pid,
        k.nombre,
        `Cable de entrada · ${k.hilos} hilos · ${deps.cabNameOf(k.cabId)}`,
        'CABLE',
        `${linked} enlaces`,
        open,
        [
          domEl('button', {
            title: 'Mover a otro gabinete',
            attrs: { 'data-v25e-click': 'move-cable', 'data-v25e-arg': String(k.id) },
            text: '⇄',
          }),
          domEl('button', {
            title: 'Eliminar cable',
            attrs: { 'data-v25e-click': 'delete-cable', 'data-v25e-arg': String(k.id) },
            text: '✕',
          }),
        ]
      ),
      domEl(
        'div',
        { class: `mx-accordion-body ${open ? '' : 'collapsed'}` },
        domEl('div', { class: 'mx-device-ports' }, ...portNodes)
      )
    )
  }

  const matrixCableCardBuffered = (k: RackCableLike): HTMLElement => {
    const pid = `cable-${String(k.id)}`
    const open = deps.getMatrixOpenPanels().has(pid)
    const linked = deps.cableUsedCount(k)
    const bufferSize = 12
    const numBuffers = Math.ceil(k.hilos / bufferSize)
    const closedBuffers = deps.getMatrixClosedBuffers()
    const bodyKids: HTMLElement[] = []

    if (k.hilos >= 12) {
      bodyKids.push(
        domEl(
          'div',
          {
            style:
              'padding:6px 12px; background:#f8fafc; border-bottom:1.5px solid #334155; font-size:10px; font-family:var(--mono); display:flex; justify-content:space-between; color:#64748b;',
          },
          domEl('span', { text: `Estructura TIA/EIA-598-A (${numBuffers} Buffers × 12 hilos)` }),
          domEl(
            'div',
            { style: 'display:flex; gap:8px;' },
            domEl('a', {
              href: '#',
              style: 'color:#2563eb; text-decoration:none; font-weight:700;',
              attrs: {
                'data-v25e-click': 'matrix-expand-buffers',
                'data-v25e-arg': String(k.id),
                'data-v25e-arg2': String(numBuffers),
                'data-v25e-arg3': '1',
              },
              text: 'Expandir buffers',
            }),
            domEl('span', { text: '·' }),
            domEl('a', {
              href: '#',
              style: 'color:#2563eb; text-decoration:none; font-weight:700;',
              attrs: {
                'data-v25e-click': 'matrix-expand-buffers',
                'data-v25e-arg': String(k.id),
                'data-v25e-arg2': String(numBuffers),
                'data-v25e-arg3': '0',
              },
              text: 'Colapsar buffers',
            })
          )
        )
      )

      for (let b = 1; b <= numBuffers; b++) {
        const buf = EIA598_BUFFERS[(b - 1) % 12]
        const key = `${String(k.id)}-${b}`
        const isBufferOpen = !closedBuffers.has(key)
        const start = (b - 1) * bufferSize + 1
        const end = Math.min(b * bufferSize, k.hilos)
        const portsInBuf: HTMLElement[] = []
        let enlacesEnBuf = 0
        if (isBufferOpen) {
          for (let i = start - 1; i < end; i++) {
            const h = deps.hiloInfoWithBuffers(k, i)
            const ep = deps.hiloEp(k, i)
            if (deps.connOf(ep)) enlacesEnBuf++
            portsInBuf.push(
              matrixPort(
                ep,
                `Hilo ${i + 1} (B${String(b).padStart(2, '0')}-H${String((i % 12) + 1).padStart(2, '0')}) · ${h.nombre.split(' ')[0]}`,
                h.hex
              )
            )
          }
        }
        bodyKids.push(
          domEl(
            'div',
            {
              style: `border-left: 6px solid ${buf.hex}; border-top: 1.5px solid #334155; border-bottom: 1.5px solid #334155; margin-bottom: -1.5px; background: #fff;`,
            },
            domEl(
              'div',
              {
                class: 'mx-buffer-header',
                style: `display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background:#f8fafc; cursor:pointer; user-select:none; transition:background 0.15s; border-bottom: ${isBufferOpen ? '1px solid #e2e8f0' : 'none'};`,
                attrs: {
                  'data-v25e-click': 'toggle-matrix-buffer-ui',
                  'data-v25e-arg': String(k.id),
                  'data-v25e-arg2': String(b),
                },
              },
              domEl(
                'div',
                { style: 'display:flex; align-items:center; gap:8px;' },
                domEl('span', {
                  style: `width:10px; height:10px; border-radius:2px; background:${buf.hex}; border:1px solid rgba(0,0,0,0.2);`,
                }),
                domEl('span', {
                  style: 'font-family:var(--mono); font-weight:800; font-size:11px;',
                  text: `BUFFER ${b} · ${buf.name.toUpperCase()}`,
                }),
                domEl('span', {
                  style:
                    'font-size:9.5px; font-family:var(--mono); background:#e2e8f0; padding:2px 6px; border-radius:10px; color:#475569; font-weight:700;',
                  text: `Hilos ${start} a ${end}`,
                })
              ),
              domEl(
                'div',
                { style: 'display:flex; align-items:center; gap:8px;' },
                domEl('span', {
                  class: `mx-status ${enlacesEnBuf > 0 ? '' : 'free'}`,
                  text: enlacesEnBuf > 0 ? `${enlacesEnBuf} ENLACE(S)` : '12 LIBRES',
                }),
                domEl('span', {
                  style: 'font-size:10px; color:#64748b; font-family:var(--mono); font-weight:800;',
                  text: isBufferOpen ? '▲' : '▼',
                })
              )
            ),
            isBufferOpen ? domEl('div', { class: 'mx-device-ports', style: 'border-left: none;' }, ...portsInBuf) : null
          )
        )
      }
    } else {
      const portNodes = Array.from({ length: k.hilos }, (_, i) => {
        const h = deps.hiloInfoWithBuffers(k, i)
        return matrixPort(deps.hiloEp(k, i), `Hilo ${i + 1} · ${h.nombre}`, h.hex)
      })
      bodyKids.push(domEl('div', { class: 'mx-device-ports' }, ...portNodes))
    }

    return domEl(
      'section',
      {
        class: 'mx-accordion',
        id: `mxpanel-${pid}`,
        attrs: { 'data-mx-linked': linked > 0 ? 'true' : 'false' },
      },
      matrixPanelHeader(
        pid,
        k.nombre,
        `Cable de entrada · ${k.hilos} hilos (${numBuffers} Buffers) · ${deps.cabNameOf(k.cabId)}`,
        'CABLE',
        `${linked} enlaces`,
        open,
        [
          domEl('button', {
            title: 'Ver propiedades del cable',
            attrs: { 'data-v25e-click': 'open-cable-props', 'data-v25e-arg': String(k.id) },
            text: '✎',
          }),
          domEl('button', {
            title: 'Mover a otro gabinete',
            attrs: { 'data-v25e-click': 'move-cable', 'data-v25e-arg': String(k.id) },
            text: '⇄',
          }),
          domEl('button', {
            title: 'Eliminar cable',
            attrs: { 'data-v25e-click': 'delete-cable', 'data-v25e-arg': String(k.id) },
            text: '✕',
          }),
        ]
      ),
      domEl('div', { class: `mx-accordion-body ${open ? '' : 'collapsed'}` }, ...bodyKids)
    )
  }

  const matrixOltPort = (ep: OpticalEndpoint, label: string, kind?: string): HTMLElement => {
    const c = deps.connOf(ep)
    const peer = c ? (c.from.key === ep.key ? c.to : c.from) : null
    const isLinked = Boolean(c)
    const kindCls = kind || 'pon'
    const peerText = peer ? `Conectado a: ${deps.epLabel(peer)}` : 'Puerto libre'
    return domEl(
      'div',
      {
        class: `olt-ch-port ${kindCls} ${isLinked ? 'is-linked' : ''}${deps.tl(ep)}`,
        title: `${label} · ${peerText}\n(Clic: seleccionar/conectar · Clic derecho: opciones)`,
        attrs: { 'data-ep': ep.key },
      },
      deps.rportEl(ep),
      domEl('span', { class: 'olt-ch-port-lbl', text: label }),
      domEl('span', { class: `olt-ch-dot ${isLinked ? 'on' : ''}` })
    )
  }

  const matrixEquipmentCard = (eq: RackEquipmentLike): HTMLElement => {
    const id = String(eq.id)
    const open = deps.getMatrixOpenPanels().has(id)
    let subtitle = `${eq.tipo} · ${eq.tamano}U`
    const portsContainer = domEl('div', {
      class: `mx-device-ports ${eq.tipo === 'ODF' || eq.tipo === 'SWITCH' ? 'two-faces' : eq.tipo === 'OLT' ? 'olt-chassis-ports' : ''}`,
    })

    if (eq.tipo === 'ODF') {
      const rep = repartoOdf(eq)
      const aNodes: HTMLElement[] = []
      const bNodes: HTMLElement[] = []
      let hechos = 0
      const bandejasCerradas = deps.getBandejasCerradas()
      for (let t = 1; t <= rep.n; t++) {
        const desde = hechos + 1
        const cerrada = bandejasCerradas.has(`${String(eq.id)}:${t}`)
        const rotTxt = `${cerrada ? '▸' : '▾'} B${t} · P${desde}–P${Math.min(rep.total, hechos + rep.por)}`
        const rotAttrs = {
          'data-v25e-click': 'toggle-odf-tray',
          'data-v25e-arg': String(eq.id),
          'data-v25e-arg2': String(t),
          'data-v25e-stop': '1',
        }
        const ca: HTMLElement[] = []
        const cb: HTMLElement[] = []
        for (let k = 0; k < rep.por && hechos < rep.total; k++) {
          const n = ++hechos
          ca.push(matrixPort(deps.mkEp(eq.id, 'ODF', n, 'A', { name: eq.nombre }), `Cara A · Puerto ${n}`))
          cb.push(matrixPort(deps.mkEp(eq.id, 'ODF', n, 'B', { name: eq.nombre }), `Cara B · Puerto ${n}`))
        }
        aNodes.push(
          domEl('span', { class: 'mx-tray', style: 'cursor:pointer', attrs: rotAttrs, text: rotTxt }),
          domEl('div', { class: 'mx-tray-ports', style: cerrada ? 'display:none' : '' }, ...ca)
        )
        bNodes.push(
          domEl('span', { class: 'mx-tray', style: 'cursor:pointer', attrs: rotAttrs, text: rotTxt }),
          domEl('div', { class: 'mx-tray-ports', style: cerrada ? 'display:none' : '' }, ...cb)
        )
      }
      portsContainer.append(
        domEl('div', { class: 'mx-face' }, domEl('h4', { text: 'CARA A · EQUIPOS' }), ...aNodes),
        domEl('div', { class: 'mx-face' }, domEl('h4', { text: 'CARA B · CABLES' }), ...bNodes)
      )
      subtitle = `${rep.total} puertos · ${rep.n}×${rep.por} por cara · ${rep.total * 2} puntos · ${eq.tamano}U`
    } else if (eq.tipo === 'OLT') {
      const esMod =
        eq.formato === 'modular' ||
        Boolean(eq.slots_detalle && eq.slots_detalle.length > 1) ||
        eq.tamano > 1
      const nPon = Math.max(1, Number(eq.pon) || 8)
      const nSfp = Number.isFinite(Number(eq.sfp)) ? Number(eq.sfp) : 2
      const nRj45 = Number.isFinite(Number(eq.rj45)) ? Number(eq.rj45) : 0
      const hasMgmt = eq.mgmt !== false
      const hasConsole = eq.console !== false
      const slotCards: HTMLElement[] = []

      if (!esMod) {
        const topPorts: HTMLElement[] = []
        const botPorts: HTMLElement[] = []
        for (let i = 1; i <= nPon; i++) {
          const pNode = matrixOltPort(deps.mkEp(eq.id, 'OLT', `PON ${i}`), `P${i}`, 'pon')
          if (i % 2 !== 0) topPorts.push(pNode)
          else botPorts.push(pNode)
        }
        slotCards.push(
          domEl(
            'div',
            { class: 'olt-ch-slot-card' },
            domEl('div', { class: 'olt-ch-slot-head' }, domEl('span', { text: `PUERTOS GPON (1–${nPon})` })),
            domEl(
              'div',
              { class: 'olt-ch-slot-grid' },
              domEl('div', { class: 'olt-ch-row top' }, ...topPorts),
              domEl('div', { class: 'olt-ch-row bottom' }, ...botPorts)
            )
          )
        )
      } else {
        const slots = getOltSlots(eq)
        let pGlobal = 1
        slots.forEach((s, sIdx) => {
          const sNum = s.slot !== undefined ? s.slot : sIdx + 1
          const sName = s.tarjeta || (s.puertos === 0 ? 'Vacío' : `Tarjeta ${sNum}`)
          const sPuertos = Number(s.puertos) || 0
          const topPorts: HTMLElement[] = []
          const botPorts: HTMLElement[] = []
          for (let p = 1; p <= sPuertos; p++) {
            const pNode = matrixOltPort(deps.mkEp(eq.id, 'OLT', `PON ${pGlobal}`), `P${p}`, 'pon')
            if (p % 2 !== 0) topPorts.push(pNode)
            else botPorts.push(pNode)
            pGlobal++
          }
          slotCards.push(
            domEl(
              'div',
              { class: 'olt-ch-slot-card' },
              domEl(
                'div',
                { class: 'olt-ch-slot-head' },
                domEl('span', { text: `SLOT ${sNum} · ${sName} (${sPuertos} PON)` }),
                domEl('button', {
                  class: 'olt-slot-edit',
                  title: 'Editar slot',
                  attrs: {
                    'data-v25e-click': 'edit-olt-slot',
                    'data-v25e-arg': String(eq.id),
                    'data-v25e-arg2': String(sIdx),
                  },
                  text: '✎',
                })
              ),
              domEl(
                'div',
                { class: 'olt-ch-slot-grid' },
                domEl(
                  'div',
                  { class: 'olt-ch-row top' },
                  ...(topPorts.length ? topPorts : [domEl('span', { class: 'olt-ch-empty', text: 'Sin puertos' })])
                ),
                domEl('div', { class: 'olt-ch-row bottom' }, ...botPorts)
              )
            )
          )
        })
      }

      const sfpNodes: HTMLElement[] = []
      for (let i = 1; i <= nSfp; i++) {
        sfpNodes.push(matrixOltPort(deps.mkEp(eq.id, 'OLT', `SFP+ ${i}`), `SFP+ ${i}`, 'sfp'))
      }
      const rj45Nodes: HTMLElement[] = []
      for (let i = 1; i <= nRj45; i++) {
        rj45Nodes.push(matrixOltPort(deps.mkEp(eq.id, 'OLT', `RJ45 ${i}`), `RJ45 ${i}`, 'rj45'))
      }
      if (hasMgmt) rj45Nodes.push(matrixOltPort(deps.mkEp(eq.id, 'OLT', 'RJ45 MGMT'), 'MGMT', 'rj45'))
      if (hasConsole) rj45Nodes.push(matrixOltPort(deps.mkEp(eq.id, 'OLT', 'RJ45 CONSOLE'), 'CONSOLE', 'rj45'))

      const ctrlCard = domEl(
        'div',
        { class: 'olt-ch-ctrl-card' },
        domEl('div', { class: 'olt-ch-ctrl-head' }, domEl('span', { text: 'UPLINK & CONTROL' })),
        domEl(
          'div',
          { class: 'olt-ch-ctrl-body' },
          sfpNodes.length
            ? domEl(
                'div',
                { class: 'olt-ctrl-grp' },
                domEl('span', { class: 'olt-ctrl-title', text: '10G Uplink (SFP+)' }),
                domEl('div', { class: 'olt-ch-ctrl-ports' }, ...sfpNodes)
              )
            : null,
          rj45Nodes.length
            ? domEl(
                'div',
                { class: 'olt-ctrl-grp' },
                domEl('span', { class: 'olt-ctrl-title', text: 'Datos & Gestión (RJ45)' }),
                domEl('div', { class: 'olt-ch-ctrl-ports' }, ...rj45Nodes)
              )
            : null
        )
      )
      portsContainer.append(
        domEl(
          'div',
          { class: 'olt-white-chassis' },
          domEl('div', { class: 'olt-ch-slots-col' }, ...slotCards),
          domEl('div', { class: 'olt-ch-ctrl-col' }, ctrlCard)
        )
      )
      subtitle = `${nPon} PON · ${nSfp} SFP+ uplink · ${nRj45} RJ45 datos${esMod ? ' · Modular' : ''}`
    } else if (eq.tipo === 'SWITCH') {
      const sf: HTMLElement[] = []
      const rj: HTMLElement[] = []
      for (let i = 1; i <= 4; i++) sf.push(matrixPort(deps.mkEp(eq.id, 'SWITCH', `SFP+ ${i}`), `SFP+ ${i}`))
      for (let i = 1; i <= 8; i++) rj.push(matrixPort(deps.mkEp(eq.id, 'SWITCH', `RJ45 ${i}`), `RJ45 ${i}`))
      portsContainer.append(
        domEl('div', { class: 'mx-face' }, domEl('h4', { text: 'SFP+ · 1–4' }), ...sf),
        domEl('div', { class: 'mx-face' }, domEl('h4', { text: 'RJ45 · 1–8' }), ...rj)
      )
      subtitle = '4 puertos SFP+ · 8 puertos RJ45'
    } else if (eq.tipo === 'SPLITTER') {
      portsContainer.append(matrixPort(deps.mkEp(eq.id, 'SPLITTER', 'IN'), 'ENTRADA · IN'))
      for (let i = 1; i <= deps.splitN(eq.id); i++) {
        portsContainer.append(matrixPort(deps.mkEp(eq.id, 'SPLITTER', `OUT ${i}`), `SALIDA · OUT ${i}`))
      }
      subtitle = `${String(eq.clase ?? '')} · 1:${String(eq.ratio ?? '')} · ${deps.splitLoss(eq.id).toFixed(1)} dB`
    }

    const total =
      portsContainer.querySelectorAll('.olt-ch-port').length ||
      portsContainer.querySelectorAll('.mx-port').length
    const connected = portsContainer.querySelectorAll('.is-linked').length

    return domEl(
      'section',
      {
        class: 'mx-accordion',
        id: `mxpanel-${id}`,
        attrs: { 'data-mx-linked': connected > 0 ? 'true' : 'false' },
      },
      matrixPanelHeader(
        id,
        eq.nombre,
        subtitle,
        eq.tipo,
        `${connected}/${total} conectados`,
        open,
        eqActionsNodes(eq),
        deps.eqTagsNodes(eq)
      ),
      domEl('div', { class: `mx-accordion-body ${open ? '' : 'collapsed'}` }, portsContainer)
    )
  }

  const renderTreeView = (): void => {
    const box = $('treeViewList')
    if (!box) return
    const prevActive = document.activeElement
    const keepSearchFocus = Boolean(prevActive && prevActive.id === 'matrixSearchInput')
    const selStart =
      keepSearchFocus && prevActive instanceof HTMLInputElement ? prevActive.selectionStart : null
    const selEnd =
      keepSearchFocus && prevActive instanceof HTMLInputElement ? prevActive.selectionEnd : null

    const matrixCab = deps.getMatrixCab()
    const cabinets = deps.getCabinets()
    const cables = deps.getCables()
    const connections = deps.getConnections()
    const openPanels = deps.getMatrixOpenPanels()
    const openCabs = deps.getMatrixOpenCabs()

    const visCables = cables.filter((k) => matrixCab === 'all' || k.cabId === matrixCab)
    if (!matrixCablesAutoOpened) {
      visCables.forEach((k) => openPanels.add(`cable-${String(k.id)}`))
      matrixCablesAutoOpened = true
    }

    const cablePanelNodes = visCables.map(matrixCableCard)

    const cabListNodes = cabinets.map((cab, ci) => {
      const eqs = deps.eqsOf(cab.id)
      const act = matrixCab === cab.id
      const u = deps.cabUsed(cab.id)
      const items = eqs.map((eq) => {
        const count = connections.filter(
          (c) => String(c.from.eqId) === String(eq.id) || String(c.to.eqId) === String(eq.id)
        ).length
        return domEl(
          'button',
          {
            class: 'mx-inventory-item',
            attrs: {
              'data-mx-linked': count > 0 ? 'true' : 'false',
              'data-v25e-click': 'focus-matrix-panel',
              'data-v25e-arg': String(eq.id),
            },
          },
          domEl('span', {
            class: 'mx-inv-type',
            style: `background:${TYPE_COLOR[eq.tipo] || '#475569'}`,
            text: eq.tipo,
          }),
          domEl('span', { class: 'mx-inv-name', text: eq.nombre }),
          domEl('span', { class: 'mx-inv-count', title: `${count} conexiones`, text: String(count) }),
          domEl('span', { class: 'mx-inv-arrow', text: '›' })
        )
      })
      return domEl(
        'div',
        { class: `mx-cab ${act ? 'active' : ''}`, style: `--cc:${CAB_COLORS[ci % CAB_COLORS.length]}` },
        domEl(
          'button',
          {
            class: 'mx-cab-h',
            title: 'Clic para ver solo este gabinete',
            attrs: { 'data-v25e-click': 'set-matrix-cab', 'data-v25e-arg': String(cab.id) },
          },
          domEl('b', { text: cab.nombre }),
          domEl(
            'small',
            null,
            `${cab.tipo} · `,
            domEl('span', { class: u > cab.u ? 'over' : '', text: `${u}/${cab.u}U` })
          ),
          domEl('span', { class: 'mx-inv-count', text: String(eqs.length) })
        ),
        ...(items.length ? items : [domEl('div', { class: 'mx-inv-footer', text: 'Sin equipos' })])
      )
    })

    const deviceCardNodes = (
      matrixCab === 'all' ? cabinets : cabinets.filter((c) => c.id === matrixCab)
    ).map((cab) => {
      const eqs = deps.eqsOf(cab.id)
      const u = deps.cabUsed(cab.id)
      const open = openCabs.has(cab.id)
      const over = u > cab.u
      const nLink = eqs.reduce(
        (n, e) =>
          n +
          connections.filter(
            (c) => String(c.from.eqId) === String(e.id) || String(c.to.eqId) === String(e.id)
          ).length,
        0
      )
      return domEl(
        'section',
        { class: `mx-cabsec ${open ? 'open' : ''}`, style: `--cc:${deps.cabColorOf(cab.id)}` },
        domEl(
          'button',
          {
            type: 'button',
            class: 'mx-cab-title',
            attrs: {
              'data-v25e-click': 'toggle-matrix-cab',
              'data-v25e-arg': String(cab.id),
              'aria-expanded': open ? 'true' : 'false',
            },
          },
          domEl('span', { class: 'car', text: open ? '▾' : '▸' }),
          domEl('b', { text: cab.nombre }),
          domEl(
            'small',
            null,
            `${cab.tipo} · `,
            domEl('span', {
              class: over ? 'over' : '',
              text: `${u}/${cab.u}U${over ? ` · ⚠ excede ${u - cab.u}U` : ''}`,
            })
          ),
          domEl('span', { class: 'sp' }),
          domEl('em', { text: `${eqs.length} equipo(s) · ${nLink} enlaces` })
        ),
        open
          ? domEl(
              'div',
              { class: 'mx-cabbody' },
              ...(eqs.length
                ? eqs.map(matrixEquipmentCard)
                : [domEl('div', { class: 'mx-empty', text: 'Gabinete vacío. Usa + EQUIPO para agregar uno.' })])
            )
          : null
      )
    })

    const tm = (d: Date) =>
      d.toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    const session = deps.getSession()
    const liveT = session?.trace
    const items: Array<{ ts: number; node: HTMLElement }> = []

    deps.getTraces().forEach((t) => {
      const live = liveT === t
      const nodes = deps.traceNodes(t)
      const dom = t.domain && DOMAIN[t.domain] ? DOMAIN[t.domain].label : ''
      const last = nodes[nodes.length - 1]
      const foot = live
        ? domEl('div', {
            class: 'tn-foot',
            text: session?.exit
              ? '▸ Sale a la calle: agrega puntos en la barra superior'
              : session?.final
                ? '▸ Puerto final alcanzado: pulsa FINALIZAR TRAZABILIDAD'
                : session?.cursor
                  ? `▸ Continúa desde ${deps.epLabel(session.cursor)}`
                  : '▸ Elige un punto libre (azul punteado)',
          })
        : last && last.power != null
          ? domEl(
              'div',
              { class: 'tn-foot end' },
              'Potencia al final: ',
              domEl('b', { text: last.copper ? 'ETH' : `${fmtDbm(last.power)} dBm` })
            )
          : null

      const btnLuzTrace =
        t.connIds && t.connIds.length
          ? domEl('button', {
              class: 'btn sm',
              title: 'Pasar luz por esta trazabilidad',
              style:
                'background:#f59e0b;color:#000;font-weight:800;font-size:9px;padding:2px 8px;margin-left:auto;border:1px solid #d97706;cursor:pointer',
              attrs: {
                'data-v25e-click': 'torch-lock-cid',
                'data-v25e-arg': String(t.connIds[0]),
                'data-v25e-stop': '1',
              },
              text: 'PASAR LUZ',
            })
          : null

      items.push({
        ts: live ? Infinity : t.updated.getTime(),
        node: domEl(
          'div',
          {
            class: `mx-trace-event add${live ? ' live' : ''}${deps.torchTrace(t) ? ' tlit' : ''}`,
          },
          domEl('div', { class: 'mx-trace-step' }, domEl('span', { text: String(t.id) }), domEl('i')),
          domEl(
            'div',
            { class: 'mx-trace-content' },
            domEl(
              'div',
              { class: 'mx-trace-event-head' },
              domEl(
                'b',
                null,
                domEl('span', {
                  class: `mx-trace-kind ${live ? 'live' : 'add'}`,
                  text: live ? 'EN CURSO' : 'CERRADA',
                }),
                dom ? domEl('span', { class: 'mx-trace-tag', text: dom }) : null
              ),
              btnLuzTrace,
              domEl('small', { text: tm(t.updated) })
            ),
            domEl('div', { class: 'tnl' }, ...deps.metroRowsNodes(t, live)),
            foot
          )
        ),
      })
    })

    deps
      .getTraceLog()
      .filter((e) => e.kind === 'del')
      .forEach((e) => {
        items.push({
          ts: e.ts.getTime(),
          node: domEl(
            'div',
            { class: 'mx-trace-event del' },
            domEl('div', { class: 'mx-trace-step' }, domEl('span', { text: '✕' }), domEl('i')),
            domEl(
              'div',
              { class: 'mx-trace-content' },
              domEl(
                'div',
                { class: 'mx-trace-event-head' },
                domEl('b', null, domEl('span', { class: 'mx-trace-kind del', text: 'DESCONECTADO' })),
                domEl('small', { text: tm(e.ts) })
              ),
              domEl('div', { class: 'mx-trace-endpoint' }, domEl('span', { class: 'mx-trace-dot' }), domEl('div', { text: e.from })),
              domEl('div', { class: 'mx-trace-linkline' }),
              domEl(
                'div',
                { class: 'mx-trace-endpoint' },
                domEl('span', { class: 'mx-trace-dot target' }),
                domEl('div', { text: e.to })
              )
            )
          ),
        })
      })

    items.sort((x, y) => y.ts - x.ts)

    const traceItemNodes = items.length
      ? items.map((x) => x.node)
      : [
          domEl(
            'div',
            { class: 'mx-trace-empty' },
            domEl('span', { class: 'mx-trace-empty-icon', text: '⇄' }),
            domEl('b', { text: 'Sin trazabilidades todavía' }),
            domEl('p', {
              text: 'Haz clic derecho en un origen (PON, SFP, RJ45 o hilo). La trazabilidad aparecerá aquí y crecerá con cada punto que agregues, hasta que pulses FINALIZAR.',
            })
          ),
        ]

    const tracePanel = domEl(
      'aside',
      { class: 'mx-trace-panel' },
      domEl(
        'div',
        { class: 'mx-trace-header' },
        domEl(
          'div',
          { class: 'mx-trace-title' },
          domEl('span', { class: 'mx-trace-live-dot' }),
          domEl('div', null, domEl('b', { text: 'HISTORIAL Y TRAZABILIDAD' }), domEl('small', { text: 'Se actualiza con cada conexión' }))
        ),
        domEl('span', { class: 'mx-trace-total', title: 'Trazabilidades', text: String(deps.getTraces().length) })
      ),
      domEl(
        'div',
        { class: 'mx-trace-legend' },
        domEl('span', null, domEl('i', { class: 'mx-legend-origin' }), 'Desde'),
        domEl('span', null, domEl('i', { class: 'mx-legend-dest' }), 'Hacia'),
        domEl('span', null, domEl('i', { style: 'background:#d97706' }), 'Calle'),
        domEl('span', null, domEl('i', { style: 'background:#dc2626' }), 'Desconectado')
      ),
      domEl('div', { class: 'mx-trace-list' }, ...traceItemNodes),
      domEl(
        'div',
        { class: 'mx-trace-footer' },
        domEl('span', { text: `${connections.length} enlaces activos` }),
        domEl('button', {
          class: 'mx-trace-clear',
          attrs: { 'data-v25e-click': 'clear-history' },
          text: 'Limpiar historial',
        })
      )
    )

    const searchInput = domEl('input', {
      id: 'matrixSearchInput',
      type: 'search',
      placeholder: 'Buscar cable, equipo o puerto…',
      value: matrixSearch,
      attrs: { 'data-v25e-input': 'filter-matrix-items' },
    })

    const toolbar = domEl(
      'div',
      { class: 'mx-toolbar' },
      domEl(
        'label',
        { class: 'mx-search' },
        domEl('span', { text: '⌕' }),
        searchInput,
        domEl('button', {
          type: 'button',
          title: 'Limpiar búsqueda',
          attrs: { 'data-v25e-click': 'clear-matrix-search' },
          text: '×',
        })
      ),
      domEl(
        'div',
        { class: 'mx-filter-group' },
        domEl('button', {
          class: matrixStatusFilter === 'all' ? 'active' : '',
          attrs: { 'data-mx-filter': 'all', 'data-v25e-click': 'set-matrix-status', 'data-v25e-arg': 'all' },
          text: 'Todos',
        }),
        domEl('button', {
          class: matrixStatusFilter === 'connected' ? 'active' : '',
          attrs: { 'data-mx-filter': 'connected', 'data-v25e-click': 'set-matrix-status', 'data-v25e-arg': 'connected' },
          text: 'Con enlaces',
        }),
        domEl('button', {
          class: matrixStatusFilter === 'free' ? 'active' : '',
          attrs: { 'data-mx-filter': 'free', 'data-v25e-click': 'set-matrix-status', 'data-v25e-arg': 'free' },
          text: 'Sin enlaces',
        })
      ),
      domEl(
        'div',
        { class: 'mx-bulk-actions' },
        domEl('button', { class: 'btn sm', attrs: { 'data-v25e-click': 'matrix-expand-all' }, text: 'Abrir todos' }),
        domEl('button', { class: 'btn sm', attrs: { 'data-v25e-click': 'matrix-collapse-all' }, text: 'Cerrar todos' })
      )
    )

    const workspace = domEl(
      'div',
      { class: 'mx-workspace' },
      domEl(
        'aside',
        { class: 'mx-inventory' },
        domEl(
          'div',
          { class: 'mx-inv-heading' },
          domEl(
            'div',
            null,
            domEl('b', { text: 'CABLES' }),
            domEl('small', {
              text: `${visCables.length} cable(s)${matrixCab !== 'all' ? ` · ${deps.cabNameOf(matrixCab)}` : ''}`,
            })
          ),
          domEl('button', { class: 'btn sm', attrs: { 'data-v25e-click': 'open-cable-modal' }, text: '+ CABLE' })
        ),
        ...(cablePanelNodes.length ? cablePanelNodes : [domEl('div', { class: 'mx-inv-footer', text: 'Este gabinete no tiene cables.' })]),
        domEl(
          'div',
          { class: 'mx-inv-heading rack-heading' },
          domEl('div', null, domEl('b', { text: 'GABINETES' }), domEl('small', { text: `${cabinets.length} · clic en uno para filtrar` })),
          domEl('button', { class: 'btn sm', attrs: { 'data-v25e-click': 'open-cab-modal' }, text: '+ GABINETE' })
        ),
        ...cabListNodes,
        domEl('div', { class: 'mx-inv-footer', text: 'Pulsa un equipo para abrir su panel en el área de trabajo.' })
      ),
      domEl('main', { class: 'mx-workarea' }, domEl('div', { class: 'mx-panels' }, ...deviceCardNodes)),
      tracePanel
    )

    box.replaceChildren(toolbar, workspace)
    if (keepSearchFocus && searchInput instanceof HTMLInputElement) {
      searchInput.focus()
      if (selStart != null && selEnd != null) {
        try {
          searchInput.setSelectionRange(selStart, selEnd)
        } catch {
          // ignore
        }
      }
    }
    applyMatrixFilters()
  }

  const matrixExpandAll = (): void => {
    deps.setMatrixOpenCabs(new Set(deps.getCabinets().map((c) => c.id)))
    deps.setMatrixOpenPanels(
      new Set([
        ...deps.getCables().map((k) => `cable-${String(k.id)}`),
        ...deps.getEquipmentData().map((e) => String(e.id)),
      ])
    )
    renderTreeView()
  }

  const matrixCollapseAll = (): void => {
    deps.getMatrixOpenPanels().clear()
    deps.getMatrixOpenCabs().clear()
    renderTreeView()
  }

  const toggleMatrixCab = (id: string): void => {
    const cabs = deps.getMatrixOpenCabs()
    if (cabs.has(id)) cabs.delete(id)
    else cabs.add(id)
    renderTreeView()
  }

  const matrixCancelSelection = (): void => {
    deps.clearSelection()
    deps.updateUI()
  }

  const setMatrixCab = (id: string): void => {
    deps.setMatrixCab(deps.getMatrixCab() === id ? 'all' : id)
    renderTreeView()
  }

  const toggleMatrixPanel = (id: string | number): void => {
    const key = String(id)
    const panels = deps.getMatrixOpenPanels()
    if (panels.has(key)) panels.delete(key)
    else panels.add(key)
    renderTreeView()
  }

  const focusMatrixPanel = (id: string | number): void => {
    const key = String(id)
    deps.getMatrixOpenPanels().add(key)
    const eq = deps.getEquipmentData().find((e) => String(e.id) === key)
    if (eq) {
      deps.getMatrixOpenCabs().add(eq.cabId)
      const curCab = deps.getMatrixCab()
      if (curCab !== 'all' && curCab !== eq.cabId) deps.setMatrixCab(eq.cabId)
    }
    renderTreeView()
    requestAnimationFrame(() => {
      const el = document.getElementById(`mxpanel-${key}`)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return {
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
  }
}
