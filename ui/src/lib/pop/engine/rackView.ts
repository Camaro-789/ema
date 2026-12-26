/**
 * rackView.ts
 * Vista de Rack del motor de Armario (POP v25):
 * panel izquierdo de cables, barra de gabinetes, chasis OLT/ODF/Switch/Splitter
 * y trazado SVG de cables en vista Rack.
 */
import { clearSvg, domEl, v25eSvgEl } from '../engineDom'
import {
  CAB_COLORS,
  PORT_BG,
  TYPE_COLOR,
  getOltSlots,
  repartoOdf,
  type OdfItemLike,
  type OltItemLike,
  type OltSlotDef,
} from '../enginePure'
import type { OpticalConnection, OpticalEndpoint } from './opticalModel'

export interface RackCabinetLike {
  id: string
  nombre: string
  tipo: string
  u: number
}

export interface RackCableLike {
  id: string | number
  nombre: string
  sub?: string
  hilos: number
  cabId: string
}

export interface RackEquipmentLike {
  id: string | number
  tipo: string
  nombre: string
  tamano: number
  cabId: string
  formato?: string
  marca?: string
  modelo?: string
  puertos?: number | string
  bandejas?: number | string
  puertos_bandeja?: number | string
  slots_detalle?: OltSlotDef[] | null
  propiedades?: (NonNullable<OltItemLike['propiedades']> & NonNullable<OdfItemLike['propiedades']>) | null
  sfp?: number
  rj45?: number
  mgmt?: boolean
  console?: boolean
  pon?: number
  faceBExpanded?: boolean
  [key: string]: unknown
}

export interface RackTorchLockLike {
  cableIds: Set<string>
  cabIds: Set<string>
}

export interface RackAnchorPoint {
  x: number
  y: number
  side: 'right' | 'top' | 'bottom'
  ep: OpticalEndpoint
}

export interface RackViewDeps {
  getById: (id: string) => HTMLElement | null
  getCabinets: () => RackCabinetLike[]
  getCables: () => RackCableLike[]
  getEquipmentData: () => RackEquipmentLike[]
  getConnections: () => OpticalConnection[]
  getCurrentCabId: () => string
  setCurrentCabId: (id: string) => void
  getCurrentCableId: () => string | number | null
  setCurrentCableId: (id: string | number | null) => void
  getCurrentView: () => string
  getTorchLock: () => RackTorchLockLike | null
  getBandejasCerradas: () => Set<string>
  cabById: (id: string) => RackCabinetLike | undefined
  cabNameOf: (id: string) => string
  cabUsed: (id: string) => number
  eqsOf: (cabId: string) => RackEquipmentLike[]
  eqOf: (ep: OpticalEndpoint) => RackEquipmentLike | undefined
  cableById: (id: string | number) => RackCableLike | undefined
  cableUsedCount: (k: RackCableLike) => number
  hiloInfo: (k: RackCableLike, idx: number) => { nombre: string; hex: string }
  hiloEp: (k: RackCableLike, idx: number) => OpticalEndpoint
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: Record<string, unknown>
  ) => OpticalEndpoint
  connOf: (ep: OpticalEndpoint) => OpticalConnection | null
  otherEnd: (ep: OpticalEndpoint) => OpticalEndpoint | null
  typeColor: (ep: OpticalEndpoint) => string
  odfPortColor: (id: string | number, n: number) => string | null
  epLabel: (ep: OpticalEndpoint) => string
  splitN: (id: string | number) => number
  selCls: (ep: OpticalEndpoint) => string
  lcStyle: (ep: OpticalEndpoint) => string
  eqBadgesNodes: (item: RackEquipmentLike) => Node[]
  lineR: (c: OpticalConnection) => number
  addConnGroup: (
    svg: Element,
    pts: Array<{ x: number; y: number }>,
    c: OpticalConnection,
    r: number,
    glow: string,
    epKey: string
  ) => void
  flushChips: (svg: Element) => void
  buildPulse: () => void
  updateUI: () => void
  redraw: () => void
}

export interface RackViewController {
  cableDestinations: (k: RackCableLike) => DocumentFragment
  hiloChip: (ep: OpticalEndpoint) => HTMLElement | null
  goCab: (id: string) => void
  renderCables: () => void
  selectCable: (id: string | number) => void
  selectCab: (id: string) => void
  renderCabBar: () => void
  rportEl: (ep: OpticalEndpoint) => HTMLElement
  renderRackView: () => void
  scrEls: () => HTMLElement[]
  railEl: (lbl: string, n: number) => HTMLElement
  eqBtnsEl: (item: RackEquipmentLike) => HTMLElement
  oltChassis: (item: RackEquipmentLike, lbl: string, tag: HTMLElement, over: boolean) => HTMLElement
  chassis: (item: RackEquipmentLike, lbl: string, over: boolean) => HTMLElement
  odfChassis: (item: RackEquipmentLike, lbl: string, tag: HTMLElement, over: boolean) => HTMLElement
  toggleODFFaceB: (id: string | number) => void
  rackAnchor: (ep: OpticalEndpoint) => RackAnchorPoint | null
  rackPoints: (A: RackAnchorPoint, B: RackAnchorPoint, i: number) => Array<{ x: number; y: number }>
  clearOverlay: () => void
  rackHas: (ep: OpticalEndpoint) => boolean
  drawRackCables: () => void
}

