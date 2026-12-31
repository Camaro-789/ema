/**
 * pwa.ts
 * Registra el service worker y notifica el estado de conexión por appEvents.
 * El aviso visual de "sin conexión" es la isla React `PwaOfflineBannerIsland`.
 */

import { appEvents } from "@/lib/events/appEvents"

let pwaInstalado = false

function actualizarEstado(): void {
  if (navigator.onLine) {
    appEvents.emit('mapolt:online')
  } else {
    appEvents.emit('mapolt:offline')
  }
}

export function instalarPwa(): void {
  if (pwaInstalado) return
  pwaInstalado = true

  window.addEventListener('online', actualizarEstado)
  window.addEventListener('offline', actualizarEstado)

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* Sin service worker la app sigue funcionando en línea. */
      })
    })
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', actualizarEstado)
  } else {
    actualizarEstado()
  }
}
