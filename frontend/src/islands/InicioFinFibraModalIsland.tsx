/**
 * InicioFinFibraModalIsland.tsx — modal "Inicio y Fin de Fibra" de Caja/Manga.
 * Sustituye la tabla DOM que construía `mostrarInicioFinFibraV7` en
 * `lib/popPapel/panelDerecho.ts`.
 *
 * Las filas llegan ya calculadas como snapshot desde el motor; la isla solo
 * renderiza la tabla (`table` / `tbody` con una `tr` por cable) y el botón
 * "Cerrar" que usa el E2E.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import type { InicioFinFibraModalPayload } from "@/lib/popPapel/inicioFinFibraTypes"

export interface InicioFinFibraModalIslandProps {
  payload: InicioFinFibraModalPayload | null
  onClose: () => void
}

const thCls = "p-1.5 text-left"
const tdCls = "p-1.5 align-top"

export const InicioFinFibraModalIsland: React.FC<InicioFinFibraModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  const filas = payload.filas

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="CONTINUIDAD DE CABLES Y FIBRAS"
      title="Inicio y Fin de Fibra"
      widthClassName="w-[720px] max-w-[95vw]"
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
      <table className="w-full border-collapse text-[11px] border border-slate-300">
        <thead>
          <tr className="bg-slate-100 border-b border-slate-300 text-left">
            <th className={thCls}>Cable</th>
            <th className={thCls}>Lado</th>
            <th className={thCls}>Capacidad</th>
            <th className={thCls}>Inicio de Fibra (Extremo A)</th>
            <th className={thCls}>Fin de Fibra (Extremo B)</th>
          </tr>
        </thead>
        <tbody>
          {filas.length ? (
            filas.map((f, i) => (
              <tr key={`${f.cable}-${i}`} className="border-b border-slate-200">
                <td className={`${tdCls} font-bold`}>{f.cable}</td>
                <td className={tdCls}>
                  <span
                    className={
                      f.lado === "entrada"
                        ? "inline-block px-1.5 py-0.5 text-[10px] font-extrabold rounded bg-sky-100 text-sky-700"
                        : "inline-block px-1.5 py-0.5 text-[10px] font-extrabold rounded bg-green-100 text-green-700"
                    }
                  >
                    {f.lado.toUpperCase()}
                  </span>
                </td>
                <td className={tdCls}>{f.capacidad}</td>
                <td className={tdCls}>{f.inicio}</td>
                <td className={tdCls}>{f.fin}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={5} className="p-3 text-center text-slate-500">
                No hay cables asociados a esta caja.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </ModalShell>
  )
}
