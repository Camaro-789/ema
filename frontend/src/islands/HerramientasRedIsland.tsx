import React from "react"
import { type HerramientasRedState } from "@/islands/useHerramientasRed"
import { formatearDistancia } from "@/lib/informe/geo"
import {
  IconRuler as Ruler,
  IconShapes as Shapes,
  IconUpload as Upload,
} from "@/lib/ui/icons"

export const HerramientasDockPanel: React.FC<{ state: HerramientasRedState }> = ({ state }) => {
  const {
    activoMedir,
    activoInforme,
    medida,
    poligonoEnCurso,
    tooltipMedida,
    tooltipArea,
    alPulsarMedir,
    alPulsarInforme,
    abrirImportar,
  } = state

  return (
    <div id="flyout-herramientas" role="group" aria-label="Herramientas de red" className="flex flex-col py-1">
      <button
        type="button"
        data-rail-tool="medir"
        aria-pressed={activoMedir}
        title={`Medir distancia en línea (clic: punto · doble clic/Enter: terminar · Esc: deshacer último punto)${tooltipMedida}`}
        onClick={alPulsarMedir}
        className={`flex w-full items-center gap-1.5 px-2 py-1 text-left text-[11px] transition-colors cursor-pointer ${
          activoMedir
            ? "bg-sky-50 font-semibold text-[#0085c8]"
            : "font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0085c8]"
        }`}
      >
        <Ruler className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{activoMedir ? "Detener medición" : "Medir distancia"}</span>
        {activoMedir && (
          <span className="ml-auto pl-1 text-[9.5px] font-normal text-[#0085c8]">
            {medida.puntos > 0 ? formatearDistancia(medida.totalM) : "activo"}
          </span>
        )}
      </button>
      <button
        type="button"
        data-rail-tool="informe"
        aria-pressed={activoInforme}
        title={`Generar área de informe (clic: vértice · doble clic/Enter: cerrar · Esc: deshacer último vértice)${tooltipArea}`}
        onClick={alPulsarInforme}
        className={`flex w-full items-center gap-1.5 px-2 py-1 text-left text-[11px] transition-colors cursor-pointer ${
          activoInforme
            ? "bg-sky-50 font-semibold text-[#0085c8]"
            : "font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0085c8]"
        }`}
      >
        <Shapes className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{activoInforme ? "Detener área" : "Informe de área"}</span>
        {activoInforme && (
          <span className="ml-auto pl-1 text-[9.5px] font-normal text-[#0085c8]">
            {poligonoEnCurso.puntos > 0 ? `${poligonoEnCurso.puntos} vért.` : "activo"}
          </span>
        )}
      </button>
      <button
        type="button"
        data-rail-tool="importar-red"
        title="Importar un archivo y guardar sus elementos en la red del proyecto"
        onClick={abrirImportar}
        className="flex w-full items-center gap-1.5 px-2 py-1 text-left text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#0085c8] cursor-pointer"
      >
        <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">Importar a red</span>
      </button>
    </div>
  )
}
