import React, { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { ShellHeader } from "@/components/ui/shell-header"
import { cn } from "@/lib/utils"
import {
  GripHorizontal,
  Minus,
  Maximize2,
  Minimize2,
  X,
  Save,
  Loader2,
  Check,
} from "lucide-react"

export interface WindowShellProps {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  subtitle?: string
  statusBadge?: string
  icon?: React.ReactNode
  iconVariant?: "tile" | "plain"
  headerActions?: React.ReactNode
  feedback?: { type: "ok" | "err"; msg: string } | null
  footerLeft?: React.ReactNode
  onSave?: () => void
  saving?: boolean
  saveLabel?: string
  closeLabel?: string
  defaultWidth?: string
  defaultHeight?: string
  backdrop?: boolean
  zIndexClassName?: string
  zIndex?: number
  initialOffsetX?: number
  initialOffsetY?: number
  backdropClassName?: string
  children: React.ReactNode
}

export const WindowShell: React.FC<WindowShellProps> = ({
  open,
  onClose,
  title,
  eyebrow,
  subtitle,
  statusBadge,
  icon,
  iconVariant = "plain",
  headerActions,
  feedback,
  footerLeft,
  onSave,
  saving = false,
  saveLabel = "Guardar Cambios",
  closeLabel = "Cerrar",
  defaultWidth = "580px",
  defaultHeight,
  backdrop = false,
  zIndexClassName = "z-[250001]",
  zIndex,
  initialOffsetX = 0,
  initialOffsetY = 0,
  backdropClassName = "z-[250000]",
  children,
}) => {
  const [minimized, setMinimized] = useState(false)
  const [maximized, setMaximized] = useState(false)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)

  const resetKey = open ? `${String(title ?? "")}|${initialOffsetX}|${initialOffsetY}` : null
  const [prevResetKey, setPrevResetKey] = useState(resetKey)
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey)
    if (open) {
      setMinimized(false)
      setPos({ x: initialOffsetX, y: initialOffsetY })
    }
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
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

  // Modo Minimizado: Barra flotante compacta en la esquina inferior derecha
  if (minimized) {
    return (
      <div
        style={zIndex != null ? { zIndex } : undefined}
        className={cn(
          "fixed bottom-4 right-6 w-80 bg-[#09192d] text-white border border-[#1e293b] shadow-2xl flex items-center justify-between px-3.5 py-2.5 select-none",
          zIndexClassName
        )}
      >
        <div
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer"
          title="Restaurar ventana"
        >
          {icon || <GripHorizontal className="w-4 h-4 text-[#38bdf8] shrink-0" />}
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wide truncate text-white">
              {title}
            </div>
            {subtitle && (
              <div className="text-[10px] text-slate-300 font-mono truncate">
                {subtitle}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0 ml-2">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-[#0085c8] hover:text-white transition-colors"
            title="Restaurar ventana"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-red-600 hover:text-white transition-colors"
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
    : backdrop
      ? {
          position: "fixed",
          left: "50%",
          top: "50%",
          width: defaultWidth,
          height: defaultHeight,
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "calc(100vh - 48px)",
          transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
        }
      : {
          position: "fixed",
          left: "50%",
          top: "50%",
          width: defaultWidth,
          height: defaultHeight,
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "calc(100vh - 84px)",
          transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
          resize: "both",
        }

  return (
    <>
      {backdrop && (
        <div
          onClick={onClose}
          className={cn(
            "fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]",
            backdropClassName
          )}
        />
      )}
      <div
        style={zIndex != null ? { ...windowStyle, zIndex } : windowStyle}
        className={cn(
          "pointer-events-auto bg-white border border-[#cbd5e1] shadow-2xl flex flex-col overflow-hidden text-[#141414]",
          zIndexClassName
        )}
      >
        {/* Cabecera Estándar Navy OZMap (misma cabecera que PanelShell / ModalShell) */}
        <ShellHeader
          className="px-4 cursor-move border-[#1e293b]"
          icon={icon || <GripHorizontal className="w-4 h-4 text-[#38bdf8] shrink-0" />}
          iconVariant={iconVariant}
          title={title}
          eyebrow={eyebrow}
          titleClassName="text-xs font-bold uppercase tracking-wide truncate text-white m-0"
          statusBadge={
            statusBadge ? (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">
                {statusBadge}
              </span>
            ) : null
          }
          subtitle={subtitle}
          headerActions={headerActions}
          onPointerDown={onHeaderPointerDown}
          onDoubleClick={() => setMaximized((m) => !m)}
          controls={
            <>
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition-colors"
                title="Minimizar ventana"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMaximized((m) => !m)}
                className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition-colors"
                title={maximized ? "Restaurar tamaño" : "Maximizar ventana"}
              >
                {maximized ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-red-600 hover:text-white transition-colors"
                title="Cerrar ventana (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          }
        />

        {/* Barra de notificación opcional */}
        {feedback && (
          <div
            className={`px-4 py-2 text-xs font-medium flex items-center gap-2 border-b shrink-0 ${
              feedback.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-red-50 text-red-800 border-red-200"
            }`}
          >
            {feedback.type === "ok" ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <X className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* Cuerpo de la Ventana */}
        <div className="flex-1 flex flex-col min-h-0 bg-white overflow-hidden">
          {children}
        </div>

        {/* Pie Fijo Estándar (Footer con acciones + Cerrar / Guardar) */}
        <footer className="px-4 py-2.5 bg-[#f8fafc] border-t border-[#e2e8f0] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-[11px] text-[#64748b]">
            {footerLeft}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="rounded-none h-8 px-3 text-xs border-[#cbd5e1] bg-white text-[#141414] hover:bg-[#f1f5f9]"
            >
              {closeLabel}
            </Button>
            {onSave && (
              <Button
                type="button"
                size="sm"
                onClick={onSave}
                disabled={saving}
                className="rounded-none h-8 px-3.5 text-xs bg-[#0085c8] hover:bg-[#006fa8] text-white font-semibold gap-1.5"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{saveLabel}</span>
              </Button>
            )}
          </div>
        </footer>
      </div>
    </>
  )
}
