/**
 * clusters.ts
 * Clustering opcional de nodos (puntos) para mapas con miles de elementos.
 */
import type { Feature, Point } from 'geojson'
import type { GeoJSONSource, MapGeoJSONFeature, MapLayerMouseEvent, Map as MaplibreMap } from 'maplibre-gl'
import { legacyContext } from '@/lib/legacy/registry'
import { getMap as getGlobalMap } from './mapService'

export interface ClustersFlags {
  clustering_enabled?: boolean
  tiles_enabled?: boolean
  tiles_url?: string
}

export interface ClustersDeps {
  getMap?: () => MaplibreMap | null | undefined
  getFlags?: () => ClustersFlags
}

export interface ClustersEstado {
  habilitado: boolean
  activo: boolean
  sourceId: string
  layerClusters: string
  layerCount: string
  clusterMaxZoom: number
}

export interface ClusterFeatureInput {
  id?: string | number
  geometry?: { type?: string; coordinates?: number[] }
  properties?: { id?: string | number; categoria?: string }
}

export interface ClustersMotor {
  SOURCE_ID: string
  LAYER_CLUSTERS: string
  LAYER_COUNT: string
  CLUSTER_MAX_ZOOM: number
  capasPuntos: readonly string[]
  habilitado: () => boolean
  estado: (map?: MaplibreMap | null) => ClustersEstado
  asegurar: (map?: MaplibreMap | null) => boolean
  actualizar: (map?: MaplibreMap | null, features?: ClusterFeatureInput[]) => boolean
}

const SOURCE_ID = 'ftth-elementos-cluster'
const LAYER_CLUSTERS = 'ftth-clusters-layer'
const LAYER_COUNT = 'ftth-clusters-count-layer'
const CLUSTER_MAX_ZOOM = 14
const CLUSTER_RADIUS = 50
const CAPAS_PUNTOS_INDIVIDUALES = Object.freeze([
  'ftth-puntos-layer',
  'ftth-estado-halo-layer',
  'ftth-cajas-mangas-layer',
  'ftth-postes-layer',
  'ftth-labels-layer',
  'ftth-cajas-mangas-labels-layer',
])

function readFlagsFromContext(): ClustersFlags {
  const raw = legacyContext.modules.FTTH_FLAGS
  if (raw && typeof raw === 'object') {
    return raw as ClustersFlags
  }
  return {}
}

