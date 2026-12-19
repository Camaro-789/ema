import React from "react"
import { ShellHeader } from "@/components/ui/shell-header"
import { Button } from "@/components/ui/button"
import { Crosshair, Trash2 } from "lucide-react"

export interface OtdrResultPayload {
  coordFalla?: [number, number]
  cableNombre: string
  distanciaM: number
  detalleUbicacion: string
  atenuacionEstimadaDb: number
}

interface OtdrResultPopupIslandProps {
  payload: OtdrResultPayload | null
  onClose: () => void
}

/**
 * Ventana flotante de OTDR activo.
 * Se superpone al mapa y a los diagramas con la misma jerarquía visual que la
 * ventana de "pasar luz" (TraceInspectorIsland, z-[560000]). Cerrar o pulsar
 * "Desactivar OTDR" limpia el punto rojo y las capas del evento en el mapa.
 */
export const OtdrResultPopupIsland: React.FC<OtdrResultPopupIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null

  const desactivar = () => {
    onClose()
    const win = window as any
    if (win.FTTHMapa && typeof win.FTTHMapa.limpiarEventoOTDR === "function") {
      win.FTTHMapa.limpiarEventoOTDR()
    }
  }

  return (
    <div
      data-shell="otdr-window"
      className="fixed bottom-4 right-4 z-[560000] w-[360px] max-w-[calc(100vw-32px)] pointer-events-auto select-none"
    >
      <div className="bg-white border border-slate-300 shadow-2xl overflow-hidden">
        <ShellHeader
          compact
          icon={<Crosshair className="w-3.5 h-3.5" />}
          eyebrow={`OTDR · ${payload.distanciaM.toFixed(1)} m`}
          title="Posible Falla / Corte"
          statusBadge={
            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-red-500/20 text-red-300 border border-red-400/30 shrink-0">
              ACTIVO
            </span>
          }
          onClose={desactivar}
          closeTitle="Desactivar OTDR y limpiar marca"
        />

        <div className="p-3 bg-white flex flex-col gap-2 text-xs">
          <div className="font-bold text-slate-800">{payload.cableNombre}</div>
          <div className="text-[11px] text-slate-600">📍 {payload.detalleUbicacion}</div>
          <div className="text-[10.5px] text-slate-500 bg-slate-50 border border-slate-200 px-2 py-1.5">
            Atenuación teórica: <b>-{payload.atenuacionEstimadaDb} dB</b> (
            {(payload.distanciaM / 1000).toFixed(2)} km de fibra)
          </div>

          <Button
            type="button"
            size="sm"
            onClick={desactivar}
            className="mt-1 w-full h-8 text-[11px] font-bold uppercase rounded-none bg-red-600 hover:bg-red-700 text-white gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Desactivar OTDR / Limpiar Marca
          </Button>
        </div>
      </div>
    </div>
  )
}
