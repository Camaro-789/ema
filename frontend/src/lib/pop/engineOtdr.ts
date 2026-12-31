/**
 * engineOtdr.ts
 * Localizador OTDR para el Armario / POP (panel dinámico).
 *
 * El motor nativo v25 ya no arma el diálogo con DOM directo: resuelve los
 * cables del armario y delega la ventana en la isla React `PopOtdrModalIsland`
 * (ModalShell + Select shadcn) a través del puente de la aplicación.
 */
import { FTTHMapa } from '@/lib/map/mapa'
import { legacyContext } from '@/lib/legacy/registry'
import type { PopOtdrCable, PopOtdrPayload } from './otdrArmarioTypes'

export interface OtdrCableResumen {
  id: number
  nombre: string
  hilos: number
  tipo_nombre: string
}

export interface OtdrConnectionEndpointLike {
  type?: string
  eqId?: number | string
}

export interface OtdrConnectionLike {
  id?: number | string
  from?: OtdrConnectionEndpointLike | null
  to?: OtdrConnectionEndpointLike | null
}

export interface OtdrArmarioContext {
  armarioId: number | string
  cables: Array<{
    id?: number | string
    nombre?: string
    hilos?: number
    tipo_nombre?: string
  }>
  connections: OtdrConnectionLike[]
  currentCableId?: number | string | null
  toast?: (msg: string, kind?: string) => void
  cerrarArmarioNativo?: () => void
}

interface UiPuenteOtdr {
  openPopOtdr?: (payload: PopOtdrPayload) => void
}

export function triggerOtdrArmario(
  dir: string | null | undefined,
  connId?: number | string | null,
  cableId?: number | string | null,
  ctxOtdr?: OtdrArmarioContext
): void {
  const aid = ctxOtdr?.armarioId ?? 130
  const isLeft = dir === 'L' || dir === 'left'
  const dirNorm: PopOtdrPayload['dir'] = isLeft ? 'left' : 'right'
  const cables = ctxOtdr?.cables || []
  const connections = ctxOtdr?.connections || []

  const listaCables: PopOtdrCable[] = []
  if (Array.isArray(cables) && cables.length) {
    cables.forEach((c) => {
      listaCables.push({
        id: Number(c.id),
        nombre: c.nombre || `Cable #${String(c.id ?? '')}`,
        hilos: c.hilos || 0,
        tipo_nombre: c.tipo_nombre || 'Cable',
      })
    })
  }
  if (typeof FTTHMapa.obtenerCablesDeNodo === 'function') {
    const mapaCabs = FTTHMapa.obtenerCablesDeNodo(aid)
    if (Array.isArray(mapaCabs)) {
      mapaCabs.forEach((mc) => {
        if (!listaCables.some((c) => c.id === Number(mc.id))) {
          listaCables.push({
            id: Number(mc.id),
            nombre: mc.nombre || `Cable #${String(mc.id)}`,
            hilos: 0,
            tipo_nombre: 'Cable',
          })
        }
      })
    }
  }

  let preId: number | null = cableId ? Number(cableId) : null
  if (!preId && connId) {
    const conn = connections.find((x) => x.id === connId) || null
    if (conn) {
      const epCab = [conn.from, conn.to].find((ep) => ep && ep.type === 'CABLE')
      if (epCab && epCab.eqId) preId = Number(epCab.eqId)
    }
  }
  if (!preId && ctxOtdr?.currentCableId) {
    const parsedCur = Number(ctxOtdr.currentCableId)
    if (Number.isFinite(parsedCur) && parsedCur > 0) preId = parsedCur
  }
  if (!preId && listaCables.length) {
    preId = listaCables[0].id
  }

  if (!listaCables.length) {
    ctxOtdr?.toast?.('No hay cables de fibra registrados o conectados a este armario/POP.')
    return
  }

  const ui = legacyContext.services.ui as UiPuenteOtdr | undefined
  if (!ui || typeof ui.openPopOtdr !== 'function') {
    ctxOtdr?.toast?.('No se pudo abrir el localizador OTDR del armario.')
    return
  }

  ui.openPopOtdr({
    armarioId: aid,
    dir: dirNorm,
    cables: listaCables,
    initialCableId: preId,
    onSubmit: (cableIdOk: number, distancia: number) => {
      ctxOtdr?.cerrarArmarioNativo?.()
      if (typeof FTTHMapa.localizarEventoOTDR === 'function') {
        FTTHMapa.localizarEventoOTDR(cableIdOk, distancia, aid, dirNorm)
      }
    },
  })
}
