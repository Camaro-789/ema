/**
 * uiCleanup.ts
 * Limpieza de barra superior / paneles redundantes del Armario (POP v25)
 * y agrupación visual por buffers TIA/EIA-598-A en el panel izquierdo de Rack.
 */
import { EIA598_BUFFERS } from '../engineAdapterPure'

export interface RackBufferCableLike {
  id: string | number
  hilos: number
}

export interface RackBufferEndpointLike {
  key: string
}

export interface RackBufferHiloInfo {
  nombre: string
  hex: string
}

export interface RackBuffersRenderDeps {
  getCurrentCable: () => RackBufferCableLike | null | undefined
  getRackClosedBuffers: () => Set<string>
  hiloInfo: (cable: RackBufferCableLike, index: number) => RackBufferHiloInfo
  hiloEp: (cable: RackBufferCableLike, index: number) => RackBufferEndpointLike
  selCls?: (ep: RackBufferEndpointLike) => string
  lcStyle?: (ep: RackBufferEndpointLike) => string
  hiloChip?: (ep: RackBufferEndpointLike) => Node | null
  applySessionMarks?: () => void
  redraw?: () => void
}

export function moverBotonGabinete(): void {
  const topBar = document.querySelector<HTMLElement>('.top')
  if (!topBar) return

  const prev = document.getElementById('btnGabineteTop')
  if (prev) prev.remove()

  const cabBar = document.getElementById('cabBar')
  if (!cabBar) return

  const cabActDiv = cabBar.querySelector<HTMLElement>('.cabact')
  if (!cabActDiv) return

  const gabBtn = cabActDiv.querySelector<HTMLElement>('.btn.sm.dark')
  if (!gabBtn || !gabBtn.textContent?.includes('GABINETE')) return

  const clone = gabBtn.cloneNode(true)
  if (clone instanceof HTMLElement) {
    clone.id = 'btnGabineteTop'
    clone.className = 'btn sm'
    clone.style.cssText = 'margin:7px 4px;'
    const spacer = topBar.querySelector('.spacer')
    if (spacer) {
      topBar.insertBefore(clone, spacer)
    }
  }
  cabActDiv.style.display = 'none'
}

export function ocultarCabBarRedundante(cabinetsCount: number): void {
  const cabBar = document.getElementById('cabBar')
  if (!cabBar) return
  if (cabinetsCount <= 1) {
    const cabtabs = cabBar.querySelector<HTMLElement>('.cabtabs')
    if (cabtabs) cabtabs.style.display = 'none'
  }
}

export function arreglarBotonGuardar(): void {
  const topBar = document.querySelector<HTMLElement>('.top')
  if (!topBar) return

  const allBtns = topBar.querySelectorAll('#btnGuardarMapOlt')
  if (allBtns.length > 1) {
    for (let i = 1; i < allBtns.length; i++) allBtns[i].remove()
  }

  const saveBtn = document.getElementById('btnGuardarMapOlt')
  const addEqBtn = topBar.querySelector<HTMLElement>(
    '.btn.dark:not(#btnGuardarMapOlt):not(#btnGabineteTop)'
  )
  if (saveBtn && addEqBtn) {
    saveBtn.style.marginRight = '4px'
    addEqBtn.style.marginLeft = '4px'
  }
}

export function ocultarTextoAyuda(): void {
  const leftPanel = document.getElementById('leftPanel')
  if (!leftPanel) return
  const helpDiv = leftPanel.querySelector<HTMLElement>('.help')
  if (helpDiv) helpDiv.style.display = 'none'
}

export function ocultarDynCabs(): void {
  const dynCabs = document.getElementById('dynCabs')
  if (dynCabs) dynCabs.style.display = 'none'

  const dbar = document.querySelector<HTMLElement>('.dbar')
  if (dbar) {
    const instrSpan = dbar.querySelector<HTMLElement>('span:first-child')
    if (instrSpan && instrSpan.textContent?.includes('Arrastra de un puerto')) {
      instrSpan.style.display = 'none'
    }
  }
}

