import React, { useCallback, useEffect, useRef, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PanelShell } from "@/components/ui/panel-shell"
import { Separator } from "@/components/ui/separator"
import { HerramientasDockPanel } from "@/islands/HerramientasRedIsland"
import { ObjetosDockFooter, ObjetosDockPanel } from "@/islands/ObjectDockIsland"
import { useCanWrite } from "@/islands/useCanWrite"
import { useHerramientasRed } from "@/islands/useHerramientasRed"
import { useObjectDock } from "@/islands/useObjectDock"
import { ETIQUETA_TIPOS } from "@/lib/labels/labelVisibility"
import { useLabelVisibility } from "@/lib/labels/useLabelVisibility"
import {
  closeDockPanel,
  getMapToolsDockItem,
  MAP_TOOLS_DOCK_ITEMS,
  toggleDockPanel,
  type MapToolsDockPanel,
} from "@/lib/map/mapToolsDock"
import {
  HabladorElementIcon,
  ICON_SIZES,
  IconAdd,
  IconEtiquetas,
  IconEye,
  IconEyeOff,
  IconWrench,
} from "@/lib/ui/icons"
import { Z_CLASS } from "@/lib/ui/zLayers"
import { cn } from "@/lib/utils"

function renderDockIcon(key: MapToolsDockPanel): React.ReactNode {
  if (key === "herramientas") return <IconWrench size={ICON_SIZES.md} aria-hidden="true" />
  if (key === "objetos") return <IconAdd size={ICON_SIZES.md} aria-hidden="true" />
  return <IconEtiquetas size={ICON_SIZES.md} aria-hidden="true" />
}

/**
 * Dock vertical fijo a la izquierda (fuera de `#sidebar-navy`) con 3 botones
 * distanciados (Herramientas, Objetos y Etiquetas) que despliegan hacia la
 * derecha un único panel deslizante sobre `PanelShell`.
 *
 * Los hooks y portales de Herramientas y Objetos viven aquí arriba para que
 * las mediciones, polígonos, ToolPopup e InformeModal sigan activos aunque el
 * panel deslizante se cierre.
 */
