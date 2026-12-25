/**
 * types.ts
 * Contratos compartidos del motor de Caja/Manga (`ui/src/lib/popPapel/*`).
 * Cero `any`, cero globals.
 */

export interface BufferColor {
  num: number
  name: string
  hex: string
  border?: string
}

export interface Pos2D {
  x: number
  y: number
}

export interface Waypoint {
  x: number
  y: number
  o?: 'h' | 'v'
  auto?: boolean
}

export interface OrthoRoute {
  pts: Pos2D[]
  iv: number[]
}

export interface TrazabilidadResumen {
  origen_resumen?: string
  [key: string]: unknown
}

export interface PopHiloDto {
  id?: number | string
  fibra_id?: number | string
  cable_id?: number | string
  cable?: string
  cable_tipo?: Record<string, unknown> | null
  lado?: string
  tubo?: string | number
  tubo_no?: number | string
  tubo_color?: string
  tubo_nombre?: string
  nombre?: string
  color?: string
  color_hex?: string
  color_borde?: string
  global?: number | string
  hilo_no?: number | string
  hilo_global_no?: number | string
  numero?: number | string
  potencia_dbm?: number | string | null
  origen?: string
  estado?: string
  etiqueta?: string
  etiquetas?: string[]
  etiquetas_colores?: Record<string, string>
  trazabilidad?: TrazabilidadResumen | null
  [key: string]: unknown
}

export interface PopPuertoDto {
  id?: number | string
  dispositivo_id?: number | string
  etiqueta?: string
  direccion?: string
  puerto_no?: number | string
  estado?: string
  tipo_conector?: string
  potencia_dbm?: number | string | null
  origen?: string
  trazabilidad?: TrazabilidadResumen | null
  [key: string]: unknown
}

export interface PopDispositivoDto {
  id?: number | string
  tipo?: string
  tipo_nombre?: string
  division?: string
  serie?: string
  atenuacion_db?: number | string | null
  [key: string]: unknown
}

export interface PopEmpalmeDto {
  id?: number | string
  fibra_a_id?: number | string | null
  fibra_b_id?: number | string | null
  puerto_id?: number | string | null
  puerto_b_id?: number | string | null
  extremo_a?: string | null
  extremo_b?: string | null
  tipo?: string | null
  atenuacion_db?: number | string | null
  waypoints?: Waypoint[]
  [key: string]: unknown
}

export interface PopCableDivisibleDto {
  cable_id: number | string
  nombre?: string
  accion?: string
  extremo?: string
  fibras?: Array<{ id: number | string; nombre?: string; color_hex?: string }>
}

export interface PopNodoInfo {
  id?: number | string
  box_id?: number | string
  proyecto_id?: number | string
  tipo_id?: number | string | null
  categoria?: string
  nombre?: string
  tipo_nombre?: string
  propiedades_instancia?: Record<string, unknown> & {
    diagrama_lienzo?: LienzoServidorDto
  }
  [key: string]: unknown
}

export interface LienzoServidorDto {
  vista: 'papel'
  devicePositions?: Record<string, Pos2D>
  cablePositions?: Record<string, Pos2D>
  connectionWaypoints?: Record<string, Waypoint[]>
  zoom?: number
  guardado?: string
}

export interface PopNodoDto {
  nodo?: PopNodoInfo
  hilos?: PopHiloDto[]
  puertos?: PopPuertoDto[]
  dispositivos?: PopDispositivoDto[]
  empalmes?: PopEmpalmeDto[]
  cables_divisibles?: PopCableDivisibleDto[]
  cables_proyecto_total?: number
  [key: string]: unknown
}

export interface CableAgrupado {
  id: number
  key: string
  nombre: string
  nombreVisible: string
  lado: 'entrada' | 'salida'
  cable_tipo: Record<string, unknown>
  etiquetas: string[]
  etiqueta: string
  etiquetas_colores: Record<string, string>
  fibras: PopHiloDto[]
}

export interface CatalogoTipoItem {
  id: number | string
  nombre_id?: string
  nombre?: string
  categoria?: string
  propiedades?: Record<string, unknown>
  [key: string]: unknown
}

export interface CatalogosCaja {
  splitter: CatalogoTipoItem[]
  odf: CatalogoTipoItem[]
  olt: CatalogoTipoItem[]
  switches: CatalogoTipoItem[]
}

export interface EtiquetaCatalogoItem {
  nombre?: string
  color?: string
}

export interface ImagenCajaItem {
  id?: number | string
  nombre?: string
  dataUrl?: string
  fecha?: string
}

export interface PendienteCajaItem {
  id?: number | string
  texto?: string
  completado?: boolean
  fecha?: string
}

export interface BoxPropsData {
  _elemId: number | string
  tipo_id: number | string | null
  nombre: string
  tipo: string
  instalacion: string
  estado: string
  certificada: boolean
  etiquetas: string[]
  etiquetas_colores: Record<string, string>
  observaciones: string
  imagenes: ImagenCajaItem[]
  pendientes: PendienteCajaItem[]
}

export interface CurrentCajaRef {
  id: number | string
  categoria?: string
  tipoNombre?: string
  [key: string]: unknown
}

export type UndoAction =
  | {
      type: 'move_cable' | 'move_device'
      id: string
      from?: Pos2D
      to?: Pos2D
    }
  | {
      type: 'move_waypoint'
      key: string
      from?: Waypoint[]
      to?: Waypoint[]
    }
  | {
      type: 'create_conn' | 'delete_conn'
      empalmeId?: number | string
      payload?: Record<string, unknown>
      key?: string
      waypoints?: Waypoint[]
    }
  | {
      type: 'generic'
      label?: string
      undo?: () => Promise<void> | void
      redo?: () => Promise<void> | void
    }

export interface TorchTraceState {
  dir?: 'left' | 'right' | null
  litKeys?: string[]
  litFibers?: number[]
  litPorts?: number[]
  origin?: { tipo?: string; id?: number | string; label?: string }
  [key: string]: unknown
}

