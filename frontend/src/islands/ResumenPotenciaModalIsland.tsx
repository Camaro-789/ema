/**
 * ResumenPotenciaModalIsland.tsx — modal "Cálculo de Potencia Óptica PON" de
 * Caja/Manga. Sustituye la construcción DOM que hacía `mostrarResumenPotenciaV7`
 * en `lib/popPapel/panelDerecho.ts`.
 *
 * Las stat cards y las filas de puertos llegan ya calculadas como snapshot desde
 * el motor; la isla solo renderiza la tabla y el botón "Cerrar" que usa el E2E.
 */
import React from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import type { ResumenPotenciaModalPayload } from "@/lib/popPapel/resumenPotenciaModalTypes"

export interface ResumenPotenciaModalIslandProps {
  payload: ResumenPotenciaModalPayload | null
  onClose: () => void
}

const thCls = "p-1.5 text-left"

export const ResumenPotenciaModalIsland: React.FC<ResumenPotenciaModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  const { stats, filas } = payload

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="PRESUPUESTO DE POTENCIA (dBm)"
      title="Cálculo de Potencia Óptica PON"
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
      <div className="grid grid-cols-3 gap-2 mb-2.5">
        {stats.map((s, i) => (
          <div
            key={`${s.etiqueta}-${i}`}
            style={{
              background: s.fondo,
              border: `1px solid ${s.borde}`,
              padding: 8,
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: 10,
                color: s.colorLabel,
                fontWeight: 800,
                textTransform: "uppercase",
              }}
            >
              {s.etiqueta}
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: s.colorValor }}>{s.valor}</div>
          </div>
        ))}
      </div>

      <div className="max-h-[240px] overflow-y-auto border border-slate-300">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 text-left">
              <th className={thCls}>Equipo / Splitter</th>
              <th className={thCls}>Puerto</th>
              <th className={thCls}>Potencia Calculada</th>
              <th className={thCls}>Origen PON</th>
            </tr>
          </thead>
          <tbody>
            {filas.length ? (
              filas.map((f, i) => (
                <tr key={`${f.equipo}-${f.puerto}-${i}`} className="border-b border-slate-200">
                  <td className="p-[5px] px-1.5 font-bold">{f.equipo}</td>
                  <td className="p-[5px] px-1.5">{f.puerto}</td>
                  <td
                    className="p-[5px] px-1.5 font-extrabold"
                    style={{ color: f.conSenal ? "#15803d" : "#94a3b8" }}
                  >
                    {f.potencia}
                  </td>
                  <td className="p-[5px] px-1.5 text-[10.5px]">{f.origen}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="p-2.5 text-center text-slate-500">
                  No hay puertos de splitter o equipo en esta caja.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </ModalShell>
  )
}
