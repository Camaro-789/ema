import React, { useCallback, useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { Button } from "@/components/ui/button"
import { ToolPopup } from "@/components/ui/tool-popup"
import { appEvents } from "@/lib/events/appEvents"
import { legacy } from "@/lib/legacy/contracts"
import { railController } from "@/lib/rail/railController"
import {
  IconLayers as Layers,
  IconSave as Save,
  IconDelete as Trash2,
} from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

export interface ObjectCategory {
  id: string
  label: string
  icon: string
}

export const OBJECTS: readonly ObjectCategory[] = Object.freeze([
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
])

interface ResumenColocacion {
  fase: "progreso" | "final"
  modalidad: "simple" | "ilimitado"
  cantidad: number
  tempIds: string[]
  items: Array<{ tempId: string; etiqueta?: string; categoria?: string | null }>
  totalPendientes: number
  sigueActiva: boolean
}

export interface UseObjectDockOptions {
  onCategoryChosen?: () => void
  onSavedAll?: () => void
}

export interface ObjectDockState {
  pending: number
  unlimited: boolean
  saving: boolean
  selectedCategory: string | null
  choose: (category: string) => void
  toggleUnlimited: () => void
  save: () => Promise<void>
  portals: React.ReactNode
}

export function useObjectDock(options: UseObjectDockOptions = {}): ObjectDockState {
  const { onCategoryChosen, onSavedAll } = options
  const [unlimited, setUnlimited] = useState(false)
  const [pending, setPending] = useState(0)
  const [saving, setSaving] = useState(false)
  const [descartando, setDescartando] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [resumen, setResumen] = useState<ResumenColocacion | null>(null)

  const refreshSidebar = useCallback(() => {
    railController.refresh()
  }, [])

  useEffect(() => {
    const updatePending = (count?: number) => {
      const value = typeof count === "number"
        ? count
        : Number(legacy.FTTHMapa?.pendientesCount?.()) || 0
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

    appEvents.addEventListener("ftth-pendientes", onPendientes)
    appEvents.addEventListener("ftth:objeto-seleccionado", onSeleccion)
    appEvents.addEventListener("ftth:modo-ilimitado", onModo)
    appEvents.addEventListener("ftth:colocacion-resumen", onResumen)
    appEvents.addEventListener("project-changed", onProject)
    return () => {
      appEvents.removeEventListener("ftth-pendientes", onPendientes)
      appEvents.removeEventListener("ftth:objeto-seleccionado", onSeleccion)
      appEvents.removeEventListener("ftth:modo-ilimitado", onModo)
      appEvents.removeEventListener("ftth:colocacion-resumen", onResumen)
      appEvents.removeEventListener("project-changed", onProject)
    }
  }, [])

  useEffect(() => {
    refreshSidebar()
  }, [pending, refreshSidebar])

  const toggleUnlimited = () => {
    const next = !unlimited
    setUnlimited(next)
    legacy.FTTHMapa?.setModoSimple?.(!next)
    appEvents.emit("ftth:modo-ilimitado", { ilimitado: next })
  }

  const choose = (category: string) => {
    legacy.FTTHMapa?.seleccionarObjeto?.(category)
    onCategoryChosen?.()
  }

  const save = async () => {
    if (saving || pending === 0) return
    setSaving(true)
    try {
      await legacy.FTTHMapa?.guardarObjetos?.()
      legacy.FTTHMapa?.setModoSimple?.(true)
      setUnlimited(false)
      appEvents.emit("ftth:modo-ilimitado", { ilimitado: null })
      const restantes = Number(legacy.FTTHMapa?.pendientesCount?.()) || 0
      setPending(restantes)
      if (restantes === 0) {
        setResumen(null)
        railController.closeFlyouts()
        onSavedAll?.()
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
      const ids = resumen.tempIds || []
      const quitados = legacy.FTTHMapa?.descartarPendientes?.(ids) ?? 0
      legacy.FTTHMapa?.desactivarModoColocacion?.()
      const restantes = Number(legacy.FTTHMapa?.pendientesCount?.()) || 0
      setPending(restantes)
      setResumen(null)
      showToast(`${quitados || ids.length} objeto(s) descartado(s) del mapa`, "info")
    } finally {
      setDescartando(false)
    }
  }

  const cerrarResumen = () => setResumen(null)

  const finalizarColocacion = () => {
    legacy.FTTHMapa?.desactivarModoColocacion?.()
  }

  const portalDestino =
    typeof document === "undefined"
      ? null
      : document.getElementById("shadcn-portal-root") || document.body

  const portals = (
    <>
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

  return {
    pending,
    unlimited,
    saving,
    selectedCategory,
    choose,
    toggleUnlimited,
    save,
    portals,
  }
}
