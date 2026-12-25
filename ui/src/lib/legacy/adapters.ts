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
import { layersBridge } from "@/lib/layers/layersBridge"
import { currentProject } from "@/lib/project/currentProject"
import { dialogs } from "@/lib/ui/dialogs"
import { showToast } from "@/lib/ui/toast"
import { legacy } from "./contracts"
import { legacyWindow } from "./windowFacade"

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
    openInforme: appController.openInforme,
    openInformeDemo: appController.openInformeDemo,
    closeInforme: appController.closeInforme,
    confirm: dialogs.confirm,
    prompt: dialogs.prompt,
  }
}

export function installLegacyAdapters(): void {
  if (installed) return
  installed = true

  const win = legacyWindow
  const islands = buildIslandsBridge()
  win.ShadcnIslands = islands

  // Alias históricos usados por scripts/HTML legados.
  win.openDashboardModal = islands.openDashboard
  win.closeDashboardModal = islands.closeDashboard
  win.openClientesModal = islands.openClientes
  win.closeClientesModal = islands.closeClientes
  win.openReportesModal = islands.openReportes
  win.closeReportesModal = islands.closeReportes
  win.openImportarRedModal = islands.openImportarRed
  win.closeImportarRedModal = islands.closeImportarRed
  win.openOperacionesModal = islands.openOperaciones
  win.closeOperacionesModal = islands.closeOperaciones
  win.openOltModal = islands.openOlt
  win.closeOltModal = islands.closeOlt
  win.openInformeModal = islands.openInforme
  win.openInformeDemoModal = islands.openInformeDemo
  win.closeInformeModal = islands.closeInforme

  // Personalización
  win.FTTHPersonalizacion = {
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

  // Catálogo de tipos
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
  win.FTTHTipos = {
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

  // Inspector de fibra
  win.FTTHFibraInspector = {
    ...(legacy.FTTHFibraGeometria || {}),
    getColor: () => "#0284c7",
    abrir: (cableId: number | string) => appController.openFiberInspector(cableId),
    cerrarInspector: () => appController.closeFiberInspector(),
  }

  // Inspector de splitter
  win.FTTHSplitterInspector = {
    abrir: (deviceId: number | string, opts?: any) =>
      appController.openSplitterInspector(deviceId, opts),
    cerrar: () => appController.closeSplitterInspector(),
  }

  // Propiedades de armario / POP
  win.FTTHArmarioPropsModal = {
    abrir: (armarioId: number | string) => {
      appController.openArmarioProps(armarioId)
      document.getElementById("popPropArmarioOverlay")?.remove()
    },
    cerrar: () => appController.closeArmarioProps(),
  }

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
