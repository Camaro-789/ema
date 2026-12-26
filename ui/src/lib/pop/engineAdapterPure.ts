/**
 * engineAdapterPure.ts
 * Helpers puros del adaptador MapOLT Nativo y estándar TIA/EIA-598-A de buffers
 * para el motor de Armario (POP v25).
 * Sin dependencias de DOM para ejecutarse directamente con `node --test`.
 */
import { FIBER_COLORS } from './enginePure.ts'

export interface PortDtoLike {
  id?: number | string
  dispositivo_id?: number | string
  etiqueta?: string | null
  direccion?: string | null
  puerto_no?: number | string | null
  numero?: number | string | null
}

export interface DeviceDtoLike {
  tipo?: string | null
  clase?: string | null
}

export interface FiberDtoLike {
  cable_id?: number | string
  fibra_id?: number | string
  hilo_global_no?: number | string | null
  global?: number | string | null
  extremo?: string | null
}

export interface IndexedFiberEntry {
  n: number
  fibraId: number
  extremo: string | null
}

export interface BufferColorEntry {
  num: number
  name: string
  hex: string
  border?: string
}

export const EIA598_BUFFERS: readonly BufferColorEntry[] = [
  { num: 1, name: 'Azul', hex: '#2563eb' },
  { num: 2, name: 'Naranja', hex: '#ea580c' },
  { num: 3, name: 'Verde', hex: '#16a34a' },
  { num: 4, name: 'Marrón', hex: '#854d0e' },
  { num: 5, name: 'Gris', hex: '#64748b' },
  { num: 6, name: 'Blanco', hex: '#f8fafc', border: '#cbd5e1' },
  { num: 7, name: 'Rojo', hex: '#dc2626' },
  { num: 8, name: 'Negro', hex: '#09090b' },
  { num: 9, name: 'Amarillo', hex: '#eab308' },
  { num: 10, name: 'Violeta', hex: '#9333ea' },
  { num: 11, name: 'Rosa', hex: '#ec4899' },
  { num: 12, name: 'Aqua', hex: '#06b6d4' },
]

export function portLabel(port: PortDtoLike): string {
  return String(
    port.etiqueta || `${port.direccion || 'PORT'} ${port.puerto_no || port.numero || ''}`
  ).trim()
}

export function deviceType(device: DeviceDtoLike): 'SWITCH' | 'OLT' | 'ODF' | 'SPLITTER' {
  const type = String(device.tipo || device.clase || '').toLowerCase()
  if (type === 'switches' || type === 'switch') return 'SWITCH'
  if (type === 'olt') return 'OLT'
  if (type === 'odf') return 'ODF'
  return 'SPLITTER'
}

export function normalizarTextoPuerto(texto: unknown): string {
  return String(texto == null ? '' : texto)
    .trim()
    .toUpperCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
}

export function digitoNumero(texto: unknown): number {
  const digitos = String(texto == null ? '' : texto).replace(/\D+/g, '')
  return digitos ? Number(digitos) : 0
}

export function construirIndicesPuertosFibras<P extends PortDtoLike>(
  ports: readonly P[],
  fibers: readonly FiberDtoLike[]
): {
  puertosPorEquipo: Map<number, P[]>
  fibrasPorCable: Map<number, IndexedFiberEntry[]>
} {
  const puertosPorEquipo = new Map<number, P[]>()
  ports.forEach((port) => {
    const equipoId = Number(port.dispositivo_id)
    if (!equipoId) return
    let lista = puertosPorEquipo.get(equipoId)
    if (!lista) {
      lista = []
      puertosPorEquipo.set(equipoId, lista)
    }
    lista.push(port)
  })
  puertosPorEquipo.forEach((lista) =>
    lista.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0))
  )

  const fibrasPorCable = new Map<number, IndexedFiberEntry[]>()
  fibers.forEach((fiber) => {
    const cableId = Number(fiber.cable_id)
    const fibraId = Number(fiber.fibra_id)
    if (!cableId || !fibraId) return
    let lista = fibrasPorCable.get(cableId)
    if (!lista) {
      lista = []
      fibrasPorCable.set(cableId, lista)
    }
    lista.push({
      n: Number(fiber.hilo_global_no || fiber.global || lista.length + 1),
      fibraId,
      extremo: fiber.extremo || null,
    })
  })

  return { puertosPorEquipo, fibrasPorCable }
}

export function hiloInfoConBuffer(
  cable: { hilos?: number } | null | undefined,
  i: number
): {
  nombre: string
  hex: string
  t: string
  bufferNum: number
  bufferName: string
  bufferHex: string
  hiloEnBuffer: number
} {
  const c = FIBER_COLORS[i % 12]
  const bufferNum = Math.floor(i / 12) + 1
  const bufColor = EIA598_BUFFERS[(bufferNum - 1) % 12]
  const padB = String(bufferNum).padStart(2, '0')
  const padH = String((i % 12) + 1).padStart(2, '0')
  const totalHilos = cable?.hilos || 0
  return {
    nombre: totalHilos > 12 ? `${c.nombre} (B${padB}-H${padH})` : c.nombre,
    hex: c.hex,
    t: c.t,
    bufferNum,
    bufferName: bufColor.name,
    bufferHex: bufColor.hex,
    hiloEnBuffer: (i % 12) + 1,
  }
}
