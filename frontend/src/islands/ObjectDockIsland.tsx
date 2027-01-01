import React from "react"
import { Button } from "@/components/ui/button"
import { OBJECTS, useObjectDock, type ObjectDockState } from "@/islands/useObjectDock"
import {
  IconInfinity as InfinityIcon,
  IconAdd as Plus,
  IconSave as Save,
} from "@/lib/ui/icons"

export const ObjetosDockPanel: React.FC<{ state: ObjectDockState }> = ({ state }) => {
  const { selectedCategory, choose } = state
  return (
    <div id="flyout-objetos" role="group" aria-label="Agregar objetos al mapa" className="flex flex-col py-1">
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
            className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs transition-colors cursor-pointer ${
              active
                ? "bg-sky-50 font-semibold text-[#0085c8]"
                : "font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0085c8]"
            }`}
          >
            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
              <img src={category.icon} alt="" className="h-3.5 w-3.5 object-contain" />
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
    <div className="flex w-full flex-col gap-1.5">
      <Button
        type="button"
        variant={unlimited ? "default" : "outline"}
        size="sm"
        data-rail-modo="ilimitado"
        aria-pressed={unlimited}
        onClick={toggleUnlimited}
        className="w-full justify-start"
        title={unlimited
          ? "Modo ilimitado activo: sigue colocando el mismo tipo"
          : "Colocar varios objetos seguidos del mismo tipo"}
      >
        <InfinityIcon aria-hidden="true" />
        <span>{unlimited ? "Ilimitado activo" : "Modo ilimitado"}</span>
      </Button>
      <Button
        type="button"
        variant={pending > 0 ? "default" : "outline"}
        size="sm"
        data-rail-accion="guardar-objetos"
        onClick={() => void save()}
        disabled={saving || pending === 0}
        className="w-full justify-center"
        title={pending > 0 ? `Guardar ${pending} objeto(s) pendientes` : "No hay objetos pendientes"}
      >
        <Save aria-hidden="true" />
        <span>{saving ? "Guardando..." : pending > 0 ? `Guardar (${pending})` : "Guardar objetos"}</span>
      </Button>
    </div>
  )
}

export const ObjectDockIsland: React.FC = () => {
  const state = useObjectDock()
  return (
    <>
      <div
        className="oz-rail-item oz-has-flyout"
        id="btn-menu-objetos"
        data-rail="objetos"
        data-rail-flyout="objetos"
        data-rail-activo={state.pending > 0 ? "true" : "false"}
        title="Agregar objetos al mapa"
      >
        <button
          type="button"
          className="oz-rail-trigger relative"
          aria-label="Agregar objetos al mapa"
          aria-haspopup="true"
          aria-expanded="false"
          aria-controls="flyout-objetos"
          title="Agregar objetos al mapa"
        >
          <Plus aria-hidden="true" strokeWidth={2} />
          {state.pending > 0 && (
            <span
              className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-none border border-white bg-[#0085c8] px-0.5 text-[8px] font-bold leading-none text-white"
              aria-label={`${state.pending} objeto(s) pendientes de guardar`}
            >
              {state.pending}
            </span>
          )}
        </button>
        <span className="oz-simple-tooltip" aria-hidden="true">Agregar objetos al mapa</span>
        <div className="oz-flyout-panel rail-flyout-objetos" role="group" aria-label="Agregar objetos al mapa">
          <div className="oz-flyout-header">
            <span>Agregar objetos</span>
          </div>
          <ObjetosDockPanel state={state} />
          <div className="flex shrink-0 flex-col gap-1.5 border-t border-slate-200 bg-slate-50 p-2">
            <ObjetosDockFooter state={state} />
          </div>
        </div>
      </div>
      {state.portals}
    </>
  )
}
