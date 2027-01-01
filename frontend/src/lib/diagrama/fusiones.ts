/**
 * fusiones.ts
 * Motor de Fusión Óptica interactivo entre Hilos de Fibra y Puertos de Dispositivos.
 * Migrado desde `frontend/js/diagrama/ftth-fusiones.js` a TypeScript estricto.
 */
import { appEvents } from '@/lib/events/appEvents'
import { legacyContext } from '@/lib/legacy/registry'
import { applyCursor } from '@/lib/ui/cursors'
import { dialogs } from '@/lib/ui/dialogs'
import { showToast } from '@/lib/ui/toast'
import {
  PORT_TOLERANCE_PX,
  buildFusionPathD,
  computeSplitterOutputDbm,
  findConflictingFusions,
  formatDbmLabel,
  parseDbmValue,
  projectPointOnSegment,
  softSnap,
  type FusionRecord,
  type Point2D,
} from './fusionesPure'

interface DiagramaBridge {
  vista?: () => { k?: number }
  boxId?: () => number | string | null | undefined
  marcarCambio?: (motivo: string) => void
}

interface HiloIluminadoRef {
  cableId?: number | string
  hiloNum?: number | string
}

interface LuzGlobalEstado {
  activa?: boolean
  litPorts?: Array<number | string>
  litFibers?: Array<number | string>
  fibraId?: number | string | null
  hilosIluminados?: HiloIluminadoRef[]
}

interface LuzGlobalBridge {
  getEstado?: () => LuzGlobalEstado | null | undefined
}

interface TrazaRamificaItem {
  puerto_id?: number | string
  fibra_id?: number | string
}

interface TrazaPasoItem {
  puerto?: { id?: number | string }
  conectado_a_fibra_id?: number | string
}

interface TrazaResponse {
  ramifica_a?: TrazaRamificaItem[]
  pasos?: TrazaPasoItem[]
}

interface PendingDragState {
  strandEl: HTMLElement
  strandId: string
  extremo: string
  cableId: string
  endpointKey: string
  startPoint: Point2D
  color: string
  colorName: string
}

interface EmpalmePayload {
  fibra_a_id: number
  extremo_a: string
  puerto_id?: number
  fibra_b_id?: number
  extremo_b?: string
  tipo: 'conector' | 'paso'
}

function getDiagramaBridge(): DiagramaBridge | null {
  const mod = legacyContext.modules.FTTHDiagrama
  return mod && typeof mod === 'object' ? (mod as DiagramaBridge) : null
}

function getLuzGlobalBridge(): LuzGlobalBridge | null {
  const mod = legacyContext.modules.FTTHLuzGlobal
  return mod && typeof mod === 'object' ? (mod as LuzGlobalBridge) : null
}

function getClientCoords(e: MouseEvent | TouchEvent): { clientX: number; clientY: number } {
  if ('touches' in e && e.touches.length > 0) {
    return { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY }
  }
  const me = e as MouseEvent
  return { clientX: me.clientX, clientY: me.clientY }
}

function cloneFusions(list: readonly FusionRecord[]): FusionRecord[] {
  return JSON.parse(JSON.stringify(list)) as FusionRecord[]
}

