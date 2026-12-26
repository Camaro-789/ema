/**
 * geo.ts — Geometría pura de la Herramienta "Área de informe".
 *
 * Todo el cálculo espacial del filtrado por polígono vive aquí, sin React ni
 * DOM, para poder probarlo de forma aislada:
 *   - `filterFeaturesByPolygon(datasetByType, polygon)` es la función pura que
 *     usa el modal "Informe" para quedarse SOLO con los elementos contenidos o
 *     interceptados por el polígono trazado en el mapa.
 *   - Puntos (cajas, POP, postes, clientes...) → `booleanPointInPolygon`.
 *   - Líneas (cables, ductos) → intersección segmento/anillo (no se pierden
 *     tramos que cruzan el área).
 *   - Polígonos (condominios, regiones) → intersección o contención mutua.
 *
 * Las coordenadas son siempre WGS84 `[lon, lat]` (orden GeoJSON), idénticas a
 * las que devuelve `/api/elementos/todos`.
 */

export type LngLat = [number, number]

export interface GeoJsonGeometry {
  type: string
  coordinates?: unknown
  geometries?: GeoJsonGeometry[]
}

export interface InformeFeature {
  type: "Feature"
  id?: number | string
  geometry: GeoJsonGeometry | null
  properties: Record<string, any>
}

export interface InformePolygon {
  type: "Polygon"
  /** Anillo exterior cerrado (primer punto === último punto) en [lon, lat]. */
  coordinates: number[][][]
}

/** Radio medio terrestre (IUGG) en metros. */
export const RADIO_TIERRA_M = 6371008.8

const EPS = 1e-12

function comoLngLat(par: unknown): LngLat | null {
  if (!Array.isArray(par) || par.length < 2) return null
  const lon = Number(par[0])
  const lat = Number(par[1])
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
  return [lon, lat]
}

// ── Distancias y áreas ───────────────────────────────────────────────────────

