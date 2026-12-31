/**
 * Adaptadores internos entre los contratos históricos de los motores legacy y
 * los servicios TS de la aplicación.
 *
 * Todo se publica en el facade interno (`legacyWindow`), NUNCA en el window real.
 * Los motores congelados conservan sus llamadas `window.FTTH*` / `window.ShadcnIslands`
 * sin reescribirse; las islas React consumen directamente `appController`, `authSession`,
 * `legacy` y los servicios de `lib/**`.
 */
import { appController } from "@/lib/app/appController"
import { instalarBasemap } from "@/lib/app/basemap"
import { instalarFlags } from "@/lib/app/flags"
import { instalarPwa } from "@/lib/app/pwa"
import { authSession } from "@/lib/auth/session"
import {
  CATS,
  NOMINAL_SPLITTER,
  PRESETS_CABLE,
  PRESETS_ODF,
  PRESETS_OLT,
  PRESETS_SPLITTER,
  PRESETS_SWITCH,
  divisionDe,
  getCategorias,
  nominalDe,
} from "@/lib/catalogo/tipos"
import { FTTHDiagrama } from "@/lib/diagrama/diagrama"
import { FTTHFibraGeometria } from "@/lib/diagrama/fibraGeometria"
import { FTTHFusiones } from "@/lib/diagrama/fusiones"
import { instalarPopNativo } from "@/lib/pop/entrada"
import { FTTHPopPapel } from "@/lib/popPapel/popPapel"
import { FTTHLuzGlobal } from "@/lib/trazabilidad/luzGlobal"
import { layersBridge } from "@/lib/layers/layersBridge"
import { FTTHCapasMapa } from "@/lib/map/capas"
import { FTTHCategoriasMapa } from "@/lib/map/categorias"
import { FTTHClustersMapa } from "@/lib/map/clusters"
import { FTTHColocacionMapa } from "@/lib/map/colocacion"
import { FTTHIconos } from "@/lib/map/iconos"
import { FTTHMapa } from "@/lib/map/mapa"
import { FTTHOtdrMapa } from "@/lib/map/otdr"
import { FTTHPulsosMapa } from "@/lib/map/pulsos"
import { FTTHSeleccionMapa } from "@/lib/map/seleccion"
import { FTTHTilesMapa } from "@/lib/map/tiles"
import { FTTHTrazadoMapa } from "@/lib/map/trazado"
import { currentProject } from "@/lib/project/currentProject"
import { dialogs } from "@/lib/ui/dialogs"
import { showToast } from "@/lib/ui/toast"
import { legacy } from "./contracts"
import { legacyContext } from "./registry"
import { legacyWindow } from "./windowFacade"

let servicesInstalled = false
let installed = false

