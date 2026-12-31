/**
 * Bus de eventos interno de la aplicación.
 *
 * Sustituye a `window.addEventListener/dispatchEvent` para los eventos
 * internos (`ftth:*`, `mapolt:*`). Los motores legacy reciben este mismo bus
 * a través del adaptador de ventana (`lib/legacy/windowFacade.ts`), por lo que
 * ningún evento interno necesita exponerse en el `window` real.
 */
export type AppEventListener = (event: Event) => void

const bus = new EventTarget()

export const appEvents = {
  addEventListener(
    name: string,
    listener: AppEventListener,
    options?: boolean | AddEventListenerOptions
  ): void {
    bus.addEventListener(name, listener, options)
  },

  removeEventListener(
    name: string,
    listener: AppEventListener,
    options?: boolean | EventListenerOptions
  ): void {
    bus.removeEventListener(name, listener, options)
  },

  dispatchEvent(event: Event): boolean {
    return bus.dispatchEvent(event)
  },

  emit(name: string, detail?: unknown): boolean {
    return bus.dispatchEvent(new CustomEvent(name, { detail }))
  },

  /** Suscripción tipada: devuelve la función para desuscribirse. */
  on<T = unknown>(name: string, handler: (detail: T, event: Event) => void): () => void {
    const listener: AppEventListener = (event) => {
      handler((event as CustomEvent<T>).detail, event)
    }
    bus.addEventListener(name, listener)
    return () => bus.removeEventListener(name, listener)
  },
}
