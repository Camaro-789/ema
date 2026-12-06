import React, { useState, useEffect } from "react"
import { createRoot } from "react-dom/client"
import "./islands.css"
import { AuthIsland } from "@/islands/AuthIsland"
import { AuthUserIsland } from "@/islands/AuthUserIsland"
import { DashboardIsland } from "@/islands/DashboardIsland"
import { ClientesIsland } from "@/islands/ClientesIsland"
import { OperacionesIsland, type OpsCategory } from "@/islands/OperacionesIsland"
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
import { SplitterInspectorIsland } from "@/islands/SplitterInspectorIsland"
import { ArmarioPropsIsland } from "@/islands/ArmarioPropsIsland"
import {
  CableExtremosModalIsland,
  type CableExtremosPayload,
  type CableReservaPromptPayload,
} from "@/islands/CableExtremosModalIsland"
import { TypePickerIsland, type TypePickerPayload } from "@/islands/TypePickerIsland"
import { ProjectManagerIsland } from "@/islands/ProjectManagerIsland"
import { LayersTreeIsland } from "@/islands/LayersTreeIsland"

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
  const sel = document.getElementById("project-selector") as HTMLSelectElement | null
  const rawId = win.currentProjectId ?? (sel?.value ? Number(sel.value) : null)
  const id = rawId && !Number.isNaN(Number(rawId)) ? Number(rawId) : null
  const name = sel?.selectedOptions?.[0]?.textContent?.trim() || (id ? `Proyecto #${id}` : "")
  return { id, name }
}

const IslandsHost: React.FC = () => {
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [clientesOpen, setClientesOpen] = useState(false)
  const [clienteInicialId, setClienteInicialId] = useState<number | null>(null)
  const [opsOpen, setOpsOpen] = useState(false)
  const [opsTab, setOpsTab] = useState<OpsCategory>("pendientes")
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
  const [splitterPayload, setSplitterPayload] = useState<{
    deviceId: number
    opts?: any
  } | null>(null)
  const [armarioPropsId, setArmarioPropsId] = useState<number | null>(null)
  const [cableExtremosPayload, setCableExtremosPayload] = useState<CableExtremosPayload | null>(null)
  const [reservaPromptPayload, setReservaPromptPayload] = useState<CableReservaPromptPayload | null>(null)
  const [typePickerPayload, setTypePickerPayload] = useState<TypePickerPayload | null>(null)
  const [layersTreeOpen, setLayersTreeOpen] = useState(false)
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
      openModuleModal: (tab: OpsCategory = "pendientes") => {
        syncProject()
        setOpsTab(tab)
        setOpsOpen(true)
      },
      closeModuleModal: () => setOpsOpen(false),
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
      openLayersTree: () => setLayersTreeOpen(true),
      closeLayersTree: () => setLayersTreeOpen(false),
      toggleLayersTree: () => setLayersTreeOpen((prev) => !prev),
    }

    const win = window as any
    win.ShadcnIslands = apiBridge

    // 1. Dashboard y Operaciones
    win.openDashboardModal = apiBridge.openDashboard
    win.closeDashboardModal = apiBridge.closeDashboard
    win.openClientesModal = apiBridge.openClientes
    win.closeClientesModal = apiBridge.closeClientes
    win.openModuleModal = apiBridge.openModuleModal
    win.closeModuleModal = apiBridge.closeModuleModal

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

    // 4. Inspector de Fibra (preservando resolverRecorridoFibra, coordsDeTrazado, etc.)
    const prevFibra = win.FTTHFibraInspector || {}
    win.FTTHFibraInspector = {
      ...prevFibra,
      abrir: (cableId: number | string, _extraData?: any) => {
        apiBridge.openFiberInspector(cableId)
        const legacyRoot = document.getElementById("ftth-fibra-inspector-root")
        if (legacyRoot) legacyRoot.classList.remove("active")
      },
      cerrarInspector: () => apiBridge.closeFiberInspector(),
    }

    // 5. Inspector de Splitter (preservando contratos y delegando a la isla shadcn)
    const prevSplitter = win.FTTHSplitterInspector || {}
    win.FTTHSplitterInspector = {
      ...prevSplitter,
      abrir: (deviceId: number | string, opts?: any) => {
        apiBridge.openSplitterInspector(deviceId, opts)
        const legacyEl = document.getElementById("ftth-splitter-inspector-root")
        if (legacyEl) legacyEl.remove()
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

    // 7. Árbol de Carpetas y Capas (preservando contratos y delegando a la isla shadcn)
    const prevCarpetas = win.FTTHCarpetas || {}
    win.FTTHCarpetas = {
      ...prevCarpetas,
      togglePanel: () => apiBridge.toggleLayersTree(),
      open: () => apiBridge.openLayersTree(),
      close: () => apiBridge.closeLayersTree(),
    }
    if (win.parent && win.parent !== win) {
      win.parent.FTTHCarpetas = win.FTTHCarpetas
    }

    return () => {
      window.removeEventListener("ftth:luz-actualizada", handleLuzActualizada as EventListener)
      window.removeEventListener("ftth:luz-apagada", handleLuzApagada as EventListener)
      window.removeEventListener("ftth:comunicacion-toggle", handleCommToggle as EventListener)
      window.removeEventListener("ftth:comunicacion-actualizada", handleCommActualizada as EventListener)
      window.removeEventListener("ftth:abrir-cliente", handleAbrirCliente as EventListener)
    }
  }, [])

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
      <OperacionesIsland
        open={opsOpen}
        onOpenChange={setOpsOpen}
        initialTab={opsTab}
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
      <LayersTreeIsland
        open={layersTreeOpen}
        projectId={projectMeta.id}
        onClose={() => setLayersTreeOpen(false)}
      />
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
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountShadcnIslands)
} else {
  mountShadcnIslands()
}
