import React, { useState, useEffect } from "react"
import { createRoot } from "react-dom/client"
import "./islands.css"
import { AuthIsland } from "@/islands/AuthIsland"
import { AuthUserIsland } from "@/islands/AuthUserIsland"
import { DashboardIsland } from "@/islands/DashboardIsland"
import { ClientesIsland } from "@/islands/ClientesIsland"
import { ReportesIsland } from "@/islands/ReportesIsland"
import { ImportarRedIsland } from "@/islands/ImportarRedIsland"
import { OperacionesIsland } from "@/islands/OperacionesIsland"
import { OltIsland } from "@/islands/OltIsland"
import { PersonalizacionIsland, type PersTab } from "@/islands/PersonalizacionIsland"
import { TiposCatalogIsland } from "@/islands/TiposCatalogIsland"
import { ElementPropertiesIsland } from "@/islands/ElementPropertiesIsland"
import {
  MapContextMenuIsland,
  type MapContextMenuPayload,
} from "@/islands/MapContextMenuIsland"
import {
  TraceInspectorIsland,
  type TraceData,
  type CommData,
} from "@/islands/TraceInspectorIsland"
import {
  PopDialogsIsland,
  type SlotConfigPayload,
  type SignalConfigPayload,
  type LineActionMenuPayload,
} from "@/islands/PopDialogsIsland"
import { FiberInspectorIsland } from "@/islands/FiberInspectorIsland"
import {
  MapPropertiesPopupIsland,
  type MapPropertiesPopupPayload,
} from "@/islands/MapPropertiesPopupIsland"
import {
  CablePosteMenuIsland,
  type CablePosteMenuPayload,
} from "@/islands/CablePosteMenuIsland"
import {
  OtdrModalIsland,
  type OtdrModalPayload,
} from "@/islands/OtdrModalIsland"
import {
  OtdrResultPopupIsland,
  type OtdrResultPayload,
} from "@/islands/OtdrResultPopupIsland"
import { SplitterInspectorIsland } from "@/islands/SplitterInspectorIsland"
import { ArmarioPropsIsland } from "@/islands/ArmarioPropsIsland"
import {
  CableExtremosModalIsland,
  type CableExtremosPayload,
  type CableReservaPromptPayload,
} from "@/islands/CableExtremosModalIsland"
import { TypePickerIsland, type TypePickerPayload } from "@/islands/TypePickerIsland"
import { ProjectManagerIsland } from "@/islands/ProjectManagerIsland"
import { HerramientasRedIsland } from "@/islands/HerramientasRedIsland"
import { LeftRailIsland } from "@/islands/LeftRailIsland"
import { ObjectDockIsland } from "@/islands/ObjectDockIsland"
import { LayersIsland } from "@/islands/LayersIsland"
import { CoordinateSearchIsland } from "@/islands/CoordinateSearchIsland"
import { MapBasemapIsland } from "@/islands/MapBasemapIsland"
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
import { showToast } from "@/lib/ui/toast"
import { installRailController } from "@/lib/rail/railController"