export function aplicarLimpiezaUI(cabinetsCount: number): void {
  const topBar = document.querySelector<HTMLElement>('.top')
  if (!topBar) return

  const eqcLabel = topBar.querySelector<HTMLElement>('.eqc')
  if (eqcLabel) eqcLabel.style.display = 'none'

  moverBotonGabinete()
  ocultarCabBarRedundante(cabinetsCount)
  arreglarBotonGuardar()
  ocultarTextoAyuda()
  ocultarDynCabs()
}

export function aplicarBuffersRackCables(deps: RackBuffersRenderDeps): void {
  const cablesList = document.getElementById('cablesList')
  if (!cablesList) return

  const cur = deps.getCurrentCable()
  if (!cur || cur.hilos < 12) return

  const hilosDiv = cablesList.querySelector<HTMLElement>('.hilos')
  if (!hilosDiv) return

  const closedSet = deps.getRackClosedBuffers()
  const bufferSize = 12
  const numBuffers = Math.ceil(cur.hilos / bufferSize)
  const buffersFrag = document.createDocumentFragment()

  for (let b = 1; b <= numBuffers; b++) {
    const buf = EIA598_BUFFERS[(b - 1) % 12]
    const key = `${String(cur.id)}-${b}`
    const isOpen = !closedSet.has(key)
    const start = (b - 1) * bufferSize + 1
    const end = Math.min(b * bufferSize, cur.hilos)
    const borderBot = isOpen ? '1px solid #e2e8f0' : 'none'

    const wrapper = document.createElement('div')
    wrapper.style.cssText = `border-left:6px solid ${buf.hex}; border-bottom:1px solid #222; background:#fff;`

    const header = document.createElement('div')
    header.setAttribute('data-v25e-click', 'toggle-rack-buffer-ui')
    header.setAttribute('data-v25e-arg', String(cur.id))
    header.setAttribute('data-v25e-arg2', String(b))
    header.style.cssText = `display:flex; align-items:center; justify-content:space-between; padding:5px 8px; background:#1a1a2e; cursor:pointer; user-select:none; border-bottom:${borderBot};`

    const left = document.createElement('span')
    left.style.cssText =
      'font-size:10px; font-weight:800; display:flex; align-items:center; gap:5px; color:#fff;'
    const arrow = document.createElement('span')
    arrow.style.fontSize = '9px'
    arrow.textContent = isOpen ? '▼' : '▶'
    left.append(arrow, document.createTextNode(` BUFFER ${b} · ${buf.name.toUpperCase()}`))

    const right = document.createElement('span')
    right.style.cssText =
      'font-size:8.5px; background:#000; color:#fff; padding:1px 5px; border-radius:2px; border:1px solid #555;'
    right.textContent = `H${start}–H${end}`

    header.append(left, right)
    wrapper.appendChild(header)

    if (isOpen) {
      const body = document.createElement('div')
      for (let i = start - 1; i < end; i++) {
        const h = deps.hiloInfo(cur, i)
        const ep = deps.hiloEp(cur, i)
        const padB = String(b).padStart(2, '0')
        const padH = String((i % 12) + 1).padStart(2, '0')
        const selClass = deps.selCls ? deps.selCls(ep) : ''
        const lc = deps.lcStyle ? deps.lcStyle(ep) : ''

        const row = document.createElement('div')
        row.className = `hl ${selClass}`
        row.setAttribute('data-ep', ep.key)
        row.setAttribute('data-ctx', 'rack')
        row.style.cssText = lc

        const sw = document.createElement('span')
        sw.className = 'sw'
        sw.style.background = h.hex

        const hlt = document.createElement('span')
        hlt.className = 'hlt'
        const hltTxt = document.createElement('span')
        hltTxt.textContent = `H${i + 1} (B${padB}-H${padH}) · ${h.nombre.split(' ')[0]}`
        hlt.appendChild(hltTxt)

        const chip = deps.hiloChip ? deps.hiloChip(ep) : null
        if (chip) hlt.appendChild(chip)

        const pp = document.createElement('span')
        pp.className = 'pp'

        row.append(sw, hlt, pp)
        body.appendChild(row)
      }
      wrapper.appendChild(body)
    }

    buffersFrag.appendChild(wrapper)
  }

  hilosDiv.replaceChildren(buffersFrag)
  hilosDiv.style.border = '1px solid #000'

  deps.applySessionMarks?.()
  if (deps.redraw) {
    const fn = deps.redraw
    setTimeout(fn, 30)
  }
}
