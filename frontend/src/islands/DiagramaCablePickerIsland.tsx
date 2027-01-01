/**
 * DiagramaCablePickerIsland.tsx — selector de cable candidato del Diagrama
 * lógico (anclar extremo, sangrar o dividir). Sustituye al picker DOM
 * `#diag-cable-picker` que armaba diagramaCablesModals.ts.
 */
import React, { useState } from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { Button } from "@/components/ui/button"
import { IconCable } from "@/lib/ui/icons"
import type {
  DiagramaCableCandidato,
  DiagramaCableModo,
  DiagramaCablePickerPayload,
} from "@/lib/diagrama/cablePickerTypes"

export interface DiagramaCablePickerIslandProps {
  payload: DiagramaCablePickerPayload | null
  onClose: () => void
}

interface CableCandCardProps {
  cand: DiagramaCableCandidato
  ladoTxt: string
  onAsignar: (cableId: number, extremo: string) => void
  onSangrar: (cableId: number) => void
  onDividir: (
    cableId: number,
    modo: DiagramaCableModo,
    fibras: Array<number | string>
  ) => boolean
  onClose: () => void
}

const ESTILO_CAND =
  "w-full flex flex-col gap-0.5 mb-2 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-left"

const CableCandCard: React.FC<CableCandCardProps> = ({
  cand,
  ladoTxt,
  onAsignar,
  onSangrar,
  onDividir,
  onClose,
}) => {
  const [modo, setModo] = useState<DiagramaCableModo>("corte")
  const [seleccion, setSeleccion] = useState<Record<string, boolean>>({})

  if (cand.accion !== "dividir") {
    return (
      <button
        type="button"
        id={`diag-cable-cand-${cand.cableId}`}
        data-cable-id={cand.cableId}
        data-accion="asignar"
        data-extremo={cand.extremo}
        className={`${ESTILO_CAND} btn-cable-cand cursor-pointer hover:bg-slate-100`}
        onClick={() => {
          onClose()
          onAsignar(cand.cableId, cand.extremo)
        }}
      >
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900">
          <IconCable size={16} className="size-3.5 text-sky-700" />
          <span>{cand.nombre}</span>
        </span>
        <span className="text-[11px] text-slate-500">
          {`termina aquí${cand.extremo ? " · extremo " + cand.extremo : ""} · entra como ${ladoTxt.toLowerCase()}`}
        </span>
      </button>
    )
  }

  const toggleFibra = (id: number | string, checked: boolean) => {
    setSeleccion((prev) => ({ ...prev, [String(id)]: checked }))
  }

  const aplicar = () => {
    const ids = cand.fibras
      .filter((f) => seleccion[String(f.id)])
      .map((f) => f.id)
    const continuar = onDividir(cand.cableId, modo, ids)
    if (continuar) onClose()
  }

  return (
    <div
      id={`diag-cable-cand-${cand.cableId}`}
      data-cable-id={cand.cableId}
      data-accion="dividir"
      className={`${ESTILO_CAND} diag-cable-corte cursor-default`}
    >
      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900">
        <IconCable size={16} className="size-3.5 text-sky-700" />
        <span>{cand.nombre}</span>
      </span>
      <span className="text-[11px] text-slate-500">pasa por aquí · corte o sangrado</span>
      <div className="mt-1.5 flex gap-3 text-xs text-slate-900">
        <label className="flex items-center gap-1">
          <input
            type="radio"
            name={`modo-${cand.cableId}`}
            value="corte"
            checked={modo === "corte"}
            onChange={() => setModo("corte")}
          />
          Corte
        </label>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            name={`modo-${cand.cableId}`}
            value="sangrado"
            checked={modo === "sangrado"}
            onChange={() => setModo("sangrado")}
          />
          Sangrado
        </label>
      </div>
      <div
        id={`fibras-${cand.cableId}`}
        className="mt-1.5 border-t border-dashed border-slate-300 pt-1.5"
        style={{
          display: modo === "sangrado" ? "block" : "none",
          maxHeight: 130,
          overflow: "auto",
        }}
      >
        <div className="mb-1 text-[10.5px] text-slate-500">
          Fibras que se PICAN (las demás siguen de paso)
        </div>
        {cand.fibras.length ? (
          cand.fibras.map((f) => (
            <label
              key={String(f.id)}
              className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-900"
            >
              <input
                type="checkbox"
                id={`chk-${f.id}`}
                data-cable-id={cand.cableId}
                data-fibra-id={f.id}
                value={f.id}
                checked={Boolean(seleccion[String(f.id)])}
                onChange={(e) => toggleFibra(f.id, e.target.checked)}
              />
              <span
                className="inline-block size-2.5 rounded-sm border border-slate-300"
                style={{ background: f.colorHex || "#888" }}
              />
              {f.nombre}
            </label>
          ))
        ) : (
          <div className="text-[11px] text-slate-500">(el cable no declara hilos)</div>
        )}
      </div>
      <div className="mt-2 flex gap-1.5">
        <Button
          type="button"
          size="sm"
          id={`sangrar-${cand.cableId}`}
          data-cable-id={cand.cableId}
          className="btn-cable-sangrar-continuo h-7 flex-1 rounded-md bg-emerald-500 px-2.5 text-[11.5px] text-white hover:bg-emerald-600"
          onClick={() => {
            onClose()
            onSangrar(cand.cableId)
          }}
        >
          Sangrar cable
        </Button>
        <Button
          type="button"
          size="sm"
          id={`aplicar-${cand.cableId}`}
          data-cable-id={cand.cableId}
          className="btn-cable-aplicar h-7 flex-1 rounded-md bg-[#1d68bd] px-2.5 text-[11.5px] text-white hover:bg-[#17579f]"
          onClick={aplicar}
        >
          Dividir cable
        </Button>
      </div>
    </div>
  )
}

export const DiagramaCablePickerIsland: React.FC<DiagramaCablePickerIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Diagrama lógico"
      title={`Agregar cable de ${payload.ladoTxt}`}
      widthClassName="w-[380px] max-w-[95vw]"
      bodyClassName="min-h-0 overflow-auto"
      footer={
        <Button
          type="button"
          variant="outline"
          size="sm"
          id="diag-cable-cancel"
          className="h-8 rounded-md border-slate-300 px-3 text-xs"
          onClick={onClose}
        >
          Cerrar
        </Button>
      }
    >
      <div id="diag-cable-picker" className="flex flex-col p-4 text-xs">
        {payload.candidatos.length ? (
          payload.candidatos.map((cand) => (
            <CableCandCard
              key={`${cand.cableId}-${cand.accion}`}
              cand={cand}
              ladoTxt={payload.ladoTxt}
              onAsignar={payload.onAsignar}
              onSangrar={payload.onSangrar}
              onDividir={payload.onDividir}
              onClose={onClose}
            />
          ))
        ) : (
          <div className="text-[12.5px] text-slate-500">{payload.mensajeVacio}</div>
        )}
      </div>
    </ModalShell>
  )
}
