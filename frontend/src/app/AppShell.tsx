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
const PersonalizacionIsland = lazy(() => import("@/islands/PersonalizacionIsland").then((m) => ({ default: m.PersonalizacionIsland })))
const TiposCatalogIsland = lazy(() => import("@/islands/TiposCatalogIsland").then((m) => ({ default: m.TiposCatalogIsland })))
import { ElementPropertiesIsland } from "@/islands/ElementPropertiesIsland"
import { MapContextMenuIsland } from "@/islands/MapContextMenuIsland"
import { TraceInspectorIsland } from "@/islands/TraceInspectorIsland"
import { PopDialogsIsland } from "@/islands/PopDialogsIsland"
import { FiberInspectorIsland } from "@/islands/FiberInspectorIsland"
import { MapPropertiesPopupIsland } from "@/islands/MapPropertiesPopupIsland"
import { CablePosteMenuIsland } from "@/islands/CablePosteMenuIsland"
import { OtdrModalIsland } from "@/islands/OtdrModalIsland"
import { OtdrResultPopupIsland } from "@/islands/OtdrResultPopupIsland"
import { SplitterInspectorIsland } from "@/islands/SplitterInspectorIsland"
import { ArmarioPropsIsland } from "@/islands/ArmarioPropsIsland"
import { CableExtremosModalIsland } from "@/islands/CableExtremosModalIsland"
import { TypePickerIsland } from "@/islands/TypePickerIsland"
import { ProjectManagerIsland } from "@/islands/ProjectManagerIsland"
import { HerramientasRedIsland } from "@/islands/HerramientasRedIsland"
import { LeftRailIsland } from "@/islands/LeftRailIsland"
import { ObjectDockIsland } from "@/islands/ObjectDockIsland"
import { DiagramaModalIsland } from "@/islands/DiagramaModalIsland"
import { LayersIsland } from "@/islands/LayersIsland"
import { CoordinateSearchIsland } from "@/islands/CoordinateSearchIsland"
import { MapBasemapIsland } from "@/islands/MapBasemapIsland"
import { PopOtdrModalIsland } from "@/islands/PopOtdrModalIsland"
import { DiagramaOtdrModalIsland } from "@/islands/DiagramaOtdrModalIsland"
import { DiagramaSplitterPickerIsland } from "@/islands/DiagramaSplitterPickerIsland"
import { DiagramaCablePickerIsland } from "@/islands/DiagramaCablePickerIsland"
import { DynModalIsland } from "@/islands/DynModalIsland"
import { EquipoEditModalIsland } from "@/islands/EquipoEditModalIsland"
import { MapOltCableModalIsland } from "@/islands/MapOltCableModalIsland"
import { DynViewCablePropsModalIsland } from "@/islands/DynViewCablePropsModalIsland"
import { GabineteModalIsland } from "@/islands/GabineteModalIsland"
import { CableEntradaModalIsland } from "@/islands/CableEntradaModalIsland"
import { MoveEquipmentModalIsland } from "@/islands/MoveEquipmentModalIsland"
import { VecinosModalIsland } from "@/islands/VecinosModalIsland"
import { InicioFinFibraModalIsland } from "@/islands/InicioFinFibraModalIsland"
import { ResumenPotenciaModalIsland } from "@/islands/ResumenPotenciaModalIsland"
import { OtdrCajaModalIsland } from "@/islands/OtdrCajaModalIsland"
import { PwaOfflineBannerIsland } from "@/islands/PwaOfflineBannerIsland"
import { ConexionFusionModalIsland } from "@/islands/ConexionFusionModalIsland"
import { SplitterPickerModalIsland } from "@/islands/SplitterPickerModalIsland"
import { CablePickerModalIsland } from "@/islands/CablePickerModalIsland"
import { EquipoPickerModalIsland } from "@/islands/EquipoPickerModalIsland"
import { SwitchPickerModalIsland } from "@/islands/SwitchPickerModalIsland"
import { appController } from "@/lib/app/appController"
import { useAppState } from "@/lib/app/useAppState"
import { useCurrentProject } from "@/lib/project/useCurrentProject"
import { railController } from "@/lib/rail/railController"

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
    if (Object.values(state.tiposWindows).some((item) => item.open)) abiertos.push("tipos")
    if (state.persOpen) abiertos.push("personalizacion")
    railController.setOpenModules(abiertos)
  }, [
    state.dashboardOpen,
    state.clientesOpen,
    state.reportesOpen,
    state.opsOpen,
    state.oltOpen,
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
      <PortalTo id="object-dock-mount">
        <ObjectDockIsland />
      </PortalTo>
      <PortalTo id="herramientas-red-mount">
        <HerramientasRedIsland />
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
      <ElementPropertiesIsland
        open={state.propOpen}
        onClose={appController.closeElementProperties}
        elementProps={state.propData.props}
        elementGeometry={state.propData.geometry}
        projectId={project.id}
      />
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
      <OtdrModalIsland payload={state.otdrModal} onClose={appController.closeOtdrModal} />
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
      <PopDialogsIsland
        slotPayload={state.slotPayload}
        onCloseSlot={appController.closeSlotConfig}
        signalPayload={state.signalPayload}
        onCloseSignal={appController.closeSignalConfig}
        linePayload={state.linePayload}
        onCloseLine={appController.closeLineMenu}
      />
      <FiberInspectorIsland
        cableId={state.fiberInspectorId}
        open={Boolean(state.fiberInspectorId)}
        onClose={appController.closeFiberInspector}
      />
      <SplitterInspectorIsland
        deviceId={state.splitterPayload?.deviceId ?? null}
        opts={state.splitterPayload?.opts ?? null}
        open={Boolean(state.splitterPayload)}
        onClose={appController.closeSplitterInspector}
      />
      <ArmarioPropsIsland
        armarioId={state.armarioPropsId}
        open={Boolean(state.armarioPropsId)}
        onClose={appController.closeArmarioProps}
      />
      <CableExtremosModalIsland
        extremosPayload={state.cableExtremosPayload}
        reservaPromptPayload={state.reservaPromptPayload}
        onCloseExtremos={appController.closeCableExtremos}
        onCloseReservaPrompt={appController.closeReservaPrompt}
      />
      <TypePickerIsland
        payload={state.typePickerPayload}
        onClose={appController.closeTypePicker}
      />
      <PopOtdrModalIsland
        payload={state.popOtdrPayload}
        onClose={appController.closePopOtdr}
      />
      <DiagramaOtdrModalIsland
        payload={state.diagramaOtdrPayload}
        onClose={appController.closeDiagramaOtdr}
      />
      <DiagramaSplitterPickerIsland
        payload={state.diagramaSplitterPickerPayload}
        onClose={appController.closeDiagramaSplitterPicker}
      />
      <DiagramaCablePickerIsland
        payload={state.diagramaCablePickerPayload}
        onClose={appController.closeDiagramaCablePicker}
      />
      <DynModalIsland payload={state.dynModalPayload} onClose={appController.closeDynModal} />
      <EquipoEditModalIsland
        payload={state.equipoEditPayload}
        onClose={appController.closeDynModal}
      />
      <MapOltCableModalIsland
        payload={state.mapOltCablePayload}
        onClose={appController.closeDynModal}
      />
      <DynViewCablePropsModalIsland
        payload={state.dynViewCablePropsPayload}
        onClose={appController.closeDynModal}
      />
      <GabineteModalIsland
        payload={state.gabineteModalPayload}
        onClose={appController.closeDynModal}
      />
      <CableEntradaModalIsland
        payload={state.cableEntradaPayload}
        onClose={appController.closeDynModal}
      />
      <MoveEquipmentModalIsland
        payload={state.moveEquipmentPayload}
        onClose={appController.closeDynModal}
      />
      <VecinosModalIsland
        payload={state.vecinosModalPayload}
        onClose={appController.closeVecinosModal}
      />
      <InicioFinFibraModalIsland
        payload={state.inicioFinFibraPayload}
        onClose={appController.closeInicioFinFibraModal}
      />
      <ResumenPotenciaModalIsland
        payload={state.resumenPotenciaPayload}
        onClose={appController.closeResumenPotenciaModal}
      />
      <OtdrCajaModalIsland
        payload={state.otdrCajaPayload}
        onClose={appController.closeOtdrCajaModal}
      />
      <ConexionFusionModalIsland
        payload={state.conexionFusionPayload}
        onClose={appController.closeConexionFusion}
      />
      <SplitterPickerModalIsland
        payload={state.splitterPickerPayload}
        onClose={appController.closeSplitterPicker}
      />
      <CablePickerModalIsland
        payload={state.cablePickerPayload}
        onClose={appController.closeCablePicker}
      />
      <EquipoPickerModalIsland
        payload={state.equipoPickerPayload}
        onClose={appController.closeEquipoPicker}
      />
      <SwitchPickerModalIsland
        payload={state.switchPickerPayload}
        onClose={appController.closeSwitchPicker}
      />
      <LayersIsland />
      {typeof document !== "undefined"
        ? createPortal(<DiagramaModalIsland />, document.body)
        : null}
    </>
  )
}
