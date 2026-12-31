/**
 * CableEntradaModalIsland.tsx — formulario "Nuevo cable de entrada" del POP.
 * Sustituye la construcción DOM que hacía `openCableModal` en
 * `lib/pop/engine/cabCableModals.ts`.
 *
 * Conserva `#kNombre`, `#kHilos`, `#kCab`, `#kNo` y `#kOk` porque el motor los
 * consulta tras montar la isla; la validación y la creación siguen en el motor.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { CABLE_SIZES } from "@/lib/pop/enginePure"
import type { CableEntradaModalPayload } from "@/lib/pop/cableEntradaModalTypes"

export interface CableEntradaModalIslandProps {
  payload: CableEntradaModalPayload | null
  onClose: () => void
}

const labelCls = "block font-semibold text-[11.5px] mb-[3px]"
const inputCls = "w-full box-border p-1.5 text-xs border border-slate-300 rounded"
const selectCls = "w-full box-border p-1.5 text-xs border border-slate-300 rounded bg-white"

export const CableEntradaModalIsland: React.FC<CableEntradaModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  const cabSeleccionado =
    payload.gabinetes.find((g) => g.selected)?.id ?? payload.gabinetes[0]?.id ?? ""

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Armario POP"
      title="Nuevo cable de entrada"
      widthClassName="w-[450px] max-w-[95vw]"
      bodyClassName="p-4 min-h-0 overflow-auto"
      footer={
        <>
          <button
            type="button"
            id="kNo"
            data-v25e-click="close-dyn-modal"
            className="px-3.5 py-1.5 border border-slate-300 bg-white rounded text-xs cursor-pointer"
          >
            CANCELAR
          </button>
          <button
            type="button"
            id="kOk"
            className="px-4 py-1.5 bg-sky-600 text-white rounded text-xs font-bold cursor-pointer"
          >
            CREAR CABLE
          </button>
        </>
      }
    >
      <div id="dynModal" className="flex flex-col gap-3">
        <div>
          <label htmlFor="kNombre" className={labelCls}>
            Nombre
          </label>
          <input id="kNombre" defaultValue={payload.nombreInicial} className={inputCls} />
        </div>
        <div>
          <label htmlFor="kHilos" className={labelCls}>
            Número de hilos
          </label>
          <select id="kHilos" defaultValue="12" className={selectCls}>
            {CABLE_SIZES.map((n) => (
              <option key={n} value={n}>
                {`${n} hilos`}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="kCab" className={labelCls}>
            Gabinete al que llega
          </label>
          <select id="kCab" defaultValue={cabSeleccionado} className={selectCls}>
            {payload.gabinetes.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>
    </ModalShell>
  )
}
