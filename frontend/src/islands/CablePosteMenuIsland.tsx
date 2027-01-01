import React from "react"
import { PopupShell } from "@/components/ui/popup-shell"
import { Z_CLASS } from "@/lib/ui/zLayers"
import { IconAnchor as Anchor, IconCircleDot as CircleDot } from "@/lib/ui/icons"

export interface CablePosteMenuPayload {
  x: number
  y: number
  nombre: string
  esArmario: boolean
  onAnclar: () => void
  onPaso: () => void
}

interface CablePosteMenuIslandProps {
  payload: CablePosteMenuPayload | null
  onClose: () => void
}

export const CablePosteMenuIsland: React.FC<CablePosteMenuIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null

  const ejecutar = (accion: "anclar" | "paso") => {
    const cb = accion === "anclar" ? payload.onAnclar : payload.onPaso
    onClose()
    cb()
  }

  return (
    <PopupShell
      open
      onClose={onClose}
      x={payload.x}
      y={payload.y}
      width={240}
      zIndexClassName={Z_CLASS.popup}
      eyebrow="Trazado de cable"
      title={payload.nombre}
      icon={<Anchor className="w-3.5 h-3.5" />}
      closeTitle="Cerrar menú"
      bodyClassName="p-1"
    >
      <div className="flex flex-col">
        <button
          type="button"
          onClick={() => ejecutar("anclar")}
          className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-100 text-left transition-colors"
        >
          <Anchor className="w-3.5 h-3.5 text-[#0085c8] shrink-0" />
          <span>
            {payload.esArmario
              ? "Anclar al armario (con reserva)"
              : "Anclar al poste (con reserva)"}
          </span>
        </button>
        <button
          type="button"
          onClick={() => ejecutar("paso")}
          className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-100 text-left transition-colors"
        >
          <CircleDot className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Solo marcar como punto de paso</span>
        </button>
      </div>
    </PopupShell>
  )
}
