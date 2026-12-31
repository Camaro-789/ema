/**
 * fusionesPure.ts
 * Lógica pura del motor de fusiones ópticas (snap a 8 direcciones, geometría de
 * segmentos rectos M+L, proyección de waypoints y cálculo/formateo dBm).
 * Sin DOM ni red: apta para pruebas unitarias en Node 24.
 */

export interface Point2D {
  x: number
  y: number
}

export interface SnapResult {
  x: number
  y: number
  snapped: boolean
}

export interface FusionRecord {
  id?: number | string
  strandId: number | string
  extremo?: string
  cableId?: number | string
  portId?: number | string
  strandBId?: number | string
  extremoB?: string
  cableBId?: number | string
  waypoints?: Point2D[]
}

export const SNAP_THRESHOLD = 12 // grados de umbral para snap
export const DIRECTIONS: readonly number[] = [0, 45, 90, 135, 180, 225, 270, 315]
export const PORT_TOLERANCE_PX = 30 // radio de tolerancia para soltar en puerto

/** Snap suave a 8 direcciones (0°, 45°, 90°, ..., 315°) al mover waypoints. */
export function softSnap(anchor: Point2D, target: Point2D): SnapResult {
  const dx = target.x - anchor.x
  const dy = target.y - anchor.y
  const dist = Math.hypot(dx, dy)
  if (dist < 5) return { x: target.x, y: target.y, snapped: false }

  let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI
  if (angleDeg < 0) angleDeg += 360

  let bestAngle: number | null = null
  let bestDiff = SNAP_THRESHOLD
  for (const a of DIRECTIONS) {
    let diff = Math.abs(angleDeg - a)
    if (diff > 180) diff = 360 - diff
    if (diff < bestDiff) {
      bestDiff = diff
      bestAngle = a
    }
  }

  if (bestAngle !== null) {
    const rad = (bestAngle * Math.PI) / 180
    return {
      x: anchor.x + Math.cos(rad) * dist,
      y: anchor.y + Math.sin(rad) * dist,
      snapped: true,
    }
  }
  return { x: target.x, y: target.y, snapped: false }
}

/** Construye el path SVG de una fusión: siempre líneas rectas (M + L, nunca curvas). */
export function buildFusionPathD(
  start: Point2D,
  waypoints: readonly Point2D[] | undefined,
  end: Point2D
): string {
  let pathD = `M ${start.x},${start.y}`
  if (waypoints) {
    for (const wp of waypoints) {
      pathD += ` L ${wp.x},${wp.y}`
    }
  }
  pathD += ` L ${end.x},${end.y}`
  return pathD
}

/** Proyecta un punto sobre un segmento [pt1, pt2] con t acotado a [0.05, 0.95]. */
export function projectPointOnSegment(pt: Point2D, pt1: Point2D, pt2: Point2D): Point2D {
  const dx = pt2.x - pt1.x
  const dy = pt2.y - pt1.y
  const len2 = dx * dx + dy * dy
  let t = len2 === 0 ? 0 : ((pt.x - pt1.x) * dx + (pt.y - pt1.y) * dy) / len2
  t = Math.max(0.05, Math.min(0.95, t))
  return { x: pt1.x + t * dx, y: pt1.y + t * dy }
}

/** Parsea un valor dBm desde string o número con respaldo seguro. */
export function parseDbmValue(
  raw: string | number | null | undefined,
  fallback = -3.5
): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : fallback
  if (raw == null) return fallback
  const limpio = String(raw).replace(/[^\d.-]/g, '')
  const num = parseFloat(limpio)
  return Number.isFinite(num) && num !== 0 ? num : (limpio === '0' || limpio === '0.0' ? 0 : fallback)
}

/** Formatea la etiqueta de potencia para tooltips de fusión. */
export function formatDbmLabel(dbm: string | number | null | undefined): string {
  let dbmStr = String(dbm != null ? dbm : '').trim()
  if (dbmStr.endsWith('dBm')) dbmStr = dbmStr.replace(/dBm/g, '').trim()
  return dbmStr ? `(${dbmStr} dBm)` : '(— dBm)'
}

/** Potencia de salida de splitter dado el dBm de entrada y su atenuación nominal. */
export function computeSplitterOutputDbm(dbmEntrada: number, atenuacion = 10.7): number {
  return dbmEntrada - atenuacion
}

/** Devuelve las fusiones previas que ocupan el mismo (strandId, extremo) en origen o destino. */
export function findConflictingFusions(
  fusions: readonly FusionRecord[],
  strandId: number | string,
  extremo: string
): FusionRecord[] {
  const sidNum = Number(strandId)
  const extStr = String(extremo)
  return fusions.filter(
    (f) =>
      (Number(f.strandId) === sidNum && String(f.extremo) === extStr) ||
      (Number(f.strandBId) === sidNum && String(f.extremoB) === extStr)
  )
}
