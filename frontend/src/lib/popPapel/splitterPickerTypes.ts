/** Tipos del picker de splitter de Caja/Manga (motor ↔ isla React). */

export interface SplitterPickerOption {
  id: number
  label: string
}

export interface SplitterPickerGroup {
  label: string
  options: SplitterPickerOption[]
}

export interface SplitterPickerPayload {
  grupos: SplitterPickerGroup[]
  /** Se invoca al confirmar con el tipo de splitter elegido. */
  onSubmit: (tipoId: number) => void
}

export interface SplitterPickerBridge {
  openSplitterPicker?: (payload: SplitterPickerPayload) => void
}
