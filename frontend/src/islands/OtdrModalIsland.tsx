import React, { useMemo, useState } from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { Z_CLASS } from "@/lib/ui/zLayers"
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
import {
  IconTarget as Crosshair,
  IconLightbulb,
  IconMapPin,
  IconWarning,
} from "@/lib/ui/icons"
import { legacy } from "@/lib/legacy/contracts"
import { showToast } from "@/lib/ui/toast"

export interface OtdrCableOption {
  id: number
  nombre: string
  distanciaAprox: number
}

export interface OtdrModalPayload {
  mode: "global" | "cable"
  cables?: OtdrCableOption[]
  cableId?: number
  cableNombre?: string
  extA?: number | null
  extB?: number | null
}

interface OtdrModalIslandProps {
  payload: OtdrModalPayload | null
  onClose: () => void
}

interface OtdrPreview {
  valid: boolean
  calc: {
    totalM: number
    atenuacionEstimadaDb: number | string
    excedeLongitud?: boolean
    [key: string]: unknown
  } | null
}

export const OtdrModalIsland: React.FC<OtdrModalIslandProps> = ({ payload, onClose }) => {
  const [cableId, setCableId] = useState("")
  const [dir, setDir] = useState<"right" | "left">("right")
  const [metros, setMetros] = useState("")

  const [prevPayload, setPrevPayload] = useState<typeof payload>(null)
  if (prevPayload !== payload) {
    setPrevPayload(payload)
    if (payload) {
      const initialId =
        payload.cableId ?? (payload.cables && payload.cables.length ? payload.cables[0].id : undefined)
      setCableId(initialId != null ? String(initialId) : "")
      setDir("right")
      setMetros("")
    }
  }

  const preview: OtdrPreview = useMemo(() => {
    if (!payload) return { valid: false, calc: null }
    const cid = parseInt(cableId, 10)
    const dist = parseFloat(metros)
    if (!cid || Number.isNaN(dist) || dist <= 0) return { valid: false, calc: null }
    const mapa = legacy.FTTHMapa
    if (!mapa || typeof mapa.calcularEventoOTDR !== "function") return { valid: false, calc: null }
    return { valid: true, calc: mapa.calcularEventoOTDR(cid, dist, null, dir) }
  }, [payload, cableId, metros, dir])

  if (!payload) return null

  const isGlobal = payload.mode === "global"
  const distNum = parseFloat(metros)

  const handleSubmit = () => {
    const cid = parseInt(cableId, 10)
    const dist = parseFloat(metros)
    if (!cid || Number.isNaN(dist) || dist < 0) {
      showToast(
          "Selecciona un cable e ingresa una distancia válida en metros",
          "error"
      )
      return
    }
    const mapa = legacy.FTTHMapa
    onClose()
    if (mapa && typeof mapa.localizarEventoOTDR === "function") {
      mapa.localizarEventoOTDR(cid, dist, null, dir)
    }
  }

  const previewMessage = () => {
    if (!preview.valid) {
      return (
        <span className="inline-flex items-start gap-1.5">
          <IconLightbulb size={16} className="size-3.5 shrink-0 mt-0.5" />
          <span>Ingresa los metros para calcular la posición geodésica y el vano de postes.</span>
        </span>
      )
    }
    if (!preview.calc) {
      return (
        <span className="inline-flex items-start gap-1.5">
          <IconWarning size={16} className="size-3.5 shrink-0 mt-0.5" />
          <span>No se pudo calcular la posición sobre este cable (geometría no disponible).</span>
        </span>
      )
    }
    const calc = preview.calc
    const base = `Falla a ${distNum.toFixed(1)} m (Total cable: ${calc.totalM.toFixed(1)} m) · Atenuación est.: -${calc.atenuacionEstimadaDb} dB`
    return (
      <span className="inline-flex items-start gap-1.5">
        <IconMapPin size={16} className="size-3.5 shrink-0 mt-0.5" />
        <span>{calc.excedeLongitud ? `${base} · Excede la longitud del cable` : base}</span>
      </span>
    )
  }

  return (
    <ModalShell
      open={Boolean(payload)}
      onClose={onClose}
      eyebrow={isGlobal ? "Localizador de Fallas OTDR" : "Diagnóstico Reflectometría OTDR"}
      title={isGlobal ? "Localizador de Fallas OTDR" : payload.cableNombre || "Diagnóstico OTDR"}
      icon={<Crosshair className="w-3.5 h-3.5" />}
      widthClassName={isGlobal ? "w-[450px] max-w-[95vw]" : "w-[420px] max-w-[95vw]"}
      closeTitle="Cerrar diagnóstico OTDR"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 px-4 text-xs font-semibold rounded-none border-slate-300 text-slate-700"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSubmit}
            className="h-8 px-4 text-xs font-bold uppercase tracking-wider rounded-none bg-red-600 hover:bg-red-700 text-white gap-1.5"
          >
            <Crosshair className="w-3.5 h-3.5" /> Localizar en Mapa
          </Button>
        </>
      }
    >
      <div className="p-4 flex flex-col gap-3 bg-white text-xs">
        <p className="text-[11.5px] text-slate-600 leading-relaxed">
          {isGlobal
            ? "Selecciona el cable medido y la distancia reportada por tu instrumento reflectómetro para proyectar el punto exacto del corte sobre el mapa."
            : "Ingresa la distancia medida por el reflectómetro para calcular el punto exacto de la falla o corte sobre la ruta física."}
        </p>

        {isGlobal ? (
          <div>
            <Label className="block text-[11px] font-bold text-slate-700 mb-1">
              Cable de Fibra a Diagnosticar:
            </Label>
            <Select value={cableId} onValueChange={setCableId}>
              <SelectTrigger className="h-8 text-xs font-semibold">
                <SelectValue placeholder="Selecciona un cable..." />
              </SelectTrigger>
              <SelectContent className={Z_CLASS.popoverElevated}>
                {(payload.cables || []).map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.nombre} ({c.distanciaAprox.toFixed(0)} m)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div className="bg-slate-50 border border-slate-200 p-2 text-[11.5px]">
            <div>
              <b>Cable:</b> {payload.cableNombre || "Cable"}
            </div>
            <div className="text-slate-500 mt-0.5">
              Extremo A: {payload.extA ? `Nodo #${payload.extA}` : "Inicio"} · Extremo B:{" "}
              {payload.extB ? `Nodo #${payload.extB}` : "Fin"}
            </div>
          </div>
        )}

        <div>
          <Label className="block text-[11px] font-bold text-slate-700 mb-1">
            {isGlobal ? "Dirección de Disparo del OTDR:" : "Origen de Medición (Desde dónde se disparó):"}
          </Label>
          <Select value={dir} onValueChange={(v) => setDir(v as "right" | "left")}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Dirección" />
            </SelectTrigger>
            <SelectContent className={Z_CLASS.popoverElevated}>
              <SelectItem value="right">
                {isGlobal
                  ? "Desde el Inicio (Extremo A) hacia el Fin"
                  : `Extremo A (Hacia Extremo B)${payload.extA ? ` — Nodo #${payload.extA}` : ""}`}
              </SelectItem>
              <SelectItem value="left">
                {isGlobal
                  ? "Desde el Fin (Extremo B) hacia el Inicio"
                  : `Extremo B (Hacia Extremo A)${payload.extB ? ` — Nodo #${payload.extB}` : ""}`}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="block text-[11px] font-bold text-slate-700 mb-1">
            Distancia del Evento / Falla (metros):
          </Label>
          <Input
            type="number"
            min="0"
            step="1"
            value={metros}
            onChange={(e) => setMetros(e.target.value)}
            placeholder={isGlobal ? "Ej: 450" : "Ej: 350"}
            className="h-8 text-xs font-mono font-bold border-slate-300"
          />
        </div>

        <div
          className={`text-[11px] px-2.5 py-2 border ${
            preview.valid && preview.calc && preview.calc.excedeLongitud
              ? "bg-amber-50 border-amber-200 text-amber-800"
              : "bg-sky-50 border-sky-200 text-sky-700"
          }`}
        >
          {previewMessage()}
        </div>
      </div>
    </ModalShell>
  )
}
