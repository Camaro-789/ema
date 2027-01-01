/**
 * Estado compartido de la aplicación (modales, ventanas e inspectores).
 *
 * - Un único store externo consumido con `useSyncExternalStore`.
 * - Los motores legacy lo manejan a través del adaptador `ShadcnIslands`,
 *   que apunta a este mismo controlador.
 * - Sustituye el estado local de `IslandsHost` y los eventos `window` internos.
 */
import { appEvents } from "@/lib/events/appEvents"
import { legacy } from "@/lib/legacy/contracts"
import type { MapContextMenuPayload } from "@/islands/MapContextMenuIsland"
import type { InformePolygon } from "@/lib/informe/geo"
import type { TraceData, CommData, CommRow } from "@/islands/TraceInspectorIsland"
import type {
  SlotConfigPayload,
  SignalConfigPayload,
  LineActionMenuPayload,
} from "@/islands/PopDialogsIsland"
import type { MapPropertiesPopupPayload } from "@/islands/MapPropertiesPopupIsland"
import type { CablePosteMenuPayload } from "@/islands/CablePosteMenuIsland"
import type { OtdrModalPayload } from "@/islands/OtdrModalIsland"
import type { OtdrResultPayload } from "@/islands/OtdrResultPopupIsland"
import type {
  CableExtremosPayload,
  CableReservaPromptPayload,
} from "@/islands/CableExtremosModalIsland"
import type { TypePickerPayload } from "@/islands/TypePickerIsland"
import type { PopOtdrPayload } from "@/lib/pop/otdrArmarioTypes"
import type { DiagramaOtdrPayload } from "@/lib/diagrama/otdrTypes"
import type { DiagramaSplitterPickerPayload } from "@/lib/diagrama/splitterPickerTypes"
import type { DiagramaCablePickerPayload } from "@/lib/diagrama/cablePickerTypes"
import type { DynModalPayload } from "@/lib/pop/dynModalTypes"
import type { EquipoEditModalPayload } from "@/lib/pop/equipoEditModalTypes"
import type { MapOltCableModalPayload } from "@/lib/pop/mapOltCableTypes"
import type { DynViewCablePropsModalPayload } from "@/lib/pop/dynViewCablePropsTypes"
import type { GabineteModalPayload } from "@/lib/pop/gabineteModalTypes"
import type { CableEntradaModalPayload } from "@/lib/pop/cableEntradaModalTypes"
import type { MoveEquipmentModalPayload } from "@/lib/pop/moveEquipmentModalTypes"
import type { VecinosModalPayload } from "@/lib/popPapel/vecinosModalTypes"
import type { InicioFinFibraModalPayload } from "@/lib/popPapel/inicioFinFibraTypes"
import type { ResumenPotenciaModalPayload } from "@/lib/popPapel/resumenPotenciaModalTypes"
import type { OtdrCajaModalPayload } from "@/lib/popPapel/otdrCajaModalTypes"
import type { ConexionFusionPayload } from "@/lib/popPapel/conexionFusionTypes"
import type { SplitterPickerPayload } from "@/lib/popPapel/splitterPickerTypes"
import type { CablePickerPayload } from "@/lib/popPapel/cablePickerTypes"
import type { CotizacionOpenPayload, FichaCampoOpenPayload } from "@/lib/costos/types"
import type { EquipoPickerPayload } from "@/lib/popPapel/equipoPickerTypes"
import type { SwitchPickerPayload } from "@/lib/popPapel/switchPickerTypes"

export type PersTab = "colores" | "etiquetas" | "plantillas" | "perfiles"

export interface TiposWindowState {
  open: boolean
  instance: number
}

