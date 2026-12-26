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

export interface EndpointLookupLike {
  eqId?: number | string
  type?: string | null
  port?: string | number | null
}

export interface EquipmentPropsLike {
  puertos_pon?: number | string
  puertos_sfp?: number | string
  puertos_rj45_datos?: number | string
}

export function resolverPuertoId<P extends PortDtoLike>(
  ep: EndpointLookupLike,
  puertosPorEquipo: ReadonlyMap<number, readonly P[]>,
  etiquetasPorEquipo: ReadonlyMap<number, ReadonlyMap<string, number>>,
  propsEquipo?: EquipmentPropsLike | null
): number | null {
  const eqId = Number(ep.eqId)
  const lista = puertosPorEquipo.get(eqId) || []
  if (!lista.length) return null
  const tipo = String(ep.type || '').toUpperCase()
  const texto = normalizarTextoPuerto(ep.port)

  const mapa = etiquetasPorEquipo.get(eqId)
  const delMapa = mapa?.get(texto)
  if (delMapa) return delMapa

  const porNumero = (n: number) => lista.find((p) => Number(p.puerto_no) === Number(n)) || null
  const porIndice = (n: number) => (n >= 1 && n <= lista.length ? lista[n - 1] : null)
  const idDe = (fila: P | null | undefined): number | null => (fila ? Number(fila.id) : null)

  if (tipo === 'SPLITTER') {
    if (texto === 'IN') {
      return idDe(
        lista.find((p) => normalizarTextoPuerto(p.direccion) === 'IN') || porIndice(1)
      )
    }
    const m = /^OUT (\d+)$/.exec(texto)
    if (m) {
      const n = Number(m[1])
      return idDe(
        lista.find(
          (p) => normalizarTextoPuerto(p.direccion) === 'OUT' && Number(p.puerto_no) === n
        ) || porIndice(n)
      )
    }
  }

  if (tipo === 'ODF') {
    const m = /^(?:BIDI|ODF|PUERTO)? ?(\d+)$/.exec(texto)
    if (m) return idDe(porNumero(Number(m[1])) || porIndice(Number(m[1])))
  }

  if (tipo === 'OLT') {
    const p = propsEquipo || {}
    const pon = Number(p.puertos_pon) || 8
    const sfp = p.puertos_sfp !== undefined ? Number(p.puertos_sfp) : 2
    let m = /^PON (\d+)$/.exec(texto)
    if (m) return idDe(porIndice(Number(m[1])) || porNumero(Number(m[1])))
    m = /^SFP\+? (\d+)$/.exec(texto)
    if (m) return idDe(porIndice(pon + Number(m[1])))
    m = /^RJ45 (\d+)$/.exec(texto)
    if (m) return idDe(porIndice(pon + sfp + Number(m[1])))
    if (texto === 'RJ45 MGMT' || texto === 'MGMT') {
      const found = lista.find((pt) => normalizarTextoPuerto(pt.etiqueta).includes('MGMT'))
      if (found) return Number(found.id)
    }
    if (texto === 'RJ45 CONSOLE' || texto === 'CONSOLE') {
      const found = lista.find((pt) => normalizarTextoPuerto(pt.etiqueta).includes('CONSOLE'))
      if (found) return Number(found.id)
    }
  }

  if (tipo === 'SWITCH') {
    let m = /^SFP\+? (\d+)$/.exec(texto)
    if (m) return idDe(porIndice(Number(m[1])))
    m = /^RJ45 (\d+)$/.exec(texto)
    if (m) return idDe(porIndice(4 + Number(m[1])))
  }

  const exacto = lista.find(
    (p) =>
      normalizarTextoPuerto(p.etiqueta) === texto ||
      normalizarTextoPuerto(`${p.direccion || ''} ${p.puerto_no ?? ''}`) === texto
  )
  if (exacto) return Number(exacto.id)
  const mGen = /^(\w+) (\d+)$/.exec(texto)
  if (mGen && normalizarTextoPuerto(lista[0].direccion) === mGen[1]) {
    return idDe(porNumero(Number(mGen[2])))
  }
  const n = digitoNumero(texto)
  return idDe((n ? porNumero(n) : null) || null)
}

export function resolverFibraDe(
  ep: EndpointLookupLike,
  fibrasPorCable: ReadonlyMap<number, readonly IndexedFiberEntry[]>
): IndexedFiberEntry | null {
  const lista = fibrasPorCable.get(Number(ep.eqId)) || []
  if (!lista.length) return null
  const n = digitoNumero(ep.port)
  if (!n) return null
  return lista.find((fila) => fila.n === n) || lista[n - 1] || null
}

export function etiquetaUiDePuerto(
  device: DeviceDtoLike,
  port: PortDtoLike,
  indice: number,
  props?: EquipmentPropsLike | null
): string | number {
  const tipo = deviceType(device)
  const p = props || {}
  if (tipo === 'ODF') {
    return (
      Number(port.puerto_no) ||
      Number(String(port.etiqueta || '').replace(/\D/g, '')) ||
      indice
    )
  }
  if (tipo === 'SPLITTER') {
    return normalizarTextoPuerto(port.direccion) === 'IN'
      ? 'IN'
      : `OUT ${Number(port.puerto_no) || indice}`
  }
  if (tipo === 'OLT') {
    const pon = Number(p.puertos_pon) || 8
    const sfp = p.puertos_sfp !== undefined ? Number(p.puertos_sfp) : 2
    const rj45 = p.puertos_rj45_datos !== undefined ? Number(p.puertos_rj45_datos) : 1
    if (indice <= pon) return `PON ${indice}`
    if (indice <= pon + sfp) return `SFP+ ${indice - pon}`
    if (indice <= pon + sfp + rj45) return `RJ45 ${indice - pon - sfp}`
    if (indice === pon + sfp + rj45 + 1) return 'RJ45 MGMT'
    return 'RJ45 CONSOLE'
  }
  if (tipo === 'SWITCH') {
    return indice <= 4 ? `SFP+ ${indice}` : `RJ45 ${indice - 4}`
  }
  return portLabel(port)
}
