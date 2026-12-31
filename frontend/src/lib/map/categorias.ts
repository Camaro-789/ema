/**
 * categorias.ts
 * Fuente única de familias de categorías del mapa FTTH.
 */
import type { ExpressionSpecification } from 'maplibre-gl'

export const POSTE = Object.freeze(['poste', 'postes', 'post', 'pole', 'poles'])
export const CAJA_MANGA = Object.freeze([
  'cajanap', 'caja', 'cajas', 'nap', 'caja-nap', 'caja_nap', 'cto',
  'manga', 'mangas',
])
export const RESERVA = Object.freeze(['reserva', 'reservas'])
export const OTROS_NODOS = Object.freeze([
  'odf', 'olt', 'armario', 'splitter', 'fusion', 'reserva', 'luminaria', 'switches',
])

export function normalizar(categoria: string | null | undefined): string {
  return String(categoria || '').trim().toLowerCase()
}

export function esPoste(categoria: string | null | undefined): boolean {
  return (POSTE as readonly string[]).includes(normalizar(categoria))
}

export function esCajaManga(categoria: string | null | undefined): boolean {
  return (CAJA_MANGA as readonly string[]).includes(normalizar(categoria))
}

/** Categorías que el backend arrastra cuando se mueve el poste al que están ancladas. */
export function esAnclableAPoste(categoria: string | null | undefined): boolean {
  const cat = normalizar(categoria)
  return (
    (CAJA_MANGA as readonly string[]).includes(cat) ||
    (RESERVA as readonly string[]).includes(cat)
  )
}

/** Expresión MapLibre: categoría (sin distinguir mayúsculas) dentro del grupo. */
export function filtroEn(categorias: readonly string[]): ExpressionSpecification {
  return ['in', ['downcase', ['get', 'categoria']], ['literal', Array.from(categorias)]]
}

/** Expresión MapLibre: categoría fuera del grupo. */
export function filtroFuera(categorias: readonly string[]): ExpressionSpecification {
  return ['!', ['in', ['downcase', ['get', 'categoria']], ['literal', Array.from(categorias)]]]
}

export const FTTHCategoriasMapa = Object.freeze({
  poste: POSTE,
  cajaManga: CAJA_MANGA,
  reserva: RESERVA,
  otrosNodos: OTROS_NODOS,
  normalizar,
  esPoste,
  esCajaManga,
  esAnclableAPoste,
  filtroEn,
  filtroFuera,
})
