/**
 * featuresProvisionales.ts
 * Conserva en el mapa los objetos pendientes de guardar cuando llega una
 * recarga completa desde el servidor (`/api/elementos/todos`).
 *
 * Las recargas completas reemplazan la colección por la del servidor y, sin
 * este filtro, harían desaparecer del mapa los objetos provisionales (cajas,
 * mangas, reservas, cables...) que el usuario aún no ha guardado.
 *
 * Sin DOM ni red: apto para `node --test`.
 */
import type { MapFeature } from './types.ts'

function esProvisional(f: MapFeature | null | undefined): boolean {
  return Boolean(f && f.properties && f.properties.pendiente === true)
}

function idDe(f: MapFeature | null | undefined): string | null {
  if (!f || !f.properties) return null
  const raw = f.properties.id
  if (raw == null) return null
  const texto = String(raw).trim()
  return texto || null
}

/**
 * Devuelve una colección nueva con los features del servidor más los features
 * provisionales actuales que el servidor todavía no conoce. Los ids del
 * servidor tienen prioridad: un provisional que ya fue guardado y reemplazado
 * por su id real no se duplica.
 */
export function conservarFeaturesProvisionales(
  servidor: readonly MapFeature[],
  actuales: readonly MapFeature[]
): MapFeature[] {
  const ids = new Set<string>()
  const resultado: MapFeature[] = []

  for (const f of servidor) {
    if (!f) continue
    const id = idDe(f)
    if (id) {
      if (ids.has(id)) continue
      ids.add(id)
    }
    resultado.push(f)
  }

  for (const f of actuales) {
    if (!esProvisional(f)) continue
    const id = idDe(f)
    if (id) {
      if (ids.has(id)) continue
      ids.add(id)
    }
    resultado.push(f)
  }

  return resultado
}
