/**
 * Cliente API tipado para comunicarse con FastAPI.
 * Contrato sincronizado automáticamente con openapi.json (63 rutas).
 */
export type { paths as OpenApiPaths, components as OpenApiComponents } from "./openapi-types"
import { apiCache } from "./apiCache"

export { apiCache }

export interface FtthColorItem {
  id: number
  proyecto_id: number
  nombre: string
  hex: string
  creado_en?: string | null
}

export interface FtthEtiquetaItem {
  id: number
  proyecto_id: number
  grupo: string
  nombre: string
  color: string
  creado_en?: string | null
}

export interface SystemHealth {
  status: string
  system: string
  version: string
  frontend: string
}

export interface SystemFlags {
  pop_v25_enabled: boolean
  pop_nativo_en_armario: boolean
  version_contrato_diagrama: number
  tiles_url?: string
  tiles_enabled?: boolean
  clustering_enabled?: boolean
}

export interface MapProject {
  id: number
  name: string
  description?: string
  center_lat?: number
  center_lon?: number
  zoom_level?: number
  created_at?: string
}

export interface FtthTipoItem {
  id: number
  proyecto_id: number
  categoria: string
  nombre_id: string
  color_mapa?: string
  foto?: string
  observaciones?: string
  propiedades: Record<string, unknown>
}

export interface GeoJsonFeature {
  type: "Feature"
  geometry: {
    type: "Point" | "LineString" | "Polygon"
    coordinates: number[] | number[][] | number[][][]
  }
  properties: {
    id: number
    categoria: string
    tipo_id?: number
    tipo_nombre?: string
    color?: string
    numero?: number
    lat?: number
    lon?: number
    poste_ref_id?: number
    foto?: string
    observaciones?: string
    propiedades_tipo?: Record<string, unknown>
    propiedades_instancia?: Record<string, unknown>
    [key: string]: unknown
  }
}

export interface GeoJsonFeatureCollection {
  type: "FeatureCollection"
  features: GeoJsonFeature[]
}

export interface NodoDTO {
  nodo: {
    id: number
    proyecto_id: number
    categoria: string
    nombre?: string
    lat?: number
    lon?: number
    poste_ref_id?: number
    propiedades_instancia?: Record<string, unknown>
  }
  bandejas: Array<{
    id: number
    elemento_id: number
    bandeja_no: number
    capacidad: number
    tipo?: string
  }>
  dispositivos: Array<{
    id: number
    elemento_id: number
    tipo: string
    nombre: string
    modelo?: string
  }>
  puertos: Array<{
    id: number
    dispositivo_id: number
    puerto_no: number
    direccion: "in" | "out"
    estado: string
    potencia_dbm?: number
  }>
  empalmes: Array<{
    id: number
    bandeja_id?: number
    extremo_a_id: number
    extremo_b_id: number
    perdida_db?: number
  }>
  hilos: Array<Record<string, unknown>>
  hilos_que_terminan: Array<Record<string, unknown>>
  resumen: Record<string, unknown>
  advertencias: string[]
}

