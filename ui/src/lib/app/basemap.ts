/**
 * basemap.ts
 * Inicialización principal de MapLibre GL JS y selector de mapas base (Google).
 * Migrado desde `frontend/js/app.js` a TypeScript estricto.
 */
import type { Map as MaplibreMap } from 'maplibre-gl'
import { appEvents } from '@/lib/events/appEvents'
import { legacyContext } from '@/lib/legacy/registry'
import { FTTHMapa } from '@/lib/map/mapa'
import { getMaplibre, setMap } from '@/lib/map/mapService'

export type BasemapId = 'hybrid' | 'satellite' | 'street' | 'terrain'

export interface FtthBasemapApi {
  aplicar: (type: string) => void
  actual: () => BasemapId
}

let map: MaplibreMap | null = null
let vistaBaseActual: BasemapId = 'satellite'
let basemapInstalado = false

function normalizarBasemap(type: string | null | undefined): BasemapId {
  const valor = String(type || '').toLowerCase()
  if (valor === 'osm') return 'street'
  if (
    valor === 'hybrid' ||
    valor === 'satellite' ||
    valor === 'street' ||
    valor === 'terrain'
  ) {
    return valor
  }
  return 'hybrid'
}

function setBasemap(type: string): void {
  if (!map) return
  const vista = normalizarBasemap(type)
  vistaBaseActual = vista
  try {
    localStorage.setItem('fibermap-basemap', vista)
  } catch {
    // sin storage
  }
  ;(['hybrid', 'satellite', 'street', 'terrain'] as const).forEach((layer) => {
    if (map?.getLayer(`${layer}-tiles`)) {
      map.setLayoutProperty(`${layer}-tiles`, 'visibility', vista === layer ? 'visible' : 'none')
    }
  })
  appEvents.emit('ftth:basemap-cambiada', { vista })
}

function initMap(): void {
  const ml = getMaplibre()
  if (!ml || map) return
  const instance = new ml.Map({
    container: 'map',
    style: 'map-style.json',
    center: [-72.225, 7.766],
    zoom: 17,
    minZoom: 8,
    maxZoom: 21,
    doubleClickZoom: false,
    attributionControl: false,
  })
  map = instance
  instance.on('error', (event) => console.error('MapLibre error:', event?.error || event))
  instance.addControl(
    new ml.AttributionControl({
      customAttribution: 'MapLibre / Google',
    })
  )
  instance.addControl(new ml.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left')

  let layersInitialized = false
  const initializeMapLayers = () => {
    if (layersInitialized) return
    if (!instance.isStyleLoaded()) return
    layersInitialized = true
    instance.resize()
    instance.triggerRepaint()
    if (typeof FTTHMapa.init === 'function') {
      FTTHMapa.init()
    }
    setBasemap('satellite')
  }
  setMap(instance)
  instance.on('load', initializeMapLayers)
  instance.on('style.load', initializeMapLayers)
}

export const FTTHBasemap: FtthBasemapApi = Object.freeze({
  aplicar: setBasemap,
  actual: () => vistaBaseActual,
})

export function instalarBasemap(): void {
  if (basemapInstalado) return
  basemapInstalado = true
  legacyContext.modules.FTTHBasemap = FTTHBasemap
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initMap)
  } else {
    initMap()
  }
}
