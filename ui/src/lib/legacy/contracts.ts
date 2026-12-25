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
  showPropertiesModal?: (props: Record<string, any>, geometry?: any) => void
  showPropertiesModalById?: (id: number | string, ev?: Event) => void | Promise<void>
  irAElemento?: (id: number | string) => void
  fitToElements?: (ids: Array<number | string>) => void
  obtenerFeature?: (id: number | string) => any
  resaltarElemento?: (id: number | string) => void
  abrirDiagramaDelElemento?: (id: number | string) => void
  abrirDiagramaGlobal?: (id: number | string, cat?: string, tipo?: string) => void
  eliminarElementoDirecto?: (id: number | string) => Promise<unknown> | unknown
  tieneDiagrama?: (cat: string) => boolean
  ejecutarAccionContextMenu?: (action: string, id: number | string, extra?: any) => void
  pendientesCount?: () => number
  getPendientes?: () => Array<{ tempId: string }>
  descartarPendientes?: (ids: string[]) => number
  setModoSimple?: (simple: boolean) => void
  seleccionarObjeto?: (categoria: string) => void
  guardarObjetos?: () => Promise<unknown> | unknown
  desactivarModoColocacion?: () => void
  activarModoColocacion?: (categoria: string, tipoId: any, nombre: string, color: string) => void
  localizarEventoOTDR?: (...args: any[]) => void
  limpiarEventoOTDR?: () => void
  [key: string]: any
}

export interface LegacyTiposApi {
  showToast?: (mensaje: string, tipo?: string) => void
  getTipos?: (categoria: string) => Promise<any[]>
  openModal?: (categoria?: string) => void
  closeModal?: (categoria?: string) => void
  abrirTipo?: (categoria?: string) => void
  [key: string]: any
}

export interface LegacyPersonalizacionApi {
  open?: (submodulo?: string) => void
  close?: () => void
  [key: string]: any
}

export interface LegacyFiberInspectorApi {
  abrir?: (cableId: number | string, extra?: any) => void
  cerrar?: () => void
  getColor?: (t?: any) => string
  [key: string]: any
}

export interface LegacySplitterInspectorApi {
  abrir?: (deviceId: number | string, opts?: any) => void
  cerrar?: () => void
  [key: string]: any
}

export interface LegacyArmarioPropsApi {
  abrir?: (armarioId: number | string, extra?: any) => void
  cerrar?: () => void
  [key: string]: any
}

export interface LegacyPopPapelApi {
  abrir?: (id: number | string, opts?: any) => any
  cerrar?: () => void
  recargarNodoActual?: () => void
  toggleBufferUI?: (el: Element) => void
  [key: string]: any
}

export interface LegacyLuzApi {
  activar?: (payload: any) => void
  apagar?: () => void
  toggleComunicacion?: () => void
  getEstado?: () => any
  mostrarVentanaTorch?: (estado: any) => void
  [key: string]: any
}

export interface LegacyDiagramaApi {
  abrir?: (...args: any[]) => any
  cerrar?: () => void
  boxId?: () => any
  triggerOtdr?: (...args: any[]) => any
  [key: string]: any
}

export interface LegacyFusionesApi {
  [key: string]: any
}

export interface LegacyIconosApi {
  url?: (categoria: string) => string
  [key: string]: any
}

export interface LegacyCategoriasMapaApi {
  poste: readonly string[]
  cajaManga: readonly string[]
  otrosNodos: readonly string[]
  [key: string]: any
}

export interface LegacyFlagsApi {
  pop_v25_enabled?: boolean
  [key: string]: any
}

export interface LegacyBasemapApi {
  aplicar?: (vista: string) => void
  actual?: () => string
  [key: string]: any
}

export interface LegacyWindowApi {
  FTTHMapa?: LegacyMapaApi
  FTTHTipos?: LegacyTiposApi
  FTTHPersonalizacion?: LegacyPersonalizacionApi
  FTTHFibraInspector?: LegacyFiberInspectorApi
  FTTHFibraGeometria?: Record<string, any>
  FTTHSplitterInspector?: LegacySplitterInspectorApi
  FTTHArmarioPropsModal?: LegacyArmarioPropsApi
  FTTHPopPapel?: LegacyPopPapelApi
  FTTHLuzGlobal?: LegacyLuzApi
  FTTHDiagrama?: LegacyDiagramaApi
  FTTHFusiones?: LegacyFusionesApi
  FTTHIconos?: LegacyIconosApi
  FTTHCategoriasMapa?: LegacyCategoriasMapaApi
  FTTHCapasMapa?: Record<string, any>
  FTTHColocacionMapa?: Record<string, any>
  FTTHOtdrMapa?: Record<string, any>
  FTTHPulsosMapa?: Record<string, any>
  FTTHTrazadoMapa?: Record<string, any>
  FTTHSeleccionMapa?: Record<string, any>
  FTTHTilesMapa?: Record<string, any>
  FTTHClustersMapa?: Record<string, any>
  FTTH_FLAGS?: LegacyFlagsApi
  FTTHFlags?: Record<string, any>
  FTTHBasemap?: LegacyBasemapApi
  FTTHAuth?: Record<string, any>
  FTTHCarpetas?: Record<string, any>
  FTTHSidebar?: Record<string, any>
  ShadcnIslands?: Record<string, any>
  torchClear?: () => void
  toggleComm?: () => void
  [key: string]: any
}

export type LegacyFacade = LegacyWindowApi & Record<string, any>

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

const legacyProxy = new Proxy(legacyWindow, {
  get(target, prop) {
    if (typeof prop === "string") {
      if (Object.prototype.hasOwnProperty.call(legacyContext.modules, prop)) {
        return legacyContext.modules[prop]
      }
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

export const legacy: LegacyFacade = legacyProxy as unknown as LegacyFacade

export const legacyWindowFacade = legacyWindow