/** Distancia ortodrómica (haversine) en metros entre dos coordenadas. */
export function haversineM(a: LngLat, b: LngLat): number {
  const lat1 = (a[1] * Math.PI) / 180
  const lat2 = (b[1] * Math.PI) / 180
  const dLat = lat2 - lat1
  const dLon = ((b[0] - a[0]) * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return RADIO_TIERRA_M * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

/** Longitud total en metros de una polilínea `[lon, lat]`. */
export function longitudLineaM(coords: unknown): number {
  if (!Array.isArray(coords) || coords.length < 2) return 0
  let total = 0
  let anterior = comoLngLat(coords[0])
  for (let i = 1; i < coords.length; i += 1) {
    const actual = comoLngLat(coords[i])
    if (!anterior || !actual) {
      anterior = actual
      continue
    }
    total += haversineM(anterior, actual)
    anterior = actual
  }
  return total
}

/** Perímetro en metros de un anillo cerrado `[lon, lat]`. */
export function perimetroAnilloM(anillo: LngLat[]): number {
  return longitudLineaM(anilloCerrado(anillo))
}

/**
 * Área en m² de un anillo `[lon, lat]`.
 * Proyección local equirectangular (precisión de ciudad: error < 0,1 % en
 * polígonos de hasta unos pocos km).
 */
export function areaAnilloM2(anillo: LngLat[]): number {
  const puntos = anilloCerrado(anillo)
  if (puntos.length < 4) return 0
  const latRef =
    puntos.reduce((suma, p) => suma + p[1], 0) / Math.max(1, puntos.length - 1)
  const mPorGradoLat = 111132.92
  const mPorGradoLon = 111412.84 * Math.cos((latRef * Math.PI) / 180)
  const lon0 = puntos[0][0]
  const lat0 = puntos[0][1]
  let suma = 0
  for (let i = 0; i < puntos.length - 1; i += 1) {
    const x1 = (puntos[i][0] - lon0) * mPorGradoLon
    const y1 = (puntos[i][1] - lat0) * mPorGradoLat
    const x2 = (puntos[i + 1][0] - lon0) * mPorGradoLon
    const y2 = (puntos[i + 1][1] - lat0) * mPorGradoLat
    suma += x1 * y2 - x2 * y1
  }
  return Math.abs(suma) / 2
}

/** Área en m² del polígono (anillo exterior menos huecos). */
export function areaPoligonoM2(polygon: InformePolygon | null | undefined): number {
  const anillos = anillosDePoligono(polygon)
  if (anillos.length === 0) return 0
  const exterior = areaAnilloM2(anillos[0])
  let huecos = 0
  for (let i = 1; i < anillos.length; i += 1) huecos += areaAnilloM2(anillos[i])
  return Math.max(0, exterior - huecos)
}

/** Centroide simple del anillo exterior (media de vértices, sin cerrar). */
export function centroidePoligono(polygon: InformePolygon | null | undefined): LngLat | null {
  const anillos = anillosDePoligono(polygon)
  if (anillos.length === 0) return null
  const anillo = anillos[0]
  if (anillo.length === 0) return null
  const sinCierre = puntosDeAnillo(anillo)
  const n = Math.max(1, sinCierre.length)
  const lon = sinCierre.reduce((s, p) => s + p[0], 0) / n
  const lat = sinCierre.reduce((s, p) => s + p[1], 0) / n
  return [lon, lat]
}

/** Caja envolvente `[minLon, minLat, maxLon, maxLat]` de una lista de puntos. */
export function cajaEnvolventePuntos(puntos: LngLat[]): [number, number, number, number] | null {
  if (!puntos.length) return null
  let minLon = Infinity
  let minLat = Infinity
  let maxLon = -Infinity
  let maxLat = -Infinity
  for (const p of puntos) {
    minLon = Math.min(minLon, p[0])
    minLat = Math.min(minLat, p[1])
    maxLon = Math.max(maxLon, p[0])
    maxLat = Math.max(maxLat, p[1])
  }
  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) return null
  return [minLon, minLat, maxLon, maxLat]
}

/** Caja envolvente del polígono, lista para el parámetro `bbox` del backend. */
export function cajaEnvolventePoligono(
  polygon: InformePolygon | null | undefined
): [number, number, number, number] | null {
  const puntos: LngLat[] = []
  for (const anillo of anillosDePoligono(polygon)) {
    for (const par of anillo as unknown[]) {
      const p = comoLngLat(par)
      if (p) puntos.push(p)
    }
  }
  return cajaEnvolventePuntos(puntos)
}

// ── Normalización de anillos y polígonos ─────────────────────────────────────

/** Copia el anillo asegurando que esté cerrado (último punto === primero). */
export function anilloCerrado(anillo: unknown): LngLat[] {
  if (!Array.isArray(anillo)) return []
  const puntos: LngLat[] = []
  for (const par of anillo) {
    const p = comoLngLat(par)
    if (p) puntos.push(p)
  }
  if (puntos.length === 0) return []
  const primero = puntos[0]
  const ultimo = puntos[puntos.length - 1]
  if (primero[0] !== ultimo[0] || primero[1] !== ultimo[1]) {
    puntos.push([primero[0], primero[1]])
  }
  return puntos
}

/** Lista de vértices (sin el cierre duplicado) → anillo cerrado. */
export function anilloDesdePuntos(puntos: LngLat[]): LngLat[] {
  return anilloCerrado(puntos)
}

/** Lista de vértices (sin cierre) → GeoJSON Polygon listo para filtrar. */
export function poligonoDesdePuntos(puntos: LngLat[]): InformePolygon {
  return {
    type: "Polygon",
    coordinates: [anilloDesdePuntos(puntos)],
  }
}

/** Un polígono es válido si su anillo exterior tiene al menos 3 vértices + cierre. */
export function poligonoEsValido(polygon: InformePolygon | null | undefined): boolean {
  const anillos = anillosDePoligono(polygon)
  if (anillos.length === 0) return false
  const exterior = anillos[0]
  return exterior.length >= 4 && areaPoligonoM2(polygon) > 0
}

function anillosDePoligono(polygon: InformePolygon | null | undefined): LngLat[][] {
  if (!polygon || !Array.isArray(polygon.coordinates)) return []
  const anillos: LngLat[][] = []
  for (const anillo of polygon.coordinates) {
    const cerrado = anilloCerrado(anillo)
    if (cerrado.length >= 4) anillos.push(cerrado)
  }
  return anillos
}

function puntosDeAnillo(anillo: LngLat[]): LngLat[] {
  if (anillo.length < 2) return anillo.slice()
  const primero = anillo[0]
  const ultimo = anillo[anillo.length - 1]
  if (primero[0] === ultimo[0] && primero[1] === ultimo[1]) return anillo.slice(0, -1)
  return anillo.slice()
}

// ── Punto en polígono (ray casting) ──────────────────────────────────────────

/** true si el punto cae dentro (o justo sobre el borde) del anillo. */
export function puntoEnAnillo(punto: LngLat, anillo: unknown): boolean {
  const ring = anilloCerrado(anillo)
  if (ring.length < 4) return false
  const [x, y] = punto
  let dentro = false
  for (let i = 0, j = ring.length - 2; i < ring.length - 1; j = i, i += 1) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]
    // Punto sobre el borde: se considera contenido.
    if (puntoSobreSegmento(punto, [xi, yi], [xj, yj])) return true
    const cruza = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (cruza) dentro = !dentro
  }
  return dentro
}

