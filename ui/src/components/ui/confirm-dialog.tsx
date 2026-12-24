import * as React from "react"
import { AlertTriangle, HelpCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ModalShell } from "@/components/ui/modal-shell"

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

type DialogState =
  | { kind: "confirm"; options: ConfirmOptions }
  | { kind: "prompt"; options: PromptOptions }
  | null

const ConfirmDialog: React.FC<{
  options: ConfirmOptions
  onResolve: (value: boolean) => void
}> = ({ options, onResolve }) => (
  <ModalShell
    open
    onClose={() => onResolve(false)}
    eyebrow="Confirmación"
    title={options.title || "Confirmar acción"}
    icon={
      options.danger ? (
        <AlertTriangle className="w-4 h-4 text-red-500" />
      ) : (
        <HelpCircle className="w-4 h-4 text-sky-600" />
      )
    }
    widthClassName="w-[440px] max-w-[95vw]"
    footer={
      <>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onResolve(false)}
          className="h-8 rounded-none border-slate-300 px-4 text-xs font-semibold"
        >
          {options.cancelLabel || "Cancelar"}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => onResolve(true)}
          className={`h-8 rounded-none px-4 text-xs font-bold text-white ${
            options.danger ? "bg-red-600 hover:bg-red-700" : "bg-[#0f172a] hover:bg-slate-800"
          }`}
        >
          {options.confirmLabel || "Confirmar"}
        </Button>
      </>
    }
  >
    <div className="p-4 text-xs leading-relaxed text-slate-700">{options.message}</div>
  </ModalShell>
)

const PromptDialog: React.FC<{
  options: PromptOptions
  onResolve: (value: string | null) => void
}> = ({ options, onResolve }) => {
  const [value, setValue] = React.useState(options.initialValue || "")
  return (
    <ModalShell
      open
      onClose={() => onResolve(null)}
      eyebrow="Captura"
      title={options.title || "Ingresa un valor"}
      icon={<HelpCircle className="w-4 h-4 text-sky-600" />}
      widthClassName="w-[440px] max-w-[95vw]"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onResolve(null)}
            className="h-8 rounded-none border-slate-300 px-4 text-xs font-semibold"
          >
            {options.cancelLabel || "Cancelar"}
          </Button>
          <Button
            type="submit"
            form="prompt-dialog-form"
            size="sm"
            disabled={!value.trim()}
            className="h-8 rounded-none bg-[#0f172a] px-4 text-xs font-bold text-white hover:bg-slate-800"
          >
            {options.confirmLabel || "Aceptar"}
          </Button>
        </>
      }
    >
      <form
        id="prompt-dialog-form"
        className="space-y-2 p-4 text-xs"
        onSubmit={(event) => {
          event.preventDefault()
          if (value.trim()) onResolve(value)
        }}
      >
        {options.label && <label className="block font-semibold text-slate-700">{options.label}</label>}
        <Input
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={options.placeholder}
          className="h-8 rounded-none border-slate-300 text-xs"
        />
      </form>
    </ModalShell>
  )
}

export function useDialogs() {
  const [state, setState] = React.useState<DialogState>(null)
  const resolverRef = React.useRef<((value: unknown) => void) | null>(null)

  const resolve = React.useCallback((value: unknown) => {
    const resolver = resolverRef.current
    resolverRef.current = null
    setState(null)
    resolver?.(value)
  }, [])

  const askConfirm = React.useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolver) => {
        resolverRef.current = (value) => resolver(Boolean(value))
        setState({ kind: "confirm", options })
      }),
    []
  )

  const askPrompt = React.useCallback(
    (options: PromptOptions) =>
      new Promise<string | null>((resolver) => {
        resolverRef.current = (value) => resolver(typeof value === "string" ? value : null)
        setState({ kind: "prompt", options })
      }),
    []
  )

  let dialogs: React.ReactNode = null
  if (state?.kind === "confirm") {
    dialogs = <ConfirmDialog options={state.options} onResolve={(v) => resolve(v)} />
  } else if (state?.kind === "prompt") {
    dialogs = <PromptDialog options={state.options} onResolve={(v) => resolve(v)} />
  }

  return { askConfirm, askPrompt, dialogs }
}
