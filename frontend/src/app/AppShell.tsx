import React, { Suspense, lazy, useEffect } from "react"
import { createPortal } from "react-dom"
import { AuthIsland } from "@/islands/AuthIsland"
import { GlobalDialogHost } from "@/components/ui/confirm-dialog"
import { AuthUserIsland } from "@/islands/AuthUserIsland"
const DashboardIsland = lazy(() => import("@/islands/DashboardIsland").then((m) => ({ default: m.DashboardIsland })))
const ClientesIsland = lazy(() => import("@/islands/ClientesIsland").then((m) => ({ default: m.ClientesIsland })))
const ReportesIsland = lazy(() => import("@/islands/ReportesIsland").then((m) => ({ default: m.ReportesIsland })))
const ImportarRedIsland = lazy(() => import("@/islands/ImportarRedIsland").then((m) => ({ default: m.ImportarRedIsland })))
const OperacionesIsland = lazy(() => import("@/islands/OperacionesIsland").then((m) => ({ default: m.OperacionesIsland })))
const OltIsland = lazy(() => import("@/islands/OltIsland").then((m) => ({ default: m.OltIsland })))
const CatalogoInsumosIsland = lazy(() =>
  import("@/islands/CatalogoInsumosIsland").then((m) => ({ default: m.CatalogoInsumosIsland }))
)
const CotizacionModalIsland = lazy(() =>
  import("@/islands/CotizacionModalIsland").then((m) => ({ default: m.CotizacionModalIsland }))
)
const FichaCampoModalIsland = lazy(() =>
  import("@/islands/FichaCampoModalIsland").then((m) => ({ default: m.FichaCampoModalIsland }))
)
const PersonalizacionIsland = lazy(() => import("@/islands/PersonalizacionIsland").then((m) => ({ default: m.PersonalizacionIsland })))
const TiposCatalogIsland = lazy(() => import("@/islands/TiposCatalogIsland").then((m) => ({ default: m.TiposCatalogIsland })))
import { MapContextMenuIsland } from "@/islands/MapContextMenuIsland"
import { TraceInspectorIsland } from "@/islands/TraceInspectorIsland"
import { MapPropertiesPopupIsland } from "@/islands/MapPropertiesPopupIsland"
import { CablePosteMenuIsland } from "@/islands/CablePosteMenuIsland"
import { OtdrResultPopupIsland } from "@/islands/OtdrResultPopupIsland"
import { ProjectManagerIsland } from "@/islands/ProjectManagerIsland"
import { LeftRailIsland } from "@/islands/LeftRailIsland"
import { MapToolsDockIsland } from "@/islands/MapToolsDockIsland"
import { DiagramaModalIsland } from "@/islands/DiagramaModalIsland"
import { LayersIsland } from "@/islands/LayersIsland"
import { CoordinateSearchIsland } from "@/islands/CoordinateSearchIsland"
import { MapBasemapIsland } from "@/islands/MapBasemapIsland"
import { PwaOfflineBannerIsland } from "@/islands/PwaOfflineBannerIsland"
import { appController } from "@/lib/app/appController"
import { useAppState } from "@/lib/app/useAppState"
import { useCurrentProject } from "@/lib/project/useCurrentProject"
import { railController } from "@/lib/rail/railController"

