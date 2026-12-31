import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Folder,
  FolderPlus,
  Layers3,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Trash2,
  Unlink,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { getCategorias as getCategoriasCatalogo } from "@/lib/catalogo/tipos"
import { authSession } from "@/lib/auth/session"
import { registerLayersApi } from "@/lib/layers/layersBridge"
import { useDialogs } from "@/lib/ui/useDialogs"
import { legacy } from "@/lib/legacy/contracts"
import { getMap } from "@/lib/map/mapService"
import { currentProject } from "@/lib/project/currentProject"
import { railController } from "@/lib/rail/railController"
import type { FilterSpecification } from "maplibre-gl"
import { showToast } from "@/lib/ui/toast"
import { Z_CLASS } from "@/lib/ui/zLayers"

function errorMessage(err: unknown, fallback = "Error inesperado"): string {
  return err instanceof Error ? err.message : fallback
}

interface ElementData {
  elemento_tipo: string
  elemento_id: number
  numero?: number | null
  tipo_nombre?: string
  propiedades_instancia?: Record<string, unknown> | string | null
  orden?: number
}

interface FolderData {
  id: number
  nombre: string
  visible: boolean
  carpeta_padre_id?: number | null
  orden?: number
  subcarpetas: FolderData[]
  elementos: ElementData[]
}

interface UnassignedData {
  elemento_tipo: string
  elemento_id: number
  numero?: number | null
  tipo_nombre?: string
  propiedades_instancia?: Record<string, unknown> | string | null
  orden?: number
}

interface Payload {
  carpetas: FolderData[]
  sinAsignar: UnassignedData[]
}

type DropTarget =
  | { kind: "element"; key: string; folderId: number | null; side: "before" | "after" }
  | { kind: "folder"; folderId: number; side: "before" | "after" | "inside" }
  | { kind: "root" }

interface CatalogCategory {
  key: string
  label: string
}

const OBJECT_LABELS: Record<string, string> = {
  poste: "Poste",
  post: "Poste",
  cajanap: "Caja NAP",
  caja: "Caja",
  manga: "Manga",
  armario: "Armario",
  cables: "Cable de Fibra",
  ducto: "Ducto",
  luminaria: "Luminaria",
  odf: "ODF",
  olt: "OLT",
  switches: "Switch",
  splitter: "Splitter",
  fusion: "Fusión",
  cliente: "Cliente",
}

// Catálogo de respaldo (las claves del catálogo real "Tipos de objetos").
const FALLBACK_CATEGORIES: CatalogCategory[] = [
  { key: "poste", label: "Postes" },
  { key: "cajanap", label: "Cajas NAP" },
  { key: "manga", label: "Mangas de Empalme" },
  { key: "armario", label: "Armario" },
  { key: "cables", label: "Cables de Fibra" },
  { key: "ducto", label: "Ductos / Canalización" },
  { key: "luminaria", label: "Luminarias" },
  { key: "odf", label: "ODF" },
  { key: "olt", label: "OLT" },
  { key: "switches", label: "Switches" },
  { key: "splitter", label: "Splitters" },
  { key: "fusion", label: "Fusión" },
]

const CATALOG_KEYS = new Set(FALLBACK_CATEGORIES.map((item) => item.key))

const CATEGORY_ALIASES: Record<string, string> = {
  postes: "poste",
  post: "poste",
  pole: "poste",
  poles: "poste",
  caja: "cajanap",
  cajas: "cajanap",
  nap: "cajanap",
  "caja-nap": "cajanap",
  caja_nap: "cajanap",
  cto: "cajanap",
  mangas: "manga",
  switch: "switches",
}

const normalizeCategory = (raw: unknown): string => {
  const key = String(raw || "").trim().toLowerCase()
  if (!key) return ""
  if (CATALOG_KEYS.has(key)) return key
  return CATEGORY_ALIASES[key] || key
}

const getCatalogCategories = (): CatalogCategory[] => {
  try {
    const categories = getCategoriasCatalogo()
    if (categories && typeof categories === "object") {
      const entries = Object.entries(categories as Record<string, any>)
        .filter(([, value]) => value && typeof value === "object")
        .map(([key, value]) => ({
          key: normalizeCategory(value.clave || key),
          label: String(value.titulo || OBJECT_LABELS[key] || key),
        }))
        .filter((item) => item.key)
      if (entries.length) return entries
    }
  } catch {
    // Sin catálogo cargado: usamos los tipos conocidos del catálogo.
  }
  return FALLBACK_CATEGORIES
}

const walkFolders = (folders: FolderData[], visit: (folder: FolderData) => void) => {
  folders.forEach((folder) => {
    visit(folder)
    if (folder.subcarpetas?.length) walkFolders(folder.subcarpetas, visit)
  })
}

const findFolderInfoInTree = (
  folders: FolderData[],
  id: number,
  parentId: number | null = null
): { folder: FolderData; parentId: number | null; siblings: FolderData[] } | null => {
  for (const folder of folders) {
    if (folder.id === id) return { folder, parentId, siblings: folders }
    const nested = findFolderInfoInTree(folder.subcarpetas || [], id, folder.id)
    if (nested) return nested
  }
  return null
}

const collectDescendantIds = (folder: FolderData): Set<number> => {
  const ids = new Set<number>()
  const visit = (nodes: FolderData[]) => {
    nodes.forEach((node) => {
      ids.add(node.id)
      visit(node.subcarpetas || [])
    })
  }
  visit(folder.subcarpetas || [])
  return ids
}

const updateFolderVisible = (folders: FolderData[], folderId: number, visible: boolean): FolderData[] =>
  folders.map((folder) =>
    folder.id === folderId
      ? { ...folder, visible }
      : { ...folder, subcarpetas: updateFolderVisible(folder.subcarpetas || [], folderId, visible) }
  )

const api = async (path: string, options: { method?: string; body?: Record<string, unknown> } = {}) => {
  const pid = currentProject.getId()
  const headers: Record<string, string> = { "Content-Type": "application/json" }
  const url =
    pid && (!options.method || options.method === "GET")
      ? `${path}${path.includes("?") ? "&" : "?"}proyecto_id=${pid}`
      : path
  let body = options.body
  if (pid && body && ["POST", "PUT"].includes(options.method || "")) {
    body = { ...body, proyecto_id: Number(pid) }
  }
  const res = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || `Error ${res.status}`)
  return data
}

