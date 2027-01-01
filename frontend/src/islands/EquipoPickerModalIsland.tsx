/**
 * EquipoPickerModalIsland.tsx — selector de tipo de equipo para Caja/Manga.
 * Sustituye al picker DOM `.pop-paper-equipment-picker` que armaba popPapel.ts.
 */
import React, { useState } from "react"
import { IconAdd as Plus, IconClose as X } from "@/lib/ui/icons"
import { Button } from "@/components/ui/button"
import { ModalShell } from "@/components/ui/modal-shell"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { EquipoPickerPayload } from "@/lib/popPapel/equipoPickerTypes"

export interface EquipoPickerModalIslandProps {
  payload: EquipoPickerPayload | null
  onClose: () => void
}

const ETIQUETA_CATEGORIA: Record<string, string> = {
  olt: "OLT",
  odf: "ODF",
  switches: "SWITCHES",
  splitter: "SPLITTER",
}

const EquipoPickerContent: React.FC<{ payload: EquipoPickerPayload; onClose: () => void }> = ({
  payload,
  onClose,
}) => {
  const claveOpcion = (opcion: { id: number; categoria: string }) =>
    `${opcion.categoria}:${opcion.id}`
  const [seleccion, setSeleccion] = useState(() =>
    payload.options[0] ? claveOpcion(payload.options[0]) : ""
  )
  const sinCandidatos = payload.options.length === 0
  const categorias: string[] = []
  for (const opcion of payload.options) {
    if (!categorias.includes(opcion.categoria)) categorias.push(opcion.categoria)
  }

  return (
    <ModalShell
      open
      onClose={onClose}
      title="Agregar equipo al POP"
      eyebrow="Caja / Manga"
      widthClassName="w-[400px] max-w-[95vw]"
      bodyClassName="p-4 gap-2"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 px-3 text-xs"
            onClick={onClose}
          >
            <X className="size-3.5" /> Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1 px-3 text-xs"
            disabled={sinCandidatos || !seleccion}
            onClick={() => {
              const elegido = payload.options.find(
                (opcion) => claveOpcion(opcion) === seleccion
              )
              if (!elegido) return
              const enviar = payload.onSubmit
              onClose()
              enviar(elegido)
            }}
          >
            <Plus className="size-3.5" /> Añadir
          </Button>
        </>
      }
    >
      <label className="text-xs font-medium text-slate-600" htmlFor="equipo-picker-select">
        Tipo de objeto
      </label>
      <Select value={seleccion} onValueChange={setSeleccion} disabled={sinCandidatos}>
        <SelectTrigger id="equipo-picker-select" className="h-9 w-full text-xs">
          <SelectValue placeholder="Seleccione el tipo de equipo" />
        </SelectTrigger>
        <SelectContent className="max-h-[320px]">
          {sinCandidatos ? (
            <div className="px-2 py-1.5 text-[11px] text-slate-400">{payload.emptyMessage}</div>
          ) : (
            categorias.map((categoria) => (
              <SelectGroup key={categoria}>
                <SelectLabel className="text-[10px] font-semibold uppercase text-slate-500">
                  {ETIQUETA_CATEGORIA[categoria] || categoria.toUpperCase()}
                </SelectLabel>
                {payload.options
                  .filter((opcion) => opcion.categoria === categoria)
                  .map((opcion) => (
                    <SelectItem
                      key={claveOpcion(opcion)}
                      value={claveOpcion(opcion)}
                      className="text-xs"
                    >
                      {opcion.label}
                    </SelectItem>
                  ))}
              </SelectGroup>
            ))
          )}
        </SelectContent>
      </Select>
    </ModalShell>
  )
}

export const EquipoPickerModalIsland: React.FC<EquipoPickerModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  return <EquipoPickerContent payload={payload} onClose={onClose} />
}
