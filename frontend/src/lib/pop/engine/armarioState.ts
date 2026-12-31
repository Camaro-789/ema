/**
 * armarioState.ts
 * Persistencia local de estado UI del Armario (POP v25) en localStorage:
 * vista activa, buffers cerrados, paneles/gabinetes abiertos, layout/waypoints/zoom/scroll.
 */

const STORAGE_KEY_ARMARIO = 'mapolt_pop_armario_state_'

export interface ArmarioDynLike {
  layout?: Record<string, unknown>
  waypoints?: Record<string, unknown>
  scale?: number
  hasSavedLayout?: boolean
}

export interface ArmarioDynViewLike {
  l: number
  t: number
  loaded?: boolean
}

export interface ArmarioStateDeps {
  getArmarioId: () => string | null
  setArmarioId: (id: string) => void
  getStorageArmarioId: () => string | number | null | undefined
  getCurrentView: () => string
  switchView?: (view: string) => void
  saveDynLayout?: () => void
  saveWaypoints?: () => void
  saveDynView?: () => void
  getMatrixClosedBuffers: () => Set<string> | undefined
  setMatrixClosedBuffers: (s: Set<string>) => void
  getDynClosedBuffers: () => Set<string> | undefined
  setDynClosedBuffers: (s: Set<string>) => void
  getRackClosedBuffers: () => Set<string> | undefined
  setRackClosedBuffers: (s: Set<string>) => void
  getMatrixOpenPanels: () => Set<string> | undefined
  getMatrixOpenCabs: () => Set<string> | undefined
  getDyn: () => ArmarioDynLike | undefined
  getDynView: () => ArmarioDynViewLike | undefined
  publicarLienzoSiCambio?: () => void
}

interface PersistedArmarioState {
  currentView?: string
  matrixClosedBuffers?: string[]
  dynClosedBuffers?: string[]
  rackClosedBuffers?: string[]
  matrixOpenPanels?: string[]
  matrixOpenCabs?: string[]
  dynLayout?: Record<string, unknown>
  dynWaypoints?: Record<string, unknown>
  dynScale?: number
  scroll?: { l?: number; t?: number }
}

export interface ArmarioStateController {
  guardarEstadoArmario: () => void
  restaurarEstadoArmario: () => void
}

export function createArmarioStateController(deps: ArmarioStateDeps): ArmarioStateController {
  const resolveId = (): string | null => {
    const aid = deps.getArmarioId() || deps.getStorageArmarioId()
    if (aid === null || aid === undefined || aid === '') return null
    const idStr = String(aid)
    deps.setArmarioId(idStr)
    return idStr
  }

  const guardarEstadoArmario = (): void => {
    const id = resolveId()
    if (!id) return
    try {
      deps.saveDynLayout?.()
      deps.saveWaypoints?.()
      deps.saveDynView?.()

      const view = deps.getCurrentView()
      const dyn = deps.getDyn()
      const dynView = deps.getDynView()
      const panels = deps.getMatrixOpenPanels()
      const cabs = deps.getMatrixOpenCabs()

      const state: PersistedArmarioState = {
        currentView: view && view !== 'rack' ? view : 'dyn',
        matrixClosedBuffers: Array.from(deps.getMatrixClosedBuffers() || []),
        dynClosedBuffers: Array.from(deps.getDynClosedBuffers() || []),
        rackClosedBuffers: Array.from(deps.getRackClosedBuffers() || []),
        matrixOpenPanels: panels ? Array.from(panels) : [],
        matrixOpenCabs: cabs ? Array.from(cabs) : [],
        dynLayout: dyn?.layout || {},
        dynWaypoints: dyn?.waypoints || {},
        dynScale: dyn?.scale || 1,
        scroll: dynView ? { l: dynView.l, t: dynView.t } : { l: 0, t: 0 },
      }
      localStorage.setItem(STORAGE_KEY_ARMARIO + id, JSON.stringify(state))
    } catch (e) {
      console.warn('Error guardando estado UI del armario:', e)
    }
  }

  const restaurarEstadoArmario = (): void => {
    const id = resolveId()
    if (!id) return
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ARMARIO + id)
      if (!raw) return
      const state = JSON.parse(raw) as PersistedArmarioState | null
      if (!state) return

      if (Array.isArray(state.matrixClosedBuffers)) {
        deps.setMatrixClosedBuffers(new Set(state.matrixClosedBuffers))
      }
      if (Array.isArray(state.dynClosedBuffers)) {
        deps.setDynClosedBuffers(new Set(state.dynClosedBuffers))
      }
      if (Array.isArray(state.rackClosedBuffers)) {
        deps.setRackClosedBuffers(new Set(state.rackClosedBuffers))
      }
      const panels = deps.getMatrixOpenPanels()
      if (Array.isArray(state.matrixOpenPanels) && panels) {
        panels.clear()
        state.matrixOpenPanels.forEach((pid) => panels.add(pid))
      }
      const cabs = deps.getMatrixOpenCabs()
      if (Array.isArray(state.matrixOpenCabs) && cabs) {
        cabs.clear()
        state.matrixOpenCabs.forEach((cid) => cabs.add(cid))
      }
      const dyn = deps.getDyn()
      if (state.dynLayout && dyn && Object.keys(state.dynLayout).length > 0) {
        dyn.layout = Object.assign(dyn.layout || {}, state.dynLayout)
        dyn.hasSavedLayout = true
      }
      if (
        state.dynWaypoints &&
        dyn &&
        Object.keys(state.dynWaypoints).length > 0 &&
        Object.keys(dyn.waypoints || {}).length === 0
      ) {
        dyn.waypoints = Object.assign({}, state.dynWaypoints)
      }
      if (state.dynScale && dyn) {
        dyn.scale = state.dynScale
      }
      const dynView = deps.getDynView()
      if (
        state.scroll &&
        dynView &&
        ((state.scroll.l ?? 0) > 150 || (state.scroll.t ?? 0) > 150)
      ) {
        dynView.l = state.scroll.l ?? 0
        dynView.t = state.scroll.t ?? 0
        dynView.loaded = true
      }
      const targetView =
        !state.currentView || state.currentView === 'rack' ? 'dyn' : state.currentView
      if (deps.switchView && targetView !== deps.getCurrentView()) {
        const sw = deps.switchView
        setTimeout(() => sw(targetView), 40)
      }
    } catch (e) {
      console.warn('Error restaurando estado UI del armario:', e)
    }
  }

  window.addEventListener('mouseup', () => {
    setTimeout(guardarEstadoArmario, 120)
    setTimeout(() => deps.publicarLienzoSiCambio?.(), 200)
  })
  window.addEventListener('beforeunload', guardarEstadoArmario)

  return {
    guardarEstadoArmario,
    restaurarEstadoArmario,
  }
}
