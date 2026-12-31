/**
 * luzGlobal.ts
 * Gestor unificado de trazabilidad óptica, linterna y pulsos de luz.
 * Migrado desde `frontend/js/trazabilidad/ftth-luz-global.js` a TypeScript estricto.
 */
import { appEvents } from '@/lib/events/appEvents'
import { legacyContext } from '@/lib/legacy/registry'
import { FTTHMapa } from '@/lib/map/mapa'
import {
  clasificarPasoLuz,
  crearEstadoLuzInicial,
  esCableIluminado,
  esEmpalmeIluminado,
  esFibraIluminada,
  esHiloIluminado,
  esPuertoIluminado,
  filtrarPasosVisibles,
  formatearPotenciaLuz,
  normalizarDireccionLuz,
  normalizarHilosIluminados,
  textoPasoLuz,
  type LuzActivarInput,
  type LuzEstado,
  type LuzHiloRaw,
  type LuzPasoInput,
} from './luzGlobalPure'

interface UiTraceBridge {
  openTrace?: (datos: LuzEstado) => void
  closeTrace?: () => void
}

interface PopV25MessagePayload {
  dir?: string
  origin?: string
  color?: string
  potVal?: number | string | null
  cableIds?: Array<number | string>
  nodosIds?: Array<number | string>
  cableId?: number | string | null
  hiloNum?: number | string | null
  fibraId?: number | string | null
  litFibers?: Array<number | string>
  litPorts?: Array<number | string>
  connKeys?: string[]
  hilosIluminados?: LuzHiloRaw[]
  items?: LuzPasoInput[]
  commOn?: boolean
}

interface PopV25MessageData {
  source?: string
  type?: string
  payload?: PopV25MessagePayload
}

export interface LuzGlobalPublicApi {
  activar: (info: LuzActivarInput) => void
  apagar: () => void
  toggleComunicacion: () => boolean
  getEstado: () => LuzEstado
  mostrarVentanaTorch: (datos: LuzEstado) => void
  ocultarVentanaTorch: () => void
  isPuertoIluminado: (puertoId: number | string | null | undefined) => boolean
  isFibraIluminada: (fibraId: number | string | null | undefined) => boolean
  isHiloIluminado: (
    cableId: number | string | null | undefined,
    hiloNum: number | string | null | undefined
  ) => boolean
  isCableIluminado: (cableId: number | string | null | undefined) => boolean
  isEmpalmeIluminado: (empalmeId: number | string | null | undefined) => boolean
}

function getUiBridge(): UiTraceBridge | null {
  const ui = legacyContext.services.ui
  return ui && typeof ui === 'object' ? (ui as UiTraceBridge) : null
}

