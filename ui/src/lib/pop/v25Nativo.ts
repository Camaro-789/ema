/**
 * v25Nativo.ts
 * Gestor de Armario 100% Nativo con paridad total v25.
 * Migrado desde `frontend/js/pop/v25-nativo.js` a TypeScript estricto.
 */
import { legacyContext } from '@/lib/legacy/registry'
import * as engineAdapterPure from './engineAdapterPure'
import * as engineDom from './engineDom'
import { createArmarioStateController } from './engine/armarioState'
import { createCabCableModalsController } from './engine/cabCableModals'
import { createDynViewController } from './engine/dynView'
import { createEquipModalsController } from './engine/equipModals'
import { createMapOltLightSyncController } from './engine/mapOltLightSync'
import { createMatrixViewController } from './engine/matrixView'
import * as engineOpticalModel from './engine/opticalModel'
import { createPulseCommController } from './engine/pulseComm'
import { createRackViewController } from './engine/rackView'
import { createTorchTraceController } from './engine/torchTrace'
import { createTraceSessionController } from './engine/traceSession'
import * as engineUiCleanup from './engine/uiCleanup'
import { createDynModalController, createOzDynTipController } from './engineModals'
import { triggerOtdrArmario, type OtdrArmarioContext } from './engineOtdr'
import { frameLight } from './enginePulse'
import * as enginePure from './enginePure'
import * as engineRouting from './engineRouting'
import * as engineStorage from './engineStorage'
import * as engineTags from './engineTags'
import { createDynUndoController } from './engineUndo'
import { asegurarCssV25, crearV25BodyDom } from './v25BodyTree'
import {
  construirBodyEquipo,
  firmaDatosNodo,
  type EquipmentAddPayload,
  type PlantillaEquipoCatalogo,
  type PopNodoDatosResumen,
} from './v25NativoPure'

interface PopCatalogosNativo {
  catalogTypes: Record<string, PlantillaEquipoCatalogo[]>
  catalogos: Record<string, PlantillaEquipoCatalogo>
}

interface PopNodoArmarioDatos extends PopNodoDatosResumen {
  nodo?: { nombre?: string } | null
  catalogTypes?: Record<string, PlantillaEquipoCatalogo[]>
  catalogos?: Record<string, PlantillaEquipoCatalogo>
}

