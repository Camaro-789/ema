/**
 * Contratos tipados de los motores legacy empaquetados.
 *
 * Las islas React y servicios TS consumen estos adaptadores en lugar de leer
 * globals del navegador. La implementación vive en el almacén interno del facade de
 * ventana; si un contrato no existe todavía devuelve `undefined`.
 */
import { legacyContext } from "./registry"
import { legacyWindow } from "./windowFacade"

export interface LegacyMapaApi {
  init?: () => void
  cargarTodosElementos?: () => Promise<unknown> | void
  showPropertiesModal?: (props: Record<string, unknown>, geometry?: unknown) => void
  showPropertiesModalById?: (id: number | string, ev?: Event) => void | Promise<void>
  irAElemento?: (id: number | string) => void
  fitToElements?: (ids: Array<number | string>) => void
  obtenerFeature?: (id: number | string) => Record<string, unknown> | null | undefined
  resaltarElemento?: (id: number | string) => void
  abrirDiagramaDelElemento?: (id: number | string) => void
  abrirDiagramaGlobal?: (id: number | string, cat?: string, tipo?: string) => void
  eliminarElementoDirecto?: (id: number | string) => Promise<unknown> | unknown
  tieneDiagrama?: (cat: string) => boolean
  ejecutarAccionContextMenu?: (action: string, id: number | string, extra?: unknown) => void
  pendientesCount?: () => number
  getPendientes?: () => Array<{ tempId: string }>
  descartarPendientes?: (ids: string[]) => number
  setModoSimple?: (simple: boolean) => void
  seleccionarObjeto?: (categoria: string) => void
  guardarObjetos?: () => Promise<unknown> | unknown
  desactivarModoColocacion?: () => void
  activarModoColocacion?: (categoria: string, tipoId: number | string | null, nombre: string, color: string) => void
  localizarEventoOTDR?: (...args: unknown[]) => void
  limpiarEventoOTDR?: () => void
  [key: string]: unknown
}

export interface LegacyTiposApi {
  showToast?: (mensaje: string, tipo?: string) => void
  getTipos?: (categoria: string) => Promise<Array<Record<string, unknown>>>
  openModal?: (categoria?: string) => void
  closeModal?: (categoria?: string) => void
  abrirTipo?: (categoria?: string) => void
  [key: string]: unknown
}

export interface LegacyPersonalizacionApi {
  open?: (submodulo?: string) => void
  close?: () => void
  [key: string]: unknown
}

export interface LegacyFiberInspectorApi {
  abrir?: (cableId: number | string, extra?: unknown) => void
  cerrar?: () => void
  getColor?: (t?: unknown) => string
  [key: string]: unknown
}

export interface LegacySplitterInspectorApi {
  abrir?: (deviceId: number | string, opts?: unknown) => void
  cerrar?: () => void
  [key: string]: unknown
}

export interface LegacyArmarioPropsApi {
  abrir?: (armarioId: number | string, extra?: unknown) => void
  cerrar?: () => void
  [key: string]: unknown
}

export interface LegacyPopPapelApi {
  abrir?: (id: number | string, opts?: unknown) => unknown
  cerrar?: () => void
  recargarNodoActual?: () => void
  toggleBufferUI?: (el: Element) => void
  [key: string]: unknown
}

export interface LegacyPopNativoApi {
  abrir?: (id: number | string, opts?: unknown) => unknown
  cerrar?: () => void
  [key: string]: unknown
}

export interface LegacyLuzApi {
  activar?: (payload: unknown) => void
  apagar?: () => void
  toggleComunicacion?: () => void
  getEstado?: () => Record<string, unknown> | null | undefined
  mostrarVentanaTorch?: (estado: unknown) => void
  [key: string]: unknown
}

export interface LegacyDiagramaApi {
  abrir?: (...args: unknown[]) => unknown
  cerrar?: () => void
  boxId?: () => number | string | null | undefined
  triggerOtdr?: (...args: unknown[]) => unknown
  [key: string]: unknown
}

export interface LegacyFusionesApi {
  [key: string]: unknown
}

export interface LegacyIconosApi {
  url?: (categoria: string) => string
  [key: string]: unknown
}

export interface LegacyCategoriasMapaApi {
  poste: readonly string[]
  cajaManga: readonly string[]
  otrosNodos: readonly string[]
  [key: string]: unknown
}

export interface LegacyFlagsApi {
  pop_v25_enabled?: boolean
  [key: string]: unknown
}

export interface LegacyBasemapApi {
  aplicar?: (vista: string) => void
  actual?: () => string
  [key: string]: unknown
}

