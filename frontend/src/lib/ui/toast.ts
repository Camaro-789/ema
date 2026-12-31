/**
 * Toast global compartido por islas React y contratos legacy.
 * Mantiene el elemento #toast del shell sin crear un DOM paralelo.
 */
export type ToastTipo = "success" | "info" | "warning" | "error" | string | undefined

let toastTimer: ReturnType<typeof setTimeout> | null = null

export function showToast(mensaje: string, tipo: ToastTipo = "info"): void {
  if (typeof document === "undefined") return
  const toast = document.getElementById("toast")
  if (!toast) return
  toast.textContent = mensaje
  toast.classList.remove("toast-error", "toast-success", "toast-info")
  if (tipo === "error") toast.classList.add("toast-error")
  else if (tipo === "info" || tipo === "warning") toast.classList.add("toast-info")
  else toast.classList.add("toast-success")
  toast.classList.add("show")
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200)
}
