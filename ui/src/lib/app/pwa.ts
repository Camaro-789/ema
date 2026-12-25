/**
 * pwa.ts
 * Registra el service worker y muestra el banner de estado sin conexión.
 * Migrado desde `frontend/js/pwa.js` a TypeScript estricto.
 */

let pwaInstalado = false

function crearBanner(): void {
  if (document.getElementById('pwa-offline-banner')) return
  const banner = document.createElement('div')
  banner.id = 'pwa-offline-banner'
  banner.textContent =
    'Sin conexión · mostrando datos guardados. Los cambios de campo se sincronizarán al volver.'
  banner.style.cssText = [
    'position:fixed',
    'left:50%',
    'bottom:18px',
    'transform:translateX(-50%)',
    'z-index:270000',
    'max-width:min(92vw,560px)',
    'padding:8px 14px',
    'background:#0f172a',
    'color:#f8fafc',
    'border:1px solid #334155',
    'border-radius:6px',
    'font:600 12px Inter,Arial,sans-serif',
    'box-shadow:0 8px 24px rgba(0,0,0,.28)',
    'text-align:center',
  ].join(';')
  document.body.appendChild(banner)
}

function quitarBanner(): void {
  const banner = document.getElementById('pwa-offline-banner')
  if (banner) banner.remove()
}

function actualizarEstado(): void {
  if (navigator.onLine) {
    quitarBanner()
    window.dispatchEvent(new Event('mapolt:online'))
  } else {
    crearBanner()
    window.dispatchEvent(new Event('mapolt:offline'))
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
