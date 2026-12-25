/**
 * Tipos compartidos para los módulos de mapa en TypeScript (`ui/src/lib/map/*`).
 */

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
  [key: string]: unknown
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
