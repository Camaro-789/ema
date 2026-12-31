/**
 * DiagramaSplitterPickerIsland.tsx — selector de aparato/splitter del Diagrama
 * lógico. Sustituye al picker DOM `#diag-splitter-picker` que armaba
 * diagramaCablesModals.ts.
 */
import React, { useState } from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { DiagramaSplitterPickerPayload } from "@/lib/diagrama/splitterPickerTypes"

export interface DiagramaSplitterPickerIslandProps {
  payload: DiagramaSplitterPickerPayload | null
  onClose: () => void
}

export const DiagramaSplitterPickerIsland: React.FC<DiagramaSplitterPickerIslandProps> = ({
  payload,
  onClose,
}) => {
  const [categoria, setCategoria] = useState("")
  const [tipoId, setTipoId] = useState("")
  const [prevPayload, setPrevPayload] = useState<DiagramaSplitterPickerPayload | null>(null)

  if (prevPayload !== payload) {
    setPrevPayload(payload)
    if (payload) {
      setCategoria(payload.categoria)
      setTipoId(payload.tipos[0] ? String(payload.tipos[0].id) : "")
    }
  }

  if (!payload) return null

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Diagrama lógico"
      title={`Añadir ${payload.etiqueta} al Nodo`}
      widthClassName="w-[380px] max-w-[95vw]"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-diag-picker-close="1"
            className="btn-secondary h-8 rounded-none border-slate-300 px-4 text-xs font-semibold text-slate-700"
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            id="btn-diag-confirm-splitter"
            className="btn-primary h-8 rounded-none bg-[#1d68bd] px-4 text-xs font-bold text-white hover:bg-[#17579f]"
            onClick={() => {
              if (!tipoId) return
              const enviar = payload.onSubmit
              onClose()
              enviar(tipoId)
            }}
          >
            Añadir
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 bg-white p-4 text-xs">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="diag-select-categoria" className="text-[11px] font-bold text-slate-700">
            Tipo de aparato
          </Label>
          <Select
            value={categoria}
            onValueChange={(nueva) => {
              if (nueva === categoria) return
              onClose()
              payload.onCategoriaChange(nueva)
            }}
          >
            <SelectTrigger
              id="diag-select-categoria"
              title="Tipo de aparato"
              className="h-9 w-full rounded-none border-slate-300 text-xs font-semibold"
            >
              <SelectValue placeholder="Selecciona el tipo de aparato" />
            </SelectTrigger>
            <SelectContent>
              {payload.categorias.map((cat) => (
                <SelectItem key={cat.value} value={cat.value} className="text-xs">
                  {cat.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="diag-select-splitter" className="text-[11px] font-bold text-slate-700">
            Plantilla
          </Label>
          <Select value={tipoId} onValueChange={setTipoId}>
            <SelectTrigger
              id="diag-select-splitter"
              className="h-9 w-full rounded-none border-slate-300 text-xs font-semibold"
            >
              <SelectValue placeholder="Selecciona una plantilla" />
            </SelectTrigger>
            <SelectContent>
              {payload.tipos.map((tipo) => (
                <SelectItem key={String(tipo.id)} value={String(tipo.id)} className="text-xs">
                  {tipo.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </ModalShell>
  )
}
