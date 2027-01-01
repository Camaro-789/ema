import { legacy } from "@/lib/legacy/contracts"
import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PopupShell } from "@/components/ui/popup-shell"
import { Z_CLASS } from "@/lib/ui/zLayers"
import { Separator } from "@/components/ui/separator"
import { normalizeTags } from "@/lib/utils"
import {
  IconBranch as GitBranch,
  IconMove as Move,
  IconSlidersHorizontal as SlidersHorizontal,
  IconDelete as Trash2,
  IconBox as Box,
  IconDisc as Disc,
  IconCable as Cable,
  IconMapPin as MapPin,
  IconCheck as Check,
  IconClose as X,
  IconArrowLeftRight as ArrowLeftRight,
  IconTarget as Crosshair,
} from "@/lib/ui/icons"

export interface MapContextFeature {
  id?: number | string
  properties?: Record<string, unknown>
  geometry?: { type?: string; coordinates?: unknown }
  [key: string]: unknown
}

export interface MapContextMenuPayload {
  x: number
  y: number
  lngLat?: { lng: number; lat: number }
  feature: MapContextFeature
  relatedFeature?: MapContextFeature | null
  hasDiagram: boolean
}

interface MapContextMenuIslandProps {
  payload: MapContextMenuPayload | null
  onClose: () => void
}

