/**
 * GabineteModalIsland.tsx — formulario de alta/edición de gabinete del POP.
 * Sustituye la construcción DOM que hacía `openCabModal` en
 * `lib/pop/engine/cabCableModals.ts`.
 *
 * Conserva `#cbNombre`, `#cbTipo`, `#cbTipoC`, `#cbU`, `#cbUC`, `#cbNo` y
 * `#cbOk` porque el motor los consulta tras montar la isla; el llenado
 * dependiente de tipo/tamaño, la validación y el guardado siguen en el motor.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { CAB_CATALOG } from "@/lib/pop/enginePure"
import type { GabineteModalPayload } from "@/lib/pop/gabineteModalTypes"

export interface GabineteModalIslandProps {
  payload: GabineteModalPayload | null
  onClose: () => void
}

const labelCls = "block font-semibold text-[11.5px] mb-[3px]"
const inputCls = "w-full box-border p-1.5 text-xs border border-slate-300 rounded"
const selectCls = "w-full box-border p-1.5 text-xs border border-slate-300 rounded bg-white"

export const GabineteModalIsland: React.FC<GabineteModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  const tipoPorDefecto = CAB_CATALOG[0]?.tipo ?? "__c"

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Armario POP"
      title={payload.titulo}
      widthClassName="w-[450px] max-w-[95vw]"
      bodyClassName="p-4 min-h-0 overflow-auto"
      footer={
        <>
          <button
            type="button"
            id="cbNo"
            data-v25e-click="close-dyn-modal"
            className="px-3.5 py-1.5 border border-slate-300 bg-white rounded text-xs cursor-pointer"
          >
            CANCELAR
          </button>
          <button
            type="button"
            id="cbOk"
            className="px-4 py-1.5 bg-sky-600 text-white rounded text-xs font-bold cursor-pointer"
          >
            GUARDAR
          </button>
        </>
      }
    >
      <div id="dynModal" className="flex flex-col gap-3">
        <div>
          <label htmlFor="cbNombre" className={labelCls}>
            Nombre
          </label>
          <input id="cbNombre" defaultValue={payload.nombreInicial} className={inputCls} />
        </div>
        <div>
          <label htmlFor="cbTipo" className={labelCls}>
            Tipo de gabinete
          </label>
          <select id="cbTipo" defaultValue={tipoPorDefecto} className={selectCls}>
            {CAB_CATALOG.map((t) => (
              <option key={t.tipo} value={t.tipo}>
                {t.tipo}
              </option>
            ))}
            <option value="__c">Personalizado…</option>
          </select>
          <input
            id="cbTipoC"
            placeholder="Nombre del tipo"
            style={{ display: "none", marginTop: 6 }}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="cbU" className={labelCls}>
            Tamaño (U)
          </label>
          <select id="cbU" className={selectCls} />
          <input
            id="cbUC"
            type="number"
            min={1}
            max={60}
            placeholder="Número de U"
            style={{ display: "none", marginTop: 6 }}
            className={inputCls}
          />
        </div>
      </div>
    </ModalShell>
  )
}