interface PopEngineApi {
  armarioDataCache?: Map<string, PopNodoArmarioDatos>
  cargarDatosNodo?: (id: number | string) => Promise<PopNodoArmarioDatos>
  currentArmarioId?: number | string | null
  EQUIP_COLOR?: string
  catalogTypes?: Record<string, PlantillaEquipoCatalogo[]>
  _mapaColoresEtiquetas?: Map<string, string>
  __despachandoLuzNativa?: boolean
  __v25DespachadorNativo?: (
    type: string,
    payload: Record<string, unknown>,
    requestId?: string
  ) => Promise<void>
  initV25Engine?: () => void
  applyMapOltData?: (datos: PopNodoArmarioDatos) => void
  MapOltV25?: { applyMapOltData?: (datos: PopNodoArmarioDatos) => void }
  switchView?: (view: string) => void
  updateUI?: () => void
  redraw?: () => void
  applyZoom?: () => void
  toast?: (msg: string, tipo?: string) => void
  handleSaveResult?: (
    requestId: string | undefined,
    res: { ok: boolean; guardadas?: number; error?: string }
  ) => void
  sincronizarLuzDesdePadre?: (estado: Record<string, unknown>) => void
  abrirPropsArmario?: (ev?: Event) => void
  abrirArmarioNativo?: (armarioId: number | string, opciones?: Record<string, unknown>) => void
  cerrarArmarioNativo?: () => void
  toggleComm?: () => void
  openModal?: () => void
  dynAutoLayout?: () => void
  dynUndo?: () => void
  dynRedo?: () => void
  toggleDynCutMode?: () => void
  openCableModal?: () => void
  setTorch?: (arg: string | null) => void
  triggerOtdrArmario?: (arg: string | null) => void
  dynZoom?: (delta: number) => void
  v25ToggleRightDock?: (force?: boolean) => void
  v25SelectElement?: (item: PopSelectedItem | null) => void
  hideLineMenu?: () => void
  closeModal?: () => void
  handleSaveEquipment?: (ev?: Event) => void
  onCatalogoTipoChange?: () => void
  splitN?: (id: number | string | undefined) => number
  splitLoss?: (id: number | string | undefined) => number
  cabName?: (cabId: number | string) => string
  cableUsedCount?: (item: PopSelectedItem) => number | string
  openCablePropsModal?: (id: number | string | undefined) => void
  openEditModal?: (id: number | string | undefined) => void
  enginePure?: typeof enginePure
  engineDom?: typeof engineDom
  engineOpticalModel?: typeof engineOpticalModel
  createArmarioStateController?: typeof createArmarioStateController
  createCabCableModalsController?: typeof createCabCableModalsController
  createDynViewController?: typeof createDynViewController
  createEquipModalsController?: typeof createEquipModalsController
  createMapOltLightSyncController?: typeof createMapOltLightSyncController
  createMatrixViewController?: typeof createMatrixViewController
  createPulseCommController?: typeof createPulseCommController
  createRackViewController?: typeof createRackViewController
  createTorchTraceController?: typeof createTorchTraceController
  createTraceSessionController?: typeof createTraceSessionController
  engineUiCleanup?: typeof engineUiCleanup
  engineAdapterPure?: typeof engineAdapterPure
  engineStorage?: typeof engineStorage
  engineRouting?: typeof engineRouting
  engineTags?: typeof engineTags
  createDynUndoController?: typeof createDynUndoController
  createDynModalController?: typeof createDynModalController
  createOzDynTipController?: typeof createOzDynTipController
  frameLight?: typeof frameLight
  registrarColorEtiqueta?: typeof engineTags.registrarColorEtiqueta
  triggerOtdrArmarioImpl?: (
    dir: string | null | undefined,
    connId?: number | string | null,
    cableId?: number | string | null,
    ctxOtdr?: OtdrArmarioContext
  ) => void
}

interface TiposServiceApi {
  getTipos?: (categoria: string) => Promise<PlantillaEquipoCatalogo[]>
}

interface ArmarioPropsServiceApi {
  abrir?: (id: number | string) => void
}

interface UiBridgeApi {
  setCommData?: (datos: { commOn: boolean; rows: unknown[] }) => void
  closeSlotConfig?: () => void
  closeSignalConfig?: () => void
  closeLineMenu?: () => void
}

interface LuzGlobalBridgeApi {
  getEstado?: () => (Record<string, unknown> & { activa?: boolean }) | null
  activar?: (payload: Record<string, unknown>) => void
  apagar?: () => void
  toggleComunicacion?: () => boolean
  mostrarVentanaTorch?: (st: Record<string, unknown>) => void
}

export interface PopSelectedItem {
  id?: number | string
  tipo?: string
  nombre?: string
  clase?: string
  ratio?: number
  loss?: number
  estado?: string
  cabId?: number | string
  hilos?: number
  capacidad?: number
  tamano?: number
}

function getPop(): PopEngineApi {
  return legacyContext.pop as PopEngineApi
}

function getTiposService(): TiposServiceApi | null {
  const s = legacyContext.services.tipos
  return s && typeof s === 'object' ? (s as TiposServiceApi) : null
}

function getArmarioPropsService(): ArmarioPropsServiceApi | null {
  const s = legacyContext.services.armarioProps
  return s && typeof s === 'object' ? (s as ArmarioPropsServiceApi) : null
}

function getUiBridge(): UiBridgeApi | null {
  const s = legacyContext.services.ui
  return s && typeof s === 'object' ? (s as UiBridgeApi) : null
}

function getLuzGlobal(): LuzGlobalBridgeApi | null {
  const m = legacyContext.modules.FTTHLuzGlobal
  return m && typeof m === 'object' ? (m as LuzGlobalBridgeApi) : null
}

