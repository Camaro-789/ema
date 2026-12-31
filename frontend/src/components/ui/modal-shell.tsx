import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { ShellHeader } from "@/components/ui/shell-header"
import { cn } from "@/lib/utils"
import { Z_CLASS } from "@/lib/ui/zLayers"

export interface ModalShellProps {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  description?: React.ReactNode
  eyebrow?: React.ReactNode
  icon?: React.ReactNode
  statusBadge?: React.ReactNode
  headerActions?: React.ReactNode
  footer?: React.ReactNode
  /** Ancho máximo del diálogo, p. ej. "w-[480px] max-w-[95vw]". */
  widthClassName?: string
  closeTitle?: string
  contentClassName?: string
  overlayClassName?: string
  bodyClassName?: string
  footerClassName?: string
  children: React.ReactNode
}

/**
 * Motor de diálogos modales sobre Radix Dialog + shadcn/ui.
 * Mantiene portal, Escape, foco y fondo bloqueado; la estética viene de
 * ShellHeader y las clases base de DialogContent.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  open,
  onClose,
  title,
  description,
  eyebrow,
  icon,
  statusBadge,
  headerActions,
  footer,
  widthClassName = "w-[480px] max-w-[95vw]",
  closeTitle = "Cerrar (Esc)",
  contentClassName,
  overlayClassName,
  bodyClassName,
  footerClassName,
  children,
}) => {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "flex flex-col gap-0 overflow-hidden border border-slate-300 bg-white p-0 shadow-2xl duration-100 max-h-[85vh]",
          Z_CLASS.modal,
          widthClassName,
          contentClassName
        )}
        overlayClassName={cn(Z_CLASS.modalOverlay, "bg-slate-950/60 backdrop-blur-[1px]", overlayClassName)}
      >
        <ShellHeader
          eyebrow={eyebrow}
          titleNode={
            <DialogTitle className="text-sm font-bold truncate text-white m-0">
              {title}
            </DialogTitle>
          }
          icon={icon}
          statusBadge={statusBadge}
          headerActions={headerActions}
          onClose={onClose}
          closeTitle={closeTitle}
        />

        {description && (
          <DialogDescription className="sr-only">{description}</DialogDescription>
        )}

        <div className={cn("flex-1 min-h-0 flex flex-col", bodyClassName)}>
          {children}
        </div>

        {footer && (
          <div
            className={cn(
              "p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0",
              footerClassName
            )}
          >
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
