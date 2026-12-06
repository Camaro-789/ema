import React, { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardContent } from "@/components/ui/card"
import {
  Zap,
  Radio,
  X,
  Minus,
  Maximize2,
  Square,
  ChevronDown,
  ChevronUp,
} from "lucide-react"

export interface TraceStepItem {
  raw: string
  num: number
  category: "nap" | "manga" | "splitter" | "olt" | "odf" | "cable" | "otro"
  badgeLabel: string
  badgeClass: string
  isIndented: boolean
}

export function parseStepItem(rawText: string, index: number): TraceStepItem {
  const s = String(rawText || "").trim()
  const isIndented = s.startsWith("↳")
  const clean = isIndented ? s.replace(/^↳\s*/, "") : s
  const upper = clean.toUpperCase()
  const lower = clean.toLowerCase()

  let category: TraceStepItem["category"] = "otro"
  let badgeLabel = "OPT"
  let badgeClass = "bg-slate-100 text-slate-700 border-slate-300"

  if (upper.includes("CAJA NAP") || upper.startsWith("NAP")) {
    category = "nap"
    badgeLabel = "NAP"
    badgeClass = "bg-cyan-50 text-cyan-800 border-cyan-300"
  } else if (upper.includes("MANGA")) {
    category = "manga"
    badgeLabel = "MGA"
    badgeClass = "bg-purple-50 text-purple-800 border-purple-300"
  } else if (lower.includes("splitter")) {
    category = "splitter"
    badgeLabel = "SPL"
    badgeClass = "bg-emerald-50 text-emerald-800 border-emerald-300"
  } else if (lower.startsWith("olt")) {
    category = "olt"
    badgeLabel = "OLT"
    badgeClass = "bg-indigo-50 text-indigo-800 border-indigo-300"
  } else if (lower.includes("odf") || lower.startsWith("of")) {
    category = "odf"
    badgeLabel = "ODF"
    badgeClass = "bg-amber-50 text-amber-800 border-amber-300"
  } else if (
    lower.includes("hilo") ||
    lower.includes("cable") ||
    lower.includes("troncal") ||
    lower.includes("drop")
  ) {
    category = "cable"
    badgeLabel = "FIB"
    badgeClass = "bg-slate-100 text-slate-700 border-slate-300"
  }

  return {
    raw: clean,
    num: index + 1,
    category,
    badgeLabel,
    badgeClass,
    isIndented,
  }
}

export interface TraceData {
  activa: boolean
  direccion?: "left" | "right" | "L" | "R" | string | null
  origen?: string
  color?: string
  potencia?: number | string | null
  items?: Array<string | { nombre?: string; label?: string }>
  summary?: {
    tramos?: number
    fusiones?: number
    cables?: number
    equipos?: number
  }
}

export interface CommRow {
  kind: string
  txt: string
  origin?: string
  end?: string
}

export interface CommData {
  commOn: boolean
  rows?: CommRow[]
}

export interface TraceInspectorIslandProps {
  trace: TraceData | null
  comm: CommData | null
  onStopTrace: () => void
  onCloseComm: () => void
}

