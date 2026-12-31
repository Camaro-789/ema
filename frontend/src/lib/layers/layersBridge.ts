/**
 * Puente interno de la isla de capas (reemplaza a los antiguos contratos
 * globales de capas). La isla registra su API al montar y los motores legacy
 * la consumen a través del facade de ventana interno.
 */
export interface LayersPayload {
  carpetas: readonly unknown[]
  sinAsignar: readonly unknown[]
}

export interface LayersApi {
  open: () => void
  close: () => void
  toggle: () => void
  isOpen: () => boolean
  loadCarpetas: () => Promise<LayersPayload>
  getPayload: () => LayersPayload
  applyMapFilter: () => boolean
}

const EMPTY_PAYLOAD: LayersPayload = Object.freeze({ carpetas: [], sinAsignar: [] })

let current: LayersApi | null = null

export function registerLayersApi(api: LayersApi | null): void {
  current = api
}

export const layersBridge = {
  init: () => {
    void current?.loadCarpetas?.()
  },
  loadCarpetas: (): Promise<LayersPayload> => current?.loadCarpetas?.() ?? Promise.resolve(EMPTY_PAYLOAD),
  getPayload: (): LayersPayload => current?.getPayload?.() ?? EMPTY_PAYLOAD,
  updateMapFilter: (): boolean => current?.applyMapFilter?.() ?? false,
  togglePanel: (): void => current?.toggle?.(),
  toggle: (): void => current?.toggle?.(),
  applyMapFilter: (): boolean => current?.applyMapFilter?.() ?? false,
  open: (): void => current?.open?.(),
  close: (): void => current?.close?.(),
  isOpen: (): boolean => current?.isOpen?.() ?? false,
}
