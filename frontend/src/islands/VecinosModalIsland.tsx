/**
 * VecinosModalIsland.tsx — modal "Seleccionar Diagrama Izquierdo/Derecho" de
 * Caja/Manga (POP Papel). Sustituye la construcción DOM con `popEl` que hacía
 * `navegarDiagramaVecinoV7` en `lib/popPapel/panelDerecho.ts`.
 *
 * Conserva `[data-open-neighbor]`, `data-neighbor-cat` y `data-neighbor-name`
 * en cada botón; los datos llegan como snapshot y la navegación se delega al
 * callback `onAbrirVecino` del motor.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { IconArrowRight } from "@/lib/ui/icons"
import type { VecinoItem, VecinosModalPayload } from "@/lib/popPapel/vecinosModalTypes"

export interface VecinosModalIslandProps {
  payload: VecinosModalPayload | null
  onClose: () => void
}

export const VecinosModalIsland: React.FC<VecinosModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null

  const elegir = (v: VecinoItem) => {
    onClose()
    payload.onAbrirVecino(v.nodoId, v.categoria, v.nombre)
  }

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow={payload.eyebrow}
      title={payload.titulo}
      widthClassName="w-[480px] max-w-[95vw]"
      bodyClassName="p-4 min-h-0 overflow-auto"
    >
      <div className="flex flex-col">
        {payload.vecinos.map((v) => (
          <button
            key={`${v.nodoId}-${v.cableNombre}`}
            type="button"
            data-open-neighbor={String(v.nodoId)}
            data-neighbor-cat={v.categoria}
            data-neighbor-name={v.nombre}
            onClick={() => elegir(v)}
            className="w-full text-left px-3 py-2 mb-1.5 bg-slate-50 border border-slate-300 rounded-md cursor-pointer flex justify-between items-center font-bold text-slate-900"
          >
            <span>
              {`${v.nombre} `}
              <small className="text-slate-500 font-semibold">{`(${v.categoria.toUpperCase()})`}</small>
            </span>
            <span className="inline-flex items-center gap-1 text-[10.5px] text-sky-600">
              <span>{`vía ${v.cableNombre}`}</span>
              <IconArrowRight size={16} className="size-3" />
            </span>
          </button>
        ))}
      </div>
    </ModalShell>
  )
}