const ElementPropertiesIsland = lazy(() => import("@/islands/ElementPropertiesIsland").then((m) => ({ default: m.ElementPropertiesIsland })))
const PopDialogsIsland = lazy(() => import("@/islands/PopDialogsIsland").then((m) => ({ default: m.PopDialogsIsland })))
const FiberInspectorIsland = lazy(() => import("@/islands/FiberInspectorIsland").then((m) => ({ default: m.FiberInspectorIsland })))
const OtdrModalIsland = lazy(() => import("@/islands/OtdrModalIsland").then((m) => ({ default: m.OtdrModalIsland })))
const SplitterInspectorIsland = lazy(() => import("@/islands/SplitterInspectorIsland").then((m) => ({ default: m.SplitterInspectorIsland })))
const ArmarioPropsIsland = lazy(() => import("@/islands/ArmarioPropsIsland").then((m) => ({ default: m.ArmarioPropsIsland })))
const CableExtremosModalIsland = lazy(() => import("@/islands/CableExtremosModalIsland").then((m) => ({ default: m.CableExtremosModalIsland })))
const TypePickerIsland = lazy(() => import("@/islands/TypePickerIsland").then((m) => ({ default: m.TypePickerIsland })))
const PopOtdrModalIsland = lazy(() => import("@/islands/PopOtdrModalIsland").then((m) => ({ default: m.PopOtdrModalIsland })))
const DiagramaOtdrModalIsland = lazy(() => import("@/islands/DiagramaOtdrModalIsland").then((m) => ({ default: m.DiagramaOtdrModalIsland })))
const DiagramaSplitterPickerIsland = lazy(() => import("@/islands/DiagramaSplitterPickerIsland").then((m) => ({ default: m.DiagramaSplitterPickerIsland })))
const DiagramaCablePickerIsland = lazy(() => import("@/islands/DiagramaCablePickerIsland").then((m) => ({ default: m.DiagramaCablePickerIsland })))
const DynModalIsland = lazy(() => import("@/islands/DynModalIsland").then((m) => ({ default: m.DynModalIsland })))
const EquipoEditModalIsland = lazy(() => import("@/islands/EquipoEditModalIsland").then((m) => ({ default: m.EquipoEditModalIsland })))
const MapOltCableModalIsland = lazy(() => import("@/islands/MapOltCableModalIsland").then((m) => ({ default: m.MapOltCableModalIsland })))
const DynViewCablePropsModalIsland = lazy(() => import("@/islands/DynViewCablePropsModalIsland").then((m) => ({ default: m.DynViewCablePropsModalIsland })))
const GabineteModalIsland = lazy(() => import("@/islands/GabineteModalIsland").then((m) => ({ default: m.GabineteModalIsland })))
const CableEntradaModalIsland = lazy(() => import("@/islands/CableEntradaModalIsland").then((m) => ({ default: m.CableEntradaModalIsland })))
const MoveEquipmentModalIsland = lazy(() => import("@/islands/MoveEquipmentModalIsland").then((m) => ({ default: m.MoveEquipmentModalIsland })))
const VecinosModalIsland = lazy(() => import("@/islands/VecinosModalIsland").then((m) => ({ default: m.VecinosModalIsland })))
const InicioFinFibraModalIsland = lazy(() => import("@/islands/InicioFinFibraModalIsland").then((m) => ({ default: m.InicioFinFibraModalIsland })))
const ResumenPotenciaModalIsland = lazy(() => import("@/islands/ResumenPotenciaModalIsland").then((m) => ({ default: m.ResumenPotenciaModalIsland })))
const OtdrCajaModalIsland = lazy(() => import("@/islands/OtdrCajaModalIsland").then((m) => ({ default: m.OtdrCajaModalIsland })))
const ConexionFusionModalIsland = lazy(() => import("@/islands/ConexionFusionModalIsland").then((m) => ({ default: m.ConexionFusionModalIsland })))
const SplitterPickerModalIsland = lazy(() => import("@/islands/SplitterPickerModalIsland").then((m) => ({ default: m.SplitterPickerModalIsland })))
const CablePickerModalIsland = lazy(() => import("@/islands/CablePickerModalIsland").then((m) => ({ default: m.CablePickerModalIsland })))
const EquipoPickerModalIsland = lazy(() => import("@/islands/EquipoPickerModalIsland").then((m) => ({ default: m.EquipoPickerModalIsland })))
const SwitchPickerModalIsland = lazy(() => import("@/islands/SwitchPickerModalIsland").then((m) => ({ default: m.SwitchPickerModalIsland })))

