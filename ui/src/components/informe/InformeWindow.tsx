/**
 * InformeWindow.tsx — Marco de ventana tipo escritorio para el modal "Informe".
 *
 * Replica el comportamiento del motor de ventanas compartido (WindowShell):
 * arrastre por la cabecera, minimizar a barra flotante, maximizar/restaurar,
 * cierre con Esc y z-index del contrato de overlays. La estética es la de la
 * ventana "Informe" de OZMap: cabecera azul con el título a la izquierda y la
 * barra de pestañas justo debajo sobre el mismo azul (pestaña activa = bloque
 * blanco con texto azul oscuro).
 */
import React, { useEffect, useRef, useState } from "react"
import { FileText, Minus, Maximize2, Minimize2, X, GripHorizontal } from "lucide-react"
import { cn } from "@/lib/utils"
import type { InformeTabId } from "@/lib/informe/types"

export interface InformeWindowTab {
  id: InformeTabId
  label: string
  count: number
}

export interface InformeWindowProps {
  open: boolean
  onClose: () => void
  /** Título de la cabecera azul (por defecto "Informe"). */
  title?: string
  /** Pestañas opcionales: si se omiten, la ventana no pinta barra de pestañas. */
  tabs?: InformeWindowTab[]
  activeTab?: InformeTabId
  onTabChange?: (id: InformeTabId) => void
  subtitle?: React.ReactNode
  headerActions?: React.ReactNode
  footer?: React.ReactNode
  cargando?: boolean
  /** Controles de cabecera: completo (min/max/cerrar) o compacto (max/cerrar). */
  compactControls?: boolean
  /** Icono a la izquierda del título; `null` lo omite. */
  icon?: React.ReactNode | null
  /** Ancho/alto en px (número) o cualquier valor CSS (p. ej. "auto"). */
  width?: number | string
  height?: number | string
  children: React.ReactNode
}

const Z_WINDOW = "z-[250001]"

export const InformeWindow: React.FC<InformeWindowProps> = ({
  open,
  onClose,
  title = "Informe",
  tabs,
  activeTab,
  onTabChange,
  subtitle,
  headerActions,
  footer,
  cargando = false,
  compactControls = false,
  icon,
  width = 1240,
  height = 700,
  children,
}) => {
  const [minimized, setMinimized] = useState(false)
  const [maximized, setMaximized] = useState(false)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)

  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    if (open) {
      setMinimized(false)
      setPos({ x: 0, y: 0 })
    }
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      // Si hay un diálogo Radix encima (confirmar eliminación) manda ese diálogo.
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open) return null

  const onHeaderPointerDown = (e: React.PointerEvent) => {
    if (maximized || minimized || (e.target as HTMLElement).closest("button")) return
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    }
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return
      setPos({
        x: dragRef.current.origX + (ev.clientX - dragRef.current.startX),
        y: dragRef.current.origY + (ev.clientY - dragRef.current.startY),
      })
    }
    const onUp = () => {
      dragRef.current = null
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
  }

  if (minimized) {
    return (
      <div
        className={cn(
          "fixed bottom-4 right-6 w-80 bg-[#5B9BD5] text-white border border-[#3f7cb5] shadow-2xl flex items-center justify-between px-3.5 py-2.5 select-none",
          Z_WINDOW
        )}
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          title="Restaurar ventana"
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wide truncate">Informe</span>
        </button>
        <div className="flex items-center gap-1 shrink-0 ml-2">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="w-7 h-7 flex items-center justify-center bg-white/15 text-white hover:bg-white/30 transition-colors cursor-pointer"
            title="Restaurar ventana"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center bg-white/15 text-white hover:bg-red-600 transition-colors cursor-pointer"
            title="Cerrar ventana"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    )
  }

  const windowStyle: React.CSSProperties = maximized
    ? {
        position: "fixed",
        inset: "12px",
        width: "auto",
        height: "auto",
        maxWidth: "none",
        maxHeight: "none",
      }
    : {
        position: "fixed",
        left: "50%",
        top: "50%",
        width: typeof width === "number" ? `${width}px` : width,
        height: typeof height === "number" ? `${height}px` : height,
        maxWidth: "calc(100vw - 40px)",
        maxHeight: "calc(100vh - 60px)",
        transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
      }

  const tabsLista = tabs || []

  return (
    <div
      style={windowStyle}
      role="dialog"
      aria-label={title}
      className={cn(
        "bg-white border border-[#3f7cb5] shadow-2xl flex flex-col overflow-hidden text-[#141414]",
        Z_WINDOW
      )}
    >
      {/* Cabecera azul tipo escritorio */}
      <header
        onPointerDown={onHeaderPointerDown}
        onDoubleClick={() => setMaximized((m) => !m)}
        className="bg-[#5B9BD5] text-white flex items-center justify-between gap-3 px-3 py-1.5 shrink-0 select-none cursor-move border-b border-[#4a88c2]"
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon === null ? null : icon ?? <FileText className="w-4 h-4 shrink-0" />}
          <h2 className="text-sm font-bold truncate m-0 leading-tight">{title}</h2>
          {subtitle && (
            <span className="text-[10.5px] font-mono text-white/85 truncate ml-1">{subtitle}</span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {headerActions}
          {!compactControls && (
            <button
              type="button"
              onClick={() => setMinimized(true)}
              className="w-7 h-7 flex items-center justify-center bg-white/15 text-white hover:bg-white/30 transition-colors cursor-pointer"
              title="Minimizar ventana"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMaximized((m) => !m)}
            className="w-7 h-7 flex items-center justify-center bg-white/15 text-white hover:bg-white/30 transition-colors cursor-pointer"
            title={maximized ? "Restaurar tamaño" : "Maximizar ventana"}
          >
            {maximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center bg-white/15 text-white hover:bg-red-600 transition-colors cursor-pointer"
            title="Cerrar ventana (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Barra de pestañas sobre fondo azul (sólo si la ventana define pestañas) */}
      {tabsLista.length > 0 && (
        <div
          className="bg-[#5B9BD5] flex items-end gap-px px-2 pt-1 overflow-x-auto shrink-0"
          role="tablist"
          aria-label="Tipos de elemento del informe"
        >
          {tabsLista.map((tab) => {
            const activa = tab.id === activeTab
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activa}
                data-state={activa ? "active" : "inactive"}
                onClick={() => onTabChange?.(tab.id)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap select-none border-t border-l border-r transition-colors cursor-pointer",
                  activa
                    ? "bg-white text-[#1F4E79] border-white"
                    : "bg-[#4A88C2] text-white/90 border-[#4A88C2] hover:bg-[#5596d0]"
                )}
                title={tab.label}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "px-1 font-mono text-[10px] leading-4",
                    activa ? "bg-[#e6f3fb] text-[#1F4E79]" : "bg-white/20 text-white"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* Cuerpo */}
      <div className="relative flex-1 min-h-0 flex flex-col bg-white">
        {children}
        {cargando && (
          <div className="absolute inset-0 bg-white/70 flex items-center justify-center z-10">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#1F4E79]">
              <GripHorizontal className="w-4 h-4 animate-pulse" /> Consultando el polígono…
            </span>
          </div>
        )}
      </div>

      {/* Barra inferior de acciones */}
      {footer && (
        <footer className="px-3 py-2 bg-[#f8fafc] border-t border-[#e2e8f0] flex items-center justify-end gap-1.5 shrink-0">
          {footer}
        </footer>
      )}
    </div>
  )
}
