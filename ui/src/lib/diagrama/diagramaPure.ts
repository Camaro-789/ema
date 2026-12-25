/**
 * diagramaPure.ts
 * Lógica pura del diagrama lógico de un nodo: clasificación de categorías,
 * división de splitters, lados de hilo, filtrado de avisos, rejilla de 2
 * columnas, límites de vista/panel y centrado de cajas.
 * Sin DOM ni red: apta para pruebas unitarias en Node 24.
 */

export interface Pos2D {
  x: number
  y: number
}

export interface Medida2D {
  w: number
  h: number
}

export interface Caja2D {
  x: number
  y: number
  w: number
  h: number
}

export interface VistaEstado {
  x: number
  y: number
  k: number
}

export interface DispositivoLayoutInput {
  id?: number | string
  x?: number | string | null
  y?: number | string | null
}

export interface TipoAparatoInput {
  propiedades?: Record<string, unknown> | null
  propiedades_tipo?: Record<string, unknown> | null
}

export interface HiloLadoInput {
  lado?: string | null
  extremo?: string | null
}

export const NODOS: readonly string[] = [
  'cajanap',
  'manga',
  'odf',
  'armario',
  'olt',
  'splitter',
  'fusion',
]

export const ETIQUETA: Record<string, string> = {
  cajanap: 'Caja NAP',
  manga: 'Manga',
  odf: 'ODF',
  armario: 'Armario',
  olt: 'OLT',
  splitter: 'Splitter',
  fusion: 'Fusión',
}

export const ETIQUETA_ESTADO: Record<string, string> = {
  libre: 'Libre',
  empalmado: 'Empalmado',
  conectado: 'Conectado',
  reservado: 'Reservado',
  averiado: 'Averiado',
}

export const CATEGORIAS_APARATO: readonly string[] = [
  'splitter',
  'fusion',
  'switch',
  'adaptador',
  'wdm',
  'pigtail',
  'odf',
]

export const ETIQUETA_APARATO: Record<string, string> = {
  splitter: 'Splitter',
  fusion: 'Fusión',
  switch: 'Switch',
  adaptador: 'Adaptador',
  wdm: 'WDM',
  pigtail: 'Pigtail',
  odf: 'ODF',
}

export const NODO_ANCHO = 340
export const NODO_ALTO = 280
export const NODO_SEP = 18
export const AREA_MARGEN = 12
export const AREA_COLUMNAS = 2
export const AREA_ANCHO_MIN = NODO_ANCHO + AREA_MARGEN * 2
export const AREA_ALTO_MIN = NODO_ALTO + AREA_MARGEN * 2
export const POSICION_MAX = 50000

export const VISTA_MIN = 0.25
export const VISTA_MAX = 2.5
export const VISTA_PASO = 1.12
export const VISTA_MARGEN = 16

export const PANEL_MIN_W = 640
export const PANEL_MIN_H = 420

const AVISOS_OCULTOS: readonly RegExp[] = [/OUT libres/i, /disponibles para clientes/i]

export function esNodo(categoria: unknown): boolean {
  return NODOS.includes(String(categoria || '').toLowerCase())
}

export function etiquetaAparato(categoria: string): string {
  return ETIQUETA_APARATO[categoria] || categoria
}

/**
 * División declarada por una plantilla del catálogo: '1x16', '2x8'...
 */
export function divisionDeTipo(tipo: TipoAparatoInput | null | undefined): string {
  const props = (tipo && (tipo.propiedades || tipo.propiedades_tipo)) || {}
  const declarada = String(props.relacion_division || props.division || '').trim()
  const hallada = declarada.match(/(\d+)\s*[xX]\s*(\d+)/)
  if (hallada) return `${hallada[1]}x${hallada[2]}`
  const salidas = Number(props.salidas)
  if (Number.isFinite(salidas) && salidas > 0) {
    const entradas = Number(props.entradas)
    return `${Number.isFinite(entradas) && entradas > 0 ? entradas : 1}x${salidas}`
  }
  return ''
}

