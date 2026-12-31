/** Tipos del picker de equipo de Caja/Manga (motor ↔ isla React). */

export type EquipoPickerCategoria = 'olt' | 'odf' | 'switches' | 'splitter'

export interface EquipoPickerOption {
  id: number
  categoria: EquipoPickerCategoria
  label: string
}

export interface EquipoPickerPayload {
  options: EquipoPickerOption[]
  emptyMessage: string
  /** Se invoca al confirmar con el tipo elegido. */
  onSubmit: (option: EquipoPickerOption) => void
}

export interface EquipoPickerBridge {
  openEquipoPicker?: (payload: EquipoPickerPayload) => void
}