function getApplyFn(pop: PopEngineApi): ((datos: PopNodoArmarioDatos) => void) | null {
  const fn = pop.applyMapOltData || pop.MapOltV25?.applyMapOltData
  return typeof fn === 'function' ? fn : null
}

let modalNativo: HTMLDivElement | null = null
let currentArmarioId: number | string | null = null
let lastDataSig = ''
let cachedCatalogs: PopCatalogosNativo | null = null
const armarioDataCache = new Map<string, PopNodoArmarioDatos>()
const ventanaInitSet = new WeakSet<HTMLElement>()

async function obtenerCatalogosNativo(): Promise<PopCatalogosNativo> {
  if (cachedCatalogs) return cachedCatalogs
  const catalogTypes: Record<string, PlantillaEquipoCatalogo[]> = {}
  const catalogos: Record<string, PlantillaEquipoCatalogo> = {}
  const cats = ['olt', 'odf', 'switches', 'splitter']
  const tiposSrv = getTiposService()
  await Promise.all(
    cats.map(async (cat) => {
      const tipos = tiposSrv?.getTipos ? await tiposSrv.getTipos(cat) : []
      catalogTypes[cat] = Array.isArray(tipos) ? tipos : []
      catalogos[cat === 'switches' ? 'switch' : cat] = catalogTypes[cat][0] || {}
    })
  )
  cachedCatalogs = { catalogTypes, catalogos }
  return cachedCatalogs
}

export async function cargarDatosNodo(id: number | string): Promise<PopNodoArmarioDatos> {
  const [resp, cats] = await Promise.all([
    fetch(`/api/elementos/${id}/nodo`, { cache: 'no-store' }),
    obtenerCatalogosNativo(),
  ])
  if (!resp.ok) throw new Error(`No se pudo cargar el armario #${String(id)}`)
  const nodo = (await resp.json()) as PopNodoArmarioDatos
  const res: PopNodoArmarioDatos = {
    ...nodo,
    armario_id: id,
    armario_nombre: nodo.nodo?.nombre || `Armario #${String(id)}`,
    catalogTypes: cats.catalogTypes,
    catalogos: cats.catalogos,
  }
  armarioDataCache.set(String(id), res)
  return res
}

export async function sincronizarConexionesServidor(
  armarioId: number | string,
  payload: Record<string, unknown>
): Promise<{ guardadas?: number }> {
  const resp = await fetch(`/api/elementos/${armarioId}/conexiones-sincronizar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = (await resp.json().catch(() => ({}))) as {
    detail?: string
    mensaje_es?: string
    guardadas?: number
  }
  if (!resp.ok) {
    throw new Error(data.detail || data.mensaje_es || 'Error sincronizando conexiones.')
  }
  if (payload.lienzo) {
    await fetch(`/api/elementos/${armarioId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propiedades_instancia: { diagrama_lienzo: payload.lienzo } }),
    }).catch(() => {})
  }
  return data
}

export async function guardarLienzoServidor(
  armarioId: number | string,
  lienzo: unknown
): Promise<void> {
  if (!lienzo) return
  await fetch(`/api/elementos/${armarioId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ propiedades_instancia: { diagrama_lienzo: lienzo } }),
  }).catch(() => {})
}

function actualizarCabeceraArmario(datos: PopNodoArmarioDatos | null | undefined): void {
  const brandInfo = modalNativo?.querySelector('#popBrandInfo')
  if (brandInfo && datos?.armario_nombre) {
    const brandTitle = document.createElement('b')
    brandTitle.textContent = `POP · ${String(datos.armario_nombre)}`
    const brandSub = document.createElement('small')
    brandSub.textContent = `Central Office Principal · Armario #${String(currentArmarioId ?? '')}`
    brandInfo.replaceChildren(brandTitle, brandSub)
  }
}

function sincronizarLuzAlAbrir(): void {
  const luz = getLuzGlobal()
  const st = luz?.getEstado?.()
  const pop = getPop()
  if (st?.activa && typeof pop.sincronizarLuzDesdePadre === 'function') {
    pop.sincronizarLuzDesdePadre(st)
  }
}

