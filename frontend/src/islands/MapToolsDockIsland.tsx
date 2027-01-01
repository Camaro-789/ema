import React, { useCallback, useEffect, useRef, useState } from "react"
import { PanelShell } from "@/components/ui/panel-shell"
import { useCanWrite } from "@/islands/useCanWrite"
import {
  closeDockPanel,
  getMapToolsDockItem,
  MAP_TOOLS_DOCK_ITEMS,
  toggleDockPanel,
  type MapToolsDockPanel,
} from "@/lib/map/mapToolsDock"
import { ICON_SIZES, IconAdd, IconEtiquetas, IconWrench } from "@/lib/ui/icons"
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
 */
export const MapToolsDockIsland: React.FC = () => {
  const canWrite = useCanWrite()
  const [activePanel, setActivePanel] = useState<MapToolsDockPanel | null>(null)
  const dockRef = useRef<HTMLDivElement | null>(null)
  const panelWrapRef = useRef<HTMLDivElement | null>(null)

  const effectivePanel: MapToolsDockPanel | null =
    !canWrite && activePanel === "objetos" ? null : activePanel

  const closePanel = useCallback(() => {
    setActivePanel(closeDockPanel())
  }, [])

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
          const button = (
            <button
              key={item.key}
              type="button"
              id={item.id}
              data-dock-item={item.key}
              data-rail-activo="false"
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
                  : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50 hover:text-[#0085c8]"
              )}
            >
              {renderDockIcon(item.key)}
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
          closeTitle="Cerrar panel (Esc)"
          widthClassName="w-[250px]"
          zIndexClassName={Z_CLASS.mapControlsPopover}
          className="left-[96px] top-[50px] map-tools-dock-slide-in"
          bodyClassName="p-0 text-xs"
        >
          <div id="map-tools-dock-panel" data-dock-panel={effectivePanel ?? ""}>
            {activeItem && (
              <div id={activeItem.panelId} className="p-3 text-slate-600">
                {activeItem.label}
              </div>
            )}
          </div>
        </PanelShell>
      </div>
    </>
  )
}
