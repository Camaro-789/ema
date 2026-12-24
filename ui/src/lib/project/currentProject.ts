/**
 * Proyecto activo compartido por islas React, servicios TS y motores legacy.
 *
 * Es la única fuente de verdad de `currentProjectId/currentProjectName`.
 * Los motores legacy leen el proyecto activo a través del adaptador de
 * ventana interno, que delega en este store.
 */
export interface ActiveProject {
  id: number | null
  name: string
}

const STORAGE_KEY = "fibermap-project-id"

function parseId(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null
  const id = Number(raw)
  return Number.isFinite(id) && id > 0 ? id : null
}

function initialState(): ActiveProject {
  let id: number | null = null
  try {
    id = parseId(localStorage.getItem(STORAGE_KEY))
  } catch {
    id = null
  }
  return { id, name: id ? `Proyecto #${id}` : "" }
}

let state: ActiveProject = initialState()
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((listener) => listener())
}

export const currentProject = {
  getSnapshot(): ActiveProject {
    return state
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  getId(): number | null {
    return state.id
  },

  getName(): string {
    return state.name
  },

  setId(id: number | null): void {
    const nextId = parseId(id)
    if (nextId === state.id) return
    state = { ...state, id: nextId }
    if (nextId) {
      try {
        localStorage.setItem(STORAGE_KEY, String(nextId))
      } catch {
        /* sin storage */
      }
    }
    emitChange()
  },

  setName(name: string): void {
    const nextName = String(name || "").trim()
    if (nextName === state.name) return
    state = { ...state, name: nextName }
    emitChange()
  },

  /** Actualiza id + nombre y notifica al motor del mapa. */
  setActive(id: number | null, name: string): void {
    const nextId = parseId(id)
    const nextName = String(name || "").trim() || (nextId ? `Proyecto #${nextId}` : "")
    const changed = nextId !== state.id || nextName !== state.name
    state = { id: nextId, name: nextName }
    if (nextId) {
      try {
        localStorage.setItem(STORAGE_KEY, String(nextId))
      } catch {
        /* sin storage */
      }
    }
    if (changed) emitChange()
    if (nextId) {
      document.dispatchEvent(
        new CustomEvent("project-changed", { detail: { id: nextId, name: nextName } })
      )
    }
  },
}
