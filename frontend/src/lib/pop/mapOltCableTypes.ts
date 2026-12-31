/** Tipos del formulario "Cable real de Map OLT" dentro de `#dynModal` (motor ↔ isla React). */

export interface MapOltCableOption {
  id: number
  nombre: string
  hilos: number
}

export interface MapOltCableModalPayload {
  cables: MapOltCableOption[]
}

export interface MapOltCableModalBridge {
  openMapOltCableModal?: (payload: MapOltCableModalPayload) => void
  closeMapOltCableModal?: () => void
}
