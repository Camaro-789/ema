/**
 * mapOltLightTracePure.ts
 * Decisiones puras de la consulta `/api/traza-luz` del motor de Armario.
 * Sin dependencias de DOM para ejecutarse directamente con `node --test`.
 */

export type CampoConsultaTraza = 'puerto_id' | 'fibra_id'

export interface ConsultaTrazaLuz {
  campo: CampoConsultaTraza
  valor: string
}

/**
 * Elige el identificador de la traza: un puerto real (OLT, ODF, splitter…)
 * tiene prioridad; la fibra solo se usa como respaldo cuando no hay puerto.
 */
export function resolverConsultaTrazaLuz(
  puertoRealId: number | string | null | undefined,
  fibraRealId: number | string | null | undefined
): ConsultaTrazaLuz | null {
  const puerto = puertoRealId == null ? '' : String(puertoRealId).trim()
  if (puerto) return { campo: 'puerto_id', valor: puerto }
  const fibra = fibraRealId == null ? '' : String(fibraRealId).trim()
  if (fibra) return { campo: 'fibra_id', valor: fibra }
  return null
}

/**
 * La secuencia del backend es completa y ordenada: se usa tal cual cuando viene.
 * Los pasos locales solo son respaldo si la respuesta no trae pasos.
 */
export function normalizarPasosTraza(
  pasosBackend: readonly string[] | null | undefined,
  pasosLocales: readonly string[]
): string[] {
  if (Array.isArray(pasosBackend) && pasosBackend.length) {
    return Array.from(new Set(pasosBackend))
  }
  return [...pasosLocales]
}