function crearFTTHLuzGlobal(): LuzGlobalPublicApi {
  const estado: LuzEstado = crearEstadoLuzInicial()
  const dragInitSet = new WeakSet<HTMLElement>()
  let apagando = false

  function initDragAndResize(win: HTMLElement): void {
    if (dragInitSet.has(win)) return
    dragInitSet.add(win)

    win.addEventListener('mousedown', (e) => {
      const target = e.target as Element | null
      const header = target?.closest('.tw-h')
      if (!header) return
      if (target?.closest('button')) return

      let isDragging = true
      const rect = win.getBoundingClientRect()
      const initialLeft = rect.left
      const initialTop = rect.top
      const dragStartX = e.clientX
      const dragStartY = e.clientY

      win.style.left = `${initialLeft}px`
      win.style.top = `${initialTop}px`
      win.style.right = 'auto'
      win.style.bottom = 'auto'

      document.body.style.userSelect = 'none'

      const onMouseMove = (ev: MouseEvent) => {
        if (!isDragging) return
        const dx = ev.clientX - dragStartX
        const dy = ev.clientY - dragStartY
        const newLeft = Math.max(
          5,
          Math.min(window.innerWidth - win.offsetWidth - 5, initialLeft + dx)
        )
        const newTop = Math.max(
          5,
          Math.min(window.innerHeight - win.offsetHeight - 5, initialTop + dy)
        )
        win.style.left = `${newLeft}px`
        win.style.top = `${newTop}px`
      }

      const onMouseUp = () => {
        isDragging = false
        document.body.style.userSelect = ''
        window.removeEventListener('mousemove', onMouseMove)
        window.removeEventListener('mouseup', onMouseUp)
      }

      window.addEventListener('mousemove', onMouseMove)
      window.addEventListener('mouseup', onMouseUp)
    })
  }

  function ensureTorchWin(): HTMLElement {
    let win = document.getElementById('torchWin')
    if (!win) {
      win = document.createElement('div')
      win.id = 'torchWin'
      win.className = 'torch-win-floating hidden'
      document.body.appendChild(win)
    }
    initDragAndResize(win)
    return win
  }

  function filaPaso(it: LuzPasoInput, idx: number): HTMLDivElement {
    const rawName = textoPasoLuz(it)
    const estilo = clasificarPasoLuz(rawName)

    const row = document.createElement('div')
    row.className = 'tw-step-item'
    row.style.cssText = estilo.rowStyle

    const num = document.createElement('span')
    num.className = 'tw-step-num'
    num.style.cssText = estilo.numStyle
    num.textContent = String(idx + 1)

    const name = document.createElement('span')
    name.className = 'tw-step-name'
    name.style.cssText = estilo.nameStyle
    if (estilo.iconText) {
      const icon = document.createElement('span')
      icon.style.cssText = estilo.iconStyle
      icon.textContent = estilo.iconText
      name.appendChild(icon)
    }
    name.appendChild(document.createTextNode(rawName))
    row.append(num, name)
    return row
  }

  function mostrarVentanaTorch(datos: LuzEstado): void {
    const islands = getUiBridge()
    if (islands && typeof islands.openTrace === 'function') {
      islands.openTrace(datos)
      const oldWin = document.getElementById('torchWin')
      if (oldWin) oldWin.classList.add('hidden')
      return
    }

    const win = ensureTorchWin()
    const esIzq = datos.direccion === 'left'
    const dirTexto = esIzq ? 'IZQUIERDA (HACIA ORIGEN)' : 'DERECHA (HACIA CLIENTES)'
    const dirFlecha = esIzq ? '◄' : '►'
    const potStr = formatearPotenciaLuz(datos.potencia)
    const colorHex = datos.color || '#f59e0b'
    const items = filtrarPasosVisibles(datos.items)

    const h = document.createElement('div')
    h.className = 'tw-h'
    h.style.cssText = 'display:flex; align-items:center; gap:6px; cursor:move;'

    const ic = document.createElement('div')
    ic.className = 'tw-ic'
    const arrow = document.createElement('span')
    arrow.className = 'tw-arrow'
    arrow.textContent = dirFlecha
    ic.appendChild(arrow)

    const title = document.createElement('b')
    title.style.cssText =
      'flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11px;'
    title.textContent = `TRAZABILIDAD EN CURSO · LINTERNA ${dirTexto}`

    const stopButton = document.createElement('button')
    stopButton.type = 'button'
    stopButton.className = 'tw-btn-detener'
    stopButton.title = 'Detener el paso de luz'
    stopButton.style.cssText =
      'background:#ef4444; color:#ffffff; border:1px solid #b91c1c; border-radius:4px; font-weight:800; font-size:10px; padding:3px 9px; cursor:pointer; text-transform:uppercase; margin-left:6px; margin-right:4px; display:inline-flex; align-items:center; gap:4px; line-height:1.2; box-shadow:0 1px 3px rgba(0,0,0,0.25); flex-shrink:0;'
    stopButton.textContent = '■ DETENER LUZ'

    const closeButton = document.createElement('button')
    closeButton.type = 'button'
    closeButton.className = 'tw-close-btn'
    closeButton.title = 'Apagar linterna y cerrar trazabilidad'
    closeButton.textContent = '✕'
    h.append(ic, title, stopButton, closeButton)

    const body = document.createElement('div')
    body.className = 'tw-b'

    const head = document.createElement('div')
    head.className = 'tw-row-head'
    const headLbl = document.createElement('small')
    headLbl.textContent = 'SEÑAL Y ORIGEN'
    const badge = document.createElement('span')
    badge.className = `tw-badge ${datos.potencia != null ? 'pon' : 'opt'}`
    badge.textContent = datos.potencia != null ? 'SEÑAL ACTIVA' : 'TRAZA ÓPTICA'
    head.append(headLbl, badge)

    const origin = document.createElement('b')
    origin.className = 'tw-origin-title'
    origin.style.color = colorHex
    origin.textContent = String(datos.origen || 'Hilo / Puerto óptico')

    const meta = document.createElement('div')
    meta.className = 'tw-meta-line'
    const potEm = document.createElement('em')
    potEm.append(document.createTextNode('Potencia: '))
    const potStrong = document.createElement('strong')
    potStrong.textContent = potStr
    potEm.appendChild(potStrong)
    const pill = document.createElement('span')
    pill.className = 'tw-color-pill'
    pill.style.background = colorHex
    meta.append(potEm, pill)

    const traj = document.createElement('div')
    traj.className = 'tw-trajectory'
    const trajLbl = document.createElement('small')
    trajLbl.textContent = 'RECORRIDO ÓPTICO:'
    const steps = document.createElement('div')
    steps.className = 'tw-steps-list'
    if (items.length) {
      items.forEach((it, idx) => steps.appendChild(filaPaso(it, idx)))
    } else {
      const empty = document.createElement('div')
      empty.className = 'tw-step-empty'
      empty.textContent = 'Trazabilidad óptica directa'
      steps.appendChild(empty)
    }
    traj.append(trajLbl, steps)
    body.append(head, origin, meta, traj)

    const grip = document.createElement('div')
    grip.className = 'tw-resize-grip'
    grip.title = 'Arrastrar para redimensionar'
    grip.style.cssText =
      'position:absolute; right:2px; bottom:2px; width:12px; height:12px; pointer-events:none; opacity:0.4; font-size:10px; line-height:10px; text-align:right;'
    grip.textContent = '◢'
    win.replaceChildren(h, body, grip)
    win.classList.remove('hidden')

    stopButton.onclick = (e) => {
      e.preventDefault()
      e.stopPropagation()
      apagar()
    }
    stopButton.onmouseenter = () => {
      stopButton.style.background = '#dc2626'
    }
    stopButton.onmouseleave = () => {
      stopButton.style.background = '#ef4444'
    }

    closeButton.onclick = (e) => {
      e.preventDefault()
      e.stopPropagation()
      apagar()
    }
  }

  function ocultarVentanaTorch(): void {
    const islands = getUiBridge()
    if (islands && typeof islands.closeTrace === 'function') {
      islands.closeTrace()
    }
    const win = document.getElementById('torchWin')
    if (win) win.classList.add('hidden')
  }

  function activar(info: LuzActivarInput): void {
    estado.activa = true
    estado.direccion = normalizarDireccionLuz(info.direccion, info.dir)
    estado.origen = info.origen || 'Fibra óptica'
    estado.color = info.color || '#22c55e'
    estado.potencia =
      info.potencia != null ? info.potencia : info.potVal != null ? info.potVal : null
    estado.items = info.items || []
    estado.cableIds = (info.cableIds || []).map(Number).filter(Number.isFinite)
    estado.nodosIds = (info.nodosIds || []).map(Number).filter(Number.isFinite)
    estado.connKeys = info.connKeys ? Array.from(info.connKeys) : []
    estado.litFibers = Array.isArray(info.litFibers) ? info.litFibers.map(Number) : []
    estado.litPorts = Array.isArray(info.litPorts) ? info.litPorts.map(Number) : []
    estado.cableId = info.cableId != null ? Number(info.cableId) : null
    estado.hiloNum = info.hiloNum != null ? Number(info.hiloNum) : null
    estado.fibraId = info.fibraId != null ? Number(info.fibraId) : null
    estado.hilosIluminados = normalizarHilosIluminados(info.hilosIluminados)
    estado.fuente = info.fuente || null

    mostrarVentanaTorch(estado)

    if (typeof FTTHMapa.iluminarTraza === 'function') {
      void FTTHMapa.iluminarTraza(estado.cableIds)
    }

    appEvents.emit('ftth:luz-actualizada', { ...estado })
  }

  function apagar(): void {
    // Evita recursión cuando closeTrace notifica de vuelta a apagar().
    if (apagando) return
    apagando = true
    try {
      estado.activa = false
      estado.direccion = null
      estado.origen = ''
      estado.potencia = null
      estado.items = []
      estado.cableIds = []
      estado.nodosIds = []
      estado.litFibers = []
      estado.litPorts = []
      estado.cableId = null
      estado.hiloNum = null
      estado.fibraId = null
      estado.hilosIluminados = []
      estado.fuente = null

      ocultarVentanaTorch()

      if (typeof FTTHMapa.limpiarTraza === 'function') {
        FTTHMapa.limpiarTraza()
      }

      appEvents.emit('ftth:luz-apagada')
    } finally {
      apagando = false
    }
  }

  function toggleComunicacion(): boolean {
    estado.commOn = !estado.commOn
    appEvents.emit('ftth:comunicacion-toggle', { commOn: estado.commOn })
    return estado.commOn
  }

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.origin !== window.location.origin) return
    const msg = (event.data || {}) as PopV25MessageData
    if (msg.source !== 'mapolt-pop-v25') return

    if (msg.type === 'torch-lock') {
      const p = msg.payload || {}
      activar({
        direccion: normalizarDireccionLuz(null, p.dir),
        origen: p.origin || 'Armario OLT / Equipo',
        color: p.color || '#f59e0b',
        potencia: p.potVal,
        cableIds: p.cableIds || [],
        nodosIds: p.nodosIds || [],
        cableId: p.cableId,
        hiloNum: p.hiloNum,
        fibraId: p.fibraId || null,
        litFibers: p.litFibers || [],
        litPorts: p.litPorts || [],
        connKeys: p.connKeys || [],
        hilosIluminados: p.hilosIluminados || [],
        fuente: 'armario',
        items: p.items || [],
      })
    } else if (msg.type === 'torch-unlock') {
      apagar()
    } else if (msg.type === 'comm-toggle') {
      estado.commOn = Boolean(msg.payload?.commOn)
      appEvents.emit('ftth:comunicacion-toggle', { commOn: estado.commOn })
    }
  })

  return {
    activar,
    apagar,
    toggleComunicacion,
    getEstado: () => ({ ...estado }),
    mostrarVentanaTorch,
    ocultarVentanaTorch,
    isPuertoIluminado: (puertoId) => esPuertoIluminado(estado, puertoId),
    isFibraIluminada: (fibraId) => esFibraIluminada(estado, fibraId),
    isHiloIluminado: (cableId, hiloNum) => esHiloIluminado(estado, cableId, hiloNum),
    isCableIluminado: (cableId) => esCableIluminado(estado, cableId),
    isEmpalmeIluminado: (empalmeId) => esEmpalmeIluminado(estado, empalmeId),
  }
}

export const FTTHLuzGlobal: LuzGlobalPublicApi = crearFTTHLuzGlobal()
