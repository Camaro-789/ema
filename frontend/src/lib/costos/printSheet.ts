/**
 * Helper limpio de impresión A4/PDF usando el propio DOM React (`window.print()`)
 * y reglas `@media print` / `@page`, sin cadenas HTML ni escritura imperativa.
 */
export function imprimirHojaReact(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const body = document.body
  body.classList.add('ftth-print-active')
  const cleanup = () => {
    body.classList.remove('ftth-print-active')
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  window.setTimeout(() => {
    window.print()
  }, 60)
}
