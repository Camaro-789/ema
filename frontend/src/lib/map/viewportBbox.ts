import { conservarFeaturesProvisionales } from './featuresProvisionales.ts'
import type { MapFeature } from './types.ts'

export const VIEWPORT_BBOX_THRESHOLD = 2000
export const VIEWPORT_BBOX_MIN_ZOOM = 13

export interface BoundsLike {
  getWest: () => number
  getSouth: () => number
  getEast: () => number
  getNorth: () => number
}

function featureKey(feature: MapFeature): string | null {
  const raw = feature?.id ?? feature?.properties?.id
  if (raw === undefined || raw === null) return null
  return String(raw)
}

export function shouldUseViewportBbox(totalElementos: number, zoom: number): boolean {
  return (
    Number.isFinite(totalElementos) &&
    totalElementos > VIEWPORT_BBOX_THRESHOLD &&
    Number.isFinite(zoom) &&
    zoom >= VIEWPORT_BBOX_MIN_ZOOM
  )
}

export function formatExpandedBbox(bounds: BoundsLike | null | undefined, paddingRatio = 0.25): string | null {
  if (!bounds) return null
  const west = Number(bounds.getWest())
  const south = Number(bounds.getSouth())
  const east = Number(bounds.getEast())
  const north = Number(bounds.getNorth())
  if (![west, south, east, north].every(Number.isFinite)) return null

  const spanLon = Math.max(0.001, east - west)
  const spanLat = Math.max(0.001, north - south)
  const padLon = spanLon * Math.max(0, paddingRatio)
  const padLat = spanLat * Math.max(0, paddingRatio)

  const minLon = Math.max(-180, west - padLon)
  const minLat = Math.max(-90, south - padLat)
  const maxLon = Math.min(180, east + padLon)
  const maxLat = Math.min(90, north + padLat)

  return `${minLon.toFixed(6)},${minLat.toFixed(6)},${maxLon.toFixed(6)},${maxLat.toFixed(6)}`
}

export function mergeViewportFeatures(
  featuresServidor: MapFeature[],
  featuresActuales: MapFeature[],
  esCargaParcial: boolean
): MapFeature[] {
  if (!esCargaParcial) {
    return conservarFeaturesProvisionales(featuresServidor, featuresActuales)
  }

  const porId = new Map<string, MapFeature>()
  for (const feat of featuresActuales || []) {
    if (!feat || feat.properties?.pendiente === true) continue
    const key = featureKey(feat)
    if (key) porId.set(key, feat)
  }
  for (const feat of featuresServidor || []) {
    if (!feat) continue
    const key = featureKey(feat)
    if (key) porId.set(key, feat)
  }

  return conservarFeaturesProvisionales(Array.from(porId.values()), featuresActuales)
}

export type LngLatBoundsPair = [[number, number], [number, number]]

export function computeFeaturesBounds(features: readonly MapFeature[]): LngLatBoundsPair | null {
  let minLon = Infinity
  let minLat = Infinity
  let maxLon = -Infinity
  let maxLat = -Infinity
  let found = false

  const pushCoord = (coord: unknown): void => {
    if (!Array.isArray(coord) || coord.length < 2) return
    const lon = Number(coord[0])
    const lat = Number(coord[1])
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return
    if (lon === 0 && lat === 0) return
    if (lon < -180 || lon > 180 || lat < -90 || lat > 90) return
    if (lon < minLon) minLon = lon
    if (lat < minLat) minLat = lat
    if (lon > maxLon) maxLon = lon
    if (lat > maxLat) maxLat = lat
    found = true
  }

  for (const feat of features || []) {
    if (!feat || feat.properties?.pendiente === true) continue
    const geom = feat.geometry
    if (!geom) continue
    if (geom.type === 'Point') {
      pushCoord(geom.coordinates)
    } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
      for (const pt of geom.coordinates) pushCoord(pt)
    }
  }

  return found ? [[minLon, minLat], [maxLon, maxLat]] : null
}

export function boundsIntersectViewport(
  featuresBounds: LngLatBoundsPair,
  viewport: BoundsLike | null | undefined
): boolean {
  if (!viewport) return false
  const west = Number(viewport.getWest())
  const south = Number(viewport.getSouth())
  const east = Number(viewport.getEast())
  const north = Number(viewport.getNorth())
  if (![west, south, east, north].every(Number.isFinite)) return false

  const [[minLon, minLat], [maxLon, maxLat]] = featuresBounds
  return maxLon >= west && minLon <= east && maxLat >= south && minLat <= north
}

export function boundsContainedInViewport(
  featuresBounds: LngLatBoundsPair,
  viewport: BoundsLike | null | undefined
): boolean {
  if (!viewport) return false
  const west = Number(viewport.getWest())
  const south = Number(viewport.getSouth())
  const east = Number(viewport.getEast())
  const north = Number(viewport.getNorth())
  if (![west, south, east, north].every(Number.isFinite)) return false

  const [[minLon, minLat], [maxLon, maxLat]] = featuresBounds
  return minLon >= west && maxLon <= east && minLat >= south && maxLat <= north
}
