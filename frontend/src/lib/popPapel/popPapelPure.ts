/**
 * popPapelPure.ts
 * Lógica pura del motor de Caja/Manga: colores TIA/EIA-598, contraste,
 * agrupación de cables por lado, limpieza de waypoints y enrutamiento ortogonal.
 * Sin DOM ni red: apta para pruebas unitarias en Node 24.
 */
import type {
  BufferColor,
  CableAgrupado,
  CatalogoTipoItem,
  OrthoRoute,
  PopHiloDto,
  Pos2D,
  Waypoint,
} from './types.ts'

export const EIA598_BUFFERS: readonly BufferColor[] = [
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

export function textOnFiberColor(hex: string | null | undefined): string {
  const h = String(hex || '').toLowerCase()
  if (h === '#ffffff' || h === '#f8fafc' || h === '#eab308' || h === '#ffed00' || h === '#ffc107') {
    return '#111111'
  }
  return '#ffffff'
}

export function strokeForFiberColor(hex: string | null | undefined): string {
  const h = String(hex || '').toLowerCase()
  if (h === '#ffffff' || h === '#f8fafc') return '#94a3b8'
  if (h === '#ffed00' || h === '#eab308') return '#ca8a04'
  return hex || '#475569'
}

export function tituloCategoria(categoria: string | null | undefined): string {
  const cat = String(categoria || '').toLowerCase()
  return cat === 'armario' ? 'POP / ARMARIO' : cat === 'cajanap' ? 'CAJA NAP' : 'MANGA'
}

export function divisionTipo(tipo: Pick<CatalogoTipoItem, 'propiedades'> | null | undefined): string {
  const props = tipo?.propiedades || {}
  if (props.relacion_division) return String(props.relacion_division)
  if (props.division) return String(props.division)
  if (props.entradas && props.salidas) return `${String(props.entradas)}x${String(props.salidas)}`
  return ''
}

export function esTipoAC(tipo: Pick<CatalogoTipoItem, 'propiedades' | 'nombre_id'> | null | undefined): boolean {
  const props = tipo?.propiedades || {}
  const name = String(tipo?.nombre_id || '').toUpperCase()
  if (name.endsWith('AF')) return false
  if (name.endsWith('AC')) return true
  return String(props.clase || '').toUpperCase() === 'AC' || props.cliente === true
}

/** Posición 1..N del hilo dentro de su cable (igual que «Hilo N» del armario). */
export function numeroHiloEnCable(
  h: PopHiloDto | null | undefined,
  todosHilos?: readonly PopHiloDto[] | null
): number | null {
  if (!h) return null
  const n = Number(h.hilo_global_no || h.global || 0)
  if (n) return n
  const cId = Number(h.cable_id)
  const lista = (todosHilos || [])
    .filter((x) => Number(x.cable_id) === cId)
    .sort((a, b) => Number(a.fibra_id || a.id) - Number(b.fibra_id || b.id))
  const idx = lista.findIndex((x) => Number(x.fibra_id || x.id) === Number(h.fibra_id || h.id))
  return idx >= 0 ? idx + 1 : null
}

/** Agrupa los hilos del nodo por (cable_id, lado), unificando etiquetas y nombreVisible. */
export function agruparCablesDeNodo(hilos: readonly PopHiloDto[] | null | undefined): CableAgrupado[] {
  const grupos = new Map<string, CableAgrupado>()
  for (const hilo of hilos || []) {
    const id = Number(hilo.cable_id)
    if (!id) continue
    const side: 'entrada' | 'salida' = hilo.lado === 'salida' ? 'salida' : 'entrada'
    const key = `${id}_${side}`
    if (!grupos.has(key)) {
      const cTipo = hilo.cable_tipo || {}
      const rawCTipoTags = Array.isArray(cTipo.etiquetas) ? cTipo.etiquetas : null
      const tagsSource =
        rawCTipoTags && rawCTipoTags.length
          ? rawCTipoTags
          : hilo.etiquetas && hilo.etiquetas.length
            ? hilo.etiquetas
            : cTipo.etiqueta
              ? [String(cTipo.etiqueta)]
              : hilo.etiqueta
                ? [hilo.etiqueta]
                : []
      const etiquetas = tagsSource.map((t) => String(t))
      const rawTagCols =
        (cTipo.etiquetas_colores as Record<string, string> | undefined) ||
        hilo.etiquetas_colores ||
        {}
      grupos.set(key, {
        id,
        key,
        nombre: String(hilo.cable || `Cable #${id}`),
        nombreVisible: String(hilo.cable || `Cable #${id}`),
        lado: side,
        cable_tipo: cTipo,
        etiquetas,
        etiqueta: etiquetas.join(', '),
        etiquetas_colores: rawTagCols,
        fibras: [],
      })
    }
    grupos.get(key)?.fibras.push(hilo)
  }

  const counts = new Map<number, number>()
  for (const g of grupos.values()) {
    counts.set(g.id, (counts.get(g.id) || 0) + 1)
  }
  for (const g of grupos.values()) {
    g.nombreVisible = (counts.get(g.id) || 0) > 1 ? `${g.nombre} (${g.lado.toUpperCase()})` : g.nombre
  }
  return Array.from(grupos.values())
}

/**
 * Colapsa waypoints duplicados (< 1 px) dando prioridad a los creados por el usuario
 * sobre los automáticos (`auto: true`). Modifica el mapa in-place y lo devuelve.
 */
export function depurarPuntosMapa(map: Record<string, Waypoint[]>): Record<string, Waypoint[]> {
  for (const k of Object.keys(map)) {
    const lista = map[k]
    if (!Array.isArray(lista)) {
      delete map[k]
      continue
    }
    const limpia: Waypoint[] = []
    for (const w of lista) {
      const dup = limpia.findIndex((o) => Math.abs(o.x - w.x) < 1 && Math.abs(o.y - w.y) < 1)
      if (dup < 0) {
        limpia.push(w)
      } else if (limpia[dup].auto && !w.auto) {
        limpia[dup] = w
      }
    }
    if (limpia.length) map[k] = limpia
    else delete map[k]
  }
  return map
}

/** Elimina anclas automáticas conservando los waypoints del usuario. */
export function soltarAnclasAutoMapa(map: Record<string, Waypoint[]>): Record<string, Waypoint[]> {
  for (const k of Object.keys(map)) {
    const lista = map[k] || []
    const utiles = lista.filter((w) => !w.auto)
    if (utiles.length) map[k] = utiles
    else delete map[k]
  }
  return map
}

/** Une a→b con tramos a 90°. */
export function tramoOrtogonal(
  a: Pos2D,
  oa: 'h' | 'v' | undefined,
  b: Pos2D,
  ob: 'h' | 'v' | undefined
): Pos2D[] {
  const sale = oa || 'h'
  const entra = ob || 'h'
  if (Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) return [{ x: b.x, y: b.y }]
  if (sale === 'h' && entra === 'v') return [{ x: b.x, y: a.y }, { x: b.x, y: b.y }]
  if (sale === 'v' && entra === 'h') return [{ x: a.x, y: b.y }, { x: b.x, y: b.y }]
  if (sale === 'h') {
    const mx = (a.x + b.x) / 2
    return [{ x: mx, y: a.y }, { x: mx, y: b.y }, { x: b.x, y: b.y }]
  }
  const my = (a.y + b.y) / 2
  return [{ x: a.x, y: my }, { x: b.x, y: my }, { x: b.x, y: b.y }]
}

/** Quita puntos colineales intermedios manteniendo la forma exacta de la polilínea. */
export function limpiarTrazado(pts: readonly Pos2D[], iv: readonly number[]): OrthoRoute {
  const salida: Pos2D[] = [{ x: pts[0].x, y: pts[0].y }]
  const ivSalida: number[] = []
  for (let k = 1; k < pts.length; k++) {
    salida.push({ x: pts[k].x, y: pts[k].y })
    ivSalida.push(iv[k - 1])
    while (salida.length >= 3) {
      const c = salida[salida.length - 1]
      const b = salida[salida.length - 2]
      const a = salida[salida.length - 3]
      const mismaRecta =
        (Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5) ||
        (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5)
      if (!mismaRecta) break
      salida.splice(salida.length - 2, 1)
      ivSalida.splice(ivSalida.length - 2, 1)
    }
  }
  return { pts: salida, iv: ivSalida }
}

/** Arma la polilínea ortogonal entre p1, interior y p2. */
export function expandCajaRoute(
  p1: Pos2D,
  interior: readonly Waypoint[],
  p2: Pos2D
): OrthoRoute {
  const A: Waypoint[] = [{ x: p1.x, y: p1.y, o: 'h' }, ...interior, { x: p2.x, y: p2.y, o: 'h' }]
  const pts: Pos2D[] = [{ x: A[0].x, y: A[0].y }]
  const iv: number[] = []
  for (let k = 0; k < A.length - 1; k++) {
    const a = pts[pts.length - 1]
    const b = A[k + 1]
    for (const punto of tramoOrtogonal(a, A[k].o, b, b.o)) {
      pts.push({ x: punto.x, y: punto.y })
      iv.push(k)
    }
  }
  return limpiarTrazado(pts, iv)
}

/** Parte una cadena de puntos exactamente a la mitad de su longitud total. */
export function partirCadenaEnMitad(chain: readonly Pos2D[]): { chain1: Pos2D[]; chain2: Pos2D[] } {
  let totalLength = 0
  const segLengths: number[] = []
  for (let i = 0; i < chain.length - 1; i++) {
    const l = Math.hypot(chain[i + 1].x - chain[i].x, chain[i + 1].y - chain[i].y)
    segLengths.push(l)
    totalLength += l
  }
  const half = totalLength / 2
  let current = 0
  const chain1: Pos2D[] = [chain[0]]
  const chain2: Pos2D[] = []
  for (let i = 0; i < segLengths.length; i++) {
    const l = segLengths[i]
    if (current + l < half - 0.001) {
      chain1.push(chain[i + 1])
      current += l
    } else if (chain2.length === 0) {
      const remain = half - current
      const ratio = l > 0 ? remain / l : 0
      const midPoint: Pos2D = {
        x: chain[i].x + (chain[i + 1].x - chain[i].x) * ratio,
        y: chain[i].y + (chain[i + 1].y - chain[i].y) * ratio,
      }
      chain1.push(midPoint)
      chain2.push(midPoint)
      chain2.push(chain[i + 1])
      current += l
    } else {
      chain2.push(chain[i + 1])
      current += l
    }
  }
  return { chain1, chain2 }
}

/** Convierte una lista de puntos en un string SVG `d` de polilínea recta. */
export function puntosAD(pts: readonly Pos2D[] | null | undefined): string {
  if (!pts || !pts.length) return ''
  let str = `M${pts[0].x},${pts[0].y}`
  for (let i = 1; i < pts.length; i++) str += ` L${pts[i].x},${pts[i].y}`
  return str
}
