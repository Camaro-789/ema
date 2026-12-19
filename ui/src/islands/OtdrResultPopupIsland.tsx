import React, { useEffect, useState } from "react"
import { PopupShell } from "@/components/ui/popup-shell"
import { Button } from "@/components/ui/button"
import { Crosshair } from "lucide-react"

export interface OtdrResultPayload {
  coordFalla: [number, number]
  cableNombre: string
  distanciaM: number
  detalleUbicacion: string
  atenuacionEstimadaDb: number
}

interface OtdrResultPopupIslandProps {
  payload: OtdrResultPayload | null
  onClose: () => void
}

export const OtdrResultPopupIsland: React.FC<OtdrResultPopupIslandProps> = ({
  payload,
  onClose,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!payload) {
      setPos(null)
      return
    }
    const map = (window as any).map
    const actualizar = () => {
      if (map && typeof map.project === "function") {
        const p = map.project(payload.coordFalla)
        if (p) {
          setPos({ x: p.x, y: p.y })
          return
        }
      }
      setPos({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
    }
    actualizar()
    if (map && typeof map.on === "function") {
      map.on("move", actualizar)
      map.on("zoom", actualizar)
      map.on("resize", actualizar)
      return () => {
        map.off("move", actualizar)
        map.off("zoom", actualizar)
        map.off("resize", actualizar)
      }
    }
  }, [payload])

  if (!payload || !pos) return null

  const limpiar = () => {
    onClose()
    const win = window as any
    if (win.FTTHMapa && typeof win.FTTHMapa.limpiarEventoOTDR === "function") {
      win.FTTHMapa.limpiarEventoOTDR()
    }
  }

  return (
    <PopupShell
      open
      onClose={onClose}
      x={pos.x}
      y={pos.y}
      anchor="bottom-center"
      width={260}
      zIndexClassName="z-[255000]"
      eyebrow={`OTDR ${payload.distanciaM.toFixed(1)} m`}
      title="Posible Falla / Corte"
      icon={<Crosshair className="w-3.5 h-3.5" />}
      closeTitle="Cerrar resultado OTDR"
      bodyClassName="p-3"
    >
      <div className="flex flex-col gap-1.5 text-xs">
        <div className="font-bold text-slate-800">{payload.cableNombre}</div>
        <div className="text-[11px] text-slate-600">📍 {payload.detalleUbicacion}</div>
        <div className="text-[10.5px] text-slate-500 bg-slate-50 border border-slate-200 px-2 py-1.5">
          Atenuación teórica: <b>-{payload.atenuacionEstimadaDb} dB</b> (
          {(payload.distanciaM / 1000).toFixed(2)} km de fibra)
        </div>
        <Button
          type="button"
          size="sm"
          onClick={limpiar}
          className="mt-1.5 w-full h-7 text-[11px] font-bold uppercase rounded-none bg-[#0f172a] hover:bg-slate-800 text-white"
        >
          Limpiar Marca
        </Button>
      </div>
    </PopupShell>
  )
}
