/**
 * InformeGrid.tsx — Grilla de datos del Informe.
 * Columna de índice, checkbox por fila, checkbox maestro en la cabecera,
 * cabeceras compactas con truncado, scroll horizontal y columna Acciones.
 */
import React, { useMemo } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import type { InformeFeature } from "@/lib/informe/geo"
import type { InformeColumn } from "./columns"
import { CeldaInforme, type AccionesFila } from "./celdas"

export interface InformeGridProps {
  columnas: InformeColumn[]
  filas: InformeFeature[]
  seleccion: Set<string>
  onSeleccion: (claves: Set<string>) => void
  acciones: AccionesFila
  mensajeVacio?: string
  claveFila: (fila: InformeFeature) => string
}

export const InformeGrid: React.FC<InformeGridProps> = ({
  columnas,
  filas,
  seleccion,
  onSeleccion,
  acciones,
  mensajeVacio = "Sin elementos dentro del polígono",
  claveFila,
}) => {
  const claves = useMemo(() => filas.map((f) => claveFila(f)), [filas, claveFila])
  const seleccionadasAqui = claves.filter((c) => seleccion.has(c)).length
  const todas = filas.length > 0 && seleccionadasAqui === filas.length
  const algunas = seleccionadasAqui > 0 && !todas

  const alternarTodas = (marcar: boolean) => {
    const siguiente = new Set(seleccion)
    for (const clave of claves) {
      if (marcar) siguiente.add(clave)
      else siguiente.delete(clave)
    }
    onSeleccion(siguiente)
  }

  const alternarFila = (clave: string, marcar: boolean) => {
    const siguiente = new Set(seleccion)
    if (marcar) siguiente.add(clave)
    else siguiente.delete(clave)
    onSeleccion(siguiente)
  }

  if (filas.length === 0) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center bg-white">
        <div className="p-8 text-center">
          <div className="text-xs font-semibold text-[#64748b]">{mensajeVacio}</div>
          <div className="text-[10.5px] text-[#94a3b8] mt-1">
            El informe sólo muestra lo que el polígono encierra o intercepta.
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 min-h-0 overflow-auto bg-white">
      <table className="border-collapse w-max min-w-full text-[11px]">
        <thead className="sticky top-0 z-10">
          <tr className="bg-[#eef2f7] text-[#334155]">
            <th className="sticky left-0 z-20 bg-[#eef2f7] w-9 min-w-9 px-1.5 py-1.5 text-right text-[10px] font-bold border-b border-r border-[#dbe3ec]">
              #
            </th>
            <th className="w-8 min-w-8 px-1.5 py-1.5 border-b border-r border-[#dbe3ec] text-center">
              <Checkbox
                checked={todas ? true : algunas ? "indeterminate" : false}
                onCheckedChange={(valor) => alternarTodas(Boolean(valor))}
                aria-label="Seleccionar todas las filas"
              />
            </th>
            {columnas.map((col) => (
              <th
                key={col.id}
                title={col.label}
                style={{ width: col.width, minWidth: col.width, maxWidth: col.width }}
                className={cn(
                  "px-2 py-1.5 border-b border-r border-[#dbe3ec] text-left text-[10px] font-bold uppercase tracking-wide truncate",
                  col.align === "right" && "text-right",
                  col.align === "center" && "text-center"
                )}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, indice) => {
            const clave = claves[indice]
            const marcada = seleccion.has(clave)
            return (
              <tr
                key={clave}
                className={cn(
                  "hover:bg-[#f8fafc]",
                  marcada && "bg-[#e6f3fb] hover:bg-[#dceffb]"
                )}
              >
                <td
                  className={cn(
                    "sticky left-0 z-[1] px-1.5 py-1 text-right font-mono text-[10px] text-[#64748b] border-b border-r border-[#eef2f7]",
                    marcada ? "bg-[#e6f3fb]" : "bg-white"
                  )}
                >
                  {indice + 1}
                </td>
                <td
                  className={cn(
                    "px-1.5 py-1 text-center border-b border-r border-[#eef2f7]",
                    marcada && "bg-[#e6f3fb]"
                  )}
                >
                  <Checkbox
                    checked={marcada}
                    onCheckedChange={(valor) => alternarFila(clave, Boolean(valor))}
                    aria-label={`Seleccionar fila ${indice + 1}`}
                  />
                </td>
                {columnas.map((col) => (
                  <td
                    key={col.id}
                    style={{ width: col.width, minWidth: col.width, maxWidth: col.width }}
                    className={cn(
                      "px-2 py-1 border-b border-r border-[#eef2f7] truncate",
                      col.align === "right" && "text-right",
                      col.align === "center" && "text-center"
                    )}
                  >
                    <CeldaInforme colId={col.id} fila={fila} acciones={acciones} />
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
