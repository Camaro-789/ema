/**
 * engineRouting.ts
 * Geometría y ruteo ortogonal puro (90°) para el panel dinámico de Armario (POP v25).
 * Sin dependencias de DOM para ejecutarse directamente con `node --test`.
 */

export type OrientacionTramo = 'h' | 'v'
export type LadoPuerto = 'left' | 'right' | string | undefined

export interface Punto2D {
  x: number
  y: number
}

export interface WaypointOrtogonal extends Punto2D {
  o?: OrientacionTramo
  auto?: boolean
}

export const ORT_EPS = 0.5

export function tramoOrtogonal(
  a: Punto2D,
  oa: OrientacionTramo | undefined,
  b: Punto2D,
  ob: OrientacionTramo | undefined
): Punto2D[] {
  const sale: OrientacionTramo = oa || 'h'
  const entra: OrientacionTramo = ob || 'h'

  if (Math.abs(a.x - b.x) < ORT_EPS || Math.abs(a.y - b.y) < ORT_EPS) {
    return [{ x: b.x, y: b.y }]
  }
  if (sale === 'h' && entra === 'v') {
    return [{ x: b.x, y: a.y }, { x: b.x, y: b.y }]
  }
  if (sale === 'v' && entra === 'h') {
    return [{ x: a.x, y: b.y }, { x: b.x, y: b.y }]
  }
  if (sale === 'h') {
    const mx = (a.x + b.x) / 2
    return [{ x: mx, y: a.y }, { x: mx, y: b.y }, { x: b.x, y: b.y }]
  }
  const my = (a.y + b.y) / 2
  return [{ x: a.x, y: my }, { x: b.x, y: my }, { x: b.x, y: b.y }]
}

export function orientacionDeSalida(pts: readonly Punto2D[], i: number): OrientacionTramo {
  const a = pts[i]
  const b = pts[i + 1]
  if (!a || !b) return 'h'
  return Math.abs(a.y - b.y) < ORT_EPS ? 'h' : 'v'
}

export function limpiarTrazado(pts: readonly Punto2D[]): Punto2D[]
export function limpiarTrazado<T>(
  pts: readonly Punto2D[],
  iv: readonly T[]
): { pts: Punto2D[]; iv: T[] }
export function limpiarTrazado<T>(
  pts: readonly Punto2D[],
  iv?: readonly T[]
): Punto2D[] | { pts: Punto2D[]; iv: T[] } {
  if (!pts.length) return iv ? { pts: [], iv: [] } : []
  const salida: Punto2D[] = [{ x: pts[0].x, y: pts[0].y }]
  const ivSalida: T[] | null = iv ? [] : null

  for (let k = 1; k < pts.length; k++) {
    salida.push({ x: pts[k].x, y: pts[k].y })
    if (ivSalida && iv) ivSalida.push(iv[k - 1])
    while (salida.length >= 3) {
      const c = salida[salida.length - 1]
      const b = salida[salida.length - 2]
      const a = salida[salida.length - 3]
      const mismaRecta =
        (Math.abs(a.x - b.x) < ORT_EPS && Math.abs(b.x - c.x) < ORT_EPS) ||
        (Math.abs(a.y - b.y) < ORT_EPS && Math.abs(b.y - c.y) < ORT_EPS)
      if (!mismaRecta) break
      salida.splice(salida.length - 2, 1)
      if (ivSalida) ivSalida.splice(ivSalida.length - 2, 1)
    }
  }
  return ivSalida ? { pts: salida, iv: ivSalida } : salida
}

export function calcularRutaOrtogonal(
  p1: Punto2D,
  s1: LadoPuerto,
  p2: Punto2D,
  s2: LadoPuerto,
  indice: number,
  wps?: readonly WaypointOrtogonal[]
): Punto2D[] {
  const listaWps = wps || []
  const d = 26
  const dir = (s: LadoPuerto) => (s === 'right' ? 1 : -1)
  const e1 = { x: p1.x + dir(s1) * d, y: p1.y }
  const e2 = { x: p2.x + dir(s2) * d, y: p2.y }

  let pts: Punto2D[]
  if (!listaWps.length) {
    if (s1 !== s2 && ((s1 === 'right' && e1.x <= e2.x) || (s1 === 'left' && e2.x <= e1.x))) {
      const mx = (e1.x + e2.x) / 2 + ((indice % 5) - 2) * 5
      pts = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2]
    } else if (s1 === s2) {
      const X = s1 === 'right' ? Math.max(e1.x, e2.x) : Math.min(e1.x, e2.x)
      pts = [p1, { x: X, y: p1.y }, { x: X, y: p2.y }, p2]
    } else {
      const ym = (p1.y + p2.y) / 2
      pts = [
        p1,
        { x: e1.x, y: p1.y },
        { x: e1.x, y: ym },
        { x: e2.x, y: ym },
        { x: e2.x, y: p2.y },
        p2,
      ]
    }
  } else {
    const cadena: Array<{ x: number; y: number; o: OrientacionTramo }> = [
      { x: p1.x, y: p1.y, o: 'h' },
      ...listaWps.map((w) => ({ x: w.x, y: w.y, o: w.o || 'h' })),
      { x: p2.x, y: p2.y, o: 'h' },
    ]
    pts = [{ x: p1.x, y: p1.y }]
    for (let k = 0; k < cadena.length - 1; k++) {
      const a = pts[pts.length - 1]
      const b = cadena[k + 1]
      pts.push(...tramoOrtogonal(a, cadena[k].o, b, b.o))
    }
  }

  return limpiarTrazado(pts)
}

export function depurarListaWaypoints(
  lista: readonly WaypointOrtogonal[]
): WaypointOrtogonal[] {
  const limpia: WaypointOrtogonal[] = []
  lista.forEach((w) => {
    const dup = limpia.findIndex((o) => Math.abs(o.x - w.x) < 1 && Math.abs(o.y - w.y) < 1)
    if (dup < 0) {
      limpia.push(w)
      return
    }
    if (limpia[dup].auto && !w.auto) limpia[dup] = w
  })
  return limpia
}
