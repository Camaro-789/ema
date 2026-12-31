import type * as React from "react"
import { dialogs, type ConfirmOptions, type PromptOptions } from "./dialogs"

export type { ConfirmOptions, PromptOptions }

export function useDialogs() {
  return {
    askConfirm: dialogs.confirm,
    askPrompt: dialogs.prompt,
    dialogs: null as React.ReactNode,
  }
}
