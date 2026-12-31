/**
 * Tipos compartidos para los módulos de mapa en TypeScript (`ui/src/lib/map/*`).
 */
import type { Feature, FeatureCollection, Geometry } from 'geojson'

export type InstProps = Record<string, unknown>

export interface MapFeatureProps {
  id?: number | string
  numero?: number | string
  categoria?: string
  tipo_id?: number | string
  tipo_nombre?: string
  color?: string
  estado?: string
  estado_label?: string
  estado_implantacion?: string
  estado_color?: string
  poste_ref_id?: number | string | null
  extremo_A_id?: number | string | null
  extremo_B_id?: number | string | null
  pendiente?: boolean
  propiedades_instancia?: string | InstProps | null
  propiedades_tipo?: string | InstProps | null
  etiquetas_colores?: Record<string, string>
  lon?: number | string | null
  lat?: number | string | null
  [key: string]: unknown
}

export interface MapGeometry {
  type: string
  coordinates: unknown
}

export interface MapFeature {
  id?: number | string
  type?: string
  geometry?: MapGeometry | null
  properties?: MapFeatureProps
}

export type RutaPaso = { poste: number } | { punto: [number, number] }

export interface ModoActivo {
  categoria: string
  tipoId?: number | string | null
  tipoNombre?: string
  color?: string
  nodoInicioId?: number | string | null
  nodoInicioCategoria?: string | null
  [key: string]: unknown
}

export interface CablePendienteMeta {
  cat: string
  nodoInicioId: number | string | null
  nodoFinId: number | string | null
}

export interface PendienteGuardarBody {
  proyecto_id: number
  tipo_id: number | string
  categoria: string
  lat?: number
  lon?: number
  poste_ref_id?: number | null
  coords_json?: number[][]
  propiedades_instancia?: InstProps
}

export interface PendienteGuardarItem {
  tempId: string
  body: PendienteGuardarBody
  etiqueta: string
  alGuardar: ((feature: MapFeature) => Promise<void>) | null
  meta: CablePendienteMeta | null
  color: string | null
}

export interface MapaIslandsApi {
  openMapPropertiesPopup?: (payload: Record<string, unknown>) => void
  openMapContextMenu?: (payload: Record<string, unknown>) => void
  openOtdrModal?: (payload: Record<string, unknown>) => void
  openOtdrResult?: (payload: Record<string, unknown>) => void
  closeOtdrResult?: () => void
  openCablePosteMenu?: (payload: Record<string, unknown>) => void
  openElementProperties?: (props: MapFeatureProps, geometry?: MapGeometry | null) => void
  openTypePicker?: (payload: Record<string, unknown>) => void
  openCableExtremos?: (payload: Record<string, unknown>) => void
  openReservaPrompt?: (payload: Record<string, unknown>) => void
}

export function isPointCoords(coords: unknown): coords is [number, number] {
  return (
    Array.isArray(coords) &&
    coords.length >= 2 &&
    Number.isFinite(Number(coords[0])) &&
    Number.isFinite(Number(coords[1]))
  )
}

export function isLineCoords(coords: unknown): coords is number[][] {
  return Array.isArray(coords) && coords.length >= 2 && Array.isArray(coords[0])
}

function isMultiLineCoords(coords: unknown): coords is number[][][] {
  return (
    Array.isArray(coords) &&
    coords.length > 0 &&
    Array.isArray(coords[0]) &&
    coords[0].length > 0 &&
    Array.isArray(coords[0][0])
  )
}

function isPolygonCoords(coords: unknown): coords is number[][][] {
  return isMultiLineCoords(coords)
}

function toGeoJsonGeometry(geom: MapGeometry | null | undefined): Geometry | null {
  if (!geom || typeof geom.type !== 'string') return null
  if (geom.type === 'Point' && isPointCoords(geom.coordinates)) {
    return { type: 'Point', coordinates: [Number(geom.coordinates[0]), Number(geom.coordinates[1])] }
  }
  if (geom.type === 'LineString' && isLineCoords(geom.coordinates)) {
    return {
      type: 'LineString',
      coordinates: geom.coordinates.map((pt) => [Number(pt[0]), Number(pt[1])]),
    }
  }
  if (geom.type === 'MultiLineString' && isMultiLineCoords(geom.coordinates)) {
    return {
      type: 'MultiLineString',
      coordinates: geom.coordinates.map((line) => line.map((pt) => [Number(pt[0]), Number(pt[1])])),
    }
  }
  if (geom.type === 'Polygon' && isPolygonCoords(geom.coordinates)) {
    return {
      type: 'Polygon',
      coordinates: geom.coordinates.map((ring) => ring.map((pt) => [Number(pt[0]), Number(pt[1])])),
    }
  }
  return null
}

export function toGeoJsonFeatureCollection(features: MapFeature[]): FeatureCollection {
  const out: Feature[] = []
  for (const f of features) {
    if (!f) continue
    const geometry = toGeoJsonGeometry(f.geometry)
    if (!geometry) continue
    const feature: Feature = {
      type: 'Feature',
      geometry,
      properties: f.properties ? { ...f.properties } : {},
    }
    if (f.id !== undefined) {
      feature.id = f.id
    }
    out.push(feature)
  }
  return { type: 'FeatureCollection', features: out }
}
