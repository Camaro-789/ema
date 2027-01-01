/**
 * SplitterPickerModalIsland.tsx — selector de modelo para agregar un splitter
 * al diagrama de Caja/Manga. Sustituye al picker DOM que armaba popPapel.ts.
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
import type { SplitterPickerPayload } from "@/lib/popPapel/splitterPickerTypes"

export interface SplitterPickerModalIslandProps {
  payload: SplitterPickerPayload | null
  onClose: () => void
}

function primerTipo(payload: SplitterPickerPayload): string {
  for (const grupo of payload.grupos) {
    const primero = grupo.options[0]
    if (primero) return String(primero.id)
  }
  return ""
}

const SplitterPickerContent: React.FC<{ payload: SplitterPickerPayload; onClose: () => void }> = ({
  payload,
  onClose,
}) => {
  const [seleccion, setSeleccion] = useState(() => primerTipo(payload))
  const tieneOpciones = payload.grupos.some((grupo) => grupo.options.length > 0)

  return (
    <ModalShell
      open
      onClose={onClose}
      title="Agregar splitter al diagrama"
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
            disabled={!seleccion}
            onClick={() => {
              const tipoId = Number(seleccion || 0)
              if (!tipoId) return
              const enviar = payload.onSubmit
              onClose()
              enviar(tipoId)
            }}
          >
            <Plus className="size-3.5" /> Añadir
          </Button>
        </>
      }
    >
      <label className="text-xs font-medium text-slate-600" htmlFor="splitter-picker-select">
        Modelo AC o AF
      </label>
      <Select value={seleccion} onValueChange={setSeleccion} disabled={!tieneOpciones}>
        <SelectTrigger id="splitter-picker-select" className="h-9 w-full text-xs">
          <SelectValue placeholder="Seleccione el modelo de splitter" />
        </SelectTrigger>
        <SelectContent className="max-h-[320px]">
          {payload.grupos.map((grupo) => (
            <SelectGroup key={grupo.label}>
              <SelectLabel className="text-[10px] font-semibold uppercase text-slate-500">
                {grupo.label}
              </SelectLabel>
              {grupo.options.length ? (
                grupo.options.map((opcion) => (
                  <SelectItem key={opcion.id} value={String(opcion.id)} className="text-xs">
                    {opcion.label}
                  </SelectItem>
                ))
              ) : (
                <div className="px-2 py-1.5 text-[11px] text-slate-400">
                  (sin tipos configurados)
                </div>
              )}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </ModalShell>
  )
}

export const SplitterPickerModalIsland: React.FC<SplitterPickerModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  return <SplitterPickerContent payload={payload} onClose={onClose} />
}
