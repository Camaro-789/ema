/**
 * DynViewCablePropsModalIsland.tsx — formulario "Propiedades · <cable>" del POP
 * (vista dinámica). Sustituye la construcción DOM que hacía
 * `openCablePropsModal` en `lib/pop/engine/dynView.ts`.
 *
 * Conserva `#edCabNombre`, `#edCabTags` y `#edCabOk` porque el motor los
 * consulta tras montar la isla; el guardado y la validación siguen en el motor.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import type { DynViewCablePropsModalPayload } from "@/lib/pop/dynViewCablePropsTypes"

export interface DynViewCablePropsModalIslandProps {
  payload: DynViewCablePropsModalPayload | null
  onClose: () => void
}

const labelCls = "block font-semibold text-[11.5px] mb-[3px]"
const inputCls = "w-full box-border p-1.5 text-xs border border-slate-300 rounded"

export const DynViewCablePropsModalIsland: React.FC<DynViewCablePropsModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Armario POP"
      title={`Propiedades · ${payload.nombre}`}
      widthClassName="w-[410px] max-w-[95vw]"
      bodyClassName="p-4 min-h-0 overflow-auto"
      footer={
        <>
          <button
            type="button"
            data-v25e-click="close-dyn-modal"
            onClick={onClose}
            className="px-3.5 py-1.5 border border-slate-300 bg-white rounded text-xs cursor-pointer"
          >
            CANCELAR
          </button>
          <button
            type="button"
            id="edCabOk"
            className="px-4 py-1.5 bg-sky-600 text-white rounded text-xs font-bold cursor-pointer"
          >
            GUARDAR
          </button>
        </>
      }
    >
      <div id="dynModal" className="flex flex-col gap-3">
        <div>
          <label htmlFor="edCabNombre" className={labelCls}>
            Nombre del Cable
          </label>
          <input id="edCabNombre" defaultValue={payload.nombre} className={inputCls} />
        </div>
        <div>
          <label htmlFor="edCabTags" className={labelCls}>
            Etiquetas (separadas por coma)
          </label>
          <input
            id="edCabTags"
            defaultValue={payload.tags}
            placeholder="Ej. TRONCAL, NORTE"
            className={inputCls}
          />
        </div>
      </div>
    </ModalShell>
  )
}
