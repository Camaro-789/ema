/**
 * enginePure.ts
 * Constantes ópticas, tablas de dominio y geometría pura del motor de Armario (POP v25).
 * Sin dependencias de DOM para ejecutarse directamente con `node --test`.
 */

export interface FiberColorEntry {
  nombre: string
  hex: string
  t: string
}

export interface CabinetCatalogEntry {
  tipo: string
  sizes: number[]
}

export interface PortTableRule {
  type: string
  match: RegExp
  kind: string
  domain: 'ACCESO' | 'ENLACE' | null
  active: boolean
  origin: boolean
  media?: 'fibra' | 'cobre'
  needsSignal?: boolean
}

export interface PortEndpointLike {
  type: string
  port: string | number
}

export interface DomainThreshold {
  label: string
  min: number | null
  max: number | null
}

export interface EnergyLike {
  copper?: boolean
  domain?: 'ACCESO' | 'ENLACE' | null
  power: number
}

export interface Point2D {
  x: number
  y: number
}

export interface ExtTypeEntry {
  label: string
  loss: number
}

export const FIBER_COLORS: readonly FiberColorEntry[] = [
  { nombre: 'Azul', hex: '#3b82f6', t: '#fff' },
  { nombre: 'Naranja', hex: '#f97316', t: '#000' },
  { nombre: 'Verde', hex: '#16a34a', t: '#fff' },
  { nombre: 'Marrón', hex: '#92400e', t: '#fff' },
  { nombre: 'Gris', hex: '#9ca3af', t: '#000' },
  { nombre: 'Blanco', hex: '#ffffff', t: '#000' },
  { nombre: 'Rojo', hex: '#ef4444', t: '#fff' },
  { nombre: 'Negro', hex: '#111111', t: '#fff' },
  { nombre: 'Amarillo', hex: '#facc15', t: '#000' },
  { nombre: 'Violeta', hex: '#a855f7', t: '#fff' },
  { nombre: 'Rosa', hex: '#f472b6', t: '#000' },
  { nombre: 'Cian', hex: '#22d3ee', t: '#000' },
  { nombre: 'Reserva', hex: '#cbd5e1', t: '#000' },
  { nombre: 'Reserva', hex: '#cbd5e1', t: '#000' },
  { nombre: 'Reserva', hex: '#cbd5e1', t: '#000' },
  { nombre: 'Reserva', hex: '#cbd5e1', t: '#000' },
]

export const CAB_CATALOG: readonly CabinetCatalogEntry[] = [
  { tipo: 'Rack de piso 19"', sizes: [42, 24, 12] },
  { tipo: 'Rack mural', sizes: [12, 9, 6] },
  { tipo: 'Gabinete exterior / poste', sizes: [6, 4] },
]

export const CAB_COLORS: readonly string[] = [
  '#2563eb',
  '#0891b2',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#475569',
]

export const CABLE_SIZES: readonly number[] = [4, 8, 12, 16, 24, 48, 96]

export const TYPE_COLOR: Readonly<Record<string, string>> = {
  CABLE: '#e08600',
  OLT: '#09192d',
  SWITCH: '#1fa84f',
  SPLITTER: '#e08600',
  ODF: '#0071e3',
}

export const LINE_COLOR: Readonly<Record<string, string>> = {
  SWITCH: '#0071e3',
  OLT: '#1fa84f',
  SPLITTER: '#e08600',
}

export const PORT_BG: Readonly<Record<string, string>> = {
  OLT: '#d9f2e4',
  SWITCH: '#d6ebfb',
  SPLITTER: '#fde9c4',
  ODF: '#e3ecff',
}

export const SPLIT_CLASS: Readonly<Record<string, string>> = {
  AF: 'AF · Primario (feeder)',
  AC: 'AC · Cliente',
}

export const SPLIT_LOSS: Readonly<Record<number, number>> = {
  2: 3.7,
  4: 7.3,
  8: 10.7,
  16: 14.0,
  32: 17.5,
  64: 21.0,
}

export const SPLIT_MODELS: readonly number[] = [2, 4, 8, 16, 32, 64]

export const ESTADOS: readonly string[] = ['Implementado', 'En proyecto', 'Certificado']

export const LOSS: Readonly<{ conn: number; splice: number; splitter: number }> = {
  conn: 0.3,
  splice: 0.1,
  splitter: 10.7,
}

export const TX_DEFAULT: Readonly<Record<string, number>> = {
  OLT: 3,
  SWITCH: -2,
  SPLITTER: 0,
  ODF: 0,
  CABLE: 0,
}

export const TX_KIND: Readonly<Record<string, number>> = {
  PON: 3,
  SFP: -2,
  RJ45: 0,
  HILO: -2,
}

