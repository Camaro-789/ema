/** Tipos del diálogo de propiedades de una conexión / fusión (motor ↔ isla React). */

export interface ConexionFusionPayload {
  extremoA: string
  extremoB: string
  tipo: string
  potencia: number | null
  senal: string
  origen: string
  ruta: string[]
  /** Se invoca al confirmar el corte de la fusión. */
  onCut: () => void
}

export interface ConexionFusionBridge {
  openConexionFusion?: (payload: ConexionFusionPayload) => void
}