function parseInstProps(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  if (typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === "object" ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

const CAT_ICONS: Record<string, string> = {
  poste: "assets/icons/poste.svg",
  cajanap: "assets/icons/cajanap.svg",
  manga: "assets/icons/manga.svg",
  armario: "assets/icons/armario.svg",
  cables: "assets/icons/cables.svg",
  ducto: "assets/icons/ducto.svg",
  luminaria: "assets/icons/luminaria.svg",
  odf: "assets/icons/odf.svg",
  olt: "assets/icons/olt.svg",
  switches: "assets/icons/switches.svg",
  splitter: "assets/icons/splitter.svg",
  cliente: "assets/icons/cliente.svg",
  inmueble: "assets/icons/cliente.svg",
  abonado: "assets/icons/cliente.svg",
}

export const MapContextMenuIsland: React.FC<MapContextMenuIslandProps> = ({
  payload,
  onClose,
}) => {
  const [activeFeature, setActiveFeature] = useState<MapContextFeature | null>(null)
  const [relatedFeature, setRelatedFeature] = useState<MapContextFeature | null>(null)
  const [askingReserva, setAskingReserva] = useState(false)
  const [reservaMeters, setReservaMeters] = useState("10")

  const [prevPayload, setPrevPayload] = useState(payload)
  if (prevPayload !== payload) {
    setPrevPayload(payload)
    if (payload?.feature) {
      setActiveFeature(payload.feature)
      setRelatedFeature(payload.relatedFeature || null)
      setAskingReserva(false)
      setReservaMeters("10")
    } else {
      setActiveFeature(null)
      setRelatedFeature(null)
    }
  }

  if (!payload || !activeFeature) return null

  const props = activeFeature.properties || {}
  const cat = String(props.categoria || "elemento").toLowerCase()
  const id = props.id
  const numero = props.numero || id
  const isPoste = cat === "poste" || cat === "postes"
  const isCable = cat === "cables"
  const isCliente = cat === "cliente" || cat === "inmueble" || cat === "abonado"
  const instProps = parseInstProps(props.propiedades_instancia)
  const displayName =
    instProps.name || instProps.nombre || props.tipo_nombre || cat.toUpperCase()
  const estadoClave = String(props.estado || (props.implantado === false ? "no_implantado" : "implantado"))
  const estadoLabel = String(props.estado_label || instProps.estado_implantacion || instProps.estado || "—")
  const estadoBadgeClass =
    estadoClave === "en_proyecto"
      ? "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/30"
      : estadoClave === "no_implantado"
        ? "bg-amber-500/20 text-amber-300 border-amber-400/30"
        : estadoClave === "no_usable"
          ? "bg-red-500/20 text-red-300 border-red-400/30"
          : "bg-emerald-500/20 text-emerald-300 border-emerald-400/30"

  const canOpenDiagram =
    legacy.FTTHMapa && typeof legacy.FTTHMapa.tieneDiagrama === "function"
      ? Boolean(legacy.FTTHMapa.tieneDiagrama(cat))
      : payload.hasDiagram

  const runAction = (action: string, extra?: Record<string, unknown>) => {
    onClose()
    if (legacy.FTTHMapa && typeof legacy.FTTHMapa.ejecutarAccionContextMenu === "function") {
      legacy.FTTHMapa.ejecutarAccionContextMenu(action, String(id ?? ""), extra)
    }
  }

  const handleConfirmReserva = (e: React.FormEvent) => {
    e.preventDefault()
    const m = parseFloat(reservaMeters) || 10
    runAction("add-reserva", { reserva_m: m })
  }

  const handleSwitchFeature = () => {
    if (!relatedFeature) return
    const prev = activeFeature
    setActiveFeature(relatedFeature)
    setRelatedFeature(prev)
    setAskingReserva(false)
  }

  // Coordenadas si es un punto
  let coordsLabel: string | null = null
  if (activeFeature.geometry?.type === "Point" && Array.isArray(activeFeature.geometry.coordinates)) {
    const [lon, lat] = activeFeature.geometry.coordinates
    if (typeof lat === "number" && typeof lon === "number") {
      coordsLabel = `${lat.toFixed(5)}, ${lon.toFixed(5)}`
    }
  }

  // Etiquetas visibles (sin serializaciones corruptas "[]")
  const tags = normalizeTags(instProps.etiquetas ?? instProps.etiqueta ?? props.etiquetas)

  const relProps = relatedFeature?.properties || null
  const relCat = relProps ? String(relProps.categoria || "").toLowerCase() : ""
  const relInst = relProps ? parseInstProps(relProps.propiedades_instancia) : {}
  const relName = relProps
    ? relInst.name || relInst.nombre || relProps.tipo_nombre || relCat.toUpperCase()
    : ""
  const relNum = relProps ? relProps.numero || relProps.id : ""

  return (
    <PopupShell
      open
      onClose={onClose}
      x={payload.x}
      y={payload.y}
      width={264}
      zIndexClassName={Z_CLASS.popup}
      eyebrow={relatedFeature && relProps ? `${relCat} · #${relNum}` : `${cat} · #${numero}`}
      title={String(displayName)}
      icon={
        CAT_ICONS[cat] ? (
          <img src={CAT_ICONS[cat]} alt="" className="w-3.5 h-3.5 object-contain brightness-200" />
        ) : (
          <MapPin className="w-3.5 h-3.5 text-[#38bdf8]" />
        )
      }
      statusBadge={
        <span className={`px-1.5 py-0.5 text-[10px] font-semibold border shrink-0 ${estadoBadgeClass}`}>
          {estadoLabel}
        </span>
      }
      headerActions={
        relatedFeature && relProps ? (
          <button
            type="button"
            onClick={handleSwitchFeature}
            className="px-1.5 py-1 bg-white/10 hover:bg-white/20 text-white font-bold text-[10px] border-0 cursor-pointer flex items-center gap-1 shrink-0 transition-colors"
            title={`Cambiar a ${relName} #${relNum}`}
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span className="truncate max-w-[80px]">
              {relCat === "poste" ? `Poste #${relNum}` : `${relName} #${relNum}`}
            </span>
          </button>
        ) : null
      }
      closeTitle="Cerrar menú"
      bodyClassName="p-0"
    >
      {/* Ficha técnica resumida */}
      <div className="px-3 py-2 bg-[#fafafa] border-b border-[#e2e8f0] space-y-1 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="text-[#64748b]">Plantilla:</span>
          <span className="font-semibold text-[#141414] truncate max-w-[155px]">
            {String(props.tipo_nombre || cat)}
          </span>
        </div>
        {coordsLabel && (
          <div className="flex items-center justify-between">
            <span className="text-[#64748b]">GPS:</span>
            <span className="font-mono text-[10.5px] text-[#334155]">{coordsLabel}</span>
          </div>
        )}
        {instProps.reserva_m != null && (
          <div className="flex items-center justify-between">
            <span className="text-[#64748b]">Reserva:</span>
            <span className="font-mono font-semibold text-[#0085c8]">{String(instProps.reserva_m)} m</span>
          </div>
        )}
        {isCliente && (
          <>
            {Boolean(instProps.contrato) && (
              <div className="flex items-center justify-between">
                <span className="text-[#64748b]">Contrato:</span>
                <span className="font-mono font-semibold text-[#141414]">{String(instProps.contrato)}</span>
              </div>
            )}
            {Boolean(instProps.cajanap_nombre) && (
              <div className="flex items-center justify-between">
                <span className="text-[#64748b]">Caja NAP:</span>
                <span className="font-semibold text-[#0085c8] truncate max-w-[155px]">
                  {String(instProps.cajanap_nombre)} {instProps.puerto_nap ? `(P. ${String(instProps.puerto_nap)})` : ""}
                </span>
              </div>
            )}
            {Boolean(instProps.potencia_rx) && (
              <div className="flex items-center justify-between">
                <span className="text-[#64748b]">Potencia RX:</span>
                <span className="font-mono font-bold text-emerald-600">{String(instProps.potencia_rx)} dBm</span>
              </div>
            )}
          </>
        )}
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {tags.slice(0, 3).map((t) => (
              <span
                key={t}
                className="px-1.5 py-0.2 bg-[#e6f3fb] text-[#0085c8] border border-[#bae6fd] text-[10px] font-semibold"
              >
                {t}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Acciones de Poste */}
      {isPoste && (
        <>
          <div className="p-1 space-y-0.5">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
              Montaje en Poste
            </div>
            <button
              type="button"
              onClick={() => runAction("add-caja")}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-[#0085c8] hover:bg-[#e6f3fb] bg-transparent border-0 cursor-pointer text-left transition-colors"
            >
              <Box className="w-3.5 h-3.5 shrink-0" />
              <span>Agregar Caja NAP a este poste</span>
            </button>
            <button
              type="button"
              onClick={() => runAction("add-manga")}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-[#0085c8] hover:bg-[#e6f3fb] bg-transparent border-0 cursor-pointer text-left transition-colors"
            >
              <Disc className="w-3.5 h-3.5 shrink-0" />
              <span>Agregar Manga a este poste</span>
            </button>
            {!askingReserva ? (
              <button
                type="button"
                onClick={() => setAskingReserva(true)}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-[#0085c8] hover:bg-[#e6f3fb] bg-transparent border-0 cursor-pointer text-left transition-colors"
              >
                <Cable className="w-3.5 h-3.5 shrink-0" />
                <span>Agregar Reserva a este poste</span>
              </button>
            ) : (
              <form
                onSubmit={handleConfirmReserva}
                className="p-2 bg-[#f8fafc] border border-[#cbd5e1] space-y-1.5"
              >
                <span className="block text-[10.5px] font-semibold text-[#334155]">
                  Metros de reserva en poste (m):
                </span>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    step="any"
                    min="1"
                    autoFocus
                    value={reservaMeters}
                    onChange={(e) => setReservaMeters(e.target.value)}
                    className="h-7 text-xs font-mono flex-1"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="rounded-none h-7 px-2 bg-[#0085c8] hover:bg-[#006fa8] text-white"
                    title="Confirmar reserva"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAskingReserva(false)}
                    className="rounded-none h-7 px-2 border-[#cbd5e1]"
                    title="Cancelar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </form>
            )}
          </div>
          <Separator />
        </>
      )}

      {/* Acciones de Cable */}
      {isCable && (
        <>
          <div className="p-1">
            <button
              type="button"
              onClick={() => runAction("cable-extremos")}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-[#0085c8] hover:bg-[#e6f3fb] bg-transparent border-0 cursor-pointer text-left transition-colors"
            >
              <Cable className="w-3.5 h-3.5 shrink-0" />
              <span>Extremos y Reservas (A / B)</span>
            </button>
            <button
              type="button"
              onClick={() => runAction("cable-otdr")}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-[#0085c8] hover:bg-[#e6f3fb] bg-transparent border-0 cursor-pointer text-left transition-colors"
            >
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span>Diagnóstico OTDR / Localizar Falla</span>
            </button>
          </div>
          <Separator />
        </>
      )}

      {/* Acciones Principales */}
      <div className="p-1 space-y-0.5">
        {canOpenDiagram && (
          <button
            type="button"
            onClick={() => runAction("diagrama")}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-[#0085c8] hover:bg-[#e6f3fb] bg-transparent border-0 cursor-pointer text-left transition-colors"
          >
            <GitBranch className="w-3.5 h-3.5 shrink-0" />
            <span>Abrir Diagrama Interno</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => runAction("properties")}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-[#141414] hover:bg-[#f1f5f9] bg-transparent border-0 cursor-pointer text-left transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
          <span>Editar Propiedades</span>
        </button>
        <button
          type="button"
          onClick={() => runAction("move")}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-[#141414] hover:bg-[#f1f5f9] bg-transparent border-0 cursor-pointer text-left transition-colors"
        >
          <Move className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
          <span>Mover Objeto</span>
        </button>
      </div>

      <Separator />

      {/* Eliminar */}
      <div className="p-1">
        <button
          type="button"
          onClick={() => runAction("delete")}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 bg-transparent border-0 cursor-pointer text-left transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>Eliminar {cat}</span>
        </button>
      </div>
    </PopupShell>
  )
}
