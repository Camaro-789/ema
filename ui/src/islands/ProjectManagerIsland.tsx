import React, { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { FolderGit2, Plus, X, Globe, Save } from "lucide-react"

export interface ProjectItem {
  id: number
  name: string
  center_lat?: number
  center_lon?: number
  zoom?: number
}

export interface ProjectManagerIslandProps {
  currentProjectId: number | null
  onProjectChange: (project: ProjectItem) => void
}

export const ProjectManagerIsland: React.FC<ProjectManagerIslandProps> = ({
  currentProjectId,
  onProjectChange,
}) => {
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [activeId, setActiveId] = useState<number | null>(currentProjectId)
  const [loading, setLoading] = useState(false)

  // Create Project Modal
  const [createOpen, setCreateOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState("")
  const [newLat, setNewLat] = useState("7.766000")
  const [newLon, setNewLon] = useState("-72.225000")
  const [newZoom, setNewZoom] = useState("17")
  const [creating, setCreating] = useState(false)

  const loadProjects = async () => {
    try {
      setLoading(true)
      const res = await fetch(`/api/v1/maps/projects?_t=${Date.now()}`, { cache: "no-store" })
      if (!res.ok) throw new Error("Error cargando proyectos")
      const data = await res.json()
      if (Array.isArray(data)) {
        setProjects(data)

        // Select initial
        const savedId = localStorage.getItem("fibermap-project-id")
        const target =
          data.find((p: ProjectItem) => String(p.id) === String(savedId)) ||
          data.find((p: ProjectItem) => String(p.id) === String(currentProjectId)) ||
          data[0]

        if (target) {
          setActiveId(target.id)
          syncProjectGlobal(target)
        }
      }
    } catch (err) {
      console.warn("[ProjectManagerIsland] Error:", err)
    } finally {
      setLoading(false)
    }
  }

  const syncProjectGlobal = (proj: ProjectItem) => {
    const win = window as any
    win.currentProjectId = proj.id
    localStorage.setItem("fibermap-project-id", String(proj.id))

    // Fallback <select id="project-selector"> update
    const sel = document.getElementById("project-selector") as HTMLSelectElement | null
    if (sel) {
      sel.value = String(proj.id)
    }

    document.dispatchEvent(new CustomEvent("project-changed", { detail: { id: proj.id } }))
    if (win.FTTHCarpetas && typeof win.FTTHCarpetas.loadCarpetas === "function") {
      win.FTTHCarpetas.loadCarpetas()
    }
    if (win.FTTHMapa && typeof win.FTTHMapa.cargarTodosElementos === "function") {
      win.FTTHMapa.cargarTodosElementos()
    }

    onProjectChange(proj)
  }

  useEffect(() => {
    loadProjects()
  }, [])

  const handleSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = Number(e.target.value)
    const target = projects.find((p) => p.id === id)
    if (target) {
      setActiveId(id)
      syncProjectGlobal(target)
    }
  }

  const handleCreateProject = async () => {
    const nom = newProjectName.trim()
    if (!nom) return
    setCreating(true)

    try {
      const res = await fetch("/api/v1/maps/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nom,
          center_lat: parseFloat(newLat) || 7.766,
          center_lon: parseFloat(newLon) || -72.225,
          zoom: parseInt(newZoom, 10) || 17,
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "Error al crear proyecto")
      }

      const created = await res.json()
      await loadProjects()
      setActiveId(created.id)
      syncProjectGlobal(created)
      setCreateOpen(false)
      setNewProjectName("")

      const win = window as any
      if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
        win.FTTHTipos.showToast(`✓ Proyecto "${nom}" creado con éxito`, "success")
      }
    } catch (err: any) {
      alert("Error creando proyecto: " + err.message)
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-tight flex items-center gap-1">
          <FolderGit2 className="w-3.5 h-3.5 text-sky-600" /> Proyecto:
        </span>

        <div className="flex items-center gap-1">
          <select
            value={activeId || ""}
            onChange={handleSelect}
            className="h-7 text-xs font-bold text-slate-800 bg-white border border-slate-300 px-2 rounded-none min-w-[170px] shadow-sm hover:border-slate-400 focus:outline-none focus:border-sky-600"
          >
            {loading ? (
              <option value="">Cargando proyectos...</option>
            ) : projects.length === 0 ? (
              <option value="">Sin proyectos</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))
            )}
          </select>

          <Button
            type="button"
            size="sm"
            onClick={() => setCreateOpen(true)}
            className="h-7 px-2 text-xs font-bold rounded-none bg-[#09192d] hover:bg-slate-800 text-white shadow-sm flex items-center gap-1"
            title="Crear nuevo proyecto"
          >
            <Plus className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* MODAL CREAR NUEVO PROYECTO (Eliminando window.prompt) */}
      {createOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 flex items-center justify-center z-[550000] p-4 pointer-events-auto select-none"
          style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
        >
          <div className="bg-white border border-slate-300 shadow-2xl w-[420px] max-w-[95vw] flex flex-col rounded-none overflow-hidden animate-in fade-in zoom-in-95 duration-100">
            {/* Header Navy */}
            <div className="bg-[#09192d] text-white px-3.5 py-2.5 flex items-center justify-between border-b border-slate-800 rounded-none">
              <div className="flex items-center gap-2">
                <span className="flex items-center justify-center w-7 h-7 rounded-none bg-sky-500/20 text-sky-400 border border-sky-500/30">
                  <FolderGit2 className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-white">
                  Crear Nuevo Proyecto FTTH
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-400 hover:text-white transition-colors"
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <div className="p-4 flex flex-col gap-3.5 text-xs bg-slate-50">
              <div>
                <Label className="text-[10.5px] font-bold text-slate-700 block mb-1">
                  Nombre del Proyecto *
                </Label>
                <Input
                  type="text"
                  autoFocus
                  required
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="Ej. Proyecto San Cristóbal Este"
                  className="h-8 text-xs bg-white border-slate-300 rounded-none"
                />
              </div>

              <div className="bg-white border border-slate-200 p-3 flex flex-col gap-2 rounded-none">
                <span className="text-[10px] font-bold uppercase text-sky-700 tracking-wider flex items-center gap-1">
                  <Globe className="w-3 h-3" /> Centro Geográfico Inicial (GPS)
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <Label className="text-[10.5px] font-semibold text-slate-600 block mb-1">
                      Latitud:
                    </Label>
                    <Input
                      type="number"
                      step="0.0001"
                      value={newLat}
                      onChange={(e) => setNewLat(e.target.value)}
                      className="h-8 text-xs rounded-none border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <Label className="text-[10.5px] font-semibold text-slate-600 block mb-1">
                      Longitud:
                    </Label>
                    <Input
                      type="number"
                      step="0.0001"
                      value={newLon}
                      onChange={(e) => setNewLon(e.target.value)}
                      className="h-8 text-xs rounded-none border-slate-300 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-[10.5px] font-semibold text-slate-600 block mb-1">
                    Zoom Inicial (12 - 20):
                  </Label>
                  <Input
                    type="number"
                    min="10"
                    max="22"
                    value={newZoom}
                    onChange={(e) => setNewZoom(e.target.value)}
                    className="h-8 text-xs rounded-none border-slate-300 font-mono w-24"
                  />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-3 bg-white border-t border-slate-200 flex justify-end gap-2 rounded-none">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateOpen(false)}
                className="h-8 px-4 text-xs font-semibold rounded-none border-slate-300 text-slate-700"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={creating || !newProjectName.trim()}
                onClick={handleCreateProject}
                className="h-8 px-5 text-xs font-bold uppercase tracking-wider bg-[#0f172a] hover:bg-slate-800 text-white rounded-none shadow-sm"
              >
                {creating ? (
                  "Creando..."
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5 mr-1.5" /> Crear Proyecto
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
