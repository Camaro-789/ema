/**
 * mapaTypes.ts
 * Tipos compartidos y adaptadores de servicios para el motor de mapa (`mapa.ts`).
 */
import { legacyContext } from '@/lib/legacy/registry'
import type { ClusterFeatureInput, ClustersFlags } from './clusters'
import type { TilesFlags } from './tiles'
import {
  isPointCoords,
  type CablePendienteMeta,
  type InstProps,
  type MapFeature,
  type MapFeatureProps,
  type MapGeometry,
  type MapaIslandsApi,
  type PendienteGuardarBody,
} from './types'

export interface DefaultDef {
  nombre: string
  color: string
  props: InstProps
}

export interface TipoCatalogoItem {
  id: number | string
  nombre_id?: string
  nombre?: string
  color_mapa?: string
  [key: string]: unknown
}

export interface TiposService {
  getTipos?: (categoria: string) => Promise<TipoCatalogoItem[]>
  openModal?: (categoria: string) => void
}

export interface FibraInspectorService {
  abrir?: (id: number | string, extra?: { properties: MapFeatureProps; geometry?: MapGeometry | null }) => void
}

export interface ArmarioPropsService {
  abrir?: (id: number | string, extra?: { properties: MapFeatureProps; geometry?: MapGeometry | null }) => void
}

export interface ClienteApiItem {
  id?: number | string
  nombre?: string
  codigo?: string
  estado?: string
  implantado?: boolean
  certificado?: boolean
  estado_red?: string
  estado_conexion?: number | string
  direccion?: string
  telefono?: string
  lat?: number | string | null
  lon?: number | string | null
}

export interface SerializedPendiente {
  tempId?: string
  body?: PendienteGuardarBody
  etiqueta?: string
  meta?: CablePendienteMeta | null
  color?: string | null
}

export interface HilosResponse {
  tubos?: Array<{
    hilos?: Array<{ id?: number | string }>
  }>
}

export function getIslandsUi(): MapaIslandsApi {
  return legacyContext.services.ui as MapaIslandsApi
}

export function getTiposService(): TiposService {
  return legacyContext.services.tipos as TiposService
}

export function getFibraInspectorService(): FibraInspectorService {
  return legacyContext.services.fibraInspector as FibraInspectorService
}

export function getArmarioPropsService(): ArmarioPropsService {
  return legacyContext.services.armarioProps as ArmarioPropsService
}

export function getFlags(): TilesFlags & ClustersFlags {
  const mod = legacyContext.modules.FTTH_FLAGS
  if (mod && typeof mod === 'object') {
    return mod as TilesFlags & ClustersFlags
  }
  return {}
}

export function toClusterFeatures(features: MapFeature[]): ClusterFeatureInput[] {
  const out: ClusterFeatureInput[] = []
  for (const f of features) {
    if (!f) continue
    const geom = f.geometry
    const coords = geom && geom.type === 'Point' && isPointCoords(geom.coordinates) ? geom.coordinates : undefined
    out.push({
      id: f.id,
      geometry: geom ? { type: geom.type, coordinates: coords } : undefined,
      properties: f.properties
        ? { id: f.properties.id, categoria: f.properties.categoria }
        : undefined,
    })
  }
  return out
}

export function layerFeatureToMapFeature(feat: { id?: string | number; type?: string; geometry?: { type: string; coordinates?: unknown } | null; properties?: Record<string, unknown> | null } | undefined): MapFeature | undefined {
  if (!feat) return undefined
  const props: MapFeatureProps = {}
  if (feat.properties) {
    for (const [k, v] of Object.entries(feat.properties)) {
      props[k] = v
    }
  }
  return {
    id: feat.id,
    type: feat.type,
    geometry: feat.geometry ? { type: feat.geometry.type, coordinates: feat.geometry.coordinates } : null,
    properties: props,
  }
}