export function sufijoTipo(categoria: string, tipo: TipoAparatoInput | null | undefined): string {
  if (categoria !== 'splitter') return ''
  const division = divisionDeTipo(tipo)
  return division ? ` - ${division}` : ' - SIN DIVISION (edítala en Tipos)'
}

export function ladoDeHilo(x: HiloLadoInput | null | undefined): string {
  if (x && x.lado) return String(x.lado).toLowerCase()
  return String((x && x.extremo) || '').toUpperCase() === 'B' ? 'entrada' : 'salida'
}

export function avisoUtil(texto: unknown): boolean {
  const t = String(texto == null ? '' : texto)
  return !AVISOS_OCULTOS.some((re) => re.test(t))
}

export function aNumero(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function limitarK(k: number): number {
  return Math.min(VISTA_MAX, Math.max(VISTA_MIN, k))
}

export function limitarPosicion(v: number): number {
  return Math.max(-POSICION_MAX, Math.min(POSICION_MAX, Math.round(v)))
}

/**
 * Calcula la posición de cada aparato dentro del área libre:
 *   1º posición previa en memoria (movido sin guardar),
 *   2º posición guardada en backend (x/y),
 *   3º rejilla automática de AREA_COLUMNAS.
 */
export function calcularSitiosGrid(
  dispositivos: readonly DispositivoLayoutInput[],
  previo: Record<number, Pos2D>,
  medidas: Record<number, Medida2D>
): Record<number, Pos2D> {
  const pos: Record<number, Pos2D> = {}
  for (const dev of dispositivos) {
    const id = Number(dev.id)
    if (previo[id]) {
      pos[id] = previo[id]
      continue
    }
    const gx = aNumero(dev.x)
    const gy = aNumero(dev.y)
    if (gx !== null && gy !== null) pos[id] = { x: gx, y: gy }
  }

  let col = 0
  let x = AREA_MARGEN
  let y = AREA_MARGEN
  let altoFila = 0
  for (const dev of dispositivos) {
    const id = Number(dev.id)
    if (pos[id]) continue
    if (col >= AREA_COLUMNAS) {
      col = 0
      x = AREA_MARGEN
      y += altoFila + NODO_SEP
      altoFila = 0
    }
    const m = medidas[id] || { w: NODO_ANCHO, h: NODO_ALTO }
    pos[id] = { x, y }
    x = x + m.w + NODO_SEP
    if (m.h > altoFila) altoFila = m.h
    col += 1
  }
  return pos
}

export function calcularCajaCentrada(
  caja: Caja2D | null | undefined,
  vw: number,
  vh: number,
  margen = 0,
  pegarAlOrigen = false
): VistaEstado | null {
  if (!caja || !vw || !vh || !(caja.w > 0) || !(caja.h > 0)) return null
  const aire = margen || 0
  const k = limitarK(Math.min((vw - aire * 2) / caja.w, (vh - aire * 2) / caja.h, 1))
  const cx = (vw - caja.w * k) / 2 - caja.x * k
  const cy = (vh - caja.h * k) / 2 - caja.y * k
  return {
    k,
    x: pegarAlOrigen ? Math.max(VISTA_MARGEN, cx) : cx,
    y: pegarAlOrigen ? Math.max(VISTA_MARGEN, cy) : cy,
  }
}

export function limitarTamanoPanel(
  ancho: number,
  alto: number,
  winW: number,
  winH: number
): { w: number; h: number } {
  const maxW = Math.max(PANEL_MIN_W, (winW || 1280) - 24)
  const maxH = Math.max(PANEL_MIN_H, (winH || 800) - 24)
  return {
    w: Math.min(maxW, Math.max(PANEL_MIN_W, Math.round(ancho))),
    h: Math.min(maxH, Math.max(PANEL_MIN_H, Math.round(alto))),
  }
}
