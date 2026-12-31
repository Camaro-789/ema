/** Tipos del localizador OTDR del Diagrama lógico (compartidos motor ↔ isla React). */

export interface DiagramaOtdrCable {
  id: number
  nombre: string
  lado: string
}

export interface DiagramaOtdrPayload {
  nodoId: number | string
  dir: "left" | "right"
  cables: DiagramaOtdrCable[]
  initialCableId: number | null
  /** Se invoca al confirmar con un cable y una distancia válidos. */
  onSubmit: (cableId: number, distancia: number) => void
}

export interface DiagramaOtdrBridge {
  openDiagramaOtdr?: (payload: DiagramaOtdrPayload) => void
}
