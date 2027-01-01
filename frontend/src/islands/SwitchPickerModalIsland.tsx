/**
 * SwitchPickerModalIsland.tsx — selector de modelo de switch para Caja/Manga.
 * Sustituye al picker DOM `.pop-paper-switch-picker` que armaba panelDerecho.ts.
 */
import React, { useState } from "react"
import { IconAdd as Plus, IconClose as X } from "@/lib/ui/icons"
import { Button } from "@/components/ui/button"
import { ModalShell } from "@/components/ui/modal-shell"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { SwitchPickerPayload } from "@/lib/popPapel/switchPickerTypes"

export interface SwitchPickerModalIslandProps {
  payload: SwitchPickerPayload | null
  onClose: () => void
}

const SwitchPickerContent: React.FC<{ payload: SwitchPickerPayload; onClose: () => void }> = ({
  payload,
  onClose,
}) => {
  const [seleccion, setSeleccion] = useState(() =>
    payload.options[0] ? String(payload.options[0].id) : ""
  )

  return (
    <ModalShell
      open
      onClose={onClose}
      title="Agregar Switch al diagrama"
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
      <label className="text-xs font-medium text-slate-600" htmlFor="switch-picker-select">
        Modelo de Switch
      </label>
      <Select value={seleccion} onValueChange={setSeleccion}>
        <SelectTrigger id="switch-picker-select" className="h-9 w-full text-xs">
          <SelectValue placeholder="Seleccione el modelo de switch" />
        </SelectTrigger>
        <SelectContent className="max-h-[320px]">
          {payload.options.map((opcion) => (
            <SelectItem key={opcion.id} value={String(opcion.id)} className="text-xs">
              {opcion.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </ModalShell>
  )
}

export const SwitchPickerModalIsland: React.FC<SwitchPickerModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  return <SwitchPickerContent payload={payload} onClose={onClose} />
}