export const TraceInspectorIsland: React.FC<TraceInspectorIslandProps> = ({
  trace,
  comm,
  onStopTrace,
  onCloseComm,
}) => {
  const [minimized, setMinimized] = useState(false)
  const [commMinimized, setCommMinimized] = useState(false)

  const isTraceActive = Boolean(trace && trace.activa)
  const isCommActive = Boolean(comm && comm.commOn)

  if (!isTraceActive && !isCommActive) {
    return null
  }

  // Normalización de datos de traza
  const dir = trace?.direccion
  const isLeft = dir === "left" || dir === "L"
  const dirText = isLeft ? "HACIA ORIGEN" : "HACIA CLIENTES"
  const potVal = trace?.potencia
  const potStr =
    potVal != null && potVal !== ""
      ? `${Number(potVal) > 0 ? "+" : ""}${Number(potVal).toFixed(2)} dBm`
      : "Sin lectura dBm"
  const colorHex = trace?.color || "#f59e0b"

  const rawItems = Array.isArray(trace?.items) ? trace.items : []
  const steps: TraceStepItem[] = rawItems
    .map((it, idx) => {
      const s = typeof it === "string" ? it : it?.nombre || it?.label || ""
      return parseStepItem(s, idx)
    })
    .filter((step) => {
      // Filtrar puertos OUT desconectados si no indican conexión
      if (
        /splitter.*·\s*puerto\s*out\s*\d+$/i.test(step.raw) &&
        !step.raw.includes("→") &&
        !step.raw.includes("➔") &&
        !step.raw.includes("<=>")
      ) {
        return false
      }
      return true
    })

  return (
    <div
      className="fixed bottom-4 right-4 z-[560000] flex flex-col gap-2.5 max-w-[380px] w-[calc(100vw-32px)] sm:w-[380px] pointer-events-auto select-none"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      {/* 1. MÓDULO DE LINTERNA Y TRAZABILIDAD ÓPTICA */}
      {isTraceActive && (
        <Card className="shadow-2xl border border-slate-300 rounded-none overflow-hidden bg-white">
          {/* Header Navy OZMap */}
          <CardHeader className="bg-[#09192d] text-white p-2.5 flex flex-row items-center justify-between gap-2 border-b border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex items-center justify-center w-6 h-6 rounded-none bg-amber-500/20 text-amber-400 border border-amber-500/30 flex-shrink-0">
                <Zap className="w-3.5 h-3.5 animate-pulse" />
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-amber-400 leading-none">
                  Luz Activa · {isLeft ? "◄ Izquierda" : "► Derecha"}
                </span>
                <span className="text-xs font-semibold text-slate-100 truncate leading-tight">
                  {dirText}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-6 px-2 text-[10px] font-bold uppercase rounded-none bg-red-600 hover:bg-red-700 text-white flex items-center gap-1"
                onClick={onStopTrace}
                title="Detener el paso de luz"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                Detener
              </Button>

              <button
                type="button"
                className="w-6 h-6 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-none transition-colors"
                onClick={() => setMinimized(!minimized)}
                title={minimized ? "Expandir" : "Minimizar"}
              >
                {minimized ? <Maximize2 className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
              </button>
            </div>
          </CardHeader>

          {!minimized && (
            <CardContent className="p-3 bg-white flex flex-col gap-2.5">
              {/* Origen y Potencia */}
              <div className="flex items-start justify-between gap-2 p-2 rounded-none bg-slate-50 border border-slate-200">
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-none flex-shrink-0"
                      style={{ backgroundColor: colorHex }}
                    />
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      Origen / Puerto
                    </span>
                  </div>
                  <b
                    className="text-xs font-bold truncate mt-0.5"
                    style={{ color: colorHex !== "#ffffff" ? colorHex : "#0f172a" }}
                  >
                    {trace?.origen || "Hilo / Puerto Óptico"}
                  </b>
                </div>

                <div className="flex flex-col items-end flex-shrink-0">
                  <Badge
                    variant={potVal != null ? "online" : "optical"}
                    className="text-[9px] font-mono px-1.5 py-0.5"
                  >
                    {potVal != null ? "SEÑAL ACTIVA" : "TRAZA FÍSICA"}
                  </Badge>
                  <span className="text-xs font-mono font-bold text-slate-800 mt-0.5">
                    {potStr}
                  </span>
                </div>
              </div>

              {/* Recorrido de la Luz */}
              <div className="flex flex-col gap-1">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                  <span>Recorrido Óptico ({steps.length} saltos)</span>
                </span>

                <div className="max-h-48 overflow-y-auto rounded-none border border-slate-200 bg-slate-50 divide-y divide-slate-200">
                  {steps.length > 0 ? (
                    steps.map((st) => (
                      <div
                        key={st.num}
                        className={`flex items-center gap-1.5 p-1.5 text-xs transition-colors hover:bg-slate-100 ${
                          st.isIndented ? "pl-5 bg-emerald-50/40" : ""
                        }`}
                      >
                        <span className="w-4 h-4 rounded-none bg-slate-800 text-white font-mono text-[9px] font-bold flex items-center justify-center flex-shrink-0">
                          {st.num}
                        </span>
                        <span
                          className={`text-[8.5px] font-bold px-1 py-0.2 rounded-none border flex-shrink-0 uppercase ${st.badgeClass}`}
                        >
                          {st.badgeLabel}
                        </span>
                        <span className="text-[11px] font-medium text-slate-800 truncate flex-1">
                          {st.raw}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-400">
                      Trazabilidad óptica directa
                    </div>
                  )}
                </div>
              </div>

              {/* Resumen inferior (si viene del Armario) */}
              {trace?.summary && (
                <div className="text-[10px] text-slate-500 flex items-center justify-between border-t border-slate-200 pt-2">
                  <span>
                    {trace.summary.tramos ?? 0} tramos · {trace.summary.fusiones ?? 0} fusiones ·{" "}
                    {trace.summary.cables ?? 0} cables
                  </span>
                </div>
              )}
            </CardContent>
          )}
        </Card>
      )}

      {/* 2. MÓDULO DE LEYENDA DE COMUNICACIÓN (VER COMUNICACIÓN) */}
      {isCommActive && (
        <Card className="shadow-2xl border border-slate-300 rounded-none overflow-hidden bg-white">
          <CardHeader className="bg-[#09192d] text-white p-2.5 flex flex-row items-center justify-between gap-2 border-b border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex items-center justify-center w-6 h-6 rounded-none bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex-shrink-0">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-400 leading-none">
                  Red Activa
                </span>
                <span className="text-xs font-semibold text-slate-100 truncate leading-tight">
                  Sentidos de Comunicación
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                className="w-6 h-6 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-none transition-colors"
                onClick={() => setCommMinimized(!commMinimized)}
                title={commMinimized ? "Expandir" : "Minimizar"}
              >
                {commMinimized ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                className="w-6 h-6 flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-none transition-colors"
                onClick={onCloseComm}
                title="Cerrar comunicación"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </CardHeader>

          {!commMinimized && (
            <CardContent className="p-2.5 bg-white">
              <div className="max-h-40 overflow-y-auto rounded-none border border-slate-200 bg-slate-50 divide-y divide-slate-200">
                {comm?.rows && comm.rows.length > 0 ? (
                  comm.rows.map((row, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 p-1.5 text-xs hover:bg-slate-100 transition-colors"
                    >
                      <span
                        className={`text-[8.5px] font-bold px-1 py-0.5 rounded-none border uppercase flex-shrink-0 ${
                          row.kind === "PON"
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : "bg-blue-100 text-blue-800 border-blue-300"
                        }`}
                      >
                        {row.txt || (row.kind === "PON" ? "PON ► der" : "DAT ► der")}
                      </span>
                      <span className="text-[11px] font-medium text-slate-800 truncate">
                        {row.origin ? `${row.origin} → ${row.end}` : row.txt}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="p-2 text-center text-xs text-slate-400">
                    Sin trazabilidades con señal activa.
                  </div>
                )}
              </div>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  )
}