export const PORT_TABLE: readonly PortTableRule[] = [
  { type: 'OLT', match: /^PON/, kind: 'PON', domain: 'ACCESO', active: true, origin: true, media: 'fibra' },
  { type: 'OLT', match: /^SFP/, kind: 'SFP', domain: 'ENLACE', active: true, origin: true, media: 'fibra' },
  { type: 'OLT', match: /^RJ45/, kind: 'RJ45', domain: 'ENLACE', active: true, origin: true, media: 'cobre' },
  { type: 'SWITCH', match: /^SFP/, kind: 'SFP', domain: 'ENLACE', active: true, origin: true, media: 'fibra' },
  { type: 'SWITCH', match: /^RJ45/, kind: 'RJ45', domain: 'ENLACE', active: true, origin: true, media: 'cobre' },
  { type: 'CABLE', match: /./, kind: 'HILO', domain: null, active: false, origin: true, needsSignal: true },
  { type: 'ODF', match: /./, kind: 'ODF', domain: null, active: false, origin: false },
  { type: 'SPLITTER', match: /./, kind: 'SPLITTER', domain: null, active: false, origin: false },
]

export const DOMAIN: Readonly<Record<'ACCESO' | 'ENLACE', DomainThreshold>> = {
  ACCESO: { label: 'ACCESO · PON', min: -28, max: null },
  ENLACE: { label: 'ENLACE · datos', min: -14.4, max: 0.5 },
}

export const DOMAIN_MSG =
  'No se pueden mezclar señales de ACCESO (PON) con ENLACE de datos. Una PON nunca va directo al switch/core: el core solo recibe señal de los SFP de la OLT.'

export const EXT_TYPES: Readonly<Record<string, ExtTypeEntry>> = {
  fusion: { label: 'Fusión', loss: 0.1 },
  conector: { label: 'Conector', loss: 0.3 },
  manga: { label: 'Manga', loss: 0 },
  caja: { label: 'Caja / CTO', loss: 0 },
  s12: { label: 'Splitter 1:2', loss: 3.7 },
  s14: { label: 'Splitter 1:4', loss: 7.3 },
  s18: { label: 'Splitter 1:8', loss: 10.7 },
  s116: { label: 'Splitter 1:16', loss: 14.0 },
}

export const ATT_KM = 0.35
export const PULSE_SPEED = 300
export const PULSE_GAP = 1500
export const PULSE_LEN = 26

export function v25eNum(v: unknown): number | unknown {
  const s = String(v ?? '').trim()
  if (s !== '' && /^-?\d+$/.test(s)) {
    const n = Number(s)
    if (Number.isSafeInteger(n)) return n
  }
  return v
}

export function esc(v: unknown): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }
  return String(v ?? '').replace(/[&<>"']/g, (ch) => map[ch] || ch)
}

export function splitName(clase: string, ratio: number): string {
  return `Splitter ${clase} 1:${ratio}`
}

export function portInfo(ep: PortEndpointLike): PortTableRule {
  return (
    PORT_TABLE.find((r) => r.type === ep.type && r.match.test(String(ep.port))) || {
      type: ep.type,
      match: /./,
      kind: '?',
      domain: null,
      active: false,
      origin: false,
    }
  )
}

export function powerState(en: EnergyLike | null | undefined): 'ok' | 'low' | 'high' {
  if (!en || en.copper) return 'ok'
  const t = (en.domain && DOMAIN[en.domain]) || DOMAIN.ACCESO
  if (t.min != null && en.power < t.min) return 'low'
  if (t.max != null && en.power > t.max) return 'high'
  return 'ok'
}

export function roundedPath(pts: readonly Point2D[]): string {
  if (!pts.length) return ''
  const p: Point2D[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const prev = p[p.length - 1]
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) > 0.5) p.push(pts[i])
  }
  let d = `M ${p[0].x} ${p[0].y}`
  for (let i = 1; i < p.length; i++) d += ` L ${p[i].x} ${p[i].y}`
  return d
}

export function midPoint(pts: readonly Point2D[]): Point2D {
  if (!pts.length) return { x: 0, y: 0 }
  if (pts.length === 1) return { x: pts[0].x, y: pts[0].y }
  let best = 0
  let bi = 1
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (l > best) {
      best = l
      bi = i
    }
  }
  return { x: (pts[bi - 1].x + pts[bi].x) / 2, y: (pts[bi - 1].y + pts[bi].y) / 2 }
}

export interface OltSlotDef {
  slot: number
  tarjeta: string
  puertos: number
  indice: number
}

export interface OltItemLike {
  pon?: number | string
  slots?: number | string
  marca?: string
  modelo?: string
  propiedades?: { marca?: string; modelo?: string } | null
  slots_detalle?: OltSlotDef[] | null
}

