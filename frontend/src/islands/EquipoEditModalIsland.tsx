/**
 * EquipoEditModalIsland.tsx — formulario de edición de equipos del POP
 * (OLT/ODF/Switch/Splitter). Sustituye la construcción DOM que hacía
 * `openEditModal` en `lib/pop/engine/equipModals.ts`.
 *
 * Los ids/atributos (edNombre, edTag*, edEstado, edOltTipo, edClase, edRatio,
 * edLoss, edNota, edPaneGen/edPanePorts, edNo/edOk, inputs `data-k`) se
 * conservan porque el motor los consulta tras montar la isla; el guardado,
 * etiquetas y validaciones siguen viviendo en los callbacks del motor.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { IconEdit, IconPlug, IconSettings } from "@/lib/ui/icons"
import { ESTADOS, SPLIT_CLASS, SPLIT_LOSS, SPLIT_MODELS } from "@/lib/pop/enginePure"
import type { EquipoEditModalPayload } from "@/lib/pop/equipoEditModalTypes"

export interface EquipoEditModalIslandProps {
  payload: EquipoEditModalPayload | null
  onClose: () => void
}

const labelCls = "block font-semibold text-[11.5px] mb-[3px]"
const inputCls = "w-full box-border p-1.5 text-xs border border-slate-300 rounded"
const selectCls = "w-full box-border p-1.5 text-xs border border-slate-300 rounded bg-white"

export const EquipoEditModalIsland: React.FC<EquipoEditModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  const sp = payload.splitter

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Armario POP"
      title={`Editar · ${payload.eqNombre}`}
      icon={<IconEdit size={16} className="size-3.5" />}
      widthClassName="w-[480px] max-w-[95vw]"
      bodyClassName="p-0 min-h-0 overflow-hidden"
      footer={
        <>
          <button
            type="button"
            id="edNo"
            className="px-3.5 py-1.5 border border-slate-300 bg-white rounded text-xs cursor-pointer"
          >
            CANCELAR
          </button>
          <button
            type="button"
            id="edOk"
            className="px-4 py-1.5 bg-sky-600 text-white rounded text-xs font-bold cursor-pointer"
          >
            GUARDAR
          </button>
        </>
      }
    >
      <div id="dynModal" className="flex flex-col min-h-0">
        {payload.hasPortsTab && (
          <div
            className="ed-tabs flex bg-slate-50 border-b border-slate-200 px-3 gap-1.5"
          >
            <button
              type="button"
              id="edTabGenBtn"
              data-v25e-click="set-ed-tab"
              data-v25e-arg="gen"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border-none bg-transparent text-xs cursor-pointer"
              style={{
                borderBottom: "3px solid #0284c7",
                color: "#0284c7",
                fontWeight: 700,
              }}
            >
              <IconSettings size={16} className="size-3.5" />
              <span>Propiedades Generales</span>
            </button>
            <button
              type="button"
              id="edTabPortsBtn"
              data-v25e-click="set-ed-tab"
              data-v25e-arg="ports"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border-none bg-transparent text-xs cursor-pointer"
              style={{
                borderBottom: "3px solid transparent",
                color: "#64748b",
                fontWeight: 600,
              }}
            >
              <IconPlug size={16} className="size-3.5" />
              <span>{`Puertos y Potencias (${payload.ports.length})`}</span>
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 max-h-[55vh]">
          <div
            id="edPaneGen"
            className="flex-col gap-2.5"
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <div>
              <label className={labelCls}>Nombre</label>
              <input
                id="edNombre"
                defaultValue={payload.eqNombre}
                className={inputCls}
              />
            </div>

            <div>
              <label className="flex justify-between items-center mb-[3px] font-semibold text-[11.5px]">
                <span>Etiquetas / Tags</span>
                <button
                  type="button"
                  id="edTagToggleNew"
                  className="btn sm px-2 py-0.5 text-[10px] bg-slate-100 border border-slate-300 rounded cursor-pointer"
                >
                  + Nueva
                </button>
              </label>
              <div
                id="edTagBadges"
                className="flex flex-wrap gap-1 min-h-[22px] mb-1.5 items-center"
              />
              <div className="flex gap-1.5 items-center">
                <select
                  id="edTagSelect"
                  className="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                  defaultValue=""
                >
                  <option value="">-- Seleccionar etiqueta existente --</option>
                </select>
                <button
                  type="button"
                  id="edTagAddBtn"
                  className="btn sm px-2.5 py-1 text-[11px] bg-sky-600 text-white border-none rounded cursor-pointer font-semibold"
                >
                  Añadir
                </button>
              </div>
              <div
                id="edTagNewBox"
                className="mt-1.5 p-2 bg-slate-50 border border-dashed border-slate-300 rounded-md"
                style={{ display: "none" }}
              >
                <div className="flex gap-1.5 items-center">
                  <input
                    id="edTagNewName"
                    placeholder="Nombre de etiqueta"
                    className="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded"
                  />
                  <input
                    id="edTagNewColor"
                    type="color"
                    defaultValue="#0ea5e9"
                    className="w-8 h-[26px] border-none cursor-pointer bg-transparent"
                  />
                  <button
                    type="button"
                    id="edTagCreateBtn"
                    className="btn sm dark px-2.5 py-1 text-[11px] bg-slate-800 text-white border-none rounded cursor-pointer"
                  >
                    Crear
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className={labelCls}>Estado</label>
              <select id="edEstado" className={selectCls} defaultValue={payload.eqEstado}>
                {ESTADOS.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </div>

            {payload.isOlt && (
              <div className="ed-sec">
                <b className="text-xs">Plantilla / Tipo de OLT</b>
                <div>
                  <label className={labelCls}>Tipo de OLT (Tipos de Objetos)</label>
                  <select
                    id="edOltTipo"
                    className="w-full border border-slate-300 p-1.5 text-[11px] rounded bg-white"
                    defaultValue=""
                  >
                    <option value="">(Cargando tipos de OLT...)</option>
                  </select>
                </div>
              </div>
            )}

            {payload.isSplitter && sp && (
              <div className="ed-sec">
                <b className="text-xs">Splitter</b>
                <div>
                  <label className={labelCls}>Clase</label>
                  <select id="edClase" className={selectCls} defaultValue={sp.clase}>
                    {Object.entries(SPLIT_CLASS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Modelo (balanceado)</label>
                  <select id="edRatio" className={selectCls} defaultValue={sp.ratio}>
                    {SPLIT_MODELS.map((n) => (
                      <option key={n} value={String(n)}>
                        {`1:${n} · ${SPLIT_LOSS[n].toFixed(1)} dB predefinidos`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>
                    Atenuación / pérdida (dB) <small id="edLossHint" />
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="edLoss"
                      type="number"
                      step={0.1}
                      min={0}
                      max={40}
                      defaultValue={sp.loss}
                      className={`${inputCls} flex-1`}
                    />
                    <button
                      type="button"
                      id="edLossReset"
                      className="btn sm px-2.5 py-1 text-[11px] border border-slate-300 bg-white rounded cursor-pointer"
                    >
                      RESTAURAR
                    </button>
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Nota / observaciones</label>
                  <textarea
                    id="edNota"
                    rows={2}
                    defaultValue={sp.nota}
                    className="w-full border border-slate-300 p-1.5 text-xs rounded"
                  />
                </div>
              </div>
            )}
          </div>

          {payload.hasPortsTab && (
            <div
              id="edPanePorts"
              className="flex-col gap-2.5"
              style={{ display: "none", flexDirection: "column", gap: 10 }}
            >
              <div className="ed-sec">
                <b className="text-xs">Potencia de salida (dBm)</b>
                <small className="text-slate-500 text-[10.5px]">
                  TX con la que cada puerto inicia una trazabilidad (−40 a +10 dBm).
                </small>
                <div className="flex flex-col gap-1.5 mt-1.5">
                  {payload.ports.map((ep) => (
                    <label
                      key={ep.key}
                      className="pwr-row flex items-center justify-between py-1 px-2 bg-slate-50 border border-slate-200 rounded"
                    >
                      <b>{ep.port}</b>
                      <span className="text-[11px] text-slate-500">{ep.label}</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step={0.1}
                          min={-40}
                          max={10}
                          data-k={ep.key}
                          defaultValue={ep.tx}
                          className="w-[65px] py-0.5 px-1.5 text-[11px] text-right border border-slate-300 rounded"
                        />
                        <i className="text-[10px] text-slate-500">dBm</i>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  )
}
