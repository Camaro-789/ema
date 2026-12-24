/**
 * Acceso interno al mapa MapLibre activo.
 *
 * `app.js` (motor legacy empaquetado) publica la instancia en el adaptador de
 * ventana; las islas y servicios TS la leen desde aquí sin usar `window.map`.
 */
import type { Map as MaplibreMap } from "maplibre-gl"
import { legacyWindow } from "@/lib/legacy/windowFacade"

export function getMap(): MaplibreMap | null {
  const map = (legacyWindow as unknown as { map?: MaplibreMap }).map
  return map || null
}

export function getMaplibre(): typeof import("maplibre-gl") | null {
  const lib = (globalThis as unknown as { maplibregl?: typeof import("maplibre-gl") })
    .maplibregl
  return lib || null
}