function ejecutarAccionV25(el: Element, tipo: string, event: Event): void {
  const pop = getPop()
  const accion = el.getAttribute(`data-v25-${tipo}`)
  const arg = el.getAttribute('data-v25-arg')
  switch (accion) {
    case 'abrir-props':
      pop.abrirPropsArmario?.(event)
      break
    case 'switch-dyn':
      pop.switchView?.('dyn')
      break
    case 'switch-tree':
      pop.switchView?.('tree')
      break
    case 'toggle-comm':
      pop.toggleComm?.()
      break
    case 'equip-color':
      if (el instanceof HTMLInputElement) pop.EQUIP_COLOR = el.value
      pop.updateUI?.()
      break
    case 'open-modal':
      pop.openModal?.()
      break
    case 'dyn-auto-layout':
      pop.dynAutoLayout?.()
      break
    case 'dyn-undo':
      pop.dynUndo?.()
      break
    case 'dyn-redo':
      pop.dynRedo?.()
      break
    case 'dyn-cut-mode':
      pop.toggleDynCutMode?.()
      break
    case 'open-cable-modal':
      pop.openCableModal?.()
      break
    case 'torch':
      pop.setTorch?.(arg)
      break
    case 'otdr':
      pop.triggerOtdrArmario?.(arg)
      break
    case 'zoom':
      pop.dynZoom?.(Number(arg))
      break
    case 'toggle-dock':
      pop.v25ToggleRightDock?.(false)
      break
    case 'hide-line-menu':
      pop.hideLineMenu?.()
      break
    case 'close-modal':
      pop.closeModal?.()
      break
    case 'save-equipment':
      event.preventDefault()
      pop.handleSaveEquipment?.(event)
      break
    case 'catalogo-change':
      pop.onCatalogoTipoChange?.()
      break
    default:
      break
  }
}

function configurarAccionesV25(modal: HTMLElement): void {
  if (modal.dataset.accionesV25) return
  modal.dataset.accionesV25 = '1'
  const despachar = (tipo: string) => (event: Event) => {
    const el =
      event.target instanceof Element ? event.target.closest(`[data-v25-${tipo}]`) : null
    if (el && modal.contains(el)) ejecutarAccionV25(el, tipo, event)
  }
  modal.addEventListener('click', despachar('click'))
  modal.addEventListener('input', despachar('input'))
  modal.addEventListener('change', despachar('change'))
  modal.addEventListener('submit', despachar('submit'))
  modal.addEventListener('scroll', despachar('scroll'), true)
}

