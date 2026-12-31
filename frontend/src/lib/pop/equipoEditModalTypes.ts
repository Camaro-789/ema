/** Tipos del formulario de edición de equipos del POP (motor ↔ isla React). */

export interface EquipoEditPort {
  key: string
  port: string
  /** Etiqueta visible del tipo de puerto ("PON · acceso" / "SFP · enlace"). */
  label: string
  tx: string
}

export interface EquipoEditSplitter {
  clase: string
  ratio: string
  loss: string
  nota: string
}

export interface EquipoEditModalPayload {
  eqNombre: string
  eqTipo: string
  eqEstado: string
  isOlt: boolean
  isSplitter: boolean
  hasPortsTab: boolean
  splitter: EquipoEditSplitter | null
  ports: EquipoEditPort[]
}

export interface EquipoEditModalBridge {
  openEquipoEditModal?: (payload: EquipoEditModalPayload) => void
  closeEquipoEditModal?: () => void
}