// Puente de compatibilidad del panel de capas (la UI y la lógica viven en LayersIsland).
// Se instala al cargar el módulo (antes de DOMContentLoaded) para scripts legacy.
if (typeof window !== "undefined") {
  installRailController()
  const w = window as any
  const vacio = Object.freeze({ carpetas: [], sinAsignar: [] })
  const islaCapas = () => w.FTTHLayersIsland
  w.FTTHCarpetas = {
    init: () => islaCapas()?.loadCarpetas?.(),
    loadCarpetas: () => islaCapas()?.loadCarpetas?.() ?? Promise.resolve(vacio),
    getPayload: () => islaCapas()?.getPayload?.() ?? vacio,
    updateMapFilter: () => islaCapas()?.applyMapFilter?.() ?? false,
    togglePanel: () => islaCapas()?.toggle?.(),
    open: () => islaCapas()?.open?.(),
    close: () => islaCapas()?.close?.(),
  }

  const getTipos = async (categoria: string) => {
    const pid = w.currentProjectId
    if (!pid || !CATS.some((c) => c.clave === categoria)) return []
    const base = w.location?.origin && w.location.origin !== "null" ? w.location.origin : "http://127.0.0.1:8000"
    const res = await fetch(`${base}/api/tipos/${categoria}?proyecto_id=${encodeURIComponent(pid)}`, {
      headers: { "Content-Type": "application/json" },
    })
    if (!res.ok) throw new Error(`Error ${res.status}`)
    return res.json()
  }
  w.FTTHTipos = {
    getCategorias,
    getTipos,
    showToast,
    openModal: (categoria?: string) => w.ShadcnIslands?.openTipos?.(categoria || "poste"),
    closeModal: (categoria?: string) => w.ShadcnIslands?.closeTipos?.(categoria),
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
}

interface ProjectMeta {
  id: number | null
  name: string
}

// El cierre de la traza se llama desde React y desde el motor v25 (torchClear).
// Sin este guard, `closeTrace -> apagar -> actualizarVentanaTorch -> closeTrace`
// desborda la pila del navegador.
let cerrandoTrace = false

function getActiveProjectMeta(): ProjectMeta {
  const win = window as any
  const rawId = win.currentProjectId ?? localStorage.getItem("fibermap-project-id")
  const id = rawId && !Number.isNaN(Number(rawId)) ? Number(rawId) : null
  const name = String(win.currentProjectName || "").trim() || (id ? `Proyecto #${id}` : "")
  return { id, name }
}

const IslandsHost: React.FC = () => {
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [clientesOpen, setClientesOpen] = useState(false)
  const [reportesOpen, setReportesOpen] = useState(false)
  const [importarOpen, setImportarOpen] = useState(false)
  const [opsOpen, setOpsOpen] = useState(false)
  const [oltOpen, setOltOpen] = useState(false)
  const [clienteInicialId, setClienteInicialId] = useState<number | null>(null)

  const [persOpen, setPersOpen] = useState(false)
  const [persTab, setPersTab] = useState<PersTab>("colores")
  const [tiposOpen, setTiposOpen] = useState(false)
  const [tiposCat, setTiposCat] = useState("poste")
  const [propOpen, setPropOpen] = useState(false)
  const [propData, setPropData] = useState<{ props: Record<string, any> | null; geometry: any }>({
    props: null,
    geometry: null,
  })
  const [ctxMenuPayload, setCtxMenuPayload] = useState<MapContextMenuPayload | null>(null)
  const [traceData, setTraceData] = useState<TraceData | null>(null)
  const [commData, setCommData] = useState<CommData | null>(null)
  const [slotPayload, setSlotPayload] = useState<SlotConfigPayload | null>(null)
  const [signalPayload, setSignalPayload] = useState<SignalConfigPayload | null>(null)
  const [linePayload, setLinePayload] = useState<LineActionMenuPayload | null>(null)
  const [fiberInspectorId, setFiberInspectorId] = useState<number | null>(null)
  const [mapPropsPopup, setMapPropsPopup] = useState<MapPropertiesPopupPayload | null>(null)
  const [cablePosteMenu, setCablePosteMenu] = useState<CablePosteMenuPayload | null>(null)
  const [otdrModal, setOtdrModal] = useState<OtdrModalPayload | null>(null)
  const [otdrResult, setOtdrResult] = useState<OtdrResultPayload | null>(null)
  const [splitterPayload, setSplitterPayload] = useState<{
    deviceId: number
    opts?: any
  } | null>(null)
  const [armarioPropsId, setArmarioPropsId] = useState<number | null>(null)
  const [cableExtremosPayload, setCableExtremosPayload] = useState<CableExtremosPayload | null>(null)
  const [reservaPromptPayload, setReservaPromptPayload] = useState<CableReservaPromptPayload | null>(null)
  const [typePickerPayload, setTypePickerPayload] = useState<TypePickerPayload | null>(null)
  const [projectMeta, setProjectMeta] = useState<ProjectMeta>({ id: null, name: "" })

  useEffect(() => {
    const syncProject = () => setProjectMeta(getActiveProjectMeta())

    const handleLuzActualizada = (e: any) => {
      if (e?.detail) setTraceData(e.detail)
    }
    const handleLuzApagada = () => {
      setTraceData(null)
    }
    const handleCommToggle = (e: any) => {
      const commOn = Boolean(e?.detail?.commOn)
      setCommData((prev) => ({
        commOn,
        rows: e?.detail?.rows || prev?.rows || [],
      }))
    }
    const handleCommActualizada = (e: any) => {
      setCommData({
        commOn: Boolean(e?.detail?.commOn ?? true),
        rows: e?.detail?.rows || [],
      })
    }
    const handleAbrirCliente = (e: any) => {
      const id = Number(e?.detail?.id)
      if (!Number.isFinite(id) || id <= 0) return
      syncProject()
      setClienteInicialId(id)
      setClientesOpen(true)
    }

    window.addEventListener("ftth:luz-actualizada", handleLuzActualizada as EventListener)
    window.addEventListener("ftth:luz-apagada", handleLuzApagada as EventListener)
    window.addEventListener("ftth:comunicacion-toggle", handleCommToggle as EventListener)
    window.addEventListener("ftth:comunicacion-actualizada", handleCommActualizada as EventListener)
    window.addEventListener("ftth:abrir-cliente", handleAbrirCliente as EventListener)

    const apiBridge = {
      version: "1.4.0",
      openDashboard: () => {
        syncProject()
        setDashboardOpen(true)
      },
      closeDashboard: () => setDashboardOpen(false),
      openClientes: () => {
        syncProject()
        setClientesOpen(true)
      },
      closeClientes: () => setClientesOpen(false),
      openReportes: () => {
        syncProject()
        setReportesOpen(true)
      },
      closeReportes: () => setReportesOpen(false),
      openImportarRed: () => {
        syncProject()
        setImportarOpen(true)
      },
      closeImportarRed: () => setImportarOpen(false),
      openOperaciones: () => {
        syncProject()
        setOpsOpen(true)
      },
      closeOperaciones: () => setOpsOpen(false),
      openOlt: () => {
        syncProject()
        setOltOpen(true)
      },
      closeOlt: () => setOltOpen(false),
      openPersonalizacion: (tab: PersTab = "colores") => {
        syncProject()
        setTiposOpen(false)
        setPersTab(tab)
        setPersOpen(true)
      },
      closePersonalizacion: () => setPersOpen(false),
      openTipos: (categoria: string = "poste") => {
        syncProject()
        setPersOpen(false)
        setTiposCat(categoria || "poste")
        setTiposOpen(true)
      },
      closeTipos: () => setTiposOpen(false),
      openElementProperties: (props: Record<string, any>, geometry: any) => {
        syncProject()
        setCtxMenuPayload(null)
        setPropData({ props, geometry })
        setPropOpen(true)
      },
      closeElementProperties: () => setPropOpen(false),
      openMapContextMenu: (payload: MapContextMenuPayload) => {
        setCtxMenuPayload(payload)
      },
      closeMapContextMenu: () => {
        setCtxMenuPayload(null)
      },
      openTrace: (data: TraceData) => setTraceData(data),
      closeTrace: () => {
        if (cerrandoTrace) return
        cerrandoTrace = true
        try {
          setTraceData(null)
          const w = window as any
          if (w.FTTHLuzGlobal && typeof w.FTTHLuzGlobal.apagar === "function") {
            w.FTTHLuzGlobal.apagar()
          }
          if (typeof w.torchClear === "function") {
            w.torchClear()
          }
        } finally {
          cerrandoTrace = false
        }
      },
      setCommData: (data: CommData) => setCommData(data),
      openSlotConfig: (payload: SlotConfigPayload) => setSlotPayload(payload),
      closeSlotConfig: () => setSlotPayload(null),
      openSignalConfig: (payload: SignalConfigPayload) => setSignalPayload(payload),
      closeSignalConfig: () => setSignalPayload(null),
      openLineMenu: (payload: LineActionMenuPayload) => setLinePayload(payload),
      closeLineMenu: () => setLinePayload(null),
      openFiberInspector: (cableId: number | string) => {
        syncProject()
        setFiberInspectorId(Number(cableId))
      },
      closeFiberInspector: () => setFiberInspectorId(null),
      openMapPropertiesPopup: (payload: MapPropertiesPopupPayload) => {
        syncProject()
        setCtxMenuPayload(null)
        setCablePosteMenu(null)
        setMapPropsPopup(payload)
      },
      closeMapPropertiesPopup: () => setMapPropsPopup(null),
      openCablePosteMenu: (payload: CablePosteMenuPayload) => {
        setCtxMenuPayload(null)
        setMapPropsPopup(null)
        setCablePosteMenu(payload)
      },
      closeCablePosteMenu: () => setCablePosteMenu(null),
      openOtdrModal: (payload: OtdrModalPayload) => setOtdrModal(payload),
      closeOtdrModal: () => setOtdrModal(null),
      openOtdrResult: (payload: OtdrResultPayload) => setOtdrResult(payload),
      closeOtdrResult: () => setOtdrResult(null),
      openSplitterInspector: (deviceId: number | string, opts?: any) => {
        syncProject()
        setSplitterPayload({ deviceId: Number(deviceId), opts })
      },
      closeSplitterInspector: () => setSplitterPayload(null),
      openArmarioProps: (armarioId: number | string) => {
        syncProject()
        setArmarioPropsId(Number(armarioId))
      },
      closeArmarioProps: () => setArmarioPropsId(null),
      openCableExtremos: (payload: CableExtremosPayload) => setCableExtremosPayload(payload),
      closeCableExtremos: () => setCableExtremosPayload(null),
      openReservaPrompt: (payload: CableReservaPromptPayload) => setReservaPromptPayload(payload),
      closeReservaPrompt: () => setReservaPromptPayload(null),
      openTypePicker: (payload: TypePickerPayload) => setTypePickerPayload(payload),
      closeTypePicker: () => setTypePickerPayload(null),
      // Ventana "Informe" (herramientas de red): la abre la isla HerramientasRedIsland.
      openInforme: (payload?: { poligono?: any; demo?: boolean }) => {
        syncProject()
        window.dispatchEvent(
          new CustomEvent("ftth:informe-abrir", { detail: payload || {} })
        )
      },
      openInformeDemo: () => {
        syncProject()
        window.dispatchEvent(new CustomEvent("ftth:informe-abrir", { detail: { demo: true } }))
      },
      closeInforme: () => {
        window.dispatchEvent(new CustomEvent("ftth:informe-cerrar"))
      },
    }

    const win = window as any
    win.ShadcnIslands = apiBridge

    // 1. Dashboard y Operaciones
    win.openDashboardModal = apiBridge.openDashboard
    win.closeDashboardModal = apiBridge.closeDashboard
    win.openClientesModal = apiBridge.openClientes
    win.closeClientesModal = apiBridge.closeClientes
    win.openReportesModal = apiBridge.openReportes
    win.closeReportesModal = apiBridge.closeReportes
    win.openImportarRedModal = apiBridge.openImportarRed
    win.closeImportarRedModal = apiBridge.closeImportarRed
    win.openOperacionesModal = apiBridge.openOperaciones
    win.closeOperacionesModal = apiBridge.closeOperaciones
    win.openOltModal = apiBridge.openOlt
    win.closeOltModal = apiBridge.closeOlt
    win.openInformeModal = apiBridge.openInforme
    win.openInformeDemoModal = apiBridge.openInformeDemo
    win.closeInformeModal = apiBridge.closeInforme

    // 2. Personalización (preservando métodos auxiliares)
    const prevPers = win.FTTHPersonalizacion || {}
    win.FTTHPersonalizacion = {
      ...prevPers,
      init: prevPers.init || (() => {}),
      open: (submodulo?: string) => {
        const valid: PersTab[] = ["colores", "etiquetas", "plantillas", "perfiles"]
        const tab = valid.includes(submodulo as PersTab) ? (submodulo as PersTab) : "colores"
        apiBridge.openPersonalizacion(tab)
      },
      close: () => apiBridge.closePersonalizacion(),
    }

    // 3. Catálogo de Tipos (preservando showToast, getTipos, etc.)
    const prevTipos = win.FTTHTipos || {}
    win.FTTHTipos = {
      ...prevTipos,
      abrirTipo: (categoria?: string) => apiBridge.openTipos(categoria || "poste"),
      openModal: (categoria?: string) => apiBridge.openTipos(categoria || "poste"),
      closeModal: () => apiBridge.closeTipos(),
    }

    // 4. Inspector de Fibra: puente a la isla React + helpers puros de geometría.
    win.FTTHFibraInspector = {
      ...(win.FTTHFibraGeometria || {}),
      getColor: () => "#0284c7",
      abrir: (cableId: number | string, _extraData?: any) => {
        apiBridge.openFiberInspector(cableId)
      },
      cerrarInspector: () => apiBridge.closeFiberInspector(),
    }

    // 5. Inspector de Splitter: puente a la isla React (sin fallback DOM).
    win.FTTHSplitterInspector = {
      abrir: (deviceId: number | string, opts?: any) => {
        apiBridge.openSplitterInspector(deviceId, opts)
      },
      cerrar: () => apiBridge.closeSplitterInspector(),
    }
    if (win.parent && win.parent !== win) {
      win.parent.FTTHSplitterInspector = win.FTTHSplitterInspector
    }

    // 6. Inspector de Propiedades de Armario / POP (preservando contratos y delegando a la isla shadcn)
    const prevArmario = win.FTTHArmarioPropsModal || {}
    win.FTTHArmarioPropsModal = {
      ...prevArmario,
      abrir: (armarioId: number | string) => {
        apiBridge.openArmarioProps(armarioId)
        const legacyEl = document.getElementById("popPropArmarioOverlay")
        if (legacyEl) legacyEl.remove()
      },
      cerrar: () => apiBridge.closeArmarioProps(),
    }
    if (win.parent && win.parent !== win) {
      win.parent.FTTHArmarioPropsModal = win.FTTHArmarioPropsModal
    }

    return () => {
      window.removeEventListener("ftth:luz-actualizada", handleLuzActualizada as EventListener)
      window.removeEventListener("ftth:luz-apagada", handleLuzApagada as EventListener)
      window.removeEventListener("ftth:comunicacion-toggle", handleCommToggle as EventListener)
      window.removeEventListener("ftth:comunicacion-actualizada", handleCommActualizada as EventListener)
      window.removeEventListener("ftth:abrir-cliente", handleAbrirCliente as EventListener)
    }
  }, [])

  // Estado activo unico del rail: refleja las ventanas realmente abiertas.
  useEffect(() => {
    const sidebar = (window as any).FTTHSidebar
    if (!sidebar?.setOpenModules) return
    const abiertos: string[] = []
    if (dashboardOpen) abiertos.push("dashboard")
    if (clientesOpen) abiertos.push("clientes")
    if (reportesOpen) abiertos.push("reportes")
    if (opsOpen) abiertos.push("operaciones")
    if (oltOpen) abiertos.push("olt")
    if (tiposOpen) abiertos.push("tipos")
    if (persOpen) abiertos.push("personalizacion")
    sidebar.setOpenModules(abiertos)
  }, [dashboardOpen, clientesOpen, reportesOpen, opsOpen, oltOpen, tiposOpen, persOpen])

  return (
    <>
      <AuthIsland />
      <DashboardIsland
        open={dashboardOpen}
        onOpenChange={setDashboardOpen}
        projectId={projectMeta.id}
        projectName={projectMeta.name}
      />
      <ClientesIsland
        open={clientesOpen}
        onClose={() => {
          setClientesOpen(false)
          setClienteInicialId(null)
        }}
        projectId={projectMeta.id}
        projectName={projectMeta.name}
        initialClientId={clienteInicialId}
      />
      <ReportesIsland
        open={reportesOpen}
        onClose={() => setReportesOpen(false)}
        projectId={projectMeta.id}
        projectName={projectMeta.name}
      />
      <ImportarRedIsland
        open={importarOpen}
        onClose={() => setImportarOpen(false)}
        projectId={projectMeta.id}
        projectName={projectMeta.name}
      />
      <OperacionesIsland
        open={opsOpen}
        onClose={() => setOpsOpen(false)}
        projectId={projectMeta.id}
        projectName={projectMeta.name}
      />
      <OltIsland
        open={oltOpen}
        onClose={() => setOltOpen(false)}
        projectId={projectMeta.id}
        projectName={projectMeta.name}
      />
      <PersonalizacionIsland
        open={persOpen}
        onOpenChange={setPersOpen}
        initialTab={persTab}
        projectId={projectMeta.id}
        projectName={projectMeta.name}
      />
      <TiposCatalogIsland
        open={tiposOpen}
        onOpenChange={setTiposOpen}
        initialCategory={tiposCat}
        projectId={projectMeta.id}
        projectName={projectMeta.name}
      />
      <ElementPropertiesIsland
        open={propOpen}
        onClose={() => setPropOpen(false)}
        elementProps={propData.props}
        elementGeometry={propData.geometry}
        projectId={projectMeta.id}
      />
      <MapContextMenuIsland
        payload={ctxMenuPayload}
        onClose={() => setCtxMenuPayload(null)}
      />
      <MapPropertiesPopupIsland
        payload={mapPropsPopup}
        onClose={() => setMapPropsPopup(null)}
      />
      <CablePosteMenuIsland
        payload={cablePosteMenu}
        onClose={() => setCablePosteMenu(null)}
      />
      <OtdrModalIsland
        payload={otdrModal}
        onClose={() => setOtdrModal(null)}
      />
      <OtdrResultPopupIsland
        payload={otdrResult}
        onClose={() => setOtdrResult(null)}
      />
      <TraceInspectorIsland
        trace={traceData}
        comm={commData}
        onStopTrace={() => {
          setTraceData(null)
          const win = window as any
          if (win.FTTHLuzGlobal && typeof win.FTTHLuzGlobal.apagar === "function") {
            win.FTTHLuzGlobal.apagar()
          }
          if (typeof win.torchClear === "function") {
            win.torchClear()
          }
        }}
        onCloseComm={() => {
          setCommData(null)
          const win = window as any
          if (typeof win.toggleComm === "function") {
            win.toggleComm()
          } else if (win.FTTHLuzGlobal && typeof win.FTTHLuzGlobal.toggleComunicacion === "function") {
            win.FTTHLuzGlobal.toggleComunicacion()
          }
        }}
      />
      <PopDialogsIsland
        slotPayload={slotPayload}
        onCloseSlot={() => setSlotPayload(null)}
        signalPayload={signalPayload}
        onCloseSignal={() => setSignalPayload(null)}
        linePayload={linePayload}
        onCloseLine={() => setLinePayload(null)}
      />
      <FiberInspectorIsland
        cableId={fiberInspectorId}
        open={Boolean(fiberInspectorId)}
        onClose={() => setFiberInspectorId(null)}
      />
      <SplitterInspectorIsland
        deviceId={splitterPayload?.deviceId ?? null}
        opts={splitterPayload?.opts ?? null}
        open={Boolean(splitterPayload)}
        onClose={() => setSplitterPayload(null)}
      />
      <ArmarioPropsIsland
        armarioId={armarioPropsId}
        open={Boolean(armarioPropsId)}
        onClose={() => setArmarioPropsId(null)}
      />
      <CableExtremosModalIsland
        extremosPayload={cableExtremosPayload}
        reservaPromptPayload={reservaPromptPayload}
        onCloseExtremos={() => setCableExtremosPayload(null)}
        onCloseReservaPrompt={() => setReservaPromptPayload(null)}
      />
      <TypePickerIsland
        payload={typePickerPayload}
        onClose={() => setTypePickerPayload(null)}
      />
      <LayersIsland />
    </>
  )
}

function mountShadcnIslands() {
  if (document.getElementById("shadcn-islands-root")) return

  const portalRoot = document.createElement("div")
  portalRoot.id = "shadcn-portal-root"
  portalRoot.className = "shadcn-island"
  document.body.appendChild(portalRoot)

  const mountNode = document.createElement("div")
  mountNode.id = "shadcn-islands-root"
  mountNode.className = "shadcn-island"
  document.body.appendChild(mountNode)

  createRoot(mountNode).render(
    <React.StrictMode>
      <IslandsHost />
    </React.StrictMode>
  )

  const projMount = document.getElementById("project-manager-mount")
  if (projMount && !projMount.dataset.mounted) {
    projMount.dataset.mounted = "true"
    projMount.className = "shadcn-island"
    createRoot(projMount).render(
      <React.StrictMode>
        <ProjectManagerIsland
          currentProjectId={getActiveProjectMeta().id}
          onProjectChange={(proj) => {
            const sel = document.getElementById("project-selector") as HTMLSelectElement | null
            if (sel) sel.value = String(proj.id)
          }}
        />
      </React.StrictMode>
    )
  }

  const authMount = document.getElementById("auth-user-mount")
  if (authMount && !authMount.dataset.mounted) {
    authMount.dataset.mounted = "true"
    authMount.className = "shadcn-island"
    createRoot(authMount).render(
      <React.StrictMode>
        <AuthUserIsland />
      </React.StrictMode>
    )
  }

  // Barra superior: único control, buscador de coordenadas (isla React).
  const coordinateSearchMount = document.getElementById("coordinate-search-mount")
  if (coordinateSearchMount && !coordinateSearchMount.dataset.mounted) {
    coordinateSearchMount.dataset.mounted = "true"
    coordinateSearchMount.className = "shadcn-island"
    createRoot(coordinateSearchMount).render(
      <React.StrictMode>
        <CoordinateSearchIsland />
      </React.StrictMode>
    )
  }

  // Única herramienta flotante del mapa: selector de vista (isla React).
  const basemapMount = document.getElementById("map-basemap-mount")
  if (basemapMount && !basemapMount.dataset.mounted) {
    basemapMount.dataset.mounted = "true"
    basemapMount.className = "shadcn-island"
    createRoot(basemapMount).render(
      <React.StrictMode>
        <MapBasemapIsland />
      </React.StrictMode>
    )
  }

  // Accesos React del rail izquierdo (directos, Tipos, Personalización y Capas).
  const leftRailMount = document.getElementById("left-rail-types-mount")
  if (leftRailMount && !leftRailMount.dataset.mounted) {
    leftRailMount.dataset.mounted = "true"
    leftRailMount.className = "shadcn-island oz-rail-prefix"
    createRoot(leftRailMount).render(
      <React.StrictMode>
        <LeftRailIsland />
      </React.StrictMode>
    )
  }

  const objectDockMount = document.getElementById("object-dock-mount")
  if (objectDockMount && !objectDockMount.dataset.mounted) {
    objectDockMount.dataset.mounted = "true"
    objectDockMount.className = "shadcn-island"
    createRoot(objectDockMount).render(
      <React.StrictMode>
        <ObjectDockIsland />
      </React.StrictMode>
    )
  }

  const herramientasMount = document.getElementById("herramientas-red-mount")
  if (herramientasMount && !herramientasMount.dataset.mounted) {
    herramientasMount.dataset.mounted = "true"
    herramientasMount.className = "shadcn-island"
    createRoot(herramientasMount).render(
      <React.StrictMode>
        <HerramientasRedIsland />
      </React.StrictMode>
    )
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountShadcnIslands)
} else {
  mountShadcnIslands()
}
