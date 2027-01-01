import React from "react"
import { useHerramientasRed, type HerramientasRedState } from "@/islands/useHerramientasRed"
import { formatearDistancia } from "@/lib/informe/geo"
import {
  IconRuler as Ruler,
  IconShapes as Shapes,
  IconUpload as Upload,
  IconWrench as Wrench,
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
    <div id="flyout-herramientas" role="group" aria-label="Herramientas de red" className="flex flex-col py-1.5">
      <button
        type="button"
        data-rail-tool="medir"
        aria-pressed={activoMedir}
        title={`Medir distancia en línea (clic: punto · doble clic/Enter: terminar · Esc: deshacer último punto)${tooltipMedida}`}
        onClick={alPulsarMedir}
        className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
          activoMedir
            ? "bg-sky-50 font-semibold text-[#0085c8]"
            : "font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0085c8]"
        }`}
      >
        <Ruler className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{activoMedir ? "Detener medición" : "Medir distancia"}</span>
        {activoMedir && (
          <span className="ml-auto pl-2 text-[10px] font-normal text-[#0085c8]">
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
        className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
          activoInforme
            ? "bg-sky-50 font-semibold text-[#0085c8]"
            : "font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0085c8]"
        }`}
      >
        <Shapes className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{activoInforme ? "Detener área" : "Informe de área"}</span>
        {activoInforme && (
          <span className="ml-auto pl-2 text-[10px] font-normal text-[#0085c8]">
            {poligonoEnCurso.puntos > 0 ? `${poligonoEnCurso.puntos} vért.` : "activo"}
          </span>
        )}
      </button>
      <button
        type="button"
        data-rail-tool="importar-red"
        title="Importar un archivo y guardar sus elementos en la red del proyecto"
        onClick={abrirImportar}
        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#0085c8] cursor-pointer"
      >
        <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">Importar a red</span>
      </button>
    </div>
  )
}

export const HerramientasRedIsland: React.FC = () => {
  const state = useHerramientasRed()
  return (
    <>
      <div
        className="oz-rail-item oz-has-flyout"
        id="btn-menu-herramientas"
        data-rail="herramientas"
        data-rail-flyout="herramientas"
        data-rail-activo={state.activo ? "true" : "false"}
        title="Herramientas de red"
      >
        <button
          type="button"
          className="oz-rail-trigger"
          aria-label="Herramientas de red"
          aria-haspopup="true"
          aria-expanded="false"
          aria-controls="flyout-herramientas"
          title="Herramientas de red"
        >
          <Wrench aria-hidden="true" strokeWidth={2} />
        </button>
        <span className="oz-simple-tooltip" aria-hidden="true">Herramientas de red</span>
        <div className="oz-flyout-panel rail-flyout-herramientas" role="group" aria-label="Herramientas de red">
          <div className="oz-flyout-header">Herramientas de red</div>
          <HerramientasDockPanel state={state} />
        </div>
      </div>
      {state.portals}
    </>
  )
}

export default HerramientasRedIsland
