import * as React from "react"
import {
  IconWarning as AlertTriangle,
  IconHelp as HelpCircle,
  IconInfo as Info,
  IconListChecks as ListChecks,
} from "@/lib/ui/icons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ModalShell } from "@/components/ui/modal-shell"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  dialogs,
  type ConfirmOptions,
  type ContentModalOptions,
  type PromptOptions,
  type SelectOptions,
} from "@/lib/ui/dialogs"
import { Z_CLASS } from "@/lib/ui/zLayers"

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
    contentClassName={Z_CLASS.confirm}
    overlayClassName={Z_CLASS.confirmOverlay}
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
      contentClassName={Z_CLASS.confirm}
      overlayClassName={Z_CLASS.confirmOverlay}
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

const SelectDialog: React.FC<{
  options: SelectOptions
  onResolve: (value: string | null) => void
}> = ({ options, onResolve }) => {
  const [value, setValue] = React.useState(
    options.initialValue ?? options.options[0]?.value ?? ""
  )
  const note = options.note ? options.note(value) : ""
  return (
    <ModalShell
      open
      onClose={() => onResolve(null)}
      eyebrow="Selección"
      title={options.title || "Selecciona una opción"}
      icon={<ListChecks className="w-4 h-4 text-sky-600" />}
      widthClassName="w-[460px] max-w-[95vw]"
      contentClassName={Z_CLASS.confirm}
      overlayClassName={Z_CLASS.confirmOverlay}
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
            form="select-dialog-form"
            size="sm"
            disabled={!value}
            className={`h-8 rounded-none px-4 text-xs font-bold text-white ${
              options.danger ? "bg-red-600 hover:bg-red-700" : "bg-[#0f172a] hover:bg-slate-800"
            }`}
          >
            {options.confirmLabel || "Aceptar"}
          </Button>
        </>
      }
    >
      <form
        id="select-dialog-form"
        className="space-y-2 p-4 text-xs"
        onSubmit={(event) => {
          event.preventDefault()
          if (value) onResolve(value)
        }}
      >
        {options.message && (
          <p className="leading-relaxed text-slate-700">{options.message}</p>
        )}
        {options.label && (
          <label className="block font-semibold text-slate-700">{options.label}</label>
        )}
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger className="h-9 w-full rounded-none border-slate-300 text-xs">
            <SelectValue placeholder="Selecciona una opción" />
          </SelectTrigger>
          <SelectContent className={Z_CLASS.confirmPopover}>
            {options.options.map((option) => (
              <SelectItem key={option.value} value={option.value} className="text-xs">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {options.note && (
          <div className="min-h-[30px] text-[11px] leading-relaxed text-slate-600">{note}</div>
        )}
      </form>
    </ModalShell>
  )
}

/**
 * Modal con contenido imperativo: el shell es React (ModalShell) y el cuerpo
 * es un nodo/fragmento DOM que arma un motor todavía no migrado (Caja/Manga).
 */
const ContentDialog: React.FC<{
  options: ContentModalOptions
  onClose: () => void
}> = ({ options, onClose }) => {
  const bodyRef = React.useRef<HTMLDivElement | null>(null)
  React.useEffect(() => {
    const host = bodyRef.current
    if (!host) return
    host.replaceChildren(options.content as Node)
    return () => {
      host.replaceChildren()
    }
  }, [options])
  return (
    <ModalShell
      open
      onClose={onClose}
      eyebrow={options.eyebrow}
      title={options.title}
      icon={<Info className="w-4 h-4 text-sky-600" />}
      widthClassName={options.widthClassName ?? "w-[540px] max-w-[95vw]"}
      contentClassName={Z_CLASS.confirm}
      overlayClassName={Z_CLASS.confirmOverlay}
      footer={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="h-8 rounded-none border-slate-300 px-4 text-xs font-semibold"
        >
          Cerrar
        </Button>
      }
    >
      <div
        ref={bodyRef}
        className="flex-1 min-h-0 overflow-y-auto bg-white p-3.5 text-[11.5px] text-slate-800"
      />
    </ModalShell>
  )
}

export const GlobalDialogHost: React.FC = () => {
  const state = React.useSyncExternalStore(
    dialogs.subscribe,
    dialogs.getSnapshot,
    dialogs.getSnapshot
  )

  if (state?.kind === "confirm") {
    return <ConfirmDialog options={state.options} onResolve={(v) => dialogs.resolve(v)} />
  }
  if (state?.kind === "prompt") {
    return <PromptDialog options={state.options} onResolve={(v) => dialogs.resolve(v)} />
  }
  if (state?.kind === "select") {
    return <SelectDialog options={state.options} onResolve={(v) => dialogs.resolve(v)} />
  }
  if (state?.kind === "content") {
    return (
      <ContentDialog
        options={state.options}
        onClose={() => dialogs.close({ callOnClose: true })}
      />
    )
  }
  return null
}

export { ConfirmDialog, PromptDialog, SelectDialog, ContentDialog }
