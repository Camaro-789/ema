/**
 * CablePickerModalIsland.tsx — selector de cable real para Caja/Manga.
 * Sustituye al picker DOM `.pop-paper-cable-picker` que armaba popPapel.ts.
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
import type { CablePickerPayload } from "@/lib/popPapel/cablePickerTypes"

export interface CablePickerModalIslandProps {
  payload: CablePickerPayload | null
  onClose: () => void
}

const CablePickerContent: React.FC<{ payload: CablePickerPayload; onClose: () => void }> = ({
  payload,
  onClose,
}) => {
  const [seleccion, setSeleccion] = useState(() =>
    payload.options[0] ? String(payload.options[0].id) : ""
  )
  const sinCandidatos = payload.options.length === 0

  return (
    <ModalShell
      open
      onClose={onClose}
      title={`Agregar cable de ${payload.lado.toUpperCase()}`}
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
              const id = Number(seleccion || 0)
              if (!id) return
              const enviar = payload.onSubmit
              onClose()
              enviar(id)
            }}
          >
            <Plus className="size-3.5" /> Añadir
          </Button>
        </>
      }
    >
      <label className="text-xs font-medium text-slate-600" htmlFor="cable-picker-select">
        Seleccione un cable real existente
      </label>
      <Select value={seleccion} onValueChange={setSeleccion} disabled={sinCandidatos}>
        <SelectTrigger id="cable-picker-select" className="h-9 w-full text-xs">
          <SelectValue placeholder="Seleccione un cable" />
        </SelectTrigger>
        <SelectContent className="max-h-[320px]">
          {sinCandidatos ? (
            <div className="px-2 py-1.5 text-[11px] text-slate-400">{payload.emptyMessage}</div>
          ) : (
            payload.options.map((opcion) => (
              <SelectItem key={opcion.id} value={String(opcion.id)} className="text-xs">
                {opcion.label}
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </ModalShell>
  )
}

export const CablePickerModalIsland: React.FC<CablePickerModalIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  return <CablePickerContent payload={payload} onClose={onClose} />
}
