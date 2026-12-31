import * as React from "react"
import { ShellHeader } from "@/components/ui/shell-header"
import { cn } from "@/lib/utils"
import { useShellLayer } from "@/lib/ui/shellStack"
import { Z_CLASS } from "@/lib/ui/zLayers"

const noop = (): void => undefined

export interface PopupShellProps {
  open?: boolean
  onClose?: () => void
  title: React.ReactNode
  eyebrow?: React.ReactNode
  subtitle?: React.ReactNode
  icon?: React.ReactNode
  statusBadge?: React.ReactNode
  headerActions?: React.ReactNode
  footer?: React.ReactNode
  /** Coordenadas de pantalla para posicionar el popup (se acotan al viewport). */
  x?: number
  y?: number
  width?: number
  /** "bottom-center" ancla el popup encima del punto (estilo globo del mapa). */
  anchor?: "top-left" | "bottom-center"
  closeTitle?: string
  zIndexClassName?: string
  className?: string
  bodyClassName?: string
  footerClassName?: string
  closeOnOutsideClick?: boolean
  closeOnEscape?: boolean
  children: React.ReactNode
}

/**
 * Popup/menú flotante anclado a coordenadas de pantalla.
 * Usa la misma cabecera navy y tokens que PanelShell/ModalShell, con cierre
 * por Escape y clic fuera.
 */
export const PopupShell: React.FC<PopupShellProps> = ({
  open = true,
  onClose,
  title,
  eyebrow,
  subtitle,
  icon,
  statusBadge,
  headerActions,
  footer,
  x,
  y,
  width,
  anchor = "top-left",
  closeTitle = "Cerrar (Esc)",
  zIndexClassName = Z_CLASS.popup,
  className,
  bodyClassName = "p-2.5",
  footerClassName,
  closeOnOutsideClick = true,
  closeOnEscape = true,
  children,
}) => {
  const ref = React.useRef<HTMLDivElement | null>(null)
  const anchored = typeof x === "number" && typeof y === "number"
  const menuWidth = width ?? 264
  const [medida, setMedida] = React.useState({ w: menuWidth, h: 0 })

  React.useLayoutEffect(() => {
    if (!open || !anchored) return
    const el = ref.current
    if (!el) return
    const actualizar = () => {
      const w = el.offsetWidth || menuWidth
      const h = el.offsetHeight || 0
      setMedida((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    actualizar()
    if (typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(actualizar)
    ro.observe(el)
    return () => ro.disconnect()
  }, [open, anchored, menuWidth, x, y, width])

  const left = anchored
    ? Math.max(
        8,
        Math.min(
          anchor === "bottom-center" ? (x as number) - medida.w / 2 : (x as number),
          window.innerWidth - medida.w - 8
        )
      )
    : undefined
  const top = anchored
    ? Math.max(
        8,
        Math.min(
          anchor === "bottom-center"
            ? (y as number) - medida.h - 12
            : (y as number),
          window.innerHeight - Math.max(medida.h, 120) - 8
        )
      )
    : undefined

  // Escape coordinado: solo responde la capa superior y respeta closeOnEscape,
  // los Select/menús de Radix y los ModalShell abiertos por encima.
  useShellLayer(open && Boolean(onClose), onClose ?? noop, closeOnEscape)

  React.useEffect(() => {
    if (!open || !onClose || !closeOnOutsideClick) return
    const onPointerDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose()
      }
    }
    window.addEventListener("mousedown", onPointerDown)
    return () => window.removeEventListener("mousedown", onPointerDown)
  }, [open, onClose, closeOnOutsideClick])

  if (!open) return null

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={typeof title === "string" ? title : undefined}
      data-shell="popup"
      style={
        anchored
          ? {
              left: `${left}px`,
              top: `${top}px`,
              width: `${menuWidth}px`,
              maxHeight: `calc(100vh - ${Math.max(8, top as number)}px - 8px)`,
            }
          : width
            ? { width: `${width}px` }
            : undefined
      }
      className={cn(
        "bg-white border border-[#cbd5e1] shadow-2xl select-none overflow-hidden text-xs flex flex-col pointer-events-auto",
        anchored && "fixed",
        zIndexClassName,
        className
      )}
      onContextMenu={(e) => e.preventDefault()}
    >
      <ShellHeader
        compact
        eyebrow={eyebrow}
        title={title}
        subtitle={subtitle}
        icon={icon}
        statusBadge={statusBadge}
        headerActions={headerActions}
        onClose={onClose}
        closeTitle={closeTitle}
      />

      <div className={cn("flex-1 min-h-0 overflow-y-auto", bodyClassName)}>
        {children}
      </div>

      {footer && (
        <div
          className={cn(
            "p-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0",
            footerClassName
          )}
        >
          {footer}
        </div>
      )}
    </div>
  )
}
