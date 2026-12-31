/**
 * Lógica pura de la pila de capas de ventana (sin DOM ni React).
 * `shellStack.ts` la conecta al listener global de Escape y a `useShellLayer`.
 */
export interface EscapeKeyEvent {
  key: string
  defaultPrevented: boolean
  preventDefault: () => void
}

export interface ShellLayerOptions {
  /** Si es false, Escape no cierra esta capa (p. ej. `closeOnEscape={false}`). */
  closeOnEscape?: boolean
  onClose: () => void
}

export interface ShellStack {
  /** Registra una capa en la cima; devuelve la función que la retira. */
  push: (layer: ShellLayerOptions) => () => void
  /** Número de capas activas. */
  size: () => number
  /** Procesa un Escape; devuelve true si cerró la capa superior. */
  handleKeyDown: (event: EscapeKeyEvent) => boolean
}

export function createShellStack(
  options: { hasUpperOverlay?: () => boolean } = {}
): ShellStack {
  const hasUpperOverlay = options.hasUpperOverlay ?? (() => false)
  let layers: Array<{ closeOnEscape: boolean; onClose: () => void }> = []

  return {
    push(layer) {
      const entry = { closeOnEscape: layer.closeOnEscape ?? true, onClose: layer.onClose }
      layers.push(entry)
      return () => {
        layers = layers.filter((item) => item !== entry)
      }
    },
    size: () => layers.length,
    handleKeyDown(event) {
      if (event.key !== "Escape" || event.defaultPrevented) return false
      if (hasUpperOverlay()) return false
      const top = layers[layers.length - 1]
      if (!top || !top.closeOnEscape) return false
      event.preventDefault()
      top.onClose()
      return true
    },
  }
}
