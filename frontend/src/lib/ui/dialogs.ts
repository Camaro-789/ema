import type * as React from "react"

export interface ConfirmOptions {
  title?: string
  message: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

export interface PromptOptions {
  title?: string
  label?: string
  initialValue?: string
  placeholder?: string
  confirmLabel?: string
  cancelLabel?: string
}

export interface SelectOption {
  value: string
  label: string
}

export interface SelectOptions {
  title?: string
  label?: string
  message?: React.ReactNode
  options: SelectOption[]
  initialValue?: string
  /** Texto de ayuda que depende de la opción elegida. */
  note?: (value: string) => string
  confirmLabel?: string
  cancelLabel?: string
  /** Estilo destructivo para el botón de confirmar. */
  danger?: boolean
}

/**
 * Modal con contenido imperativo (nodo DOM que arma un motor congelado).
 * El shell (cabecera, foco, Escape, z-index) lo pone React; el cuerpo lo sigue
 * construyendo el motor hasta que su contenido se migre a JSX.
 */
export interface ContentModalOptions {
  eyebrow?: string
  title: string
  /** Nodo o fragmento DOM que se inserta dentro del cuerpo del modal. */
  content: object
  widthClassName?: string
  onClose?: () => void
}

export type DialogState =
  | { kind: "confirm"; options: ConfirmOptions }
  | { kind: "prompt"; options: PromptOptions }
  | { kind: "select"; options: SelectOptions }
  | { kind: "content"; options: ContentModalOptions }
  | null

let currentState: DialogState = null
let resolver: ((value: boolean | string | null) => void) | null = null
const listeners = new Set<() => void>()

function emit(): void {
  listeners.forEach((listener) => listener())
}

function settle(value: boolean | string | null): void {
  const prevResolver = resolver
  resolver = null
  currentState = null
  emit()
  prevResolver?.(value)
}

function cancelPrevious(): void {
  if (!resolver || !currentState) return
  const fallback = currentState.kind === "confirm" ? false : null
  const prevResolver = resolver
  resolver = null
  currentState = null
  prevResolver(fallback)
}

function openConfirm(options: ConfirmOptions | string): Promise<boolean> {
  const normalized: ConfirmOptions = typeof options === "string" ? { message: options } : options
  cancelPrevious()
  return new Promise<boolean>((res) => {
    resolver = (value) => res(Boolean(value))
    currentState = { kind: "confirm", options: normalized }
    emit()
  })
}

function openPrompt(options: PromptOptions | string, initialValue?: string): Promise<string | null> {
  const normalized: PromptOptions =
    typeof options === "string" ? { label: options, initialValue } : options
  cancelPrevious()
  return new Promise<string | null>((res) => {
    resolver = (value) => res(typeof value === "string" ? value : null)
    currentState = { kind: "prompt", options: normalized }
    emit()
  })
}

function openSelect(options: SelectOptions): Promise<string | null> {
  cancelPrevious()
  return new Promise<string | null>((res) => {
    resolver = (value) => res(typeof value === "string" ? value : null)
    currentState = { kind: "select", options }
    emit()
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): DialogState {
  return currentState
}

function openContentModal(options: ContentModalOptions): Promise<void> {
  cancelPrevious()
  return new Promise<void>((res) => {
    resolver = () => res()
    currentState = { kind: "content", options }
    emit()
  })
}

/** Cierra el diálogo activo (confirm/prompt/select/content) si lo hay. */
function closeCurrent(options?: { callOnClose?: boolean }): void {
  const actual = currentState
  const prevResolver = resolver
  if (options?.callOnClose && actual?.kind === "content") {
    try {
      actual.options.onClose?.()
    } catch {
      // el callback del motor no debe impedir el cierre
    }
  }
  if (!prevResolver) return
  settle(null)
}

export const dialogs = {
  confirm: openConfirm,
  prompt: openPrompt,
  select: openSelect,
  content: openContentModal,
  close: closeCurrent,
  resolve: settle,
  subscribe,
  getSnapshot,
}