function PortalTo({ id, children }: { id: string; children: React.ReactNode }) {
  if (typeof document === "undefined") return null
  const target = document.getElementById(id)
  return target ? createPortal(children, target) : null
}

/**
 * Único árbol React de la aplicación (un solo createRoot).
 *
 * Las piezas de topbar/rail se montan con portales en sus puntos de montaje;
 * los modales e islas flotantes cuelgan del mismo árbol y comparten el store
 * `appController` y el proyecto activo.
 */
export const AppShell: React.FC = () => {
  const state = useAppState()
  const project = useCurrentProject()

  useEffect(() => {
    const abiertos: string[] = []
    if (state.dashboardOpen) abiertos.push("dashboard")
    if (state.clientesOpen) abiertos.push("clientes")
    if (state.reportesOpen) abiertos.push("reportes")
    if (state.opsOpen) abiertos.push("operaciones")
    if (state.oltOpen) abiertos.push("olt")
    if (state.insumosOpen) abiertos.push("insumos")
    if (Object.values(state.tiposWindows).some((item) => item.open)) abiertos.push("tipos")
    if (state.persOpen) abiertos.push("personalizacion")
    railController.setOpenModules(abiertos)
  }, [
    state.dashboardOpen,
    state.clientesOpen,
    state.reportesOpen,
    state.opsOpen,
    state.oltOpen,
    state.insumosOpen,
    state.tiposWindows,
    state.persOpen,
  ])

  return (
    <>
      <AuthIsland />
      <GlobalDialogHost />
      <PwaOfflineBannerIsland />
      <PortalTo id="project-manager-mount">
        <ProjectManagerIsland
          currentProjectId={project.id}
          onProjectChange={() => undefined}
        />
      </PortalTo>
      <PortalTo id="auth-user-mount">
        <AuthUserIsland />
      </PortalTo>
      <PortalTo id="coordinate-search-mount">
        <CoordinateSearchIsland />
      </PortalTo>
      <PortalTo id="map-basemap-mount">
        <MapBasemapIsland />
      </PortalTo>
      <PortalTo id="left-rail-types-mount">
        <LeftRailIsland />
      </PortalTo>
      <PortalTo id="map-tools-dock-mount">
        <MapToolsDockIsland />
      </PortalTo>

      <Suspense fallback={null}>
        {state.dashboardOpen && (
          <DashboardIsland
            open={state.dashboardOpen}
            onOpenChange={(open) => {
              if (open) appController.openDashboard()
              else appController.closeDashboard()
            }}
            projectId={project.id}
            projectName={project.name}
          />
        )}
        {state.clientesOpen && (
          <ClientesIsland
            open={state.clientesOpen}
            onClose={appController.closeClientes}
            projectId={project.id}
            projectName={project.name}
            initialClientId={state.clienteInicialId}
          />
        )}
        {state.reportesOpen && (
          <ReportesIsland
            open={state.reportesOpen}
            onClose={appController.closeReportes}
            projectId={project.id}
            projectName={project.name}
          />
        )}
        {state.importarOpen && (
          <ImportarRedIsland
            open={state.importarOpen}
            onClose={appController.closeImportarRed}
            projectId={project.id}
            projectName={project.name}
          />
        )}
        {state.opsOpen && (
          <OperacionesIsland
            open={state.opsOpen}
            onClose={appController.closeOperaciones}
            projectId={project.id}
            projectName={project.name}
          />
        )}
        {state.oltOpen && (
          <OltIsland
            open={state.oltOpen}
            onClose={appController.closeOlt}
            projectId={project.id}
            projectName={project.name}
          />
        )}
        {state.insumosOpen && (
          <CatalogoInsumosIsland
            open={state.insumosOpen}
            onClose={appController.closeInsumos}
            projectId={project.id}
            projectName={project.name}
          />
        )}
        {state.cotizacionPayload && (
          <CotizacionModalIsland
            payload={state.cotizacionPayload}
            onClose={appController.closeCotizacion}
          />
        )}
        {state.fichaCampoPayload && (
          <FichaCampoModalIsland
            payload={state.fichaCampoPayload}
            onClose={appController.closeFichaCampo}
          />
        )}
        {state.persOpen && (
          <PersonalizacionIsland
            open={state.persOpen}
            onOpenChange={(open) => {
              if (!open) appController.closePersonalizacion()
            }}
            initialTab={state.persTab}
            projectId={project.id}
            projectName={project.name}
          />
        )}
      </Suspense>
      <Suspense fallback={null}>
        {Object.entries(state.tiposWindows).map(([categoria, windowState], index) =>
          windowState.open ? (
            <TiposCatalogIsland
              key={`${categoria}-${windowState.instance}`}
            open
            onOpenChange={(open) => {
              if (!open) appController.closeTiposWindow(categoria)
            }}
            initialCategory={categoria}
            projectId={project.id}
            projectName={project.name}
            windowOffsetIndex={index}
          />
        ) : null
      )}
      </Suspense>
      <Suspense fallback={null}>
        {state.propOpen && (
          <ElementPropertiesIsland
            open={state.propOpen}
            onClose={appController.closeElementProperties}
            elementProps={state.propData.props}
            elementGeometry={state.propData.geometry}
            projectId={project.id}
          />
        )}
      </Suspense>
      <MapContextMenuIsland
        payload={state.ctxMenuPayload}
        onClose={appController.closeMapContextMenu}
      />
      <MapPropertiesPopupIsland
        payload={state.mapPropsPopup}
        onClose={appController.closeMapPropertiesPopup}
      />
      <CablePosteMenuIsland
        payload={state.cablePosteMenu}
        onClose={appController.closeCablePosteMenu}
      />
      <Suspense fallback={null}>
        {state.otdrModal && (
          <OtdrModalIsland payload={state.otdrModal} onClose={appController.closeOtdrModal} />
        )}
      </Suspense>
      <OtdrResultPopupIsland
        payload={state.otdrResult}
        onClose={appController.closeOtdrResult}
      />
      <TraceInspectorIsland
        trace={state.traceData}
        comm={state.commData}
        onStopTrace={appController.stopTrace}
        onCloseComm={appController.closeComm}
      />
      <Suspense fallback={null}>
        {(state.slotPayload || state.signalPayload || state.linePayload) && (
          <PopDialogsIsland
            slotPayload={state.slotPayload}
            onCloseSlot={appController.closeSlotConfig}
            signalPayload={state.signalPayload}
            onCloseSignal={appController.closeSignalConfig}
            linePayload={state.linePayload}
            onCloseLine={appController.closeLineMenu}
          />
        )}
        {Boolean(state.fiberInspectorId) && (
          <FiberInspectorIsland
            cableId={state.fiberInspectorId}
            open={Boolean(state.fiberInspectorId)}
            onClose={appController.closeFiberInspector}
          />
        )}
        {Boolean(state.splitterPayload) && (
          <SplitterInspectorIsland
            deviceId={state.splitterPayload?.deviceId ?? null}
            opts={state.splitterPayload?.opts ?? null}
            open={Boolean(state.splitterPayload)}
            onClose={appController.closeSplitterInspector}
          />
        )}
        {Boolean(state.armarioPropsId) && (
          <ArmarioPropsIsland
            armarioId={state.armarioPropsId}
            open={Boolean(state.armarioPropsId)}
            onClose={appController.closeArmarioProps}
          />
        )}
        {(state.cableExtremosPayload || state.reservaPromptPayload) && (
          <CableExtremosModalIsland
            extremosPayload={state.cableExtremosPayload}
            reservaPromptPayload={state.reservaPromptPayload}
            onCloseExtremos={appController.closeCableExtremos}
            onCloseReservaPrompt={appController.closeReservaPrompt}
          />
        )}
        {state.typePickerPayload && (
          <TypePickerIsland
            payload={state.typePickerPayload}
            onClose={appController.closeTypePicker}
          />
        )}
        {state.popOtdrPayload && (
          <PopOtdrModalIsland
            payload={state.popOtdrPayload}
            onClose={appController.closePopOtdr}
          />
        )}
        {state.diagramaOtdrPayload && (
          <DiagramaOtdrModalIsland
            payload={state.diagramaOtdrPayload}
            onClose={appController.closeDiagramaOtdr}
          />
        )}
        {state.diagramaSplitterPickerPayload && (
          <DiagramaSplitterPickerIsland
            payload={state.diagramaSplitterPickerPayload}
            onClose={appController.closeDiagramaSplitterPicker}
          />
        )}
        {state.diagramaCablePickerPayload && (
          <DiagramaCablePickerIsland
            payload={state.diagramaCablePickerPayload}
            onClose={appController.closeDiagramaCablePicker}
          />
        )}
        {state.dynModalPayload && (
          <DynModalIsland payload={state.dynModalPayload} onClose={appController.closeDynModal} />
        )}
        {state.equipoEditPayload && (
          <EquipoEditModalIsland
            payload={state.equipoEditPayload}
            onClose={appController.closeDynModal}
          />
        )}
        {state.mapOltCablePayload && (
          <MapOltCableModalIsland
            payload={state.mapOltCablePayload}
            onClose={appController.closeDynModal}
          />
        )}
        {state.dynViewCablePropsPayload && (
          <DynViewCablePropsModalIsland
            payload={state.dynViewCablePropsPayload}
            onClose={appController.closeDynModal}
          />
        )}
        {state.gabineteModalPayload && (
          <GabineteModalIsland
            payload={state.gabineteModalPayload}
            onClose={appController.closeDynModal}
          />
        )}
        {state.cableEntradaPayload && (
          <CableEntradaModalIsland
            payload={state.cableEntradaPayload}
            onClose={appController.closeDynModal}
          />
        )}
        {state.moveEquipmentPayload && (
          <MoveEquipmentModalIsland
            payload={state.moveEquipmentPayload}
            onClose={appController.closeDynModal}
          />
        )}
        {state.vecinosModalPayload && (
          <VecinosModalIsland
            payload={state.vecinosModalPayload}
            onClose={appController.closeVecinosModal}
          />
        )}
        {state.inicioFinFibraPayload && (
          <InicioFinFibraModalIsland
            payload={state.inicioFinFibraPayload}
            onClose={appController.closeInicioFinFibraModal}
          />
        )}
        {state.resumenPotenciaPayload && (
          <ResumenPotenciaModalIsland
            payload={state.resumenPotenciaPayload}
            onClose={appController.closeResumenPotenciaModal}
          />
        )}
        {state.otdrCajaPayload && (
          <OtdrCajaModalIsland
            payload={state.otdrCajaPayload}
            onClose={appController.closeOtdrCajaModal}
          />
        )}
        {state.conexionFusionPayload && (
          <ConexionFusionModalIsland
            payload={state.conexionFusionPayload}
            onClose={appController.closeConexionFusion}
          />
        )}
        {state.splitterPickerPayload && (
          <SplitterPickerModalIsland
            payload={state.splitterPickerPayload}
            onClose={appController.closeSplitterPicker}
          />
        )}
        {state.cablePickerPayload && (
          <CablePickerModalIsland
            payload={state.cablePickerPayload}
            onClose={appController.closeCablePicker}
          />
        )}
        {state.equipoPickerPayload && (
          <EquipoPickerModalIsland
            payload={state.equipoPickerPayload}
            onClose={appController.closeEquipoPicker}
          />
        )}
        {state.switchPickerPayload && (
          <SwitchPickerModalIsland
            payload={state.switchPickerPayload}
            onClose={appController.closeSwitchPicker}
          />
        )}
      </Suspense>
      <LayersIsland />
      {typeof document !== "undefined"
        ? createPortal(<DiagramaModalIsland />, document.body)
        : null}
    </>
  )
}
