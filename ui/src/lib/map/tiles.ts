/**
 * tiles.ts
 * Adaptador opcional de teselas vectoriales (Martin / TILES_URL) para el mapa.
 */
import type { Map as MaplibreMap } from 'maplibre-gl'
import { legacyContext } from '@/lib/legacy/registry'
import { getMap as getGlobalMap } from './mapService'

export interface TilesFlags {
  tiles_url?: string
  tiles_enabled?: boolean
}

export interface TilesDeps {
  getMap?: () => MaplibreMap | null | undefined
  getFlags?: () => TilesFlags
}

export interface TilesEstado {
  url: string
  plantilla: string
  habilitado: boolean
  activo: boolean
  sourceId: string
  capas: readonly string[]
}

export interface TilesMotor {
  SOURCE_ID: string
  LAYER_DUCTOS: string
  LAYER_CABLES: string
  LAYER_POINTS: string
  capas: readonly string[]
  capasGeoVisuales: readonly string[]
  habilitado: () => boolean
  plantilla: () => string
  urlBase: () => string
  estado: (map?: MaplibreMap | null) => TilesEstado
  asegurar: (map?: MaplibreMap | null) => boolean
  activar: (map?: MaplibreMap | null, capasGeo?: readonly string[]) => boolean
  desactivar: (map?: MaplibreMap | null) => boolean
  refrescar: (map?: MaplibreMap | null) => boolean
}

const SOURCE_ID = 'ftth-tiles'
const LAYER_DUCTOS = 'ftth-tiles-ductos-layer'
const LAYER_CABLES = 'ftth-tiles-cables-layer'
const LAYER_POINTS = 'ftth-tiles-points-layer'
const CAPAS = Object.freeze([LAYER_DUCTOS, LAYER_CABLES, LAYER_POINTS])
const FUENTE_CAPA = 'ftth_elementos'
const CAPAS_GEO_VISUALES = Object.freeze([
  'ftth-ductos-layer',
  'ftth-cables-layer',
  'ftth-cables-rayado-layer',
  'ftth-puntos-layer',
  'ftth-estado-halo-layer',
  'ftth-cajas-mangas-layer',
  'ftth-postes-layer',
  'ftth-labels-layer',
  'ftth-cajas-mangas-labels-layer',
])

function readFlagsFromContext(): TilesFlags {
  const raw = legacyContext.modules.FTTH_FLAGS
  if (raw && typeof raw === 'object') {
    return raw as TilesFlags
  }
  return {}
}