function inicializarVentanaArmario(el: HTMLElement): void {
  if (ventanaInitSet.has(el)) return
  ventanaInitSet.add(el)

  const pop = getPop()
  const btnMax = el.querySelector<HTMLButtonElement>('#pop-v25-btn-maximize')
  if (btnMax) {
    btnMax.onclick = (e) => {
      e.preventDefault()
      e.stopPropagation()
      const isMax = el.classList.toggle('is-maximized')
      const icono = document.createElement('i')
      icono.className = isMax
        ? 'fa-solid fa-down-left-and-up-right-to-center'
        : 'fa-solid fa-up-right-and-down-left-from-center'
      btnMax.replaceChildren(icono)
      btnMax.title = isMax ? 'Reducir ventana' : 'Maximizar ventana'
      pop.redraw?.()
      pop.applyZoom?.()
    }
  }

  const dock = el.querySelector<HTMLElement>('#v25RightDock')
  const tabs = el.querySelectorAll<HTMLElement>('#v25DockTabs .v25-dock-tab')
  const pages: Record<string, HTMLElement | null> = {
    info: el.querySelector('#v25DockPageInfo'),
    history: el.querySelector('#v25DockPageHistory'),
    images: el.querySelector('#v25DockPageImages'),
    pending: el.querySelector('#v25DockPagePending'),
  }

  tabs.forEach((tab) => {
    tab.onclick = () => {
      const key = tab.dataset.dockTab || ''
      tabs.forEach((t) => t.classList.toggle('is-active', t === tab))
      Object.entries(pages).forEach(([k, page]) => {
        if (page) page.classList.toggle('is-active', k === key)
      })
    }
  })

  const resizer = el.querySelector<HTMLElement>('#v25DockResizer')
  if (resizer && dock) {
    let isResizing = false
    let startRX = 0
    let startRW = 0
    resizer.addEventListener('mousedown', (e) => {
      isResizing = true
      startRX = e.clientX
      startRW = dock.offsetWidth
      document.body.style.cursor = 'ew-resize'
      const onMouseMove = (ev: MouseEvent) => {
        if (!isResizing) return
        const delta = startRX - ev.clientX
        const newW = Math.max(240, Math.min(600, startRW + delta))
        dock.style.width = `${newW}px`
        pop.applyZoom?.()
      }
      const onMouseUp = () => {
        isResizing = false
        document.body.style.cursor = ''
        document.removeEventListener('mousemove', onMouseMove)
        document.removeEventListener('mouseup', onMouseUp)
      }
      document.addEventListener('mousemove', onMouseMove)
      document.addEventListener('mouseup', onMouseUp)
    })
  }

  const fileInput = el.querySelector<HTMLInputElement>('#v25DockFileInput')
  const preview = el.querySelector<HTMLElement>('#v25DockImagesPreview')
  if (fileInput && preview) {
    fileInput.onchange = () => {
      const files = Array.from(fileInput.files || [])
      files.forEach((f) => {
        const reader = new FileReader()
        reader.onload = (re) => {
          const result = re.target?.result
          if (typeof result !== 'string') return
          const img = document.createElement('img')
          img.src = result
          img.style.cssText =
            'width:64px;height:64px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;'
          preview.appendChild(img)
        }
        reader.readAsDataURL(f)
      })
      pop.toast?.(`📷 ${files.length} imagen(es) agregada(s)`)
    }
  }
}

