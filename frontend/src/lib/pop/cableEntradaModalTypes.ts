/** Tipos del formulario "Nuevo cable de entrada" del POP (motor ↔ isla React). */

export interface CableEntradaGabinetesItem {
  id: string
  nombre: string
  selected: boolean
}

export interface CableEntradaModalPayload {
  nombreInicial: string
  gabinetes: CableEntradaGabinetesItem[]
}

export interface CableEntradaModalBridge {
  openCableEntradaModal?: (payload: CableEntradaModalPayload) => void
  closeCableEntradaModal?: () => void
}
