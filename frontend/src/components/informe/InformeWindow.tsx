/**
 * InformeWindow.tsx — Marco de ventana del modal "Informe".
 *
 * Ya no replica el chrome por su cuenta: delega en `WindowShell` (arrastre,
 * minimizar, maximizar, foco atrapado, Escape coordinado y tokens de z-index).
 * Encima del cuerpo pinta la barra de pestañas del informe; el resto del
 * contenido y el footer los aportan `InformeModal` y `ModificarAtributoModal`.
 */
import React from "react"
import { IconFileText as FileText, IconGrip as GripHorizontal } from "@/lib/ui/icons"
import { WindowShell } from "@/components/ui/window-shell"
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
  /** Título de la cabecera (por defecto "Informe"). */
  title?: string
  /** Pestañas opcionales: si se omiten, la ventana no pinta barra de pestañas. */
  tabs?: InformeWindowTab[]
  activeTab?: InformeTabId
  onTabChange?: (id: InformeTabId) => void
  subtitle?: React.ReactNode
  headerActions?: React.ReactNode
  footer?: React.ReactNode
  cargando?: boolean
  /** Compatibilidad: el shell estándar siempre permite minimizar. */
  compactControls?: boolean
  /** Icono a la izquierda del título; `null` usa el grip estándar del shell. */
  icon?: React.ReactNode | null
  /** Ancho/alto en px (número) o cualquier valor CSS (p. ej. "auto"). */
  width?: number | string
  height?: number | string
  children: React.ReactNode
}

function aMedida(valor: number | string | undefined): string | undefined {
  if (valor == null) return undefined
  if (typeof valor === "number") return `${valor}px`
  return valor === "auto" ? undefined : valor
}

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
  icon,
  width = 1240,
  height = 700,
  children,
}) => {
  const tabsLista = tabs || []
  const icono =
    icon === null
      ? undefined
      : icon ?? <FileText className="w-4 h-4 text-[#38bdf8] shrink-0" />

  return (
    <WindowShell
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      icon={icono}
      iconVariant="plain"
      headerActions={headerActions}
      footerLeft={footer}
      defaultWidth={aMedida(width) ?? "1240px"}
      defaultHeight={aMedida(height)}
    >
      {tabsLista.length > 0 && (
        <div
          className="flex shrink-0 items-end gap-1 overflow-x-auto border-b border-slate-200 bg-slate-100 px-2 pt-1.5"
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
                title={tab.label}
                className={cn(
                  "-mb-px flex items-center gap-1.5 whitespace-nowrap border border-b-0 px-2.5 py-1.5 text-[11px] font-semibold transition-colors select-none cursor-pointer",
                  activa
                    ? "border-slate-200 bg-white text-[#0085c8]"
                    : "border-transparent bg-transparent text-slate-600 hover:bg-white/60 hover:text-slate-800"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "px-1 font-mono text-[10px] leading-4",
                    activa ? "bg-[#e6f3fb] text-[#0085c8]" : "bg-slate-200 text-slate-600"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col bg-white">
        {children}
        {cargando && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#1F4E79]">
              <GripHorizontal className="h-4 w-4 animate-pulse" /> Consultando el polígono…
            </span>
          </div>
        )}
      </div>
    </WindowShell>
  )
}
