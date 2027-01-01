import React, { useState, useEffect, useCallback, useRef } from "react"
import { ModalShell } from "@/components/ui/modal-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  IconFolderGit as FolderGit2,
  IconAdd as Plus,
  IconGlobe as Globe,
  IconSave as Save,
} from "@/lib/ui/icons"
import { useCanWrite } from "./useCanWrite"
import { appEvents } from "@/lib/events/appEvents"
import { currentProject } from "@/lib/project/currentProject"
import { layersBridge } from "@/lib/layers/layersBridge"
import { legacy } from "@/lib/legacy/contracts"
import { showToast } from "@/lib/ui/toast"
import { Z_CLASS } from "@/lib/ui/zLayers"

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
  const puedeEscribir = useCanWrite()
  const [projects, setProjects] = useState<ProjectItem[]>([])
  const [activeId, setActiveId] = useState<number | null>(currentProjectId)
  const [loading, setLoading] = useState(true)
  const [selectOpen, setSelectOpen] = useState(false)
  const onProjectChangeRef = useRef(onProjectChange)
  const currentProjectIdRef = useRef(currentProjectId)

  useEffect(() => {
    onProjectChangeRef.current = onProjectChange
    currentProjectIdRef.current = currentProjectId
  }, [onProjectChange, currentProjectId])

  useEffect(() => appEvents.on("project-selector:open", () => setSelectOpen(true)), [])

  // Create Project Modal
  const [createOpen, setCreateOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState("")
  const [newLat, setNewLat] = useState("7.766000")
  const [newLon, setNewLon] = useState("-72.225000")
  const [newZoom, setNewZoom] = useState("17")
  const [creating, setCreating] = useState(false)

  const syncProjectGlobal = useCallback((proj: ProjectItem) => {
    currentProject.setActive(proj.id, proj.name)
    void layersBridge.loadCarpetas()
    void legacy.FTTHMapa?.cargarTodosElementos?.()
    onProjectChangeRef.current(proj)
  }, [])

  const applyProjects = useCallback(
    (data: ProjectItem[]) => {
      setProjects(data)

      // Select initial
      const savedId = localStorage.getItem("fibermap-project-id")
      const target =
        data.find((p: ProjectItem) => String(p.id) === String(savedId)) ||
        data.find((p: ProjectItem) => String(p.id) === String(currentProjectIdRef.current)) ||
        data[0]

      if (target) {
        setActiveId(target.id)
        syncProjectGlobal(target)
      }
    },
    [syncProjectGlobal]
  )

  const loadProjects = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch("/api/v1/maps/projects", { cache: "no-store" })
      if (!res.ok) throw new Error("Error cargando proyectos")
      const data = await res.json()
      if (Array.isArray(data)) {
        applyProjects(data)
      }
    } catch (err) {
      console.warn("[ProjectManagerIsland] Error:", err)
    } finally {
      setLoading(false)
    }
  }, [applyProjects])

  useEffect(() => {
    let cancelled = false
    fetch("/api/v1/maps/projects", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Error cargando proyectos")
        return res.json()
      })
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          applyProjects(data)
        }
      })
      .catch((err) => {
        if (!cancelled) console.warn("[ProjectManagerIsland] Error:", err)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [applyProjects])

  const handleSelectValue = (valor: string) => {
    const id = Number(valor)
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

      showToast(`Proyecto "${nom}" creado con éxito`, "success")
    } catch (err) {
      showToast("Error creando proyecto: " + (err instanceof Error ? err.message : String(err)), "error")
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
          <Select
            open={selectOpen}
            onOpenChange={setSelectOpen}
            value={activeId != null ? String(activeId) : undefined}
            onValueChange={handleSelectValue}
          >
            <SelectTrigger className="h-7 text-xs font-bold min-w-[170px]">
              <SelectValue
                placeholder={
                  loading
                    ? "Cargando proyectos..."
                    : projects.length === 0
                      ? "Sin proyectos"
                      : "Selecciona proyecto"
                }
              />
            </SelectTrigger>
            <SelectContent className={Z_CLASS.popover}>
              {projects.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {puedeEscribir && (
            <Button
              type="button"
              size="sm"
              onClick={() => setCreateOpen(true)}
              className="h-7 px-2 text-xs font-bold rounded-none bg-[#09192d] hover:bg-slate-800 text-white shadow-sm flex items-center gap-1"
              title="Crear nuevo proyecto"
            >
              <Plus className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* MODAL CREAR NUEVO PROYECTO */}
      <ModalShell
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        eyebrow="Nuevo proyecto"
        title="Crear Nuevo Proyecto FTTH"
        icon={<FolderGit2 className="w-3.5 h-3.5" />}
        widthClassName="w-[420px] max-w-[95vw]"
        closeTitle="Cerrar"
        footer={
          <>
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
          </>
        }
      >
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
      </ModalShell>
    </>
  )
}
