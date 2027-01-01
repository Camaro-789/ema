import React, { useState } from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { PopupShell } from "@/components/ui/popup-shell"
import { Z_CLASS } from "@/lib/ui/zLayers"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  IconServer as Server,
  IconZap as Zap,
  IconArrowRight as ArrowRight,
  IconArrowLeft as ArrowLeft,
  IconDelete as Trash2,
} from "@/lib/ui/icons"

export interface SlotConfigPayload {
  eqId: number | string
  slotIdx: number
  sNum: number
  tarjeta: string
  puertos: number
  potencia: number
  onSave: (data: { tarjeta: string; puertos: number; potencia: number }) => Promise<void> | void
}

export interface SignalConfigPayload {
  epLabel: string
  initialType: "ENLACE" | "ACCESO"
  initialTx: number
  onConfirm: (signalType: "ENLACE" | "ACCESO", tx: number) => void
}

export interface LineActionMenuPayload {
  x: number
  y: number
  connId: number | string
  fromLabel: string
  toLabel: string
  onLightLeft?: () => void
  onLightRight?: () => void
  onDelete?: () => void
  onEditTrace?: () => void
}

export interface PopDialogsIslandProps {
  slotPayload: SlotConfigPayload | null
  onCloseSlot: () => void

  signalPayload: SignalConfigPayload | null
  onCloseSignal: () => void

  linePayload: LineActionMenuPayload | null
  onCloseLine: () => void
}

