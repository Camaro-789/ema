/**
 * luzGlobal.ts
 * Gestor unificado de trazabilidad óptica, linterna y pulsos de luz.
 * Migrado desde `frontend/js/trazabilidad/ftth-luz-global.js` a TypeScript estricto.
 */
import { appEvents } from '@/lib/events/appEvents'
import { legacyContext } from '@/lib/legacy/registry'
import { FTTHMapa } from '@/lib/map/mapa'
import {
  crearEstadoLuzInicial,
  esCableIluminado,
  esEmpalmeIluminado,
  esFibraIluminada,
  esHiloIluminado,
  esPuertoIluminado,
  normalizarDireccionLuz,
  normalizarHilosIluminados,
  type LuzActivarInput,
  type LuzEstado,
  type LuzHiloRaw,
  type LuzPasoInput,
} from './luzGlobalPure'

interface UiTraceBridge {
  openTrace?: (datos: LuzEstado) => void
  closeTrace?: () => void
}

interface PopV25MessagePayload {
  dir?: string
  origin?: string
  color?: string
  potVal?: number | string | null
  cableIds?: Array<number | string>
  nodosIds?: Array<number | string>
  cableId?: number | string | null
  hiloNum?: number | string | null
  fibraId?: number | string | null
  litFibers?: Array<number | string>
  litPorts?: Array<number | string>
  connKeys?: string[]
  hilosIluminados?: LuzHiloRaw[]
  items?: LuzPasoInput[]
  commOn?: boolean
}

interface PopV25MessageData {
  source?: string
  type?: string
  payload?: PopV25MessagePayload
}

export interface LuzGlobalPublicApi {
  activar: (info: LuzActivarInput) => void
  apagar: () => void
  toggleComunicacion: () => boolean
  getEstado: () => LuzEstado
  mostrarVentanaTorch: (datos: LuzEstado) => void
  ocultarVentanaTorch: () => void
  isPuertoIluminado: (puertoId: number | string | null | undefined) => boolean
  isFibraIluminada: (fibraId: number | string | null | undefined) => boolean
  isHiloIluminado: (
    cableId: number | string | null | undefined,
    hiloNum: number | string | null | undefined
  ) => boolean
  isCableIluminado: (cableId: number | string | null | undefined) => boolean
  isEmpalmeIluminado: (empalmeId: number | string | null | undefined) => boolean
}

function getUiBridge(): UiTraceBridge | null {
  const ui = legacyContext.services.ui
  return ui && typeof ui === 'object' ? (ui as UiTraceBridge) : null
}

function crearFTTHLuzGlobal(): LuzGlobalPublicApi {
  const estado: LuzEstado = crearEstadoLuzInicial()
  let apagando = false

  function mostrarVentanaTorch(datos: LuzEstado): void {
    const islands = getUiBridge()
    if (islands && typeof islands.openTrace === 'function') {
      islands.openTrace(datos)
    }
  }

  function ocultarVentanaTorch(): void {
    const islands = getUiBridge()
    if (islands && typeof islands.closeTrace === 'function') {
      islands.closeTrace()
    }
  }

  function activar(info: LuzActivarInput): void {
    estado.activa = true
    estado.direccion = normalizarDireccionLuz(info.direccion, info.dir)
    estado.origen = info.origen || 'Fibra óptica'
    estado.color = info.color || '#22c55e'
    estado.potencia =
      info.potencia != null ? info.potencia : info.potVal != null ? info.potVal : null
    estado.items = info.items || []
    estado.cableIds = (info.cableIds || []).map(Number).filter(Number.isFinite)
    estado.nodosIds = (info.nodosIds || []).map(Number).filter(Number.isFinite)
    estado.connKeys = info.connKeys ? Array.from(info.connKeys) : []
    estado.litFibers = Array.isArray(info.litFibers) ? info.litFibers.map(Number) : []
    estado.litPorts = Array.isArray(info.litPorts) ? info.litPorts.map(Number) : []
    estado.cableId = info.cableId != null ? Number(info.cableId) : null
    estado.hiloNum = info.hiloNum != null ? Number(info.hiloNum) : null
    estado.fibraId = info.fibraId != null ? Number(info.fibraId) : null
    estado.hilosIluminados = normalizarHilosIluminados(info.hilosIluminados)
    estado.fuente = info.fuente || null

    mostrarVentanaTorch(estado)

    if (typeof FTTHMapa.iluminarTraza === 'function') {
      void FTTHMapa.iluminarTraza(estado.cableIds)
    }

    appEvents.emit('ftth:luz-actualizada', { ...estado })
  }

  function apagar(): void {
    // Evita recursión cuando closeTrace notifica de vuelta a apagar().
    if (apagando) return
    apagando = true
    try {
      estado.activa = false
      estado.direccion = null
      estado.origen = ''
      estado.potencia = null
      estado.items = []
      estado.cableIds = []
      estado.nodosIds = []
      estado.litFibers = []
      estado.litPorts = []
      estado.cableId = null
      estado.hiloNum = null
      estado.fibraId = null
      estado.hilosIluminados = []
      estado.fuente = null

      ocultarVentanaTorch()

      if (typeof FTTHMapa.limpiarTraza === 'function') {
        FTTHMapa.limpiarTraza()
      }

      appEvents.emit('ftth:luz-apagada')
    } finally {
      apagando = false
    }
  }

  function toggleComunicacion(): boolean {
    estado.commOn = !estado.commOn
    appEvents.emit('ftth:comunicacion-toggle', { commOn: estado.commOn })
    return estado.commOn
  }

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.origin !== window.location.origin) return
    const msg = (event.data || {}) as PopV25MessageData
    if (msg.source !== 'mapolt-pop-v25') return

    if (msg.type === 'torch-lock') {
      const p = msg.payload || {}
      activar({
        direccion: normalizarDireccionLuz(null, p.dir),
        origen: p.origin || 'Armario OLT / Equipo',
        color: p.color || '#f59e0b',
        potencia: p.potVal,
        cableIds: p.cableIds || [],
        nodosIds: p.nodosIds || [],
        cableId: p.cableId,
        hiloNum: p.hiloNum,
        fibraId: p.fibraId || null,
        litFibers: p.litFibers || [],
        litPorts: p.litPorts || [],
        connKeys: p.connKeys || [],
        hilosIluminados: p.hilosIluminados || [],
        fuente: 'armario',
        items: p.items || [],
      })
    } else if (msg.type === 'torch-unlock') {
      apagar()
    } else if (msg.type === 'comm-toggle') {
      estado.commOn = Boolean(msg.payload?.commOn)
      appEvents.emit('ftth:comunicacion-toggle', { commOn: estado.commOn })
    }
  })

  return {
    activar,
    apagar,
    toggleComunicacion,
    getEstado: () => ({ ...estado }),
    mostrarVentanaTorch,
    ocultarVentanaTorch,
    isPuertoIluminado: (puertoId) => esPuertoIluminado(estado, puertoId),
    isFibraIluminada: (fibraId) => esFibraIluminada(estado, fibraId),
    isHiloIluminado: (cableId, hiloNum) => esHiloIluminado(estado, cableId, hiloNum),
    isCableIluminado: (cableId) => esCableIluminado(estado, cableId),
    isEmpalmeIluminado: (empalmeId) => esEmpalmeIluminado(estado, empalmeId),
  }
}

export const FTTHLuzGlobal: LuzGlobalPublicApi = crearFTTHLuzGlobal()
