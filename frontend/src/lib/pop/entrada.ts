/**
 * entrada.ts
 * Punto de entrada para el POP Nativo.
 * Migrado desde `frontend/js/pop/entrada.js` a TypeScript estricto.
 */
import { legacyContext } from '@/lib/legacy/registry'
import type { PopPapelPublicApi } from '@/lib/popPapel/popPapel'
import { abrirArmarioNativo, cerrarArmarioNativo, registrarV25NativoEnContexto } from './v25Nativo'

export interface PopNativoApi {
  abrir: (
    contenedor: number | string,
    opciones?: Record<string, unknown>
  ) => Promise<{ contenedorId: number; revision: number } | void>
  cerrar: () => void
  aviso: (mensaje: string, tipo?: string) => void
}

function aviso(mensaje: string): void {
  console.warn('[pop]', mensaje)
}

async function abrir(
  contenedor: number | string,
  opciones: Record<string, unknown> = {}
): Promise<{ contenedorId: number; revision: number } | void> {
  const contenedorId = Number(contenedor)
  const cat = String(opciones.categoria || '').toLowerCase()
  if (cat === 'armario' || !opciones.categoria) {
    abrirArmarioNativo(contenedorId, opciones)
    return { contenedorId, revision: 1 }
  }
  const papel = legacyContext.modules.FTTHPopPapel as PopPapelPublicApi | undefined
  if (papel && typeof papel.abrir === 'function') {
    return papel.abrir(contenedorId, opciones)
  }
  return { contenedorId, revision: 1 }
}

function cerrar(): void {
  cerrarArmarioNativo()
}

export const POPNativo: PopNativoApi = { abrir, cerrar, aviso }

export function instalarPopNativo(): void {
  registrarV25NativoEnContexto()
  legacyContext.modules.POPNativo = POPNativo
  legacyContext.modules.abrirPopNativo = abrir

  const papel = legacyContext.modules.FTTHPopPapel as PopPapelPublicApi | undefined
  if (papel && typeof papel.abrir === 'function' && !papel.__nativoHooked) {
    const origAbrir = papel.abrir
    papel.abrir = function (id: number | string, opciones?: Record<string, unknown>) {
      const cat = String(opciones?.categoria || '').toLowerCase()
      if (cat === 'armario') {
        void abrir(id, opciones)
        return
      }
      origAbrir(id, opciones)
    }
    papel.__nativoHooked = true
  }
}