export const PopDialogsIsland: React.FC<PopDialogsIslandProps> = ({
  slotPayload,
  onCloseSlot,
  signalPayload,
  onCloseSignal,
  linePayload,
  onCloseLine,
}) => {
  // --- Slot Config State ---
  const [tarjeta, setTarjeta] = useState("")
  const [puertos, setPuertos] = useState(16)
  const [potencia, setPotencia] = useState(6)
  const [slotSaving, setSlotSaving] = useState(false)

  const [prevSlot, setPrevSlot] = useState<typeof slotPayload>(null)
  if (prevSlot !== slotPayload) {
    setPrevSlot(slotPayload)
    if (slotPayload) {
      setTarjeta(slotPayload.tarjeta || "GTGH 16P")
      setPuertos(slotPayload.puertos !== undefined ? slotPayload.puertos : 16)
      setPotencia(slotPayload.potencia !== undefined ? slotPayload.potencia : 6)
      setSlotSaving(false)
    }
  }

  const handleSaveSlot = async () => {
    if (!slotPayload) return
    setSlotSaving(true)
    try {
      await slotPayload.onSave({
        tarjeta: tarjeta.trim() || "Vacío",
        puertos: Math.max(0, parseInt(String(puertos), 10) || 0),
        potencia: parseFloat(String(potencia)) || 6,
      })
      onCloseSlot()
    } finally {
      setSlotSaving(false)
    }
  }

  // --- Signal Config State ---
  const [signalType, setSignalType] = useState<"ENLACE" | "ACCESO">("ENLACE")
  const [signalTx, setSignalTx] = useState(-2)

  const [prevSignal, setPrevSignal] = useState<typeof signalPayload>(null)
  if (prevSignal !== signalPayload) {
    setPrevSignal(signalPayload)
    if (signalPayload) {
      setSignalType(signalPayload.initialType || "ENLACE")
      setSignalTx(signalPayload.initialTx !== undefined ? signalPayload.initialTx : -2)
    }
  }

  const handleConfirmSignal = () => {
    if (!signalPayload) return
    signalPayload.onConfirm(signalType, parseFloat(String(signalTx)) || 0)
    onCloseSignal()
  }

  return (
    <>
      {/* 1. MODAL DE CONFIGURACIÓN DE SLOT OLT */}
      <ModalShell
        open={Boolean(slotPayload)}
        onClose={onCloseSlot}
        eyebrow="Parámetros de tarjeta y capacidad PON"
        title={`Configurar Slot #${slotPayload?.sNum ?? ""}`}
        icon={<Server className="w-3.5 h-3.5" />}
        widthClassName="w-[460px] max-w-[95vw]"
        contentClassName={Z_CLASS.popDialog}
        overlayClassName={`${Z_CLASS.popDialogOverlay} bg-black/60`}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCloseSlot}
              disabled={slotSaving}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleSaveSlot}
              disabled={slotSaving}
              className="text-xs bg-[#0085c8] hover:bg-[#006fa8]"
            >
              {slotSaving ? "Guardando..." : "Guardar Slot"}
            </Button>
          </>
        }
      >
        <div className="p-4 flex flex-col gap-3.5 bg-white text-xs">
          <div className="flex flex-col gap-1.5">
            <Label className="text-[11px] font-semibold text-slate-700">Tarjeta / Modelo:</Label>
            <Input
              type="text"
              value={tarjeta}
              onChange={(e) => setTarjeta(e.target.value)}
              placeholder="Ej. GTGH 16P, GPON 8P, Vacío"
              className="h-8 text-xs border-slate-300"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label className="text-[11px] font-semibold text-slate-700">Puertos PON:</Label>
              <Input
                type="number"
                min={0}
                max={64}
                value={puertos}
                onChange={(e) => setPuertos(parseInt(e.target.value, 10) || 0)}
                className="h-8 text-xs border-slate-300 font-mono"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-[11px] font-semibold text-slate-700">
                Potencia TX (dBm):
              </Label>
              <Input
                type="number"
                step="0.1"
                value={potencia}
                onChange={(e) => setPotencia(parseFloat(e.target.value) || 0)}
                className="h-8 text-xs border-slate-300 font-mono"
              />
            </div>
          </div>
        </div>
      </ModalShell>

      {/* 2. DIÁLOGO DE TIPO DE SEÑAL / ORIGEN */}
      <ModalShell
        open={Boolean(signalPayload)}
        onClose={onCloseSignal}
        eyebrow="Origen de Señal Óptica"
        title={signalPayload?.epLabel || "Hilo seleccionado"}
        icon={<Zap className="w-3.5 h-3.5" />}
        widthClassName="w-[460px] max-w-[95vw]"
        contentClassName={Z_CLASS.popDialog}
        overlayClassName={`${Z_CLASS.popDialogOverlay} bg-black/60`}
        footer={
          <>
            <Button type="button" variant="outline" size="sm" onClick={onCloseSignal}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleConfirmSignal}
              className="bg-[#0085c8] hover:bg-[#006fa8]"
            >
              Empezar
            </Button>
          </>
        }
      >
        <div className="p-4 flex flex-col gap-3.5 bg-white text-xs">
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold text-slate-700">
              ¿Qué tipo de señal entra por este hilo?
            </span>

            <div
              className={`p-2.5 rounded-none border cursor-pointer transition-colors ${
                signalType === "ENLACE"
                  ? "border-blue-500 bg-blue-50/50"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => {
                setSignalType("ENLACE")
                setSignalTx(-2)
              }}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="sgType"
                  checked={signalType === "ENLACE"}
                  onChange={() => {}}
                  className="accent-[#0085c8]"
                />
                <b className="text-xs text-slate-900">ENLACE de datos</b>
              </div>
              <p className="text-[10.5px] text-slate-500 mt-1 pl-5">
                Proviene de un SFP (OLT, switch o core). Se conectará a puertos de switch, core u
                OLT.
              </p>
            </div>

            <div
              className={`p-2.5 rounded-none border cursor-pointer transition-colors ${
                signalType === "ACCESO"
                  ? "border-emerald-500 bg-emerald-50/50"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => {
                setSignalType("ACCESO")
                setSignalTx(0)
              }}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="sgType"
                  checked={signalType === "ACCESO"}
                  onChange={() => {}}
                  className="accent-emerald-600"
                />
                <b className="text-xs text-slate-900">ACCESO (PON)</b>
              </div>
              <p className="text-[10.5px] text-slate-500 mt-1 pl-5">
                Señal de red de distribución. Podrá terminar en una PON, pero nunca en un puerto
                de enlace.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 pt-1">
            <Label className="text-[11px] font-semibold text-slate-700">
              Potencia que llega al hilo (dBm):
            </Label>
            <Input
              type="number"
              step="0.1"
              value={signalTx}
              onChange={(e) => setSignalTx(parseFloat(e.target.value) || 0)}
              className="h-8 text-xs border-slate-300 font-mono"
            />
          </div>
        </div>
      </ModalShell>

      {/* 3. MENÚ FLOTANTE DE ACCIONES DE LÍNEA / CONEXIÓN */}
      {linePayload && (
        <PopupShell
          open
          onClose={onCloseLine}
          x={linePayload.x}
          y={linePayload.y}
          width={280}
          zIndexClassName={Z_CLASS.popDialogPopup}
          eyebrow="Conexión Óptica"
          title="Acciones de conexión"
          closeTitle="Cerrar menú"
        >
          <div className="p-3 bg-white flex flex-col gap-2 text-xs">
            <div className="p-2 rounded-none bg-slate-50 border border-slate-200 flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-500 font-bold uppercase">Extremos</span>
              <span className="text-[11px] font-semibold text-slate-800 truncate">
                {linePayload.fromLabel}
              </span>
              <span className="text-[9.5px] text-slate-400">⇄</span>
              <span className="text-[11px] font-semibold text-slate-800 truncate">
                {linePayload.toLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {linePayload.onLightLeft && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[10.5px] font-semibold justify-center gap-1 border-slate-300"
                  onClick={() => {
                    linePayload.onLightLeft?.()
                    onCloseLine()
                  }}
                >
                  <ArrowLeft className="w-3 h-3 text-amber-500" /> Luz Izq
                </Button>
              )}
              {linePayload.onLightRight && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[10.5px] font-semibold justify-center gap-1 border-slate-300"
                  onClick={() => {
                    linePayload.onLightRight?.()
                    onCloseLine()
                  }}
                >
                  <ArrowRight className="w-3 h-3 text-amber-500" /> Luz Der
                </Button>
              )}
            </div>

            {linePayload.onDelete && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-7 text-[10.5px] font-bold uppercase justify-center gap-1 bg-red-600 hover:bg-red-700 text-white mt-1"
                onClick={() => {
                  linePayload.onDelete?.()
                  onCloseLine()
                }}
              >
                <Trash2 className="w-3 h-3" /> Cortar / Desconectar
              </Button>
            )}
          </div>
        </PopupShell>
      )}
    </>
  )
}
