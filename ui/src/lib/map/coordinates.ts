export interface CoordenadaMapa {
  lon: number
  lat: number
}

const NUMERO = /[-+]?\d+(?:[.,]\d+)?/g

/**
 * Interpreta coordenadas escritas por el usuario en formato decimal:
 *   "7.766, -72.225"   (lat, lon)
 *   "-72.225 7.766"    (lon, lat cuando el primer valor supera 90)
 *
 * Devuelve null si no hay exactamente dos números válidos o están fuera de rango.
 */
export function parsearCoordenadas(texto: string): CoordenadaMapa | null {
  const crudo = String(texto || "").trim()
  if (!crudo) return null

  // Acepta coma o punto decimal; los números se separan por coma, espacio o ';'.
  const numeros = crudo.match(NUMERO) || []
  if (numeros.length !== 2) return null

  const a = Number(numeros[0].replace(",", "."))
  const b = Number(numeros[1].replace(",", "."))
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null

  // Heurística: si el primer valor excede el rango de latitud es una longitud.
  let lat: number
  let lon: number
  if (Math.abs(a) > 90 && Math.abs(b) <= 90) {
    lon = a
    lat = b
  } else if (Math.abs(b) > 90 && Math.abs(a) <= 90) {
    lat = a
    lon = b
  } else {
    lat = a
    lon = b
  }

  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null
  return { lon, lat }
}

export function formatearCoordenada(coord: CoordenadaMapa): string {
  const lat = Math.abs(coord.lat).toFixed(5)
  const lon = Math.abs(coord.lon).toFixed(5)
  return `${lat}° ${coord.lat >= 0 ? "N" : "S"}, ${lon}° ${coord.lon >= 0 ? "E" : "O"}`
}
