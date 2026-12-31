/** Tipos del picker de aparato/splitter del Diagrama lógico (motor ↔ isla React). */

export interface DiagramaSplitterPickerCategoria {
  value: string
  label: string
}

export interface DiagramaSplitterPickerTipo {
  id: number | string
  label: string
}

export interface DiagramaSplitterPickerPayload {
  categoria: string
  etiqueta: string
  categorias: DiagramaSplitterPickerCategoria[]
  tipos: DiagramaSplitterPickerTipo[]
  /** Se invoca al cambiar la categoría del aparato. */
  onCategoriaChange: (categoria: string) => void
  /** Se invoca al confirmar con el tipo de aparato elegido. */
  onSubmit: (tipoId: string) => void
}

export interface DiagramaSplitterPickerBridge {
  openDiagramaSplitterPicker?: (payload: DiagramaSplitterPickerPayload) => void
  closeDiagramaSplitterPicker?: () => void
}
