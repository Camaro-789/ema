/**
 * celdas.tsx — Render de cada celda de la grilla del Informe.
 * Resuelve los tipos especiales: swatch de color TIA-598, banderas ✓/—,
 * longitudes formateadas y la columna Acciones (info + centrar en mapa).
 */
import React from "react"
import { IconCheck, IconTarget as Crosshair, IconInfo as Info } from "@/lib/ui/icons"
import { formatearDistancia, type InformeFeature } from "@/lib/informe/geo"
import { COLUMNAS_BOOLEANAS } from "./columns"

export interface AccionesFila {
  onInfo: (fila: InformeFeature) => void
  onCentrar: (fila: InformeFeature) => void
}

interface ColorTia {
  n: number
  nombre: string
  hex: string
}

function MuestraColor({ color }: { color: ColorTia | null | undefined }) {
  if (!color) return <span className="text-[#94a3b8]">—</span>
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      <span
        className="inline-block size-3 shrink-0 border border-[#0f172a]/30"
        style={{ backgroundColor: color.hex }}
      />
      <span className="truncate">
        {color.n} {color.nombre}
      </span>
    </span>
  )
}

function Bandera({ valor }: { valor: boolean }) {
  if (!valor) return <span className="text-[#cbd5e1]">—</span>
  return <IconCheck size={16} className="inline size-3.5 text-emerald-600" aria-label="Sí" />
}

export const CeldaInforme: React.FC<{
  colId: string
  fila: InformeFeature
  acciones: AccionesFila
}> = ({ colId, fila, acciones }) => {
  const valores = fila.properties?.informe || {}

  if (colId === "acciones") {
    return (
      <span className="inline-flex items-center gap-1">
        <button
          type="button"
          title="Ver detalle del elemento"
          aria-label="Ver detalle"
          onClick={() => acciones.onInfo(fila)}
          className="inline-flex items-center justify-center size-5 border border-[#cbd5e1] bg-white text-[#0b4a6f] hover:bg-[#e6f3fb] cursor-pointer"
        >
          <Info className="size-3" />
        </button>
        <button
          type="button"
          title="Centrar y resaltar en el mapa"
          aria-label="Centrar en el mapa"
          onClick={() => acciones.onCentrar(fila)}
          className="inline-flex items-center justify-center size-5 border border-[#cbd5e1] bg-white text-[#0b4a6f] hover:bg-[#e6f3fb] cursor-pointer"
        >
          <Crosshair className="size-3" />
        </button>
      </span>
    )
  }

  if (colId === "colorFibra") return <MuestraColor color={valores.colorFibra} />
  if (colId === "colorTubo") return <MuestraColor color={valores.colorTubo} />

  if (COLUMNAS_BOOLEANAS.has(colId)) return <Bandera valor={Boolean(valores[colId])} />

  const valor = valores[colId]

  if (colId === "longitudM") {
    const metros = Number(valor)
    if (!Number.isFinite(metros) || metros <= 0) return <span className="text-[#94a3b8]">—</span>
    return <span className="font-mono">{formatearDistancia(metros)}</span>
  }

  if (typeof valor === "number") {
    return <span className="font-mono">{valor}</span>
  }

  const texto = valor == null ? "" : String(valor)
  if (!texto) return <span className="text-[#94a3b8]">—</span>
  if (colId === "creado" && texto.length > 16) {
    return <span className="font-mono" title={texto}>{texto.slice(0, 16).replace("T", " ")}</span>
  }
  return <span title={texto}>{texto}</span>
}
