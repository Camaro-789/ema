/**
 * mapOltAdapter.ts
 * Adaptador MapOLT Nativo para el motor de Armario (POP v25):
 * transformación de DTOs del servidor (`applyMapOltData`), reconstrucción de trazas,
 * serialización de conexiones (`listaDeConexiones`), persistencia del lienzo y
 * botón/flujo de guardado (`pedirGuardado`, `ensureSaveButton`, `openCableModal`).
 */
import {
  construirIndicesPuertosFibras,
  deviceType,
  etiquetaUiDePuerto,
  normalizarTextoPuerto as normalizar,
  resolverFibraDe,
  resolverPuertoId,
  type DeviceDtoLike,
  type FiberDtoLike,
  type PortDtoLike,
} from '../engineAdapterPure'
import { domEl, v25eFijarBoton, v25eOpcion } from '../engineDom'
import { portInfo, type OltSlotDef } from '../enginePure'
import type { DynCableLike, DynState } from './dynView'
import type { OpticalConnection, OpticalDomain, OpticalEndpoint } from './opticalModel'
import type { RackCabinetLike, RackEquipmentLike } from './rackView'
import type { EditSessionRecord, LiveTraceRecord } from './traceSession'

export interface MapOltFiberDto extends FiberDtoLike {
  cable_id?: number | string
  cable?: string
  global?: number
  hilo_global_no?: number
  fibra_id?: number
  id?: number
  extremo?: string | null
  etiquetas?: string[]
  etiqueta?: string
  etiquetas_colores?: Record<string, string>
  cable_tipo?: {
    nombre?: string
    etiquetas?: string[]
    etiqueta?: string
    etiquetas_colores?: Record<string, string>
    fibrasLoose?: number
    propiedades?: {
      fibrasLoose?: number
      fibras_por_tubo?: number
    }
  }
}

export interface MapOltDeviceDto extends DeviceDtoLike {
  id: number | string
  tipo_id?: number | string | null
  serie?: string
  division?: string
  puertos_out?: number
  etiquetas?: string[]
  etiqueta?: string
  nota?: string
  estado?: string
  atenuacion_db?: number | null
  propiedades_tipo?: Record<string, unknown>
  propiedades?: Record<string, unknown>
}

export interface MapOltEmpalmeDto {
  id?: number | string
  puerto_origen_id?: number | string | null
  puerto_id?: number | string | null
  fibra_a_id?: number | string | null
  fibra_b_id?: number | string | null
  propiedades?: {
    puerto_origen_id?: number | string | null
    fromFace?: string | null
    toFace?: string | null
    desde_fibra?: boolean
    isOrigin?: boolean
    signal?: OpticalDomain | null
  }
}

export interface MapOltPayloadData {
  armario_id?: number | string
  armario_nombre?: string
  nodo?: {
    nombre?: string
    u?: number
    propiedades_instancia?: {
      diagrama_lienzo?: LienzoPayload | null
    }
  }
  diagrama_lienzo?: LienzoPayload | null
  catalogTypes?: Record<string, Array<{ id?: number | string; propiedades?: Record<string, unknown> }>>
  catalogos?: Record<string, { id?: number | string; propiedades?: Record<string, unknown> }>
  etiquetas_catalogo?: Array<{ nombre?: string; color?: string }>
  dispositivos?: MapOltDeviceDto[]
  puertos?: PortDtoLike[]
  hilos?: MapOltFiberDto[]
  empalmes?: MapOltEmpalmeDto[]
  cables_divisibles?: Array<{
    cable_id?: number | string
    id?: number | string
    nombre?: string
    hilos?: number
    fibras?: unknown[]
    accion?: string
    extremo?: string
  }>
}

export interface LienzoPayload {
  vista?: string
  layout?: Record<string, { x: number; y: number }>
  waypoints?: Record<string, unknown>
  bandejas?: string[]
  scale?: number
  guardado?: string
}