/** true si el punto está dentro del polígono (descontando huecos). */
export function puntoEnPoligono(punto: LngLat, polygon: InformePolygon | null | undefined): boolean {
  const anillos = anillosDePoligono(polygon)
  if (anillos.length === 0) return false
  if (!puntoEnAnillo(punto, anillos[0])) return false
  for (let i = 1; i < anillos.length; i += 1) {
    if (puntoEnAnillo(punto, anillos[i])) return false
  }
  return true
}

/** Alias explícito del contrato Turf que consumen las pestañas de puntos. */
export function booleanPointInPolygon(
  punto: LngLat,
  polygon: InformePolygon | null | undefined,
  _tolerancia?: number
): boolean {
  return puntoEnPoligono(punto, polygon)
}

// ── Intersección segmento / anillo ───────────────────────────────────────────

function orientacion(a: LngLat, b: LngLat, c: LngLat): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

function puntoSobreSegmento(p: LngLat, a: LngLat, b: LngLat): boolean {
  if (Math.abs(orientacion(a, b, p)) > 1e-14) return false
  const dentroX = p[0] >= Math.min(a[0], b[0]) - EPS && p[0] <= Math.max(a[0], b[0]) + EPS
  const dentroY = p[1] >= Math.min(a[1], b[1]) - EPS && p[1] <= Math.max(a[1], b[1]) + EPS
  return dentroX && dentroY
}