export function abrirArmarioNativo(
  armarioId: number | string,
  _opciones: Record<string, unknown> = {}
): void {
  const pop = getPop()
  asegurarCssV25()
  currentArmarioId = armarioId
  pop.currentArmarioId = armarioId

  const oldBackdrop = document.getElementById('popModalV25Backdrop')
  if (oldBackdrop) oldBackdrop.remove()

  if (!modalNativo) {
    modalNativo = document.createElement('div')
    modalNativo.className = 'pop-modal-v25-native'
    modalNativo.id = 'popModalV25Native'
    modalNativo.replaceChildren(crearV25BodyDom())
    document.body.appendChild(modalNativo)
    configurarAccionesV25(modalNativo)
  }

  modalNativo.classList.remove('hidden')
  document.body.classList.add('pop-armario-open')
  inicializarVentanaArmario(modalNativo)

  const btnEditDirect = modalNativo.querySelector<HTMLButtonElement>('#btnEditArmarioProps')
  if (btnEditDirect) {
    btnEditDirect.onclick = (e) => {
      e.preventDefault()
      e.stopPropagation()
      getArmarioPropsService()?.abrir?.(currentArmarioId ?? 1)
    }
  }
  const btnClose = modalNativo.querySelector<HTMLButtonElement>('#pop-v25-host-close')
  if (btnClose) btnClose.onclick = cerrarArmarioNativo

  pop.__v25DespachadorNativo = async (type, payload, requestId) => {
    const aid = currentArmarioId
    if (aid == null) return
    try {
      if (type === 'ready') {
        const datos = await cargarDatosNodo(aid)
        actualizarCabeceraArmario(datos)
        const applyFn = getApplyFn(pop)
        if (applyFn) {
          lastDataSig = firmaDatosNodo(datos)
          applyFn(datos)
          setTimeout(() => {
            if (typeof pop.switchView === 'function') pop.switchView('dyn')
            else pop.updateUI?.()
            sincronizarLuzAlAbrir()
          }, 40)
        }
      } else if (type === 'sync-connections') {
        const res = await sincronizarConexionesServidor(aid, payload)
        armarioDataCache.delete(String(aid))
        pop.handleSaveResult?.(requestId, { ok: true, guardadas: res.guardadas || 0 })
        if (requestId && !String(requestId).startsWith('auto-')) {
          pop.toast?.('Conexiones guardadas exitosamente en el servidor')
        }
      } else if (type === 'save-lienzo') {
        await guardarLienzoServidor(aid, payload.lienzo)
      } else if (type === 'torch-lock') {
        pop.__despachandoLuzNativa = true
        try {
          payload.fuente = 'armario'
          payload.origen = payload.origen || payload.origin || 'Armario OLT / Equipo'
          if (payload.potencia == null && payload.potVal != null) {
            payload.potencia = payload.potVal
          }
          getLuzGlobal()?.activar?.(payload)
        } finally {
          pop.__despachandoLuzNativa = false
        }
      } else if (type === 'torch-unlock') {
        pop.__despachandoLuzNativa = true
        try {
          getLuzGlobal()?.apagar?.()
        } finally {
          pop.__despachandoLuzNativa = false
        }
      } else if (type === 'comm-toggle') {
        getLuzGlobal()?.toggleComunicacion?.()
      } else if (type === 'equipment-add') {
        const body = construirBodyEquipo(payload as EquipmentAddPayload, pop.catalogTypes)
        const resp = await fetch(`/api/elementos/${aid}/dispositivos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!resp.ok) {
          const errData = (await resp.json().catch(() => ({}))) as { detail?: string }
          throw new Error(errData.detail || 'No se pudo guardar el equipo.')
        }
        const datos = await cargarDatosNodo(aid)
        const applyFn = getApplyFn(pop)
        if (applyFn) {
          lastDataSig = firmaDatosNodo(datos)
          applyFn(datos)
        }
      } else if (type === 'equipment-delete') {
        const id = Number(payload.dispositivo_id)
        if (id) {
          if (Array.isArray(payload.conexiones)) {
            await sincronizarConexionesServidor(aid, { conexiones: payload.conexiones }).catch(
              (e) => {
                console.warn('[v25-nativo] Error sincronizando conexiones previas al borrado:', e)
              }
            )
          }
          const resp = await fetch(`/api/contenedores/${aid}/dispositivos/${id}?forzar=true`, {
            method: 'DELETE',
          })
          if (!resp.ok) {
            const errJson = (await resp.json().catch(() => ({}))) as {
              detail?: string
              mensaje_es?: string
            }
            console.error('[v25-nativo] Error al eliminar equipo:', errJson)
            pop.toast?.(
              errJson.detail ||
                errJson.mensaje_es ||
                'No se pudo eliminar el equipo en el servidor.',
              'err'
            )
          }
          armarioDataCache.delete(String(aid))
          const datos = await cargarDatosNodo(aid)
          const applyFn = getApplyFn(pop)
          if (applyFn) {
            lastDataSig = firmaDatosNodo(datos)
            applyFn(datos)
          }
        }
      } else if (type === 'cable-delete') {
        const cid = Number(payload.cable_id)
        if (cid) {
          if (Array.isArray(payload.conexiones)) {
            await sincronizarConexionesServidor(aid, { conexiones: payload.conexiones }).catch(
              () => {}
            )
          }
          const cuerpo = {
            extremo_A_id: null,
            extremo_B_id: null,
            propiedades_instancia: { lado_A: null, lado_B: null },
          }
          await fetch(`/api/elementos/${cid}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo),
          }).catch(() => {})
          armarioDataCache.delete(String(aid))
          const datos = await cargarDatosNodo(aid)
          const applyFn = getApplyFn(pop)
          if (applyFn) {
            lastDataSig = firmaDatosNodo(datos)
            applyFn(datos)
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error('[v25-nativo]', type, err)
      pop.toast?.(msg, 'err')
      if (type === 'sync-connections') {
        pop.handleSaveResult?.(requestId, { ok: false, error: msg })
      }
    }
  }

  pop._mapaColoresEtiquetas = pop._mapaColoresEtiquetas || new Map()
  if (typeof pop.initV25Engine === 'function') {
    pop.initV25Engine()
  }

  const applyFn = getApplyFn(pop)
  if (applyFn && motorArrancado) {
    const cached = armarioDataCache.get(String(armarioId))
    if (cached) {
      actualizarCabeceraArmario(cached)
      lastDataSig = firmaDatosNodo(cached)
      applyFn(cached)
    }
    setTimeout(() => {
      if (typeof pop.switchView === 'function') pop.switchView('dyn')
      else pop.updateUI?.()
      sincronizarLuzAlAbrir()
    }, 50)

    cargarDatosNodo(armarioId)
      .then((d) => {
        actualizarCabeceraArmario(d)
        const nuevaFirma = firmaDatosNodo(d)
        if (nuevaFirma !== lastDataSig) {
          lastDataSig = nuevaFirma
          applyFn(d)
        }
        sincronizarLuzAlAbrir()
        pop.updateUI?.()
      })
      .catch(console.error)
  }
  motorArrancado = true
}