function crearFTTHFusiones() {
  const NS = 'http://www.w3.org/2000/svg'

  let _fusions: FusionRecord[] = []
  let _history: FusionRecord[][] = []
  let _draggedWaypoint: { fi: number; wi: number } | null = null
  let _pendingDrag: PendingDragState | null = null
  let _dragChanged = false
  let _tooltipEl: HTMLDivElement | null = null
  let _modoCortar = false
  let _eventsBound = false

  function ensureTooltip(): HTMLDivElement {
    if (_tooltipEl && document.body.contains(_tooltipEl)) return _tooltipEl
    _tooltipEl = document.createElement('div')
    _tooltipEl.id = 'ftth-fusion-tooltip'
    _tooltipEl.className = 'ftth-fusion-tooltip'
    _tooltipEl.style.cssText = `
      position: fixed; z-index: 130000; pointer-events: none;
      display: flex; align-items: center; gap: 7px;
      background: #1d1d1f; color: #ffffff; font-size: 11px; font-weight: 600;
      padding: 6px 11px; border-radius: 8px;
      opacity: 0; transform: translateY(4px);
      transition: opacity 0.15s ease, transform 0.15s ease;
      box-shadow: 0 6px 18px rgba(0,0,0,0.25); white-space: nowrap;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
    `
    document.body.appendChild(_tooltipEl)
    return _tooltipEl
  }

  function showTooltip(
    e: MouseEvent,
    colorName: string,
    colorHex: string,
    dbm: number | string | null | undefined
  ): void {
    const tip = ensureTooltip()
    const dotStyle =
      String(colorHex || '').toLowerCase() === '#ffffff'
        ? 'background:#fff; box-shadow:inset 0 0 0 1px #c7c7cc;'
        : `background:${colorHex || '#888'};`
    const dot = document.createElement('span')
    dot.style.cssText = `width:9px; height:9px; border-radius:50%; flex-shrink:0; ${dotStyle}`
    const nombre = document.createElement('span')
    nombre.textContent = String(colorName || 'Puerto')
    const dbmSpan = document.createElement('span')
    dbmSpan.style.cssText = 'color:rgba(255,255,255,0.65); font-weight:500;'
    dbmSpan.textContent = formatDbmLabel(dbm)
    const espacio = document.createTextNode(' ')
    tip.replaceChildren(dot, nombre, espacio, dbmSpan)
    tip.style.opacity = '1'
    tip.style.transform = 'translateY(0)'
    moveTooltip(e)
  }

  function moveTooltip(e: MouseEvent): void {
    if (!_tooltipEl || _tooltipEl.style.opacity !== '1') return
    const off = 16
    let x = e.clientX + off
    let y = e.clientY + off
    const r = _tooltipEl.getBoundingClientRect()
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - off
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - off
    _tooltipEl.style.left = `${x}px`
    _tooltipEl.style.top = `${y}px`
  }

  function hideTooltip(): void {
    if (_tooltipEl) {
      _tooltipEl.style.opacity = '0'
      _tooltipEl.style.transform = 'translateY(4px)'
    }
  }

  function pushHistory(): void {
    _history.push(cloneFusions(_fusions))
    if (_history.length > 50) _history.shift()
  }

  function undo(): void {
    if (_history.length > 1) {
      _history.pop()
      _fusions = cloneFusions(_history[_history.length - 1])
      renderFusions()
      propagarPotencias()
    }
  }

  function bodyEl(): HTMLElement | null {
    return document.getElementById('diag-body')
  }

  function getZoom(): number {
    const diag = getDiagramaBridge()
    if (diag && typeof diag.vista === 'function') {
      return diag.vista().k || 1
    }
    return 1
  }

  function coordsRelativeToBody(clientX: number, clientY: number): Point2D {
    const b = bodyEl()
    if (!b) return { x: clientX, y: clientY }
    const r = b.getBoundingClientRect()
    const k = getZoom()
    return {
      x: (clientX - r.left) / k,
      y: (clientY - r.top) / k,
    }
  }

  function elementCenterCoords(el: Element | null): Point2D | null {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return coordsRelativeToBody(r.left + r.width / 2, r.top + r.height / 2)
  }

  function ensureSvgLayer(): SVGSVGElement | null {
    const b = bodyEl()
    if (!b) return null
    let svg = document.getElementById('diag-fusions-svg') as SVGSVGElement | null
    if (!svg) {
      svg = document.createElementNS(NS, 'svg')
      svg.id = 'diag-fusions-svg'
      svg.style.cssText =
        'position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; overflow:visible; z-index:15;'

      const defs = document.createElementNS(NS, 'defs')
      defs.id = 'diag-fusions-defs'
      svg.appendChild(defs)

      const gFusions = document.createElementNS(NS, 'g')
      gFusions.id = 'diag-fusions-paths'
      svg.appendChild(gFusions)

      const gIndicators = document.createElementNS(NS, 'g')
      gIndicators.id = 'diag-fusions-indicators'
      svg.appendChild(gIndicators)

      const guide = document.createElementNS(NS, 'line')
      guide.id = 'diag-fusions-guide'
      guide.setAttribute('stroke', '#4CAF50')
      guide.setAttribute('stroke-width', '1')
      guide.setAttribute('stroke-dasharray', '4 6')
      guide.setAttribute('opacity', '0')
      guide.setAttribute('pointer-events', 'none')
      svg.appendChild(guide)

      const pending = document.createElementNS(NS, 'path')
      pending.id = 'diag-fusions-pending'
      pending.setAttribute('fill', 'none')
      pending.setAttribute('stroke', '#0071e3')
      pending.setAttribute('stroke-width', '2.5')
      pending.setAttribute('stroke-dasharray', '6 4')
      pending.setAttribute('opacity', '0')
      pending.setAttribute('pointer-events', 'none')
      pending.setAttribute('stroke-linecap', 'round')
      svg.appendChild(pending)

      b.appendChild(svg)
    }
    return svg
  }

  function getStrandElement(
    strandId: number | string,
    extremo?: string,
    cableId?: number | string
  ): HTMLElement | null {
    const b = bodyEl()
    if (!b) return null
    if (cableId && extremo) {
      const el = b.querySelector<HTMLElement>(
        `.strand[data-endpoint-key="cable_${cableId}:hilo_${strandId}:${extremo}"]`
      )
      if (el) return el
    }
    if (extremo) {
      const el = b.querySelector<HTMLElement>(
        `.strand[data-hilo-id="${strandId}"][data-extremo="${extremo}"]`
      )
      if (el) return el
    }
    return b.querySelector<HTMLElement>(
      `.strand[data-hilo-id="${strandId}"], .strand[data-hilo-global="${strandId}"]`
    )
  }

  function getPortElement(portId: number | string | undefined): HTMLElement | null {
    if (portId == null) return null
    const b = bodyEl()
    if (!b) return null
    return b.querySelector<HTMLElement>(`[data-puerto="${portId}"], [data-puerto-id="${portId}"]`)
  }

  function getStrandDotCoords(strandEl: Element | null): Point2D | null {
    if (!strandEl) return null
    const dot = strandEl.querySelector('.strand-dot') || strandEl
    return elementCenterCoords(dot)
  }

  function getPortNodeCoords(portEl: Element | null): Point2D | null {
    if (!portEl) return null
    const nodo = portEl.querySelector('.pv-splitter__nodo, .pv-splitter__color, .diag-puerto') || portEl
    return elementCenterCoords(nodo)
  }

  function getStrandColorInfo(
    strandEl: HTMLElement | null,
    strandId: number | string
  ): { hex: string; name: string; dbm: number } {
    if (strandEl) {
      const hex = strandEl.dataset.hex || strandEl.getAttribute('data-hex') || '#0071e3'
      const name = strandEl.dataset.color || strandEl.getAttribute('data-color') || `Hilo ${strandId}`
      const dbmRaw = strandEl.dataset.dbm || strandEl.getAttribute('data-dbm') || '-3.5'
      return { hex, name, dbm: parseDbmValue(dbmRaw, -3.5) }
    }
    return { hex: '#0071e3', name: `Hilo ${strandId}`, dbm: -3.5 }
  }

  function getPortColorInfo(
    portEl: HTMLElement | null,
    portId: number | string | undefined
  ): { hex: string; name: string } {
    if (portEl) {
      const hex = portEl.dataset.hex || portEl.getAttribute('data-hex') || '#1d1d1f'
      const name =
        portEl.dataset.color || portEl.getAttribute('data-color') || `Puerto ${String(portId ?? '')}`
      return { hex, name }
    }
    return { hex: '#1d1d1f', name: `Puerto ${String(portId ?? '')}` }
  }

  function renderFusions(): void {
    const svg = ensureSvgLayer()
    if (!svg) return

    const defs = document.getElementById('diag-fusions-defs')
    const gPaths = document.getElementById('diag-fusions-paths')
    const gIndicators = document.getElementById('diag-fusions-indicators')
    if (!defs || !gPaths || !gIndicators) return

    defs.replaceChildren()
    gPaths.replaceChildren()
    gIndicators.replaceChildren()

    const allStrands = bodyEl()?.querySelectorAll<HTMLElement>('.strand') || []
    allStrands.forEach((st) => {
      const sid = st.dataset.hiloId || st.dataset.hiloGlobal
      const isFused = _fusions.some((f) => String(f.strandId) === String(sid))
      st.classList.toggle('strand--fused', isFused)

      let ring = st.querySelector('.strand-fused-ring')
      if (isFused && !ring) {
        const dot = st.querySelector('.strand-dot')
        if (dot) {
          ring = document.createElementNS(NS, 'circle')
          ring.setAttribute('class', 'strand-fused-ring')
          ring.setAttribute('cx', dot.getAttribute('cx') || '0')
          ring.setAttribute('cy', dot.getAttribute('cy') || '0')
          ring.setAttribute('r', '11')
          ring.setAttribute('fill', 'none')
          ring.setAttribute('stroke', '#4CAF50')
          ring.setAttribute('stroke-width', '1.5')
          ring.setAttribute('stroke-dasharray', '3 3')
          ring.setAttribute('pointer-events', 'none')
          st.appendChild(ring)
        }
      } else if (!isFused && ring) {
        ring.remove()
      }
    })

    _fusions.forEach((fusion, fi) => {
      const strandEl = getStrandElement(fusion.strandId, fusion.extremo, fusion.cableId)
      if (!strandEl) return
      const pStart = getStrandDotCoords(strandEl)
      if (!pStart) return

      let pEnd: Point2D | null = null
      let colorPort = '#1d1d1f'

      if (fusion.portId) {
        const portEl = getPortElement(fusion.portId)
        if (!portEl) return
        pEnd = getPortNodeCoords(portEl)
        colorPort = getPortColorInfo(portEl, fusion.portId).hex
      } else if (fusion.strandBId) {
        const strandBEl = getStrandElement(fusion.strandBId, fusion.extremoB, fusion.cableBId)
        if (!strandBEl) return
        pEnd = getStrandDotCoords(strandBEl)
        colorPort = getStrandColorInfo(strandBEl, fusion.strandBId).hex
      }
      if (!pEnd) return

      const colorStrand = getStrandColorInfo(strandEl, fusion.strandId).hex

      const targetId = fusion.portId ? `port-${fusion.portId}` : `strandB-${fusion.strandBId}`
      const gradId = `fusionGrad-${fi}-${fusion.strandId}-${targetId}`
      const grad = document.createElementNS(NS, 'linearGradient')
      grad.setAttribute('id', gradId)
      grad.setAttribute('gradientUnits', 'userSpaceOnUse')
      grad.setAttribute('x1', String(pStart.x))
      grad.setAttribute('y1', String(pStart.y))
      grad.setAttribute('x2', String(pEnd.x))
      grad.setAttribute('y2', String(pEnd.y))

      const stops: Array<[string, string]> = [
        ['0%', colorStrand],
        ['50%', colorStrand],
        ['50%', colorPort],
        ['100%', colorPort],
      ]
      for (const [offset, color] of stops) {
        const stop = document.createElementNS(NS, 'stop')
        stop.setAttribute('offset', offset)
        stop.setAttribute('stop-color', color)
        grad.appendChild(stop)
      }
      defs.appendChild(grad)

      const pathD = buildFusionPathD(pStart, fusion.waypoints, pEnd)
      const line = document.createElementNS(NS, 'path')
      line.setAttribute('d', pathD)
      line.setAttribute('fill', 'none')
      line.setAttribute('stroke', `url(#${gradId})`)
      line.setAttribute('stroke-width', '3.5')
      line.setAttribute('stroke-linecap', 'round')
      line.setAttribute('stroke-linejoin', 'round')
      line.setAttribute('pointer-events', 'none')
      gPaths.appendChild(line)

      const allPoints: Point2D[] = [pStart, ...(fusion.waypoints || []), pEnd]
      for (let i = 0; i < allPoints.length - 1; i++) {
        const pt1 = allPoints[i]
        const pt2 = allPoints[i + 1]

        const hit = document.createElementNS(NS, 'line')
        hit.setAttribute('x1', String(pt1.x))
        hit.setAttribute('y1', String(pt1.y))
        hit.setAttribute('x2', String(pt2.x))
        hit.setAttribute('y2', String(pt2.y))
        hit.setAttribute('stroke', 'transparent')
        hit.setAttribute('stroke-width', '18')
        hit.setAttribute('cursor', 'crosshair')
        hit.setAttribute('pointer-events', 'stroke')

        const segIdx = i
        const insertHandler = (e: MouseEvent | TouchEvent) => {
          if (isModoCortar()) {
            void cortarFusionBackend(fusion)
            e.stopPropagation()
            e.preventDefault()
            return
          }

          const { clientX, clientY } = getClientCoords(e)
          const pt = coordsRelativeToBody(clientX, clientY)
          const projected = projectPointOnSegment(pt, pt1, pt2)

          if (!fusion.waypoints) fusion.waypoints = []
          fusion.waypoints.splice(segIdx, 0, projected)

          _draggedWaypoint = { fi, wi: segIdx }
          _dragChanged = true
          renderFusions()
          e.stopPropagation()
          e.preventDefault()
        }

        hit.addEventListener('mousedown', insertHandler)
        hit.addEventListener('touchstart', insertHandler, { passive: false })
        hit.addEventListener('contextmenu', async (e) => {
          e.preventDefault()
          e.stopPropagation()
          if (
            await dialogs.confirm({
              title: 'Cortar fusión',
              message: '¿Cortar / eliminar esta fusión?',
              confirmLabel: 'Cortar',
              danger: true,
            })
          ) {
            await cortarFusionBackend(fusion)
          }
        })
        gPaths.appendChild(hit)
      }

      ;(fusion.waypoints || []).forEach((wp, wi) => {
        const ind = document.createElementNS(NS, 'circle')
        ind.setAttribute('cx', String(wp.x))
        ind.setAttribute('cy', String(wp.y))
        ind.setAttribute('r', '6')
        ind.setAttribute('fill', '#ffffff')
        ind.setAttribute('stroke', '#4CAF50')
        ind.setAttribute('stroke-width', '2')
        ind.setAttribute('class', `wp-indicator wp-${fi}-${wi}`)
        ind.setAttribute('pointer-events', 'none')
        ind.style.opacity = '0'
        ind.style.transition = 'opacity 0.15s'
        gIndicators.appendChild(ind)

        const hitWp = document.createElementNS(NS, 'circle')
        hitWp.setAttribute('cx', String(wp.x))
        hitWp.setAttribute('cy', String(wp.y))
        hitWp.setAttribute('r', '14')
        hitWp.setAttribute('fill', 'transparent')
        hitWp.setAttribute('cursor', 'grab')
        hitWp.setAttribute('pointer-events', 'all')

        const getIndEl = () => document.querySelector<SVGElement>(`.wp-indicator.wp-${fi}-${wi}`)

        hitWp.addEventListener('mouseenter', () => {
          if (!_draggedWaypoint) {
            const el = getIndEl()
            if (el) el.style.opacity = '1'
          }
        })
        hitWp.addEventListener('mouseleave', () => {
          if (!_draggedWaypoint || _draggedWaypoint.fi !== fi || _draggedWaypoint.wi !== wi) {
            const el = getIndEl()
            if (el) el.style.opacity = '0'
          }
        })
        hitWp.addEventListener('mousedown', (e) => {
          _draggedWaypoint = { fi, wi }
          _dragChanged = false
          const el = getIndEl()
          if (el) el.style.opacity = '1'
          e.stopPropagation()
          e.preventDefault()
        })
        hitWp.addEventListener(
          'touchstart',
          (e) => {
            _draggedWaypoint = { fi, wi }
            _dragChanged = false
            const el = getIndEl()
            if (el) el.style.opacity = '1'
            e.stopPropagation()
            e.preventDefault()
          },
          { passive: false }
        )

        gIndicators.appendChild(hitWp)
      })
    })
  }

  function propagarPotencias(): void {
    const b = bodyEl()
    if (!b) return

    b.querySelectorAll('.pv-splitter').forEach((sp) => {
      const inVal = sp.querySelector('.pv-splitter__in-val')
      if (inVal) inVal.textContent = '— dBm'
      const inPort = sp.querySelector('.pv-splitter__entrada')
      if (inPort) inPort.classList.remove('connected')
      sp.querySelectorAll('.pv-splitter__fila .pv-splitter__val').forEach((v) => {
        v.textContent = '— dBm'
      })
    })

    _fusions.forEach((fusion) => {
      const strandEl = getStrandElement(fusion.strandId)
      const portEl = getPortElement(fusion.portId)
      if (!strandEl || !portEl) return

      const info = getStrandColorInfo(strandEl, fusion.strandId)
      const dbmEntrada = info.dbm

      const splitterEl = portEl.closest('.pv-splitter')
      if (splitterEl) {
        const inVal = splitterEl.querySelector('.pv-splitter__in-val')
        if (inVal) inVal.textContent = `${dbmEntrada.toFixed(2)} dBm`

        const inPort = splitterEl.querySelector('.pv-splitter__entrada')
        if (inPort) inPort.classList.add('connected')

        const dbmSalida = computeSplitterOutputDbm(dbmEntrada, 10.7)
        splitterEl.querySelectorAll('.pv-splitter__fila').forEach((fila) => {
          const vals = fila.querySelectorAll('.pv-splitter__val')
          if (vals.length > 0) vals[0].textContent = `${dbmSalida.toFixed(2)} dBm`
        })
      }
    })
  }

  function apiUrl(path: string): string {
    if (path.startsWith('http://') || path.startsWith('https://')) return path
    const origin = window.location.origin
    if (origin && origin !== 'null' && !origin.includes('file://')) {
      return origin + (path.startsWith('/') ? path : '/' + path)
    }
    return 'http://127.0.0.1:8000' + (path.startsWith('/') ? path : '/' + path)
  }

  function mostrarAviso(msg: string, tipo?: 'info' | 'success' | 'warning' | 'error'): void {
    showToast(msg, tipo || 'info')
  }

  function startPendingDrag(e: MouseEvent | TouchEvent, strandElOrId: HTMLElement | string | number): void {
    const { clientX, clientY } = getClientCoords(e)

    let strandEl: HTMLElement | null = null
    let strandId = ''
    let extremo = 'entrada'
    let cableId = ''
    let endpointKey = ''

    if (typeof strandElOrId !== 'string' && typeof strandElOrId !== 'number' && strandElOrId.nodeType) {
      strandEl = (strandElOrId.closest('.strand') as HTMLElement | null) || strandElOrId
      strandId = strandEl.dataset.hiloId || strandEl.dataset.hiloGlobal || ''
      extremo = strandEl.dataset.extremo || 'entrada'
      cableId = strandEl.dataset.cableId || ''
      endpointKey = strandEl.dataset.endpointKey || `cable_${cableId}:hilo_${strandId}:${extremo}`
    } else {
      strandId = String(strandElOrId)
      strandEl = getStrandElement(strandId)
      if (strandEl) {
        extremo = strandEl.dataset.extremo || 'entrada'
        cableId = strandEl.dataset.cableId || ''
        endpointKey = strandEl.dataset.endpointKey || `cable_${cableId}:hilo_${strandId}:${extremo}`
      }
    }
    if (!strandEl) return

    const colorInfo = getStrandColorInfo(strandEl, strandId)
    const pStart = getStrandDotCoords(strandEl)
    if (!pStart) return

    _pendingDrag = {
      strandEl,
      strandId,
      extremo,
      cableId,
      endpointKey,
      startPoint: pStart,
      color: colorInfo.hex || '#0071e3',
      colorName: colorInfo.name || '',
    }
    _dragChanged = false
    applyCursor(bodyEl(), 'empalmar')

    updatePendingLine(clientX, clientY)
    e.stopPropagation()
    e.preventDefault()
  }

  function updatePendingLine(clientX: number, clientY: number): void {
    if (!_pendingDrag) return
    const pt = coordsRelativeToBody(clientX, clientY)
    const pendingLine = document.getElementById('diag-fusions-pending')
    const guideLine = document.getElementById('diag-fusions-guide')
    const defs = document.getElementById('diag-fusions-defs')

    const ports = bodyEl()?.querySelectorAll<HTMLElement>('[data-puerto], [data-puerto-id]') || []
    let hoveredColor: string | null = null
    let minHoverDist = PORT_TOLERANCE_PX

    ports.forEach((p) => {
      const pCoords = getPortNodeCoords(p)
      if (pCoords) {
        const d = Math.hypot(pCoords.x - pt.x, pCoords.y - pt.y)
        if (d < minHoverDist) {
          minHoverDist = d
          const pid = p.dataset.puerto || p.dataset.puertoId
          hoveredColor = getPortColorInfo(p, pid).hex
        }
      }
    })

    if (!hoveredColor) {
      const strands = bodyEl()?.querySelectorAll<HTMLElement>('.strand') || []
      strands.forEach((st) => {
        const dotCoords = getStrandDotCoords(st)
        if (dotCoords) {
          const d = Math.hypot(dotCoords.x - pt.x, dotCoords.y - pt.y)
          if (d < minHoverDist) {
            const sKey = st.dataset.endpointKey
            if (sKey !== _pendingDrag?.endpointKey) {
              minHoverDist = d
              const sid = st.dataset.hiloId || st.dataset.hiloGlobal || ''
              hoveredColor = getStrandColorInfo(st, sid).hex
            }
          }
        }
      })
    }

    const colorOrigen = _pendingDrag.color || '#0071e3'

    if (pendingLine) {
      pendingLine.setAttribute(
        'd',
        `M ${_pendingDrag.startPoint.x},${_pendingDrag.startPoint.y} L ${pt.x},${pt.y}`
      )
      pendingLine.style.opacity = '1'
      pendingLine.setAttribute('stroke-dasharray', '6 4')
      pendingLine.setAttribute('stroke-width', '3.5')

      if (hoveredColor && defs) {
        let pendingGrad: Element | null = document.getElementById('diag-fusions-pending-grad')
        if (!pendingGrad) {
          pendingGrad = document.createElementNS(NS, 'linearGradient')
          pendingGrad.id = 'diag-fusions-pending-grad'
          pendingGrad.setAttribute('gradientUnits', 'userSpaceOnUse')
          defs.appendChild(pendingGrad)
        }
        pendingGrad.setAttribute('x1', String(_pendingDrag.startPoint.x))
        pendingGrad.setAttribute('y1', String(_pendingDrag.startPoint.y))
        pendingGrad.setAttribute('x2', String(pt.x))
        pendingGrad.setAttribute('y2', String(pt.y))
        pendingGrad.replaceChildren()
        const stops: Array<[string, string]> = [
          ['0%', colorOrigen],
          ['50%', colorOrigen],
          ['50%', hoveredColor],
          ['100%', hoveredColor],
        ]
        for (const [offset, color] of stops) {
          const stop = document.createElementNS(NS, 'stop')
          stop.setAttribute('offset', offset)
          stop.setAttribute('stop-color', color)
          pendingGrad.appendChild(stop)
        }
        pendingLine.setAttribute('stroke', 'url(#diag-fusions-pending-grad)')
      } else {
        pendingLine.setAttribute('stroke', colorOrigen)
      }
    }
    if (guideLine) guideLine.style.opacity = '0'
  }

  async function finishPendingDrag(clientX: number, clientY: number): Promise<void> {
    if (!_pendingDrag) return
    const pt = coordsRelativeToBody(clientX, clientY)
    const pendingLine = document.getElementById('diag-fusions-pending')
    const guideLine = document.getElementById('diag-fusions-guide')

    if (pendingLine) pendingLine.style.opacity = '0'
    if (guideLine) guideLine.style.opacity = '0'

    const currentPending = _pendingDrag
    _pendingDrag = null
    applyCursor(bodyEl(), _modoCortar ? 'dividir' : null)

    const ports = bodyEl()?.querySelectorAll<HTMLElement>('[data-puerto], [data-puerto-id]') || []
    let closestPort: HTMLElement | null = null
    let minPortDist = PORT_TOLERANCE_PX

    ports.forEach((p) => {
      const pCoords = getPortNodeCoords(p)
      if (pCoords) {
        const d = Math.hypot(pCoords.x - pt.x, pCoords.y - pt.y)
        if (d < minPortDist) {
          minPortDist = d
          closestPort = p
        }
      }
    })

    const strands = bodyEl()?.querySelectorAll<HTMLElement>('.strand') || []
    let closestStrand: HTMLElement | null = null
    let minDistStrand = PORT_TOLERANCE_PX

    strands.forEach((st) => {
      const dotCoords = getStrandDotCoords(st)
      if (dotCoords) {
        const d = Math.hypot(dotCoords.x - pt.x, dotCoords.y - pt.y)
        if (d < minDistStrand) {
          const sKey = st.dataset.endpointKey
          if (sKey !== currentPending.endpointKey) {
            minDistStrand = d
            closestStrand = st
          }
        }
      }
    })

    const diag = getDiagramaBridge()
    const nodoId = diag && typeof diag.boxId === 'function' ? diag.boxId() : null
    if (!nodoId) return

    let payload: EmpalmePayload | null = null
    let fusionObj: FusionRecord | null = null

    if (closestPort) {
      const cp = closestPort as HTMLElement
      const portId = cp.dataset.puerto || cp.dataset.puertoId
      payload = {
        fibra_a_id: Number(currentPending.strandId),
        extremo_a: currentPending.extremo || 'entrada',
        puerto_id: Number(portId),
        tipo: 'conector',
      }
      fusionObj = {
        strandId: Number(currentPending.strandId),
        extremo: currentPending.extremo || 'entrada',
        cableId: currentPending.cableId,
        portId: Number(portId),
        waypoints: [],
      }
    } else if (closestStrand) {
      const cs = closestStrand as HTMLElement
      const strandBId = cs.dataset.hiloId || cs.dataset.hiloGlobal
      const extremoB = cs.dataset.extremo || 'salida'
      const cableBId = cs.dataset.cableId || ''
      payload = {
        fibra_a_id: Number(currentPending.strandId),
        extremo_a: currentPending.extremo || 'entrada',
        fibra_b_id: Number(strandBId),
        extremo_b: extremoB,
        tipo: 'paso',
      }
      fusionObj = {
        strandId: Number(currentPending.strandId),
        extremo: currentPending.extremo || 'entrada',
        cableId: currentPending.cableId,
        strandBId: Number(strandBId),
        extremoB,
        cableBId,
        waypoints: [],
      }
    }

    if (!payload || !fusionObj) return

    const prevFusions = findConflictingFusions(_fusions, currentPending.strandId, currentPending.extremo)
    for (const pf of prevFusions) {
      if (pf.id) {
        try {
          await fetch(apiUrl(`/api/elementos/${nodoId}/empalmes/${pf.id}`), { method: 'DELETE' })
        } catch {
          // se ignora si ya no existe
        }
      }
    }
    _fusions = _fusions.filter((f) => !prevFusions.includes(f))

    try {
      const res = await fetch(apiUrl(`/api/elementos/${nodoId}/empalmes`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json().catch(() => ({}))) as { id?: number | string; detail?: string }
      if (!res.ok) {
        mostrarAviso(data.detail || 'No se pudo crear la fusión', 'error')
        renderFusions()
        return
      }

      fusionObj.id = data.id
      _fusions.push(fusionObj)
      pushHistory()
      renderFusions()
      propagarPotencias()
      mostrarAviso('Fusión guardada', 'success')

      const d2 = getDiagramaBridge()
      if (d2 && typeof d2.marcarCambio === 'function') {
        d2.marcarCambio('Fusión creada')
      }
    } catch (err) {
      console.error('Error persistiendo fusión:', err)
      mostrarAviso('Error de red al guardar la fusión', 'error')
    }
  }

  function onMove(clientX: number, clientY: number): void {
    if (_pendingDrag) {
      updatePendingLine(clientX, clientY)
      return
    }
    if (!_draggedWaypoint) return

    const { fi, wi } = _draggedWaypoint
    const fusion = _fusions[fi]
    if (!fusion || !fusion.waypoints || !fusion.waypoints[wi]) return

    const strandEl = getStrandElement(fusion.strandId, fusion.extremo, fusion.cableId)
    let pEnd: Point2D | null = null
    if (fusion.portId) {
      const portEl = getPortElement(fusion.portId)
      if (portEl) pEnd = getPortNodeCoords(portEl)
    } else if (fusion.strandBId) {
      const strandBEl = getStrandElement(fusion.strandBId, fusion.extremoB, fusion.cableBId)
      if (strandBEl) pEnd = getStrandDotCoords(strandBEl)
    }
    if (!strandEl || !pEnd) return

    const pStart = getStrandDotCoords(strandEl)
    const anchor = wi === 0 ? pStart : fusion.waypoints[wi - 1]
    if (!anchor) return

    const pt = coordsRelativeToBody(clientX, clientY)
    const result = softSnap(anchor, pt)

    const prev = fusion.waypoints[wi]
    if (Math.abs(prev.x - result.x) > 0.5 || Math.abs(prev.y - result.y) > 0.5) {
      _dragChanged = true
    }

    fusion.waypoints[wi] = { x: result.x, y: result.y }
    renderFusions()

    const guideLine = document.getElementById('diag-fusions-guide')
    if (guideLine) {
      if (result.snapped) {
        guideLine.setAttribute('x1', String(anchor.x))
        guideLine.setAttribute('y1', String(anchor.y))
        guideLine.setAttribute('x2', String(result.x))
        guideLine.setAttribute('y2', String(result.y))
        guideLine.style.opacity = '1'
      } else {
        guideLine.style.opacity = '0'
      }
    }
  }

  function onUp(clientX: number, clientY: number): void {
    if (_pendingDrag) {
      void finishPendingDrag(clientX, clientY)
      return
    }
    if (_draggedWaypoint) {
      if (_dragChanged) {
        pushHistory()
        const { fi } = _draggedWaypoint
        const fusion = _fusions[fi]
        const diag = getDiagramaBridge()
        const nodoId = diag && typeof diag.boxId === 'function' ? diag.boxId() : null
        if (fusion && fusion.id && nodoId) {
          fetch(apiUrl(`/api/elementos/${nodoId}/empalmes/${fusion.id}`), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ waypoints: fusion.waypoints || [] }),
          }).catch((err: unknown) => console.warn('Error guardando waypoints:', err))
        }
      }
      const guideLine = document.getElementById('diag-fusions-guide')
      if (guideLine) guideLine.style.opacity = '0'
      _draggedWaypoint = null
      _dragChanged = false
    }
  }

  function bindEvents(): void {
    if (_eventsBound) return

    window.addEventListener('mousemove', (e) => onMove(e.clientX, e.clientY))
    window.addEventListener('mouseup', (e) => onUp(e.clientX, e.clientY))

    window.addEventListener(
      'touchmove',
      (e) => {
        if (_pendingDrag || _draggedWaypoint) {
          onMove(e.touches[0].clientX, e.touches[0].clientY)
          e.preventDefault()
        }
      },
      { passive: false }
    )

    window.addEventListener(
      'touchend',
      (e) => {
        if (_pendingDrag || _draggedWaypoint) {
          const t = e.changedTouches[0]
          onUp(t.clientX, t.clientY)
          e.preventDefault()
        }
      },
      { passive: false }
    )

    window.addEventListener('keydown', (e) => {
      const isUndo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'
      if (!isUndo) return
      const modal = document.getElementById('diag-modal')
      if (!modal || modal.classList.contains('hidden')) return
      const target = e.target as HTMLElement | null
      const tag = (target?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return
      e.preventDefault()
      undo()
    })

    _eventsBound = true
  }

  function attachDiagramElements(): void {
    const b = bodyEl()
    if (!b) return

    if (!document.getElementById('diag-iluminar-styles')) {
      const st = document.createElement('style')
      st.id = 'diag-iluminar-styles'
      st.textContent = `
        .strand--iluminado path.strand-line, .strand--iluminado circle.strand-dot {
          stroke: #00ff66 !important;
          filter: drop-shadow(0 0 6px #00ff66) !important;
          stroke-width: 3.5px !important;
        }
        .puerto--iluminado {
          outline: 2px solid #00ff66 !important;
          box-shadow: 0 0 10px #00ff66 !important;
          background-color: rgba(0, 255, 102, 0.15) !important;
        }
      `
      document.head.appendChild(st)
    }

    b.querySelectorAll<HTMLElement>('.strand').forEach((st) => {
      const sid = st.dataset.hiloId || st.dataset.hiloGlobal || ''
      const info = getStrandColorInfo(st, sid)

      st.addEventListener('mouseenter', (e) => showTooltip(e, info.name, info.hex, info.dbm))
      st.addEventListener('mousemove', moveTooltip)
      st.addEventListener('mouseleave', hideTooltip)

      const dot = (st.querySelector('.strand-dot') as HTMLElement | null) || st
      dot.style.cursor = 'grab'

      dot.addEventListener('mousedown', (e) => startPendingDrag(e, st))
      dot.addEventListener(
        'touchstart',
        (e) => {
          startPendingDrag(e, st)
          e.preventDefault()
        },
        { passive: false }
      )

      dot.addEventListener('dblclick', (e) => {
        e.stopPropagation()
        void iluminarFibra(sid)
      })
    })

    b.querySelectorAll<HTMLElement>('[data-puerto], [data-puerto-id]').forEach((p) => {
      const pid = p.dataset.puerto || p.dataset.puertoId
      const info = getPortColorInfo(p, pid)

      p.addEventListener('mouseenter', (e) => {
        const fused = _fusions.find((f) => String(f.portId) === String(pid))
        let dbm: number | null = null
        if (fused) {
          const strandEl = getStrandElement(fused.strandId, fused.extremo, fused.cableId)
          dbm = getStrandColorInfo(strandEl, fused.strandId).dbm
        }
        showTooltip(e, info.name, info.hex, dbm)
      })
      p.addEventListener('mousemove', moveTooltip)
      p.addEventListener('mouseleave', hideTooltip)
    })

    bindEvents()
    renderFusions()
    propagarPotencias()
    const luz = getLuzGlobalBridge()
    if (luz && typeof luz.getEstado === 'function') {
      const st = luz.getEstado()
      if (st && st.activa) setTimeout(() => sincronizarConLuzGlobal(st), 50)
    }
  }

  async function iluminarFibra(fibraId: number | string | null | undefined): Promise<void> {
    if (!fibraId) return
    limpiarIluminacion()
    try {
      const res = await fetch(apiUrl(`/api/fibras/${fibraId}/traza`))
      if (!res.ok) {
        mostrarAviso('No se pudo consultar la traza de la fibra', 'error')
        return
      }
      const data = (await res.json()) as TrazaResponse
      const b = bodyEl()
      if (!b) return

      const origenEls = b.querySelectorAll(
        `.strand[data-hilo-id="${fibraId}"], .strand-dot[data-hilo-id="${fibraId}"]`
      )
      origenEls.forEach((el) => el.classList.add('strand--iluminado'))

      if (Array.isArray(data.ramifica_a) && data.ramifica_a.length > 0) {
        data.ramifica_a.forEach((item) => {
          if (item.puerto_id) {
            const pEl = b.querySelector(
              `[data-puerto="${item.puerto_id}"], [data-puerto-id="${item.puerto_id}"]`
            )
            if (pEl) pEl.classList.add('puerto--iluminado')
          }
          if (item.fibra_id) {
            const fEls = b.querySelectorAll(
              `.strand[data-hilo-id="${item.fibra_id}"], .strand-dot[data-hilo-id="${item.fibra_id}"]`
            )
            fEls.forEach((el) => el.classList.add('strand--iluminado'))
          }
        })
        mostrarAviso(`Traza activa: señal ramificada a ${data.ramifica_a.length} salidas`, 'success')
      } else if (Array.isArray(data.pasos) && data.pasos.length > 0) {
        data.pasos.forEach((p) => {
          if (p.puerto && p.puerto.id) {
            const pEl = b.querySelector(
              `[data-puerto="${p.puerto.id}"], [data-puerto-id="${p.puerto.id}"]`
            )
            if (pEl) pEl.classList.add('puerto--iluminado')
          }
          if (p.conectado_a_fibra_id) {
            const fEls = b.querySelectorAll(
              `.strand[data-hilo-id="${p.conectado_a_fibra_id}"], .strand-dot[data-hilo-id="${p.conectado_a_fibra_id}"]`
            )
            fEls.forEach((el) => el.classList.add('strand--iluminado'))
          }
        })
        mostrarAviso('Traza de fibra activa', 'info')
      }
    } catch (err) {
      console.error('Error iluminando fibra:', err)
      mostrarAviso('Error de red al consultar traza', 'error')
    }
  }

  function sincronizarConLuzGlobal(luz: LuzGlobalEstado | null | undefined): void {
    if (!luz || !luz.activa) {
      limpiarIluminacion()
      return
    }
    const b = bodyEl()
    if (!b) return

    limpiarIluminacion()

    if (Array.isArray(luz.litPorts) && luz.litPorts.length > 0) {
      luz.litPorts.forEach((pid) => {
        const pEl = b.querySelector(`[data-puerto="${pid}"], [data-puerto-id="${pid}"]`)
        if (pEl) {
          pEl.classList.add('puerto--iluminado')
          const row = pEl.closest('.pv-splitter__fila, .pv-splitter__entrada')
          if (row) row.classList.add('is-lit-row')
          const dot = pEl.querySelector('.pv-splitter__color, .pv-splitter__nodo')
          if (dot) dot.classList.add('is-lit')
        }
      })
    }

    const fids = new Set(Array.isArray(luz.litFibers) ? luz.litFibers.map(Number) : [])
    if (luz.fibraId) fids.add(Number(luz.fibraId))

    fids.forEach((fid) => {
      const fEls = b.querySelectorAll(`.strand[data-hilo-id="${fid}"], .strand-dot[data-hilo-id="${fid}"]`)
      fEls.forEach((el) => el.classList.add('strand--iluminado'))
    })

    if (Array.isArray(luz.hilosIluminados)) {
      luz.hilosIluminados.forEach((hi) => {
        if (!hi) return
        const els = b.querySelectorAll(
          `.strand[data-cable-id="${hi.cableId}"][data-hilo-global="${hi.hiloNum}"], .strand-dot[data-cable-id="${hi.cableId}"][data-hilo-global="${hi.hiloNum}"]`
        )
        els.forEach((el) => el.classList.add('strand--iluminado'))
      })
    }

    if (Array.isArray(_fusions)) {
      _fusions.forEach((f, idx) => {
        const pLit = Boolean(f.portId && luz.litPorts && luz.litPorts.includes(Number(f.portId)))
        const sLit = Boolean(f.strandId && fids.has(Number(f.strandId)))
        const sBLit = Boolean(f.strandBId && fids.has(Number(f.strandBId)))
        if (pLit || sLit || sBLit) {
          const gPaths = document.getElementById('diag-fusions-paths')
          const child = gPaths?.children[idx]
          if (child) {
            child.setAttribute('stroke', '#00ff66')
            child.setAttribute('stroke-width', '4.5')
            child.setAttribute('filter', 'drop-shadow(0 0 6px #00ff66)')
          }
        }
      })
    }
  }

  appEvents.on<LuzGlobalEstado>('ftth:luz-actualizada', (luz) => {
    sincronizarConLuzGlobal(luz)
  })
  appEvents.on('ftth:luz-apagada', () => {
    limpiarIluminacion()
    renderFusions()
  })

  function limpiarIluminacion(): void {
    const b = bodyEl()
    if (!b) return
    b.querySelectorAll('.strand--iluminado').forEach((el) => el.classList.remove('strand--iluminado'))
    b.querySelectorAll('.puerto--iluminado').forEach((el) => el.classList.remove('puerto--iluminado'))
  }

  async function cortarFusionBackend(fusion: FusionRecord | null | undefined): Promise<void> {
    if (!fusion) return
    const diag = getDiagramaBridge()
    const nodoId = diag && typeof diag.boxId === 'function' ? diag.boxId() : null

    if (fusion.id && nodoId) {
      try {
        const res = await fetch(apiUrl(`/api/elementos/${nodoId}/empalmes/${fusion.id}`), {
          method: 'DELETE',
        })
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { detail?: string }
          mostrarAviso(err.detail || 'No se pudo cortar la fusión', 'error')
          return
        }
      } catch (err) {
        console.error('Error cortando fusión:', err)
        mostrarAviso('Error de red al cortar fusión', 'error')
        return
      }
    }

    _fusions = _fusions.filter((f) => f !== fusion && f.id !== fusion.id)
    pushHistory()
    renderFusions()
    propagarPotencias()
    mostrarAviso('Fusión cortada', 'info')

    const d2 = getDiagramaBridge()
    if (d2 && typeof d2.marcarCambio === 'function') {
      d2.marcarCambio('Fusión cortada')
    }
  }

  function isModoCortar(): boolean {
    return _modoCortar
  }

  function cargarFusiones(fusiones: readonly FusionRecord[] | null | undefined): FusionRecord[] {
    _fusions = Array.isArray(fusiones) ? cloneFusions(fusiones) : []
    _history = [cloneFusions(_fusions)]
    renderFusions()
    return _fusions
  }

  function obtenerFusiones(): FusionRecord[] {
    return cloneFusions(_fusions)
  }

  function limpiarTodo(): void {
    _fusions = []
    _history = []
    renderFusions()
  }

  async function eliminarFusion(fusion: FusionRecord | null | undefined): Promise<void> {
    if (!fusion) return
    await cortarFusionBackend(fusion)
  }

  function toggleModoCortar(val?: boolean): boolean {
    _modoCortar = val !== undefined ? Boolean(val) : !_modoCortar
    applyCursor(bodyEl(), _modoCortar ? 'dividir' : null)
    return _modoCortar
  }

  return {
    attachDiagramElements,
    renderFusions,
    propagarPotencias,
    cargarFusiones,
    obtenerFusiones,
    eliminarFusion,
    limpiarTodo,
    undo,
    iluminarFibra,
    limpiarIluminacion,
    cortarFusionBackend,
    isModoCortar,
    toggleModoCortar,
  }
}

export const FTTHFusiones = crearFTTHFusiones()
