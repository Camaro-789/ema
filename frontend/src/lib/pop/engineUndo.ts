/**
 * engineUndo.ts
 * Sistema de Deshacer/Rehacer (Undo/Redo) y atajos de teclado globales (Esc, Ctrl+Z, Ctrl+Y)
 * para el motor nativo de Armario (POP v25).
 * Migrado desde `frontend/js/pop/v25-nativo-engine.js` a TypeScript estricto.
 */

export interface DynUndoSnapshot {
  connections: unknown[]
  traces: unknown[]
  connSeq: number
  traceSeq: number
  originTx: Record<string, unknown>
  waypoints: Record<string, unknown>
}

export interface DynUndoControllerDeps {
  getState: () => DynUndoSnapshot
  applyState: (snap: DynUndoSnapshot) => void
  getById: (id: string) => HTMLElement | null
  toast: (msg: string, kind?: string) => void
  updateUI: () => void
  triggerAutoSave?: () => void
  closeDynModal: () => void
  closeModal: () => void
  hideOzDynNodeMenu: () => void
  hideLineMenu: () => void
  hideCableConnMenu: () => void
  isCutMode: () => boolean
  toggleDynCutMode: () => void
  hasSession: () => boolean
  cancelSession: () => void
  closeArmarioProps?: () => void
}

export interface DynUndoController {
  captureDynSnapshot: () => DynUndoSnapshot
  pushUndoState: () => void
  dynUndo: () => void
  dynRedo: () => void
  applyDynSnapshot: (snap: DynUndoSnapshot) => void
  updateUndoRedoBtns: () => void
}

function clonarSnapshot(snap: DynUndoSnapshot): DynUndoSnapshot {
  return {
    connections: JSON.parse(JSON.stringify(snap.connections || [])) as unknown[],
    traces: JSON.parse(JSON.stringify(snap.traces || [])) as unknown[],
    connSeq: snap.connSeq || 0,
    traceSeq: snap.traceSeq || 0,
    originTx: JSON.parse(JSON.stringify(snap.originTx || {})) as Record<string, unknown>,
    waypoints: JSON.parse(JSON.stringify(snap.waypoints || {})) as Record<string, unknown>,
  }
}

export function createDynUndoController(deps: DynUndoControllerDeps): DynUndoController {
  const dynUndoStack: DynUndoSnapshot[] = []
  const dynRedoStack: DynUndoSnapshot[] = []

  function captureDynSnapshot(): DynUndoSnapshot {
    return clonarSnapshot(deps.getState())
  }

  function updateUndoRedoBtns(): void {
    const btnU = deps.getById('btnDynUndo') as HTMLButtonElement | null
    const btnR = deps.getById('btnDynRedo') as HTMLButtonElement | null
    if (btnU) {
      btnU.disabled = dynUndoStack.length === 0
      btnU.style.opacity = dynUndoStack.length === 0 ? '0.45' : '1'
      btnU.style.cursor = dynUndoStack.length === 0 ? 'not-allowed' : 'pointer'
    }
    if (btnR) {
      btnR.disabled = dynRedoStack.length === 0
      btnR.style.opacity = dynRedoStack.length === 0 ? '0.45' : '1'
      btnR.style.cursor = dynRedoStack.length === 0 ? 'not-allowed' : 'pointer'
    }
  }

  function applyDynSnapshot(snap: DynUndoSnapshot): void {
    deps.applyState(clonarSnapshot(snap))
    deps.updateUI()
    updateUndoRedoBtns()
    deps.triggerAutoSave?.()
  }

  function pushUndoState(): void {
    dynUndoStack.push(captureDynSnapshot())
    if (dynUndoStack.length > 50) dynUndoStack.shift()
    dynRedoStack.length = 0
    updateUndoRedoBtns()
  }

  function dynUndo(): void {
    if (!dynUndoStack.length) {
      deps.toast('No hay acciones para deshacer.', 'err')
      return
    }
    dynRedoStack.push(captureDynSnapshot())
    const prev = dynUndoStack.pop()
    if (prev) applyDynSnapshot(prev)
    deps.toast('↶ Acción deshecha.')
  }

  function dynRedo(): void {
    if (!dynRedoStack.length) {
      deps.toast('No hay acciones para rehacer.', 'err')
      return
    }
    dynUndoStack.push(captureDynSnapshot())
    const next = dynRedoStack.pop()
    if (next) applyDynSnapshot(next)
    deps.toast('↷ Acción rehecha.')
  }

  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      let handled = false
      const dynModal = deps.getById('dynModal')
      if (dynModal && !dynModal.classList.contains('hidden')) {
        deps.closeDynModal()
        handled = true
      }
      const eqModal = deps.getById('equipmentModal')
      if (eqModal && !eqModal.classList.contains('hidden')) {
        deps.closeModal()
        handled = true
      }
      const propOverlay = deps.getById('popPropArmarioOverlay')
      if (propOverlay && !propOverlay.classList.contains('hidden')) {
        if (deps.closeArmarioProps) deps.closeArmarioProps()
        else propOverlay.classList.add('hidden')
        handled = true
      }
      if (deps.getById('fsi-history-modal-root')) {
        document.getElementById('fsi-history-modal-root')?.remove()
        handled = true
      }
      if (deps.getById('pop-port-edit-modal-wrap')) {
        document.getElementById('pop-port-edit-modal-wrap')?.remove()
        handled = true
      }
      if (document.getElementById('ozDynNodeMenu')) {
        deps.hideOzDynNodeMenu()
        handled = true
      }
      const lineMenu = document.getElementById('lineMenu')
      if (lineMenu && !lineMenu.classList.contains('hidden')) {
        deps.hideLineMenu()
        handled = true
      }
      if (document.getElementById('cableConnMenu')) {
        deps.hideCableConnMenu()
        handled = true
      }
      if (deps.isCutMode()) {
        deps.toggleDynCutMode()
        handled = true
      }
      if (deps.hasSession()) {
        deps.cancelSession()
        handled = true
      }
      if (handled) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
    }

    const target = e.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return

    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault()
        if (e.shiftKey) dynRedo()
        else dynUndo()
      } else if (e.key === 'y' || e.key === 'Y') {
        e.preventDefault()
        dynRedo()
      }
    }
  })

  return {
    captureDynSnapshot,
    pushUndoState,
    dynUndo,
    dynRedo,
    applyDynSnapshot,
    updateUndoRedoBtns,
  }
}
