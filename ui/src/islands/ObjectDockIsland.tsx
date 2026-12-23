import React, { useCallback, useEffect, useState } from "react"
import { Infinity as InfinityIcon, Plus, Save } from "lucide-react"
import { Button } from "@/components/ui/button"

interface ObjectCategory {
  id: string
  label: string
  icon: string
}

const OBJECTS: ObjectCategory[] = [
  { id: "poste", label: "Poste", icon: "assets/icons/poste.svg" },
  { id: "cajanap", label: "Caja NAP", icon: "assets/icons/cajanap.svg" },
  { id: "manga", label: "Manga", icon: "assets/icons/manga.svg" },
  { id: "ducto", label: "Ducto", icon: "assets/icons/ducto.svg" },
  { id: "splitter", label: "Splitter", icon: "assets/icons/splitter.svg" },
  { id: "switches", label: "Switch", icon: "assets/icons/switches.svg" },
  { id: "odf", label: "ODF", icon: "assets/icons/odf.svg" },
  { id: "fusion", label: "Fusión", icon: "assets/icons/fusion.svg" },
  { id: "luminaria", label: "Luminaria", icon: "assets/icons/luminaria.svg" },
  { id: "armario", label: "Armario", icon: "assets/icons/armario.svg" },
  { id: "olt", label: "OLT", icon: "assets/icons/olt.svg" },
  { id: "cables", label: "Cable", icon: "assets/icons/cables.svg" },
  { id: "cliente", label: "Cliente", icon: "assets/icons/cliente.svg" },
]

export const ObjectDockIsland: React.FC = () => {
  const [unlimited, setUnlimited] = useState(false)
  const [pending, setPending] = useState(0)
  const [saving, setSaving] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)

  const refreshSidebar = useCallback(() => {
    ;(window as any).FTTHSidebar?.refresh?.()
  }, [])

  useEffect(() => {
    const win = window as any
    const updatePending = (count?: number) => {
      const value = typeof count === "number"
        ? count
        : Number(win.FTTHMapa?.pendientesCount?.()) || 0
      setPending(value)
    }
    updatePending()

    const onPendientes = (event: Event) => {
      const detail = (event as CustomEvent<{ n?: number }>).detail
      updatePending(Number(detail?.n) || 0)
    }
    const onSeleccion = (event: Event) => {
      const detail = (event as CustomEvent<{ categoria?: string | null }>).detail
      setSelectedCategory(detail?.categoria || null)
    }
    const onModo = (event: Event) => {
      const detail = (event as CustomEvent<{ ilimitado?: boolean | null }>).detail
      setUnlimited(detail?.ilimitado === true)
    }

    document.addEventListener("ftth-pendientes", onPendientes)
    document.addEventListener("ftth:objeto-seleccionado", onSeleccion)
    document.addEventListener("ftth:modo-ilimitado", onModo)
    return () => {
      document.removeEventListener("ftth-pendientes", onPendientes)
      document.removeEventListener("ftth:objeto-seleccionado", onSeleccion)
      document.removeEventListener("ftth:modo-ilimitado", onModo)
    }
  }, [])

  useEffect(() => {
    refreshSidebar()
  }, [pending, refreshSidebar])

  const toggleUnlimited = () => {
    const w = window as any
    if (typeof w.toggleIlimitado === "function") {
      w.toggleIlimitado()
      return
    }
    const next = !unlimited
    setUnlimited(next)
    w.FTTHMapa?.setModoSimple?.(!next)
  }

  const choose = (category: string) => {
    const w = window as any
    if (typeof w.elegirObjetoPanel === "function") w.elegirObjetoPanel(category)
    else w.FTTHMapa?.seleccionarObjeto?.(category)
  }

  const save = async () => {
    if (saving || pending === 0) return
    setSaving(true)
    try {
      const w = window as any
      if (typeof w.guardarObjetosDock === "function") {
        await w.guardarObjetosDock()
      } else {
        await w.FTTHMapa?.guardarObjetos?.()
      }
      setPending(0)
      w.FTTHSidebar?.closeFlyouts?.()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="oz-rail-item oz-has-flyout"
      id="btn-menu-objetos"
      data-rail="objetos"
      data-rail-flyout="objetos"
      data-rail-activo={pending > 0 ? "true" : "false"}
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
        {pending > 0 && (
          <span
            className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-none border border-white bg-[#0085c8] px-0.5 text-[8px] font-bold leading-none text-white"
            aria-label={`${pending} objeto(s) pendientes de guardar`}
          >
            {pending}
          </span>
        )}
      </button>
      <span className="oz-simple-tooltip" aria-hidden="true">Agregar objetos al mapa</span>

      <div
        className="oz-flyout-panel rail-flyout-objetos"
        id="flyout-objetos"
        role="group"
        aria-label="Agregar objetos al mapa"
      >
        <div className="oz-flyout-header">
          <span>Agregar objetos</span>
          {pending > 0 && (
            <span className="text-[10px] font-semibold normal-case tracking-normal text-[#0085c8]">
              {pending} pendiente{pending === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <div className="oz-flyout-list">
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
                className={`oz-flyout-link${active ? " activo" : ""}`}
              >
                <span className="oz-icon">
                  <img src={category.icon} alt="" />
                </span>
                <span className="oz-label">{category.label}</span>
              </button>
            )
          })}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5 border-t border-slate-200 bg-slate-50 p-2">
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
      </div>
    </div>
  )
}