let motorArrancado = false

export function cerrarArmarioNativo(): void {
  document.body.classList.remove('pop-armario-open')
  if (modalNativo) modalNativo.classList.add('hidden')
  const backdrop = document.getElementById('popModalV25Backdrop')
  if (backdrop) backdrop.classList.add('hidden')

  const ui = getUiBridge()
  if (ui) {
    ui.setCommData?.({ commOn: false, rows: [] })
    ui.closeSlotConfig?.()
    ui.closeSignalConfig?.()
    ui.closeLineMenu?.()
  }
  ['commLegend', 'hoverTrace', 'lineMenu', 'cableConnMenu', 'ozDynNodeMenu'].forEach((id) => {
    const el = document.getElementById(id)
    if (el) el.classList.add('hidden')
  })

  const luz = getLuzGlobal()
  const st = luz?.getEstado?.()
  if (st?.activa) {
    luz?.mostrarVentanaTorch?.(st)
  }
}

export function registrarV25NativoEnContexto(): void {
  const pop = getPop()
  pop.armarioDataCache = armarioDataCache
  pop.cargarDatosNodo = cargarDatosNodo
  pop.abrirPropsArmario = (ev?: Event) => {
    if (ev) {
      ev.preventDefault()
      ev.stopPropagation()
    }
    const aid = currentArmarioId ?? 1
    getArmarioPropsService()?.abrir?.(aid)
  }
  pop.abrirArmarioNativo = abrirArmarioNativo
  pop.cerrarArmarioNativo = cerrarArmarioNativo
  pop.enginePure = enginePure
  pop.engineDom = engineDom
  pop.engineOpticalModel = engineOpticalModel
  pop.createArmarioStateController = createArmarioStateController
  pop.createCabCableModalsController = createCabCableModalsController
  pop.createDynViewController = createDynViewController
  pop.createEquipModalsController = createEquipModalsController
  pop.createMapOltLightSyncController = createMapOltLightSyncController
  pop.createMatrixViewController = createMatrixViewController
  pop.createPulseCommController = createPulseCommController
  pop.createRackViewController = createRackViewController
  pop.createTorchTraceController = createTorchTraceController
  pop.createTraceSessionController = createTraceSessionController
  pop.engineUiCleanup = engineUiCleanup
  pop.engineAdapterPure = engineAdapterPure
  pop.engineStorage = engineStorage
  pop.engineRouting = engineRouting
  pop.engineTags = engineTags
  pop.createDynUndoController = createDynUndoController
  pop.createDynModalController = createDynModalController
  pop.createOzDynTipController = createOzDynTipController
  pop.frameLight = frameLight
  pop.registrarColorEtiqueta = engineTags.registrarColorEtiqueta
  pop.triggerOtdrArmarioImpl = triggerOtdrArmario

  pop.v25ToggleRightDock = (force?: boolean) => {
    const dock = document.getElementById('v25RightDock')
    if (!dock) return
    const isCol = typeof force === 'boolean' ? !force : !dock.classList.contains('is-collapsed')
    dock.classList.toggle('is-collapsed', isCol)
    if (typeof pop.applyZoom === 'function') setTimeout(() => pop.applyZoom?.(), 50)
  }

  pop.v25SelectElement = (item: PopSelectedItem | null) => {
    const dock = document.getElementById('v25RightDock')
    if (dock && dock.classList.contains('is-collapsed')) {
      dock.classList.remove('is-collapsed')
    }
    const tabInfo = document.querySelector<HTMLElement>('#v25DockTabs [data-dock-tab="info"]')
    if (tabInfo) tabInfo.click()

    const titleEl = document.getElementById('v25DockInfoTitle')
    const descEl = document.getElementById('v25DockInfoDesc')
    const detEl = document.getElementById('v25DockInfoDetails')
    if (!titleEl || !detEl) return

    if (!item) {
      titleEl.textContent = 'Propiedades de Splitter / Elemento'
      if (descEl) {
        descEl.textContent =
          'Haz clic en un splitter, cable u otro equipo del diagrama para ver y gestionar sus propiedades aquí.'
      }
      detEl.style.display = 'none'
      detEl.replaceChildren()
      return
    }

    detEl.style.display = 'flex'
    detEl.replaceChildren()

    const isSplitter = item.tipo === 'SPLITTER'
    const isCable = item.hilos != null || item.capacidad != null
    const isEquipo = !isCable && Boolean(item.tipo)

    titleEl.textContent = item.nombre || (isSplitter ? 'Splitter' : isCable ? 'Cable' : 'Equipo')
    if (descEl) {
      descEl.textContent = isSplitter
        ? `Splitter ${item.clase || 'AF'} · División 1:${item.ratio || (pop.splitN ? pop.splitN(item.id) : 8)}`
        : isCable
          ? `Cable de ${item.hilos || 0} hilos`
          : `${item.tipo || 'Equipo'} (${item.tamano || 1}U)`
    }

    const addRow = (label: string, val: string | number) => {
      const row = document.createElement('div')
      row.className = 'v25-dock-prop-row'
      const labelEl = document.createElement('span')
      labelEl.className = 'v25-dock-prop-label'
      labelEl.textContent = label
      const valEl = document.createElement('span')
      valEl.className = 'v25-dock-prop-val'
      valEl.textContent = String(val)
      row.replaceChildren(labelEl, valEl)
      detEl.appendChild(row)
    }

    if (isSplitter) {
      const outN = item.ratio || (pop.splitN ? pop.splitN(item.id) : 8)
      const loss = item.loss != null ? item.loss : pop.splitLoss ? pop.splitLoss(item.id) : 10.7
      addRow('Tipo', 'SPLITTER')
      addRow('Clase', item.clase || 'AF')
      addRow('División', `1:${outN}`)
      addRow('Atenuación', `-${Number(loss).toFixed(1)} dB`)
      addRow(
        'Conexión Clientes',
        item.clase === 'AC' ? 'Permitida (AC)' : 'No permitida (AF Primario)'
      )
      addRow('Estado', item.estado || 'Operativo')
      addRow('Gabinete', item.cabId && pop.cabName ? pop.cabName(item.cabId) : 'Rack')
    } else if (isCable) {
      addRow('Tipo', 'CABLE ÓPTICO')
      addRow('Hilos totales', item.hilos || 0)
      addRow('Hilos usados', pop.cableUsedCount ? pop.cableUsedCount(item) : '-')
      addRow('Gabinete / Pos', item.cabId && pop.cabName ? pop.cabName(item.cabId) : 'Entrada')
    } else if (isEquipo) {
      addRow('Tipo', item.tipo || 'Equipo')
      addRow('Tamaño', `${item.tamano || 1}U`)
      addRow('Estado', item.estado || 'Operativo')
      addRow('Gabinete', item.cabId && pop.cabName ? pop.cabName(item.cabId) : 'Rack')
    }

    const btnEdit = document.createElement('button')
    btnEdit.type = 'button'
    btnEdit.className = 'btn dark sm'
    btnEdit.style.cssText = 'margin-top:10px;width:100%;padding:6px;'
    btnEdit.textContent = 'Editar propiedades del elemento'
    btnEdit.onclick = () => {
      if (isCable) {
        pop.openCablePropsModal?.(item.id)
      } else {
        pop.openEditModal?.(item.id)
      }
    }
    detEl.appendChild(btnEdit)
  }
}