export interface LegacyFibraGeometriaApi {
  coordsDeTrazado: (geom: unknown) => Array<[number, number]>
  reconciliarRuta?: (...args: unknown[]) => unknown
  [key: string]: unknown
}

export interface LegacyEqItem {
  id?: number | string
  nombre?: string
  tipo_id?: number | string | null
  tipo_nombre?: string
  clase?: string
  ratio?: number
  division?: string
  loss?: number
  tags?: string[]
  etiquetas?: string[]
  etiqueta?: string
  nota?: string
  propiedades?: Record<string, unknown>
  [key: string]: unknown
}

export interface LegacyNodeData {
  dispositivos?: Array<Record<string, unknown>>
  [key: string]: unknown
}

export interface LegacyWindowApi {
  FTTHMapa?: LegacyMapaApi
  FTTHTipos?: LegacyTiposApi
  FTTHPersonalizacion?: LegacyPersonalizacionApi
  FTTHFibraInspector?: LegacyFiberInspectorApi
  FTTHFibraGeometria?: LegacyFibraGeometriaApi
  FTTHSplitterInspector?: LegacySplitterInspectorApi
  FTTHArmarioPropsModal?: LegacyArmarioPropsApi
  FTTHPopPapel?: LegacyPopPapelApi
  POPNativo?: LegacyPopNativoApi
  FTTHLuzGlobal?: LegacyLuzApi
  FTTHDiagrama?: LegacyDiagramaApi
  FTTHFusiones?: LegacyFusionesApi
  FTTHIconos?: LegacyIconosApi
  FTTHCategoriasMapa?: LegacyCategoriasMapaApi
  FTTHCapasMapa?: Record<string, unknown>
  FTTHColocacionMapa?: Record<string, unknown>
  FTTHOtdrMapa?: Record<string, unknown>
  FTTHPulsosMapa?: Record<string, unknown>
  FTTHTrazadoMapa?: Record<string, unknown>
  FTTHSeleccionMapa?: Record<string, unknown>
  FTTHTilesMapa?: Record<string, unknown>
  FTTHClustersMapa?: Record<string, unknown>
  FTTH_FLAGS?: LegacyFlagsApi
  FTTHFlags?: Record<string, unknown>
  FTTHBasemap?: LegacyBasemapApi
  setBasemap?: (vista: string) => void
  FTTHAuth?: Record<string, unknown>
  FTTHCarpetas?: Record<string, unknown>
  FTTHSidebar?: Record<string, unknown>
  ShadcnIslands?: Record<string, unknown>
  currentProjectId?: number | null
  currentProjectName?: string
  parent?: LegacyWindowApi
  nodeData?: LegacyNodeData
  splitterTypes?: Array<Record<string, unknown>>
  catalogTypes?: Record<string, Array<Record<string, unknown>>>
  eqById?: (id: number | string) => LegacyEqItem | null | undefined
  mostrarAviso?: (msg: string, tipo?: string) => void
  nodeCache?: Map<unknown, unknown>
  armarioDataCache?: Map<string, unknown>
  cargarNodo?: () => Promise<void> | void
  renderDyn?: () => void
  updateUI?: () => void
  torchClear?: () => void
  toggleComm?: () => void
  [key: string]: unknown
}

export type LegacyFacade = LegacyWindowApi & Record<string, unknown>

const SERVICE_ALIASES: Record<string, keyof typeof legacyContext.services> = {
  ShadcnIslands: "ui",
  FTTHTipos: "tipos",
  FTTHCarpetas: "layers",
  FTTHPersonalizacion: "personalizacion",
  FTTHFibraInspector: "fibraInspector",
  FTTHSplitterInspector: "splitterInspector",
  FTTHArmarioPropsModal: "armarioProps",
  FTTHAuth: "auth",
}

const legacyProxy = new Proxy(legacyWindow as LegacyFacade, {
  get(target, prop) {
    if (typeof prop === "string") {
      if (prop in legacyContext.modules) return legacyContext.modules[prop]
      const alias = SERVICE_ALIASES[prop]
      if (alias) return legacyContext.services[alias]
      if (prop in legacyContext.pop) return legacyContext.pop[prop]
    }
    return Reflect.get(target, prop)
  },
  set(target, prop, value) {
    if (typeof prop === "string" && prop in legacyContext.modules) {
      legacyContext.modules[prop] = value
      return true
    }
    return Reflect.set(target, prop, value)
  },
})

export const legacy: LegacyFacade = legacyProxy

export const legacyWindowFacade = legacyWindow