export interface AppState {
  dashboardOpen: boolean
  clientesOpen: boolean
  clienteInicialId: number | null
  reportesOpen: boolean
  importarOpen: boolean
  opsOpen: boolean
  oltOpen: boolean
  insumosOpen: boolean
  cotizacionPayload: CotizacionOpenPayload | null
  fichaCampoPayload: FichaCampoOpenPayload | null
  persOpen: boolean
  persTab: PersTab
  tiposWindows: Record<string, TiposWindowState>
  propOpen: boolean
  propData: { props: Record<string, unknown> | null; geometry: unknown }
  ctxMenuPayload: MapContextMenuPayload | null
  traceData: TraceData | null
  commData: CommData | null
  slotPayload: SlotConfigPayload | null
  signalPayload: SignalConfigPayload | null
  linePayload: LineActionMenuPayload | null
  fiberInspectorId: number | null
  mapPropsPopup: MapPropertiesPopupPayload | null
  cablePosteMenu: CablePosteMenuPayload | null
  otdrModal: OtdrModalPayload | null
  otdrResult: OtdrResultPayload | null
  splitterPayload: { deviceId: number; opts?: unknown } | null
  armarioPropsId: number | null
  cableExtremosPayload: CableExtremosPayload | null
  reservaPromptPayload: CableReservaPromptPayload | null
  typePickerPayload: TypePickerPayload | null
  popOtdrPayload: PopOtdrPayload | null
  diagramaOtdrPayload: DiagramaOtdrPayload | null
  diagramaSplitterPickerPayload: DiagramaSplitterPickerPayload | null
  diagramaCablePickerPayload: DiagramaCablePickerPayload | null
  dynModalPayload: DynModalPayload | null
  equipoEditPayload: EquipoEditModalPayload | null
  mapOltCablePayload: MapOltCableModalPayload | null
  dynViewCablePropsPayload: DynViewCablePropsModalPayload | null
  gabineteModalPayload: GabineteModalPayload | null
  cableEntradaPayload: CableEntradaModalPayload | null
  moveEquipmentPayload: MoveEquipmentModalPayload | null
  vecinosModalPayload: VecinosModalPayload | null
  inicioFinFibraPayload: InicioFinFibraModalPayload | null
  resumenPotenciaPayload: ResumenPotenciaModalPayload | null
  otdrCajaPayload: OtdrCajaModalPayload | null
  conexionFusionPayload: ConexionFusionPayload | null
  splitterPickerPayload: SplitterPickerPayload | null
  cablePickerPayload: CablePickerPayload | null
  equipoPickerPayload: EquipoPickerPayload | null
  switchPickerPayload: SwitchPickerPayload | null
}

const INITIAL_STATE: AppState = {
  dashboardOpen: false,
  clientesOpen: false,
  clienteInicialId: null,
  reportesOpen: false,
  importarOpen: false,
  opsOpen: false,
  oltOpen: false,
  insumosOpen: false,
  cotizacionPayload: null,
  fichaCampoPayload: null,
  persOpen: false,
  persTab: "colores",
  tiposWindows: {},
  propOpen: false,
  propData: { props: null, geometry: null },
  ctxMenuPayload: null,
  traceData: null,
  commData: null,
  slotPayload: null,
  signalPayload: null,
  linePayload: null,
  fiberInspectorId: null,
  mapPropsPopup: null,
  cablePosteMenu: null,
  otdrModal: null,
  otdrResult: null,
  splitterPayload: null,
  armarioPropsId: null,
  cableExtremosPayload: null,
  reservaPromptPayload: null,
  typePickerPayload: null,
  popOtdrPayload: null,
  diagramaOtdrPayload: null,
  diagramaSplitterPickerPayload: null,
  diagramaCablePickerPayload: null,
  dynModalPayload: null,
  equipoEditPayload: null,
  mapOltCablePayload: null,
  dynViewCablePropsPayload: null,
  gabineteModalPayload: null,
  cableEntradaPayload: null,
  moveEquipmentPayload: null,
  vecinosModalPayload: null,
  inicioFinFibraPayload: null,
  resumenPotenciaPayload: null,
  otdrCajaPayload: null,
  conexionFusionPayload: null,
  splitterPickerPayload: null,
  cablePickerPayload: null,
  equipoPickerPayload: null,
  switchPickerPayload: null,
}

let state: AppState = INITIAL_STATE
const listeners = new Set<() => void>()
let cerrandoTrace = false
let eventsInstalled = false

