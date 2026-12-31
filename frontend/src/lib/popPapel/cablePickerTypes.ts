/** Tipos del picker de cable de Caja/Manga (motor ↔ isla React). */

export interface CablePickerOption {
  id: number
  label: string
}

export interface CablePickerPayload {
  lado: string
  options: CablePickerOption[]
  emptyMessage: string
  /** Se invoca al confirmar con el id del cable elegido. */
  onSubmit: (cableId: number) => void
}

export interface CablePickerBridge {
  openCablePicker?: (payload: CablePickerPayload) => void
}
