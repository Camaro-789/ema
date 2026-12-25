/**
 * popPapel.ts
 * Orquestador modular del papel dinámico de Caja/Manga (OZMap v7).
 * Migrado desde `frontend/js/ftth-pop-papel.js` a TypeScript estricto.
 *
 * NOTA: `FTTHPopPapel` se exporta como objeto plano mutable (sin Object.freeze)
 * para que `frontend/js/pop/entrada.js` pueda envolver `abrir` al montar el armario.
 */
import { FTTHFusiones } from '@/lib/diagrama/fusiones'
import { appEvents } from '@/lib/events/appEvents'
import { legacyContext } from '@/lib/legacy/registry'
import { FTTHMapa } from '@/lib/map/mapa'
import { currentProject } from '@/lib/project/currentProject'
import { dialogs } from '@/lib/ui/dialogs'
import { showToast } from '@/lib/ui/toast'
import { crearConexionesCaja } from './conexiones'
import {
  apiUrl,
  construirShellModal,
  createOzOverlayController,
  popEl,
  popOpt,
} from './domHelpers'
import type { PopPapelHooks, PopPapelState } from './domTypes'
import { crearPanelDerechoV7 } from './panelDerecho'
import {
  agruparCablesDeNodo,
  depurarPuntosMapa,
  divisionTipo,
  esTipoAC,
  soltarAnclasAutoMapa,
  tituloCategoria,
} from './popPapelPure'
import type {
  CatalogoTipoItem,
  CatalogosCaja,
  EtiquetaCatalogoItem,
  LienzoServidorDto,
  PopCableDivisibleDto,
  PopNodoDto,
  Pos2D,
  TorchTraceState,
  UndoAction,
  Waypoint,
} from './types'
import { crearVistasCaja } from './vistas'

interface TiposServiceApi {
  getTipos?: (categoria: string) => Promise<CatalogoTipoItem[]>
}

interface InspectorServiceApi {
  abrir?: (id: number | string, opts?: Record<string, unknown>) => Promise<void> | void
}

interface LuzGlobalApi {
  getEstado?: () => TorchTraceState | null | undefined
  activar?: (trace: TorchTraceState) => void
  apagar?: () => void
}

interface FlagsApi {
  pop_v25_enabled?: boolean
}

interface SavedCajaLocalState {
  cablePositions?: Record<string, Pos2D>
  devicePositions?: Record<string, Pos2D>
  closedBuffers?: string[]
  connectionWaypoints?: Record<string, Waypoint[]>
  activeTab?: string
  zoom?: number
}

function getTiposService(): TiposServiceApi | null {
  const s = legacyContext.services.tipos
  return s && typeof s === 'object' ? (s as TiposServiceApi) : null
}

function getFibraInspector(): InspectorServiceApi | null {
  const s = legacyContext.services.fibraInspector
  return s && typeof s === 'object' ? (s as InspectorServiceApi) : null
}

function getSplitterInspector(): InspectorServiceApi | null {
  const s = legacyContext.services.splitterInspector
  return s && typeof s === 'object' ? (s as InspectorServiceApi) : null
}

function getLuzGlobal(): LuzGlobalApi | null {
  const m = legacyContext.modules.FTTHLuzGlobal
  return m && typeof m === 'object' ? (m as LuzGlobalApi) : null
}

function getFlags(): FlagsApi | null {
  const m = legacyContext.modules.FTTH_FLAGS
  return m && typeof m === 'object' ? (m as FlagsApi) : null
}

function getAbrirPopNativo(): ((id: number | string, opts?: Record<string, unknown>) => void) | null {
  const fn = legacyContext.modules.abrirPopNativo
  return typeof fn === 'function'
    ? (fn as (id: number | string, opts?: Record<string, unknown>) => void)
    : null
}

function getConnKeysList(keys: Set<string> | string[] | undefined): string[] {
  if (!keys) return []
  return Array.isArray(keys) ? keys : Array.from(keys)
}

export interface PopPapelPublicApi {
  abrir: (id: number | string, opciones?: Record<string, unknown>) => void
  cerrar: () => void
  toggleBufferUI: (headerEl: HTMLElement) => void
  recargarNodoActual: () => Promise<void>
  limpiarCache: () => void
  ejecutarUndo: () => Promise<void>
  ejecutarRedo: () => Promise<void>
  undo: () => Promise<void>
  redo: () => Promise<void>
  __nativoHooked?: boolean
}