/** true si los segmentos `a-b` y `c-d` se cortan o se tocan. */
export function segmentosSeCruzan(a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean {
  const o1 = orientacion(a, b, c)
  const o2 = orientacion(a, b, d)
  const o3 = orientacion(c, d, a)
  const o4 = orientacion(c, d, b)
  const signo = (v: number) => (Math.abs(v) <= 1e-14 ? 0 : v > 0 ? 1 : -1)
  const s1 = signo(o1)
  const s2 = signo(o2)
  const s3 = signo(o3)
  const s4 = signo(o4)
  if (s1 !== s2 && s3 !== s4) return true
  if (s1 === 0 && puntoSobreSegmento(c, a, b)) return true
  if (s2 === 0 && puntoSobreSegmento(d, a, b)) return true
  if (s3 === 0 && puntoSobreSegmento(a, c, d)) return true
  if (s4 === 0 && puntoSobreSegmento(b, c, d)) return true
  return false
}

function segmentosDeAnillo(anillo: LngLat[]): Array<[LngLat, LngLat]> {
  const segmentos: Array<[LngLat, LngLat]> = []
  for (let i = 0; i < anillo.length - 1; i += 1) {
    segmentos.push([anillo[i], anillo[i + 1]])
  }
  return segmentos
}

/** true si la polilínea `coords` toca o cruza el polígono. */
export function lineaIntersecaPoligono(
  coords: unknown,
  polygon: InformePolygon | null | undefined
): boolean {
  if (!Array.isArray(coords) || coords.length === 0) return false
  const anillos = anillosDePoligono(polygon)
  if (anillos.length === 0) return false
  const puntos: LngLat[] = []
  for (const par of coords) {
    const p = comoLngLat(par)
    if (p) puntos.push(p)
  }
  if (puntos.length === 0) return false
  // Un vértice dentro del polígono ya implica intersección.
  for (const p of puntos) {
    if (puntoEnPoligono(p, polygon)) return true
  }
  if (puntos.length === 1) return false
  for (const anillo of anillos) {
    const segmentos = segmentosDeAnillo(anillo)
    for (let i = 1; i < puntos.length; i += 1) {
      const a = puntos[i - 1]
      const b = puntos[i]
      for (const [c, d] of segmentos) {
        if (segmentosSeCruzan(a, b, c, d)) return true
      }
    }
  }
  return false
}

/** true si dos polígonos se tocan, se cruzan o uno contiene al otro. */
export function poligonosSeIntersecan(
  a: InformePolygon | null | undefined,
  b: InformePolygon | null | undefined
): boolean {
  const anillosA = anillosDePoligono(a)
  const anillosB = anillosDePoligono(b)
  if (anillosA.length === 0 || anillosB.length === 0) return false
  for (const anilloA of anillosA) {
    const segA = segmentosDeAnillo(anilloA)
    for (const anilloB of anillosB) {
      const segB = segmentosDeAnillo(anilloB)
      for (const [p1, p2] of segA) {
        for (const [p3, p4] of segB) {
          if (segmentosSeCruzan(p1, p2, p3, p4)) return true
        }
      }
    }
  }
  const pA = puntosDeAnillo(anillosA[0])[0]
  const pB = puntosDeAnillo(anillosB[0])[0]
  if (pA && puntoEnPoligono(pA, b)) return true
  if (pB && puntoEnPoligono(pB, a)) return true
  return false
}

/** Convierte un Geometry GeoJSON a `InformePolygon` (Polygon o MultiPolygon). */
function geometriaAPoligonos(geometry: GeoJsonGeometry): InformePolygon[] {
  if (geometry.type === "Polygon" && Array.isArray(geometry.coordinates)) {
    return [{ type: "Polygon", coordinates: geometry.coordinates }]
  }
  if (geometry.type === "MultiPolygon" && Array.isArray(geometry.coordinates)) {
    const salida: InformePolygon[] = []
    for (const poly of geometry.coordinates) {
      if (Array.isArray(poly)) salida.push({ type: "Polygon", coordinates: poly })
    }
    return salida
  }
  return []
}

/**
 * Regla de negocio por geometría (nivel OZMap):
 *  - Point / MultiPoint ........ contenido en el polígono
 *  - LineString / MultiLineString  cruza o toca el polígono (no se pierden tramos)
 *  - Polygon / MultiPolygon ..... intersección o contención mutua
 *  - GeometryCollection ...... cualquiera de sus partes
 */
export function geometriaIntersecaPoligono(
  geometry: GeoJsonGeometry | null | undefined,
  polygon: InformePolygon | null | undefined
): boolean {
  if (!geometry || !polygon) return false
  switch (geometry.type) {
    case "Point": {
      const p = comoLngLat(geometry.coordinates)
      return p ? puntoEnPoligono(p, polygon) : false
    }
    case "MultiPoint": {
      if (!Array.isArray(geometry.coordinates)) return false
      return geometry.coordinates.some((c: unknown) => {
        const p = comoLngLat(c)
        return p ? puntoEnPoligono(p, polygon) : false
      })
    }
    case "LineString":
      return lineaIntersecaPoligono(geometry.coordinates, polygon)
    case "MultiLineString": {
      if (!Array.isArray(geometry.coordinates)) return false
      return geometry.coordinates.some((linea: unknown) => lineaIntersecaPoligono(linea, polygon))
    }
    case "Polygon":
    case "MultiPolygon": {
      return geometriaAPoligonos(geometry).some((pol) => poligonosSeIntersecan(pol, polygon))
    }
    case "GeometryCollection": {
      const partes = geometry.geometries
      if (!Array.isArray(partes)) return false
      return partes.some((parte) => geometriaIntersecaPoligono(parte, polygon))
    }
    default:
      return false
  }
}

/** true si la feature está contenida o interceptada por el polígono. */
export function featureIntersecaPoligono(
  feature: InformeFeature | null | undefined,
  polygon: InformePolygon | null | undefined
): boolean {
  if (!feature || !polygon) return false
  return geometriaIntersecaPoligono(feature.geometry, polygon)
}

/** Alias del contrato Turf que consumen cables y ductos. */
export function booleanIntersects(
  feature: InformeFeature | null | undefined,
  polygon: InformePolygon | null | undefined
): boolean {
  return featureIntersecaPoligono(feature, polygon)
}

// ── Filtro por polígono (función pura central) ───────────────────────────────

/**
 * Filtra un dataset agrupado por tipo dejando SOLO las features contenidas o
 * interceptadas por el polígono. Devuelve la misma forma de objeto (mismas
 * claves) para que cada pestaña del Informe itere sin ramas especiales.
 *
 * Si el polígono es nulo o inválido devuelve todas las listas vacías: el
 * Informe NUNCA cae al catálogo global del proyecto.
 */
export function filterFeaturesByPolygon<T extends Record<string, InformeFeature[]>>(
  datasetPorTipo: T,
  polygon: InformePolygon | null | undefined
): T {
  const salida: Record<string, InformeFeature[]> = {}
  const claves = Object.keys(datasetPorTipo || {})
  for (const clave of claves) {
    const lista = datasetPorTipo[clave]
    if (!Array.isArray(lista) || !polygon || !poligonoEsValido(polygon)) {
      salida[clave] = []
      continue
    }
    salida[clave] = lista.filter((feature) => featureIntersecaPoligono(feature, polygon))
  }
  return salida as T
}

/** Longitud total (m) de las features LineString de una lista ya filtrada. */
export function longitudTotalM(features: InformeFeature[]): number {
  let total = 0
  for (const feature of features || []) {
    const geom = feature?.geometry
    if (!geom) continue
    if (geom.type === "LineString") total += longitudLineaM(geom.coordinates)
    else if (geom.type === "MultiLineString" && Array.isArray(geom.coordinates)) {
      for (const linea of geom.coordinates) total += longitudLineaM(linea)
    }
  }
  return total
}

// ── Formato legible ──────────────────────────────────────────────────────────

function numeroLocal(valor: number, decimales: number): string {
  return valor.toLocaleString("es-VE", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })
}

/** 950 → "950.0 m" · 1240 → "1.24 km". */
export function formatearDistancia(metros: number): string {
  if (!Number.isFinite(metros) || metros <= 0) return "0.0 m"
  if (metros >= 1000) return `${numeroLocal(metros / 1000, 2)} km`
  return `${numeroLocal(metros, 1)} m`
}

/** 1250 → "1 250 m²" · 34200 → "3.42 ha". */
export function formatearArea(m2: number): string {
  if (!Number.isFinite(m2) || m2 <= 0) return "0 m²"
  if (m2 >= 10000) return `${numeroLocal(m2 / 10000, 2)} ha`
  return `${numeroLocal(m2, 0)} m²`
}