export function crearClustersMapa(deps?: ClustersDeps): ClustersMotor {
  const d = deps || {}
  const getMap = (): MaplibreMap | null => (d.getMap ? d.getMap() || null : getGlobalMap())
  const getFlags = (): ClustersFlags => (d.getFlags ? d.getFlags() : readFlagsFromContext()) || {}
  const listos = new WeakSet<MaplibreMap>()
  const handlersCluster = new WeakMap<MaplibreMap, (e: MapLayerMouseEvent) => void>()

  function habilitado(): boolean {
    const flags = getFlags()
    const tilesActivas = flags.tiles_enabled === true && String(flags.tiles_url || '').trim()
    return flags.clustering_enabled === true && !tilesActivas
  }

  function estado(map?: MaplibreMap | null): ClustersEstado {
    const m = map || getMap()
    return {
      habilitado: habilitado(),
      activo: Boolean(m && listos.has(m)),
      sourceId: SOURCE_ID,
      layerClusters: LAYER_CLUSTERS,
      layerCount: LAYER_COUNT,
      clusterMaxZoom: CLUSTER_MAX_ZOOM,
    }
  }

  function _featuresPunto(features?: ClusterFeatureInput[]): Feature<Point>[] {
    const salida: Feature<Point>[] = []
    ;(features || []).forEach((f) => {
      if (!f || !f.geometry || f.geometry.type !== 'Point') return
      const coords = f.geometry.coordinates
      if (!Array.isArray(coords) || coords.length < 2) return
      salida.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [Number(coords[0]), Number(coords[1])] },
        properties: {
          id: f.id != null ? f.id : f.properties?.id,
          categoria: f.properties?.categoria || '',
        },
      })
    })
    return salida
  }

  function _expansion(map: MaplibreMap, evento: MapLayerMouseEvent): void {
    const f: MapGeoJSONFeature | undefined = evento?.features?.[0]
    if (!map || !f) return
    const clusterId = Number(f.properties?.cluster_id)
    const src = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
    if (!Number.isFinite(clusterId) || !src || typeof src.getClusterExpansionZoom !== 'function') return
    if (f.geometry.type !== 'Point') return
    const center: [number, number] = [Number(f.geometry.coordinates[0]), Number(f.geometry.coordinates[1])]
    void src
      .getClusterExpansionZoom(clusterId)
      .then((zoom) => {
        map.easeTo({
          center,
          zoom: Math.min(20, Number(zoom) || map.getZoom() + 2),
          duration: 350,
        })
      })
      .catch(() => {
        /* noop */
      })
  }

  function asegurar(map?: MaplibreMap | null): boolean {
    const m = map || getMap()
    if (!m || !habilitado()) return false
    try {
      const estiloListo = typeof m.isStyleLoaded !== 'function' || m.isStyleLoaded()
      if (!m.getSource(SOURCE_ID)) {
        if (!estiloListo) return false
        m.addSource(SOURCE_ID, {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          cluster: true,
          clusterMaxZoom: CLUSTER_MAX_ZOOM,
          clusterRadius: CLUSTER_RADIUS,
        })
      }
      const faltanCapas = !m.getLayer(LAYER_CLUSTERS) || !m.getLayer(LAYER_COUNT)
      if (faltanCapas && !estiloListo) return false
      if (!m.getLayer(LAYER_CLUSTERS)) {
        m.addLayer({
          id: LAYER_CLUSTERS,
          type: 'circle',
          source: SOURCE_ID,
          filter: ['has', 'point_count'],
          maxzoom: CLUSTER_MAX_ZOOM,
          paint: {
            'circle-color': [
              'step', ['get', 'point_count'],
              '#0284c7', 25,
              '#0369a1', 100,
              '#075985',
            ],
            'circle-radius': [
              'step', ['get', 'point_count'],
              14, 25, 18, 100, 24,
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffff',
            'circle-opacity': 0.9,
          },
        })
      }
      if (!m.getLayer(LAYER_COUNT)) {
        m.addLayer({
          id: LAYER_COUNT,
          type: 'symbol',
          source: SOURCE_ID,
          filter: ['has', 'point_count'],
          maxzoom: CLUSTER_MAX_ZOOM,
          layout: {
            'text-field': ['get', 'point_count_abbreviated'],
            'text-size': 11,
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          },
          paint: { 'text-color': '#ffffff' },
        })
      }
      CAPAS_PUNTOS_INDIVIDUALES.forEach((id) => {
        try {
          if (m.getLayer(id)) m.setLayerZoomRange(id, CLUSTER_MAX_ZOOM, 24)
        } catch {
          /* noop */
        }
      })
      if (!handlersCluster.has(m)) {
        const handler = (e: MapLayerMouseEvent) => _expansion(m, e)
        handlersCluster.set(m, handler)
        m.on('click', LAYER_CLUSTERS, handler)
      }
      listos.add(m)
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('[clusters] no se pudo preparar el clustering:', msg)
      return false
    }
  }

  function actualizar(map?: MaplibreMap | null, features?: ClusterFeatureInput[]): boolean {
    const m = map || getMap()
    if (!m || !habilitado()) return false
    if (!asegurar(m)) return false
    const src = m.getSource(SOURCE_ID) as GeoJSONSource | undefined
    if (!src || typeof src.setData !== 'function') return false
    try {
      src.setData({ type: 'FeatureCollection', features: _featuresPunto(features) })
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('[clusters] no se pudo actualizar el origen de clusters:', msg)
      return false
    }
  }

  return {
    SOURCE_ID,
    LAYER_CLUSTERS,
    LAYER_COUNT,
    CLUSTER_MAX_ZOOM,
    capasPuntos: CAPAS_PUNTOS_INDIVIDUALES,
    habilitado,
    estado,
    asegurar,
    actualizar,
  }
}

export const FTTHClustersMapa = Object.freeze({ crear: crearClustersMapa })
