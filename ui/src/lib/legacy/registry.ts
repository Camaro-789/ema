/**
 * Registro interno compartido entre TypeScript y los motores legacy empaquetados.
 *
 * Sustituye progresivamente los accesos a globals legacy por inyección explícita (`ctx`).
 * Durante la transición (Partes 2A–2B), `modules` hace fallback de lectura a
 * `legacyWindow` para los módulos aún no migrados; ese fallback se retira en 2C.
 */
import { authSession } from "@/lib/auth/session"
import { appEvents } from "@/lib/events/appEvents"
import { layersBridge } from "@/lib/layers/layersBridge"
import { legacyWindow } from "@/lib/legacy/windowFacade"
import { getMap, setMap } from "@/lib/map/mapService"
import { currentProject } from "@/lib/project/currentProject"
import { dialogs } from "@/lib/ui/dialogs"
import { showToast } from "@/lib/ui/toast"

export interface LegacyContext {
  services: {
    project: typeof currentProject
    map: { get: typeof getMap; set: typeof setMap }
    toast: typeof showToast
    dialogs: typeof dialogs
    events: typeof appEvents
    auth: typeof authSession
    layers: typeof layersBridge
    ui: Record<string, unknown>
    tipos: Record<string, unknown>
    personalizacion: Record<string, unknown>
    fibraInspector: Record<string, unknown>
    splitterInspector: Record<string, unknown>
    armarioProps: Record<string, unknown>
  }
  modules: Record<string, unknown>
  pop: Record<string, unknown>
}

const moduleStore: Record<PropertyKey, unknown> = Object.create(null)
const popStore: Record<PropertyKey, unknown> = Object.create(null)

// Fallback temporal de lectura hacia `legacyWindow` hasta completar Parte 2C.
function createFallbackProxy(store: Record<PropertyKey, unknown>): Record<string, unknown> {
  return new Proxy(store, {
    get(target, prop) {
      if (prop in target) return target[prop]
      return Reflect.get(legacyWindow, prop)
    },
    set(target, prop, value) {
      target[prop] = value
      return true
    },
    has(target, prop) {
      return prop in target || prop in legacyWindow
    },
  })
}

export const legacyContext: LegacyContext = {
  services: {
    project: currentProject,
    map: { get: getMap, set: setMap },
    toast: showToast,
    dialogs,
    events: appEvents,
    auth: authSession,
    layers: layersBridge,
    ui: {},
    tipos: {},
    personalizacion: {},
    fibraInspector: {},
    splitterInspector: {},
    armarioProps: {},
  },
  modules: createFallbackProxy(moduleStore),
  pop: createFallbackProxy(popStore),
}
