/**
 * MapOltCableModalIsland.tsx — formulario "Cable real de Map OLT" del POP.
 * Sustituye la construcción DOM que hacía `openMapOltCableModal` en
 * `lib/pop/engine/mapOltAdapter.ts`.
 *
 * Conserva `#mapoltCableSelect`, `#kNo` y `#kOk` porque el motor los consulta
 * tras montar la isla; la carga de cables y el guardado siguen en el motor.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import type { MapOltCableModalPayload } from "@/lib/pop/mapOltCableTypes"

export interface MapOltCableModalIslandProps {
  payload: MapOltCableModalPayload | null
  onClose: () => void
}

export const MapOltCableModalIsland: React.FC<MapOltCableModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  const cables = payload.cables
  const hasCables = cables.length > 0

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Armario POP"
      title="Cable real de Map OLT"
      widthClassName="w-[450px] max-w-[95vw]"
      bodyClassName="p-4 min-h-0 overflow-auto"
      footer={
        <>
          <button
            type="button"
            id="kNo"
            className="px-3.5 py-1.5 border border-slate-300 bg-white rounded text-xs cursor-pointer"
          >
            CANCELAR
          </button>
          <button
            type="button"
            id="kOk"
            disabled={!hasCables}
            className="px-4 py-1.5 bg-sky-600 text-white rounded text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            USAR CABLE
          </button>
        </>
      }
    >
      <div id="dynModal" className="flex flex-col gap-2">
        <label className="block font-semibold text-[11.5px]">
          Seleccione un cable ya existente
        </label>
        <select
          id="mapoltCableSelect"
          className="w-full box-border p-1.5 text-xs border border-slate-300 rounded bg-white"
          defaultValue={hasCables ? String(cables[0].id) : ""}
        >
          {hasCables ? (
            cables.map((c) => (
              <option key={c.id} value={c.id}>
                {`${c.nombre} · ${c.hilos} hilos`}
              </option>
            ))
          ) : (
            <option value="" disabled>
              (Todos los cables ya están en el diagrama)
            </option>
          )}
        </select>
        <div className="text-[10px] text-slate-600">
          {hasCables
            ? "Selecciona un cable para incorporarlo al diagrama."
            : "No hay cables pendientes: todos los cables existentes ya forman parte del diagrama."}
        </div>
      </div>
    </ModalShell>
  )
}
