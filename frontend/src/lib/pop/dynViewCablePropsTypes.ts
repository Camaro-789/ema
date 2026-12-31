/** Tipos del formulario de propiedades de cable de la vista dinámica (motor ↔ isla React). */

export interface DynViewCablePropsModalPayload {
  nombre: string
  tags: string
}

export interface DynViewCablePropsModalBridge {
  openDynViewCablePropsModal?: (payload: DynViewCablePropsModalPayload) => void
  closeDynViewCablePropsModal?: () => void
}
