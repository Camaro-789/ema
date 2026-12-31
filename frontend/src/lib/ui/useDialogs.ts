import type * as React from "react"
import {
  dialogs,
  type ConfirmOptions,
  type ContentModalOptions,
  type PromptOptions,
  type SelectOptions,
  type SelectOption,
} from "./dialogs"

export type {
  ConfirmOptions,
  ContentModalOptions,
  PromptOptions,
  SelectOptions,
  SelectOption,
}

export function useDialogs() {
  return {
    askConfirm: dialogs.confirm,
    askPrompt: dialogs.prompt,
    askSelect: dialogs.select,
    dialogs: null as React.ReactNode,
  }
}