export function createRackViewController(deps: RackViewDeps): RackViewController {
  const $ = deps.getById

  const cableDestinations = (k: RackCableLike): DocumentFragment => {
    const frag = document.createDocumentFragment()
    const m = new Map<string, number>()
    deps.getConnections().forEach((c) => {
      const pairs: Array<[OpticalEndpoint, OpticalEndpoint]> = [
        [c.from, c.to],
        [c.to, c.from],
      ]
      pairs.forEach(([a, b]) => {
        if (a.type === 'CABLE' && String(a.eqId) === String(k.id) && b.type !== 'CABLE') {
          const e = deps.eqOf(b)
          if (!e) return
          const nm = e.cabId === k.cabId ? e.nombre : `${deps.cabNameOf(e.cabId)} › ${e.nombre}`
          m.set(nm, (m.get(nm) || 0) + 1)
        }
      })
    })
    ;[...m.entries()].forEach(([n, cnt]) => {
      const sp = document.createElement('span')
      sp.className = 'dchip'
      sp.textContent = `${n} × ${cnt}`
      frag.appendChild(sp)
    })
    return frag
  }

  const hiloChip = (ep: OpticalEndpoint): HTMLElement | null => {
    const c = deps.connOf(ep)
    if (!c) return null
    const peer = c.from.key === ep.key ? c.to : c.from
    if (peer.type === 'CABLE') return null
    const eq = deps.eqOf(peer)
    if (!eq) return null
    const own = deps.cableById(ep.eqId)
    const inter = Boolean(own && own.cabId !== eq.cabId)
    const port =
      peer.type === 'ODF'
        ? `P${String(peer.port)}${peer.face || ''}`
        : String(peer.port).replace(/\s+/g, '')
    const shortName = (n: string): string => {
      const m = /^gabinete\s*(\d+)$/i.exec(n)
      return m ? `Gab${m[1]}` : n
    }
    const txt = `${inter ? `↗ ${shortName(deps.cabNameOf(eq.cabId))} ➔ ` : '➔ '}${eq.nombre.replace(/\s*\(.*\)$/, '')}:${port}`
    const em = document.createElement('em')
    em.className = `hchip${inter ? ' x' : ''}`
    em.title = `${deps.cabNameOf(eq.cabId)} › ${eq.nombre} · ${String(peer.port)}`
    em.setAttribute('data-v25e-click', 'go-cab')
    em.setAttribute('data-v25e-arg', String(eq.cabId))
    em.setAttribute('data-v25e-stop', '1')
    em.textContent = txt
    return em
  }

  const goCab = (id: string): void => {
    deps.setCurrentCabId(id)
    deps.updateUI()
  }

  const renderCables = (): void => {
    const cab = deps.cabById(deps.getCurrentCabId())
    const list = $('cablesList')
    if (!cab || !list) return
    const prev = list.scrollTop
    const mine = deps.getCables().filter((c) => c.cabId === deps.getCurrentCabId())
    if (!mine.find((c) => c.id === deps.getCurrentCableId())) {
      deps.setCurrentCableId(mine[0] ? mine[0].id : null)
    }

    const cHead = $('cablesHead')
    if (cHead) {
      const headSpan = document.createElement('span')
      headSpan.textContent = `Cables · ${cab.nombre}`
      const headBtn = document.createElement('button')
      headBtn.className = 'btn sm'
      headBtn.setAttribute('data-v25e-click', 'open-cable-modal')
      headBtn.textContent = '+ CABLE'
      cHead.replaceChildren(headSpan, headBtn)
    }

    if (!mine.length) {
      const emptyCable = document.createElement('div')
      emptyCable.className = 'cable'
      const emptySmall = document.createElement('small')
      emptySmall.textContent =
        'Este gabinete no tiene cables de entrada. Crea uno con + CABLE, o mueve un equipo que esté conectado a un cable.'
      emptyCable.appendChild(emptySmall)
      list.replaceChildren(emptyCable)
      return
    }

    const curId = deps.getCurrentCableId()
    const cur = curId !== null ? deps.cableById(curId) : undefined
    if (!cur) return
    const torchLock = deps.getTorchLock()

    const ctabs = document.createElement('div')
    ctabs.className = 'ctabs'
    mine.forEach((c) => {
      const b = document.createElement('button')
      b.className = `ctab ${c.id === curId ? 'on' : ''}${torchLock && torchLock.cableIds.has(String(c.id)) ? ' tlit' : ''}`
      b.setAttribute('data-v25e-click', 'select-cable')
      b.setAttribute('data-v25e-arg', String(c.id))
      b.appendChild(document.createTextNode(c.nombre))
      const cnt = document.createElement('i')
      cnt.textContent = `${deps.cableUsedCount(c)}/${c.hilos}`
      b.appendChild(cnt)
      ctabs.appendChild(b)
    })

    const cableBox = document.createElement('div')
    cableBox.className = 'cable'
    const cbName = document.createElement('b')
    cbName.textContent = cur.nombre
    const cbSub = document.createElement('small')
    cbSub.textContent = `${cur.sub || 'Cable de entrada'} · ${cur.hilos} hilos`

    const cdest = document.createElement('div')
    cdest.className = 'cdest'
    const cdestLbl = document.createElement('small')
    cdestLbl.textContent = 'VA A:'
    cdest.appendChild(cdestLbl)
    const destinos = cableDestinations(cur)
    if (destinos.childNodes.length) {
      cdest.appendChild(destinos)
    } else {
      const em = document.createElement('em')
      em.textContent = 'sin conexiones todavía'
      cdest.appendChild(em)
    }

    const cact = document.createElement('div')
    cact.className = 'cact'
    ;(
      [
        ['move-cable', '⇄ MOVER'],
        ['delete-cable', '✕ ELIMINAR'],
      ] as const
    ).forEach(([accion, txt]) => {
      const b = document.createElement('button')
      b.setAttribute('data-v25e-click', accion)
      b.setAttribute('data-v25e-arg', String(cur.id))
      b.textContent = txt
      cact.appendChild(b)
    })

    const hilos = document.createElement('div')
    hilos.className = 'hilos'
    for (let i = 0; i < cur.hilos; i++) {
      const h = deps.hiloInfo(cur, i)
      const ep = deps.hiloEp(cur, i)
      const row = document.createElement('div')
      row.className = `hl ${deps.selCls(ep)}`
      row.setAttribute('data-ep', ep.key)
      row.setAttribute('data-ctx', 'rack')
      row.style.cssText = deps.lcStyle(ep)
      const sw = document.createElement('span')
      sw.className = 'sw'
      sw.style.background = h.hex
      const hlt = document.createElement('span')
      hlt.className = 'hlt'
      const hltTxt = document.createElement('span')
      hltTxt.textContent = `Hilo ${i + 1} · ${h.nombre}`
      hlt.appendChild(hltTxt)
      const chip = hiloChip(ep)
      if (chip) hlt.appendChild(chip)
      const pp = document.createElement('span')
      pp.className = 'pp'
      row.append(sw, hlt, pp)
      hilos.appendChild(row)
    }

    cableBox.append(cbName, cbSub, cdest, cact, hilos)
    list.replaceChildren(ctabs, cableBox)
    list.scrollTop = prev
  }

  const selectCable = (id: string | number): void => {
    deps.setCurrentCableId(id)
    renderCables()
    deps.redraw()
  }

  const selectCab = (id: string): void => {
    deps.setCurrentCabId(id)
    deps.updateUI()
  }

  const renderCabBar = (): void => {
    const cabBar = $('cabBar')
    if (!cabBar) return
    const cabTabs = document.createElement('div')
    cabTabs.className = 'cabtabs'
    const torchLock = deps.getTorchLock()
    const currentCabId = deps.getCurrentCabId()

    deps.getCabinets().forEach((c, i) => {
      const u = deps.cabUsed(c.id)
      const btn = document.createElement('button')
      btn.className = `cabtab ${c.id === currentCabId ? 'on' : ''}${torchLock && torchLock.cabIds.has(c.id) ? ' tlit' : ''}`
      btn.style.setProperty('--cc', CAB_COLORS[i % CAB_COLORS.length])
      btn.setAttribute('data-v25e-click', 'select-cab')
      btn.setAttribute('data-v25e-arg', String(c.id))
      const b = document.createElement('b')
      b.textContent = c.nombre
      const it = document.createElement('i')
      it.className = u > c.u ? 'over' : ''
      it.textContent = `${u}/${c.u}U`
      btn.append(b, it)
      cabTabs.appendChild(btn)
    })

    const cabAct = document.createElement('div')
    cabAct.className = 'cabact'
    ;(
      [
        ['btn sm dark', 'open-cab-modal', '+ GABINETE'],
        ['btn sm', 'edit-current-cab', 'EDITAR'],
        ['btn sm red', 'delete-current-cab', 'ELIMINAR'],
      ] as const
    ).forEach(([cls, act, txt]) => {
      const b = document.createElement('button')
      b.className = cls
      b.setAttribute('data-v25e-click', act)
      b.textContent = txt
      cabAct.appendChild(b)
    })

    cabBar.replaceChildren(cabTabs, cabAct)
  }

  const rportEl = (ep: OpticalEndpoint): HTMLElement =>
    domEl('span', {
      class: `pt ${deps.selCls(ep)}`,
      title: String(ep.port),
      style: `--pb:${PORT_BG[ep.type] || ''};${deps.lcStyle(ep)}`,
      attrs: { 'data-ep': ep.key, 'data-ctx': 'rack' },
    })

  const scrEls = (): HTMLElement[] =>
    ['tl', 'tr', 'bl', 'br'].map((pos) => domEl('span', { class: `scr ${pos}` }))

  const railEl = (lbl: string, n: number): HTMLElement => {
    const holes: HTMLElement[] = []
    const total = Math.max(1, n) * 2
    for (let i = 0; i < total; i++) holes.push(domEl('i'))
    return domEl(
      'div',
      { class: 'rail' },
      domEl('span', { class: 'u', text: lbl }),
      domEl('div', { class: 'hs' }, ...holes)
    )
  }

  const eqBtnsEl = (item: RackEquipmentLike): HTMLElement => {
    const id = String(item.id)
    return domEl(
      'span',
      { class: 'eqact' },
      domEl('button', {
        title: 'Mover a otro gabinete',
        attrs: { 'data-v25e-click': 'move-equipment', 'data-v25e-arg': id },
        text: '⇄',
      }),
      domEl('button', {
        title: 'Eliminar equipo',
        attrs: { 'data-v25e-click': 'delete-equipment', 'data-v25e-arg': id },
        text: '✕',
      })
    )
  }

  const oltChassis = (
    item: RackEquipmentLike,
    lbl: string,
    tag: HTMLElement,
    over: boolean
  ): HTMLElement => {
    const H = `min-height:${item.tamano * 44}px`
    const handle = () => domEl('div', { class: 'handle' })
    const esModular =
      item.formato === 'modular' ||
      Boolean(item.slots_detalle && item.slots_detalle.length > 1) ||
      item.tamano > 1
    const nSfp = Number.isFinite(Number(item.sfp)) ? Number(item.sfp) : 2
    const nRj45 = Number.isFinite(Number(item.rj45)) ? Number(item.rj45) : 0
    const hasMgmt = item.mgmt !== false
    const hasConsole = item.console !== false

    const upNodes: HTMLElement[] = []
    for (let i = 1; i <= nSfp; i++) {
      upNodes.push(
        domEl('span', { class: 'portnum' }, String(i), rportEl(deps.mkEp(item.id, 'OLT', `SFP+ ${i}`)))
      )
    }
    for (let i = 1; i <= nRj45; i++) {
      upNodes.push(
        domEl('span', { class: 'portnum' }, String(i), rportEl(deps.mkEp(item.id, 'OLT', `RJ45 ${i}`)))
      )
    }
    if (hasMgmt) {
      upNodes.push(
        domEl(
          'span',
          { class: 'portnum', style: 'color:#38bdf8' },
          'M',
          rportEl(deps.mkEp(item.id, 'OLT', 'RJ45 MGMT'))
        )
      )
    }
    if (hasConsole) {
      upNodes.push(
        domEl(
          'span',
          { class: 'portnum', style: 'color:#94a3b8' },
          'C',
          rportEl(deps.mkEp(item.id, 'OLT', 'RJ45 CONSOLE'))
        )
      )
    }
    const upSection = domEl('div', { class: 'pgrp' }, domEl('span', { text: 'UPLINK / CTRL' }), ...upNodes)

    if (!esModular) {
      const nPon = Math.max(1, Number(item.pon) || 8)
      const ponNodes: HTMLElement[] = []
      for (let i = 1; i <= nPon; i++) ponNodes.push(rportEl(deps.mkEp(item.id, 'OLT', `PON ${i}`)))
      const ponGroup = domEl('div', { class: 'pgrp' }, domEl('span', { text: `PON (${nPon})` }), ...ponNodes)
      return domEl(
        'div',
        { class: `eqp${over ? ' over' : ''}`, style: H },
        railEl(lbl, item.tamano),
        domEl(
          'div',
          { class: 'fp' },
          ...scrEls(),
          domEl(
            'div',
            { class: 'eb' },
            domEl(
              'div',
              { style: 'display:flex;align-items:center' },
              handle(),
              tag,
              domEl('span', { class: 'ename', text: item.nombre }),
              ...deps.eqBadgesNodes(item),
              eqBtnsEl(item)
            ),
            domEl('div', { class: 'well' }, ponGroup, upSection)
          )
        ),
        railEl('', item.tamano)
      )
    }

    const slots = getOltSlots(item)
    const trayNodes: HTMLElement[] = []
    let ponGlobal = 1
    slots.forEach((s, idx) => {
      const sNum = s.slot !== undefined ? s.slot : idx + 1
      const sName = s.tarjeta || (s.puertos === 0 ? 'Vacío' : `Tarjeta ${sNum}`)
      const sPuertos = Number(s.puertos) || 0
      let slotPortsNode: HTMLElement
      if (sPuertos > 0) {
        const topRow: HTMLElement[] = []
        const botRow: HTMLElement[] = []
        for (let p = 1; p <= sPuertos; p++) {
          const ep = deps.mkEp(item.id, 'OLT', `PON ${ponGlobal}`)
          const portItem = domEl(
            'span',
            { class: 'portnum', style: 'min-width:24px' },
            domEl('span', { class: 'olt-bay-num', text: String(p) }),
            rportEl(ep)
          )
          if (p % 2 !== 0) topRow.push(portItem)
          else botRow.push(portItem)
          ponGlobal++
        }
        slotPortsNode = domEl(
          'div',
          {
            class: 'olt-bay-rows',
            style: 'background:#ffffff; border:1px solid #cbd5e1; padding:4px 8px; border-radius:4px;',
          },
          domEl('div', { class: 'olt-bay-row top', style: 'display:flex; gap:6px; align-items:center;' }, ...topRow),
          domEl(
            'div',
            { class: 'olt-bay-row bottom', style: 'display:flex; gap:6px; align-items:center; margin-top:2px;' },
            ...botRow
          )
        )
      } else {
        slotPortsNode = domEl('span', {
          class: 'olt-slot-empty',
          style: 'color:#64748b; font-size:10px; font-style:italic;',
          text: 'Slot libre / sin tarjeta',
        })
      }

      const editBtn = domEl('button', {
        class: 'olt-slot-edit',
        title: `Editar propiedades del Slot ${sNum}`,
        attrs: {
          'data-v25e-click': 'edit-olt-slot',
          'data-v25e-arg': String(item.id),
          'data-v25e-arg2': String(idx),
        },
        text: '✎',
      })

      trayNodes.push(
        domEl(
          'div',
          {
            class: 'olt-slot-tray',
            style:
              'background:#f8fafc; border:1px solid #cbd5e1; border-radius:4px; padding:6px 10px; margin-bottom:6px; display:flex; align-items:center; gap:12px;',
          },
          domEl(
            'div',
            {
              class: 'olt-slot-h',
              style: 'font:700 10.5px/1 var(--mono, monospace); color:#0369a1; min-width:130px;',
            },
            domEl('span', { text: `SLOT ${sNum} · ${sName}` }),
            ' ',
            editBtn
          ),
          domEl(
            'div',
            { class: 'olt-slot-ports', style: 'display:flex; align-items:center; flex:1; overflow-x:auto;' },
            slotPortsNode
          )
        )
      )
    })

    const cableManagerNode = domEl(
      'div',
      {
        class: 'olt-wire-guide',
        style:
          'width:72px; background:#1e293b; border-left:2px solid #334155; border-radius:0 4px 4px 0; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:4px; flex-shrink:0;',
      },
      domEl('span', {
        style:
          'font:700 7.5px var(--mono, monospace); color:#94a3b8; text-transform:uppercase; letter-spacing:0.05em; text-align:center; margin-bottom:4px;',
        text: 'PASAHILOS',
      }),
      domEl(
        'div',
        { style: 'display:flex; flex-direction:column; gap:4px; align-items:center; width:100%;' },
        domEl('div', { style: 'width:80%; height:3px; background:#475569; border-radius:2px;' }),
        domEl('div', { style: 'width:80%; height:3px; background:#475569; border-radius:2px;' }),
        domEl('div', { style: 'width:80%; height:3px; background:#475569; border-radius:2px;' }),
        domEl('div', { style: 'width:80%; height:3px; background:#475569; border-radius:2px;' })
      )
    )

    return domEl(
      'div',
      { class: `eqp${over ? ' over' : ''}`, style: H },
      railEl(lbl, item.tamano),
      domEl(
        'div',
        { class: 'fp', style: 'display:flex; flex-direction:column;' },
        ...scrEls(),
        domEl(
          'div',
          { class: 'eb', style: 'padding-bottom:4px; border-bottom:1px solid #cbd5e1;' },
          domEl(
            'div',
            { style: 'display:flex; align-items:center;' },
            handle(),
            tag,
            domEl('span', { class: 'ename', text: item.nombre }),
            ...deps.eqBadgesNodes(item),
            eqBtnsEl(item)
          ),
          domEl('div', { class: 'well' }, upSection)
        ),
        domEl(
          'div',
          {
            class: 'olt-slots-chassis',
            style:
              'display:flex; background:#ffffff; border:1px solid #cbd5e1; margin:4px 26px 8px; border-radius:4px; overflow:hidden; flex:1;',
          },
          domEl(
            'div',
            { style: 'flex:1; padding:8px; display:flex; flex-direction:column; gap:6px; overflow-x:auto;' },
            ...trayNodes
          ),
          cableManagerNode
        )
      ),
      railEl('', item.tamano)
    )
  }

  const odfChassis = (
    item: RackEquipmentLike,
    lbl: string,
    tag: HTMLElement,
    over: boolean
  ): HTMLElement => {
    const rep = repartoOdf(item)
    const nU = Math.max(1, Number(item.tamano) || 1)
    const colsB: HTMLElement[] = []
    const strip: HTMLElement[] = []
    let fused = 0
    let hechos = 0
    const bandejasCerradas = deps.getBandejasCerradas()

    for (let t = 1; t <= rep.n; t++) {
      const desde = hechos + 1
      const cerrada = bandejasCerradas.has(`${String(item.id)}:${t}`)
      const cT: HTMLElement[] = []
      const sT: HTMLElement[] = []

      for (let k = 0; k < rep.por && hechos < rep.total; k++) {
        const n = ++hechos
        const eB = deps.mkEp(item.id, 'ODF', n, 'B', { name: item.nombre })
        const eA = deps.mkEp(item.id, 'ODF', n, 'A', { name: item.nombre })
        const o = deps.otherEnd(eB)
        const d = deps.otherEnd(eA)
        if (o && d) fused++
        const lc = deps.odfPortColor(item.id, n)

        const oEq = o ? deps.eqOf(o) : undefined
        const oCab = o ? deps.cableById(o.eqId) : undefined
        const cbNodes = o
          ? [
              domEl('div', { class: 'dot', style: `background:${deps.typeColor(o)}` }),
              domEl('span', {
                text: oEq ? oEq.nombre.split(' ')[0] : oCab ? oCab.nombre : 'Cable',
              }),
              domEl('span', { class: 'm', text: String(o.port).replace('Hilo ', 'H') }),
            ]
          : [domEl('span', { text: 'LIBRE' })]

        const dEq = d ? deps.eqOf(d) : undefined
        const caNodes = d
          ? [
              domEl('span', { text: `P${n}` }),
              domEl('span', { class: 'm', text: dEq ? dEq.nombre.split(' ')[0] : '' }),
              domEl('span', { class: 'm', text: String(d.port) }),
            ]
          : [domEl('span', { text: `P${n}` }), domEl('span', { class: 'm', text: '—' })]

        cT.push(
          domEl(
            'div',
            { class: 'col' },
            domEl(
              'div',
              {
                class: `cell ${o ? '' : 'free2'} ${deps.selCls(eB)}`,
                attrs: { 'data-ep': eB.key, 'data-ctx': 'rack' },
              },
              ...cbNodes
            ),
            domEl(
              'div',
              { class: 'splice' },
              domEl('i', { class: o || d ? 'on' : '', style: lc ? `--lc:${lc}` : '' })
            ),
            domEl(
              'div',
              {
                class: `cell ${deps.selCls(eA)}`,
                style: d ? '' : 'color:#999',
                attrs: { 'data-ep': eA.key, 'data-ctx': 'rack' },
              },
              ...caNodes
            )
          )
        )

        sT.push(
          domEl(
            'div',
            { class: 'pn' },
            domEl('span', {
              class: `pt ${deps.selCls(eA)}`,
              style: `--pb:${PORT_BG.ODF};${deps.lcStyle(eA)}`,
              attrs: { 'data-ep': eA.key, 'data-ctx': 'rack' },
            }),
            domEl('span', { class: 'n', text: String(n) })
          )
        )
      }

      if (!cT.length) break
      const trayAttrs = {
        'data-v25e-click': 'toggle-odf-tray',
        'data-v25e-arg': String(item.id),
        'data-v25e-arg2': String(t),
        'data-v25e-stop': '1',
      }
      colsB.push(
        domEl(
          'div',
          { class: 'odf-tray' },
          domEl('div', {
            class: 'odf-tray-h',
            style: 'cursor:pointer',
            attrs: trayAttrs,
            text: `${cerrada ? '▸' : '▾'} B${t} · P${desde}-P${hechos}`,
          }),
          ...(cerrada ? [] : [domEl('div', { class: 'grid16' }, ...cT)])
        )
      )
      strip.push(
        domEl(
          'div',
          { class: 'odf-tr' },
          domEl('span', {
            class: 'lb',
            style: 'cursor:pointer',
            attrs: trayAttrs,
            text: `${cerrada ? '▸' : '▾'} B${t}`,
          }),
          ...(cerrada ? [] : sT)
        )
      )
    }

    const ex = Boolean(item.faceBExpanded)
    return domEl(
      'div',
      { class: `eqp${over ? ' over' : ''}`, style: `min-height:${nU * 44}px` },
      railEl(lbl, nU),
      domEl(
        'div',
        { class: 'fp' },
        ...scrEls(),
        domEl(
          'div',
          { class: 'odf-h' },
          tag,
          domEl('span', { class: 'ename', text: item.nombre }),
          ...deps.eqBadgesNodes(item),
          eqBtnsEl(item),
          domEl('span', {
            class: 'cnt',
            text: `${fused}/${rep.total} ENLAZADOS · ${rep.total * 2} PUNTOS · ${rep.n}×${rep.por} · ${nU}U${ex ? ' · ▲ CARA B (cables) · ▼ CARA A (equipos)' : ''}`,
          }),
          domEl('span', { class: 'sp' }),
          domEl('button', {
            class: 'btn sm',
            attrs: { 'data-v25e-click': 'toggle-odf-face-b', 'data-v25e-arg': String(item.id) },
            text: ex ? 'OCULTAR CARA B' : 'VER CARA B (CABLES)',
          })
        ),
        ex
          ? domEl('div', { class: 'odfx' }, ...colsB)
          : domEl('div', { class: 'odf-strip' }, domEl('span', { class: 'lb', text: 'CARA A' }), ...strip)
      ),
      railEl('', nU)
    )
  }

  const chassis = (item: RackEquipmentLike, lbl: string, over: boolean): HTMLElement => {
    const H = `min-height:${item.tamano * 44}px`
    const tag = domEl('span', {
      class: 'tag',
      style: `background:${TYPE_COLOR[item.tipo] || '#666'}`,
      text: item.tipo,
    })
    if (item.tipo === 'ODF') return odfChassis(item, lbl, tag, over)
    if (item.tipo === 'OLT') return oltChassis(item, lbl, tag, over)

    let portsNodes: HTMLElement[]
    if (item.tipo === 'SWITCH') {
      const sf: HTMLElement[] = []
      const rj: HTMLElement[] = []
      for (let i = 1; i <= 4; i++) {
        sf.push(
          domEl('span', { class: 'portnum' }, String(i), rportEl(deps.mkEp(item.id, 'SWITCH', `SFP+ ${i}`)))
        )
      }
      for (let i = 1; i <= 8; i++) {
        rj.push(
          domEl('span', { class: 'portnum' }, String(i), rportEl(deps.mkEp(item.id, 'SWITCH', `RJ45 ${i}`)))
        )
      }
      portsNodes = [
        domEl('div', { class: 'pgrp' }, domEl('span', { text: 'SFP+' }), ...sf),
        domEl('div', { class: 'pgrp' }, domEl('span', { text: 'RJ45' }), ...rj),
      ]
    } else {
      const outs: HTMLElement[] = []
      for (let i = 1; i <= deps.splitN(item.id); i++) {
        outs.push(rportEl(deps.mkEp(item.id, 'SPLITTER', `OUT ${i}`)))
      }
      portsNodes = [
        domEl('div', { class: 'pgrp' }, domEl('span', { text: 'IN' }), rportEl(deps.mkEp(item.id, 'SPLITTER', 'IN'))),
        domEl('div', { class: 'pgrp' }, domEl('span', { text: 'OUT' }), ...outs),
      ]
    }

    return domEl(
      'div',
      { class: `eqp${over ? ' over' : ''}`, style: H },
      railEl(lbl, item.tamano),
      domEl(
        'div',
        { class: 'fp' },
        ...scrEls(),
        domEl(
          'div',
          { class: 'eb' },
          domEl(
            'div',
            { style: 'display:flex;align-items:center' },
            tag,
            domEl('span', { class: 'ename', text: item.nombre }),
            ...deps.eqBadgesNodes(item),
            eqBtnsEl(item)
          ),
          domEl('div', { class: 'well' }, ...portsNodes)
        )
      ),
      railEl('', item.tamano)
    )
  }

  const renderRackView = (): void => {
    const cab = deps.cabById(deps.getCurrentCabId()) || deps.getCabinets()[0]
    if (!cab) return
    let used = 0
    const nodes: HTMLElement[] = []
    deps.eqsOf(cab.id).forEach((item) => {
      const top = cab.u - used
      const lo = top - item.tamano + 1
      const over = lo < 1
      const lbl = over ? 'EXCEDE' : item.tamano > 1 ? `${top}–${lo}U` : `${top}U`
      used += item.tamano
      nodes.push(chassis(item, lbl, over))
    })
    if (used < cab.u) nodes.push(domEl('div', { class: 'free', text: `${cab.u - used}U LIBRES` }))
    $('rackUnitsList')?.replaceChildren(...nodes)

    const rh = $('rackHead')
    if (rh) {
      const rb = document.createElement('b')
      const led = document.createElement('span')
      led.className = 'led'
      rb.append(led, document.createTextNode(`${cab.nombre} · ${cab.tipo} · ${cab.u}U`))
      const rs = document.createElement('small')
      if (used > cab.u) rs.style.cssText = 'color:#dc2626;font-weight:800'
      rs.textContent = `${used}/${cab.u}U en uso${used > cab.u ? ` · ⚠ excede ${used - cab.u}U` : ''}`
      rh.replaceChildren(rb, rs)
    }
  }

  const toggleODFFaceB = (id: string | number): void => {
    const e = deps.getEquipmentData().find((x) => x.id === id)
    if (e) {
      e.faceBExpanded = !e.faceBExpanded
      deps.updateUI()
    }
  }

  const rackAnchor = (ep: OpticalEndpoint): RackAnchorPoint | null => {
    const el = document.querySelector(`[data-ctx="rack"][data-ep="${ep.key}"]`)
    if (!el) return null
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) return null
    const side: 'right' | 'top' | 'bottom' =
      ep.type === 'CABLE' ? 'right' : ep.type === 'ODF' ? (ep.face === 'B' ? 'top' : 'bottom') : 'right'
    const boxEl = ep.type === 'CABLE' ? $('cablesList') : $('stage')
    if (!boxEl) return null
    const box = boxEl.getBoundingClientRect()
    const cy = r.top + r.height / 2
    if (cy < box.top || cy > box.bottom) return null
    return {
      x: side === 'right' ? r.right : r.left + r.width / 2,
      y: side === 'right' ? cy : side === 'top' ? r.top : r.bottom,
      side,
      ep,
    }
  }

  const rackPoints = (
    A: RackAnchorPoint,
    B: RackAnchorPoint,
    i: number
  ): Array<{ x: number; y: number }> => {
    const rackArea = $('rackArea')
    const leftPanel = $('leftPanel')
    if (!rackArea || !leftPanel) return [A, B]
    const R = rackArea.getBoundingClientRect()
    const L = leftPanel.getBoundingClientRect()
    const lx = (e: RackAnchorPoint) =>
      e.ep.type === 'CABLE' ? L.right + 4 + (i % 6) * 4 : R.right + 10 + (i % 8) * 6
    const ly = (e: RackAnchorPoint) => {
      const k = ((Number(e.ep.port) || 1) - 1) % 8
      return e.side === 'top' ? e.y - 6 - k * 3 : e.y + 6 + k * 3
    }
    if (A.side === 'right' && B.side === 'right') {
      const X = Math.max(lx(A), lx(B))
      return [A, { x: X, y: A.y }, { x: X, y: B.y }, B]
    }
    if (A.side === 'right' || B.side === 'right') {
      const v = A.side === 'right' ? A : B
      const h = v === A ? B : A
      const X = lx(v)
      const Y = ly(h)
      return [v, { x: X, y: v.y }, { x: X, y: Y }, { x: h.x, y: Y }, h]
    }
    if (A.side === B.side) {
      const Y = A.side === 'top' ? Math.min(ly(A), ly(B)) : Math.max(ly(A), ly(B))
      return [A, { x: A.x, y: Y }, { x: B.x, y: Y }, B]
    }
    const X = R.right + 10 + (i % 8) * 6
    return [A, { x: A.x, y: ly(A) }, { x: X, y: ly(A) }, { x: X, y: ly(B) }, { x: B.x, y: ly(B) }, B]
  }

  const clearOverlay = (): void => {
    clearSvg($('cablesOverlay'))
  }

  const rackHas = (ep: OpticalEndpoint): boolean =>
    Boolean(document.querySelector(`#rackUnitsList [data-ep="${ep.key}"],#cablesList [data-ep="${ep.key}"]`))

  const drawRackCables = (): void => {
    clearOverlay()
    if (deps.getCurrentView() !== 'rack') return
    const svg = $('cablesOverlay')
    const rackArea = $('rackArea')
    if (!svg || !rackArea) return
    const R = rackArea.getBoundingClientRect()

    deps.getConnections().forEach((c, i) => {
      const A = rackAnchor(c.from)
      const B = rackAnchor(c.to)
      if (A && B) {
        const rp = rackPoints(A, B, i)
        deps.addConnGroup(svg, rp, c, deps.lineR(c), 'glow', (rp[0] === A ? A : B).ep.key)
        return
      }
      const vis = A || B
      if (!vis) return
      const other = A ? c.to : c.from
      if (rackHas(other)) return

      const X = R.right + 10 + (i % 8) * 6
      let pts: Array<{ x: number; y: number }>
      if (vis.ep.type === 'CABLE') {
        pts = [vis, { x: vis.x + 30, y: vis.y }]
      } else if (vis.side === 'right') {
        pts = [vis, { x: X, y: vis.y }, { x: X + 34, y: vis.y }]
      } else {
        const k = ((Number(vis.ep.port) || 1) - 1) % 8
        const Y = vis.side === 'top' ? vis.y - 6 - k * 3 : vis.y + 6 + k * 3
        pts = [vis, { x: vis.x, y: Y }, { x: X, y: Y }, { x: X + 34, y: Y }]
      }
      deps.addConnGroup(svg, pts, c, deps.lineR(c), 'glow', vis.ep.key)

      const e = pts[pts.length - 1]
      const raw = (other.type === 'CABLE' ? '◀ ' : '→ ') + deps.epLabel(other)
      const txt = raw.length > 34 ? `${raw.slice(0, 33)}…` : raw
      const w = txt.length * 5.3 + 14
      const g = v25eSvgEl('g', { class: 'xtag' })
      if (other.type === 'CABLE') {
        g.setAttribute('data-cable', String(other.eqId))
      } else {
        const eq = deps.eqOf(other)
        if (eq) g.setAttribute('data-cab', String(eq.cabId))
      }
      const dy = vis.ep.type === 'CABLE' ? 13 : 0
      g.appendChild(v25eSvgEl('rect', { x: e.x + 4, y: e.y - 8 + dy, width: w, height: 16 }))
      const t = v25eSvgEl('text', { x: e.x + 10, y: e.y + 3.6 + dy })
      t.textContent = txt
      g.appendChild(t)
      svg.appendChild(g)
    })

    deps.flushChips(svg)
    deps.buildPulse()
  }

  return {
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
  }
}