export const api = {
  async getHealth(): Promise<SystemHealth> {
    const res = await fetch('/api/health')
    if (!res.ok) throw new Error(`Health error: ${res.statusText}`)
    return res.json()
  },

  async getFlags(): Promise<SystemFlags> {
    return apiCache.getOrLoad('flags', async () => {
      const res = await fetch('/api/config/flags')
      if (!res.ok) throw new Error(`Flags error: ${res.statusText}`)
      return res.json() as Promise<SystemFlags>
    })
  },

  async getProjects(): Promise<MapProject[]> {
    return apiCache.getOrLoad('projects', async () => {
      const res = await fetch('/api/v1/maps/projects')
      if (!res.ok) throw new Error(`Projects error: ${res.statusText}`)
      return res.json() as Promise<MapProject[]>
    })
  },

  async createProject(name: string, description: string = ''): Promise<MapProject> {
    const res = await fetch('/api/v1/maps/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description }),
    })
    if (!res.ok) throw new Error(`Create project error: ${res.statusText}`)
    apiCache.invalidatePrefix('projects')
    return res.json()
  },

  async getElementosTodos(proyectoId: number): Promise<GeoJsonFeatureCollection> {
    const res = await fetch(`/api/elementos/todos?proyecto_id=${proyectoId}`)
    if (!res.ok) throw new Error(`Elementos error: ${res.statusText}`)
    return res.json()
  },

  async getElemento(elemId: number): Promise<GeoJsonFeature> {
    const res = await fetch(`/api/elementos/${elemId}`)
    if (!res.ok) throw new Error(`Elemento error: ${res.statusText}`)
    return res.json()
  },

  async createElemento(payload: {
    proyecto_id: number
    tipo_id: number
    categoria: string
    lat?: number
    lon?: number
    coords_json?: unknown
    poste_ref_id?: number
    propiedades_instancia?: Record<string, unknown>
  }): Promise<GeoJsonFeature> {
    const res = await fetch('/api/elementos/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}))
      throw new Error(errData.detail || `Error al crear elemento: ${res.statusText}`)
    }
    return res.json()
  },

  async updateElemento(elemId: number, payload: Record<string, unknown>): Promise<{ feature?: GeoJsonFeature; [key: string]: unknown }> {
    const res = await fetch(`/api/elementos/${elemId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.detail || `Error al actualizar el elemento (${res.status})`)
    }
    return res.json()
  },

  async deleteElemento(elemId: number): Promise<Record<string, unknown>> {
    const res = await fetch(`/api/elementos/${elemId}`, {
      method: 'DELETE',
    })
    if (!res.ok) throw new Error(`Delete error: ${res.statusText}`)
    return res.json()
  },

  async getNodo(elemId: number): Promise<NodoDTO> {
    const res = await fetch(`/api/elementos/${elemId}/nodo`)
    if (!res.ok) throw new Error(`Nodo error: ${res.statusText}`)
    return res.json()
  },

  async getTipos(categoria: string, proyectoId: number): Promise<FtthTipoItem[]> {
    return apiCache.getOrLoad(`tipos:${proyectoId}:${categoria}`, async () => {
      const res = await fetch(`/api/tipos/${categoria}?proyecto_id=${proyectoId}`)
      if (!res.ok) throw new Error(`Tipos error: ${res.statusText}`)
      return res.json() as Promise<FtthTipoItem[]>
    })
  },

  async createTipo(payload: {
    proyecto_id: number
    categoria: string
    nombre_id: string
    color_mapa?: string
    foto?: string | null
    observaciones?: string | null
    propiedades: Record<string, unknown>
  }): Promise<FtthTipoItem> {
    const res = await fetch('/api/tipos/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al crear tipo: ${res.statusText}`)
    }
    apiCache.invalidatePrefix('tipos:')
    return res.json()
  },

  async updateTipo(
    tipoId: number,
    payload: {
      proyecto_id: number
      categoria: string
      nombre_id: string
      color_mapa?: string
      foto?: string | null
      observaciones?: string | null
      propiedades: Record<string, unknown>
    }
  ): Promise<FtthTipoItem> {
    const res = await fetch(`/api/tipos/${tipoId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al actualizar tipo: ${res.statusText}`)
    }
    apiCache.invalidatePrefix('tipos:')
    return res.json()
  },

  async deleteTipo(tipoId: number): Promise<Record<string, unknown>> {
    const res = await fetch(`/api/tipos/${tipoId}`, { method: 'DELETE' })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al eliminar tipo: ${res.statusText}`)
    }
    apiCache.invalidatePrefix('tipos:')
    return res.json()
  },

  async getCarpetas(proyectoId: number): Promise<Array<Record<string, unknown>>> {
    const res = await fetch(`/api/carpetas?proyecto_id=${proyectoId}`)
    if (!res.ok) throw new Error(`Carpetas error: ${res.statusText}`)
    return res.json()
  },

  async createEmpalme(elemId: number, payload: {
    fibra_a_id?: number
    fibra_b_id?: number
    puerto_id?: number
    puerto_origen_id?: number
    bandeja_id?: number
    tipo?: string
    etiqueta?: string
  }): Promise<Record<string, unknown>> {
    const res = await fetch(`/api/elementos/${elemId}/empalmes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al crear empalme: ${res.statusText}`)
    }
    return res.json()
  },

  async deleteEmpalme(elemId: number, empalmeId: number): Promise<Record<string, unknown>> {
    const res = await fetch(`/api/elementos/${elemId}/empalmes/${empalmeId}`, {
      method: 'DELETE',
    })
    if (!res.ok) throw new Error(`Delete empalme error: ${res.statusText}`)
    return res.json()
  },

  async createDispositivo(elemId: number, payload: {
    tipo?: string
    nombre: string
    division?: string
    puertos_in?: number
    puertos_out?: number
    bandeja_id?: number
  }): Promise<Record<string, unknown>> {
    const res = await fetch(`/api/elementos/${elemId}/dispositivos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al crear dispositivo: ${res.statusText}`)
    }
    return res.json()
  },

  // --- Colores (/api/colores) ---
  async getColores(proyectoId: number): Promise<FtthColorItem[]> {
    return apiCache.getOrLoad(`colores:${proyectoId}`, async () => {
      const res = await fetch(`/api/colores?proyecto_id=${proyectoId}`)
      if (!res.ok) throw new Error(`Error cargando colores: ${res.statusText}`)
      return res.json() as Promise<FtthColorItem[]>
    })
  },

  async createColor(payload: { nombre: string; hex: string; proyecto_id: number }): Promise<FtthColorItem> {
    const res = await fetch('/api/colores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al crear color: ${res.statusText}`)
    }
    apiCache.invalidatePrefix('colores:')
    return res.json()
  },

  async updateColor(colorId: number, payload: { nombre?: string; hex?: string }): Promise<FtthColorItem> {
    const res = await fetch(`/api/colores/${colorId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al actualizar color: ${res.statusText}`)
    }
    apiCache.invalidatePrefix('colores:')
    return res.json()
  },

  async deleteColor(colorId: number): Promise<Record<string, unknown>> {
    const res = await fetch(`/api/colores/${colorId}`, { method: 'DELETE' })
    if (!res.ok) throw new Error(`Error al eliminar color: ${res.statusText}`)
    apiCache.invalidatePrefix('colores:')
    return res.json()
  },

  // --- Etiquetas (/api/etiquetas) ---
  async getEtiquetas(proyectoId: number, grupo?: string): Promise<FtthEtiquetaItem[]> {
    const grupoKey = grupo || 'todas'
    return apiCache.getOrLoad(`etiquetas:${proyectoId}:${grupoKey}`, async () => {
      const qs = new URLSearchParams({ proyecto_id: String(proyectoId) })
      if (grupo && grupo !== 'todas') qs.set('grupo', grupo)
      const res = await fetch(`/api/etiquetas?${qs.toString()}`)
      if (!res.ok) throw new Error(`Error cargando etiquetas: ${res.statusText}`)
      return res.json() as Promise<FtthEtiquetaItem[]>
    })
  },

  async createEtiqueta(payload: {
    nombre: string
    color: string
    grupo: string
    proyecto_id: number
  }): Promise<FtthEtiquetaItem> {
    const res = await fetch('/api/etiquetas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al crear etiqueta: ${res.statusText}`)
    }
    apiCache.invalidatePrefix('etiquetas:')
    return res.json()
  },

  async updateEtiqueta(
    etiquetaId: number,
    payload: { nombre?: string; color?: string; grupo?: string }
  ): Promise<FtthEtiquetaItem> {
    const res = await fetch(`/api/etiquetas/${etiquetaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.detail || `Error al actualizar etiqueta: ${res.statusText}`)
    }
    apiCache.invalidatePrefix('etiquetas:')
    return res.json()
  },

  async deleteEtiqueta(etiquetaId: number): Promise<Record<string, unknown>> {
    const res = await fetch(`/api/etiquetas/${etiquetaId}`, { method: 'DELETE' })
    if (!res.ok) throw new Error(`Error al eliminar etiqueta: ${res.statusText}`)
    apiCache.invalidatePrefix('etiquetas:')
    return res.json()
  },
}