export interface MapOltAdapterDeps {
  getById: (id: string) => HTMLElement | null
  post: (type: string, payload?: Record<string, unknown>, requestId?: string) => void
  getCurrentArmarioId: () => string | null
  getRawMapOltData: () => MapOltPayloadData | null
  setRawMapOltData: (d: MapOltPayloadData) => void
  setCatalogTypes: (cats: Record<string, unknown[]>) => void
  syncAddModal?: () => void
  setCatalogoEtiquetas: (list: Array<{ nombre?: string; color?: string }>) => void
  getMapaColoresEtiquetas: () => Map<string, string>
  invalidateArmarioCache: (aid: string) => void
  cargarDatosNodo?: (aid: number | string) => Promise<MapOltPayloadData>
  getCabinets: () => RackCabinetLike[]
  setCabinets: (next: RackCabinetLike[]) => void
  getCurrentCabId: () => string
  setCurrentCabId: (id: string) => void
  getCables: () => DynCableLike[]
  setCables: (next: DynCableLike[]) => void
  getCurrentCableId: () => string | number | null
  setCurrentCableId: (id: string | number | null) => void
  getEquipmentData: () => RackEquipmentLike[]
  setEquipmentData: (next: RackEquipmentLike[]) => void
  getConnections: () => OpticalConnection[]
  setConnections: (next: OpticalConnection[]) => void
  getConnSeq: () => number
  setConnSeq: (n: number) => void
  getTraces: () => LiveTraceRecord[]
  setTraceSeq: (n: number) => void
  getSession: () => EditSessionRecord | null
  getMatrixOpenPanels: () => Set<string>
  clearEpMap: () => void
  getDyn: () => DynState
  eqById: (id: string | number) => RackEquipmentLike | undefined
  cableById: (id: string | number) => DynCableLike | undefined
  cableUsedCount: (k: DynCableLike) => number
  cabNameOf: (id: string) => string
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: Record<string, unknown>
  ) => OpticalEndpoint
  hiloEp: (k: { id: string | number; nombre: string; hilos: number }, idx: number) => OpticalEndpoint
  chainOf: (ep: OpticalEndpoint) => Set<string>
  removeConnection: (id: number) => void
  loadWaypoints: () => void
  loadDynLayout: () => void
  saveDynLayout: () => void
  saveWaypoints: () => void
  saveBandejas: () => void
  saveDynView: () => void
  restaurarEstadoArmario: () => void
  guardarEstadoArmario: () => void
  openDynModal: (node: Node) => HTMLElement
  closeDynModal: () => void
  askConfirm: (
    title: string,
    msg: string | Node | Array<string | Node>,
    okLabel: string,
    onOk: () => void
  ) => void
  switchView: (v: string) => void
  redraw: () => void
  updateUI: () => void
  toast: (msg: string, kind?: string) => void
}

export interface MapOltAdapterController {
  puertoIdDe: (ep: OpticalEndpoint) => number | string | null
  fibraDe: (ep: { type: string; eqId: string | number; port: string | number }) => ReturnType<typeof resolverFibraDe>
  applyMapOltData: (data: MapOltPayloadData) => void
  publicarLienzoSiCambio: (retardo?: number) => void
  listaDeConexiones: () => Array<Record<string, unknown>>
  sendAllConnections: (requestId?: string) => void
  triggerAutoSave: () => void
  handleSaveResult: (requestId: string | undefined, resultado: { ok?: boolean; guardadas?: number; error?: string }) => void
  terminarGuardado: (resultado: { ok?: boolean; guardadas?: number; error?: string }, manual: boolean) => void
  isManualSaveRequest: (requestId?: string) => boolean
  pedirGuardado: (btn: HTMLElement | null) => void
  ensureSaveButton: () => void
  notifyEquipment: (payload: Record<string, unknown>) => void
  deleteEquipmentBackend: (id: string | number) => void
  deleteCableBackend: (id: string | number) => void
  openMapOltCableModal: () => Promise<void>
}

