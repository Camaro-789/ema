import React, { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Link2, Anchor, X, Save } from "lucide-react"

export interface CableExtremosPayload {
  cableId: number
  cableName?: string
  instProps?: Record<string, any>
}

export interface CableReservaPromptPayload {
  onConfirm: (reservaMetros: number) => void
}

export interface CableExtremosModalIslandProps {
  extremosPayload: CableExtremosPayload | null
  reservaPromptPayload: CableReservaPromptPayload | null
  onCloseExtremos: () => void
  onCloseReservaPrompt: () => void
}

export const CableExtremosModalIsland: React.FC<CableExtremosModalIslandProps> = ({
  extremosPayload,
  reservaPromptPayload,
  onCloseExtremos,
  onCloseReservaPrompt,
}) => {
  // Extremos State
  const [extremoA, setExtremoA] = useState<string>("")
  const [reservaA, setReservaA] = useState<string>("0")
  const [extremoB, setExtremoB] = useState<string>("")
  const [reservaB, setReservaB] = useState<string>("0")
  const [savingExtremos, setSavingExtremos] = useState(false)

  // Quick Reserva Prompt State
  const [promptReserva, setPromptReserva] = useState<string>("")

  useEffect(() => {
    if (extremosPayload) {
      const p = extremosPayload.instProps || {}
      setExtremoA(p.extremo_A_id != null ? String(p.extremo_A_id) : "")
      setReservaA(p.reserva_A_m != null ? String(p.reserva_A_m) : "0")
      setExtremoB(p.extremo_B_id != null ? String(p.extremo_B_id) : "")
      setReservaB(p.reserva_B_m != null ? String(p.reserva_B_m) : "0")
    }
  }, [extremosPayload])

  useEffect(() => {
    if (reservaPromptPayload) {
      setPromptReserva("")
    }
  }, [reservaPromptPayload])

  // Save Extremos
  const handleSaveExtremos = async () => {
    if (!extremosPayload) return
    setSavingExtremos(true)

    const aId = parseInt(extremoA, 10) || null
    const bId = parseInt(extremoB, 10) || null
    const resA = parseFloat(reservaA) || 0
    const resB = parseFloat(reservaB) || 0

    const win = window as any
    if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
      win.FTTHTipos.showToast("Guardando extremos y reservas del cable...", "info")
    }

    try {
      const res = await fetch(`/api/elementos/${extremosPayload.cableId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propiedades_instancia: {
            ...(extremosPayload.instProps || {}),
            extremo_A_id: aId,
            extremo_B_id: bId,
            reserva_A_m: resA,
            reserva_B_m: resB,
          },
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "Error al guardar extremos")
      }

      if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
        win.FTTHTipos.showToast("✓ Extremos y reservas guardados correctamente", "success")
      }

      if (win.FTTHMapa && typeof win.FTTHMapa.cargarTodosElementos === "function") {
        win.FTTHMapa.cargarTodosElementos()
      }

      onCloseExtremos()
    } catch (err: any) {
      if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
        win.FTTHTipos.showToast(err.message, "error")
      } else {
        alert(err.message)
      }
    } finally {
      setSavingExtremos(false)
    }
  }

  // Confirm Quick Reserva Prompt
  const handleConfirmReserva = (val: number) => {
    if (reservaPromptPayload) {
      reservaPromptPayload.onConfirm(val)
      onCloseReservaPrompt()
    }
  }

  return (
    <>
      {/* 1. MODAL EXTREMOS Y RESERVAS */}
      {extremosPayload && (
        <div
          className="fixed inset-0 bg-slate-950/60 flex items-center justify-center z-[550000] p-4 pointer-events-auto select-none"
          style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
        >
          <div className="bg-white border border-slate-300 shadow-2xl w-[440px] max-w-[95vw] flex flex-col rounded-none overflow-hidden animate-in fade-in zoom-in-95 duration-100">
            {/* Header Navy OZMap */}
            <div className="bg-[#09192d] text-white px-3.5 py-2.5 flex items-center justify-between border-b border-slate-800 rounded-none">
              <div className="flex items-center gap-2">
                <span className="flex items-center justify-center w-7 h-7 rounded-none bg-sky-500/20 text-sky-400 border border-sky-500/30">
                  <Link2 className="w-3.5 h-3.5" />
                </span>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    Extremos y Reservas del Cable
                  </span>
                  <span className="text-xs font-bold text-white truncate max-w-[300px]">
                    {extremosPayload.cableName || `Cable #${extremosPayload.cableId}`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseExtremos}
                className="text-slate-400 hover:text-white transition-colors"
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 flex flex-col gap-3.5 text-xs bg-slate-50">
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Define los nodos lógicos de inicio (Extremo A) y fin (Extremo B), junto con las reservas
                ópticas en metros configuradas en cada extremo.
              </p>

              {/* Extremo A */}
              <div className="bg-white border border-slate-200 p-3 flex flex-col gap-2 rounded-none">
                <span className="text-[10px] font-bold uppercase text-sky-700 tracking-wider">
                  Extremo A (Inicio de Cable)
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <Label className="text-[10.5px] font-semibold text-slate-700 block mb-1">
                      ID Nodo A:
                    </Label>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={extremoA}
                      onChange={(e) => setExtremoA(e.target.value)}
                      placeholder="Ej. 41"
                      className="h-8 text-xs rounded-none border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <Label className="text-[10.5px] font-semibold text-slate-700 block mb-1">
                      Reserva A (m):
                    </Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.1"
                      value={reservaA}
                      onChange={(e) => setReservaA(e.target.value)}
                      placeholder="0.0"
                      className="h-8 text-xs rounded-none border-slate-300 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Extremo B */}
              <div className="bg-white border border-slate-200 p-3 flex flex-col gap-2 rounded-none">
                <span className="text-[10px] font-bold uppercase text-sky-700 tracking-wider">
                  Extremo B (Fin de Cable)
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <Label className="text-[10.5px] font-semibold text-slate-700 block mb-1">
                      ID Nodo B:
                    </Label>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={extremoB}
                      onChange={(e) => setExtremoB(e.target.value)}
                      placeholder="Ej. 102"
                      className="h-8 text-xs rounded-none border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <Label className="text-[10.5px] font-semibold text-slate-700 block mb-1">
                      Reserva B (m):
                    </Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.1"
                      value={reservaB}
                      onChange={(e) => setReservaB(e.target.value)}
                      placeholder="0.0"
                      className="h-8 text-xs rounded-none border-slate-300 font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-3 bg-white border-t border-slate-200 flex justify-end gap-2 rounded-none">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCloseExtremos}
                className="h-8 px-4 text-xs font-semibold rounded-none border-slate-300 text-slate-700"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingExtremos}
                onClick={handleSaveExtremos}
                className="h-8 px-5 text-xs font-bold uppercase tracking-wider bg-[#0f172a] hover:bg-slate-800 text-white rounded-none"
              >
                {savingExtremos ? (
                  "Guardando..."
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5 mr-1.5" /> Guardar
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 2. PROMPT AGIL DE RESERVA AL TRAZAR CABLE */}
      {reservaPromptPayload && (
        <div
          className="fixed inset-0 bg-slate-950/60 flex items-center justify-center z-[550000] p-4 pointer-events-auto select-none"
          style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
        >
          <div className="bg-white border border-slate-300 shadow-2xl w-[360px] max-w-[95vw] flex flex-col rounded-none overflow-hidden animate-in fade-in zoom-in-95 duration-100">
            {/* Header Navy */}
            <div className="bg-[#09192d] text-white px-3.5 py-2.5 flex items-center justify-between border-b border-slate-800 rounded-none">
              <div className="flex items-center gap-2">
                <Anchor className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-bold tracking-wide uppercase">Finalizar y Anclar Fibra</span>
              </div>
              <button
                type="button"
                onClick={() => handleConfirmReserva(0)}
                className="text-slate-400 hover:text-white transition-colors"
                title="Cerrar sin reserva"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Prompt Body */}
            <div className="p-4 flex flex-col gap-3 text-xs bg-slate-50">
              <p className="text-slate-600 leading-relaxed text-[11.5px]">
                Indica la reserva óptica de cable en metros (opcional). Si no hay reserva adicional en este
                tramo, selecciona <strong>Sin reserva</strong>.
              </p>
              <div>
                <Label className="text-[10.5px] font-bold text-slate-700 block mb-1">
                  Metros de reserva:
                </Label>
                <Input
                  type="number"
                  min="0"
                  step="1"
                  autoFocus
                  value={promptReserva}
                  onChange={(e) => setPromptReserva(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleConfirmReserva(parseFloat(promptReserva) || 0)
                    } else if (e.key === "Escape") {
                      handleConfirmReserva(0)
                    }
                  }}
                  placeholder="Ej: 30 metros"
                  className="h-8 text-xs rounded-none bg-white border-slate-300 font-mono"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="p-3 bg-white border-t border-slate-200 flex justify-end gap-2 rounded-none">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleConfirmReserva(0)}
                className="h-8 px-3.5 text-xs font-semibold rounded-none border-slate-300 text-slate-700"
              >
                Sin reserva
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleConfirmReserva(parseFloat(promptReserva) || 0)}
                className="h-8 px-4 text-xs font-bold uppercase tracking-wider bg-[#0f172a] hover:bg-slate-800 text-white rounded-none"
              >
                Guardar y Anclar
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
