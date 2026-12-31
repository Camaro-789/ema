/**
 * Pila coordinada de capas de ventana para Escape.
 *
 * Problema que resuelve: antes cada shell escuchaba Escape por su cuenta y, con
 * dos ventanas abiertas, una sola pulsación cerraba todas. Ahora solo responde
 * la capa superior registrada. Los overlays de Radix (ModalShell, Select,
 * DropdownMenu, DialogContent) gestionan su propio Escape y se detectan para no
 * cerrar la capa de abajo por accidente.
 */
import * as React from "react"
import { createShellStack } from "./shellStackCore"

/**
 * Overlay de Radix abierto por encima de los shells. Los shells llevan
 * `data-shell`; los DialogContent de Radix (ModalShell, diálogos de islas) no,
 * y además Radix marca `data-state="open"`.
 */
function hasRadixOverlay(): boolean {
  if (typeof document === "undefined") return false
  return Boolean(
    document.querySelector(
      '[role="dialog"][data-state="open"]:not([data-shell]), ' +
        '[role="alertdialog"][data-state="open"]:not([data-shell]), ' +
        "[data-radix-popper-content-wrapper], [role=\"listbox\"], [role=\"menu\"]"
    )
  )
}

export const shellStack = createShellStack({ hasUpperOverlay: hasRadixOverlay })

let listening = false

function onKeyDown(event: KeyboardEvent): void {
  shellStack.handleKeyDown(event)
}

function syncListener(): void {
  if (typeof window === "undefined") return
  if (shellStack.size() > 0 && !listening) {
    window.addEventListener("keydown", onKeyDown)
    listening = true
  } else if (shellStack.size() === 0 && listening) {
    window.removeEventListener("keydown", onKeyDown)
    listening = false
  }
}

/**
 * Registra la capa mientras `active` sea true. Un único listener global atiende
 * Escape y solo cierra la capa superior.
 */
export function useShellLayer(active: boolean, onClose: () => void, closeOnEscape = true): void {
  const onCloseRef = React.useRef(onClose)
  React.useEffect(() => {
    onCloseRef.current = onClose
  })
  React.useEffect(() => {
    if (!active) return
    const remove = shellStack.push({
      closeOnEscape,
      onClose: () => onCloseRef.current(),
    })
    syncListener()
    return () => {
      remove()
      syncListener()
    }
  }, [active, closeOnEscape])
}