export function createMapOltAdapterController(deps: MapOltAdapterDeps): MapOltAdapterController {
  const $ = deps.getById
  let puertosPorEquipo = new Map<number, PortDtoLike[]>()
  let fibrasPorCable: ReturnType<typeof construirIndicesPuertosFibras>['fibrasPorCable'] = new Map()
  let etiquetasPorEquipo = new Map<number, Map<string, number>>()
  let tiposPorId = new Map<number, { id?: number | string; propiedades?: Record<string, unknown> }>()

  let temporizadorLienzo: ReturnType<typeof setTimeout> | null = null
  let firmaLienzo = ''
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null
  let guardadoPendiente: {
    requestId: string
    btn: HTMLElement | null
    timer: ReturnType<typeof setTimeout>
  } | null = null

  const construirIndices = (ports: PortDtoLike[], fibers: FiberDtoLike[]) => {
    const res = construirIndicesPuertosFibras(ports, fibers)
    puertosPorEquipo = res.puertosPorEquipo
    fibrasPorCable = res.fibrasPorCable
  }

  const puertoIdDe = (ep: OpticalEndpoint): number | string | null => {
    const eq = deps.eqById(ep.eqId)
    const props = eq && eq.propiedades && typeof eq.propiedades === 'object' ? (eq.propiedades as Record<string, unknown>) : null
    return resolverPuertoId(ep, puertosPorEquipo, etiquetasPorEquipo, props)
  }

  const fibraDe = (ep: {
    type: string
    eqId: string | number
    port: string | number
  }): ReturnType<typeof resolverFibraDe> => resolverFibraDe(ep, fibrasPorCable)

  const enriquecer = (ep: OpticalEndpoint | null | undefined): Record<string, unknown> => {
    if (!ep) return {}
    const extra = ep.extra || (ep.extra = {})
    if (String(ep.type || '').toUpperCase() === 'CABLE') {
      if (!extra.mapoltFibraId) {
        const fibra = fibraDe(ep)
        if (fibra) {
          extra.mapoltFibraId = fibra.fibraId
          extra.mapoltExtremo = fibra.extremo
        }
      }
    } else if (!extra.mapoltPortId) {
      const puertoId = puertoIdDe(ep)
      if (puertoId) extra.mapoltPortId = puertoId
    }
    return extra
  }

  const extremoParaGuardar = (ep: OpticalEndpoint | null | undefined): Record<string, unknown> => {
    if (!ep) return {}
    const extra = enriquecer(ep)
    const resto: Record<string, unknown> = {}
    Object.keys(extra).forEach((k) => {
      if (k !== 'mapoltPort') resto[k] = extra[k]
    })
    return {
      ...resto,
      eqId: Number(ep.eqId),
      type: String(ep.type || '').toUpperCase(),
      port: ep.port,
      face: ep.face == null ? null : ep.face,
    }
  }

  const reconstruirTrazas = (): void => {
    if (deps.getSession()) return
    const traces = deps.getTraces()
    traces.length = 0
    deps.setTraceSeq(0)
    const usadas = new Set<number>()
    const connections = deps.getConnections()

    connections.forEach((conexion) => {
      if (!conexion.origin || usadas.has(conexion.id)) return
      const alcanzables = deps.chainOf(conexion.from)
      const ids = connections
        .filter((c) => alcanzables.has(c.from.key) || alcanzables.has(c.to.key))
        .map((c) => c.id)
        .sort((a, b) => a - b)
      if (!ids.length) return
      ids.forEach((id) => usadas.add(id))
      const info = portInfo(conexion.from)
      traces.push({
        id: traces.length + 1,
        origin: conexion.from,
        domain: info.domain || conexion.signal || null,
        copper: info.media === 'cobre',
        connIds: ids,
        ext: {},
        status: 'closed',
        created: new Date(),
        updated: new Date(),
      })
    })
    deps.setTraceSeq(traces.length)
  }

  const lienzoActual = (): LienzoPayload => {
    const dyn = deps.getDyn()
    return {
      vista: 'v25',
      layout: dyn.layout || {},
      waypoints: dyn.waypoints || {},
      bandejas: dyn.bandejasCerradas ? Array.from(dyn.bandejasCerradas) : [],
      scale: dyn.scale || 1,
      guardado: new Date().toISOString(),
    }
  }

  const aplicarLienzoServidor = (lienzo: LienzoPayload | null | undefined): boolean => {
    if (!lienzo || typeof lienzo !== 'object') return false
    if (lienzo.vista && lienzo.vista !== 'v25') return false
    const dyn = deps.getDyn()
    let aplicado = false
    if (lienzo.layout && Object.keys(lienzo.layout).length && Object.keys(dyn.layout || {}).length === 0) {
      dyn.layout = JSON.parse(JSON.stringify(lienzo.layout)) as Record<string, { x: number; y: number }>
      dyn.hasSavedLayout = true
      aplicado = true
    }
    if (
      lienzo.waypoints &&
      Object.keys(lienzo.waypoints).length &&
      Object.keys(dyn.waypoints || {}).length === 0
    ) {
      dyn.waypoints = JSON.parse(JSON.stringify(lienzo.waypoints)) as DynState['waypoints']
      aplicado = true
    }
    if (Array.isArray(lienzo.bandejas) && lienzo.bandejas.length && !dyn.bandejasCerradas.size) {
      dyn.bandejasCerradas = new Set(lienzo.bandejas)
      deps.saveBandejas()
      aplicado = true
    }
    const escala = Number(lienzo.scale)
    if (escala) dyn.scale = Math.min(2.5, Math.max(0.25, escala))
    if (aplicado) {
      deps.saveDynLayout()
      deps.saveWaypoints()
      deps.saveDynView()
      deps.guardarEstadoArmario()
    }
    return aplicado
  }

  const publicarLienzoSiCambio = (retardo?: number): void => {
    const lienzo = lienzoActual()
    const firma = JSON.stringify({
      l: lienzo.layout,
      w: lienzo.waypoints,
      s: lienzo.scale,
      b: lienzo.bandejas,
    })
    if (firma === firmaLienzo) return
    if (temporizadorLienzo) clearTimeout(temporizadorLienzo)
    temporizadorLienzo = setTimeout(() => {
      const actual = lienzoActual()
      firmaLienzo = JSON.stringify({
        l: actual.layout,
        w: actual.waypoints,
        s: actual.scale,
        b: actual.bandejas,
      })
      deps.post('save-lienzo', { lienzo: actual })
    }, retardo || 900)
  }

  const listaDeConexiones = (): Array<Record<string, unknown>> =>
    deps.getConnections().map((c) => {
      const from = extremoParaGuardar(c.from)
      const to = extremoParaGuardar(c.to)
      if (from.type === 'ODF' && to.type === 'CABLE') from.face = 'B'
      if (to.type === 'ODF' && from.type === 'CABLE') to.face = 'B'
      return {
        id: c.id,
        from,
        to,
        fromType: c.from.type,
        toType: c.to.type,
        fromFace: from.face,
        toFace: to.face,
        fromPort: c.from.port,
        toPort: c.to.port,
        fromEqId: c.from.eqId,
        toEqId: c.to.eqId,
        origin: Boolean(c.origin),
        signal: c.signal || null,
      }
    })

  const sendAllConnections = (requestId?: string): void => {
    const reqId = requestId || `auto-${Date.now()}`
    deps.post('sync-connections', { conexiones: listaDeConexiones(), lienzo: lienzoActual() }, reqId)
  }

  const triggerAutoSave = (): void => {
    if (saveDebounceTimer) clearTimeout(saveDebounceTimer)
    saveDebounceTimer = setTimeout(() => {
      sendAllConnections()
    }, 350)
  }

  const terminarGuardado = (
    resultado: { ok?: boolean; guardadas?: number; error?: string },
    manual: boolean
  ): void => {
    const pendiente = guardadoPendiente
    const ok = Boolean(resultado && resultado.ok)
    if (manual) {
      guardadoPendiente = null
      if (pendiente && pendiente.timer) clearTimeout(pendiente.timer)
    }
    const btn = document.getElementById('btnGuardarMapOlt')
    if (btn instanceof HTMLButtonElement) {
      btn.disabled = false
      v25eFijarBoton(btn, ok ? '✓' : '✗', ok ? 'GUARDADO' : 'NO GUARDADO')
      btn.style.background = ok ? '#059669' : '#dc2626'
      setTimeout(() => {
        v25eFijarBoton(btn, '💾', 'GUARDAR')
        btn.style.background = '#16a34a'
      }, 2600)
    }
    if (manual) {
      if (ok) {
        deps.toast(`✓ ${Number(resultado.guardadas) || 0} conexión(es) guardadas en Map OLT.`)
      } else {
        deps.toast(resultado?.error || 'No se pudo guardar en Map OLT.', 'err')
      }
    }
  }

  const isManualSaveRequest = (requestId?: string): boolean =>
    Boolean(guardadoPendiente && requestId && requestId === guardadoPendiente.requestId)

  const handleSaveResult = (
    requestId: string | undefined,
    resultado: { ok?: boolean; guardadas?: number; error?: string }
  ): void => {
    terminarGuardado(resultado, isManualSaveRequest(requestId))
  }

  const pedirGuardado = (btn: HTMLElement | null): void => {
    if (guardadoPendiente && guardadoPendiente.timer) clearTimeout(guardadoPendiente.timer)
    if (btn instanceof HTMLButtonElement) {
      btn.disabled = true
      v25eFijarBoton(btn, '⏳', 'Guardando...')
      btn.style.background = '#ca8a04'
    }
    const requestId = `save-${Date.now()}-${Math.random().toString(16).slice(2)}`
    guardadoPendiente = {
      requestId,
      btn: btn || document.getElementById('btnGuardarMapOlt'),
      timer: setTimeout(
        () => terminarGuardado({ ok: false, error: 'Map OLT no respondió al guardado.' }, true),
        15000
      ),
    }
    sendAllConnections(requestId)
  }

  const ensureSaveButton = (): void => {
    if (document.getElementById('btnGuardarMapOlt')) return
    const topBar = document.querySelector('.top')
    if (!topBar) return

    const btn = document.createElement('button')
    btn.id = 'btnGuardarMapOlt'
    btn.className = 'btn dark'
    btn.style.cssText =
      'background:#16a34a;border:1px solid #15803d;color:#fff;font-weight:700;display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin:7px 10px;padding:6px 14px;letter-spacing:0.04em;'
    v25eFijarBoton(btn, '💾', 'GUARDAR')
    btn.title = 'Guarda todas las conexiones y trazabilidad de este armario en Map OLT'
    btn.onclick = () => pedirGuardado(btn)

    const btnAddEq = topBar.querySelector('.btn.dark')
    if (btnAddEq) topBar.insertBefore(btn, btnAddEq)
    else topBar.appendChild(btn)
  }

  const applyMapOltData = (data: MapOltPayloadData): void => {
    deps.setRawMapOltData(data)
    if (data.catalogTypes) {
      deps.setCatalogTypes(data.catalogTypes)
      try {
        deps.syncAddModal?.()
      } catch {
        // ignore
      }
    }
    if (Array.isArray(data.etiquetas_catalogo)) {
      deps.setCatalogoEtiquetas(data.etiquetas_catalogo)
      const mapa = deps.getMapaColoresEtiquetas()
      data.etiquetas_catalogo.forEach((it) => {
        if (it && it.nombre && it.color) {
          mapa.set(String(it.nombre).trim().toLowerCase(), it.color)
        }
      })
    }

    const devices = Array.isArray(data.dispositivos) ? data.dispositivos : []
    const ports = Array.isArray(data.puertos) ? data.puertos : []
    const fibers = Array.isArray(data.hilos) ? data.hilos : []
    const byDevice = new Map<number, MapOltDeviceDto>()
    devices.forEach((device) => byDevice.set(Number(device.id), device))

    tiposPorId = new Map()
    Object.values(data.catalogTypes || {}).forEach((lista) => {
      ;(Array.isArray(lista) ? lista : []).forEach((t) => {
        if (t && t.id) tiposPorId.set(Number(t.id), t)
      })
    })
    Object.values(data.catalogos || {}).forEach((t) => {
      if (t && t.id) tiposPorId.set(Number(t.id), t)
    })

    const propsDe = (device: MapOltDeviceDto | undefined): Record<string, unknown> => {
      const tipo = tiposPorId.get(Number(device?.tipo_id))
      const pt = (tipo?.propiedades || device?.propiedades_tipo || {}) as Record<string, unknown>
      const pi = (device?.propiedades || {}) as Record<string, unknown>
      return Object.assign({}, pt, pi)
    }

    deps.setCabinets([
      {
        id: 'mapolt',
        nombre: data.armario_nombre || data.nodo?.nombre || 'Armario #61',
        tipo: 'Rack de piso 19"',
        u: Number(data.nodo?.u || 12),
      },
    ])
    deps.setCurrentCabId('mapolt')

    type CableAcc = DynCableLike & {
      mapolt: boolean
      etiquetas_colores: Record<string, string>
      fibras: MapOltFiberDto[]
    }
    const cableMap = new Map<number, CableAcc>()
    fibers.forEach((fiber) => {
      const id = Number(fiber.cable_id)
      if (!id) return
      if (!cableMap.has(id)) {
        const tagsC = fiber.cable_tipo?.etiquetas || fiber.etiquetas || []
        const tagC =
          fiber.cable_tipo?.etiqueta ||
          fiber.etiqueta ||
          (Array.isArray(tagsC) && tagsC[0]) ||
          ''
        const tagsCol = fiber.cable_tipo?.etiquetas_colores || fiber.etiquetas_colores || {}
        cableMap.set(id, {
          id,
          nombre: fiber.cable || `Cable #${id}`,
          hilos: 0,
          cabId: 'mapolt',
          sub: fiber.cable_tipo?.nombre || '',
          etiquetas: Array.isArray(tagsC) ? [...tagsC] : tagsC ? [String(tagsC)] : [],
          etiqueta: String(tagC),
          etiquetas_colores: tagsCol,
          cable_tipo: fiber.cable_tipo,
          mapolt: true,
          fibras: [],
        })
      }
      const cable = cableMap.get(id)!
      cable.hilos += 1
      cable.fibras.push(fiber)
    })
    deps.setCables(Array.from(cableMap.values()))

    const eqList: RackEquipmentLike[] = devices.map((device, index) => {
      const type = deviceType(device)
      const props = propsDe(device)
      const suyos = ports.filter((port) => Number(port.dispositivo_id) === Number(device.id))
      const outputCount = suyos.filter((port) => String(port.direccion).toUpperCase() === 'OUT').length
      const division = String(device.division || props.relacion_division || props.division || '')
      const ratio = Number(division.split('x')[1]) || outputCount || 8
      const nPuertos = Number(device.puertos_out) || Number(props.puertos) || outputCount || 0
      const bandejas = Number(props.bandejas) || 0
      const porBandeja = Number(props.puertos_bandeja) || 0
      const devProps = (device.propiedades || {}) as Record<string, unknown>

      const rawEtiquetas: string[] = Array.isArray(device.etiquetas)
        ? device.etiquetas
        : Array.isArray(devProps.etiquetas)
          ? (devProps.etiquetas as string[])
          : Array.isArray(props.etiquetas)
            ? (props.etiquetas as string[])
            : device.etiqueta
              ? [device.etiqueta]
              : devProps.etiqueta
                ? [String(devProps.etiqueta)]
                : []
      const rawEtiqueta = String(
        device.etiqueta ||
          devProps.etiqueta ||
          props.etiqueta ||
          (rawEtiquetas.length ? rawEtiquetas[0] : '') ||
          device.nota ||
          ''
      )

      const slotsDetalle = Array.isArray(props.slots_detalle)
        ? (props.slots_detalle as OltSlotDef[])
        : null

      return {
        id: Number(device.id),
        tipo: type,
        nombre: device.serie || `${type} #${String(device.id)}`,
        tamano: Number(props.tamano || (type === 'OLT' ? 2 : 1)),
        cabId: 'mapolt',
        faceBExpanded: type === 'ODF',
        etiqueta: rawEtiqueta,
        etiquetas: rawEtiquetas,
        propiedades: { ...props, ...devProps } as RackEquipmentLike['propiedades'],
        estado: device.estado || 'Implementado',
        clase: String(props.clase || '').toUpperCase() === 'AC' || props.cliente === true ? 'AC' : 'AF',
        ratio,
        puertos: type === 'ODF' ? nPuertos || 12 : nPuertos,
        bandejas,
        puertosBandeja: porBandeja,
        marca: String(props.marca || ''),
        modelo: String(props.modelo || ''),
        formato: String(props.formato || (type === 'OLT' && Number(props.tamano) > 1 ? 'modular' : 'compacto')),
        slots: Number(props.slots) || (slotsDetalle ? slotsDetalle.length : 1),
        slots_detalle: slotsDetalle,
        mgmt: props.puerto_mgmt !== undefined ? Boolean(props.puerto_mgmt) : true,
        console: props.puerto_console !== undefined ? Boolean(props.puerto_console) : true,
        pon: Number(props.puertos_pon) || Number(props.cantidad_puertos_pon) || (type === 'OLT' ? 8 : 0),
        sfp:
          props.puertos_sfp !== undefined
            ? Number(props.puertos_sfp)
            : type === 'OLT'
              ? props.uplink_sfp !== undefined
                ? Number(props.uplink_sfp)
                : 2
              : 0,
        rj45:
          props.puertos_rj45_datos !== undefined
            ? Number(props.puertos_rj45_datos)
            : type === 'OLT'
              ? props.uplink_rj45 !== undefined
                ? Number(props.uplink_rj45)
                : 1
              : 0,
        loss: device.atenuacion_db == null ? null : Number(device.atenuacion_db),
        mapolt: true,
        mapoltTipoId: device.tipo_id || null,
        index,
      }
    })
    deps.setEquipmentData(eqList)

    deps.clearEpMap()
    etiquetasPorEquipo = new Map()
    construirIndices(ports, fibers)

    const endpointForPort = new Map<number, OpticalEndpoint>()
    const endpointForPortCara = new Map<number, { A: OpticalEndpoint; B: OpticalEndpoint }>()

    ports.forEach((port) => {
      const device = byDevice.get(Number(port.dispositivo_id))
      if (!device) return
      const type = deviceType(device)
      const listaEquipo = puertosPorEquipo.get(Number(device.id)) || []
      const indice = listaEquipo.indexOf(port) + 1
      const etiqueta = etiquetaUiDePuerto(device, port, indice || listaEquipo.length + 1, propsDe(device))
      if (!etiquetasPorEquipo.has(Number(device.id))) {
        etiquetasPorEquipo.set(Number(device.id), new Map())
      }
      etiquetasPorEquipo.get(Number(device.id))!.set(normalizar(etiqueta), Number(port.id))
      const extra = { mapoltPortId: Number(port.id), mapoltPort: port }

      if (type === 'ODF') {
        const epA = deps.mkEp(Number(device.id), 'ODF', etiqueta, 'A', extra)
        const epB = deps.mkEp(Number(device.id), 'ODF', etiqueta, 'B', extra)
        endpointForPortCara.set(Number(port.id), { A: epA, B: epB })
        endpointForPort.set(Number(port.id), epA)
      } else {
        const ep = deps.mkEp(Number(device.id), type, etiqueta, null, extra)
        endpointForPort.set(Number(port.id), ep)
      }
    })

    const puertoDe = (
      puertoId: number | string,
      cara?: string | null,
      forzarB = false
    ): OpticalEndpoint | undefined => {
      const caras = endpointForPortCara.get(Number(puertoId))
      if (!caras) return endpointForPort.get(Number(puertoId))
      return forzarB || String(cara || '').toUpperCase() === 'B' ? caras.B : caras.A
    }

    const endpointForFiber = new Map<number, OpticalEndpoint>()
    fibers.forEach((fiber) => {
      const cable = cableMap.get(Number(fiber.cable_id))
      if (!cable) return
      const index = Number(fiber.global || fiber.hilo_global_no || cable.fibras.indexOf(fiber) + 1)
      const endpoint = deps.hiloEp({ id: cable.id, nombre: cable.nombre, hilos: cable.hilos }, index - 1)
      endpoint.extra.mapoltFibraId = Number(fiber.fibra_id)
      endpoint.extra.mapoltExtremo = fiber.extremo || null
      endpointForFiber.set(Number(fiber.fibra_id), endpoint)
    })

    const nextConns: OpticalConnection[] = []
    let seq = 0
    ;(data.empalmes || []).forEach((empalme) => {
      const props = empalme.propiedades || {}
      let from: OpticalEndpoint | undefined
      let to: OpticalEndpoint | undefined
      const pOrigen =
        empalme.puerto_origen_id ||
        props.puerto_origen_id ||
        (Number(empalme.fibra_a_id) < 0 ? -Number(empalme.fibra_a_id) : null)
      if (pOrigen && empalme.puerto_id) {
        from = puertoDe(pOrigen, props.fromFace || 'A')
        to = puertoDe(empalme.puerto_id, props.toFace || 'A')
      } else if (empalme.puerto_id) {
        const fibra = endpointForFiber.get(Number(empalme.fibra_a_id))
        const puerto = puertoDe(empalme.puerto_id, null, true)
        const desdeFibra = props.desde_fibra !== false
        from = desdeFibra ? fibra : puerto
        to = desdeFibra ? puerto : fibra
      } else {
        from = endpointForFiber.get(Number(empalme.fibra_a_id))
        to = endpointForFiber.get(Number(empalme.fibra_b_id))
      }
      if (!from || !to) return
      const cid = Number(empalme.id) || ++seq
      nextConns.push({
        id: cid,
        from,
        to,
        origin: Boolean(props.isOrigin),
        signal: props.signal || null,
      })
      seq = Math.max(seq, cid)
    })

    deps.setConnections(nextConns)
    deps.setConnSeq(seq)

    reconstruirTrazas()
    const dyn = deps.getDyn()
    dyn._wpFor = null
    dyn._layFor = null
    dyn._bdFor = null
    deps.loadWaypoints()
    deps.loadDynLayout()
    deps.restaurarEstadoArmario()

    const propsNodo = data.nodo?.propiedades_instancia || {}
    aplicarLienzoServidor(propsNodo.diagrama_lienzo || data.diagrama_lienzo || null)

    deps.updateUI()
    setTimeout(() => deps.switchView('dyn'), 40)
    setTimeout(() => deps.redraw(), 90)
    ensureSaveButton()
  }

  const notifyEquipment = (payload: Record<string, unknown>): void => {
    deps.post('equipment-add', payload)
  }

  const deleteEquipmentBackend = (id: string | number): void => {
    if (deps.getSession()) {
      deps.toast('Finaliza la trazabilidad en curso antes de eliminar equipos.', 'err')
      return
    }
    const eq = deps.getEquipmentData().find((e) => String(e.id) === String(id))
    if (!eq) return
    const conns = deps.getConnections()
    const n = conns.filter(
      (c) => String(c.from.eqId) === String(eq.id) || String(c.to.eqId) === String(eq.id)
    ).length
    const confirmMsg =
      n > 0
        ? [
            '¿Eliminar ',
            domEl('b', { text: eq.nombre }),
            '?',
            domEl('br'),
            domEl('small', {
              style: 'color:#d97706;font-size:11px;',
              text: `Se desconectará(n) automáticamente su(s) ${n} conexión(es) activa(s).`,
            }),
          ]
        : ['¿Eliminar ', domEl('b', { text: eq.nombre }), ` de ${deps.cabNameOf(eq.cabId)}?`]

    deps.askConfirm('Eliminar equipo', confirmMsg, 'ELIMINAR', () => {
      const toRemove = deps
        .getConnections()
        .filter((c) => String(c.from.eqId) === String(eq.id) || String(c.to.eqId) === String(eq.id))
      toRemove.forEach((c) => deps.removeConnection(c.id))
      deps.setEquipmentData(deps.getEquipmentData().filter((e) => String(e.id) !== String(eq.id)))
      delete deps.getDyn().layout[String(eq.id)]
      deps.getMatrixOpenPanels().delete(String(eq.id))
      deps.updateUI()
      triggerAutoSave()
      deps.post('equipment-delete', { dispositivo_id: Number(eq.id), conexiones: listaDeConexiones() })
      deps.toast(`Equipo "${eq.nombre}" eliminado.`)
    })
  }

  const deleteCableBackend = (id: string | number): void => {
    const k = deps.cableById(id)
    if (!k) return
    const n = deps.cableUsedCount(k)
    const confirmMsg =
      n > 0
        ? [
            '¿Quitar ',
            domEl('b', { text: k.nombre }),
            ` (${k.hilos} hilos) de este armario?`,
            domEl('br'),
            domEl('small', {
              style: 'color:#d97706;font-size:11px;',
              text: `Se desconectará(n) automáticamente su(s) ${n} hilo(s) conectado(s).`,
            }),
          ]
        : [
            '¿Quitar ',
            domEl('b', { text: k.nombre }),
            ` (${k.hilos} hilos) de este armario? El cable sigue existiendo en el mapa; solo se suelta de este nodo.`,
          ]

    deps.askConfirm('Quitar cable del armario', confirmMsg, 'QUITAR', () => {
      const toRemove = deps
        .getConnections()
        .filter((c) => String(c.from.eqId) === String(k.id) || String(c.to.eqId) === String(k.id))
      toRemove.forEach((c) => deps.removeConnection(c.id))
      const next = deps.getCables().filter((x) => x.id !== id)
      deps.setCables(next)
      if (deps.getCurrentCableId() === id) deps.setCurrentCableId(next[0] ? next[0].id : null)
      deps.updateUI()
      triggerAutoSave()
      deps.post('cable-delete', { cable_id: Number(k.id), conexiones: listaDeConexiones() })
      deps.toast(`Cable "${k.nombre}" quitado del armario.`)
    })
  }

  const openMapOltCableModal = async (): Promise<void> => {
    const idsEnDiagrama = new Set(deps.getCables().map((c) => Number(c.id)))
    const raw = deps.getRawMapOltData()
    const armarioId = Number(deps.getCurrentArmarioId() || raw?.armario_id || 130)
    interface CableChoice {
      id: number
      nombre: string
      hilos: number
      accion?: string
      extremo?: string
      libre_a?: boolean
      libre_b?: boolean
    }
    const porId = new Map<number, CableChoice>()

    if (raw && Array.isArray(raw.cables_divisibles)) {
      raw.cables_divisibles.forEach((c) => {
        const cid = Number(c.cable_id || c.id)
        if (!cid || idsEnDiagrama.has(cid)) return
        porId.set(cid, {
          id: cid,
          nombre: c.nombre || `Cable #${cid}`,
          hilos: (c.fibras && c.fibras.length) || c.hilos || 2,
          accion: c.accion,
          extremo: c.extremo,
        })
      })
    }

    try {
      const res = await fetch(`/api/contenedores/${armarioId}/cables`, { cache: 'no-store' })
      if (res.ok) {
        const data = (await res.json()) as {
          cables?: Array<{
            id?: number | string
            nombre?: string
            hilos?: number
            anclable?: boolean
            libre_a?: boolean
            libre_b?: boolean
          }>
        }
        const lista = Array.isArray(data?.cables) ? data.cables : []
        lista.forEach((c) => {
          const cid = Number(c.id)
          if (!cid || idsEnDiagrama.has(cid) || porId.has(cid)) return
          if (c.anclable || c.libre_a || c.libre_b) {
            porId.set(cid, {
              id: cid,
              nombre: c.nombre || `Cable #${cid}`,
              hilos: Number(c.hilos) || 2,
              accion: 'asignar_extremo',
              extremo: c.libre_b || !c.libre_a ? 'B' : 'A',
              libre_a: Boolean(c.libre_a),
              libre_b: Boolean(c.libre_b),
            })
          }
        })
      }
    } catch (e) {
      console.warn('[openCableModal] Error consultando cables del contenedor:', e)
    }

    const unadded = Array.from(porId.values()).filter((c) => !idsEnDiagrama.has(Number(c.id)))
    const optNodes = unadded.length
      ? unadded.map((c) => v25eOpcion(c.id, `${c.nombre} · ${c.hilos} hilos`, false))
      : [domEl('option', { disabled: true, selected: true, text: '(Todos los cables ya están en el diagrama)' })]

    deps.openDynModal(
      domEl(
        'div',
        { class: 'modal', style: 'width:450px' },
        domEl(
          'h2',
          null,
          domEl('span', { text: 'Cable real de Map OLT' }),
          domEl('span', {
            style: 'cursor:pointer',
            attrs: { 'data-v25e-click': 'close-dyn-modal' },
            text: '✕',
          })
        ),
        domEl(
          'div',
          { class: 'bd' },
          domEl(
            'div',
            null,
            domEl('label', { text: 'Seleccione un cable ya existente' }),
            domEl('select', { id: 'mapoltCableSelect' }, ...optNodes)
          ),
          domEl('div', {
            style: 'font-size:10px;color:#555',
            text: unadded.length
              ? 'Selecciona un cable para incorporarlo al diagrama.'
              : 'No hay cables pendientes: todos los cables existentes ya forman parte del diagrama.',
          })
        ),
        domEl(
          'div',
          { class: 'ft' },
          domEl('button', { class: 'btn', id: 'kNo', text: 'CANCELAR' }),
          domEl('button', {
            class: 'btn dark',
            id: 'kOk',
            disabled: !unadded.length,
            style: unadded.length ? '' : 'opacity:0.5;cursor:not-allowed;',
            text: 'USAR CABLE',
          })
        )
      )
    )

    const kNo = $('kNo')
    if (kNo) kNo.onclick = deps.closeDynModal
    const kOk = $('kOk')
    if (kOk) {
      kOk.onclick = async () => {
        const selEl = $('mapoltCableSelect')
        const selectVal = selEl instanceof HTMLSelectElement ? selEl.value : ''
        if (!selectVal || !unadded.length) return
        const cid = Number(selectVal)
        const chosen = unadded.find((c) => Number(c.id) === cid)
        if (!chosen) return
        deps.closeDynModal()
        deps.toast(`Vinculando cable "${chosen.nombre}" al armario...`)
        try {
          const ext = String(chosen.extremo || (chosen.libre_a && !chosen.libre_b ? 'A' : 'B')).toUpperCase()
          const payload =
            ext === 'A'
              ? { extremo_A_id: armarioId, propiedades_instancia: { extremo_A_id: armarioId } }
              : { extremo_B_id: armarioId, propiedades_instancia: { extremo_B_id: armarioId } }
          const putRes = await fetch(`/api/elementos/${cid}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          if (!putRes.ok) {
            const errData = (await putRes.json().catch(() => ({}))) as { detail?: string }
            throw new Error(errData.detail || 'No se pudo vincular el cable.')
          }
          deps.invalidateArmarioCache(String(armarioId))
          if (deps.cargarDatosNodo) {
            const nuevosDatos = await deps.cargarDatosNodo(armarioId)
            applyMapOltData(nuevosDatos)
          }
          deps.toast(`✓ Cable "${chosen.nombre}" agregado al diagrama.`)
        } catch (err) {
          deps.toast(
            `Error agregando cable: ${err instanceof Error ? err.message : String(err)}`,
            'err'
          )
        }
      }
    }
  }

  return {
    puertoIdDe,
    fibraDe,
    applyMapOltData,
    publicarLienzoSiCambio,
    listaDeConexiones,
    sendAllConnections,
    triggerAutoSave,
    handleSaveResult,
    terminarGuardado,
    isManualSaveRequest,
    pedirGuardado,
    ensureSaveButton,
    notifyEquipment,
    deleteEquipmentBackend,
    deleteCableBackend,
    openMapOltCableModal,
  }
}
