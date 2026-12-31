/**
 * diagramaTypes.ts
 * Tipos DTO, estado de vista y utilidades DOM del diagrama lógico de nodo.
 */
import { legacyContext } from '@/lib/legacy/registry'
import type { DispositivoLayoutInput, HiloLadoInput, Pos2D, TipoAparatoInput } from './diagramaPure'

export type { Pos2D }

export interface NodoInfo {
  box_id?: number | string
  nombre?: string
  codigo?: string
  tipo_nombre?: string
  categoria?: string
  estado?: string
  conmuta_hilos?: boolean
}

export interface HiloDto extends HiloLadoInput {
  fibra_id?: number | string
  cable_id?: number | string
  cable?: string
  cable_tipo?: Record<string, unknown> | null
  nombre?: string
  tubo_no?: number | string
  hilo_global_no?: number | string
  holgura_m?: number | string
  estado?: string
  perfil?: string
}

export interface DispositivoDto extends DispositivoLayoutInput {
  tipo?: string
  division?: string
  serie?: string
  atenuacion_db?: number | string | null
}

export interface PuertoDto {
  id?: number | string
  dispositivo_id?: number | string
  etiqueta?: string
  direccion?: string
  estado?: string
  tipo_conector?: string
}

export interface EmpalmeDto {
  id?: number | string
  fibra_a_id: number | string
  extremo_a?: string
  puerto_id?: number | string | null
  fibra_b_id?: number | string | null
  extremo_b?: string
  waypoints?: Array<{ x: number; y: number }>
}

export interface FibraDivisibleDto {
  id: number | string
  nombre?: string
  color_hex?: string
}

export interface CableDivisibleDto {
  cable_id: number | string
  nombre?: string
  accion?: string
  extremo?: string
  fibras?: FibraDivisibleDto[]
}

export interface NodoDiagramaDto {
  nodo?: NodoInfo
  hilos?: HiloDto[]
  hilos_que_terminan?: HiloDto[]
  dispositivos?: DispositivoDto[]
  puertos?: PuertoDto[]
  empalmes?: EmpalmeDto[]
  advertencias?: unknown[]
  cables_divisibles?: CableDivisibleDto[]
  cables_proyecto_total?: number
}

export interface TipoCatalogoDto extends TipoAparatoInput {
  id: number | string
  nombre_id?: string
}

export interface TiposServiceApi {
  getTipos?: (categoria: string) => Promise<TipoCatalogoDto[]>
  openModal?: (categoria: string) => void
}

export interface IconosApi {
  url?: (categoria: string) => string
}

export interface AbrirOpciones {
  tipoNombre?: string
  categoria?: string
}

export interface SeleccionEstado {
  tipo: 'hilo' | 'puerto'
  id: number
}

export interface MuebleDrag {
  id: number
  el: HTMLElement
  x0: number
  y0: number
  px: number
  py: number
  movido: boolean
  vx0: number
  vy0: number
}

export interface ArrastreLienzo {
  x: number
  y: number
  movido: boolean
}

export interface ResizeEstado {
  x0: number
  y0: number
  w: number
  h: number
}

export type ElProps = Record<string, string | number | boolean | null | undefined>
export type ElChild = Node | string | number | boolean | null | undefined

export function getTiposService(): TiposServiceApi | null {
  const s = legacyContext.services.tipos
  return s && typeof s === 'object' ? (s as TiposServiceApi) : null
}

export function getIconosApi(): IconosApi | null {
  const m = legacyContext.modules.FTTHIconos
  return m && typeof m === 'object' ? (m as IconosApi) : null
}

export function crearEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElProps = {},
  ...hijos: ElChild[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = String(v)
    else if (k === 'text') el.textContent = String(v)
    else if (k === 'style') el.style.cssText = String(v)
    else if (k === 'checked' && el instanceof HTMLInputElement) el.checked = Boolean(v)
    else if (k === 'selected' && el instanceof HTMLOptionElement) el.selected = Boolean(v)
    else if (k === 'value' && (el instanceof HTMLInputElement || el instanceof HTMLOptionElement || el instanceof HTMLSelectElement)) {
      el.value = String(v)
    } else el.setAttribute(k, String(v))
  }
  for (const h of hijos) {
    if (h == null || h === false) continue
    el.append(h instanceof Node ? h : document.createTextNode(String(h)))
  }
  return el
}

