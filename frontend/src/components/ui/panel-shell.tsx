import * as React from "react"
import { cn } from "@/lib/utils"
import { ShellHeader } from "@/components/ui/shell-header"
import { useShellLayer } from "@/lib/ui/shellStack"
import { Z_CLASS } from "@/lib/ui/zLayers"

export interface PanelShellProps {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  eyebrow?: React.ReactNode
  subtitle?: React.ReactNode
  icon?: React.ReactNode
  statusBadge?: React.ReactNode
  headerActions?: React.ReactNode
  /** Franja fija bajo la cabecera (p. ej. Tabs); no hace scroll con el cuerpo. */
  subHeader?: React.ReactNode
  footer?: React.ReactNode
  side?: "right" | "left"
  widthClassName?: string
  zIndexClassName?: string
  closeTitle?: string
  compactHeader?: boolean
  className?: string
  bodyClassName?: string
  footerClassName?: string
  children: React.ReactNode
}

/**
 * Motor de paneles laterales (inspectores / propiedades).
 * Cabecera, cuerpo con scroll y footer fijo con el mismo lenguaje visual.
 */
export const PanelShell: React.FC<PanelShellProps> = ({
  open,
  onClose,
  title,
  eyebrow,
  subtitle,
  icon,
  statusBadge,
  headerActions,
  subHeader,
  footer,
  side = "right",
  widthClassName = "w-[420px] sm:w-[460px]",
  zIndexClassName = Z_CLASS.modal,
  closeTitle = "Cerrar (Esc)",
  compactHeader = false,
  className,
  bodyClassName = "p-4 text-xs",
  footerClassName,
  children,
}) => {
  // Escape coordinado: solo cierra si esta capa es la superior y no hay un
  // Select/menú Radix ni un ModalShell abierto por encima.
  useShellLayer(open, onClose)

  if (!open) return null

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label={typeof title === "string" ? title : undefined}
      data-shell="panel"
      className={cn(
        "fixed top-0 bottom-0 bg-white border-slate-300 shadow-2xl flex flex-col pointer-events-auto select-none text-[#141414]",
        side === "right" ? "right-0 border-l" : "left-0 border-r",
        widthClassName,
        zIndexClassName,
        className
      )}
    >
      <ShellHeader
        compact={compactHeader}
        eyebrow={eyebrow}
        title={title}
        subtitle={subtitle}
        icon={icon}
        statusBadge={statusBadge}
        headerActions={headerActions}
        onClose={onClose}
        closeTitle={closeTitle}
      />

      {subHeader && <div className="shrink-0">{subHeader}</div>}

      <div className={cn("flex-1 min-h-0 overflow-y-auto", bodyClassName)}>
        {children}
      </div>

      {footer && (
        <footer
          className={cn(
            "p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0",
            footerClassName
          )}
        >
          {footer}
        </footer>
      )}
    </aside>
  )
}
