/**
 * ConexionFusionModalIsland.tsx — propiedades y trazabilidad de una conexión/fusión.
 *
 * Sustituye al `#pop-fusion-modal` que armaba `conexiones.ts` con DOM directo.
 * Usa ModalShell (foco, Escape y z-index del estándar) y conserva el corte de
 * la fusión a través del callback que trae el payload.
 */
import React from "react"
import { IconArrowRight, IconCut as Scissors, IconClose as X } from "@/lib/ui/icons"
import { Button } from "@/components/ui/button"
import { ModalShell } from "@/components/ui/modal-shell"
import type { ConexionFusionPayload } from "@/lib/popPapel/conexionFusionTypes"

export interface ConexionFusionModalIslandProps {
  payload: ConexionFusionPayload | null
  onClose: () => void
}

export const ConexionFusionModalIsland: React.FC<ConexionFusionModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null

  const potenciaTexto =
    payload.potencia != null
      ? `${payload.potencia > 0 ? "+" : ""}${payload.potencia.toFixed(2)} dBm (${payload.senal})`
      : "— dBm (Sin luz)"

  return (
    <ModalShell
      open
      onClose={onClose}
      title="Propiedades de Fusión · Trazabilidad"
      eyebrow="Conexión"
      widthClassName="w-[440px] max-w-[95vw]"
      bodyClassName="p-4 gap-3 text-[11px]"
      footer={
        <>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="h-7 gap-1 px-2.5 text-[11px]"
            onClick={() => {
              const cortar = payload.onCut
              onClose()
              cortar()
            }}
          >
            <Scissors className="size-3" /> Cortar fusión
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2.5 text-[11px]"
            onClick={onClose}
          >
            <X className="size-3" /> Cerrar
          </Button>
        </>
      }
    >
      <dl className="grid grid-cols-[120px_1fr] items-center gap-x-2 gap-y-1.5">
        <dt className="font-semibold text-slate-500">Extremo A:</dt>
        <dd className="font-semibold text-slate-900">{payload.extremoA}</dd>
        <dt className="font-semibold text-slate-500">Extremo B:</dt>
        <dd className="font-semibold text-slate-900">{payload.extremoB}</dd>
        <dt className="font-semibold text-slate-500">Tipo de Unión:</dt>
        <dd className="text-slate-900">{payload.tipo}</dd>
        <dt className="font-semibold text-slate-500">Potencia Óptica:</dt>
        <dd className="text-[12px] font-bold text-green-700">{potenciaTexto}</dd>
        <dt className="font-semibold text-slate-500">Origen de la Señal:</dt>
        <dd className="text-slate-900">{payload.origen}</dd>
      </dl>

      <div>
        <div className="text-[10px] font-semibold uppercase text-slate-500">
          Ruta de Trazabilidad Óptica:
        </div>
        <div className="mt-1 max-h-[130px] overflow-y-auto rounded border border-slate-300 bg-slate-50 px-2.5 py-2">
          {payload.ruta.map((nodo, index) => (
            <div
              key={`${index}-${nodo}`}
              className="flex items-center gap-1.5 border-b border-dashed border-slate-200 py-1 text-[10px] text-slate-700 last:border-b-0"
            >
              <IconArrowRight size={16} className="size-3 shrink-0 text-slate-400" />
              <span>{nodo}</span>
            </div>
          ))}
        </div>
      </div>
    </ModalShell>
  )
}
