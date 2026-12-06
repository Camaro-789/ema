import React, { useState } from "react"
import { useApp } from "@/context/AppContext"
import {
  Layers,
  MapPin,
  Box,
  Spline,
  Eye,
  EyeOff,
  ChevronRight,
  ChevronDown,
  Info,
  Sliders,
  Cable,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"

export const Sidebar: React.FC = () => {
  const { currentProject } = useApp()
  const [layersOpen, setLayersOpen] = useState(true)
  const [typesOpen, setTypesOpen] = useState(true)

  // Capas con estado de visibilidad
  const [visibleLayers, setVisibleLayers] = useState<Record<string, boolean>>({
    postes: true,
    cajas: true,
    mufas: true,
    cables_troncal: true,
    cables_dist: true,
    drops: true,
  })

  const toggleLayer = (layerId: string) => {
    setVisibleLayers((prev) => ({ ...prev, [layerId]: !prev[layerId] }))
  }

  const layerItems = [
    { id: "postes", label: "Postes de Soporte", icon: MapPin, color: "text-amber-500", count: 158 },
    { id: "cajas", label: "Cajas NAP / CTO", icon: Box, color: "text-blue-500", count: 24 },
    { id: "mufas", label: "Mufas de Empalme", icon: Box, color: "text-emerald-500", count: 8 },
    { id: "cables_troncal", label: "Cables Troncales (Feeder)", icon: Cable, color: "text-purple-500", count: 4 },
    { id: "cables_dist", label: "Cables Distribución", icon: Spline, color: "text-cyan-500", count: 18 },
    { id: "drops", label: "Acometidas Drop", icon: Spline, color: "text-slate-400", count: 62 },
  ]

  return (
    <aside className="w-72 min-w-72 bg-slate-900 border-r border-slate-800 flex flex-col h-[calc(100vh-48px)] text-slate-200 select-none z-20 shadow-lg">
      {/* Información del Proyecto Activo */}
      <div className="p-3 border-b border-slate-800 bg-slate-950/40">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Proyecto Seleccionado
          </span>
          <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-slate-700 text-slate-300">
            ID: {currentProject?.id || "-"}
          </Badge>
        </div>
        <h2 className="text-sm font-bold text-white truncate">
          {currentProject?.name || "Cargando proyecto..."}
        </h2>
        {currentProject?.description && (
          <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
            {currentProject.description}
          </p>
        )}
      </div>

      {/* Secciones con Scroll */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {/* Sección: Capas del Mapa */}
        <div className="bg-slate-800/40 rounded-lg border border-slate-800 p-2">
          <button
            onClick={() => setLayersOpen(!layersOpen)}
            className="flex items-center justify-between w-full text-xs font-semibold text-slate-300 hover:text-white pb-1.5 border-b border-slate-700/60 mb-2 cursor-pointer"
          >
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-400" />
              <span>Capas Cartográficas</span>
            </div>
            {layersOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {layersOpen && (
            <div className="space-y-1">
              {layerItems.map((layer) => {
                const Icon = layer.icon
                const isVisible = visibleLayers[layer.id]
                return (
                  <div
                    key={layer.id}
                    className="flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-slate-800/70 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className={`w-3.5 h-3.5 ${layer.color}`} />
                      <span className={isVisible ? "text-slate-200" : "text-slate-500 line-through"}>
                        {layer.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400 font-mono">
                        {layer.count}
                      </span>
                      <button
                        onClick={() => toggleLayer(layer.id)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                        title={isVisible ? "Ocultar capa" : "Mostrar capa"}
                      >
                        {isVisible ? (
                          <Eye className="w-3.5 h-3.5 text-blue-400" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                        )}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Sección: Estándares FTTH OZMap */}
        <div className="bg-slate-800/40 rounded-lg border border-slate-800 p-2">
          <button
            onClick={() => setTypesOpen(!typesOpen)}
            className="flex items-center justify-between w-full text-xs font-semibold text-slate-300 hover:text-white pb-1.5 border-b border-slate-700/60 mb-2 cursor-pointer"
          >
            <div className="flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              <span>Código TIA-598-C (12 Hilos)</span>
            </div>
            {typesOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {typesOpen && (
            <div className="grid grid-cols-2 gap-1 text-[11px] font-mono">
              {[
                { n: 1, name: "Azul", hex: "#1E90FF" },
                { n: 2, name: "Naranja", hex: "#FF8C00" },
                { n: 3, name: "Verde", hex: "#22C55E" },
                { n: 4, name: "Marrón", hex: "#8B4513" },
                { n: 5, name: "Gris", hex: "#708090" },
                { n: 6, name: "Blanco", hex: "#F8FAFC" },
                { n: 7, name: "Rojo", hex: "#EF4444" },
                { n: 8, name: "Negro", hex: "#111827" },
                { n: 9, name: "Amarillo", hex: "#EAB308" },
                { n: 10, name: "Violeta", hex: "#A855F7" },
                { n: 11, name: "Rosa", hex: "#EC4899" },
                { n: 12, name: "Aqua", hex: "#06B6D4" },
              ].map((c) => (
                <div
                  key={c.n}
                  className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-slate-800/60"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/40"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span className="text-slate-300 truncate">
                    {c.n}. {c.name}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pie del Sidebar: Diagnóstico */}
      <div className="p-2.5 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between bg-slate-950/60">
        <span className="flex items-center gap-1">
          <Info className="w-3 h-3 text-blue-400" />
          <span>PostGIS / SQLite</span>
        </span>
        <span className="text-emerald-400 font-medium">Sincronizado</span>
      </div>
    </aside>
  )
}
