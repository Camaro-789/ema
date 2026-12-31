/** Tipos del picker de cable del Diagrama lógico (motor ↔ isla React). */

export type DiagramaCableModo = 'corte' | 'sangrado'

export interface DiagramaCableFibra {
  id: number | string
  nombre: string
  colorHex: string
}

export interface DiagramaCableCandidato {
  cableId: number
  nombre: string
  /** Extremo en mayúsculas (A/B) o cadena vacía si no declara. */
  extremo: string
  accion: 'asignar' | 'dividir'
  fibras: DiagramaCableFibra[]
}

export interface DiagramaCablePickerPayload {
  ladoTxt: 'ENTRADA' | 'SALIDA'
  candidatos: DiagramaCableCandidato[]
  mensajeVacio: string
  /** Anclar extremo del cable a la caja como entrada/salida. */
  onAsignar: (cableId: number, extremo: string) => void
  /** Sangrado continuo del cable completo. */
  onSangrar: (cableId: number) => void
  /** Corte o sangrado selectivo; devuelve false si la validación impide continuar. */
  onDividir: (
    cableId: number,
    modo: DiagramaCableModo,
    fibras: Array<number | string>
  ) => boolean
}

export interface DiagramaCablePickerBridge {
  openDiagramaCablePicker?: (payload: DiagramaCablePickerPayload) => void
  closeDiagramaCablePicker?: () => void
}
