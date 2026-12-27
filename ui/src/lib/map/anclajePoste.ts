/**
 * anclajePoste.ts
 * Arrastre local de cajas/mangas/reservas ancladas a un elemento movido.
 *
 * Cubre el caso que el backend no puede resolver: objetos todavía PROVISIONALES
 * (pendientes de GUARDAR) que el usuario acaba de anclar a un poste desde el
 * menú contextual. Al mover el poste deben seguirlo en el mapa y en su cuerpo
 * pendiente, o al guardarlos nacerían en la ubicación vieja.
 *
 * Sin DOM ni red: apto para `node --test`.
 */
import { esAnclableAPoste } from './categorias.ts'
import type { MapFeature, PendienteGuardarItem } from './types.ts'

function idNumerico(valor: unknown): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null
  if (typeof valor === 'string' && valor.trim()) {
    const n = Number(valor)
    return Number.isFinite(n) ? n : null
  }
  return null
}

/**
 * Devuelve una colección nueva con las cajas/mangas/reservas cuyo
 * `poste_ref_id` es el elemento movido, reubicadas en (lon, lat).
 *
 * Solo mueve features puntuales de categorías anclables (las mismas que mueve
 * el backend), por lo que los objetos guardados ya recolocados por la respuesta
 * del servidor quedan igual y los provisionales siguen al poste igualmente.
 */
export function moverFeaturesAncladasAPoste(
  features: readonly MapFeature[],
  elementoId: number | string,
  lon: number,
  lat: number
): MapFeature[] {
  const pid = idNumerico(elementoId)
  if (pid == null || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    return [...features]
  }
  return features.map((f) => {
    if (!f || !f.properties || f.geometry?.type !== 'Point') return f
    const props = f.properties
    if (!esAnclableAPoste(props.categoria)) return f
    if (idNumerico(props.poste_ref_id) !== pid) return f
    if (idNumerico(props.id) === pid) return f
    return {
      ...f,
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties: { ...props, lon, lat },
    }
  })
}

/**
 * Actualiza en sitio el `body` de los pendientes de guardar anclados al
 * elemento movido, para que al pulsar GUARDAR se creen en la ubicación nueva.
 * Devuelve cuántos pendientes se reubicaron.
 */
export function moverPendientesAnclados(
  pendientes: readonly PendienteGuardarItem[],
  elementoId: number | string,
  lon: number,
  lat: number
): number {
  const pid = idNumerico(elementoId)
  if (pid == null || !Number.isFinite(lon) || !Number.isFinite(lat)) return 0
  let movidos = 0
  for (const item of pendientes) {
    const body = item && item.body
    if (!body) continue
    if (!esAnclableAPoste(body.categoria)) continue
    if (idNumerico(body.poste_ref_id) !== pid) continue
    if (body.lon === lon && body.lat === lat) continue
    body.lon = lon
    body.lat = lat
    movidos += 1
  }
  return movidos
}
