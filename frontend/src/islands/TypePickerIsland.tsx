import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ModalShell } from "@/components/ui/modal-shell"
import {
  IconLayers as Layers,
  IconMapPin,
  IconAdd as Plus,
  IconSearch as Search,
} from "@/lib/ui/icons"
import { appController } from "@/lib/app/appController"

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
    appController.openTipos(payload.categoria)
  }

  const footer = (
    <>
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
    </>
  )

  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow="Catálogo de Plantillas"
      title={`Selecciona el tipo de ${catLabel}`}
      icon={<Layers className="w-3.5 h-3.5" />}
      closeTitle="Cerrar"
      widthClassName="w-[480px] max-w-[95vw]"
      footer={footer}
      footerClassName="justify-between"
    >
      {/* Search filter */}
      <div className="p-3 bg-slate-50 border-b border-slate-200 shrink-0">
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
                    Usar <IconMapPin size={16} className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              )
            })
          )}
        </div>
    </ModalShell>
  )
}