export function crearTilesMapa(deps?: TilesDeps): TilesMotor {
  const d = deps || {}
  const getMap = (): MaplibreMap | null => (d.getMap ? d.getMap() || null : getGlobalMap())
  const getFlags = (): TilesFlags => (d.getFlags ? d.getFlags() : readFlagsFromContext()) || {}
  const activos = new WeakSet<MaplibreMap>()

  function urlBase(): string {
    return String(getFlags().tiles_url || '').trim().replace(/\/+$/, '')
  }

  function habilitado(): boolean {
    const flags = getFlags()
    return Boolean(urlBase()) && flags.tiles_enabled === true
  }

  function plantilla(): string {
    const base = urlBase()
    return base ? `${base}/${FUENTE_CAPA}/{z}/{x}/{y}` : ''
  }

  function estado(map?: MaplibreMap | null): TilesEstado {
    const m = map || getMap()
    const base = urlBase()
    return {
      url: base,
      plantilla: plantilla(),
      habilitado: habilitado(),
      activo: Boolean(m && activos.has(m)),
      sourceId: SOURCE_ID,
      capas: CAPAS,
    }
  }

  function asegurarFuente(map: MaplibreMap | null): boolean {
    if (!map || !habilitado()) return false
    try {
      const estiloListo = typeof map.isStyleLoaded !== 'function' || map.isStyleLoaded()
      if (!map.getSource(SOURCE_ID)) {
        if (!estiloListo) return false
        map.addSource(SOURCE_ID, {
          type: 'vector',
          tiles: [plantilla()],
          minzoom: 0,
          maxzoom: 18,
          scheme: 'xyz',
          attribution: '© FiberMap',
        })
      }
      const faltanCapas = CAPAS.some((id) => !map.getLayer(id))
      if (faltanCapas && !estiloListo) return false
      if (!map.getLayer(LAYER_DUCTOS)) {
        map.addLayer({
          id: LAYER_DUCTOS,
          type: 'line',
          source: SOURCE_ID,
          'source-layer': FUENTE_CAPA,
          filter: ['==', ['get', 'categoria'], 'ducto'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#ff5722',
            'line-width': 4,
            'line-dasharray': [2, 1],
            'line-opacity': 0.95,
          },
        })
      }
      if (!map.getLayer(LAYER_CABLES)) {
        map.addLayer({
          id: LAYER_CABLES,
          type: 'line',
          source: SOURCE_ID,
          'source-layer': FUENTE_CAPA,
          filter: ['==', ['get', 'categoria'], 'cables'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#0284c7'],
            'line-width': 3.2,
            'line-opacity': 0.95,
          },
        })
      }
      if (!map.getLayer(LAYER_POINTS)) {
        map.addLayer({
          id: LAYER_POINTS,
          type: 'circle',
          source: SOURCE_ID,
          'source-layer': FUENTE_CAPA,
          filter: ['!', ['in', ['get', 'categoria'], ['literal', ['cables', 'ducto']]]],
          paint: {
            'circle-color': [
              'match', ['get', 'categoria'],
              'cajanap', '#0284c7',
              'manga', '#9333ea',
              'poste', '#64748b',
              '#64748b',
            ],
            'circle-radius': [
              'match', ['get', 'categoria'],
              'cajanap', 8.4,
              'manga', 8.4,
              6,
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffff',
            'circle-opacity': 0.95,
          },
        })
      }
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('[tiles] no se pudieron crear fuente/capas vectoriales:', msg)
      return false
    }
  }

  function activar(map?: MaplibreMap | null, capasGeo?: readonly string[]): boolean {
    const m = map || getMap()
    if (!m || !habilitado() || !asegurarFuente(m)) return false
    const ocultar = Array.isArray(capasGeo) ? capasGeo : CAPAS_GEO_VISUALES
    CAPAS.forEach((id) => {
      try {
        if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'visible')
      } catch {
        /* noop */
      }
    })
    ocultar.forEach((id) => {
      try {
        if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none')
      } catch {
        /* noop */
      }
    })
    activos.add(m)
    return true
  }

  function desactivar(map?: MaplibreMap | null): boolean {
    const m = map || getMap()
    if (!m) return false
    CAPAS.forEach((id) => {
      try {
        if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none')
      } catch {
        /* noop */
      }
    })
    CAPAS_GEO_VISUALES.forEach((id) => {
      try {
        if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'visible')
      } catch {
        /* noop */
      }
    })
    activos.delete(m)
    return true
  }

  function asegurar(map?: MaplibreMap | null): boolean {
    const m = map || getMap()
    if (!m) return false
    if (!habilitado()) {
      if (activos.has(m)) desactivar(m)
      return false
    }
    return activar(m)
  }

  function refrescar(map?: MaplibreMap | null): boolean {
    const m = map || getMap()
    if (!m || !habilitado()) return false
    const estabaActivo = activos.has(m)
    CAPAS.forEach((id) => {
      try {
        if (m.getLayer(id)) m.removeLayer(id)
      } catch {
        /* noop */
      }
    })
    try {
      if (m.getSource(SOURCE_ID)) m.removeSource(SOURCE_ID)
    } catch {
      /* noop */
    }
    if (estabaActivo) return activar(m)
    return asegurarFuente(m)
  }

  return {
    SOURCE_ID,
    LAYER_DUCTOS,
    LAYER_CABLES,
    LAYER_POINTS,
    capas: CAPAS,
    capasGeoVisuales: CAPAS_GEO_VISUALES,
    habilitado,
    plantilla,
    urlBase,
    estado,
    asegurar,
    activar,
    desactivar,
    refrescar,
  }
}

export const FTTHTilesMapa = Object.freeze({ crear: crearTilesMapa })
