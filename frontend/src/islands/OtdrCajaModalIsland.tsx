/**
 * OtdrCajaModalIsland.tsx — modal "Reflectometría OTDR" de Caja/Manga.
 * Sustituye la construcción DOM que hacía `mostrarModalOtdrV7` en
 * `lib/popPapel/panelDerecho.ts`.
 *
 * Conserva `#v7-otdr-cable-sel`, `#v7-otdr-distancia`,
 * `#v7-otdr-btn-localizar`, `#v7-otdr-preview-box`, la tabla de fibras y el
 * botón "Cerrar". El cálculo de OTDR y la localización siguen en el motor; la
 * isla solo mantiene el estado de los controles y pinta el snapshot devuelto.
 */
import React, { useRef, useState } from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { IconMapPin, IconTarget } from "@/lib/ui/icons"
import type { OtdrCajaModalPayload, OtdrCajaPreview } from "@/lib/popPapel/otdrCajaModalTypes"

export interface OtdrCajaModalIslandProps {
  payload: OtdrCajaModalPayload | null
  onClose: () => void
}

const labelCls = "block text-[10.5px] font-bold text-slate-800 mb-[3px]"
const thCls = "p-1.5 text-left"
const tdCls = "p-1.5 align-top"

const OtdrCajaModalContent: React.FC<{ payload: OtdrCajaModalPayload; onClose: () => void }> = ({
  payload,
  onClose,
}) => {
  const selRef = useRef<HTMLSelectElement>(null)
  const distRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<OtdrCajaPreview>({ tipo: "inicial" })
  const cableSeleccionado =
    payload.opcionesCable.find((o) => o.selected)?.value ?? payload.opcionesCable[0]?.value ?? ""

  const actualizarPreview = () => {
    const next = payload.onPreview(selRef.current?.value ?? "", distRef.current?.value ?? "")
    if (next) setPreview(next)
  }

  const localizar = () => {
    const ok = payload.onLocalizar(selRef.current?.value ?? "", distRef.current?.value ?? "")
    if (ok) onClose()
  }

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow={payload.eyebrow}
      title={payload.titulo}
      widthClassName="w-[760px] max-w-[95vw]"
      bodyClassName="p-4 min-h-0 overflow-auto"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 border border-slate-300 bg-white rounded text-xs cursor-pointer"
        >
          Cerrar
        </button>
      }
    >
      <div className="bg-red-50 border border-red-200 px-3 py-2.5 mb-3">
        <div className="font-extrabold text-xs text-red-800 mb-1 flex items-center gap-1.5">
          <IconTarget size={16} className="size-3.5 shrink-0" />
          <span>Localizador Geográfico de Falla / Corte (OTDR)</span>
        </div>
        <div className="text-[11px] text-red-900/80 mb-2">
          Ingresa la distancia en metros reportada por tu reflectómetro óptico para proyectar el
          punto exacto sobre la ruta del cable en el mapa exterior.
        </div>
        <div className="grid grid-cols-[1.4fr_1fr_auto] gap-2 items-end">
          <div>
            <label htmlFor="v7-otdr-cable-sel" className={labelCls}>
              1. Selecciona el Cable de Fibra:
            </label>
            <select
              ref={selRef}
              id="v7-otdr-cable-sel"
              defaultValue={cableSeleccionado}
              onChange={actualizarPreview}
              className="w-full px-2 py-1.5 text-[11.5px] border border-slate-300 bg-white font-semibold rounded"
            >
              {payload.opcionesCable.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="v7-otdr-distancia" className={labelCls}>
              2. Distancia OTDR (metros):
            </label>
            <input
              ref={distRef}
              type="number"
              id="v7-otdr-distancia"
              placeholder="Ej: 350"
              min="0"
              step="1"
              onChange={actualizarPreview}
              className="w-full px-2 py-1.5 text-xs border border-slate-300 bg-white font-extrabold text-slate-900 rounded"
            />
          </div>
          <div>
            <button
              type="button"
              id="v7-otdr-btn-localizar"
              onClick={localizar}
              className="px-4 py-1.5 bg-red-600 text-white text-[11px] font-extrabold uppercase inline-flex items-center gap-1.5 h-8 shadow-sm rounded cursor-pointer"
            >
              <IconTarget size={16} className="size-3.5 shrink-0" /> Localizar en Mapa
            </button>
          </div>
        </div>
        <div
          id="v7-otdr-preview-box"
          className="mt-2 text-[10.5px] text-sky-700 bg-sky-50 border border-sky-200 px-2 py-1.5"
        >
          {preview.tipo === "inicial" ? (
            payload.previewInicial
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <IconMapPin size={16} className="size-3.5 shrink-0" />
              <span>
                <b>{preview.punto}</b>
                {preview.detalle}
              </span>
            </span>
          )}
        </div>
      </div>

      <div className="flex justify-between items-center bg-slate-50 border border-slate-300 px-2.5 py-2 mb-2.5 text-[11.5px]">
        <div>
          <b>Dirección OTDR:</b>
          {` ${payload.direccionTexto}`}
        </div>
        <div>
          <b>λ:</b>
          {" 1490 / 1550 nm · "}
          <b>Empalmes activos:</b>
          {` ${payload.empalmesCount} · `}
          <b>Puertos:</b>
          {` ${payload.puertosCount}`}
        </div>
      </div>

      <table className="w-full border-collapse text-[11px] border border-slate-300">
        <thead>
          <tr className="bg-slate-100 border-b border-slate-300 text-left">
            <th className={thCls}>Cable / Hilo</th>
            <th className={thCls}>Color</th>
            <th className={thCls}>Atenuación</th>
            <th className={thCls}>Nivel Rx</th>
            <th className={thCls}>Trazabilidad / Destino</th>
          </tr>
        </thead>
        <tbody>
          {payload.filas.length ? (
            payload.filas.map((f, i) => (
              <tr key={`${f.cableHilo}-${i}`} className="border-b border-slate-200">
                <td className={`${tdCls} font-bold`}>{f.cableHilo}</td>
                <td className={tdCls}>{f.color}</td>
                <td className={`${tdCls} font-bold text-sky-600`}>{f.atenuacion}</td>
                <td
                  className={`${tdCls} font-extrabold`}
                  style={{ color: f.conSenal ? "#15803d" : "#64748b" }}
                >
                  {f.nivelRx}
                </td>
                <td className={`${tdCls} text-[10.5px]`}>{f.trazabilidad}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={5} className="p-3 text-center text-slate-500">
                {payload.textoVacio}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="mt-2 text-[10.5px] text-slate-600">{payload.notaFinal}</div>
    </ModalShell>
  )
}

export const OtdrCajaModalIsland: React.FC<OtdrCajaModalIslandProps> = ({ payload, onClose }) => {
  if (!payload) return null
  return <OtdrCajaModalContent payload={payload} onClose={onClose} />
}