const elementLabel = (element: ElementData) => {
  let instRaw = element.propiedades_instancia
  if (typeof instRaw === "string") {
    try {
      instRaw = JSON.parse(instRaw)
    } catch {
      instRaw = {}
    }
  }
  const inst = (instRaw && typeof instRaw === "object" ? instRaw : {}) as Record<string, unknown>
  const tipo = String(element.elemento_tipo || "").toLowerCase()
  const label =
    inst?.nombre ||
    inst?.name ||
    element.tipo_nombre ||
    OBJECT_LABELS[tipo] ||
    OBJECT_LABELS[normalizeCategory(tipo)] ||
    element.elemento_tipo ||
    "Elemento"
  const numero = element.numero ?? inst?.numero ?? element.elemento_id
  return `${label} #${numero}`
}

interface GeoFeatureLite {
  properties?: {
    id?: number
    categoria?: string
    numero?: number | null
    tipo_nombre?: string
    propiedades_instancia?: Record<string, unknown> | string | null
    orden?: number
  }
}

const fetchPayload = async (): Promise<Payload> => {
  const pid = Number(currentProject.getId())
  if (!pid) return { carpetas: [], sinAsignar: [] }
  const [carpetas, elementosGeojson] = await Promise.all([
    api("/api/carpetas"),
    fetch(`/api/elementos/todos?proyecto_id=${pid}&_t=${Date.now()}`, { cache: "no-store" }).then((res) =>
      res.json()
    ),
  ])
  const asignados = new Set<number>()
  walkFolders(carpetas || [], (folder) => {
    ;(folder.elementos || []).forEach((element) => asignados.add(Number(element.elemento_id)))
  })
  const features: GeoFeatureLite[] = elementosGeojson?.features || []
  const sinAsignar: UnassignedData[] = features
    .filter((feature) => !asignados.has(Number(feature?.properties?.id)))
    .map((feature) => ({
      elemento_tipo: String(feature.properties?.categoria || ""),
      elemento_id: Number(feature.properties?.id || 0),
      numero: feature.properties?.numero,
      tipo_nombre: feature.properties?.tipo_nombre,
      propiedades_instancia: feature.properties?.propiedades_instancia,
      orden: feature.properties?.orden,
    }))
  return { carpetas: carpetas || [], sinAsignar }
}

/**
 * Aplica al mapa los filtros de visibilidad de las carpetas.
 * Lógica de integración con MapLibre (sin construir DOM); la consume la isla y
 * el puente interno de capas (`layersBridge.updateMapFilter`).
 */
const aplicarFiltroMapa = (payload: Payload): boolean => {
  const map = getMap()
  if (!map) return false
  // Fuente única compartida con el motor de mapa (adaptador interno).
  const catsMapa = legacy.FTTHCategoriasMapa
  if (!catsMapa) {
    console.warn("[capas] Falta js/mapa/ftth-categorias.js; no se aplican filtros por categoría.")
    return false
  }
  const catsPoste = catsMapa.poste
  const catsCajaManga = catsMapa.cajaManga
  const catsOtrosNodos = catsMapa.otrosNodos
  const filterBaseDuctos = ["==", ["get", "categoria"], "ducto"]
  const filterBaseCablesImp = [
    "all",
    ["==", ["get", "categoria"], "cables"],
    ["!=", ["get", "rayado"], true],
  ]
  const filterBaseCablesRayado = [
    "all",
    ["==", ["get", "categoria"], "cables"],
    ["==", ["get", "rayado"], true],
  ]
  const filterBasePostes = ["in", ["downcase", ["get", "categoria"]], ["literal", catsPoste]]
  const filterBaseCajasMangas = ["in", ["downcase", ["get", "categoria"]], ["literal", catsCajaManga]]
  const filterBaseLabels = ["in", ["downcase", ["get", "categoria"]], ["literal", catsOtrosNodos]]
  const filterDisabled = ["all", ["==", "1", "2"]]
  const filtroTileDuctos = ["==", ["get", "categoria"], "ducto"]
  const filtroTileCables = ["==", ["get", "categoria"], "cables"]
  const filtroTilePuntos = ["!", ["in", ["get", "categoria"], ["literal", ["cables", "ducto"]]]]

  const allHidden = new Set<number>()
  walkFolders(payload.carpetas || [], (folder) => {
    if (!folder.visible) {
      ;(folder.elementos || []).forEach((element) => allHidden.add(Number(element.elemento_id)))
    }
  })

  const setFilter = (layerId: string, filter: unknown) => {
    if (map.getLayer(layerId)) map.setFilter(layerId, filter as FilterSpecification)
  }

  if (!allHidden.size) {
    setFilter("ftth-ductos-layer", filterBaseDuctos)
    setFilter("ftth-cables-layer", filterBaseCablesImp)
    setFilter("ftth-cables-rayado-layer", filterBaseCablesRayado)
    setFilter("ftth-postes-layer", filterBasePostes)
    setFilter("ftth-puntos-layer", filterDisabled)
    setFilter("ftth-cajas-mangas-layer", filterBaseCajasMangas)
    setFilter("ftth-cajas-mangas-labels-layer", filterBaseCajasMangas)
    setFilter("ftth-labels-layer", filterBaseLabels)
    setFilter("ftth-tiles-ductos-layer", filtroTileDuctos)
    setFilter("ftth-tiles-cables-layer", filtroTileCables)
    setFilter("ftth-tiles-points-layer", filtroTilePuntos)
    return true
  }

  const hiddenIds = Array.from(allHidden).map((id) => Number(id))
  const hideCondition = ["!", ["in", ["get", "id"], ["literal", hiddenIds]]]
  setFilter("ftth-ductos-layer", ["all", filterBaseDuctos, hideCondition])
  setFilter("ftth-cables-layer", ["all", filterBaseCablesImp, hideCondition])
  setFilter("ftth-cables-rayado-layer", ["all", filterBaseCablesRayado, hideCondition])
  setFilter("ftth-postes-layer", ["all", filterBasePostes, hideCondition])
  setFilter("ftth-puntos-layer", filterDisabled)
  setFilter("ftth-cajas-mangas-layer", ["all", filterBaseCajasMangas, hideCondition])
  setFilter("ftth-cajas-mangas-labels-layer", ["all", filterBaseCajasMangas, hideCondition])
  setFilter("ftth-labels-layer", ["all", filterBaseLabels, hideCondition])
  setFilter("ftth-tiles-ductos-layer", ["all", filtroTileDuctos, hideCondition])
  setFilter("ftth-tiles-cables-layer", ["all", filtroTileCables, hideCondition])
  setFilter("ftth-tiles-points-layer", ["all", filtroTilePuntos, hideCondition])
  return true
}

