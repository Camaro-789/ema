/**
 * flags.ts
 * Interruptores de integración POP v25 y escala del mapa.
 * Lee `GET /api/config/flags` una vez al arrancar y emite `ftth:flags` por appEvents.
 * Migrado desde `frontend/js/ftth-flags.js` a TypeScript estricto.
 */
import { appEvents } from '@/lib/events/appEvents'
import { legacyContext } from '@/lib/legacy/registry'

export interface FtthFlagsState {
  pop_v25_enabled: boolean
  pop_nativo_en_armario: boolean
  version_contrato_diagrama: number
  tiles_url: string
  tiles_enabled: boolean
  clustering_enabled: boolean
}

export interface FtthFlagsApi {
  activo: () => boolean
  recargar: () => Promise<void>
}

const POR_DEFECTO: FtthFlagsState = {
  pop_v25_enabled: true,
  pop_nativo_en_armario: true,
  version_contrato_diagrama: 1,
  tiles_url: '',
  tiles_enabled: false,
  clustering_enabled: false,
}

const flags: FtthFlagsState = {
  ...POR_DEFECTO,
  ...((legacyContext.modules.FTTH_FLAGS as Partial<FtthFlagsState> | undefined) || {}),
}

function marcarDocumento(): void {
  document.documentElement.dataset.popV25 = flags.pop_v25_enabled === false ? 'off' : 'on'
}

function aplicar(datos: unknown): void {
  if (!datos || typeof datos !== 'object') return
  const rec = datos as Record<string, unknown>
  if (typeof rec.pop_v25_enabled === 'boolean') flags.pop_v25_enabled = rec.pop_v25_enabled
  if (typeof rec.pop_nativo_en_armario === 'boolean') {
    flags.pop_nativo_en_armario = rec.pop_nativo_en_armario
  }
  if (typeof rec.version_contrato_diagrama === 'number') {
    flags.version_contrato_diagrama = rec.version_contrato_diagrama
  }
  if (typeof rec.tiles_url === 'string') flags.tiles_url = rec.tiles_url
  if (typeof rec.tiles_enabled === 'boolean') flags.tiles_enabled = rec.tiles_enabled
  if (typeof rec.clustering_enabled === 'boolean') {
    flags.clustering_enabled = rec.clustering_enabled
  }
  marcarDocumento()
  appEvents.emit('ftth:flags', flags)
}

async function cargar(): Promise<void> {
  try {
    const respuesta = await fetch(`${window.location.origin}/api/config/flags`, {
      cache: 'no-store',
    })
    if (respuesta.ok) aplicar(await respuesta.json())
  } catch {
    // Sin backend o sin red: se queda con el valor por defecto (encendido).
  }
  marcarDocumento()
}

export const FTTH_FLAGS: FtthFlagsState = flags

export const FTTHFlags: FtthFlagsApi = {
  activo: () => flags.pop_v25_enabled !== false,
  recargar: cargar,
}

let flagsIniciados = false
export function instalarFlags(): void {
  if (flagsIniciados) return
  flagsIniciados = true
  legacyContext.modules.FTTH_FLAGS = flags
  legacyContext.modules.FTTHFlags = FTTHFlags
  marcarDocumento()
  void cargar()
}
