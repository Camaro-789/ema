import * as React from "react"
import { IconClose as X } from "@/lib/ui/icons"
import { cn } from "@/lib/utils"

export interface ShellHeaderProps {
  title?: React.ReactNode
  /** Nodo de título propio (p. ej. DialogTitle de Radix para accesibilidad). */
  titleNode?: React.ReactNode
  eyebrow?: React.ReactNode
  subtitle?: React.ReactNode
  icon?: React.ReactNode
  iconVariant?: "tile" | "plain"
  statusBadge?: React.ReactNode
  headerActions?: React.ReactNode
  /** Controles derechos propios; si se omite y hay onClose, se pinta el botón cerrar estándar. */
  controls?: React.ReactNode
  onClose?: () => void
  closeTitle?: string
  onPointerDown?: React.PointerEventHandler<HTMLElement>
  onDoubleClick?: React.MouseEventHandler<HTMLElement>
  className?: string
  leftClassName?: string
  titleClassName?: string
  closeClassName?: string
  /** Cabecera reducida para menús/popups flotantes. */
  compact?: boolean
}

/**
 * Cabecera navy OZMap compartida por WindowShell, PanelShell y ModalShell.
 * Un solo lugar define colores, icono, jerarquía y botón de cierre.
 */
export const ShellHeader: React.FC<ShellHeaderProps> = ({
  title,
  titleNode,
  eyebrow,
  subtitle,
  icon,
  iconVariant = "tile",
  statusBadge,
  headerActions,
  controls,
  onClose,
  closeTitle = "Cerrar",
  onPointerDown,
  onDoubleClick,
  className,
  leftClassName,
  titleClassName,
  closeClassName,
  compact = false,
}) => {
  return (
    <header
      className={cn(
        "window-shell-header bg-[#09192d] text-white flex items-center justify-between gap-3 border-b border-slate-800 shrink-0 select-none",
        compact ? "px-3 py-2" : "px-3.5 py-2.5",
        className
      )}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
    >
      <div className={cn("flex items-center min-w-0", compact ? "gap-2" : "gap-2.5", leftClassName)}>
        {icon &&
          (iconVariant === "plain" ? (
            icon
          ) : (
            <span
              className={cn(
                "flex items-center justify-center shrink-0 bg-cyan-500/20 text-cyan-400 border border-cyan-500/30",
                compact ? "w-6 h-6" : "w-8 h-8"
              )}
            >
              {icon}
            </span>
          ))}
        <div className="min-w-0">
          {eyebrow && (
            <div
              className={cn(
                "font-bold uppercase tracking-wider text-cyan-400 truncate leading-tight",
                compact ? "text-[9.5px]" : "text-[10px]"
              )}
            >
              {eyebrow}
            </div>
          )}
          <div className="flex items-center gap-2 min-w-0">
            {titleNode ?? (
              <h2
                className={cn(
                  "font-bold truncate text-white m-0",
                  compact ? "text-xs" : "text-sm",
                  titleClassName
                )}
              >
                {title}
              </h2>
            )}
            {statusBadge}
          </div>
          {subtitle && (
            <div
              className={cn(
                "text-slate-300 font-mono truncate mt-0.5",
                compact ? "text-[10px]" : "text-[10.5px]"
              )}
            >
              {subtitle}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {headerActions}
        {controls ? (
          controls
        ) : onClose ? (
          <button
            type="button"
            onClick={onClose}
            data-shell-close="true"
            className={cn(
              "flex items-center justify-center bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition-colors",
              compact ? "w-6 h-6" : "w-7 h-7",
              closeClassName
            )}
            title={closeTitle}
          >
            <X className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
          </button>
        ) : null}
      </div>
    </header>
  )
}
