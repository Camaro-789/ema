import React, { useMemo, useState } from "react"
import { IconLightbulb, IconMapPin, IconTarget as Crosshair } from "@/lib/ui/icons"
import { ModalShell } from "@/components/ui/modal-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { legacy } from "@/lib/legacy/contracts"
import type { DiagramaOtdrPayload } from "@/lib/diagrama/otdrTypes"
import { showToast } from "@/lib/ui/toast"
import { Z_CLASS } from "@/lib/ui/zLayers"

interface DiagramaOtdrCalc {
  totalM: number
  atenuacionEstimadaDb: number | string
  postePrev?: { numero?: string | number } | null
  [key: string]: unknown
}

interface DiagramaOtdrModalIslandProps {
  payload: DiagramaOtdrPayload | null
  onClose: () => void
}

function calcularPreview(
  cableId: string,
  metros: string,
  nodoId: number | string,
  dir: "left" | "right"
): DiagramaOtdrCalc | null {
  const cid = parseInt(cableId, 10)
  const dist = parseFloat(metros)
  if (!cid || Number.isNaN(dist) || dist <= 0) return null
  const mapa = legacy.FTTHMapa
  if (!mapa || typeof mapa.calcularEventoOTDR !== "function") return null
  const raw: unknown = mapa.calcularEventoOTDR(cid, dist, nodoId, dir)
  if (!raw || typeof raw !== "object") return null
  return raw as DiagramaOtdrCalc
}

function textoPreview(metros: string, calc: DiagramaOtdrCalc | null): React.ReactNode {
  const dist = parseFloat(metros)
  if (!calc || Number.isNaN(dist) || dist <= 0) {
    return (
      <span className="inline-flex items-start gap-1.5">
        <IconLightbulb size={16} className="size-3.5 shrink-0 mt-0.5" />
        <span>Ingresa la distancia en metros para calcular el vano y poste más cercano.</span>
      </span>
    )
  }
  const vano = calc.postePrev
    ? `Cerca de Poste #${String(calc.postePrev.numero ?? "")}`
    : "Sobre el tendido del cable"
  return (
    <span className="inline-flex items-start gap-1.5">
      <IconMapPin size={16} className="size-3.5 shrink-0 mt-0.5" />
      <span>{`Punto a ${dist.toFixed(1)} m (Total cable: ${calc.totalM.toFixed(1)} m) · ${vano} · Pérdida est.: -${calc.atenuacionEstimadaDb} dB`}</span>
    </span>
  )
}

/**
 * Localizador OTDR del Diagrama lógico. Sustituye el diálogo que el motor
 * armaba con DOM directo (`#oz-diag-otdr-dialog`): ahora es un `ModalShell`
 * (Radix) con `Select` shadcn y preview React.
 */
export const DiagramaOtdrModalIsland: React.FC<DiagramaOtdrModalIslandProps> = ({
  payload,
  onClose,
}) => {
  const [cableId, setCableId] = useState("")
  const [metros, setMetros] = useState("")
  const [prevPayload, setPrevPayload] = useState<typeof payload>(null)

  if (prevPayload !== payload) {
    setPrevPayload(payload)
    if (payload) {
      const inicial =
        payload.initialCableId != null && payload.initialCableId > 0
          ? payload.initialCableId
          : payload.cables[0]?.id
      setCableId(inicial != null ? String(inicial) : "")
      setMetros("")
    }
  }

  const calc = useMemo(() => {
    if (!payload) return null
    return calcularPreview(cableId, metros, payload.nodoId, payload.dir)
  }, [payload, cableId, metros])

  if (!payload) return null

  const isLeft = payload.dir === "left"
  const preview = textoPreview(metros, calc)

  const handleSubmit = () => {
    const cid = parseInt(cableId, 10)
    const dist = parseFloat(metros)
    if (!cid || Number.isNaN(dist) || dist <= 0) {
      showToast("Ingresa una distancia válida en metros.", "error")
      return
    }
    onClose()
    payload.onSubmit(cid, dist)
  }

  return (
    <ModalShell
      open={Boolean(payload)}
      onClose={onClose}
      eyebrow="Localizador de Fallas OTDR"
      title={`OTDR — ${
        isLeft
          ? "Sentido Izquierda (Hacia Origen/OLT)"
          : "Sentido Derecha (Hacia Clientes/Red)"
      }`}
      icon={<Crosshair className="w-3.5 h-3.5" />}
      widthClassName="w-[540px] max-w-[95vw]"
      contentClassName={Z_CLASS.modal}
      closeTitle="Cerrar localizador OTDR"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 rounded-none border-slate-300 px-4 text-xs font-semibold text-slate-700"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSubmit}
            className="h-8 gap-1.5 rounded-none bg-red-600 px-4 text-xs font-bold uppercase tracking-wider text-white hover:bg-red-700"
          >
            <Crosshair className="w-3.5 h-3.5" /> Localizar en Mapa
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 bg-white p-4 text-xs">
        <div className="border border-red-200 bg-red-50 px-3 py-2.5">
          <div className="mb-1 text-[11.5px] font-bold text-red-800">
            Localizador Geográfico de Fallas en Red Óptica (OTDR)
          </div>
          <div className="text-[11px] leading-relaxed text-red-900">
            Ingresa los metros de distancia medidos desde el nodo para proyectar con precisión
            el punto sobre el cable en el mapa exterior.
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="diag-otdr-cable" className="text-[11px] font-bold text-slate-700">
            1. Selecciona el Cable:
          </Label>
          <Select value={cableId} onValueChange={setCableId}>
            <SelectTrigger
              id="diag-otdr-cable"
              className="h-9 w-full rounded-none border-slate-300 text-xs font-semibold"
            >
              <SelectValue placeholder="Selecciona un cable" />
            </SelectTrigger>
            <SelectContent className={Z_CLASS.popoverElevated}>
              {payload.cables.map((cable) => (
                <SelectItem key={cable.id} value={String(cable.id)} className="text-xs">
                  {`${cable.nombre} [Lado ${cable.lado || "entrada"}]`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="diag-otdr-dist" className="text-[11px] font-bold text-slate-700">
            2. Distancia OTDR (metros):
          </Label>
          <Input
            id="diag-otdr-dist"
            type="number"
            min={0}
            step={1}
            placeholder="Ej: 350"
            value={metros}
            onChange={(event) => setMetros(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                handleSubmit()
              }
            }}
            className="h-9 rounded-none border-slate-300 text-[13px] font-bold"
          />
        </div>

        <div className="border border-sky-200 bg-sky-50 px-2.5 py-2 text-[11px] leading-relaxed text-sky-800">
          {preview}
        </div>
      </div>
    </ModalShell>
  )
}
