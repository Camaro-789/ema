/**
 * API pública de la aplicación empaquetada para integraciones y pruebas E2E.
 *
 * Se importa desde el propio bundle (`/ui-islands/islands.js`) para compartir la
 * misma instancia de módulos/servicios; no se publica nada en `window`.
 */
import { appController } from "@/lib/app/appController"
import { authSession } from "@/lib/auth/session"
import { appEvents } from "@/lib/events/appEvents"
import { layersBridge } from "@/lib/layers/layersBridge"
import { legacy } from "@/lib/legacy/contracts"
import { legacyWindow } from "@/lib/legacy/windowFacade"
import { getMap } from "@/lib/map/mapService"
import { currentProject } from "@/lib/project/currentProject"
import { railController } from "@/lib/rail/railController"

export const app = {
  get mapa() {
    return legacy.FTTHMapa
  },
  get tipos() {
    return legacy.FTTHTipos
  },
  get popPapel() {
    return legacy.FTTHPopPapel
  },
  get luz() {
    return legacy.FTTHLuzGlobal
  },
  get diagrama() {
    return legacy.FTTHDiagrama
  },
  get fibraInspector() {
    return legacy.FTTHFibraInspector
  },
  get fusiones() {
    return legacy.FTTHFusiones
  },
  get iconos() {
    return legacy.FTTHIconos
  },
  get flags() {
    return legacy.FTTH_FLAGS
  },
  get basemap() {
    return legacy.FTTHBasemap
  },
  get carpetas() {
    return layersBridge
  },
  get pop() {
    return {
      abrir: (id: number | string, opts?: any) => legacyWindow.POPNativo?.abrir?.(id, opts),
      cerrar: () => legacyWindow.POPNativo?.cerrar?.(),
    }
  },
  ui: appController,
  events: appEvents,
  auth: authSession,
  project: currentProject,
  rail: railController,
  getMap,
}