function buildIslandsBridge() {
  return {
    version: "1.4.0",
    openDashboard: appController.openDashboard,
    closeDashboard: appController.closeDashboard,
    openClientes: appController.openClientes,
    closeClientes: appController.closeClientes,
    openReportes: appController.openReportes,
    closeReportes: appController.closeReportes,
    openImportarRed: appController.openImportarRed,
    closeImportarRed: appController.closeImportarRed,
    openOperaciones: appController.openOperaciones,
    closeOperaciones: appController.closeOperaciones,
    openOlt: appController.openOlt,
    closeOlt: appController.closeOlt,
    openPersonalizacion: appController.openPersonalizacion,
    closePersonalizacion: appController.closePersonalizacion,
    openTipos: appController.openTipos,
    closeTipos: appController.closeTipos,
    openElementProperties: appController.openElementProperties,
    closeElementProperties: appController.closeElementProperties,
    openMapContextMenu: appController.openMapContextMenu,
    closeMapContextMenu: appController.closeMapContextMenu,
    openTrace: appController.openTrace,
    closeTrace: appController.closeTrace,
    setCommData: appController.setCommData,
    closeComm: appController.closeComm,
    openSlotConfig: appController.openSlotConfig,
    closeSlotConfig: appController.closeSlotConfig,
    openSignalConfig: appController.openSignalConfig,
    closeSignalConfig: appController.closeSignalConfig,
    openLineMenu: appController.openLineMenu,
    closeLineMenu: appController.closeLineMenu,
    openFiberInspector: appController.openFiberInspector,
    closeFiberInspector: appController.closeFiberInspector,
    openMapPropertiesPopup: appController.openMapPropertiesPopup,
    closeMapPropertiesPopup: appController.closeMapPropertiesPopup,
    openCablePosteMenu: appController.openCablePosteMenu,
    closeCablePosteMenu: appController.closeCablePosteMenu,
    openOtdrModal: appController.openOtdrModal,
    closeOtdrModal: appController.closeOtdrModal,
    openOtdrResult: appController.openOtdrResult,
    closeOtdrResult: appController.closeOtdrResult,
    openSplitterInspector: appController.openSplitterInspector,
    closeSplitterInspector: appController.closeSplitterInspector,
    openArmarioProps: appController.openArmarioProps,
    closeArmarioProps: appController.closeArmarioProps,
    openCableExtremos: appController.openCableExtremos,
    closeCableExtremos: appController.closeCableExtremos,
    openReservaPrompt: appController.openReservaPrompt,
    closeReservaPrompt: appController.closeReservaPrompt,
    openTypePicker: appController.openTypePicker,
    closeTypePicker: appController.closeTypePicker,
    openPopOtdr: appController.openPopOtdr,
    closePopOtdr: appController.closePopOtdr,
    openDiagramaOtdr: appController.openDiagramaOtdr,
    closeDiagramaOtdr: appController.closeDiagramaOtdr,
    openDiagramaSplitterPicker: appController.openDiagramaSplitterPicker,
    closeDiagramaSplitterPicker: appController.closeDiagramaSplitterPicker,
    openDiagramaCablePicker: appController.openDiagramaCablePicker,
    closeDiagramaCablePicker: appController.closeDiagramaCablePicker,
    openDynModal: appController.openDynModal,
    closeDynModal: appController.closeDynModal,
    openEquipoEditModal: appController.openEquipoEditModal,
    closeEquipoEditModal: appController.closeEquipoEditModal,
    openMapOltCableModal: appController.openMapOltCableModal,
    closeMapOltCableModal: appController.closeMapOltCableModal,
    openDynViewCablePropsModal: appController.openDynViewCablePropsModal,
    closeDynViewCablePropsModal: appController.closeDynViewCablePropsModal,
    openGabineteModal: appController.openGabineteModal,
    closeGabineteModal: appController.closeGabineteModal,
    openCableEntradaModal: appController.openCableEntradaModal,
    closeCableEntradaModal: appController.closeCableEntradaModal,
    openMoveEquipmentModal: appController.openMoveEquipmentModal,
    closeMoveEquipmentModal: appController.closeMoveEquipmentModal,
    openVecinosModal: appController.openVecinosModal,
    closeVecinosModal: appController.closeVecinosModal,
    openInicioFinFibraModal: appController.openInicioFinFibraModal,
    closeInicioFinFibraModal: appController.closeInicioFinFibraModal,
    openResumenPotenciaModal: appController.openResumenPotenciaModal,
    closeResumenPotenciaModal: appController.closeResumenPotenciaModal,
    openOtdrCajaModal: appController.openOtdrCajaModal,
    closeOtdrCajaModal: appController.closeOtdrCajaModal,
    openConexionFusion: appController.openConexionFusion,
    closeConexionFusion: appController.closeConexionFusion,
    openSplitterPicker: appController.openSplitterPicker,
    closeSplitterPicker: appController.closeSplitterPicker,
    openCablePicker: appController.openCablePicker,
    closeCablePicker: appController.closeCablePicker,
    openEquipoPicker: appController.openEquipoPicker,
    closeEquipoPicker: appController.closeEquipoPicker,
    openSwitchPicker: appController.openSwitchPicker,
    closeSwitchPicker: appController.closeSwitchPicker,
    openInforme: appController.openInforme,
    openInformeDemo: appController.openInformeDemo,
    closeInforme: appController.closeInforme,
    confirm: dialogs.confirm,
    prompt: dialogs.prompt,
  }
}

