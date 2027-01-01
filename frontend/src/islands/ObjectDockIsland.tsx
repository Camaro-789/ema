import React from "react"
import { Button } from "@/components/ui/button"
import { OBJECTS, type ObjectDockState } from "@/islands/useObjectDock"
import {
  IconInfinity as InfinityIcon,
  IconSave as Save,
} from "@/lib/ui/icons"

export const ObjetosDockPanel: React.FC<{ state: ObjectDockState }> = ({ state }) => {
  const { selectedCategory, choose } = state
  return (
    <div id="flyout-objetos" role="group" aria-label="Agregar objetos al mapa" className="flex flex-col py-0.5">
      {OBJECTS.map((category) => {
        const active = selectedCategory === category.id
        return (
          <button
            key={category.id}
            type="button"
            data-cat={category.id}
            aria-pressed={active}
            title={`Colocar ${category.label} en el mapa`}
            onClick={() => choose(category.id)}
            className={`flex w-full items-center gap-1.5 px-2 py-1 text-left text-[11px] transition-colors cursor-pointer ${
              active
                ? "bg-sky-50 font-semibold text-[#0085c8]"
                : "font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0085c8]"
            }`}
          >
            <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
              <img src={category.icon} alt="" className="h-3 w-3 object-contain" />
            </span>
            <span className="truncate">{category.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export const ObjetosDockFooter: React.FC<{ state: ObjectDockState }> = ({ state }) => {
  const { unlimited, pending, saving, toggleUnlimited, save } = state
  return (
    <div className="flex w-full flex-col gap-1">
      <Button
        type="button"
        variant={unlimited ? "default" : "outline"}
        size="sm"
        data-rail-modo="ilimitado"
        aria-pressed={unlimited}
        onClick={toggleUnlimited}
        className="h-6 w-full justify-start gap-1.5 px-2 text-[10.5px]"
        title={unlimited
          ? "Modo ilimitado activo: sigue colocando el mismo tipo"
          : "Colocar varios objetos seguidos del mismo tipo"}
      >
        <InfinityIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{unlimited ? "Ilimitado activo" : "Modo ilimitado"}</span>
      </Button>
      <Button
        type="button"
        variant={pending > 0 ? "default" : "outline"}
        size="sm"
        data-rail-accion="guardar-objetos"
        onClick={() => void save()}
        disabled={saving || pending === 0}
        className="h-6 w-full justify-center gap-1.5 px-2 text-[10.5px]"
        title={pending > 0 ? `Guardar ${pending} objeto(s) pendientes` : "No hay objetos pendientes"}
      >
        <Save className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{saving ? "Guardando..." : pending > 0 ? `Guardar (${pending})` : "Guardar objetos"}</span>
      </Button>
    </div>
  )
}
