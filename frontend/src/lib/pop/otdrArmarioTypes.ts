/** Tipos del localizador OTDR del Armario / POP (compartidos motor ↔ isla React). */

export interface PopOtdrCable {
  id: number
  nombre: string
  hilos: number
  tipo_nombre: string
}

export interface PopOtdrPayload {
  armarioId: number | string
  dir: "left" | "right"
  cables: PopOtdrCable[]
  initialCableId: number | null
  /** Se invoca al confirmar con un cable y una distancia válidos. */
  onSubmit: (cableId: number, distancia: number) => void
}