export const LayersIsland: React.FC = () => {
  const { askConfirm, askPrompt, dialogs } = useDialogs()
  const [payload, setPayload] = useState<Payload>({ carpetas: [], sinAsignar: [] })
  const [open, setOpen] = useState(true)
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const knownFolderIds = useRef<Set<number>>(new Set())
  const [creating, setCreating] = useState(false)
  const [folderName, setFolderName] = useState("")
  const [busy, setBusy] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [editingLocked, setEditingLocked] = useState(true)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; element: ElementData } | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [activeFilters, setActiveFilters] = useState<Set<string>>(new Set())
  const [panelTop, setPanelTop] = useState(64)
  const openRef = useRef(true)
  const payloadRef = useRef<Payload>({ carpetas: [], sinAsignar: [] })

  useEffect(() => {
    openRef.current = open
  }, [open])

  // El panel se ancla al área de trabajo (debajo del topbar), no sobre él.
  useEffect(() => {
    const updatePanelTop = () => {
      const main = document.getElementById("main-content")
      const top = main?.getBoundingClientRect().top
      setPanelTop(typeof top === "number" && top >= 0 ? Math.round(top) : 64)
    }
    updatePanelTop()
    window.addEventListener("resize", updatePanelTop)
    let observer: ResizeObserver | null = null
    const topbar = document.getElementById("topbar")
    if (topbar && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updatePanelTop)
      observer.observe(topbar)
    }
    return () => {
      window.removeEventListener("resize", updatePanelTop)
      observer?.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!contextMenu) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeContextMenu()
    }
    const onPointer = () => closeContextMenu()
    window.addEventListener("keydown", onKey)
    window.addEventListener("mousedown", onPointer)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("mousedown", onPointer)
    }
  }, [contextMenu])

  const notify = (message: string, type: "success" | "error" | "warning" | "info" = "info") => {
    showToast(message, type)
  }

  const receivePayload = (next: Payload) => {
    const normalized: Payload = {
      carpetas: next?.carpetas || [],
      sinAsignar: next?.sinAsignar || [],
    }
    setPayload(normalized)
    const ids: number[] = []
    walkFolders(normalized.carpetas, (folder) => ids.push(folder.id))
    const nuevos = ids.filter((id) => !knownFolderIds.current.has(id))
    if (nuevos.length) {
      setExpanded((prev) => {
        const copy = new Set(prev)
        // Las carpetas nuevas se abren por defecto; las existentes conservan
        // el estado plegado/desplegado que eligió el usuario.
        nuevos.forEach((id) => copy.add(id))
        return copy
      })
      nuevos.forEach((id) => knownFolderIds.current.add(id))
    }
  }

  payloadRef.current = payload

  const loadCarpetas = async (): Promise<Payload> => {
    try {
      const next = await fetchPayload()
      receivePayload(next)
      return next
    } catch (err) {
      notify(errorMessage(err, "No se pudieron cargar las capas"), "error")
      return payloadRef.current
    }
  }

  // API interna de la isla para el motor de mapa (sin globals reales).
  useEffect(() => {
    const onOpen = () => setOpen(true)
    const onClose = () => setOpen(false)
    const toggle = () => setOpen((value) => !value)
    registerLayersApi({
      open: onOpen,
      close: onClose,
      toggle,
      isOpen: () => openRef.current,
      loadCarpetas,
      getPayload: () => payloadRef.current,
      applyMapFilter: () => aplicarFiltroMapa(payloadRef.current),
    })
    void loadCarpetas()
    return () => {
      registerLayersApi(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Aplica la visibilidad de carpetas al mapa cada vez que cambia el payload.
  useEffect(() => {
    aplicarFiltroMapa(payload)
  }, [payload])

  // El panel legacy (#folders-panel) es solo un marcador de compatibilidad para
  // la barra lateral; la UI real es esta isla React.
  useEffect(() => {
    const host = document.getElementById("folders-panel")
    if (!host) return
    host.classList.add("layers-island-host")
    host.classList.toggle("hidden", !open)
    host.style.display = ""
    railController.refresh()
  }, [open])

  // El selector de vista del mapa se reubica fuera del panel de Capas cuando
  // está desplegado y fuera de la pestaña "Capas" cuando está plegado.
  useEffect(() => {
    document.documentElement.classList.toggle("layers-panel-open", open)
    return () => document.documentElement.classList.remove("layers-panel-open")
  }, [open])

  const allElements = useMemo(() => {
    const elements: ElementData[] = [...payload.sinAsignar]
    walkFolders(payload.carpetas, (folder) => {
      elements.push(...(folder.elementos || []))
    })
    return elements
  }, [payload])

  const categoryOptions = useMemo(() => {
    const options = new Map<string, string>()
    getCatalogCategories().forEach(({ key, label }) => options.set(key, label))
    allElements.forEach((element) => {
      const key = normalizeCategory(element.elemento_tipo)
      if (key && !options.has(key)) {
        options.set(key, OBJECT_LABELS[key] || String(element.elemento_tipo || key))
      }
    })
    return Array.from(options.entries()).map(([key, label]) => ({ key, label }))
  }, [allElements])

  const total = allElements.length

  const elementMatchesFilter = (element: ElementData) => {
    if (activeFilters.size === 0) return true
    return activeFilters.has(normalizeCategory(element.elemento_tipo))
  }

  const requireEditing = () => {
    if (editingLocked) {
      notify("Abre el candado del panel para crear, renombrar o eliminar", "warning")
      return false
    }
    if (!authSession.canWrite()) {
      notify("Tu rol no permite modificar capas", "warning")
      return false
    }
    return true
  }

  // Organizar (mover/reordenar) no está condicionado por el candado: el panel
  // debe permitir desplegar carpetas y reordenar elementos libremente. Sólo se
  // valida que el rol tenga permiso de escritura.
  const requireOrganize = () => {
    if (!authSession.canWrite()) {
      notify("Tu rol no permite modificar capas", "warning")
      return false
    }
    return true
  }

  const reload = async () => {
    await loadCarpetas()
  }

  const findFolderInfo = (id: number) => findFolderInfoInTree(payload.carpetas, id)

  const createFolder = async () => {
    if (!requireEditing()) return
    const nombre = folderName.trim()
    if (!nombre) return
    setBusy(true)
    try {
      await api("/api/carpetas", { method: "POST", body: { nombre } })
      setFolderName("")
      setCreating(false)
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
    } finally {
      setBusy(false)
    }
  }

  const createSubfolder = async (folder: FolderData) => {
    if (!requireEditing()) return
    const nombre = await askPrompt({
      title: "Nueva subcarpeta",
      label: `Nombre de la subcarpeta en "${folder.nombre}"`,
      placeholder: "Nombre de la subcarpeta",
      confirmLabel: "Crear",
    })
    if (!nombre?.trim()) return
    setBusy(true)
    try {
      await api("/api/carpetas", {
        method: "POST",
        body: { nombre: nombre.trim(), carpeta_padre_id: folder.id },
      })
      setExpanded((current) => new Set(current).add(folder.id))
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
    } finally {
      setBusy(false)
    }
  }

  // Visibilidad de carpeta: es una acción de visualización, no requiere abrir el
  // candado de edición (igual que en Google Earth / panel legacy).
  const toggleFolderVisibility = async (folder: FolderData, visible: boolean) => {
    setPayload((current) => ({
      ...current,
      carpetas: updateFolderVisible(current.carpetas, folder.id, visible),
    }))
    try {
      await api(`/api/carpetas/${folder.id}`, { method: "PUT", body: { visible } })
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
      await reload().catch(() => undefined)
    }
  }

  const renameFolder = async (folder: FolderData) => {
    if (!requireEditing()) return
    const nombre = await askPrompt({
      title: "Renombrar carpeta",
      label: "Nuevo nombre",
      initialValue: folder.nombre,
      confirmLabel: "Guardar",
    })
    if (!nombre?.trim() || nombre.trim() === folder.nombre) return
    try {
      await api(`/api/carpetas/${folder.id}`, { method: "PUT", body: { nombre: nombre.trim() } })
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
    }
  }

  const deleteFolder = async (folder: FolderData) => {
    if (!requireEditing()) return
    const ok = await askConfirm({
      title: "Eliminar carpeta",
      message: `¿Eliminar la carpeta "${folder.nombre}"? Sus subcarpetas se moverán al nivel padre.`,
      confirmLabel: "Eliminar",
      danger: true,
    })
    if (!ok) return
    try {
      await api(`/api/carpetas/${folder.id}`, { method: "DELETE" })
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
    }
  }

  const unlinkElement = async (folderId: number, element: ElementData) => {
    if (!requireEditing()) return
    try {
      await api(`/api/carpetas/${folderId}/elementos/${element.elemento_tipo}/${element.elemento_id}`, {
        method: "DELETE",
      })
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
    }
  }

  const deleteElement = async (element: ElementData) => {
    if (!requireEditing()) return
    try {
      if (legacy.FTTHMapa?.eliminarElementoDirecto) await legacy.FTTHMapa.eliminarElementoDirecto(element.elemento_id)
      else {
        const res = await fetch(`/api/elementos/${element.elemento_id}`, { method: "DELETE" })
        if (!res.ok) throw new Error(`Error ${res.status}`)
      }
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
    }
  }

  const elementKey = (element: ElementData) => `${element.elemento_tipo}:${element.elemento_id}`

  const toggleSelection = (element: ElementData, event: React.MouseEvent) => {
    const key = elementKey(element)
    setSelectedIds((prev) => {
      const next = new Set(event.ctrlKey || event.metaKey || event.shiftKey ? prev : [])
      if (event.ctrlKey || event.metaKey || event.shiftKey) {
        if (next.has(key)) next.delete(key)
        else next.add(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  const moveElementsToFolder = async (
    folderId: number | null,
    elements: ElementData[],
    indice?: number
  ) => {
    if (!requireOrganize() || !elements.length) return
    setBusy(true)
    try {
      await api("/api/carpetas/elementos/mover-lote", {
        method: "PUT",
        body: {
          proyecto_id: currentProject.getId() || undefined,
          carpeta_destino_id: folderId,
          indice,
          elementos: elements.map((element) => ({
            elemento_tipo: element.elemento_tipo,
            elemento_id: element.elemento_id,
          })),
        },
      })
      setSelectedIds(new Set())
      if (folderId !== null) {
        setExpanded((current) => new Set(current).add(folderId))
      }
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
    } finally {
      setBusy(false)
    }
  }

  const reorderUnassignedLocal = (movedKeys: Set<string>, targetKey: string, side: "before" | "after") => {
    if (movedKeys.has(targetKey)) return
    setPayload((current) => {
      const moved = current.sinAsignar.filter((element) => movedKeys.has(elementKey(element)))
      if (!moved.length) return current
      const rest = current.sinAsignar.filter((element) => !movedKeys.has(elementKey(element)))
      const targetIndex = rest.findIndex((element) => elementKey(element) === targetKey)
      if (targetIndex < 0) return current
      const insertAt = targetIndex + (side === "after" ? 1 : 0)
      return {
        ...current,
        sinAsignar: [...rest.slice(0, insertAt), ...moved, ...rest.slice(insertAt)],
      }
    })
  }

  const buildFolderOrderPayload = (
    movedId: number,
    newParentId: number | null,
    newSiblings: FolderData[],
    oldInfo: { parentId: number | null; siblings: FolderData[] } | null
  ) => {
    const items: Array<{ id: number; carpeta_padre_id: number | null; orden: number }> = []
    if (oldInfo && oldInfo.parentId !== newParentId) {
      oldInfo.siblings
        .filter((sibling) => sibling.id !== movedId)
        .forEach((sibling, index) => {
          items.push({ id: sibling.id, carpeta_padre_id: oldInfo.parentId, orden: index })
        })
    }
    newSiblings.forEach((sibling, index) => {
      items.push({ id: sibling.id, carpeta_padre_id: newParentId, orden: index })
    })
    return items
  }

  const sendFolderOrder = async (items: Array<{ id: number; carpeta_padre_id: number | null; orden: number }>) => {
    if (!items.length) return
    setBusy(true)
    try {
      await api("/api/carpetas/reordenar", {
        method: "PUT",
        body: {
          proyecto_id: currentProject.getId() || undefined,
          carpetas: items,
        },
      })
      await reload()
    } catch (err) {
      notify(errorMessage(err), "error")
    } finally {
      setBusy(false)
    }
  }

  const moveFolderToParent = async (folderId: number, parentId: number | null) => {
    if (!requireOrganize()) return
    if (folderId === parentId) return
    const info = findFolderInfo(folderId)
    if (!info) return
    if (parentId !== null) {
      const parentInfo = findFolderInfo(parentId)
      if (!parentInfo) return
      if (parentId === folderId || collectDescendantIds(info.folder).has(parentId)) {
        notify("No se puede mover una carpeta dentro de sus propias subcarpetas", "warning")
        return
      }
    }
    const parentSiblings =
      parentId === null ? payload.carpetas : findFolderInfo(parentId)?.folder.subcarpetas || []
    const newSiblings = [
      ...parentSiblings.filter((sibling) => sibling.id !== folderId),
      info.folder,
    ]
    const items = buildFolderOrderPayload(folderId, parentId, newSiblings, {
      parentId: info.parentId,
      siblings: info.siblings,
    })
    setExpanded((current) => {
      const next = new Set(current)
      if (parentId !== null) next.add(parentId)
      return next
    })
    await sendFolderOrder(items)
  }

  const moveFolderRelative = async (folderId: number, targetId: number, side: "before" | "after") => {
    if (!requireOrganize()) return
    if (folderId === targetId) return
    const info = findFolderInfo(folderId)
    const targetInfo = findFolderInfo(targetId)
    if (!info || !targetInfo) return
    const targetParentId = targetInfo.parentId
    if (
      targetParentId !== null &&
      (targetParentId === folderId || collectDescendantIds(info.folder).has(targetParentId))
    ) {
      notify("No se puede mover una carpeta dentro de sus propias subcarpetas", "warning")
      return
    }
    const siblings = targetInfo.siblings.filter((sibling) => sibling.id !== folderId)
    const targetIndex = siblings.findIndex((sibling) => sibling.id === targetId)
    if (targetIndex < 0) return
    const insertAt = targetIndex + (side === "after" ? 1 : 0)
    const newSiblings = [...siblings.slice(0, insertAt), info.folder, ...siblings.slice(insertAt)]
    const items = buildFolderOrderPayload(folderId, targetParentId, newSiblings, {
      parentId: info.parentId,
      siblings: info.siblings,
    })
    await sendFolderOrder(items)
  }

  const moveFolderToRoot = async (folderId: number) => {
    await moveFolderToParent(folderId, null)
  }

  const openElementContextMenu = (element: ElementData, event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    setContextMenu({
      x: Math.max(8, Math.min(event.clientX - 176, window.innerWidth - 184)),
      y: Math.max(8, Math.min(event.clientY - 150, window.innerHeight - 166)),
      element,
    })
  }

  const closeContextMenu = () => setContextMenu(null)

  const openProperties = async (element: ElementData) => {
    closeContextMenu()
    if (typeof legacy.FTTHMapa?.showPropertiesModalById === "function") {
      void legacy.FTTHMapa.showPropertiesModalById(element.elemento_id)
    } else {
      notify("No se encontró el visor de propiedades", "error")
    }
  }

  const deleteElementFromMenu = async (element: ElementData) => {
    closeContextMenu()
    if (!requireEditing()) return
    const label = elementLabel(element)
    const ok = await askConfirm({
      title: "Eliminar elemento",
      message: `¿Eliminar ${label}?`,
      confirmLabel: "Eliminar",
      danger: true,
    })
    if (!ok) return
    await deleteElement(element)
  }

  const toggleExpanded = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const elementIconUrl = (element: ElementData) => {
    return legacy.FTTHIconos?.url?.(element.elemento_tipo) || `/assets/icons/poste.svg`
  }

  const draggedElementsFromTransfer = (dataTransfer: DataTransfer): ElementData[] => {
    const raw = dataTransfer.getData("application/x-ftth-elements")
    if (!raw) return []
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  const handleElementDrop = async (event: React.DragEvent<HTMLDivElement>, element: ElementData, folderId: number | null) => {
    event.preventDefault()
    event.stopPropagation()
    const dragged = draggedElementsFromTransfer(event.dataTransfer)
    setDropTarget(null)
    if (!dragged.length || !requireOrganize()) return

    const key = elementKey(element)
    const movedKeys = new Set(dragged.map(elementKey))
    const activeTarget =
      dropTarget?.kind === "element" && dropTarget.key === key && dropTarget.folderId === folderId
        ? dropTarget
        : null
    const rect = event.currentTarget.getBoundingClientRect()
    const side: "before" | "after" =
      activeTarget?.side || (event.clientY > rect.top + rect.height / 2 ? "after" : "before")

    if (folderId === null) {
      const unassignedKeys = new Set(payload.sinAsignar.map(elementKey))
      const allUnassigned = dragged.every((item) => unassignedKeys.has(elementKey(item)))
      if (allUnassigned) {
        reorderUnassignedLocal(movedKeys, key, side)
      } else {
        await moveElementsToFolder(null, dragged)
      }
      return
    }

    if (movedKeys.has(key)) return
    const folderElements = findFolderInfo(folderId)?.folder.elementos || []
    const rest = folderElements.filter((item) => !movedKeys.has(elementKey(item)))
    const targetIndex = rest.findIndex((item) => elementKey(item) === key)
    if (targetIndex < 0) return
    const insertAt = targetIndex + (side === "after" ? 1 : 0)
    await moveElementsToFolder(folderId, dragged, insertAt)
  }

  const renderElement = (element: ElementData, folderId: number | null) => {
    const key = elementKey(element)
    const elementDrop =
      dropTarget?.kind === "element" && dropTarget.key === key && dropTarget.folderId === folderId
        ? dropTarget
        : null
    const dropClass = elementDrop
      ? elementDrop.side === "before"
        ? "before:absolute before:left-0 before:right-0 before:top-0 before:h-0.5 before:bg-sky-500"
        : "after:absolute after:left-0 after:right-0 after:bottom-0 after:h-0.5 after:bg-sky-500"
      : ""
    return (
      <div
        key={`${element.elemento_tipo}-${element.elemento_id}`}
        data-element-key={key}
        draggable
        onDragStart={(event) => {
          if (!requireOrganize()) {
            event.preventDefault()
            return
          }
          const dragKeys = selectedIds.has(key) ? selectedIds : new Set([key])
          const allSelected: ElementData[] = []
          walkFolders(payload.carpetas, (folder) => {
            folder.elementos.forEach((e) => {
              if (dragKeys.has(elementKey(e))) allSelected.push(e)
            })
          })
          payload.sinAsignar.forEach((e) => {
            if (dragKeys.has(elementKey(e))) allSelected.push(e)
          })
          event.dataTransfer.effectAllowed = "move"
          event.dataTransfer.setData("application/x-ftth-elements", JSON.stringify(allSelected))
          event.dataTransfer.setData("text/plain", JSON.stringify(allSelected))
        }}
        onClick={(event) => toggleSelection(element, event)}
        onContextMenu={(event) => openElementContextMenu(element, event)}
        onDragOver={(event) => {
          if (!Array.from(event.dataTransfer.types || []).includes("application/x-ftth-elements")) return
          event.preventDefault()
          event.stopPropagation()
          const rect = event.currentTarget.getBoundingClientRect()
          const side = event.clientY > rect.top + rect.height / 2 ? "after" : "before"
          setDropTarget({ kind: "element", key, folderId, side })
        }}
        onDrop={(event) => {
          void handleElementDrop(event, element, folderId)
        }}
        onDragEnd={() => setDropTarget(null)}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropTarget(null)
        }}
        className={`relative group flex h-[28px] cursor-pointer items-center gap-1.5 border-b border-slate-100 px-2 text-[10.5px] text-slate-700 hover:bg-slate-50 ${
          selectedIds.has(key) ? "bg-sky-100 ring-1 ring-inset ring-sky-300" : ""
        } ${dropClass}`}
      >
        <img src={elementIconUrl(element)} alt="" className="h-4 w-4 shrink-0 object-contain" />
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left"
          onDoubleClick={() => legacy.FTTHMapa?.irAElemento?.(element.elemento_id)}
          title="Doble clic para volar al elemento"
        >
          {elementLabel(element)}
        </button>
        {folderId !== null && (
          <Button
            type="button"
            variant="ghost"
            size="iconSm"
            title="Quitar de carpeta"
            onClick={(event) => {
              event.stopPropagation()
              void unlinkElement(folderId, element)
            }}
            className="h-6 w-6 opacity-0 group-hover:opacity-100"
          >
            <Unlink className="h-3 w-3" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="iconSm"
          title="Eliminar elemento"
          onClick={(event) => {
            event.stopPropagation()
            void deleteElement(element)
          }}
          className="h-6 w-6 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-600"
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    )
  }

  const renderFolder = (folder: FolderData, depth = 0): React.ReactNode => {
    const isExpanded = expanded.has(folder.id)
    const hasChildren = (folder.subcarpetas?.length || 0) > 0 || (folder.elementos?.length || 0) > 0
    const folderDrop =
      dropTarget?.kind === "folder" && dropTarget.folderId === folder.id ? dropTarget : null
    const dropStateClass =
      !folderDrop
        ? ""
        : folderDrop.side === "inside"
          ? "bg-sky-100 ring-1 ring-inset ring-sky-400"
          : folderDrop.side === "before"
            ? "before:absolute before:left-0 before:right-0 before:top-0 before:h-0.5 before:bg-sky-500"
            : "after:absolute after:left-0 after:right-0 after:bottom-0 after:h-0.5 after:bg-sky-500"
    return (
      <div key={folder.id}>
        <div
          data-folder-id={folder.id}
          draggable
          onDragStart={(event) => {
            if (!requireOrganize()) {
              event.preventDefault()
              return
            }
            event.dataTransfer.effectAllowed = "move"
            event.dataTransfer.setData("application/x-ftth-folder", String(folder.id))
            event.dataTransfer.setData("text/plain", String(folder.id))
          }}
          onDragOver={(event) => {
            const types = Array.from(event.dataTransfer.types || [])
            const hasFolder = types.includes("application/x-ftth-folder")
            const hasElements = types.includes("application/x-ftth-elements")
            if (!hasFolder && !hasElements) return
            event.preventDefault()
            event.stopPropagation()
            if (hasFolder) {
              const rect = event.currentTarget.getBoundingClientRect()
              const y = event.clientY - rect.top
              const side: "before" | "after" | "inside" =
                y < rect.height * 0.3 ? "before" : y > rect.height * 0.7 ? "after" : "inside"
              setDropTarget({ kind: "folder", folderId: folder.id, side })
            } else {
              setDropTarget({ kind: "folder", folderId: folder.id, side: "inside" })
            }
          }}
          onDrop={(event) => {
            event.preventDefault()
            event.stopPropagation()
            const folderRaw = event.dataTransfer.getData("application/x-ftth-folder")
            const draggedElements = draggedElementsFromTransfer(event.dataTransfer)
            const target = dropTarget?.kind === "folder" && dropTarget.folderId === folder.id ? dropTarget : null
            setDropTarget(null)
            if (!requireOrganize()) return
            if (folderRaw) {
              const draggedId = Number(folderRaw)
              if (!draggedId || draggedId === folder.id) return
              if (target?.side === "inside") {
                void moveFolderToParent(draggedId, folder.id)
              } else {
                void moveFolderRelative(draggedId, folder.id, target?.side === "after" ? "after" : "before")
              }
              return
            }
            if (draggedElements.length) {
              void moveElementsToFolder(folder.id, draggedElements)
            }
          }}
          onDragEnd={() => setDropTarget(null)}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setDropTarget((current) =>
                current?.kind === "folder" && current.folderId === folder.id ? null : current
              )
            }
          }}
          className={`relative group flex h-[30px] cursor-grab items-center gap-1.5 border-b border-slate-100 px-2 text-[10.5px] hover:bg-sky-50 ${dropStateClass}`}
          style={{ paddingLeft: 6 + depth * 12 }}
        >
          <Checkbox
            checked={folder.visible}
            onCheckedChange={(value) => {
              void toggleFolderVisibility(folder, value === true)
            }}
            onClick={(event) => event.stopPropagation()}
            aria-label={`Mostrar ${folder.nombre}`}
            title="Mostrar/ocultar en el mapa"
          />
          <button
            type="button"
            data-action="folder-toggle"
            className="flex h-6 w-5 shrink-0 items-center justify-center"
            onClick={(event) => {
              event.stopPropagation()
              toggleExpanded(folder.id)
            }}
            title={isExpanded ? "Plegar carpeta" : "Desplegar carpeta"}
            aria-expanded={isExpanded}
          >
            {hasChildren ? (
              isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )
            ) : (
              <span className="h-1 w-1 bg-slate-300" />
            )}
          </button>
          <Folder className="h-3.5 w-3.5 shrink-0 text-sky-700" />
          <span
            className="min-w-0 flex-1 truncate font-semibold text-slate-800"
            onDoubleClick={() => hasChildren && toggleExpanded(folder.id)}
            title={hasChildren ? "Doble clic para desplegar/plegar" : folder.nombre}
          >
            {folder.nombre}
          </span>
          <div className="flex opacity-0 group-hover:opacity-100">
            <Button
              type="button"
              variant="ghost"
              size="iconSm"
              title="Nueva subcarpeta"
              onClick={(event) => {
                event.stopPropagation()
                void createSubfolder(folder)
              }}
              className="h-6 w-6"
            >
              <Plus className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="iconSm"
              title="Renombrar"
              onClick={(event) => {
                event.stopPropagation()
                void renameFolder(folder)
              }}
              className="h-6 w-6"
            >
              <Pencil className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="iconSm"
              title="Eliminar"
              onClick={(event) => {
                event.stopPropagation()
                void deleteFolder(folder)
              }}
              className="h-6 w-6 hover:text-red-600"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        </div>
        {isExpanded && (
          <div>
            {(folder.subcarpetas || []).map((sub) => renderFolder(sub, depth + 1))}
            {(folder.elementos || [])
              .filter(elementMatchesFilter)
              .map((element) => renderElement(element, folder.id))}
          </div>
        )}
      </div>
    )
  }

  if (!open) {
    return (
      <div
        data-layers-collapsed="true"
        className={`fixed right-0 ${Z_CLASS.mapControls} flex items-center`}
        style={{ top: panelTop + 24 }}
      >
        <Button
          type="button"
          data-action="layers-panel-expand"
          onClick={() => setOpen(true)}
          title="Desplegar panel Capas del Proyecto"
          aria-label="Desplegar panel Capas del Proyecto"
          className="h-10 border border-r-0 border-slate-700 bg-[#0b1f35] px-2 text-white shadow-xl hover:bg-[#12314f]"
        >
          <ChevronsLeft className="h-4 w-4 text-cyan-300" />
          <span className="text-[10px] font-bold uppercase tracking-wider">Capas</span>
        </Button>
      </div>
    )
  }

  return (
    <aside
      data-layers-island="true"
      style={{ top: panelTop }}
      className={`fixed bottom-0 right-0 ${Z_CLASS.mapControls} flex w-[270px] flex-col border-l border-slate-300 bg-white text-slate-900 shadow-2xl`}
    >
      <header className="flex h-[54px] shrink-0 items-center border-b border-slate-800 bg-[#0b1f35] px-2.5 text-white">
        <Layers3 className="mr-2 h-4 w-4 text-cyan-400" />
        <div className="min-w-0 flex-1">
          <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-cyan-300">Mapa de red</div>
          <div className="truncate text-sm font-bold">Capas del Proyecto</div>
        </div>
        <span className="mr-1 border border-slate-600 px-1.5 py-0.5 text-[10px] text-slate-200">{total}</span>
        <Button
          type="button"
          variant="ghost"
          size="iconSm"
          onClick={() => {
            if (
              !editingLocked &&
              !authSession.canWrite()
            ) {
              notify("Tu rol no permite modificar capas", "warning")
              return
            }
            setEditingLocked((value) => !value)
            notify(
              editingLocked ? "Modo edición activado" : "Modo edición bloqueado",
              editingLocked ? "success" : "info"
            )
          }}
          title={editingLocked ? "Abrir candado para crear/renombrar/eliminar" : "Cerrar candado"}
          aria-label={editingLocked ? "Abrir candado para crear/renombrar/eliminar" : "Cerrar candado"}
          className={`h-7 w-7 hover:bg-white/10 ${editingLocked ? "text-slate-300" : "text-amber-300"}`}
        >
          {editingLocked ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="iconSm"
          data-action="layers-panel-collapse"
          onClick={() => setOpen(false)}
          title="Plegar panel Capas del Proyecto"
          aria-label="Plegar panel Capas del Proyecto"
          className="h-7 w-7 text-white hover:bg-white/10 hover:text-white"
        >
          <ChevronsRight className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="iconSm"
          onClick={() => setOpen(false)}
          title="Cerrar"
          aria-label="Cerrar panel"
          className="h-7 w-7 text-white hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </Button>
      </header>

      <div className="relative flex h-8 shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Jerarquía de elementos
        </span>
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="iconSm"
            data-action="layers-filter-open"
            title="Filtrar por tipos de objetos"
            onClick={() => setFilterOpen((value) => !value)}
            className={`h-7 w-7 ${activeFilters.size ? "text-sky-700" : "text-slate-500"}`}
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 5h18l-7 8v5l-4 2v-7L3 5z" />
            </svg>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="iconSm"
            title="Nueva carpeta"
            onClick={() => setCreating((value) => !value)}
            className="h-7 w-7"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </Button>
        </div>
        {filterOpen && (
          <div
            data-layers-filter-menu="true"
            className={`absolute right-1 top-8 ${Z_CLASS.mapControlsPopover} max-h-[420px] w-52 overflow-y-auto border border-slate-300 bg-white p-2 shadow-xl`}
          >
            <div className="mb-1 flex items-center justify-between gap-2 border-b border-slate-200 pb-1">
              <span className="text-[10px] font-bold uppercase text-slate-600">Tipos de objetos</span>
              {activeFilters.size > 0 && (
                <button
                  type="button"
                  className="text-[9px] font-semibold text-sky-700"
                  onClick={() => setActiveFilters(new Set())}
                >
                  Limpiar
                </button>
              )}
            </div>
            <div className="mb-1 text-[9px] leading-tight text-slate-400">
              {activeFilters.size === 0 ? "Mostrando todos los tipos" : "Filtrado por los tipos marcados"}
            </div>
            {categoryOptions.map(({ key, label }) => (
              <label
                key={key}
                data-category-option={key}
                className="flex h-7 cursor-pointer items-center gap-2 text-[11px] text-slate-700 hover:bg-slate-50"
              >
                <Checkbox
                  checked={activeFilters.has(key)}
                  onCheckedChange={(checked) => {
                    setActiveFilters((current) => {
                      const next = new Set(current)
                      if (checked === true) next.add(key)
                      else next.delete(key)
                      return next
                    })
                  }}
                />
                <span className="flex-1 truncate">{label}</span>
                {activeFilters.has(key) && <Check className="h-3 w-3 text-sky-700" />}
              </label>
            ))}
          </div>
        )}
      </div>

      {creating && (
        <div className="flex gap-1.5 border-b border-slate-200 p-2">
          <Input
            value={folderName}
            onChange={(event) => setFolderName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void createFolder()
            }}
            autoFocus
            placeholder="Nombre de carpeta"
            className="h-8 text-xs"
          />
          <Button type="button" size="sm" disabled={busy || !folderName.trim()} onClick={() => void createFolder()}>
            {busy ? "Moviendo..." : "Crear"}
          </Button>
        </div>
      )}

      <div
        data-layers-tree="true"
        className={`min-h-0 flex-1 overflow-y-auto ${dropTarget?.kind === "root" ? "bg-sky-50/70" : ""}`}
        onDragOver={(event) => {
          const types = Array.from(event.dataTransfer.types || [])
          if (
            !types.includes("application/x-ftth-folder") &&
            !types.includes("application/x-ftth-elements")
          ) {
            return
          }
          event.preventDefault()
          setDropTarget({ kind: "root" })
        }}
        onDrop={(event) => {
          const folderRaw = event.dataTransfer.getData("application/x-ftth-folder")
          const draggedElements = draggedElementsFromTransfer(event.dataTransfer)
          setDropTarget(null)
          if (!folderRaw && !draggedElements.length) return
          event.preventDefault()
          if (!requireOrganize()) return
          if (folderRaw) {
            const draggedId = Number(folderRaw)
            if (draggedId) void moveFolderToRoot(draggedId)
          }
          if (draggedElements.length) {
            void moveElementsToFolder(null, draggedElements)
          }
        }}
      >
        {busy && <div className="h-0.5 animate-pulse bg-sky-500" />}
        <div className="flex h-6 items-center justify-between border-b border-slate-100 bg-slate-50/60 px-2 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
          <span>Carpetas</span>
          <span title="Suelta aquí para mover a la raíz o quitar de una carpeta">Raíz</span>
        </div>
        {payload.carpetas.map((folder) => renderFolder(folder))}
        {payload.sinAsignar.length > 0 && (
          <div className="mt-1 flex h-6 items-center justify-between border-y border-slate-100 bg-slate-50/60 px-2 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Elementos sin carpeta</span>
            <span>{payload.sinAsignar.filter(elementMatchesFilter).length}</span>
          </div>
        )}
        {payload.sinAsignar.filter(elementMatchesFilter).map((element) => renderElement(element, null))}
        {!payload.carpetas.length && !payload.sinAsignar.length && (
          <div className="p-6 text-center text-xs text-slate-500">
            No hay carpetas ni elementos en este proyecto.
          </div>
        )}
      </div>

      {contextMenu && (
        <div
          className={`fixed ${Z_CLASS.mapControlsContextMenu} w-44 border border-slate-300 bg-white py-1 text-[11px] shadow-2xl`}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          <div className="border-b border-slate-200 px-2.5 py-1.5 font-semibold text-slate-800">
            {elementLabel(contextMenu.element)}
          </div>
          <button
            type="button"
            className="flex h-8 w-full items-center gap-2 px-2.5 text-left hover:bg-slate-100"
            onClick={() => void openProperties(contextMenu.element)}
          >
            <Pencil className="h-3.5 w-3.5 text-sky-700" /> Ver / editar propiedades
          </button>
          <button
            type="button"
            className="flex h-8 w-full items-center gap-2 px-2.5 text-left hover:bg-slate-100"
            onClick={() => {
              closeContextMenu()
              legacy.FTTHMapa?.irAElemento?.(contextMenu.element.elemento_id)
            }}
          >
            <Layers3 className="h-3.5 w-3.5 text-sky-700" /> Volar al elemento
          </button>
          <button
            type="button"
            className="flex h-8 w-full items-center gap-2 px-2.5 text-left text-red-600 hover:bg-red-50"
            onClick={() => void deleteElementFromMenu(contextMenu.element)}
          >
            <Trash2 className="h-3.5 w-3.5" /> Eliminar elemento
          </button>
        </div>
      )}
      {dialogs}
    </aside>
  )
}
