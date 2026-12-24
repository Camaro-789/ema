import { legacyWindow } from "./windowFacade"
import { installLegacy as runLegacyBundle } from "virtual:mapolt-legacy"

let installed = false

/**
 * Ejecuta una sola vez el bundle interno de motores legacy.
 * Los motores reciben el facade `legacyWindow`; nunca el window real.
 */
export function installLegacyBundle(): void {
  if (installed) return
  installed = true
  runLegacyBundle(legacyWindow)
}
