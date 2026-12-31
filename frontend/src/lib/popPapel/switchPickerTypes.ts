/** Tipos del picker de switch de Caja/Manga (motor ↔ isla React). */

export interface SwitchPickerOption {
  id: number
  label: string
}

export interface SwitchPickerPayload {
  options: SwitchPickerOption[]
  /** Se invoca al confirmar con el id del modelo elegido (0 = switch estándar 1x8). */
  onSubmit: (tipoId: number) => void
}

export interface SwitchPickerBridge {
  openSwitchPicker?: (payload: SwitchPickerPayload) => void
}