function setState(patch: Partial<AppState>): void {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

function updateState(fn: (current: AppState) => Partial<AppState>): void {
  const patch = fn(state)
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

function detenerLuz(): void {
  legacy.FTTHLuzGlobal?.apagar?.()
  legacy.torchClear?.()
}

function installLegacyEventListeners(): void {
  if (eventsInstalled) return
  eventsInstalled = true

  appEvents.on("ftth:luz-actualizada", (detail) => {
    if (detail) setState({ traceData: detail as TraceData })
  })
  appEvents.addEventListener("ftth:luz-apagada", () => setState({ traceData: null }))
  appEvents.on<{ commOn?: boolean; rows?: CommRow[] }>("ftth:comunicacion-toggle", (detail) => {
    updateState((current) => ({
      commData: {
        commOn: Boolean(detail?.commOn),
        rows: detail?.rows || current.commData?.rows || [],
      },
    }))
  })
  appEvents.on<{ commOn?: boolean; rows?: CommRow[] }>("ftth:comunicacion-actualizada", (detail) => {
    setState({
      commData: {
        commOn: Boolean(detail?.commOn ?? true),
        rows: detail?.rows || [],
      },
    })
  })
  appEvents.on<{ id?: number | string }>("ftth:abrir-cliente", (detail) => {
    const id = Number(detail?.id)
    if (!Number.isFinite(id) || id <= 0) return
    setState({ clienteInicialId: id, clientesOpen: true })
  })
}

const actions = {
  openDashboard: () => setState({ dashboardOpen: true }),
  closeDashboard: () => setState({ dashboardOpen: false }),
  openClientes: () => setState({ clientesOpen: true }),
  closeClientes: () => setState({ clientesOpen: false, clienteInicialId: null }),
  setClienteInicial: (id: number | null) => setState({ clienteInicialId: id }),
  openReportes: () => setState({ reportesOpen: true }),
  closeReportes: () => setState({ reportesOpen: false }),
  openImportarRed: () => setState({ importarOpen: true }),
  closeImportarRed: () => setState({ importarOpen: false }),
  openOperaciones: () => setState({ opsOpen: true }),
  closeOperaciones: () => setState({ opsOpen: false }),
  openOlt: () => setState({ oltOpen: true }),
  closeOlt: () => setState({ oltOpen: false }),
  openInsumos: () => setState({ insumosOpen: true }),
  closeInsumos: () => setState({ insumosOpen: false }),
  openCotizacion: (payload: CotizacionOpenPayload) => setState({ cotizacionPayload: payload }),
  closeCotizacion: () => setState({ cotizacionPayload: null }),
  openFichaCampo: (payload: FichaCampoOpenPayload) => setState({ fichaCampoPayload: payload }),
  closeFichaCampo: () => setState({ fichaCampoPayload: null }),

  openPersonalizacion: (tab: PersTab = "colores") => {
    const valid: PersTab[] = ["colores", "etiquetas", "plantillas", "perfiles"]
    setState({
      persTab: valid.includes(tab) ? tab : "colores",
      persOpen: true,
    })
  },
  closePersonalizacion: () => setState({ persOpen: false }),

  openTipos: (categoria: string = "poste") => {
    const cat = categoria || "poste"
    updateState((current) => {
      const previous = current.tiposWindows[cat]
      return {
        tiposWindows: {
          ...current.tiposWindows,
          [cat]: {
            open: true,
            instance: previous?.instance ? previous.instance : Date.now(),
          },
        },
      }
    })
  },
  closeTipos: (categoria?: string) => {
    if (categoria) {
      updateState((current) => ({
        tiposWindows: {
          ...current.tiposWindows,
          [categoria]: {
            open: false,
            instance: current.tiposWindows[categoria]?.instance || Date.now(),
          },
        },
      }))
    } else {
      updateState((current) => ({
        tiposWindows: Object.fromEntries(
          Object.entries(current.tiposWindows).map(([cat, value]) => [
            cat,
            { ...value, open: false },
          ])
        ),
      }))
    }
  },
  closeTiposWindow: (categoria: string) => {
    updateState((current) => ({
      tiposWindows: {
        ...current.tiposWindows,
        [categoria]: {
          open: false,
          instance: current.tiposWindows[categoria]?.instance || Date.now(),
        },
      },
    }))
  },

  openElementProperties: (props: Record<string, unknown>, geometry: unknown) => {
    setState({
      ctxMenuPayload: null,
      propData: { props, geometry },
      propOpen: true,
    })
  },
  closeElementProperties: () => setState({ propOpen: false }),

  openMapContextMenu: (payload: MapContextMenuPayload) => setState({ ctxMenuPayload: payload }),
  closeMapContextMenu: () => setState({ ctxMenuPayload: null }),

  openMapPropertiesPopup: (payload: MapPropertiesPopupPayload) => {
    setState({
      ctxMenuPayload: null,
      cablePosteMenu: null,
      mapPropsPopup: payload,
    })
  },
  closeMapPropertiesPopup: () => setState({ mapPropsPopup: null }),

  openCablePosteMenu: (payload: CablePosteMenuPayload) => {
    setState({
      ctxMenuPayload: null,
      mapPropsPopup: null,
      cablePosteMenu: payload,
    })
  },
  closeCablePosteMenu: () => setState({ cablePosteMenu: null }),

  openTrace: (data: TraceData) => setState({ traceData: data }),
  closeTrace: () => {
    if (cerrandoTrace) return
    cerrandoTrace = true
    try {
      setState({ traceData: null })
      detenerLuz()
    } finally {
      cerrandoTrace = false
    }
  },
  stopTrace: () => {
    if (cerrandoTrace) return
    cerrandoTrace = true
    try {
      setState({ traceData: null })
      detenerLuz()
    } finally {
      cerrandoTrace = false
    }
  },
  setCommData: (data: CommData) => setState({ commData: data }),
  closeComm: () => {
    setState({ commData: null })
    if (typeof legacy.toggleComm === "function") legacy.toggleComm()
    else legacy.FTTHLuzGlobal?.toggleComunicacion?.()
  },

  openSlotConfig: (payload: SlotConfigPayload) => setState({ slotPayload: payload }),
  closeSlotConfig: () => setState({ slotPayload: null }),
  openSignalConfig: (payload: SignalConfigPayload) => setState({ signalPayload: payload }),
  closeSignalConfig: () => setState({ signalPayload: null }),
  openLineMenu: (payload: LineActionMenuPayload) => setState({ linePayload: payload }),
  closeLineMenu: () => setState({ linePayload: null }),

  openFiberInspector: (cableId: number | string) =>
    setState({ fiberInspectorId: Number(cableId) }),
  closeFiberInspector: () => setState({ fiberInspectorId: null }),

  openSplitterInspector: (deviceId: number | string, opts?: unknown) =>
    setState({ splitterPayload: { deviceId: Number(deviceId), opts } }),
  closeSplitterInspector: () => setState({ splitterPayload: null }),

  openArmarioProps: (armarioId: number | string) =>
    setState({ armarioPropsId: Number(armarioId) }),
  closeArmarioProps: () => setState({ armarioPropsId: null }),

  openOtdrModal: (payload: OtdrModalPayload) => setState({ otdrModal: payload }),
  closeOtdrModal: () => setState({ otdrModal: null }),
  openOtdrResult: (payload: OtdrResultPayload) => setState({ otdrResult: payload }),
  closeOtdrResult: () => setState({ otdrResult: null }),

  openCableExtremos: (payload: CableExtremosPayload) =>
    setState({ cableExtremosPayload: payload }),
  closeCableExtremos: () => setState({ cableExtremosPayload: null }),
  openReservaPrompt: (payload: CableReservaPromptPayload) =>
    setState({ reservaPromptPayload: payload }),
  closeReservaPrompt: () => setState({ reservaPromptPayload: null }),

  openTypePicker: (payload: TypePickerPayload) => setState({ typePickerPayload: payload }),
  closeTypePicker: () => setState({ typePickerPayload: null }),

  openPopOtdr: (payload: PopOtdrPayload) => setState({ popOtdrPayload: payload }),
  closePopOtdr: () => setState({ popOtdrPayload: null }),

  openDiagramaOtdr: (payload: DiagramaOtdrPayload) =>
    setState({ diagramaOtdrPayload: payload }),
  closeDiagramaOtdr: () => setState({ diagramaOtdrPayload: null }),

  openDiagramaSplitterPicker: (payload: DiagramaSplitterPickerPayload) =>
    setState({ diagramaSplitterPickerPayload: payload }),
  closeDiagramaSplitterPicker: () => setState({ diagramaSplitterPickerPayload: null }),

  openDiagramaCablePicker: (payload: DiagramaCablePickerPayload) =>
    setState({ diagramaCablePickerPayload: payload }),
  closeDiagramaCablePicker: () => setState({ diagramaCablePickerPayload: null }),

  openDynModal: (payload: DynModalPayload) =>
    setState({
      dynModalPayload: payload,
      equipoEditPayload: null,
      mapOltCablePayload: null,
      dynViewCablePropsPayload: null,
      gabineteModalPayload: null,
      cableEntradaPayload: null,
      moveEquipmentPayload: null,
    }),
  closeDynModal: () =>
    setState({
      dynModalPayload: null,
      equipoEditPayload: null,
      mapOltCablePayload: null,
      dynViewCablePropsPayload: null,
      gabineteModalPayload: null,
      cableEntradaPayload: null,
      moveEquipmentPayload: null,
    }),
  openEquipoEditModal: (payload: EquipoEditModalPayload) =>
    setState({
      equipoEditPayload: payload,
      dynModalPayload: null,
      mapOltCablePayload: null,
      dynViewCablePropsPayload: null,
      gabineteModalPayload: null,
      cableEntradaPayload: null,
      moveEquipmentPayload: null,
    }),
  closeEquipoEditModal: () => setState({ equipoEditPayload: null }),
  openMapOltCableModal: (payload: MapOltCableModalPayload) =>
    setState({
      mapOltCablePayload: payload,
      dynModalPayload: null,
      equipoEditPayload: null,
      dynViewCablePropsPayload: null,
      gabineteModalPayload: null,
      cableEntradaPayload: null,
      moveEquipmentPayload: null,
    }),
  closeMapOltCableModal: () => setState({ mapOltCablePayload: null }),
  openDynViewCablePropsModal: (payload: DynViewCablePropsModalPayload) =>
    setState({
      dynViewCablePropsPayload: payload,
      dynModalPayload: null,
      equipoEditPayload: null,
      mapOltCablePayload: null,
      gabineteModalPayload: null,
      cableEntradaPayload: null,
      moveEquipmentPayload: null,
    }),
  closeDynViewCablePropsModal: () => setState({ dynViewCablePropsPayload: null }),
  openGabineteModal: (payload: GabineteModalPayload) =>
    setState({
      gabineteModalPayload: payload,
      dynModalPayload: null,
      equipoEditPayload: null,
      mapOltCablePayload: null,
      dynViewCablePropsPayload: null,
      cableEntradaPayload: null,
      moveEquipmentPayload: null,
    }),
  closeGabineteModal: () => setState({ gabineteModalPayload: null }),
  openCableEntradaModal: (payload: CableEntradaModalPayload) =>
    setState({
      cableEntradaPayload: payload,
      dynModalPayload: null,
      equipoEditPayload: null,
      mapOltCablePayload: null,
      dynViewCablePropsPayload: null,
      gabineteModalPayload: null,
      moveEquipmentPayload: null,
    }),
  closeCableEntradaModal: () => setState({ cableEntradaPayload: null }),
  openMoveEquipmentModal: (payload: MoveEquipmentModalPayload) =>
    setState({
      moveEquipmentPayload: payload,
      dynModalPayload: null,
      equipoEditPayload: null,
      mapOltCablePayload: null,
      dynViewCablePropsPayload: null,
      gabineteModalPayload: null,
      cableEntradaPayload: null,
    }),
  closeMoveEquipmentModal: () => setState({ moveEquipmentPayload: null }),
  openVecinosModal: (payload: VecinosModalPayload) =>
    setState({ vecinosModalPayload: payload }),
  closeVecinosModal: () => setState({ vecinosModalPayload: null }),
  openInicioFinFibraModal: (payload: InicioFinFibraModalPayload) =>
    setState({ inicioFinFibraPayload: payload }),
  closeInicioFinFibraModal: () => setState({ inicioFinFibraPayload: null }),
  openResumenPotenciaModal: (payload: ResumenPotenciaModalPayload) =>
    setState({ resumenPotenciaPayload: payload }),
  closeResumenPotenciaModal: () => setState({ resumenPotenciaPayload: null }),
  openOtdrCajaModal: (payload: OtdrCajaModalPayload) => setState({ otdrCajaPayload: payload }),
  closeOtdrCajaModal: () => setState({ otdrCajaPayload: null }),

  openConexionFusion: (payload: ConexionFusionPayload) =>
    setState({ conexionFusionPayload: payload }),
  closeConexionFusion: () => setState({ conexionFusionPayload: null }),

  openSplitterPicker: (payload: SplitterPickerPayload) =>
    setState({ splitterPickerPayload: payload }),
  closeSplitterPicker: () => setState({ splitterPickerPayload: null }),

  openCablePicker: (payload: CablePickerPayload) => setState({ cablePickerPayload: payload }),
  closeCablePicker: () => setState({ cablePickerPayload: null }),

  openEquipoPicker: (payload: EquipoPickerPayload) => setState({ equipoPickerPayload: payload }),
  closeEquipoPicker: () => setState({ equipoPickerPayload: null }),

  openSwitchPicker: (payload: SwitchPickerPayload) => setState({ switchPickerPayload: payload }),
  closeSwitchPicker: () => setState({ switchPickerPayload: null }),

  openInforme: (payload?: { poligono?: InformePolygon | null; demo?: boolean }) => {
    appEvents.emit("ftth:informe-abrir", payload || {})
  },
  openInformeDemo: () => appEvents.emit("ftth:informe-abrir", { demo: true }),
  closeInforme: () => appEvents.emit("ftth:informe-cerrar"),
}

export type AppController = typeof actions & {
  getSnapshot: () => AppState
  subscribe: (listener: () => void) => () => void
}

export const appController: AppController = {
  ...actions,
  getSnapshot: () => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export function initAppController(): void {
  installLegacyEventListeners()
}