export function initLegacyServices(): void {
  if (servicesInstalled) return
  servicesInstalled = true

  const islands = buildIslandsBridge()
  const personalizacion = {
    init: () => {},
    open: (submodulo?: string) => {
      const valid = ["colores", "etiquetas", "plantillas", "perfiles"] as const
      const tab = valid.includes(submodulo as (typeof valid)[number])
        ? (submodulo as (typeof valid)[number])
        : "colores"
      appController.openPersonalizacion(tab)
    },
    close: () => appController.closePersonalizacion(),
  }

  const getTipos = async (categoria: string) => {
    const pid = currentProject.getId()
    if (!pid || !CATS.some((c) => c.clave === categoria)) return []
    const res = await fetch(
      `/api/tipos/${categoria}?proyecto_id=${encodeURIComponent(String(pid))}`,
      { headers: { "Content-Type": "application/json" } }
    )
    if (!res.ok) throw new Error(`Error ${res.status}`)
    return res.json()
  }
  const tipos = {
    getCategorias,
    getTipos,
    showToast,
    openModal: (categoria?: string) => appController.openTipos(categoria || "poste"),
    closeModal: (categoria?: string) => appController.closeTipos(categoria),
    abrirTipo: (categoria?: string) => appController.openTipos(categoria || "poste"),
    PRESETS_CABLE,
    PRESETS_OLT,
    PRESETS_ODF,
    PRESETS_SPLITTER,
    PRESETS_SWITCH,
    NOMINAL_SPLITTER,
    divisionDe,
    nominalDe,
    CATS,
  }

  const fibraInspector = {
    getColor: () => "#0284c7",
    abrir: (cableId: number | string) => appController.openFiberInspector(cableId),
    cerrarInspector: () => appController.closeFiberInspector(),
  }

  const splitterInspector = {
    abrir: (deviceId: number | string, opts?: unknown) =>
      appController.openSplitterInspector(deviceId, opts),
    cerrar: () => appController.closeSplitterInspector(),
  }

  const armarioProps = {
    abrir: (armarioId: number | string) => {
      appController.openArmarioProps(armarioId)
      document.getElementById("popPropArmarioOverlay")?.remove()
    },
    cerrar: () => appController.closeArmarioProps(),
  }

  legacyContext.services.ui = islands
  legacyContext.services.personalizacion = personalizacion
  legacyContext.services.tipos = tipos
  legacyContext.services.fibraInspector = fibraInspector
  legacyContext.services.splitterInspector = splitterInspector
  legacyContext.services.armarioProps = armarioProps

  legacyContext.modules.FTTHIconos = FTTHIconos
  legacyContext.modules.FTTHCategoriasMapa = FTTHCategoriasMapa
  legacyContext.modules.FTTHCapasMapa = FTTHCapasMapa
  legacyContext.modules.FTTHPulsosMapa = FTTHPulsosMapa
  legacyContext.modules.FTTHTilesMapa = FTTHTilesMapa
  legacyContext.modules.FTTHClustersMapa = FTTHClustersMapa
  legacyContext.modules.FTTHTrazadoMapa = FTTHTrazadoMapa
  legacyContext.modules.FTTHSeleccionMapa = FTTHSeleccionMapa
  legacyContext.modules.FTTHOtdrMapa = FTTHOtdrMapa
  legacyContext.modules.FTTHColocacionMapa = FTTHColocacionMapa
  legacyContext.modules.FTTHMapa = FTTHMapa
  legacyContext.modules.FTTHFibraGeometria = FTTHFibraGeometria
  legacyContext.modules.FTTHFusiones = FTTHFusiones
  legacyContext.modules.FTTHDiagrama = FTTHDiagrama
  legacyContext.modules.FTTHPopPapel = FTTHPopPapel
  legacyContext.modules.FTTHLuzGlobal = FTTHLuzGlobal
  instalarPopNativo()
  instalarPwa()
  instalarFlags()
  instalarBasemap()
  legacyContext.modules.showPropertiesModal = FTTHMapa.showPropertiesModal
  legacyContext.modules.showPropertiesModalById = FTTHMapa.showPropertiesModalById
  legacyContext.modules.irAElemento = FTTHMapa.irAElemento
  legacyContext.modules.fitToElements = FTTHMapa.fitToElements
}

export function installLegacyAdapters(): void {
  if (installed) return
  installed = true
  initLegacyServices()

  const geom = legacyContext.modules.FTTHFibraGeometria || legacy.FTTHFibraGeometria
  if (geom && typeof geom === "object") {
    legacyContext.services.fibraInspector = {
      ...geom,
      ...legacyContext.services.fibraInspector,
    }
  }

  const win = legacyWindow
  const islands = legacyContext.services.ui
  win.ShadcnIslands = islands

  // Alias históricos usados por scripts/HTML legados.
  win.openDashboardModal = appController.openDashboard
  win.closeDashboardModal = appController.closeDashboard
  win.openClientesModal = appController.openClientes
  win.closeClientesModal = appController.closeClientes
  win.openReportesModal = appController.openReportes
  win.closeReportesModal = appController.closeReportes
  win.openImportarRedModal = appController.openImportarRed
  win.closeImportarRedModal = appController.closeImportarRed
  win.openOperacionesModal = appController.openOperaciones
  win.closeOperacionesModal = appController.closeOperaciones
  win.openOltModal = appController.openOlt
  win.closeOltModal = appController.closeOlt
  win.openInformeModal = appController.openInforme
  win.openInformeDemoModal = appController.openInformeDemo
  win.closeInformeModal = appController.closeInforme

  // Personalización
  win.FTTHPersonalizacion = legacyContext.services.personalizacion

  // Catálogo de tipos
  win.FTTHTipos = legacyContext.services.tipos

  // Inspector de fibra
  win.FTTHFibraInspector = legacyContext.services.fibraInspector

  // Inspector de splitter
  win.FTTHSplitterInspector = legacyContext.services.splitterInspector

  // Propiedades de armario / POP
  win.FTTHArmarioPropsModal = legacyContext.services.armarioProps

  // Capas / carpetas
  win.FTTHCarpetas = layersBridge

  // La sesión no necesita bridge global; los scripts legados que consulten
  // `window.FTTHAuth` dentro del facade reciben el servicio TS.
  win.FTTHAuth = {
    getToken: authSession.getToken,
    setToken: authSession.setToken,
    clearToken: authSession.clearToken,
    getUser: authSession.getUser,
    getRol: authSession.getRol,
    canWrite: authSession.canWrite,
    isChecking: authSession.isChecking,
    isRequired: authSession.isRequired,
    isEnabled: authSession.isEnabled,
    logout: authSession.logout,
  }
}
