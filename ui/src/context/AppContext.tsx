import React, { createContext, useContext, useState, useEffect, useCallback } from "react"
import {
  api,
  type MapProject,
  type SystemHealth,
  type SystemFlags,
  type GeoJsonFeature,
} from "@/lib/api"

interface AppContextType {
  health: SystemHealth | null
  flags: SystemFlags | null
  projects: MapProject[]
  currentProject: MapProject | null
  setCurrentProject: (proj: MapProject | null) => void
  refreshProjects: () => Promise<void>
  loading: boolean
  activeTool: string
  setActiveTool: (tool: string) => void
  features: GeoJsonFeature[]
  refreshFeatures: () => Promise<void>
  selectedFeature: GeoJsonFeature | null
  setSelectedFeature: (feature: GeoJsonFeature | null) => void
  insideBoxId: number | null
  setInsideBoxId: (id: number | null) => void
  // Modal de creación al hacer clic en el mapa
  creationCoords: { lat: number; lon: number } | null
  creationCategory: string | null
  openCreationModal: (coords: { lat: number; lon: number }, category: string) => void
  closeCreationModal: () => void
  // Herramienta de tendido de cable
  cableStartNode: GeoJsonFeature | null
  setCableStartNode: (node: GeoJsonFeature | null) => void
  cableEndNode: GeoJsonFeature | null
  setCableEndNode: (node: GeoJsonFeature | null) => void
  isCreatingCable: boolean
  setIsCreatingCable: (open: boolean) => void
}

const AppContext = createContext<AppContextType | undefined>(undefined)

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [flags, setFlags] = useState<SystemFlags | null>(null)
  const [projects, setProjects] = useState<MapProject[]>([])
  const [currentProject, setCurrentProject] = useState<MapProject | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTool, setActiveTool] = useState("select")
  const [features, setFeatures] = useState<GeoJsonFeature[]>([])
  const [selectedFeature, setSelectedFeature] = useState<GeoJsonFeature | null>(null)
  const [insideBoxId, setInsideBoxId] = useState<number | null>(null)

  // Estado del modal de creación en mapa
  const [creationCoords, setCreationCoords] = useState<{ lat: number; lon: number } | null>(null)
  const [creationCategory, setCreationCategory] = useState<string | null>(null)

  // Estado de tendido de cable
  const [cableStartNode, setCableStartNode] = useState<GeoJsonFeature | null>(null)
  const [cableEndNode, setCableEndNode] = useState<GeoJsonFeature | null>(null)
  const [isCreatingCable, setIsCreatingCable] = useState(false)

  const refreshProjects = async () => {
    try {
      const list = await api.getProjects()
      setProjects(list)
      if (list.length > 0 && !currentProject) {
        // Seleccionar proyecto preferente (ej: San Cristóbal ID 4 o el primero)
        const preferente = list.find((p) => p.id === 4) || list[0]
        setCurrentProject(preferente)
      }
    } catch (err) {
      console.error("Error al cargar proyectos:", err)
    }
  }

  const refreshFeatures = useCallback(async () => {
    if (!currentProject) {
      setFeatures([])
      return
    }
    try {
      const collection = await api.getElementosTodos(currentProject.id)
      setFeatures(collection.features || [])
    } catch (err) {
      console.error("Error al cargar features:", err)
    }
  }, [currentProject])

  useEffect(() => {
    const init = async () => {
      setLoading(true)
      try {
        const [h, f, pList] = await Promise.allSettled([
          api.getHealth(),
          api.getFlags(),
          api.getProjects(),
        ])
        if (h.status === "fulfilled") setHealth(h.value)
        if (f.status === "fulfilled") setFlags(f.value)
        if (pList.status === "fulfilled") {
          setProjects(pList.value)
          if (pList.value.length > 0) {
            const preferente = pList.value.find((p) => p.id === 4) || pList.value[0]
            setCurrentProject(preferente)
          }
        }
      } catch (e) {
        console.error("Error inicializando estado:", e)
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [])

  useEffect(() => {
    refreshFeatures()
    setSelectedFeature(null)
  }, [currentProject, refreshFeatures])

  const openCreationModal = (coords: { lat: number; lon: number }, category: string) => {
    setCreationCoords(coords)
    setCreationCategory(category)
  }

  const closeCreationModal = () => {
    setCreationCoords(null)
    setCreationCategory(null)
  }

  return (
    <AppContext.Provider
      value={{
        health,
        flags,
        projects,
        currentProject,
        setCurrentProject,
        refreshProjects,
        loading,
        activeTool,
        setActiveTool,
        features,
        refreshFeatures,
        selectedFeature,
        setSelectedFeature,
        insideBoxId,
        setInsideBoxId,
        creationCoords,
        creationCategory,
        openCreationModal,
        closeCreationModal,
        cableStartNode,
        setCableStartNode,
        cableEndNode,
        setCableEndNode,
        isCreatingCable,
        setIsCreatingCable,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export const useApp = () => {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error("useApp debe ser usado dentro de un AppProvider")
  }
  return context
}