function crearFTTHPopPapel(): PopPapelPublicApi {
  const MAX_HISTORY = 40
  let cachedCatalogPromise: Promise<CatalogosCaja> | null = null
  let temporizadorLienzo: ReturnType<typeof setTimeout> | undefined

  const state: PopPapelState = {
    modal: null,
    activeTab: 'rack',
    zoom: 1,
    lampOn: false,
    torchDirection: null,
    dragging: null,
    current: null,
    nodeData: null,
    splitterTypes: [],
    catalogTypes: {},
    cablePositions: {},
    devicePositions: {},
    closedBuffers: new Set(),
    connectionWaypoints: {},
    activeLineKey: null,
    activeTool: null,
    activeTorchKeys: new Set(),
    activeTorchTrace: null,
    currentTorchSeq: 0,
    commOn: false,
    showPowerBadges: false,
    activeRightTab: null,
    isWinMaximized: false,
    savedWinRect: null,
    boxPropsData: null,
    boxCatalogoTags: [],
    nodeCache: new Map(),
    undoStack: [],
    redoStack: [],
    connectionSelection: null,
  }

  const overlays = createOzOverlayController(() => state.dragging)
  const vistas = crearVistasCaja(state)

  function mostrarAviso(message: string, type?: 'info' | 'success' | 'warning' | 'error'): void {
    showToast(message, type || 'info')
  }

  async function confirmarAccion(
    message: string,
    opts?: { title?: string; confirmLabel?: string; danger?: boolean; cancelLabel?: string }
  ): Promise<boolean> {
    return dialogs.confirm({ title: 'Confirmar acción', message, ...opts })
  }

  function storageKeyCaja(): string | null {
    return state.current?.id ? `mapolt_pop_caja_state_${String(state.current.id)}` : null
  }

  function lienzoPapel(): LienzoServidorDto | null {
    if (!state.current?.id) return null
    return {
      vista: 'papel',
      devicePositions: state.devicePositions,
      cablePositions: state.cablePositions,
      connectionWaypoints: state.connectionWaypoints,
      zoom: state.zoom,
      guardado: new Date().toISOString(),
    }
  }

  async function guardarLienzo(lienzo: LienzoServidorDto | null): Promise<boolean> {
    if (!state.current?.id || !lienzo) return false
    try {
      const response = await fetch(apiUrl(`/api/elementos/${state.current.id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propiedades_instancia: { diagrama_lienzo: lienzo } }),
      })
      return response.ok
    } catch (error) {
      console.warn('No se pudo guardar el lienzo en el servidor:', error)
      return false
    }
  }

  function programarGuardadoLienzoPapel(): void {
    if (!state.current?.id) return
    if (String(state.current.categoria || '').toLowerCase() === 'armario') return
    if (temporizadorLienzo !== undefined) clearTimeout(temporizadorLienzo)
    temporizadorLienzo = setTimeout(() => {
      void guardarLienzo(lienzoPapel())
    }, 1200)
  }

  function guardarEstadoCaja(): void {
    const key = storageKeyCaja()
    if (!key) return
    try {
      const world = state.modal?.querySelector('#pop-paper-world')
      const sc = world?.parentElement
      const saved = {
        cablePositions: state.cablePositions,
        devicePositions: state.devicePositions,
        closedBuffers: Array.from(state.closedBuffers),
        connectionWaypoints: state.connectionWaypoints,
        activeTab: state.activeTab,
        zoom: state.zoom,
        scroll: sc ? { l: sc.scrollLeft, t: sc.scrollTop } : null,
      }
      localStorage.setItem(key, JSON.stringify(saved))
      programarGuardadoLienzoPapel()
    } catch (e) {
      console.warn('Error guardando estado de caja/manga:', e)
    }
  }

  function cargarEstadoCaja(id: number | string): SavedCajaLocalState | null {
    try {
      const raw = localStorage.getItem(`mapolt_pop_caja_state_${String(id)}`)
      if (raw) return JSON.parse(raw) as SavedCajaLocalState
    } catch {
      // storage no disponible o corrupto
    }
    return null
  }

  function adoptarLienzoServidor(datos: PopNodoDto | null): boolean {
    const lienzo = datos?.nodo?.propiedades_instancia?.diagrama_lienzo
    if (!lienzo || lienzo.vista !== 'papel') return false
    const localVacio =
      !Object.keys(state.devicePositions).length && !Object.keys(state.cablePositions).length
    if (!localVacio) return false
    state.devicePositions = lienzo.devicePositions || {}
    state.cablePositions = lienzo.cablePositions || {}
    state.connectionWaypoints = lienzo.connectionWaypoints || {}
    depurarPuntosMapa(state.connectionWaypoints)
    const escala = Number(lienzo.zoom)
    if (escala) state.zoom = Math.min(2.5, Math.max(0.25, escala))
    return true
  }

  function actualizarBotonesUndoRedo(): void {
    if (!state.modal) return
    const btnUndo = state.modal.querySelector<HTMLElement>('[data-tool="undo"]')
    const btnRedo = state.modal.querySelector<HTMLElement>('[data-tool="redo"]')
    if (btnUndo) {
      btnUndo.style.opacity = state.undoStack.length > 0 ? '1' : '0.4'
      btnUndo.style.cursor = state.undoStack.length > 0 ? 'pointer' : 'default'
      btnUndo.title = state.undoStack.length > 0 ? `Deshacer (${state.undoStack.length})` : 'Deshacer (Ctrl+Z)'
    }
    if (btnRedo) {
      btnRedo.style.opacity = state.redoStack.length > 0 ? '1' : '0.4'
      btnRedo.style.cursor = state.redoStack.length > 0 ? 'pointer' : 'default'
      btnRedo.title = state.redoStack.length > 0 ? `Rehacer (${state.redoStack.length})` : 'Rehacer (Ctrl+Y)'
    }
  }

  function pushUndo(action: UndoAction): void {
    state.redoStack.length = 0
    state.undoStack.push(action)
    if (state.undoStack.length > MAX_HISTORY) state.undoStack.shift()
    actualizarBotonesUndoRedo()
  }

  async function obtenerCatalogos(): Promise<CatalogosCaja> {
    if (cachedCatalogPromise) return cachedCatalogPromise
    const srv = getTiposService()
    const safeGet = async (cat: string): Promise<CatalogoTipoItem[]> => {
      if (!srv?.getTipos) return []
      try {
        const res = await srv.getTipos(cat)
        return Array.isArray(res) ? res : []
      } catch {
        return []
      }
    }
    cachedCatalogPromise = (async () => {
      const [splitter, odf, olt, switches] = await Promise.all([
        safeGet('splitter'),
        safeGet('odf'),
        safeGet('olt'),
        safeGet('switches'),
      ])
      return { splitter, odf, olt, switches }
    })()
    return cachedCatalogPromise
  }

  function ensureModal(): HTMLDivElement {
    if (state.modal) return state.modal
    const m = document.createElement('div')
    m.id = 'pop-papel-modal'
    m.className = 'hidden'
    document.body.appendChild(m)
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.modal && !state.modal.classList.contains('hidden')) {
        cerrar()
      }
    })
    state.modal = m
    return m
  }

  function applyZoom(): void {
    const world = state.modal?.querySelector<HTMLElement>('#pop-paper-world')
    if (world) world.style.transform = `scale(${state.zoom})`
  }

  function centrarLienzo(): void {
    const world = state.modal?.querySelector<HTMLElement>('#pop-paper-world')
    const scrollContainer = world?.parentElement
    if (!world || !scrollContainer) return
    const items = Array.from(world.querySelectorAll<HTMLElement>('.pop-paper-cable, .pop-paper-device'))
    if (!items.length) return

    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    items.forEach((el) => {
      const x = parseFloat(el.style.left) || 0
      const y = parseFloat(el.style.top) || 0
      const w = el.offsetWidth || 120
      const h = el.offsetHeight || 120
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x + w > maxX) maxX = x + w
      if (y + h > maxY) maxY = y + h
    })

    if (minX < 800 || minY < 600) {
      const curCenterX = (minX + maxX) / 2
      const curCenterY = (minY + maxY) / 2
      const dx = Math.round(1900 - curCenterX)
      const dy = Math.round(1400 - curCenterY)
      Object.keys(state.cablePositions).forEach((k) => {
        const p = state.cablePositions[k]
        if (p && typeof p.x === 'number') state.cablePositions[k] = { x: p.x + dx, y: p.y + dy }
      })
      Object.keys(state.devicePositions).forEach((k) => {
        const p = state.devicePositions[k]
        if (p && typeof p.x === 'number') state.devicePositions[k] = { x: p.x + dx, y: p.y + dy }
      })
      Object.keys(state.connectionWaypoints).forEach((k) => {
        if (Array.isArray(state.connectionWaypoints[k])) {
          state.connectionWaypoints[k] = state.connectionWaypoints[k].map((w) => ({
            ...w,
            x: w.x + dx,
            y: w.y + dy,
          }))
        }
      })
      items.forEach((el) => {
        const curX = parseFloat(el.style.left) || 0
        const curY = parseFloat(el.style.top) || 0
        const x = curX < 1200 ? curX + dx : curX
        const y = curY < 900 ? curY + dy : curY
        el.style.left = `${x}px`
        el.style.top = `${y}px`
        const kind = el.dataset.dragItem
        if (kind === 'cable') {
          if (el.dataset.itemId) state.cablePositions[el.dataset.itemId] = { x, y }
          if (el.dataset.cableId) state.cablePositions[el.dataset.cableId] = { x, y }
        } else if (kind === 'device' && el.dataset.itemId) {
          state.devicePositions[String(Number(el.dataset.itemId))] = { x, y }
        }
      })
      minX += dx
      maxX += dx
      minY += dy
      maxY += dy
      conexiones.dibujarConexiones()
      guardarEstadoCaja()
    }

    const contentCenterX = (minX + maxX) / 2
    const contentCenterY = (minY + maxY) / 2
    const viewW = scrollContainer.clientWidth || window.innerWidth || 1200
    const viewH = scrollContainer.clientHeight || window.innerHeight || 800
    scrollContainer.scrollLeft = Math.max(0, Math.round(contentCenterX * state.zoom - viewW / 2))
    scrollContainer.scrollTop = Math.max(0, Math.round(contentCenterY * state.zoom - viewH / 2))
  }

  function setZoom(value: number, anchorClientPoint?: { clientX?: number; clientY?: number }): void {
    const oldZoom = state.zoom || 1
    const newZoom = Math.min(2.5, Math.max(0.25, value))
    if (Math.abs(newZoom - oldZoom) < 0.001) return

    const scrollContainer = state.modal?.querySelector<HTMLElement>('#pop-paper-dyn')
    if (!scrollContainer) {
      state.zoom = newZoom
      applyZoom()
      conexiones.dibujarConexiones()
      guardarEstadoCaja()
      return
    }

    const cRect = scrollContainer.getBoundingClientRect()
    const anchorX =
      anchorClientPoint?.clientX != null ? anchorClientPoint.clientX - cRect.left : cRect.width / 2
    const anchorY =
      anchorClientPoint?.clientY != null ? anchorClientPoint.clientY - cRect.top : cRect.height / 2
    const worldX = (scrollContainer.scrollLeft + anchorX) / oldZoom
    const worldY = (scrollContainer.scrollTop + anchorY) / oldZoom

    state.zoom = newZoom
    applyZoom()
    scrollContainer.scrollLeft = Math.max(0, worldX * newZoom - anchorX)
    scrollContainer.scrollTop = Math.max(0, worldY * newZoom - anchorY)
    conexiones.dibujarConexiones()
    guardarEstadoCaja()
  }

  const hooks: PopPapelHooks = {
    render: () => render(),
    dibujarConexiones: () => conexiones.dibujarConexiones(),
    cargarNodo: () => cargarNodo(),
    guardarEstadoCaja,
    lienzoPapel,
    pushUndo,
    actualizarBotonesUndoRedo,
    abrir: (id, opciones) => abrir(id, opciones),
    cerrar: () => cerrar(),
    mostrarAviso,
    confirmarAccion,
    renderTab: (category) => vistas.renderTab(category),
  }

  const panelV7 = crearPanelDerechoV7(state, hooks)
  const conexiones = crearConexionesCaja(state, hooks)

  async function cargarNodo(): Promise<void> {
    if (!state.current?.id) return
    const [response, cats] = await Promise.all([
      fetch(apiUrl(`/api/elementos/${state.current.id}/nodo`), { cache: 'no-store' }),
      obtenerCatalogos(),
    ])
    if (!response.ok) throw new Error('No se pudo cargar el diagrama del nodo.')
    const data = (await response.json()) as PopNodoDto
    state.nodeData = data
    state.nodeCache.set(state.current.id, data)
    adoptarLienzoServidor(state.nodeData)
    state.splitterTypes = cats.splitter || []
    state.catalogTypes = cats || {}
    render()
    conexiones.sincronizarLuzGlobal()
    setTimeout(centrarLienzo, 60)
  }

  async function ejecutarUndo(): Promise<void> {
    if (!state.undoStack.length) {
      mostrarAviso('No hay acciones previas para deshacer.', 'info')
      return
    }
    if (!state.current?.id) return
    const act = state.undoStack.pop()
    if (!act) return
    try {
      if (act.type === 'crear_conexion') {
        if (act.empalmeId) {
          await fetch(apiUrl(`/api/elementos/${state.current.id}/empalmes/${act.empalmeId}`), {
            method: 'DELETE',
          })
        }
        state.redoStack.push(act)
        state.nodeCache.delete(state.current.id)
        await cargarNodo()
        mostrarAviso('↶ Deshecho: conexión eliminada.', 'info')
      } else if (act.type === 'borrar_conexion') {
        const res = await fetch(apiUrl(`/api/elementos/${state.current.id}/empalmes`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(act.payload),
        })
        const rec = (await res.json().catch(() => ({}))) as { id?: number | string }
        act.nuevoEmpalmeId = rec.id
        state.redoStack.push(act)
        state.nodeCache.delete(state.current.id)
        await cargarNodo()
        mostrarAviso('↶ Deshecho: conexión restaurada.', 'info')
      } else if (act.type === 'mover') {
        if (act.kind === 'cable') {
          state.cablePositions[String(act.id)] = { ...act.oldPos }
          if (act.cableId) state.cablePositions[String(act.cableId)] = { ...act.oldPos }
        } else if (act.kind === 'device') {
          state.devicePositions[String(act.id)] = { ...act.oldPos }
        }
        state.redoStack.push(act)
        guardarEstadoCaja()
        render()
        mostrarAviso('↶ Deshecho: elemento reposicionado.', 'info')
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      mostrarAviso(`Error al deshacer: ${msg}`, 'error')
    } finally {
      actualizarBotonesUndoRedo()
    }
  }

  async function ejecutarRedo(): Promise<void> {
    if (!state.redoStack.length) {
      mostrarAviso('No hay acciones para rehacer.', 'info')
      return
    }
    if (!state.current?.id) return
    const act = state.redoStack.pop()
    if (!act) return
    try {
      if (act.type === 'crear_conexion') {
        const res = await fetch(apiUrl(`/api/elementos/${state.current.id}/empalmes`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(act.payload),
        })
        const rec = (await res.json().catch(() => ({}))) as { id?: number | string }
        act.empalmeId = rec.id
        state.undoStack.push(act)
        state.nodeCache.delete(state.current.id)
        await cargarNodo()
        mostrarAviso('↷ Rehecho: conexión restaurada.', 'info')
      } else if (act.type === 'borrar_conexion') {
        const idABorrar = act.nuevoEmpalmeId || act.empalmeId
        if (idABorrar) {
          await fetch(apiUrl(`/api/elementos/${state.current.id}/empalmes/${idABorrar}`), {
            method: 'DELETE',
          })
        }
        state.undoStack.push(act)
        state.nodeCache.delete(state.current.id)
        await cargarNodo()
        mostrarAviso('↷ Rehecho: conexión eliminada nuevamente.', 'info')
      } else if (act.type === 'mover') {
        if (act.kind === 'cable') {
          state.cablePositions[String(act.id)] = { ...act.newPos }
          if (act.cableId) state.cablePositions[String(act.cableId)] = { ...act.newPos }
        } else if (act.kind === 'device') {
          state.devicePositions[String(act.id)] = { ...act.newPos }
        }
        state.undoStack.push(act)
        guardarEstadoCaja()
        render()
        mostrarAviso('↷ Rehecho: elemento movido.', 'info')
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      mostrarAviso(`Error al rehacer: ${msg}`, 'error')
    } finally {
      actualizarBotonesUndoRedo()
    }
  }

  function autoLayoutDiagram(): void {
    if (!state.nodeData) return
    const cables = agruparCablesDeNodo(state.nodeData.hilos)
    let entIdx = 0
    let salIdx = 0
    cables.forEach((c) => {
      const pKey = c.key || String(c.id)
      const pos: Pos2D =
        c.lado === 'salida'
          ? { x: 2140, y: 1260 + salIdx++ * 200 }
          : { x: 1520, y: 1260 + entIdx++ * 200 }
      state.cablePositions[pKey] = pos
      state.cablePositions[String(c.id)] = pos
    })
    ;(state.nodeData.dispositivos || []).forEach((d, idx) => {
      state.devicePositions[String(d.id ?? '')] = {
        x: 1820 + (idx % 2) * 220,
        y: 1280 + Math.floor(idx / 2) * 240,
      }
    })
    state.connectionWaypoints = {}
    guardarEstadoCaja()
    render()
    mostrarAviso(
      'Diagrama auto-ordenado: entradas a la izquierda, splitters al centro y salidas a la derecha.',
      'success'
    )
  }

  async function actualizarCable(cableId: number, payload: Record<string, unknown>): Promise<unknown> {
    const response = await fetch(apiUrl(`/api/elementos/${cableId}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = (await response.json().catch(() => ({}))) as { detail?: string }
    if (!response.ok) throw new Error(data.detail || 'No se pudo anclar el cable real.')
    return data
  }

  async function dividirCable(cableId: number, item: PopCableDivisibleDto, lado: string): Promise<unknown> {
    if (!state.current?.id) return null
    const sangrar = await confirmarAccion(
      'El cable pasa por este nodo. ¿Desea sangrarlo en lugar de cortarlo?',
      { title: 'Incorporar cable', confirmLabel: 'Sangrar', cancelLabel: 'Cortar' }
    )
    const modo = sangrar ? 'sangrado' : 'corte'
    const response = await fetch(apiUrl(`/api/elementos/${state.current.id}/cables/${cableId}/dividir`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        modo,
        fibras: modo === 'sangrado' ? (item.fibras || []).map((fiber) => fiber.id) : [],
        lado,
      }),
    })
    const data = (await response.json().catch(() => ({}))) as { detail?: string }
    if (!response.ok) throw new Error(data.detail || 'No se pudo incorporar el cable real.')
    return data
  }

  async function borrarCable(cableId: number, cableSide?: string, cableKey?: string): Promise<void> {
    if (!state.current?.id || !cableId) return
    const cId = Number(cableId)
    const allCables = [
      ...(state.nodeData?.cables_entrada || []),
      ...(state.nodeData?.cables_salida || []),
      ...(state.nodeData?.cables || []),
    ]
    const cable = allCables.find((c) => Number(c.id) === cId)
    const nombreCable = cable ? cable.nombreVisible || cable.nombre || `#${cId}` : `#${cId}`
    const sideSuffix = cableSide ? ` (${cableSide.toUpperCase()})` : ''

    const conns = (state.nodeData?.empalmes || []).filter(
      (e) =>
        Number(e.fibra_a_cable_id) === cId ||
        Number(e.fibra_b_cable_id) === cId ||
        Number(e.propiedades?.cable_id) === cId ||
        Number(e.propiedades?.cable_a_id) === cId ||
        Number(e.propiedades?.cable_b_id) === cId
    )
    if (conns.length > 0) {
      mostrarAviso(
        `⚠️ No se puede eliminar el cable "${nombreCable}": tiene ${conns.length} conexión(es) activa(s) en este diagrama. Debes desconectar sus hilos primero.`,
        'error'
      )
      return
    }

    if (
      !(await confirmarAccion(`¿Desea quitar el cable ${nombreCable}${sideSuffix} de este nodo?`, {
        title: 'Quitar cable',
        confirmLabel: 'Quitar',
        danger: true,
      }))
    ) {
      return
    }

    try {
      const response = await fetch(apiUrl(`/api/elementos/${state.current.id}/cables/${cId}`), {
        method: 'DELETE',
      })
      const data = (await response.json().catch(() => ({}))) as { detail?: string }
      if (!response.ok) throw new Error(data.detail || 'No se pudo quitar el cable del nodo.')

      state.nodeCache.delete(state.current.id)
      delete state.cablePositions[String(cId)]
      if (cableKey) delete state.cablePositions[cableKey]
      guardarEstadoCaja()
      mostrarAviso(`Cable ${nombreCable} quitado del nodo.`, 'success')
      await cargarNodo()
    } catch (err) {
      mostrarAviso(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  async function borrarDispositivo(deviceId: number): Promise<void> {
    if (!state.current?.id || !deviceId) return
    const dId = Number(deviceId)
    const dev = (state.nodeData?.dispositivos || []).find((d) => Number(d.id) === dId)
    const nombreDev = dev ? dev.serie || `Splitter #${dId}` : `Splitter #${dId}`

    const outPorts = (state.nodeData?.puertos || []).filter(
      (p) => Number(p.dispositivo_id) === dId && String(p.direccion || '').toUpperCase() === 'OUT'
    )
    const outPortIds = new Set(outPorts.map((p) => Number(p.id)))
    if (outPortIds.size > 0) {
      const empalmesOut = (state.nodeData?.empalmes || []).filter(
        (e) =>
          outPortIds.has(Number(e.puerto_id)) ||
          outPortIds.has(Number(e.puerto_origen_id)) ||
          (e.fibra_a_id != null && outPortIds.has(-Number(e.fibra_a_id))) ||
          (e.fibra_b_id != null && outPortIds.has(-Number(e.fibra_b_id)))
      )
      if (empalmesOut.length > 0) {
        const dependientes: string[] = []
        empalmesOut.forEach((emp) => {
          let otroPid: number | null = null
          if (emp.propiedades?.puerto_b_id) otroPid = Number(emp.propiedades.puerto_b_id)
          else if (
            emp.fibra_a_id != null &&
            outPortIds.has(-Number(emp.fibra_a_id)) &&
            Number(emp.fibra_b_id) < 0
          ) {
            otroPid = -Number(emp.fibra_b_id)
          } else if (
            emp.fibra_b_id != null &&
            outPortIds.has(-Number(emp.fibra_b_id)) &&
            Number(emp.fibra_a_id) < 0
          ) {
            otroPid = -Number(emp.fibra_a_id)
          }
          if (otroPid) {
            const otroPuerto = (state.nodeData?.puertos || []).find((p) => Number(p.id) === otroPid)
            if (otroPuerto && Number(otroPuerto.dispositivo_id) !== dId) {
              const otroDev = (state.nodeData?.dispositivos || []).find(
                (d) => Number(d.id) === Number(otroPuerto.dispositivo_id)
              )
              const n = otroDev ? otroDev.serie || `Splitter #${String(otroDev.id ?? '')}` : 'Splitter'
              if (!dependientes.includes(n)) dependientes.push(n)
            }
          }
        })
        if (dependientes.length > 0) {
          mostrarAviso(
            `⚠️ No se puede eliminar ${nombreDev}: el splitter '${dependientes.join(', ')}' depende de sus salidas (OUT). Debes eliminar primero los splitters dependientes.`,
            'error'
          )
        } else {
          mostrarAviso(
            `⚠️ No se puede eliminar ${nombreDev}: tiene ${empalmesOut.length} conexión(es) activa(s) en sus salidas (OUT) hacia clientes o cables. Debes desconectar o eliminar primero los elementos que dependen de él.`,
            'error'
          )
        }
        return
      }
    }

    if (
      !(await confirmarAccion(`¿Desea eliminar ${nombreDev}? Se liberará su conexión de entrada.`, {
        title: 'Eliminar equipo',
        confirmLabel: 'Eliminar',
        danger: true,
      }))
    ) {
      return
    }

    try {
      const response = await fetch(apiUrl(`/api/elementos/${state.current.id}/dispositivos/${dId}`), {
        method: 'DELETE',
      })
      const data = (await response.json().catch(() => ({}))) as { detail?: string }
      if (!response.ok) throw new Error(data.detail || 'No se pudo eliminar el dispositivo.')

      state.nodeCache.delete(state.current.id)
      delete state.devicePositions[String(dId)]
      guardarEstadoCaja()

      if (state.nodeData) {
        if (Array.isArray(state.nodeData.dispositivos)) {
          state.nodeData.dispositivos = state.nodeData.dispositivos.filter((d) => Number(d.id) !== dId)
        }
        const devPorts = (state.nodeData.puertos || []).filter((p) => Number(p.dispositivo_id) === dId)
        const portIds = new Set(devPorts.map((p) => Number(p.id)))
        if (Array.isArray(state.nodeData.puertos)) {
          state.nodeData.puertos = state.nodeData.puertos.filter((p) => Number(p.dispositivo_id) !== dId)
        }
        if (Array.isArray(state.nodeData.empalmes)) {
          state.nodeData.empalmes = state.nodeData.empalmes.filter(
            (e) =>
              !portIds.has(Number(e.puerto_id)) &&
              !portIds.has(Number(e.puerto_origen_id)) &&
              !(e.fibra_a_id != null && portIds.has(-Number(e.fibra_a_id))) &&
              !(e.fibra_b_id != null && portIds.has(-Number(e.fibra_b_id)))
          )
        }
      }

      render()
      conexiones.dibujarConexiones()
      mostrarAviso(`${nombreDev} eliminado correctamente.`, 'success')
      await cargarNodo()
    } catch (err) {
      mostrarAviso(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  async function editarDispositivo(deviceId: number | string): Promise<void> {
    const device = (state.nodeData?.dispositivos || []).find((item) => String(item.id) === String(deviceId))
    if (!device || device.id == null) return
    const inspector = getSplitterInspector()
    if (!inspector?.abrir) {
      mostrarAviso('El inspector de splitter no está disponible.', 'error')
      return
    }
    const elemId = state.current?.id ? Number(state.current.id) : null
    await inspector.abrir(device.id, {
      elemId,
      onUpdated: async () => {
        try {
          if (elemId) state.nodeCache.delete(elemId)
          await cargarNodo()
        } catch (err) {
          console.warn('No se pudo refrescar el nodo tras editar el splitter:', err)
        }
      },
    })
  }

  function mostrarSelectorSplitter(): void {
    const srv = getTiposService()
    if (!srv?.getTipos) {
      mostrarAviso('No está disponible el catálogo de tipos de splitter.', 'error')
      return
    }
    srv
      .getTipos('splitter')
      .then((tipos) => {
        const shell = state.modal?.querySelector('.pop-paper-shell')
        if (!shell) return
        const disponibles = Array.isArray(tipos) ? tipos : []
        const salidasSplitter = (t: CatalogoTipoItem): number => {
          const p = t.propiedades || {}
          if (p.salidas) return Number(p.salidas)
          const rel = String(p.relacion_division || p.division || t.nombre_id || '')
          const m = rel.match(/(\d+)\s*[xX:]\s*(\d+)/)
          if (m) return Number(m[2])
          const num = rel.match(/\d+/)
          return num ? Number(num[0]) : 999
        }
        const af = disponibles
          .filter((tipo) => !esTipoAC(tipo))
          .sort(
            (a, b) =>
              salidasSplitter(a) - salidasSplitter(b) || String(a.nombre_id).localeCompare(String(b.nombre_id))
          )
        const ac = disponibles
          .filter(esTipoAC)
          .sort(
            (a, b) =>
              salidasSplitter(a) - salidasSplitter(b) || String(a.nombre_id).localeCompare(String(b.nombre_id))
          )
        if (!af.length && !ac.length) {
          mostrarAviso('No hay tipos de splitter. Créelos en Tipos de Objetos.', 'error')
          return
        }
        const picker = document.createElement('div')
        picker.className = 'pop-paper-splitter-picker'
        shell.appendChild(picker)
        const opciones = (grupo: CatalogoTipoItem[], titulo: string) => {
          const hijos = grupo.length
            ? grupo.map((tipo) =>
                popOpt(
                  tipo.id,
                  `${tipo.nombre_id || ''}${divisionTipo(tipo) ? ` · ${divisionTipo(tipo)}` : ''}`,
                  false
                )
              )
            : [Object.assign(popOpt('', '(sin tipos configurados)', false), { disabled: true })]
          return popEl('optgroup', { label: titulo }, ...hijos)
        }
        picker.replaceChildren(
          popEl('b', { text: 'Agregar splitter al diagrama' }),
          popEl('label', { text: 'Modelo AC o AF' }),
          popEl(
            'select',
            { attrs: { 'data-splitter-type': '' } },
            opciones(af, 'SPLITTER AF · PRIMARIO'),
            opciones(ac, 'SPLITTER AC · CLIENTES')
          ),
          popEl(
            'div',
            { class: 'pop-paper-picker-actions' },
            popEl('button', { type: 'button', attrs: { 'data-splitter-cancel': '' }, text: 'Cancelar' }),
            popEl('button', { type: 'button', class: 'is-dark', attrs: { 'data-splitter-add': '' }, text: 'Añadir' })
          )
        )
        const btnCancel = picker.querySelector<HTMLButtonElement>('[data-splitter-cancel]')
        const btnAdd = picker.querySelector<HTMLButtonElement>('[data-splitter-add]')
        if (btnCancel) btnCancel.onclick = () => picker.remove()
        if (btnAdd) {
          btnAdd.onclick = async () => {
            if (!state.current?.id) return
            const sel = picker.querySelector<HTMLSelectElement>('[data-splitter-type]')
            const tipoId = Number(sel?.value || 0)
            if (!tipoId) return
            try {
              const response = await fetch(apiUrl(`/api/elementos/${state.current.id}/dispositivos`), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tipo: 'splitter', tipo_id: tipoId }),
              })
              const data = (await response.json().catch(() => ({}))) as { detail?: string }
              if (!response.ok) throw new Error(data.detail || 'No se pudo agregar el splitter.')
              picker.remove()
              await cargarNodo()
              mostrarAviso('Splitter agregado y guardado en la base de datos.', 'success')
            } catch (error) {
              mostrarAviso(error instanceof Error ? error.message : String(error), 'error')
            }
          }
        }
      })
      .catch((error: unknown) => {
        mostrarAviso(
          error instanceof Error ? error.message : 'No se pudo cargar el catálogo de splitters.',
          'error'
        )
      })
  }

  async function mostrarSelectorCable(lado: string): Promise<void> {
    state.modal?.querySelector('.pop-paper-cable-picker')?.remove()
    const shell = state.modal?.querySelector('.pop-paper-shell')
    if (!shell) return

    const hilosNodo = state.nodeData?.hilos || []
    const empalmesNodo = state.nodeData?.empalmes || []
    const fibrasConEmpalme = new Set<number>()
    empalmesNodo.forEach((e) => {
      if (e.fibra_a_id) fibrasConEmpalme.add(Number(e.fibra_a_id))
      if (e.fibra_b_id) fibrasConEmpalme.add(Number(e.fibra_b_id))
    })

    const cablesFijosEnLado = new Set<number>()
    const cablesConEmpalme = new Set<number>()
    hilosNodo.forEach((h) => {
      const cid = Number(h.cable_id)
      if (!cid) return
      if (h.empalme || fibrasConEmpalme.has(Number(h.fibra_id))) cablesConEmpalme.add(cid)
      const cTipo = h.cable_tipo || {}
      const ancladoDirectoACaja =
        Number(cTipo.extremo_A_id) === Number(state.current?.id) ||
        Number(cTipo.extremo_B_id) === Number(state.current?.id)
      if (ancladoDirectoACaja && String(h.lado || 'entrada').toLowerCase() === lado.toLowerCase()) {
        cablesFijosEnLado.add(cid)
      }
    })

    const porId = new Map<number, PopCableDivisibleDto>()
    ;(state.nodeData?.cables_divisibles || []).forEach((item) => {
      const cid = Number(item.cable_id)
      if (!cid || !item.accion || cablesConEmpalme.has(cid) || cablesFijosEnLado.has(cid)) return
      porId.set(cid, item)
    })

    hilosNodo.forEach((h) => {
      const cid = Number(h.cable_id)
      if (!cid || porId.has(cid) || cablesConEmpalme.has(cid) || cablesFijosEnLado.has(cid)) return
      porId.set(cid, {
        cable_id: cid,
        nombre: typeof h.cable === 'string' ? h.cable : `Cable #${cid}`,
        accion: 'asignar_extremo',
        extremo: h.extremo || 'A',
        lado: h.lado,
      })
    })

    if (state.current?.id) {
      try {
        const res = await fetch(apiUrl(`/api/contenedores/${state.current.id}/cables`), { cache: 'no-store' })
        if (res.ok) {
          const data = (await res.json()) as {
            cables?: Array<{
              id: number | string
              nombre?: string
              anclable?: boolean
              libre_a?: boolean
              libre_b?: boolean
            }>
          }
          ;(data.cables || []).forEach((c) => {
            const cid = Number(c.id)
            if (!cid || porId.has(cid) || cablesConEmpalme.has(cid) || cablesFijosEnLado.has(cid)) return
            if (c.anclable) {
              porId.set(cid, {
                cable_id: cid,
                nombre: c.nombre || `Cable #${cid}`,
                accion: 'asignar_extremo',
                extremo: c.libre_b && !c.libre_a ? 'B' : 'A',
              })
            }
          })
        }
      } catch (e) {
        console.warn('[mostrarSelectorCable] Error consultando cables del contenedor:', e)
      }
    }

    const candidatos = Array.from(porId.values())
    const totalCablesProyecto = Number(state.nodeData?.cables_proyecto_total || 0)
    const mensajeVacio =
      totalCablesProyecto === 0
        ? '(El proyecto no tiene cables. Créalos primero en el mapa)'
        : '(No hay cables disponibles para este nodo)'
    const selector = document.createElement('div')
    selector.className = 'pop-paper-splitter-picker pop-paper-cable-picker'
    const opcionesCable = candidatos.length
      ? candidatos.map((item) => popOpt(item.cable_id, item.nombre || `Cable #${item.cable_id}`, false))
      : [Object.assign(popOpt('', mensajeVacio, true), { disabled: true })]
    const btnAddCable = popEl('button', {
      type: 'button',
      class: 'is-dark',
      attrs: { 'data-cable-add': '' },
      text: 'Añadir',
    })
    if (!candidatos.length) {
      btnAddCable.disabled = true
      btnAddCable.style.cssText = 'opacity:0.5;cursor:not-allowed;'
    }
    selector.replaceChildren(
      popEl('b', { text: `Agregar cable de ${lado.toUpperCase()}` }),
      popEl('label', { text: 'Seleccione un cable real existente' }),
      popEl('select', { attrs: { 'data-cable-id': '' } }, ...opcionesCable),
      popEl(
        'div',
        { class: 'pop-paper-picker-actions' },
        popEl('button', { type: 'button', attrs: { 'data-cable-cancel': '' }, text: 'Cancelar' }),
        btnAddCable
      )
    )
    shell.appendChild(selector)
    const btnCancel = selector.querySelector<HTMLButtonElement>('[data-cable-cancel]')
    if (btnCancel) btnCancel.onclick = () => selector.remove()
    btnAddCable.onclick = async () => {
      if (!state.current?.id) return
      const sel = selector.querySelector<HTMLSelectElement>('[data-cable-id]')
      const id = Number(sel?.value || 0)
      const item = candidatos.find((candidate) => Number(candidate.cable_id) === id)
      if (!item) return
      selector.remove()
      try {
        if (item.accion === 'asignar_extremo') {
          const extremo = String(item.extremo || 'A').toUpperCase()
          const props: Record<string, unknown> = {
            [`lado_${extremo}`]: lado,
            [`extremo_${extremo}_id`]: state.current.id,
          }
          await actualizarCable(
            id,
            extremo === 'A'
              ? { extremo_A_id: state.current.id, propiedades_instancia: props }
              : { extremo_B_id: state.current.id, propiedades_instancia: props }
          )
          delete state.cablePositions[String(id)]
          delete state.cablePositions[`${id}_entrada`]
          delete state.cablePositions[`${id}_salida`]
          guardarEstadoCaja()
        } else {
          await dividirCable(id, item, lado)
        }
        state.nodeCache.delete(state.current.id)
        await cargarNodo()
        mostrarAviso(`Cable real agregado como ${lado}.`, 'success')
      } catch (error) {
        mostrarAviso(error instanceof Error ? error.message : String(error), 'error')
      }
    }
  }

  function mostrarSelectorEquipo(): void {
    const shell = state.modal?.querySelector('.pop-paper-shell')
    if (!shell) return
    const catalogos: Array<keyof CatalogosCaja> = ['olt', 'odf', 'switches', 'splitter']
    const selector = document.createElement('div')
    selector.className = 'pop-paper-splitter-picker pop-paper-equipment-picker'
    const opciones = catalogos.flatMap((categoria) =>
      (state.catalogTypes[categoria] || []).map((tipo) => {
        const op = popOpt(tipo.id, tipo.nombre_id || tipo.nombre || categoria.toUpperCase(), false)
        op.setAttribute('data-categoria', categoria)
        return op
      })
    )
    if (!opciones.length) {
      const vacio = popOpt('', '(cree primero tipos OLT, ODF o Switches)', false)
      vacio.disabled = true
      opciones.push(vacio)
    }
    selector.replaceChildren(
      popEl('b', { text: 'Agregar equipo al POP' }),
      popEl('label', { text: 'Tipo de objeto' }),
      popEl('select', { attrs: { 'data-equipment-type': '' } }, ...opciones),
      popEl(
        'div',
        { class: 'pop-paper-picker-actions' },
        popEl('button', { type: 'button', attrs: { 'data-equipment-cancel': '' }, text: 'Cancelar' }),
        popEl('button', { type: 'button', class: 'is-dark', attrs: { 'data-equipment-add': '' }, text: 'Añadir' })
      )
    )
    shell.appendChild(selector)
    const btnCancel = selector.querySelector<HTMLButtonElement>('[data-equipment-cancel]')
    const btnAdd = selector.querySelector<HTMLButtonElement>('[data-equipment-add]')
    if (btnCancel) btnCancel.onclick = () => selector.remove()
    if (btnAdd) {
      btnAdd.onclick = async () => {
        if (!state.current?.id) return
        const option = selector.querySelector<HTMLOptionElement>('[data-equipment-type] option:checked')
        if (!option || option.disabled) return
        try {
          const response = await fetch(apiUrl(`/api/elementos/${state.current.id}/dispositivos`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tipo: option.dataset.categoria === 'switches' ? 'switch' : option.dataset.categoria,
              tipo_id: Number(option.value),
            }),
          })
          const data = (await response.json().catch(() => ({}))) as { detail?: string }
          if (!response.ok) throw new Error(data.detail || 'No se pudo agregar el equipo.')
          selector.remove()
          await cargarNodo()
          mostrarAviso('Equipo agregado a la matriz y al rack.', 'success')
        } catch (error) {
          mostrarAviso(error instanceof Error ? error.message : String(error), 'error')
        }
      }
    }
  }

  function bindV7Controls(): void {
    const m = state.modal
    if (!m) return
    const winEl = m.querySelector<HTMLElement>('#oz-v7-main-win')

    m.querySelectorAll('[data-action="v7-toggle-max"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!winEl) return
        const rect = winEl.getBoundingClientRect()
        const isCurrentlyLarge =
          state.isWinMaximized ||
          (rect.width >= window.innerWidth * 0.85 && rect.height >= window.innerHeight * 0.8)
        if (isCurrentlyLarge) {
          state.isWinMaximized = false
          winEl.classList.remove('is-maximized')
          const targetW =
            state.savedWinRect && state.savedWinRect.w < window.innerWidth * 0.85
              ? state.savedWinRect.w
              : Math.max(240, Math.round(window.innerWidth * 0.55))
          const targetH =
            state.savedWinRect && state.savedWinRect.h < window.innerHeight * 0.8
              ? state.savedWinRect.h
              : Math.max(180, Math.round(window.innerHeight * 0.55))
          state.savedWinRect = { w: targetW, h: targetH }
          winEl.style.width = `${targetW}px`
          winEl.style.height = `${targetH}px`
        } else {
          state.savedWinRect = { w: Math.round(rect.width), h: Math.round(rect.height) }
          state.isWinMaximized = true
          winEl.classList.add('is-maximized')
          winEl.style.width = ''
          winEl.style.height = ''
          winEl.style.transform = ''
        }
        setTimeout(() => conexiones.dibujarConexiones(), 30)
      })
    })

    const headerBar = m.querySelector<HTMLElement>('.oz-v7-header')
    if (headerBar && winEl) {
      let winDrag: { sx: number; sy: number; tx: number; ty: number } | null = null
      headerBar.addEventListener('pointerdown', (e) => {
        const target = e.target as Element | null
        if (target?.closest('button, input, select, textarea') || state.isWinMaximized) return
        e.preventDefault()
        winDrag = {
          sx: e.clientX,
          sy: e.clientY,
          tx: Number(winEl.dataset.tx || 0),
          ty: Number(winEl.dataset.ty || 0),
        }
        try {
          headerBar.setPointerCapture(e.pointerId)
        } catch {
          // ignore
        }
        const onWinMove = (ev: PointerEvent) => {
          if (!winDrag) return
          const nx = winDrag.tx + (ev.clientX - winDrag.sx)
          const ny = winDrag.ty + (ev.clientY - winDrag.sy)
          winEl.dataset.tx = String(nx)
          winEl.dataset.ty = String(ny)
          winEl.style.transform = `translate(${nx}px, ${ny}px)`
        }
        const onWinUp = (ev: PointerEvent) => {
          winDrag = null
          window.removeEventListener('pointermove', onWinMove)
          window.removeEventListener('pointerup', onWinUp)
          try {
            headerBar.releasePointerCapture(ev.pointerId)
          } catch {
            // ignore
          }
        }
        window.addEventListener('pointermove', onWinMove)
        window.addEventListener('pointerup', onWinUp)
      })
    }

    m.querySelectorAll<HTMLElement>('[data-v7-resize]').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        if (!winEl) return
        e.preventDefault()
        e.stopPropagation()
        const startRect = winEl.getBoundingClientRect()
        if (state.isWinMaximized) {
          state.isWinMaximized = false
          winEl.classList.remove('is-maximized')
        }
        winEl.style.width = `${Math.round(startRect.width)}px`
        winEl.style.height = `${Math.round(startRect.height)}px`
        const dir = handle.dataset.v7Resize || ''
        const startX = e.clientX
        const startY = e.clientY
        try {
          handle.setPointerCapture(e.pointerId)
        } catch {
          // ignore
        }
        const onMove = (ev: PointerEvent) => {
          const dx = ev.clientX - startX
          const dy = ev.clientY - startY
          let newW = startRect.width
          let newH = startRect.height
          if (dir.includes('e')) newW = startRect.width + dx * 2
          if (dir.includes('w')) newW = startRect.width - dx * 2
          if (dir.includes('s')) newH = startRect.height + dy * 2
          if (dir.includes('n')) newH = startRect.height - dy * 2
          const minW = Math.max(180, Math.round(window.innerWidth * 0.18))
          const minH = Math.max(120, Math.round(window.innerHeight * 0.18))
          newW = Math.max(minW, Math.min(window.innerWidth - 8, Math.round(newW)))
          newH = Math.max(minH, Math.min(window.innerHeight - 8, Math.round(newH)))
          winEl.style.width = `${newW}px`
          winEl.style.height = `${newH}px`
          state.savedWinRect = { w: newW, h: newH }
          conexiones.dibujarConexiones()
        }
        const onUp = (ev: PointerEvent) => {
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', onUp)
          try {
            handle.releasePointerCapture(ev.pointerId)
          } catch {
            // ignore
          }
          conexiones.dibujarConexiones()
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
      })
    })

    m.querySelectorAll<HTMLElement>('[data-right-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        if (btn.dataset.rightTab) panelV7.abrirPestanaDerechaV7(btn.dataset.rightTab)
      })
    })
    m.querySelectorAll('[data-action="v7-close-drawer"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        panelV7.cerrarPanelDerechoV7()
      })
    })
    m.querySelectorAll('[data-action="v7-open-props-modal"], #oz-v7-btn-open-full-props').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (state.current?.id) void FTTHMapa.showPropertiesModalById(state.current.id)
      })
    })
    m.querySelector('#oz-v7-btn-save-props')?.addEventListener('click', async (e) => {
      e.preventDefault()
      e.stopPropagation()
      await panelV7.guardarPropiedadesCajaV7(false)
    })

    ;['#oz-v7-prop-nombre', '#oz-v7-prop-estado', '#oz-v7-prop-certificada', '#oz-v7-prop-obs'].forEach(
      (sel) => {
        const el = m.querySelector(sel)
        if (el) {
          el.addEventListener('change', () => panelV7.leerInputsPropiedadesCajaV7())
          el.addEventListener('input', () => panelV7.leerInputsPropiedadesCajaV7())
        }
      }
    )

    const tagSelect = m.querySelector<HTMLSelectElement>('#oz-v7-prop-tag-select')
    tagSelect?.addEventListener('change', () => {
      const val = tagSelect.value
      if (val && state.boxPropsData) {
        if (!state.boxPropsData.etiquetas.includes(val)) state.boxPropsData.etiquetas.push(val)
        panelV7.renderizarEtiquetasCajaV7()
      }
    })
    m.querySelector('#oz-v7-prop-tags-wrap')?.addEventListener('click', (e) => {
      const rem = (e.target as Element | null)?.closest<HTMLElement>('[data-v7-rem-tag]')
      if (rem && state.boxPropsData) {
        const tName = rem.dataset.v7RemTag
        state.boxPropsData.etiquetas = state.boxPropsData.etiquetas.filter((t) => t !== tName)
        panelV7.renderizarEtiquetasCajaV7()
      }
    })

    const btnNewTag = m.querySelector('#oz-v7-btn-new-tag')
    const newTagBox = m.querySelector<HTMLElement>('#oz-v7-new-tag-box')
    const inpNewTagName = m.querySelector<HTMLInputElement>('#oz-v7-new-tag-name')
    const inpNewTagColor = m.querySelector<HTMLInputElement>('#oz-v7-new-tag-color')
    if (btnNewTag && newTagBox) {
      btnNewTag.addEventListener('click', () => {
        newTagBox.style.display = newTagBox.style.display === 'none' ? 'flex' : 'none'
        if (newTagBox.style.display === 'flex' && inpNewTagName) inpNewTagName.focus()
      })
    }
    m.querySelector('#oz-v7-btn-tag-cancel')?.addEventListener('click', () => {
      if (newTagBox) newTagBox.style.display = 'none'
      if (inpNewTagName) inpNewTagName.value = ''
    })
    m.querySelector('#oz-v7-btn-tag-create')?.addEventListener('click', async () => {
      const nom = (inpNewTagName?.value || '').trim()
      if (!nom) return
      const col = inpNewTagColor?.value || '#0284c7'
      const pid = currentProject.getId() || state.nodeData?.nodo?.proyecto_id || 1
      try {
        const res = await fetch(apiUrl('/api/etiquetas'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre: nom, color: col, grupo: 'cajas', proyecto_id: pid }),
        })
        if (res.ok) {
          const creada = (await res.json()) as EtiquetaCatalogoItem & { nombre: string }
          state.boxCatalogoTags.push(creada)
          if (!state.boxPropsData) await panelV7.cargarDatosPanelDerechoV7()
          if (state.boxPropsData && !state.boxPropsData.etiquetas.includes(creada.nombre)) {
            state.boxPropsData.etiquetas.push(creada.nombre)
            state.boxPropsData.etiquetas_colores[creada.nombre] = creada.color || col
          }
          if (newTagBox) newTagBox.style.display = 'none'
          if (inpNewTagName) inpNewTagName.value = ''
          panelV7.renderizarEtiquetasCajaV7()
          await panelV7.guardarPropiedadesCajaV7(true)
          mostrarAviso(`Etiqueta "${creada.nombre}" creada y asignada.`, 'success')
        }
      } catch {
        mostrarAviso('No se pudo crear la etiqueta.', 'error')
      }
    })

    const inpImg = m.querySelector<HTMLInputElement>('#oz-v7-input-image')
    inpImg?.addEventListener('change', () => {
      const file = inpImg.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = async (ev) => {
        if (!state.boxPropsData) await panelV7.cargarDatosPanelDerechoV7()
        if (!state.boxPropsData) return
        state.boxPropsData.imagenes.unshift({
          id: `img_${Date.now()}`,
          nombre: file.name,
          fecha: new Date().toLocaleString(),
          dataUrl: typeof ev.target?.result === 'string' ? ev.target.result : '',
        })
        panelV7.renderizarImagenesCajaV7()
        await panelV7.guardarPropiedadesCajaV7(true)
        mostrarAviso(`✓ Imagen "${file.name}" guardada en la caja.`, 'success')
        inpImg.value = ''
      }
      reader.readAsDataURL(file)
    })
    m.querySelector('#oz-v7-images-list')?.addEventListener('click', async (e) => {
      const delBtn = (e.target as Element | null)?.closest<HTMLElement>('[data-v7-del-img]')
      if (delBtn && state.boxPropsData) {
        const imgId = delBtn.dataset.v7DelImg
        state.boxPropsData.imagenes = state.boxPropsData.imagenes.filter((i) => String(i.id) !== String(imgId))
        panelV7.renderizarImagenesCajaV7()
        await panelV7.guardarPropiedadesCajaV7(true)
        mostrarAviso('Imagen eliminada.', 'info')
      }
    })

    const btnAddPend = m.querySelector('#oz-v7-btn-add-pending')
    const inpPend = m.querySelector<HTMLTextAreaElement>('#oz-v7-input-pending')
    btnAddPend?.addEventListener('click', async () => {
      const texto = (inpPend?.value || '').trim()
      if (!texto) {
        mostrarAviso('Escribe una descripción para el pendiente.', 'warning')
        return
      }
      if (!state.boxPropsData) await panelV7.cargarDatosPanelDerechoV7()
      if (!state.boxPropsData || !inpPend) return
      state.boxPropsData.pendientes.unshift({
        id: `pend_${Date.now()}`,
        texto,
        completado: false,
        fecha: new Date().toLocaleString(),
      })
      inpPend.value = ''
      panelV7.renderizarPendientesCajaV7()
      await panelV7.guardarPropiedadesCajaV7(true)
      mostrarAviso('✓ Pendiente agregado y guardado.', 'success')
    })
    m.querySelector('#oz-v7-pending-list')?.addEventListener('click', async (e) => {
      const target = e.target as Element | null
      const tog = target?.closest<HTMLInputElement>('[data-v7-toggle-pend]')
      if (tog && state.boxPropsData) {
        const item = state.boxPropsData.pendientes.find((p) => String(p.id) === String(tog.dataset.v7TogglePend))
        if (item) {
          item.completado = Boolean(tog.checked)
          panelV7.renderizarPendientesCajaV7()
          await panelV7.guardarPropiedadesCajaV7(true)
        }
        return
      }
      const del = target?.closest<HTMLElement>('[data-v7-del-pend]')
      if (del && state.boxPropsData) {
        const pid = del.dataset.v7DelPend
        state.boxPropsData.pendientes = state.boxPropsData.pendientes.filter((p) => String(p.id) !== String(pid))
        panelV7.renderizarPendientesCajaV7()
        await panelV7.guardarPropiedadesCajaV7(true)
        mostrarAviso('Pendiente eliminado.', 'info')
      }
    })

    m.querySelectorAll('[data-action="v7-otdr-left"]').forEach((b) =>
      b.addEventListener('click', () => panelV7.mostrarModalOtdrV7('left'))
    )
    m.querySelectorAll('[data-action="v7-otdr-right"]').forEach((b) =>
      b.addEventListener('click', () => panelV7.mostrarModalOtdrV7('right'))
    )
    m.querySelectorAll('[data-action="v7-diag-left"]').forEach((b) =>
      b.addEventListener('click', () => {
        void panelV7.navegarDiagramaVecinoV7('left')
      })
    )
    m.querySelectorAll('[data-action="v7-diag-right"]').forEach((b) =>
      b.addEventListener('click', () => {
        void panelV7.navegarDiagramaVecinoV7('right')
      })
    )
    m.querySelectorAll('[data-action="v7-calc-power"]').forEach((b) =>
      b.addEventListener('click', () => {
        void panelV7.mostrarResumenPotenciaV7()
      })
    )
    m.querySelectorAll('[data-action="v7-fiber-ends"]').forEach((b) =>
      b.addEventListener('click', () => panelV7.mostrarInicioFinFibraV7())
    )
    m.querySelectorAll('[data-action="v7-import-menu"]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        m.querySelector('#oz-v7-import-dropdown')?.classList.toggle('hidden')
      })
    })
    m.querySelectorAll<HTMLElement>('[data-export-fmt]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        if (b.dataset.exportFmt) panelV7.exportarDiagramaCajaV7(b.dataset.exportFmt)
      })
    })

    m.querySelectorAll('[data-action="v7-qr"]').forEach((b) => {
      b.addEventListener('click', () => {
        mostrarAviso(
          `Código QR de la Caja #${state.current ? String(state.current.id) : ''} preparado para próxima fase.`,
          'info'
        )
      })
    })
    m.querySelectorAll('[data-action="v7-apply"]').forEach((b) => {
      b.addEventListener('click', async () => {
        guardarEstadoCaja()
        await guardarLienzo(lienzoPapel())
        await panelV7.guardarPropiedadesCajaV7(false)
      })
    })
    m.querySelectorAll('[data-action="v7-save-close"]').forEach((b) => {
      b.addEventListener('click', async () => {
        guardarEstadoCaja()
        await guardarLienzo(lienzoPapel())
        await panelV7.guardarPropiedadesCajaV7(false)
        cerrar()
      })
    })

    if (state.activeRightTab) void panelV7.cargarDatosPanelDerechoV7()
  }

  function bind(): void {
    const m = state.modal
    if (!m) return

    m.querySelectorAll<HTMLElement>('[data-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.tab) state.activeTab = button.dataset.tab
        guardarEstadoCaja()
        render()
      })
    })
    m.querySelectorAll('[data-action="close"]').forEach((button) => button.addEventListener('click', cerrar))
    m.querySelectorAll('[data-action="add-equipment"]').forEach((button) =>
      button.addEventListener('click', mostrarSelectorEquipo)
    )
    m.querySelectorAll<HTMLElement>('[data-matrix-cable]').forEach((button) =>
      button.addEventListener('click', () => {
        if (button.dataset.matrixCable) void mostrarSelectorCable(button.dataset.matrixCable)
      })
    )
    m.querySelectorAll<HTMLElement>('[data-edit-device]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        event.preventDefault()
        if (button.dataset.editDevice) void editarDispositivo(button.dataset.editDevice)
      })
    )
    m.querySelectorAll<HTMLElement>('[data-delete-device]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        void borrarDispositivo(Number(button.dataset.deleteDevice))
      })
    )
    m.querySelectorAll<HTMLElement>('[data-edit-cable]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        event.preventDefault()
        const cid = Number(button.dataset.editCable)
        if (cid) void getFibraInspector()?.abrir?.(cid)
      })
    )
    m.querySelectorAll<HTMLElement>('[data-delete-cable]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        void borrarCable(
          Number(button.dataset.deleteCable),
          button.dataset.cableSide,
          button.dataset.cableKey
        )
      })
    )
    m.querySelectorAll<HTMLElement>('[data-port-type]').forEach((point) =>
      point.addEventListener('click', (event) => {
        event.stopPropagation()
        if (state.torchDirection) {
          const trace = conexiones.trazarRutaOptica(point, state.torchDirection)
          if (trace) {
            state.activeTorchTrace = trace
            state.activeTorchKeys = new Set(getConnKeysList(trace.connKeys))
            getLuzGlobal()?.activar?.(trace)
            conexiones.dibujarConexiones()
            conexiones.consultarContinuidadExterna(trace)
            return
          }
        }
        void conexiones.manejarPuntoConexion(point)
      })
    )
    m.querySelectorAll('[data-action="lamp"]').forEach((button) =>
      button.addEventListener('click', () => {
        if (state.torchDirection) {
          state.torchDirection = null
          state.lampOn = false
          state.activeTorchKeys = new Set()
          state.activeTorchTrace = null
          getLuzGlobal()?.apagar?.()
        } else {
          state.torchDirection = 'right'
          state.lampOn = true
        }
        button.classList.toggle('is-on', state.lampOn)
        m.querySelectorAll<HTMLElement>('[data-tool="torch-left"], [data-tool="torch-right"]').forEach((item) =>
          item.classList.toggle('is-active', item.dataset.tool === `torch-${String(state.torchDirection)}`)
        )
        m.classList.remove('torching-left')
        m.classList.toggle('torching-right', state.torchDirection === 'right')
        conexiones.dibujarConexiones()
        mostrarAviso(
          state.torchDirection
            ? 'Linterna activa (hacia la derecha). Haz clic en un conector, puerto o fusión para proyectar la luz.'
            : 'Linterna apagada.',
          'info'
        )
      })
    )
    m.querySelectorAll('[data-action="zoom-in"]').forEach((button) =>
      button.addEventListener('click', () => setZoom(state.zoom + 0.1))
    )
    m.querySelectorAll('[data-action="zoom-out"]').forEach((button) =>
      button.addEventListener('click', () => setZoom(state.zoom - 0.1))
    )
    m.querySelectorAll('[data-action="empty-action"]').forEach((button) =>
      button.addEventListener('click', () => {
        showToast('La acción visual queda preparada para la fase de conexiones reales.', 'info')
      })
    )
    m.querySelectorAll('[data-action="auto-layout"]').forEach((button) =>
      button.addEventListener('click', autoLayoutDiagram)
    )

    m.querySelectorAll<HTMLElement>('[data-tool]').forEach((button) =>
      button.addEventListener('click', () => {
        const tool = button.dataset.tool || ''
        const labels: Record<string, string> = {
          'cable-salida': 'Agregar cable de salida',
          'cable-entrada': 'Agregar cable de entrada',
          splitter: 'Agregar splitter',
          cortar: 'Cortar conexión o elemento',
          fusion: 'Fusión / Conexión',
          select: 'Seleccionar',
          delete: 'Eliminar elemento',
          undo: 'Deshacer',
          redo: 'Rehacer',
          'torch-left': 'Pasar luz hacia la izquierda (Armario)',
          'torch-right': 'Pasar luz hacia la derecha (Clientes)',
        }
        if (tool === 'splitter') return mostrarSelectorSplitter()
        if (tool === 'switch') return panelV7.mostrarSelectorSwitch()
        if (tool === 'cable-entrada' || tool === 'cable-salida') {
          void mostrarSelectorCable(tool === 'cable-salida' ? 'salida' : 'entrada')
          return
        }
        if (tool === 'cortar' || tool === 'delete' || tool === 'fusion' || tool === 'select') {
          if (state.activeTool === tool) {
            state.activeTool = null
            button.classList.remove('is-active')
            m.classList.remove('modo-cortar-activo')
            mostrarAviso(`Herramienta ${tool} desactivada.`, 'info')
          } else {
            state.activeTool = tool
            m.querySelectorAll('[data-tool]').forEach((item) => item.classList.remove('is-active'))
            button.classList.add('is-active')
            m.classList.toggle('modo-cortar-activo', tool === 'cortar' || tool === 'delete')
            mostrarAviso(
              `${labels[tool] || tool} activa: haga clic en la conexión o elemento para operar.`,
              'info'
            )
          }
          return
        }
        if (tool === 'torch-left' || tool === 'torch-right') {
          const dir: 'left' | 'right' = tool === 'torch-left' ? 'left' : 'right'
          state.torchDirection = state.torchDirection === dir ? null : dir
          m.querySelectorAll<HTMLElement>('[data-tool="torch-left"], [data-tool="torch-right"]').forEach((item) =>
            item.classList.toggle('is-active', item.dataset.tool === `torch-${String(state.torchDirection)}`)
          )
          m.classList.toggle('torching-left', state.torchDirection === 'left')
          m.classList.toggle('torching-right', state.torchDirection === 'right')
          if (!state.torchDirection) {
            state.activeTorchKeys = new Set()
            state.activeTorchTrace = null
            getLuzGlobal()?.apagar?.()
          }
          conexiones.dibujarConexiones()
          mostrarAviso(
            state.torchDirection
              ? `Linterna ${state.torchDirection === 'left' ? 'izquierda (hacia origen)' : 'derecha (hacia clientes)'} activa. Haz clic en un hilo o puerto para fijar trazabilidad.`
              : 'Linterna apagada.',
            'info'
          )
          return
        }
        if (tool === 'undo') return void ejecutarUndo()
        if (tool === 'redo') return void ejecutarRedo()
        mostrarAviso(`${labels[tool] || tool}: lista.`, 'info')
      })
    )

    const world = m.querySelector<HTMLElement>('#pop-paper-world')
    const scrollContainer = m.querySelector<HTMLElement>('#pop-paper-dyn')
    scrollContainer?.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15
        setZoom(state.zoom * factor, { clientX: event.clientX, clientY: event.clientY })
      },
      { passive: false }
    )

    if (world) {
      world.addEventListener('pointerdown', (event) => {
        const target = event.target as Element | null
        if (target?.closest('button, input, select, textarea')) return
        if (state.torchDirection) {
          const portOrRow = target?.closest(
            '[data-port-type], .pop-paper-cable-row, .pop-paper-cable-port, .pop-paper-port, path[data-conn-key], .conn-hit, .conn-handle-wrap'
          )
          if (portOrRow) {
            event.preventDefault()
            event.stopPropagation()
            const trace = conexiones.trazarRutaOptica(portOrRow, state.torchDirection)
            if (trace) {
              state.activeTorchTrace = trace
              state.activeTorchKeys = new Set(getConnKeysList(trace.connKeys))
              getLuzGlobal()?.activar?.(trace)
              conexiones.dibujarConexiones()
              conexiones.consultarContinuidadExterna(trace)
            }
            return
          }
        }
        if (target?.closest('[data-port-type]')) return
        const item = target?.closest<HTMLElement>('[data-drag-item]')
        if (item && !target?.closest('button, input, select, textarea, [data-port-type]')) {
          if (state.activeTool === 'delete') {
            event.preventDefault()
            event.stopPropagation()
            const kind = item.dataset.dragItem
            const itemId = Number(item.dataset.itemId)
            if (kind === 'cable') void borrarCable(itemId)
            else if (kind === 'device') void borrarDispositivo(itemId)
            return
          }
          state.dragging = {
            kind: item.dataset.dragItem === 'device' ? 'device' : 'cable',
            id: item.dataset.dragItem === 'device' ? Number(item.dataset.itemId) : item.dataset.itemId,
            cableId: item.dataset.cableId ? Number(item.dataset.cableId) : null,
            element: item,
            x: event.clientX,
            y: event.clientY,
            left: Number.parseFloat(item.style.left) || 0,
            top: Number.parseFloat(item.style.top) || 0,
          }
          item.classList.add('is-dragging')
          event.preventDefault()
          event.stopPropagation()
          world.setPointerCapture(event.pointerId)
          return
        }
        try {
          window.getSelection?.()?.removeAllRanges()
        } catch {
          // ignore
        }
        event.preventDefault()
        const parent = world.parentElement
        state.dragging = {
          x: event.clientX,
          y: event.clientY,
          left: parent ? parent.scrollLeft : 0,
          top: parent ? parent.scrollTop : 0,
        }
        world.setPointerCapture(event.pointerId)
      })

      world.addEventListener('selectstart', (event) => {
        if (!(event.target as Element | null)?.closest('input, textarea')) event.preventDefault()
      })

      world.addEventListener('pointermove', (event) => {
        const d = state.dragging
        if (!d) return
        event.preventDefault()
        try {
          window.getSelection?.()?.removeAllRanges()
        } catch {
          // ignore
        }
        if (d.element) {
          const dx = (event.clientX - d.x) / state.zoom
          const dy = (event.clientY - d.y) / state.zoom
          const left = d.left + dx
          const top = d.top + dy
          d.element.style.left = `${left}px`
          d.element.style.top = `${top}px`
          if (d.kind === 'cable' && d.id != null) {
            state.cablePositions[String(d.id)] = { x: left, y: top }
            if (d.cableId) state.cablePositions[String(d.cableId)] = { x: left, y: top }
          } else if (d.kind === 'device' && d.id != null) {
            state.devicePositions[String(d.id)] = { x: left, y: top }
          }
          conexiones.dibujarConexiones()
          return
        }
        if (world.parentElement) {
          world.parentElement.scrollLeft = d.left - (event.clientX - d.x)
          world.parentElement.scrollTop = d.top - (event.clientY - d.y)
        }
      })

      world.addEventListener('pointerup', (event) => {
        const d = state.dragging
        if (d && !d.element) {
          const moved = Math.hypot((event.clientX || 0) - d.x, (event.clientY || 0) - d.y)
          const touched = (event.target as Element | null)?.closest(
            '[data-drag-item], [data-port-type], path[data-conn-key], .conn-hit, .conn-handle-wrap, .oz-v6-fus-badge, .pop-paper-cable, .pop-paper-device'
          )
          if (moved < 5 && !touched) {
            if (state.activeRightTab) panelV7.cerrarPanelDerechoV7()
            m.querySelector('#oz-v7-import-dropdown')?.classList.add('hidden')
          }
        }
        if (d?.element) {
          d.element.classList.remove('is-dragging')
          const posFinal: Pos2D = {
            x: Number.parseFloat(d.element.style.left) || 0,
            y: Number.parseFloat(d.element.style.top) || 0,
          }
          if (d.kind === 'cable' && d.id != null) {
            state.cablePositions[String(d.id)] = posFinal
            if (d.cableId) state.cablePositions[String(d.cableId)] = posFinal
          } else if (d.kind === 'device' && d.id != null) {
            state.devicePositions[String(d.id)] = posFinal
          }
          if (
            d.kind &&
            d.id != null &&
            (Math.abs(posFinal.x - d.left) > 1 || Math.abs(posFinal.y - d.top) > 1)
          ) {
            pushUndo({
              type: 'mover',
              kind: d.kind,
              id: d.id,
              cableId: d.cableId,
              oldPos: { x: d.left, y: d.top },
              newPos: { ...posFinal },
            })
          }
          soltarAnclasAutoMapa(state.connectionWaypoints)
          conexiones.dibujarConexiones()
          guardarEstadoCaja()
        } else if (d) {
          guardarEstadoCaja()
        }
        state.dragging = null
      })

      world.addEventListener('pointercancel', () => {
        state.dragging?.element?.classList.remove('is-dragging')
        state.dragging = null
      })

      world.querySelectorAll<HTMLElement>('[data-toggle-buf]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation()
          const bKey = btn.dataset.toggleBuf
          if (!bKey) return
          if (state.closedBuffers.has(bKey)) state.closedBuffers.delete(bKey)
          else state.closedBuffers.add(bKey)
          guardarEstadoCaja()
          render()
        })
      })

      world.addEventListener('mouseover', (ev) => {
        const tipTarget = (ev.target as Element | null)?.closest<HTMLElement>('[data-oz-tip]')
        if (tipTarget) overlays.showOzTip(ev, tipTarget.dataset.ozTip)
      })
      world.addEventListener('mousemove', (ev) => {
        const tipTarget = (ev.target as Element | null)?.closest<HTMLElement>('[data-oz-tip]')
        if (tipTarget) overlays.showOzTip(ev, tipTarget.dataset.ozTip)
        else overlays.hideOzTip()
      })
      world.addEventListener('mouseleave', () => overlays.hideOzTip())

      world.addEventListener('contextmenu', (ev) => {
        const target = ev.target as Element | null
        const fusEl = target?.closest('.oz-v6-fus-badge, path[data-conn-key]')
        if (fusEl) {
          ev.preventDefault()
          ev.stopPropagation()
          overlays.hideOzTip()
          const k = fusEl.getAttribute('data-conn-key') || ''
          const empId = k.startsWith('emp_') ? Number(k.replace('emp_', '')) : null
          const emp = (state.nodeData?.empalmes || []).find(
            (item) => Number(item.id) === empId || `emp_${String(item.id ?? '')}` === k
          )
          if (emp) conexiones.mostrarPropiedadesFusion(emp, k)
          return
        }

        const splEl = target?.closest<HTMLElement>('.oz-v6-splitter')
        if (splEl) {
          ev.preventDefault()
          ev.stopPropagation()
          overlays.hideOzTip()
          const devId = Number(splEl.dataset.itemId)
          const dev = (state.nodeData?.dispositivos || []).find((d) => Number(d.id) === devId)
          if (!dev) return
          const menu = overlays.ensureOzCtx()
          menu.replaceChildren(
            popEl(
              'div',
              { class: 'oz-ctx-head' },
              popEl('span', { text: dev.serie || 'Splitter' }),
              popEl('span', { text: dev.division || '' })
            ),
            popEl('div', {
              class: 'oz-ctx-item',
              attrs: { 'data-ctx': 'edit' },
              text: '⚙️ Propiedades, Etiquetas y Potencia',
            }),
            popEl('div', {
              class: 'oz-ctx-item',
              attrs: { 'data-ctx': 'light-l' },
              text: '⇐ Pasar luz hacia OLT (Izq)',
            }),
            popEl('div', {
              class: 'oz-ctx-item',
              attrs: { 'data-ctx': 'light-r' },
              text: '⇒ Pasar luz hacia Clientes (Der)',
            }),
            popEl('div', {
              class: 'oz-ctx-item is-danger',
              attrs: { 'data-ctx': 'del' },
              text: '🗑️ Eliminar Splitter',
            })
          )
          menu.style.left = `${Math.min(ev.clientX, window.innerWidth - 220)}px`
          menu.style.top = `${Math.min(ev.clientY, window.innerHeight - 190)}px`
          menu.classList.add('visible')
          const editBtn = menu.querySelector<HTMLElement>('[data-ctx="edit"]')
          if (editBtn) editBtn.onclick = () => { overlays.closeOzCtx(); void editarDispositivo(devId) }
          const lightL = menu.querySelector<HTMLElement>('[data-ctx="light-l"]')
          if (lightL) {
            lightL.onclick = () => {
              overlays.closeOzCtx()
              const pInEl = splEl.querySelector('.oz-v6-spl-in')
              if (pInEl) {
                const tr = conexiones.trazarRutaOptica(pInEl, 'left')
                if (tr) {
                  state.activeTorchTrace = tr
                  state.activeTorchKeys = new Set(getConnKeysList(tr.connKeys))
                  getLuzGlobal()?.activar?.(tr)
                  conexiones.dibujarConexiones()
                  conexiones.consultarContinuidadExterna(tr)
                }
              }
            }
          }
          const lightR = menu.querySelector<HTMLElement>('[data-ctx="light-r"]')
          if (lightR) {
            lightR.onclick = () => {
              overlays.closeOzCtx()
              const pInEl = splEl.querySelector('.oz-v6-spl-in')
              if (pInEl) {
                const tr = conexiones.trazarRutaOptica(pInEl, 'right')
                if (tr) {
                  state.activeTorchTrace = tr
                  state.activeTorchKeys = new Set(getConnKeysList(tr.connKeys))
                  getLuzGlobal()?.activar?.(tr)
                  conexiones.dibujarConexiones()
                  conexiones.consultarContinuidadExterna(tr)
                }
              }
            }
          }
          const delBtn = menu.querySelector<HTMLElement>('[data-ctx="del"]')
          if (delBtn) delBtn.onclick = () => { overlays.closeOzCtx(); void borrarDispositivo(devId) }
          return
        }

        const cabEl = target?.closest<HTMLElement>('.oz-v6-cable')
        if (cabEl) {
          ev.preventDefault()
          ev.stopPropagation()
          overlays.hideOzTip()
          const cId = Number(cabEl.dataset.cableId)
          const cSide = cabEl.dataset.cableSide || 'entrada'
          const cKey = cabEl.dataset.itemId
          const sampleHilo = (state.nodeData?.hilos || []).find(
            (h) => Number(h.cable_id) === cId && h.lado === cSide
          )
          const extremo = sampleHilo?.extremo ? String(sampleHilo.extremo).toUpperCase() : null
          const menu = overlays.ensureOzCtx()
          const nodosMenu: Node[] = [
            popEl(
              'div',
              { class: 'oz-ctx-head' },
              popEl('span', {
                text: (sampleHilo && typeof sampleHilo.cable === 'string' ? sampleHilo.cable : null) || `Cable #${cId}`,
              }),
              popEl('span', { text: cSide === 'entrada' ? 'Entrada (L)' : 'Salida (R)' })
            ),
            popEl('div', {
              class: 'oz-ctx-item',
              attrs: { 'data-ctx': 'otdr-l' },
              text: '🎯 OTDR hacia Izquierda (OLT)',
            }),
            popEl('div', {
              class: 'oz-ctx-item',
              attrs: { 'data-ctx': 'otdr-r' },
              text: '🎯 OTDR hacia Derecha (Clientes)',
            }),
            popEl('div', {
              class: 'oz-ctx-item',
              attrs: { 'data-ctx': 'props' },
              text: '⚙️ Propiedades de Fibra y Etiquetas',
            }),
          ]
          if (extremo) {
            nodosMenu.push(
              popEl('div', {
                class: 'oz-ctx-item',
                attrs: { 'data-ctx': 'flip' },
                text: `⇄ Cambiar a ${cSide === 'entrada' ? 'Salida (R)' : 'Entrada (L)'}`,
              })
            )
          }
          nodosMenu.push(
            popEl('div', {
              class: 'oz-ctx-item is-danger',
              attrs: { 'data-ctx': 'del' },
              text: '🗑️ Quitar cable de esta caja',
            })
          )
          menu.replaceChildren(...nodosMenu)
          menu.style.left = `${Math.min(ev.clientX, window.innerWidth - 220)}px`
          menu.style.top = `${Math.min(ev.clientY, window.innerHeight - 170)}px`
          menu.classList.add('visible')
          const otdrL = menu.querySelector<HTMLElement>('[data-ctx="otdr-l"]')
          if (otdrL) otdrL.onclick = () => { overlays.closeOzCtx(); panelV7.mostrarModalOtdrV7('left', cId) }
          const otdrR = menu.querySelector<HTMLElement>('[data-ctx="otdr-r"]')
          if (otdrR) otdrR.onclick = () => { overlays.closeOzCtx(); panelV7.mostrarModalOtdrV7('right', cId) }
          const propsBtn = menu.querySelector<HTMLElement>('[data-ctx="props"]')
          if (propsBtn) {
            propsBtn.onclick = () => {
              overlays.closeOzCtx()
              const fib = getFibraInspector()
              if (fib?.abrir) void fib.abrir(cId)
              else void FTTHMapa.showPropertiesModalById(cId)
            }
          }
          const flipBtn = menu.querySelector<HTMLElement>('[data-ctx="flip"]')
          if (flipBtn && extremo) {
            flipBtn.onclick = async () => {
              overlays.closeOzCtx()
              const nuevoLado = cSide === 'entrada' ? 'salida' : 'entrada'
              try {
                await actualizarCable(cId, { propiedades_instancia: { [`lado_${extremo}`]: nuevoLado } })
                await cargarNodo()
                mostrarAviso(`Cable cambiado a ${nuevoLado.toUpperCase()}.`, 'success')
              } catch (err) {
                mostrarAviso(
                  err instanceof Error ? err.message : 'No se pudo cambiar el lado del cable.',
                  'error'
                )
              }
            }
          }
          const delBtn = menu.querySelector<HTMLElement>('[data-ctx="del"]')
          if (delBtn) delBtn.onclick = () => { overlays.closeOzCtx(); void borrarCable(cId, cSide, cKey) }
        }
      })
    }

    bindV7Controls()
    actualizarBotonesUndoRedo()
  }

  function render(): void {
    const root = ensureModal()
    const title = state.current
      ? state.current.tipoNombre || tituloCategoria(state.current.categoria)
      : 'PAPEL DINÁMICO'
    const category = state.current ? tituloCategoria(state.current.categoria) : 'NODO'
    const catLower = String(state.current?.categoria || '').toLowerCase()
    const soloPanelDinamico = catLower === 'cajanap' || catLower === 'manga'
    const esArmario = catLower === 'armario'
    if (soloPanelDinamico) state.activeTab = 'dyn'
    if (esArmario) {
      cerrar()
      const abrirNativo = getAbrirPopNativo()
      if (abrirNativo && state.current) {
        abrirNativo(state.current.id, { categoria: 'armario', nodo: state.current })
      }
      return
    }
    root.classList.add('oz-v7-modal-mode')
    root.replaceChildren(construirShellModal(state, title, category, (cat) => vistas.renderTab(cat)))
    bind()
    applyZoom()
    conexiones.dibujarConexiones()
  }

  function toggleBufferUI(headerEl: HTMLElement): void {
    const block = headerEl.closest<HTMLElement>('.pop-paper-buffer-block')
    if (!block) return
    const bKey = `${block.dataset.cableId || ''}-${block.dataset.buffer || ''}`
    const rows = block.querySelector<HTMLElement>('.pop-paper-buffer-rows')
    const arrow = block.querySelector('.buffer-arrow')
    if (!state.closedBuffers.has(bKey)) {
      state.closedBuffers.add(bKey)
      headerEl.classList.add('collapsed')
      if (rows) rows.style.display = 'none'
      if (arrow) arrow.textContent = '▶'
      headerEl.style.borderBottom = 'none'
    } else {
      state.closedBuffers.delete(bKey)
      headerEl.classList.remove('collapsed')
      if (rows) rows.style.display = ''
      if (arrow) arrow.textContent = '▼'
      headerEl.style.borderBottom = '1px solid #e2e8f0'
    }
    guardarEstadoCaja()
    conexiones.dibujarConexiones()
  }

  function abrir(id: number | string, opciones: Record<string, unknown> = {}): void {
    if (getFlags()?.pop_v25_enabled === false) return
    const esArmario = String(opciones.categoria || '').toLowerCase() === 'armario'
    state.current = { id, ...opciones }
    const saved = cargarEstadoCaja(id)

    const cachedData = !esArmario ? state.nodeCache.get(id) : null
    state.nodeData = cachedData || null
    state.activeTab = saved?.activeTab || 'rack'
    state.zoom = saved?.zoom || 1

    const luzGlobal = getLuzGlobal()?.getEstado?.()
    if (luzGlobal?.activa) {
      state.torchDirection = luzGlobal.direccion === 'left' || luzGlobal.direccion === 'L' ? 'left' : 'right'
      state.lampOn = true
    } else {
      state.torchDirection = null
      state.lampOn = false
      state.activeTorchKeys = new Set()
      state.activeTorchTrace = null
    }

    state.cablePositions = saved?.cablePositions || {}
    state.devicePositions = saved?.devicePositions || {}
    state.closedBuffers = new Set(saved?.closedBuffers || [])
    state.connectionWaypoints = saved?.connectionWaypoints || {}
    depurarPuntosMapa(state.connectionWaypoints)
    state.activeLineKey = null
    state.connectionSelection = null
    state.activeRightTab = null
    state.boxPropsData = null
    ensureModal().classList.remove('hidden')

    if (state.nodeData) {
      adoptarLienzoServidor(state.nodeData)
      render()
      conexiones.sincronizarLuzGlobal()
      setTimeout(centrarLienzo, 30)
    } else {
      render()
    }

    cargarNodo().catch((error: unknown) => {
      mostrarAviso(error instanceof Error ? error.message : String(error), 'error')
    })
  }

  function cerrar(): void {
    state.modal?.classList.add('hidden')
    state.dragging = null
  }

  async function recargarNodoActual(): Promise<void> {
    if (state.current?.id) {
      state.nodeCache.delete(state.current.id)
      try {
        await cargarNodo()
      } catch (e) {
        console.warn('Error recargando nodo actual:', e)
      }
    }
  }

  // Eventos globales de luz, atajos y acordeón de buffers
  appEvents.on('ftth:luz-actualizada', () => {
    if (state.modal && !state.modal.classList.contains('hidden')) {
      conexiones.sincronizarLuzGlobal()
    }
  })

  appEvents.on('ftth:luz-apagada', () => {
    state.currentTorchSeq++
    state.lampOn = false
    state.torchDirection = null
    state.activeTorchKeys = new Set()
    state.activeTorchTrace = null
    if (state.modal) {
      state.modal.classList.remove('torchlock', 'torching-left', 'torching-right')
      state.modal.querySelectorAll('[data-action="lamp"]').forEach((b) => b.classList.remove('is-on'))
      state.modal
        .querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]')
        .forEach((b) => b.classList.remove('is-active'))
    }
    conexiones.dibujarConexiones()
  })

  window.addEventListener('keydown', (e) => {
    const isUndo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey
    const isRedo =
      (e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
    const target = e.target as HTMLElement | null
    const tag = (target?.tagName || '').toLowerCase()
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return
    if (isUndo && state.modal && !state.modal.classList.contains('hidden')) {
      e.preventDefault()
      void ejecutarUndo()
    } else if (isRedo && state.modal && !state.modal.classList.contains('hidden')) {
      e.preventDefault()
      void ejecutarRedo()
    }
  })

  document.querySelectorAll('[data-tooltip="Deshacer"]').forEach((b) => {
    b.addEventListener('click', () => {
      if (state.current) void ejecutarUndo()
      else FTTHFusiones.undo()
    })
  })
  document.querySelectorAll('[data-tooltip="Rehacer"]').forEach((b) => {
    b.addEventListener('click', () => {
      void ejecutarRedo()
    })
  })

  document.addEventListener('click', (event) => {
    const objetivo = event.target as Element | null
    const head = objetivo && typeof objetivo.closest === 'function'
      ? objetivo.closest<HTMLElement>('.pop-paper-buffer-head')
      : null
    if (head) toggleBufferUI(head)
  })

  return {
    abrir,
    cerrar,
    toggleBufferUI,
    recargarNodoActual,
    limpiarCache: () => state.nodeCache.clear(),
    ejecutarUndo,
    ejecutarRedo,
    undo: ejecutarUndo,
    redo: ejecutarRedo,
  }
}

export const FTTHPopPapel: PopPapelPublicApi = crearFTTHPopPapel()
