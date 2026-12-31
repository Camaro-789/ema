/**
 * luzGlobalPure.ts
 * Lógica pura de trazabilidad óptica y estado de linterna global.
 * Sin dependencias de DOM para ejecutarse directamente con `node --test`.
 */

export interface LuzHiloRef {
  cableId: number
  hiloNum: number
  fibraId: number
}

export interface LuzHiloRaw {
  cableId?: number | string | null
  cable_id?: number | string | null
  hiloNum?: number | string | null
  hilo_num?: number | string | null
  fibraId?: number | string | null
  fibra_id?: number | string | null
}

export interface LuzPasoItem {
  nombre?: string
  label?: string
  [key: string]: unknown
}

export type LuzPasoInput = LuzPasoItem | string

export type LuzDireccion = 'left' | 'right'

export interface LuzEstado {
  activa: boolean
  direccion: LuzDireccion | null
  origen: string
  color: string
  potencia: number | string | null
  items: LuzPasoInput[]
  cableIds: number[]
  nodosIds: number[]
  connKeys: string[]
  litFibers: number[]
  litPorts: number[]
  cableId: number | null
  hiloNum: number | null
  fibraId: number | null
  hilosIluminados: LuzHiloRef[]
  fuente: string | null
  commOn: boolean
}

export interface LuzActivarInput {
  direccion?: string | null
  dir?: string | null
  origen?: string | null
  color?: string | null
  potencia?: number | string | null
  potVal?: number | string | null
  items?: LuzPasoInput[]
  cableIds?: Array<number | string>
  nodosIds?: Array<number | string>
  connKeys?: Iterable<string>
  litFibers?: Array<number | string>
  litPorts?: Array<number | string>
  cableId?: number | string | null
  hiloNum?: number | string | null
  fibraId?: number | string | null
  hilosIluminados?: LuzHiloRaw[]
  fuente?: string | null
}

export interface ClasificacionPasoLuz {
  iconText: string
  iconStyle: string
  rowStyle: string
  numStyle: string
  nameStyle: string
}

export function crearEstadoLuzInicial(): LuzEstado {
  return {
    activa: false,
    direccion: null,
    origen: '',
    color: '#22c55e',
    potencia: null,
    items: [],
    cableIds: [],
    nodosIds: [],
    connKeys: [],
    litFibers: [],
    litPorts: [],
    cableId: null,
    hiloNum: null,
    fibraId: null,
    hilosIluminados: [],
    fuente: null,
    commOn: false,
  }
}

export function normalizarDireccionLuz(
  direccion?: string | null,
  dir?: string | null
): LuzDireccion {
  if (direccion === 'left' || direccion === 'L') return 'left'
  if (direccion === 'right' || direccion === 'R') return 'right'
  if (dir === 'L' || dir === 'left') return 'left'
  return 'right'
}

export function normalizarHilosIluminados(raw?: LuzHiloRaw[] | null): LuzHiloRef[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((h) => ({
      cableId: Number(h && (h.cableId != null ? h.cableId : h.cable_id)),
      hiloNum: Number(h && (h.hiloNum != null ? h.hiloNum : h.hilo_num)),
      fibraId: Number(h && (h.fibraId != null ? h.fibraId : h.fibra_id)),
    }))
    .filter((h) => Number.isFinite(h.cableId) && Number.isFinite(h.hiloNum))
}

export function textoPasoLuz(item: LuzPasoInput): string {
  if (item && typeof item === 'object') {
    const val = item.nombre || item.label
    if (val != null) return String(val)
  }
  return String(item)
}

export function filtrarPasosVisibles(rawItems?: LuzPasoInput[] | null): LuzPasoInput[] {
  const items = Array.isArray(rawItems) ? rawItems : []
  return items.filter((it) => {
    const s = textoPasoLuz(it)
    if (
      /splitter.*·\s*puerto\s*out\s*\d+$/i.test(s) &&
      !s.includes('→') &&
      !s.includes('➔') &&
      !s.includes('<=>')
    ) {
      return false
    }
    return true
  })
}

export function formatearPotenciaLuz(potencia: number | string | null | undefined): string {
  if (potencia == null || potencia === '') return 'Sin lectura dBm'
  const num = Number(potencia)
  if (!Number.isFinite(num)) return 'Sin lectura dBm'
  return `${num > 0 ? '+' : ''}${num.toFixed(2)} dBm`
}