export function getOltSlots(item: OltItemLike | null | undefined): OltSlotDef[] {
  if (item && item.slots_detalle && item.slots_detalle.length) {
    return item.slots_detalle
  }

  const totalPon = Math.max(1, Number(item && item.pon) || 8)
  const marca = String((item && item.marca) || (item && item.propiedades && item.propiedades.marca) || '').toLowerCase()
  const modelo = String((item && item.modelo) || (item && item.propiedades && item.propiedades.modelo) || '').toLowerCase()
  const esHuawei = marca.includes('huawei') || modelo.includes('ma5800') || modelo.includes('ma5608')
  const esZte = marca.includes('zte') || modelo.includes('c300') || modelo.includes('c320') || modelo.includes('c600')
  const esVsol = marca.includes('vsol') || marca.includes('v-sol') || modelo.includes('1600')

  const nSlots = Math.max(
    1,
    Number(item && item.slots) || (totalPon > 16 ? Math.ceil(totalPon / 16) : totalPon > 8 ? 2 : 1)
  )
  const puertosPorSlot = Math.ceil(totalPon / nSlots)
  const slots: OltSlotDef[] = []
  let restantes = totalPon

  for (let s = 1; s <= nSlots; s++) {
    const pEnEste = Math.min(puertosPorSlot, restantes)
    restantes -= pEnEste
    let cardName = ''
    if (esHuawei) {
      cardName = pEnEste >= 16 ? 'H901GPHF 16P' : pEnEste === 8 ? 'GPBD 8P' : `Huawei GPON ${pEnEste}P`
    } else if (esZte) {
      cardName = pEnEste >= 16 ? 'GTGH 16P' : pEnEste === 8 ? 'GTGO 8P' : `ZTE GPON ${pEnEste}P`
    } else if (esVsol) {
      cardName = `VSOL EPON ${pEnEste}P`
    } else {
      cardName = `Tarjeta GPON ${pEnEste}P`
    }
    slots.push({ slot: s, tarjeta: cardName, puertos: pEnEste, indice: 1 })
  }

  return slots
}

export interface OdfItemLike {
  puertos?: number | string
  bandejas?: number | string
  puertosBandeja?: number | string
  puertos_bandeja?: number | string
  propiedades?: {
    puertos?: number | string
    bandejas?: number | string
    puertos_bandeja?: number | string
  } | null
}

export function repartoOdf(item: OdfItemLike | null | undefined): {
  total: number
  por: number
  n: number
} {
  const props = (item && item.propiedades) || {}
  let total = Math.max(1, Number(item && item.puertos) || Number(props.puertos) || 12)
  let n = Math.max(0, Number(item && item.bandejas) || Number(props.bandejas) || 0)
  let por = Math.max(
    0,
    Number(item && item.puertosBandeja) ||
      Number(item && item.puertos_bandeja) ||
      Number(props.puertos_bandeja) ||
      0
  )
  if (n && por) {
    total = n * por
  } else if (n) {
    por = Math.max(1, Math.ceil(total / n))
    total = n * por
  } else {
    por = Math.min(12, total)
    n = Math.max(1, Math.ceil(total / por))
    total = n * por
  }
  return { total, por, n }
}

export interface CableHiloLike {
  hilos?: number
  fibras?: Array<{
    color_hex?: string
    color?: string
    nombre?: string
    tubo_no?: number | string | null
  } | null>
  cable_tipo?: {
    propiedades?: {
      fibrasLoose?: number | string
      fibras_por_tubo?: number | string
    } | null
  } | null
}

export function hiloInfo(
  cable: CableHiloLike | null | undefined,
  i: number
): { nombre: string; hex: string; t: string | number } {
  if (cable && Array.isArray(cable.fibras) && cable.fibras[i]) {
    const f = cable.fibras[i]
    if (f && f.color_hex) {
      const tuboStr = f.tubo_no != null ? ` · Tubo ${f.tubo_no}` : ''
      return { nombre: (f.color || f.nombre || `Hilo ${i + 1}`) + tuboStr, hex: f.color_hex, t: 1 }
    }
  }
  if (cable && cable.hilos === 16) return FIBER_COLORS[i % 16] || FIBER_COLORS[i % 12]
  const perBuf =
    Number(
      cable &&
        cable.cable_tipo &&
        cable.cable_tipo.propiedades &&
        (cable.cable_tipo.propiedades.fibrasLoose || cable.cable_tipo.propiedades.fibras_por_tubo)
    ) || 12
  const c = FIBER_COLORS[i % perBuf] || FIBER_COLORS[i % 12]
  const tubo = Math.floor(i / perBuf) + 1
  return {
    nombre: c.nombre + (cable && cable.hilos && cable.hilos > perBuf ? ` · Tubo ${tubo}` : ''),
    hex: c.hex,
    t: c.t,
  }
}

export const OZ_BUF_HEX: readonly string[] = [
  '#009fe3',
  '#f39200',
  '#009640',
  '#8b4513',
  '#878787',
  '#ffffff',
  '#e30613',
  '#1d1d1b',
  '#ffed00',
  '#951b81',
  '#e6007e',
  '#00b1eb',
]

export function ozStroke(hex: string | null | undefined): string {
  const h = String(hex || '').toLowerCase()
  if (h === '#ffffff' || h === '#f8fafc') return '#94a3b8'
  if (h === '#ffed00' || h === '#eab308') return '#ca8a04'
  return hex || '#475569'
}

export function ozFg(hex: string | null | undefined): string {
  const h = String(hex || '').toLowerCase()
  return ['#ffffff', '#f8fafc', '#eab308', '#ffed00', '#ffc107'].includes(h) ? '#111111' : '#ffffff'
}
