import React, { useCallback, useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { Infinity as InfinityIcon, Layers, Plus, Save, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ToolPopup } from "@/components/ui/tool-popup"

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

interface ResumenColocacion {
  fase: "progreso" | "final"
  modalidad: "simple" | "ilimitado"
  cantidad: number
  tempIds: string[]
  items: Array<{ tempId: string; etiqueta?: string; categoria?: string | null }>
  totalPendientes: number
  sigueActiva: boolean
}

export const ObjectDockIsland: React.FC = () => {
  const [unlimited, setUnlimited] = useState(false)
  const [pending, setPending] = useState(0)
  const [saving, setSaving] = useState(false)
  const [descartando, setDescartando] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [resumen, setResumen] = useState<ResumenColocacion | null>(null)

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
      const value = Number(detail?.n) || 0
      updatePending(value)
      setResumen((prev) => {
        if (value === 0) return null
        return prev ? { ...prev, totalPendientes: value } : prev
      })
    }
    const onSeleccion = (event: Event) => {
      const detail = (event as CustomEvent<{ categoria?: string | null }>).detail
      setSelectedCategory(detail?.categoria || null)
    }
    const onModo = (event: Event) => {
      const detail = (event as CustomEvent<{ ilimitado?: boolean | null }>).detail
      setUnlimited(detail?.ilimitado === true)
    }
    const onResumen = (event: Event) => {
      const detail = (event as CustomEvent<ResumenColocacion>).detail
      if (!detail || !detail.tempIds?.length) return
      setResumen(detail)
    }
    const onProject = () => setResumen(null)

    document.addEventListener("ftth-pendientes", onPendientes)
    document.addEventListener("ftth:objeto-seleccionado", onSeleccion)
    document.addEventListener("ftth:modo-ilimitado", onModo)
    document.addEventListener("ftth:colocacion-resumen", onResumen)
    document.addEventListener("project-changed", onProject)
    return () => {
      document.removeEventListener("ftth-pendientes", onPendientes)
      document.removeEventListener("ftth:objeto-seleccionado", onSeleccion)
      document.removeEventListener("ftth:modo-ilimitado", onModo)
      document.removeEventListener("ftth:colocacion-resumen", onResumen)
      document.removeEventListener("project-changed", onProject)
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
      const restantes = Number(w.FTTHMapa?.pendientesCount?.()) || 0
      setPending(restantes)
      if (restantes === 0) {
        setResumen(null)
        w.FTTHSidebar?.closeFlyouts?.()
      } else {
        setResumen((prev) => (prev ? { ...prev, totalPendientes: restantes, sigueActiva: false } : prev))
      }
    } finally {
      setSaving(false)
    }
  }

  const cancelarLote = async () => {
    if (!resumen || descartando) return
    setDescartando(true)
    try {
      const w = window as any
      const ids = resumen.tempIds || []
      const quitados = w.FTTHMapa?.descartarPendientes?.(ids) ?? 0
      // Si el modo de colocación sigue activo (ilimitado), se suelta también.
      w.FTTHMapa?.desactivarModoColocacion?.()
      const restantes = Number(w.FTTHMapa?.pendientesCount?.()) || 0
      setPending(restantes)
      setResumen(null)
      if (typeof w.FTTHTipos?.showToast === "function") {
        w.FTTHTipos.showToast(`${quitados || ids.length} objeto(s) descartado(s) del mapa`, "info")
      }
    } finally {
      setDescartando(false)
    }
  }

  const cerrarResumen = () => setResumen(null)

  const finalizarColocacion = () => {
    const w = window as any
    w.FTTHMapa?.desactivarModoColocacion?.()
  }

  const portalDestino =
    typeof document === "undefined"
      ? null
      : document.getElementById("shadcn-portal-root") || document.body

  return (
    <>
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

    {resumen && portalDestino &&
      createPortal(
        <ToolPopup
          shell="colocacion-window"
          icon={<Layers className="w-3.5 h-3.5" />}
          eyebrow="Colocación en mapa · Lote actual"
          title="Objetos colocados"
          statusBadge={
            <span className="px-1.5 py-0.5 text-[9.5px] font-bold uppercase bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 shrink-0">
              {resumen.totalPendientes} pendiente{resumen.totalPendientes === 1 ? "" : "s"}
            </span>
          }
          onClose={cerrarResumen}
          closeTitle="Cerrar resumen (los objetos siguen pendientes de guardar)"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-action="descartar-lote"
                onClick={() => void cancelarLote()}
                disabled={saving || descartando}
                title="Quitar del mapa los objetos colocados en este lote"
                className="h-8 text-[10.5px] font-bold uppercase gap-1.5 text-red-700 border-red-200 hover:bg-red-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                data-action="guardar-lote"
                onClick={() => void save()}
                disabled={saving || descartando || pending === 0}
                title="Guardar en el servidor todos los objetos pendientes"
                className="flex-1 h-8 text-[10.5px] font-bold uppercase gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Guardando..." : pending > 0 ? `Guardar (${pending})` : "Guardar"}
              </Button>
            </>
          }
        >
          <div className="border border-slate-200 bg-slate-50 px-2.5 py-2 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                En esta sesión
              </div>
              <div className="font-mono text-2xl font-bold text-slate-900 leading-tight">
                {resumen.cantidad}
              </div>
            </div>
            <div className="text-[10px] text-right text-slate-500 leading-relaxed shrink-0">
              <div className="font-semibold text-slate-700">
                objeto{resumen.cantidad === 1 ? "" : "s"} colocado{resumen.cantidad === 1 ? "" : "s"}
              </div>
              <div>
                {resumen.modalidad === "ilimitado" ? "Modo ilimitado" : "Modo uno a uno"}
              </div>
            </div>
          </div>

          {resumen.items.length > 0 && (
            <div className="border border-slate-200 bg-slate-50 divide-y divide-slate-200 max-h-32 overflow-y-auto">
              {resumen.items.slice(0, 5).map((item) => (
                <div key={item.tempId} className="flex items-center gap-2 px-2.5 py-1.5 text-[10.5px]">
                  <span className="w-1.5 h-1.5 bg-[#0085c8] shrink-0" />
                  <span className="truncate text-slate-700">{item.etiqueta || item.tempId}</span>
                </div>
              ))}
              {resumen.items.length > 5 && (
                <div className="px-2.5 py-1.5 text-[10px] text-slate-500">
                  + {resumen.items.length - 5} objeto(s) más en este lote
                </div>
              )}
            </div>
          )}

          {resumen.totalPendientes > resumen.cantidad && (
            <div className="text-[10px] text-slate-500 border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              Hay <b className="text-slate-700">{resumen.totalPendientes}</b> pendientes en total en el
              proyecto (incluye borradores anteriores).
            </div>
          )}

          {resumen.sigueActiva && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-action="finalizar-colocacion"
              onClick={finalizarColocacion}
              className="w-full h-8 text-[10.5px] font-bold uppercase"
            >
              Finalizar colocación
            </Button>
          )}

          <div className="text-[10.5px] leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-2">
            {resumen.sigueActiva
              ? "Puedes seguir haciendo clic en el mapa; el contador se actualiza en vivo. Usa Finalizar colocación, Guardar, Cancelar o cierra esta ventana para continuar después."
              : "Guardar persiste el lote en el servidor; Cancelar retira del mapa los objetos de este lote; Cerrar conserva el borrador para guardarlo luego."}
          </div>
        </ToolPopup>,
        portalDestino
      )}
    </>
  )
}