export function clasificarPasoLuz(rawName: string): ClasificacionPasoLuz {
  const upper = rawName.toUpperCase()
  const lower = rawName.toLowerCase()
  const isNap = upper.includes('CAJA NAP') || upper.startsWith('NAP')
  const isManga = upper.includes('MANGA')
  const isSplitter = lower.includes('splitter')
  const isIndented = rawName.startsWith('↳')
  const isOlt = lower.startsWith('olt')
  const isOdf = lower.includes('odf') || lower.startsWith('of')
  const isCable =
    lower.includes('hilo') ||
    lower.includes('cable') ||
    lower.includes('troncal') ||
    lower.includes('drop')

  if (isNap) {
    return {
      iconText: 'NAP',
      iconStyle:
        'font-size:8.5px; background:#cffafe; color:#0e7490; border:1px solid #67e8f9; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;',
      rowStyle: 'background:#f0fdfa; border:1px solid #99f6e4; font-weight:700; color:#0f766e;',
      numStyle: 'background:#0d9488;',
      nameStyle: 'font-weight:800; color:#115e59; font-size:10.5px;',
    }
  }
  if (isManga) {
    return {
      iconText: 'MGA',
      iconStyle:
        'font-size:8.5px; background:#f3e8ff; color:#7e22ce; border:1px solid #d8b4fe; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;',
      rowStyle: 'background:#faf5ff; border:1px solid #e9d5ff; font-weight:700; color:#6b21a8;',
      numStyle: 'background:#7e22ce;',
      nameStyle: 'font-weight:800; color:#581c87; font-size:10.5px;',
    }
  }
  if (isSplitter) {
    return {
      iconText: 'SPL',
      iconStyle:
        'font-size:8.5px; background:#dcfce7; color:#15803d; border:1px solid #86efac; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;',
      rowStyle: isIndented
        ? 'background:#f0fdf4; border:1px solid #bbf7d0; margin-left:10px;'
        : 'background:#f0fdf4; border:1px solid #bbf7d0;',
      numStyle: 'background:#16a34a;',
      nameStyle: 'font-weight:700; color:#14532d;',
    }
  }
  if (isOlt) {
    return {
      iconText: 'OLT',
      iconStyle:
        'font-size:8.5px; background:#e0e7ff; color:#4338ca; border:1px solid #a5b4fc; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;',
      rowStyle: '',
      numStyle: '',
      nameStyle: '',
    }
  }
  if (isOdf) {
    return {
      iconText: 'ODF',
      iconStyle:
        'font-size:8.5px; background:#fef3c7; color:#b45309; border:1px solid #fde68a; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;',
      rowStyle: '',
      numStyle: '',
      nameStyle: '',
    }
  }
  if (isCable) {
    return {
      iconText: 'FIB',
      iconStyle:
        'font-size:8.5px; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; border-radius:3px; padding:0 3px; font-weight:800; margin-right:4px;',
      rowStyle: '',
      numStyle: '',
      nameStyle: '',
    }
  }
  return { iconText: '', iconStyle: '', rowStyle: '', numStyle: '', nameStyle: '' }
}

export function esPuertoIluminado(estado: LuzEstado, puertoId: number | string | null | undefined): boolean {
  if (!estado.activa || !puertoId) return false
  return estado.litPorts.includes(Number(puertoId))
}

export function esFibraIluminada(estado: LuzEstado, fibraId: number | string | null | undefined): boolean {
  if (!estado.activa || !fibraId) return false
  const fid = Number(fibraId)
  return estado.litFibers.includes(fid) || estado.fibraId === fid
}

export function esHiloIluminado(
  estado: LuzEstado,
  cableId: number | string | null | undefined,
  hiloNum: number | string | null | undefined
): boolean {
  if (!estado.activa) return false
  const cid = Number(cableId)
  const hnum = Number(hiloNum)
  if (estado.cableId === cid && estado.hiloNum === hnum) return true
  return estado.hilosIluminados.some((h) => h.cableId === cid && h.hiloNum === hnum)
}

export function esCableIluminado(estado: LuzEstado, cableId: number | string | null | undefined): boolean {
  if (!estado.activa || !cableId) return false
  return estado.cableIds.includes(Number(cableId))
}

export function esEmpalmeIluminado(estado: LuzEstado, empalmeId: number | string | null | undefined): boolean {
  if (!estado.activa || !empalmeId) return false
  const eid = String(empalmeId)
  return estado.connKeys.includes(`emp_${eid}`) || estado.connKeys.includes(eid)
}
