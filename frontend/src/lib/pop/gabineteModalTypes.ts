/** Tipos del formulario de alta/edición de gabinete del POP (motor ↔ isla React). */

export interface GabineteModalPayload {
  titulo: string
  nombreInicial: string
}

export interface GabineteModalBridge {
  openGabineteModal?: (payload: GabineteModalPayload) => void
  closeGabineteModal?: () => void
}
