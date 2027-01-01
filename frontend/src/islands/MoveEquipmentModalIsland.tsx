/**
 * MoveEquipmentModalIsland.tsx — formulario "Mover <equipo>" del POP.
 * Sustituye la construcción DOM que hacía `moveEquipment` en
 * `lib/pop/engine/cabCableModals.ts`.
 *
 * Conserva `#dmSel`, `#dmNote`, `#dmOk`, `#dmNo`, `#btnSubirRack`,
 * `#btnBajarRack` y `#btnCrearGabMover` porque el motor los consulta y les
 * engancha sus handlers tras montar la isla; la lógica de rack, destino,
 * validaciones y creación de gabinete sigue en el motor.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { IconDown, IconUp } from "@/lib/ui/icons"
import type { MoveEquipmentModalPayload } from "@/lib/pop/moveEquipmentModalTypes"

export interface MoveEquipmentModalIslandProps {
  payload: MoveEquipmentModalPayload | null
  onClose: () => void
}

const selectCls = "w-full box-border p-[7px] mt-1 text-xs border border-slate-300 rounded bg-white"
const btnSecundario =
  "px-3.5 py-1.5 border border-slate-300 bg-white rounded text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
const btnPrimario =
  "px-4 py-1.5 bg-sky-600 text-white rounded text-xs font-bold cursor-pointer"

export const MoveEquipmentModalIsland: React.FC<MoveEquipmentModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  const destinos = payload.destinos
  const hayDestinos = destinos.length > 0

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Armario POP"
      title={payload.titulo}
      widthClassName="w-[460px] max-w-[95vw]"
      bodyClassName="p-4 min-h-0 overflow-auto"
      footer={
        <>
          <button type="button" id="dmNo" className={btnSecundario}>
            CERRAR
          </button>
          {hayDestinos && (
            <button type="button" id="dmOk" className={btnPrimario}>
              MOVER DE GABINETE
            </button>
          )}
        </>
      }
    >
      <div id="dynModal" className="flex flex-col gap-3 text-[11.5px]">
        {hayDestinos ? (
          <div>
            <label htmlFor="dmSel" className="block font-semibold mb-[3px]">
              <b>Gabinete destino</b>
            </label>
            <select id="dmSel" defaultValue={destinos[0]?.id ?? ""} className={selectCls}>
              {destinos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <div
              id="dmNote"
              className="min-h-[24px] mt-1 text-[10.5px] leading-[1.4] text-[#555]"
            />
          </div>
        ) : (
          <div>
            <p className="text-[11px] text-slate-600 leading-[1.5]">
              Actualmente hay un solo gabinete en este armario. Puedes reordenar este equipo en el
              rack o crear un nuevo gabinete.
            </p>
            <button
              type="button"
              id="btnCrearGabMover"
              className="mt-1.5 px-2.5 py-1 bg-slate-800 text-white rounded text-[11px] cursor-pointer"
            >
              + Crear Gabinete y Mover
            </button>
          </div>
        )}

        <div className="border-t border-slate-200 pt-2.5 mt-1">
          <label className="block font-semibold mb-[3px]">
            <b>{payload.rackLabel}</b>
          </label>
          <div className="flex gap-2 mt-1.5">
            <button
              type="button"
              id="btnSubirRack"
              disabled={!payload.puedeSubir}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 bg-white rounded text-[11px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <IconUp size={16} className="size-3.5" /> Subir Posición
            </button>
            <button
              type="button"
              id="btnBajarRack"
              disabled={!payload.puedeBajar}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 bg-white rounded text-[11px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <IconDown size={16} className="size-3.5" /> Bajar Posición
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  )
}
