export interface ClienteItem {
  id: number
  tenant_id: number
  proyecto_id: number
  codigo?: string | null
  nombre: string
  documento?: string | null
  telefono?: string | null
  email?: string | null
  direccion?: string | null
  lat?: number | null
  lon?: number | null
  estado: string
  implantado?: boolean
  certificado?: boolean
  estado_red?: string
  estado_red_label?: string
  estado_conexion?: number
  notas?: string | null
  creado_en?: string | null
  actualizado_en?: string | null
  contratos?: ContratoItem[]
  onts?: OntItem[]
}

export interface ContratoItem {
  id: number
  cliente_id: number
  plan?: string | null
  estado: string
  fecha_alta?: string | null
  fecha_baja?: string | null
  precio?: number | null
  moneda: string
  notas?: string | null
}

export interface OntItem {
  id: number
  cliente_id: number
  serie?: string | null
  modelo?: string | null
  mac?: string | null
  estado: string
  potencia_dbm?: number | null
  elemento_id?: number | null
  puerto_id?: number | null
  notas?: string | null
}

export interface CtoItem {
  id: number
  nombre?: string | null
  categoria?: string | null
  numero?: number | null
  lat?: number | null
  lon?: number | null
  total: number
  libres: number
}

export interface PuertoCtoItem {
  id: number
  dispositivo_id?: number | null
  direccion: string
  puerto_no: number
  etiqueta: string
  tipo_conector?: string | null
  estado: string
  disponible: boolean
  asignacion?: AsignacionItem | null
}

export interface AsignacionItem {
  id: number
  cliente_id: number
  elemento_id?: number | null
  puerto_id?: number | null
  estado: string
  fecha_asignacion?: string | null
  fecha_liberacion?: string | null
  notas?: string | null
  elemento?: { id?: number | null; nombre?: string | null; categoria?: string | null }
  puerto?: { id?: number | null; etiqueta?: string | null; direccion?: string | null; puerto_no?: number | null }
}

export interface ViabilidadItem extends CtoItem {
  distancia_m: number
}

export interface HistorialItem {
  id: number
  usuario: string
  accion: string
  fecha?: string | null
  detalle?: string | null
}

export const ESTADOS_CLIENTE = [
  { value: "prospecto", label: "Prospecto" },
  { value: "activo", label: "Activo" },
  { value: "suspendido", label: "Suspendido" },
  { value: "retirado", label: "Retirado" },
] as const

export const ESTADOS_CONTRATO = [
  { value: "activo", label: "Activo" },
  { value: "suspendido", label: "Suspendido" },
  { value: "cancelado", label: "Cancelado" },
] as const

export const ESTADOS_ONT = [
  { value: "instalada", label: "Instalada" },
  { value: "en_stock", label: "En stock" },
  { value: "falla", label: "Falla" },
  { value: "retirada", label: "Retirada" },
] as const

export const FORM_CLIENTE = {
  nombre: "",
  documento: "",
  telefono: "",
  email: "",
  direccion: "",
  lat: "",
  lon: "",
  estado: "activo",
  estado_red: "implantado",
  estado_conexion: "0",
  notas: "",
  codigo: "",
}

export const FORM_CONTRATO = {
  id: 0,
  plan: "",
  estado: "activo",
  fecha_alta: "",
  fecha_baja: "",
  precio: "",
  moneda: "USD",
  notas: "",
}

export const FORM_ONT = {
  id: 0,
  serie: "",
  modelo: "",
  mac: "",
  estado: "instalada",
  potencia_dbm: "",
  notas: "",
}

export const ACCION_HISTORIAL: Record<string, string> = {
  crear_cliente: "Cliente creado",
  crear_clientes: "Contrato u ONT creado",
  actualizar_clientes: "Cliente actualizado",
  eliminar_clientes: "Cliente eliminado",
  asignar_puerto: "Puerto asignado",
  actualizar_puerto: "Puerto actualizado",
  liberar_puerto: "Puerto liberado",
  crear_usuario: "Usuario creado",
  actualizar_usuario: "Usuario actualizado",
}

export function accionLegible(accion: string): string {
  return ACCION_HISTORIAL[accion] || accion.replace(/_/g, " ")
}

export function fechaLegible(valor?: string | null): string {
  if (!valor) return ""
  const d = new Date(valor)
  return Number.isNaN(d.getTime()) ? valor : d.toLocaleString("es-VE")
}

export function distanciaLegible(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`
}

export async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
  return data as T
}
