/**
 * Registro interno compartido entre TypeScript y los motores legacy empaquetados.
 *
 * Sustituye los accesos a globals legacy por inyección explícita (`ctx`).
 * `modules` y `pop` son almacenes limpios sin fallback a `window`/`legacyWindow`.
 */
import { authSession } from "@/lib/auth/session"
import { appEvents } from "@/lib/events/appEvents"
import { layersBridge } from "@/lib/layers/layersBridge"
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
  modules: Object.create(null),
  pop: Object.create(null),
}
