import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalShell } from "@/components/ui/modal-shell"
import { IconLink as Link2, IconAnchor as Anchor, IconSave as Save } from "@/lib/ui/icons"
import { legacy } from "@/lib/legacy/contracts"
import { showToast } from "@/lib/ui/toast"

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

  const [prevExtremos, setPrevExtremos] = useState<typeof extremosPayload>(null)
  if (prevExtremos !== extremosPayload) {
    setPrevExtremos(extremosPayload)
    if (extremosPayload) {
      const p = extremosPayload.instProps || {}
      setExtremoA(p.extremo_A_id != null ? String(p.extremo_A_id) : "")
      setReservaA(p.reserva_A_m != null ? String(p.reserva_A_m) : "0")
      setExtremoB(p.extremo_B_id != null ? String(p.extremo_B_id) : "")
      setReservaB(p.reserva_B_m != null ? String(p.reserva_B_m) : "0")
    }
  }

  const [prevReserva, setPrevReserva] = useState<typeof reservaPromptPayload>(null)
  if (prevReserva !== reservaPromptPayload) {
    setPrevReserva(reservaPromptPayload)
    if (reservaPromptPayload) {
      setPromptReserva("")
    }
  }

  // Save Extremos
  const handleSaveExtremos = async () => {
    if (!extremosPayload) return
    setSavingExtremos(true)

    const aId = parseInt(extremoA, 10) || null
    const bId = parseInt(extremoB, 10) || null
    const resA = parseFloat(reservaA) || 0
    const resB = parseFloat(reservaB) || 0

    showToast("Guardando extremos y reservas del cable...", "info")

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

      showToast("Extremos y reservas guardados correctamente", "success")

      if (legacy.FTTHMapa && typeof legacy.FTTHMapa.cargarTodosElementos === "function") {
        void legacy.FTTHMapa.cargarTodosElementos()
      }

      onCloseExtremos()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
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
      <ModalShell
        open={Boolean(extremosPayload)}
        onClose={onCloseExtremos}
        eyebrow="Extremos y Reservas del Cable"
        title={
          extremosPayload
            ? extremosPayload.cableName || `Cable #${extremosPayload.cableId}`
            : "Extremos del cable"
        }
        icon={<Link2 className="w-3.5 h-3.5" />}
        widthClassName="w-[440px] max-w-[95vw]"
        closeTitle="Cerrar"
        footer={
          <>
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
          </>
        }
      >
        {extremosPayload && (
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
        )}
      </ModalShell>

      {/* 2. PROMPT AGIL DE RESERVA AL TRAZAR CABLE */}
      <ModalShell
        open={Boolean(reservaPromptPayload)}
        onClose={() => handleConfirmReserva(0)}
        eyebrow="Finalizar y Anclar Fibra"
        title="Reserva óptica del tramo"
        icon={<Anchor className="w-3.5 h-3.5" />}
        widthClassName="w-[360px] max-w-[95vw]"
        closeTitle="Cerrar sin reserva"
        footer={
          <>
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
          </>
        }
      >
        {reservaPromptPayload && (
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
                    }
                  }}
                  placeholder="Ej: 30 metros"
                  className="h-8 text-xs rounded-none bg-white border-slate-300 font-mono"
                />
              </div>
            </div>
        )}
      </ModalShell>
    </>
  )
}
