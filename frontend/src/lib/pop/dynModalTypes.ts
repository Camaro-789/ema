/** Tipos del contenedor `#dynModal` del POP (motor ↔ isla React). */

export interface DynModalPayload {
  /** Título derivado del contenido por el motor; la isla lo muestra en ModalShell. */
  title: string
  /** Nodos ya construidos por el motor (se montan tal cual dentro de la isla). */
  nodes: Node[]
}

export interface DynModalBridge {
  openDynModal?: (payload: DynModalPayload) => void
  closeDynModal?: () => void
}
