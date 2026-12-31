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

export type DialogState =
  | { kind: "confirm"; options: ConfirmOptions }
  | { kind: "prompt"; options: PromptOptions }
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

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): DialogState {
  return currentState
}

export const dialogs = {
  confirm: openConfirm,
  prompt: openPrompt,
  resolve: settle,
  subscribe,
  getSnapshot,
}