export const MapToolsDockIsland: React.FC = () => {
  const canWrite = useCanWrite()
  const [activePanel, setActivePanel] = useState<MapToolsDockPanel | null>(null)
  const dockRef = useRef<HTMLDivElement | null>(null)
  const panelWrapRef = useRef<HTMLDivElement | null>(null)

  const closePanel = useCallback(() => {
    setActivePanel(closeDockPanel())
  }, [])

  const herramientas = useHerramientasRed({ onClosePanel: closePanel })
  const objetos = useObjectDock({ onCategoryChosen: closePanel, onSavedAll: closePanel })
  const etiquetas = useLabelVisibility()

  const effectivePanel: MapToolsDockPanel | null =
    !canWrite && activePanel === "objetos" ? null : activePanel

  const handleToggle = useCallback(
    (panel: MapToolsDockPanel) => {
      setActivePanel((current) => toggleDockPanel(current, panel, canWrite))
    },
    [canWrite]
  )

  useEffect(() => {
    if (!effectivePanel) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null
      if (!target) return
      if (dockRef.current?.contains(target)) return
      if (panelWrapRef.current?.contains(target)) return
      setActivePanel(null)
    }
    window.addEventListener("pointerdown", onPointerDown, true)
    return () => window.removeEventListener("pointerdown", onPointerDown, true)
  }, [effectivePanel])

  const activeItem = effectivePanel ? getMapToolsDockItem(effectivePanel) : null
  const todasVisibles = etiquetas.visibleCount === etiquetas.totalCount
  const todasOcultas = etiquetas.visibleCount === 0

  const statusBadge =
    effectivePanel === "objetos" && objetos.pending > 0
      ? `${objetos.pending} pend.`
      : effectivePanel === "etiquetas"
        ? `${etiquetas.visibleCount}/${etiquetas.totalCount}`
        : undefined

  const panelFooter =
    effectivePanel === "objetos" ? (
      <ObjetosDockFooter state={objetos} />
    ) : effectivePanel === "etiquetas" ? (
      <div className="flex w-full items-center justify-between gap-2 text-[10.5px] text-slate-500">
        <span>Solo en esta sesión</span>
        <Badge variant={todasOcultas ? "warning" : "optical"}>
          {etiquetas.visibleCount} activas
        </Badge>
      </div>
    ) : undefined

  const isItemActivo = (key: MapToolsDockPanel): boolean => {
    if (key === "herramientas") return herramientas.activo
    if (key === "objetos") return objetos.pending > 0
    return !todasVisibles
  }

  return (
    <>
      <div
        ref={dockRef}
        id="map-tools-dock"
        data-map-tools-dock="true"
        role="toolbar"
        aria-orientation="vertical"
        aria-label="Herramientas del mapa"
        className={cn(
          "fixed left-[48px] top-[64px] flex flex-col gap-3 pointer-events-auto",
          Z_CLASS.mapControls
        )}
      >
        {MAP_TOOLS_DOCK_ITEMS.map((item) => {
          const isOpen = effectivePanel === item.key
          const activo = isItemActivo(item.key)
          const button = (
            <button
              key={item.key}
              type="button"
              id={item.id}
              data-dock-item={item.key}
              data-rail-activo={activo ? "true" : "false"}
              title={item.label}
              aria-label={item.label}
              aria-expanded={isOpen}
              aria-controls="map-tools-dock-panel"
              onClick={() => handleToggle(item.key)}
              className={cn(
                "relative flex h-10 w-10 items-center justify-center border shadow-md transition-colors cursor-pointer",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0085c8]",
                isOpen
                  ? "border-[#0085c8] bg-[#09192d] text-white"
                  : activo
                    ? "border-[#0085c8] bg-sky-50 text-[#0085c8] hover:bg-sky-100"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50 hover:text-[#0085c8]"
              )}
            >
              {renderDockIcon(item.key)}
              {item.key === "objetos" && objetos.pending > 0 && (
                <span
                  className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center border border-white bg-[#0085c8] px-0.5 text-[9px] font-bold leading-none text-white"
                  aria-label={`${objetos.pending} objeto(s) pendientes de guardar`}
                >
                  {objetos.pending}
                </span>
              )}
            </button>
          )

          if (item.key === "objetos") {
            return (
              <div key={item.key} id="object-dock-mount" className="relative">
                {button}
              </div>
            )
          }

          return button
        })}
      </div>

      <div ref={panelWrapRef}>
        <PanelShell
          open={effectivePanel !== null}
          onClose={closePanel}
          side="left"
          eyebrow={activeItem?.eyebrow}
          title={activeItem?.label ?? ""}
          icon={effectivePanel ? renderDockIcon(effectivePanel) : undefined}
          statusBadge={statusBadge}
          closeTitle="Cerrar panel (Esc)"
          widthClassName="w-[250px]"
          zIndexClassName={Z_CLASS.mapControlsPopover}
          className="left-[96px] top-[50px] map-tools-dock-slide-in"
          bodyClassName="p-0 text-xs"
          footer={panelFooter}
        >
          <div id="map-tools-dock-panel" data-dock-panel={effectivePanel ?? ""}>
            {effectivePanel === "herramientas" && (
              <HerramientasDockPanel state={herramientas} />
            )}
            {effectivePanel === "objetos" && (
              <ObjetosDockPanel state={objetos} />
            )}
            {effectivePanel === "etiquetas" && (
              <div
                id="flyout-etiquetas"
                data-etiquetas-panel="true"
                className="flex flex-col gap-2.5 p-2.5 text-slate-800"
              >
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-etiquetas-action="show-all"
                    disabled={todasVisibles}
                    onClick={() => etiquetas.setAll(true)}
                    className="flex-1 px-2 text-[11px]"
                  >
                    <IconEye size={ICON_SIZES.sm} className="mr-1" />
                    Todas
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-etiquetas-action="hide-all"
                    disabled={todasOcultas}
                    onClick={() => etiquetas.setAll(false)}
                    className="flex-1 px-2 text-[11px]"
                  >
                    <IconEyeOff size={ICON_SIZES.sm} className="mr-1" />
                    Ninguna
                  </Button>
                </div>

                <Separator />

                <div
                  role="group"
                  aria-label="Habladores por tipo de elemento"
                  className="flex flex-col gap-1"
                >
                  {ETIQUETA_TIPOS.map((item) => {
                    const checked = etiquetas.visibility[item.key]
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        aria-label={`Etiqueta ${item.label}`}
                        data-etiqueta-toggle={item.key}
                        onClick={() => etiquetas.toggle(item.key)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 border px-2 py-1.5 text-left transition-colors cursor-pointer",
                          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0085c8]",
                          checked
                            ? "border-sky-200 bg-sky-50/60 text-slate-900 hover:bg-sky-50"
                            : "border-slate-200 bg-slate-50/80 text-slate-500 hover:bg-slate-100/80"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center border",
                              checked
                                ? "border-sky-300 bg-white text-[#0085c8]"
                                : "border-slate-200 bg-white text-slate-400"
                            )}
                          >
                            <HabladorElementIcon tipo={item.iconKey} size={ICON_SIZES.sm} />
                          </span>
                          <span className="truncate text-[11.5px] font-semibold">
                            {item.label}
                          </span>
                        </span>

                        <span
                          aria-hidden="true"
                          className={cn(
                            "relative inline-flex h-4 w-7 shrink-0 items-center border transition-colors",
                            checked
                              ? "border-[#0085c8] bg-[#0085c8]"
                              : "border-slate-300 bg-slate-200"
                          )}
                        >
                          <span
                            className={cn(
                              "inline-block h-2.5 w-2.5 bg-white shadow-sm transition-transform",
                              checked ? "translate-x-3.5" : "translate-x-0.5"
                            )}
                          />
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </PanelShell>
      </div>

      {herramientas.portals}
      {objetos.portals}
    </>
  )
}
