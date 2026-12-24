import React, { useEffect, useRef, useState } from "react"
import { Check, ChevronDown, Layers, Map as MapIcon, Mountain, Satellite } from "lucide-react"
import { Button } from "@/components/ui/button"

type VistaMapa = "street" | "satellite" | "terrain" | "hybrid"

interface VistaOpcion {
  id: VistaMapa
  label: string
  Icono: React.ComponentType<{ className?: string }>
}

const VISTAS: VistaOpcion[] = [
  { id: "street", label: "Calles", Icono: MapIcon },
  { id: "satellite", label: "Satélite", Icono: Satellite },
  { id: "terrain", label: "Terreno", Icono: Mountain },
  { id: "hybrid", label: "Híbrido", Icono: Layers },
]

const normalizarVista = (valor: unknown): VistaMapa => {
  const v = String(valor || "").toLowerCase()
  return v === "street" || v === "satellite" || v === "terrain" || v === "hybrid"
    ? (v as VistaMapa)
    : "satellite"
}

export const MapBasemapIsland: React.FC = () => {
  const [vista, setVista] = useState<VistaMapa>("satellite")
  const [abierto, setAbierto] = useState(false)
  const contenedorRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let inicial: VistaMapa = "satellite"
    try {
      inicial = normalizarVista(localStorage.getItem("fibermap-basemap"))
    } catch {
      inicial = "satellite"
    }
    setVista(inicial)
    const w = window as any
    if (typeof w.FTTHBasemap?.aplicar === "function") w.FTTHBasemap.aplicar(inicial)
  }, [])

  useEffect(() => {
    if (!abierto) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && contenedorRef.current?.contains(target)) return
      setAbierto(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAbierto(false)
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [abierto])

  const elegirVista = (siguiente: VistaMapa) => {
    setVista(siguiente)
    setAbierto(false)
    const w = window as any
    if (typeof w.FTTHBasemap?.aplicar === "function") w.FTTHBasemap.aplicar(siguiente)
    else if (typeof w.setBasemap === "function") w.setBasemap(siguiente)
  }

  const actual = VISTAS.find((item) => item.id === vista) || VISTAS[1]
  const IconoActual = actual.Icono

  return (
    <div ref={contenedorRef} className="relative">
      <Button
        type="button"
        id="btn-map-basemap"
        variant="outline"
        size="sm"
        data-basemap-actual={vista}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls="map-basemap-menu"
        onClick={() => setAbierto((valor) => !valor)}
        className="h-9 gap-1.5 border-slate-700 bg-[#0b1f35] px-2.5 text-[11px] font-semibold text-white hover:bg-[#12314f] hover:text-white"
        title="Tipo de vista del mapa"
      >
        <IconoActual className="h-3.5 w-3.5 text-cyan-300" />
        <span>{actual.label}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-300" />
      </Button>
      {abierto && (
        <div
          id="map-basemap-menu"
          role="menu"
          data-map-basemap-menu="true"
          className="absolute right-0 top-full z-20 mt-1.5 w-40 border border-slate-700 bg-[#0b1f35] p-1 text-white shadow-2xl"
        >
          <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
            Vista del mapa
          </div>
          {VISTAS.map(({ id, label, Icono }) => {
            const activo = id === vista
            return (
              <button
                key={id}
                type="button"
                role="menuitemradio"
                aria-checked={activo}
                data-basemap={id}
                onClick={() => elegirVista(id)}
                className={`flex h-8 w-full items-center gap-2 px-2 text-left text-[11px] ${
                  activo
                    ? "bg-cyan-500/20 text-cyan-200"
                    : "text-slate-200 hover:bg-white/10"
                }`}
              >
                <Icono className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">{label}</span>
                {activo && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
