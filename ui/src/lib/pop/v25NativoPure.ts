/**
 * v25NativoPure.ts
 * Helpers puros del gestor nativo de Armario (POP v25).
 * Sin dependencias de DOM para ejecutarse directamente con `node --test`.
 */

export interface PopDispositivoResumen {
  id?: number | string | null
  serie?: string | null
  tipo_id?: number | string | null
  puertos_out?: number | string | null
  etiqueta?: string | null
  etiquetas?: string[] | null
}

export interface PopEmpalmeResumen {
  id?: number | string | null
  fibra_a_id?: number | string | null
  fibra_b_id?: number | string | null
  puerto_id?: number | string | null
  puerto_origen_id?: number | string | null
  propiedades?: Record<string, unknown> | null
}

export interface PopCableDivisibleResumen {
  cable_id?: number | string | null
  accion?: string | null
  extremo?: string | null
}

export interface PopNodoDatosResumen {
  armario_id?: number | string | null
  armario_nombre?: string | null
  dispositivos?: PopDispositivoResumen[]
  empalmes?: PopEmpalmeResumen[]
  hilos?: unknown[]
  cables_divisibles?: PopCableDivisibleResumen[]
}

export function firmaDatosNodo(d: PopNodoDatosResumen | null | undefined): string {
  if (!d) return ''
  return JSON.stringify({
    id: d.armario_id,
    n: d.armario_nombre,
    d: (d.dispositivos || []).map((x) => [
      x.id,
      x.serie,
      x.tipo_id,
      x.puertos_out,
      x.etiqueta,
      x.etiquetas,
    ]),
    e: (d.empalmes || []).map((x) => [
      x.id,
      x.fibra_a_id,
      x.fibra_b_id,
      x.puerto_id,
      x.puerto_origen_id,
      x.propiedades,
    ]),
    h: (d.hilos || []).length,
    cd: (d.cables_divisibles || []).map((x) => [x.cable_id, x.accion, x.extremo]),
  })
}

export interface PlantillaEquipoCatalogo {
  id?: number | string | null
  propiedades?: {
    puertos_pon?: number | string
    cantidad_puertos?: number | string
    puertos?: number | string
    [key: string]: unknown
  } | null
}

export interface EquipmentAddPayload {
  tipo?: string | null
  tipo_id?: number | string | null
  ratio?: number | string | null
  nombre?: string | null
  estado?: string | null
  etiqueta?: string | null
}

export interface EquipmentCreateBody {
  tipo: string
  tipo_id: number | null
  division: string | null
  puertos_out: number
  serie: string | undefined
  estado: string
  etiqueta: string | undefined
  etiquetas: string[] | undefined
}

export function construirBodyEquipo(
  payload: EquipmentAddPayload | null | undefined,
  catalogTypes: Record<string, PlantillaEquipoCatalogo[]> | null | undefined
): EquipmentCreateBody {
  const p = payload || {}
  const tipoStr = String(p.tipo || '').toUpperCase()
  const cat = tipoStr === 'SWITCH' ? 'switches' : tipoStr.toLowerCase()
  const list = (catalogTypes && catalogTypes[cat]) || []
  const ratio = Number(p.ratio) || 8
  let plantilla: PlantillaEquipoCatalogo | null = p.tipo_id
    ? list.find((x) => Number(x.id) === Number(p.tipo_id)) || null
    : null
  if (!plantilla) plantilla = list[0] || null
  const propsP = plantilla?.propiedades || {}
  const puertosOut =
    tipoStr === 'SPLITTER'
      ? ratio
      : Number(propsP.puertos_pon) ||
        Number(propsP.cantidad_puertos) ||
        Number(propsP.puertos) ||
        (tipoStr === 'OLT' ? 8 : 12)

  return {
    tipo: tipoStr === 'SWITCH' ? 'switch' : tipoStr.toLowerCase(),
    tipo_id: p.tipo_id ? Number(p.tipo_id) : plantilla ? Number(plantilla.id) : null,
    division: tipoStr === 'SPLITTER' ? `1x${ratio}` : null,
    puertos_out: puertosOut,
    serie: p.nombre || undefined,
    estado: p.estado || 'Implementado',
    etiqueta: p.etiqueta || undefined,
    etiquetas: p.etiqueta ? [p.etiqueta] : undefined,
  }
}
