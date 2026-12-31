/**
 * Helpers puros de árbol de carpetas, categorías y etiquetas para Capas del Proyecto.
 *
 * Sin DOM ni dependencias de navegador: apto para `node --test`.
 */
export function errorMessage(err: unknown, fallback = "Error inesperado"): string {
  return err instanceof Error ? err.message : fallback
}

export interface ElementData {
  elemento_tipo: string
  elemento_id: number
  numero?: number | null
  tipo_nombre?: string
  propiedades_instancia?: Record<string, unknown> | string | null
  orden?: number
}

export interface FolderData {
  id: number
  nombre: string
  visible: boolean
  carpeta_padre_id?: number | null
  orden?: number
  subcarpetas: FolderData[]
  elementos: ElementData[]
}

export interface UnassignedData {
  elemento_tipo: string
  elemento_id: number
  numero?: number | null
  tipo_nombre?: string
  propiedades_instancia?: Record<string, unknown> | string | null
  orden?: number
}

export interface Payload {
  carpetas: FolderData[]
  sinAsignar: UnassignedData[]
}

export type DropTarget =
  | { kind: "element"; key: string; folderId: number | null; side: "before" | "after" }
  | { kind: "folder"; folderId: number; side: "before" | "after" | "inside" }
  | { kind: "root" }

export interface CatalogCategory {
  key: string
  label: string
}

export const OBJECT_LABELS: Record<string, string> = {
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
export const FALLBACK_CATEGORIES: CatalogCategory[] = [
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

export const CATALOG_KEYS = new Set(FALLBACK_CATEGORIES.map((item) => item.key))

export const CATEGORY_ALIASES: Record<string, string> = {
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

export const normalizeCategory = (raw: unknown): string => {
  const key = String(raw || "").trim().toLowerCase()
  if (!key) return ""
  if (CATALOG_KEYS.has(key)) return key
  return CATEGORY_ALIASES[key] || key
}

export const walkFolders = (folders: FolderData[], visit: (folder: FolderData) => void): void => {
  folders.forEach((folder) => {
    visit(folder)
    if (folder.subcarpetas?.length) walkFolders(folder.subcarpetas, visit)
  })
}

export const findFolderInfoInTree = (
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

export const collectDescendantIds = (folder: FolderData): Set<number> => {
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

export const updateFolderVisible = (
  folders: FolderData[],
  folderId: number,
  visible: boolean
): FolderData[] =>
  folders.map((folder) =>
    folder.id === folderId
      ? { ...folder, visible }
      : { ...folder, subcarpetas: updateFolderVisible(folder.subcarpetas || [], folderId, visible) }
  )

export const elementLabel = (element: ElementData): string => {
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
