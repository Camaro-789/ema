import * as React from "react"
import { ShellHeader } from "@/components/ui/shell-header"
import { cn } from "@/lib/utils"
import { Z_CLASS } from "@/lib/ui/zLayers"

export interface ToolPopupProps {
  /** Identificador estable para pruebas y automatización (data-shell). */
  shell: string
  icon?: React.ReactNode
  eyebrow?: React.ReactNode
  title: React.ReactNode
  subtitle?: React.ReactNode
  statusBadge?: React.ReactNode
  headerActions?: React.ReactNode
  onClose?: () => void
  closeTitle?: string
  className?: string
  children: React.ReactNode
  footer?: React.ReactNode
}

/**
 * Ventana flotante de herramienta de mapa (misma jerarquía visual que la
 * linterna de trazabilidad y el resultado OTDR): fija abajo a la derecha,
 * cabecera navy compartida (`ShellHeader`) y cuerpo blanco con los tokens
 * OZMap. No usa HTML imperativo: todo el contenido lo pinta React.
 */
export const ToolPopup: React.FC<ToolPopupProps> = ({
  shell,
  icon,
  eyebrow,
  title,
  subtitle,
  statusBadge,
  headerActions,
  onClose,
  closeTitle = "Cerrar",
  className,
  children,
  footer,
}) => (
  <div
    data-shell={shell}
    className={cn(
      "fixed bottom-4 right-4 w-[360px] max-w-[calc(100vw-32px)] pointer-events-auto select-none",
      Z_CLASS.popoverElevated,
      className
    )}
  >
    <div className="bg-white border border-slate-300 shadow-2xl overflow-hidden">
      <ShellHeader
        compact
        icon={icon}
        eyebrow={eyebrow}
        title={title}
        subtitle={subtitle}
        statusBadge={statusBadge}
        headerActions={headerActions}
        onClose={onClose}
        closeTitle={closeTitle}
      />
      <div className="p-3 bg-white flex flex-col gap-2 text-xs">{children}</div>
      {footer && (
        <div className="px-3 pb-3 flex items-center justify-end gap-2 bg-white">{footer}</div>
      )}
    </div>
  </div>
)
