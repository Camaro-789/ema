/** Tipos del modal de selección de vecinos de Caja/Manga (motor ↔ isla React). */

export interface VecinoItem {
  nodoId: number
  cableNombre: string
  categoria: string
  nombre: string
}

export interface VecinosModalPayload {
  titulo: string
  eyebrow: string
  vecinos: VecinoItem[]
  onAbrirVecino: (nodoId: number, categoria: string, nombre: string) => void
}

export interface VecinosModalBridge {
  openVecinosModal?: (payload: VecinosModalPayload) => void
  closeVecinosModal?: () => void
}
