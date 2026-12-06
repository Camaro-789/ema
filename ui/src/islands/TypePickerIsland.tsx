import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Layers, Plus, X, Search } from "lucide-react"

export interface TipoPickerItem {
  id: number
  nombre_id: string
  color_mapa?: string
  propiedades?: Record<string, any>
}

export interface TypePickerPayload {
  categoria: string
  tipos: TipoPickerItem[]
  onSelect: (tipo: { id: number; nombre: string; color: string }) => void
}

export interface TypePickerIslandProps {
  payload: TypePickerPayload | null
  onClose: () => void
}

const CAT_TITLES: Record<string, string> = {
  poste: "Poste",
  cajanap: "Caja NAP",
  manga: "Manga",
  armario: "Armario",
  cables: "Cable",
  ducto: "Ducto",
  luminaria: "Luminaria",
  odf: "ODF",
  olt: "OLT",
  switches: "Switch",
  splitter: "Splitter",
  fusion: "Fusión",
  cliente: "Cliente / Inmueble",
}

export const TypePickerIsland: React.FC<TypePickerIslandProps> = ({ payload, onClose }) => {
  const [filter, setFilter] = useState("")

  if (!payload) return null

  const catLabel = CAT_TITLES[payload.categoria] || payload.categoria
  const filteredTipos = payload.tipos.filter((t) =>
    (t.nombre_id || "").toLowerCase().includes(filter.toLowerCase())
  )

  const handleSelect = (t: TipoPickerItem) => {
    payload.onSelect({
      id: Number(t.id),
      nombre: t.nombre_id,
      color: t.color_mapa || "#1d68bd",
    })
    onClose()
  }

  const handleCreateNew = () => {
    onClose()
    const win = window as any
    if (win.FTTHTipos && typeof win.FTTHTipos.openModal === "function") {
      win.FTTHTipos.openModal(payload.categoria)
    }
  }

  return (
    <div
      className="fixed inset-0 bg-slate-950/60 flex items-center justify-center z-[550000] p-4 pointer-events-auto select-none"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      <div className="bg-white border border-slate-300 shadow-2xl w-[480px] max-w-[95vw] max-h-[85vh] flex flex-col rounded-none overflow-hidden animate-in fade-in zoom-in-95 duration-100">
        {/* Header Navy OZMap */}
        <div className="bg-[#09192d] text-white px-3.5 py-2.5 flex items-center justify-between border-b border-slate-800 rounded-none flex-shrink-0">
          <div className="flex items-center gap-2">
            <span className="flex items-center justify-center w-7 h-7 rounded-none bg-sky-500/20 text-sky-400 border border-sky-500/30">
              <Layers className="w-3.5 h-3.5" />
            </span>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                Catálogo de Plantillas
              </span>
              <span className="text-xs font-bold text-white truncate">
                Selecciona el tipo de {catLabel}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
            title="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search filter */}
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex-shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <Input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Buscar plantilla de ${catLabel}...`}
              className="h-8 pl-8 text-xs bg-white border-slate-300 rounded-none"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white min-h-[160px]">
          {filteredTipos.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 italic">
              No se encontraron plantillas coincidentes para {catLabel}
            </div>
          ) : (
            filteredTipos.map((t) => {
              const color = t.color_mapa || "#1d68bd"
              const propsSummary = t.propiedades
                ? Object.entries(t.propiedades)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(" | ")
                : "Sin propiedades adicionales"

              return (
                <div
                  key={t.id}
                  onClick={() => handleSelect(t)}
                  className="p-3 hover:bg-sky-50/60 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-none flex-shrink-0 border border-slate-400/30"
                      style={{ backgroundColor: color }}
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-slate-900 group-hover:text-sky-700 truncate">
                        {t.nombre_id}
                      </span>
                      <span className="text-[10px] text-slate-500 truncate max-w-[320px]">
                        {propsSummary}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-3 text-[10px] font-bold uppercase tracking-wider bg-[#0f172a] group-hover:bg-sky-700 text-white rounded-none flex-shrink-0"
                  >
                    Usar 📍
                  </Button>
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 flex-shrink-0 rounded-none">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCreateNew}
            className="h-8 px-3.5 text-xs font-semibold rounded-none border-slate-300 text-sky-700 hover:text-sky-900 hover:bg-sky-50"
          >
            <Plus className="w-3.5 h-3.5 mr-1 text-sky-600" /> Crear nueva plantilla de {catLabel}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-8 px-3 text-xs font-semibold rounded-none text-slate-600 hover:text-slate-900"
          >
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  )
}
