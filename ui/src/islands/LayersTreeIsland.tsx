import React, { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  FolderTree,
  Folder,
  FolderOpen,
  Plus,
  X,
  Eye,
  EyeOff,
  Layers,
  ChevronRight,
  ChevronDown,
} from "lucide-react"

export interface CarpetaItem {
  id: number
  nombre: string
  parent_id?: number | null
  elementos?: Array<{ elemento_id: number; tipo?: string }>
  subcarpetas?: CarpetaItem[]
}

export interface LayersTreeIslandProps {
  open: boolean
  projectId: number | null
  onClose: () => void
}

export const LayersTreeIsland: React.FC<LayersTreeIslandProps> = ({ open, projectId, onClose }) => {
  const [carpetas, setCarpetas] = useState<CarpetaItem[]>([])
  const [sinAsignarCount, setSinAsignarCount] = useState<number>(0)
  const [loading, setLoading] = useState(false)
  const [expandedFolders, setExpandedFolders] = useState<Record<number, boolean>>({})
  const [hiddenFolders, setHiddenFolders] = useState<Record<number, boolean>>({})

  // Quick Layer toggles
  const [layersVisibility, setLayersVisibility] = useState({
    postes: true,
    cajas: true,
    mangas: true,
    cables: true,
    clientes: true,
  })

  // New folder inline
  const [showNewFolder, setShowNewFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState("")
  const [creatingFolder, setCreatingFolder] = useState(false)

  const loadData = async () => {
    const pid = projectId || (window as any).currentProjectId
    if (!pid) return

    try {
      setLoading(true)
      const [resCarpetas, resElem] = await Promise.all([
        fetch(`/api/carpetas?proyecto_id=${pid}`),
        fetch(`/api/elementos/todos?proyecto_id=${pid}&_t=${Date.now()}`),
      ])

      if (resCarpetas.ok && resElem.ok) {
        const dataCarpetas = await resCarpetas.json()
        const dataElem = await resElem.json()

        setCarpetas(Array.isArray(dataCarpetas) ? dataCarpetas : [])

        // Count assigned
        const asignados = new Set<number>()
        const traverse = (list: CarpetaItem[]) => {
          for (const c of list) {
            ;(c.elementos || []).forEach((e) => asignados.add(Number(e.elemento_id)))
            if (c.subcarpetas) traverse(c.subcarpetas)
          }
        }
        if (Array.isArray(dataCarpetas)) traverse(dataCarpetas)

        const features = dataElem?.features || []
        const unassigned = features.filter((f: any) => !asignados.has(Number(f.properties?.id)))
        setSinAsignarCount(unassigned.length)
      }
    } catch (err) {
      console.warn("[LayersTreeIsland] Error cargando carpetas:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadData()
    }
  }, [open, projectId])

  const toggleFolderExpand = (folderId: number) => {
    setExpandedFolders((prev) => ({ ...prev, [folderId]: !prev[folderId] }))
  }

  const toggleFolderVisibility = (folderId: number) => {
    setHiddenFolders((prev) => {
      const updated = { ...prev, [folderId]: !prev[folderId] }
      // Sincronizar filtro con el mapa
      const win = window as any
      if (win.FTTHCarpetas && typeof win.FTTHCarpetas.updateMapFilter === "function") {
        win.FTTHCarpetas.updateMapFilter()
      }
      return updated
    })
  }

  const handleCreateFolder = async () => {
    const nom = newFolderName.trim()
    if (!nom) return
    const pid = projectId || (window as any).currentProjectId
    setCreatingFolder(true)

    try {
      const res = await fetch(`/api/carpetas?proyecto_id=${pid}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: nom, proyecto_id: Number(pid) }),
      })

      if (res.ok) {
        setNewFolderName("")
        setShowNewFolder(false)
        await loadData()
        const win = window as any
        if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
          win.FTTHTipos.showToast(`✓ Carpeta "${nom}" creada con éxito`, "success")
        }
      }
    } catch (err) {
      console.error("Error creando carpeta:", err)
    } finally {
      setCreatingFolder(false)
    }
  }

  const handleToggleLayer = (key: keyof typeof layersVisibility) => {
    setLayersVisibility((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      const map = (window as any).map
      if (map) {
        const vis = next[key] ? "visible" : "none"
        const layerMap: Record<string, string[]> = {
          postes: ["ftth-postes-layer"],
          cajas: ["ftth-puntos-layer"],
          mangas: ["ftth-puntos-layer"],
          cables: ["ftth-cables-layer", "ftth-cables-no-imp-layer"],
          clientes: ["ftth-clientes-layer"],
        }
        const targetLayers = layerMap[key] || []
        targetLayers.forEach((l) => {
          if (map.getLayer(l)) {
            try {
              map.setLayoutProperty(l, "visibility", vis)
            } catch {
              // Ignored
            }
          }
        })
      }
      return next
    })
  }

  if (!open) return null

  return (
    <div
      className="fixed top-12 right-0 bottom-0 z-[500000] w-[320px] bg-white border-l border-slate-300 shadow-2xl flex flex-col pointer-events-auto select-none"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      {/* Header Navy */}
      <div className="bg-[#09192d] text-white px-3.5 py-2.5 flex items-center justify-between border-b border-slate-800 rounded-none flex-shrink-0">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-7 h-7 rounded-none bg-sky-500/20 text-sky-400 border border-sky-500/30">
            <FolderTree className="w-3.5 h-3.5" />
          </span>
          <div className="flex flex-col">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
              Red & Capas
            </span>
            <span className="text-xs font-bold text-white truncate">Capas del Proyecto</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-white transition-colors"
          title="Cerrar panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Filter Layers */}
      <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-col gap-2 flex-shrink-0">
        <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider flex items-center gap-1">
          <Layers className="w-3 h-3 text-sky-600" /> Filtros Rápidos en Mapa
        </span>
        <div className="grid grid-cols-2 gap-2 text-xs">
          {[
            { key: "postes", label: "Postes" },
            { key: "cajas", label: "Cajas NAP" },
            { key: "mangas", label: "Mangas" },
            { key: "cables", label: "Cables" },
            { key: "clientes", label: "Clientes" },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-1.5 cursor-pointer text-slate-700 font-semibold"
            >
              <Checkbox
                checked={layersVisibility[item.key as keyof typeof layersVisibility]}
                onCheckedChange={() => handleToggleLayer(item.key as keyof typeof layersVisibility)}
                className="rounded-none border-slate-400 data-[state=checked]:bg-sky-600 data-[state=checked]:border-sky-600 w-3.5 h-3.5"
              />
              <span className="text-[11px]">{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Action Header for Folders */}
      <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between flex-shrink-0">
        <span className="text-[10.5px] font-bold text-slate-700 uppercase tracking-tight">
          Estructura de Carpetas
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setShowNewFolder(!showNewFolder)}
          className="h-6 px-2 text-[10.5px] font-semibold rounded-none border-slate-300 text-sky-700 hover:text-sky-900 bg-white"
        >
          <Plus className="w-3 h-3 mr-1 text-sky-600" /> Nueva Carpeta
        </Button>
      </div>

      {/* Inline New Folder Form */}
      {showNewFolder && (
        <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex flex-col gap-2 rounded-none flex-shrink-0">
          <Input
            type="text"
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreateFolder()
              if (e.key === "Escape") setShowNewFolder(false)
            }}
            placeholder="Nombre de la nueva carpeta..."
            className="h-7 text-xs bg-white border-slate-300 rounded-none"
          />
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowNewFolder(false)
                setNewFolderName("")
              }}
              className="h-6 px-2 text-[10px] rounded-none text-slate-600"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={creatingFolder || !newFolderName.trim()}
              onClick={handleCreateFolder}
              className="h-6 px-2.5 text-[10px] rounded-none bg-[#09192d] hover:bg-slate-800 text-white font-bold"
            >
              Crear
            </Button>
          </div>
        </div>
      )}

      {/* Folders Tree Content */}
      <div className="flex-1 overflow-y-auto p-2 bg-white divide-y divide-slate-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400 italic">Cargando carpetas...</div>
        ) : carpetas.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 italic">
            No hay carpetas creadas en este proyecto
          </div>
        ) : (
          carpetas.map((c) => {
            const isExpanded = Boolean(expandedFolders[c.id])
            const isHidden = Boolean(hiddenFolders[c.id])
            const elemCount = (c.elementos || []).length

            return (
              <div key={c.id} className="py-1">
                <div className="flex items-center justify-between p-1.5 hover:bg-slate-50 transition-colors group">
                  <div
                    onClick={() => toggleFolderExpand(c.id)}
                    className="flex items-center gap-1.5 min-w-0 cursor-pointer flex-1"
                  >
                    <button
                      type="button"
                      className="w-4 h-4 text-slate-400 hover:text-slate-700 flex items-center justify-center"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {isExpanded ? (
                      <FolderOpen className="w-4 h-4 text-amber-500 flex-shrink-0" />
                    ) : (
                      <Folder className="w-4 h-4 text-amber-500 flex-shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-slate-800 truncate">{c.nombre}</span>
                    <Badge className="bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-mono rounded-none ml-1 px-1.5 py-0">
                      {elemCount}
                    </Badge>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleFolderVisibility(c.id)}
                    className="p-1 text-slate-400 hover:text-slate-700 rounded-none transition-colors"
                    title={isHidden ? "Mostrar en mapa" : "Ocultar del mapa"}
                  >
                    {isHidden ? (
                      <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-sky-600" />
                    )}
                  </button>
                </div>

                {/* Sub-items / Subcarpetas */}
                {isExpanded && (
                  <div className="pl-6 pr-2 py-1 flex flex-col gap-1 border-l-2 border-slate-100 ml-3">
                    {(c.elementos || []).length === 0 ? (
                      <span className="text-[10px] text-slate-400 italic py-0.5">
                        Carpeta vacía (arrastra elementos aquí)
                      </span>
                    ) : (
                      c.elementos!.map((el, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between text-[11px] text-slate-600 py-0.5 hover:text-slate-900"
                        >
                          <span className="truncate">Elemento #{el.elemento_id}</span>
                          <span className="text-[9.5px] uppercase font-mono text-slate-400">
                            {el.tipo || "Nodo"}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Footer: Sin asignar info */}
      <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 flex-shrink-0 rounded-none">
        <span className="text-[11px] font-medium">Elementos sin carpeta:</span>
        <Badge className="bg-amber-500/20 text-amber-700 border border-amber-400/30 text-[10.5px] font-mono rounded-none">
          {sinAsignarCount} sin asignar
        </Badge>
      </div>
    </div>
  )
}
