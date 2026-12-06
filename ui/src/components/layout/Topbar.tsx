import React, { useState } from "react"
import { useApp } from "@/context/AppContext"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Network,
  Plus,
  MousePointer,
  MapPin,
  Box,
  Spline,
  Flashlight,
  Activity,
  Layers,
  Settings,
  FolderTree,
} from "lucide-react"

export const Topbar: React.FC = () => {
  const {
    health,
    projects,
    currentProject,
    setCurrentProject,
    refreshProjects,
    activeTool,
    setActiveTool,
  } = useApp()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState("")
  const [newProjectDesc, setNewProjectDesc] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newProjectName.trim()) return
    setIsSubmitting(true)
    try {
      const created = await api.createProject(newProjectName.trim(), newProjectDesc.trim())
      await refreshProjects()
      setCurrentProject(created)
      setDialogOpen(false)
      setNewProjectName("")
      setNewProjectDesc("")
    } catch (err) {
      alert("Error al crear proyecto: " + (err as Error).message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const tools = [
    { id: "select", label: "Seleccionar", icon: MousePointer },
    { id: "poste", label: "Poste", icon: MapPin },
    { id: "caja", label: "Caja / Mufa", icon: Box },
    { id: "cable", label: "Cable Óptico", icon: Spline },
    { id: "linterna", label: "Trazabilidad", icon: Flashlight },
  ]

  return (
    <>
      <header className="h-12 min-h-12 bg-slate-900 border-b border-slate-800 text-slate-100 flex items-center justify-between px-3 select-none z-30 shadow-md">
        {/* Lado Izquierdo: Branding & Selector de Proyecto */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 pr-3 border-r border-slate-700">
            <div className="w-7 h-7 rounded-md bg-blue-600 flex items-center justify-center text-white shadow-sm">
              <Network className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5">
              FiberMap <span className="text-xs px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-400 font-semibold border border-blue-500/30">OZ-PRO</span>
            </span>
          </div>

          {/* Selector de Proyecto */}
          <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-700 rounded-md px-2 py-1">
            <FolderTree className="w-3.5 h-3.5 text-slate-400" />
            <select
              className="bg-transparent text-xs font-medium text-slate-200 outline-none cursor-pointer max-w-[180px] truncate"
              value={currentProject?.id || ""}
              onChange={(e) => {
                const found = projects.find((p) => p.id === Number(e.target.value))
                if (found) setCurrentProject(found)
              }}
            >
              {projects.length === 0 ? (
                <option value="" disabled className="bg-slate-900 text-slate-400">
                  Sin proyectos
                </option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900 text-slate-100">
                    {p.name}
                  </option>
                ))
              )}
            </select>

            <button
              onClick={() => setDialogOpen(true)}
              title="Nuevo Proyecto"
              className="w-5 h-5 rounded flex items-center justify-center bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Centro: Barra de Herramientas FTTH */}
        <div className="flex items-center gap-1 bg-slate-800/90 p-0.5 rounded-lg border border-slate-700">
          {tools.map((t) => {
            const Icon = t.icon
            const isActive = activeTool === t.id
            return (
              <button
                key={t.id}
                onClick={() => setActiveTool(t.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  isActive
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-300 hover:bg-slate-700/60 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>

        {/* Lado Derecho: Estado del Sistema e Indicadores */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Badge variant="online" className="gap-1 text-[11px] py-0">
              <Activity className="w-3 h-3 animate-pulse text-emerald-600" />
              <span>{health?.status === "healthy" ? "API Conectada" : "En línea"}</span>
            </Badge>

            <div className="text-xs text-slate-400 border-l border-slate-700 pl-2 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              <span>FTTH v2.5</span>
            </div>
          </div>

          <Button variant="ghost" size="iconSm" className="text-slate-400 hover:text-white hover:bg-slate-800">
            <Settings className="w-4 h-4" />
          </Button>
        </div>
      </header>

      {/* Modal para Crear Proyecto */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleCreateProject}>
            <DialogHeader>
              <DialogTitle>Crear Nuevo Proyecto Cartográfico</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Nombre del Proyecto
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Sector Las Acacias FTTH"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Descripción / Observaciones (opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Ej: Despliegue de red de distribución y cajas NAP 1:8"
                  value={newProjectDesc}
                  onChange={(e) => setNewProjectDesc(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isSubmitting}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting || !newProjectName.trim()}>
                {isSubmitting ? "Creando..." : "Crear Proyecto"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
