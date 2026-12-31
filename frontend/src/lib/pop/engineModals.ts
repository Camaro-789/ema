/**
 * engineModals.ts
 * Controladores de modales dinámicos (#dynModal, confirm/select) y tooltips (.oz-dyn-tooltip)
 * para el motor nativo de Armario (POP v25).
 */
import { dialogs } from '@/lib/ui/dialogs'
import { makeModalsDraggable, type EngineChild } from './engineDom'

/**
 * Convierte contenido del motor (nodos/textos con formato) al texto plano que
 * muestran los diálogos React de la aplicación. Los `<br>` se vuelven saltos de
 * línea; el resto conserva su texto.
 */
function engineChildToText(child: EngineChild): string {
  if (child == null || typeof child === 'boolean') return ''
  if (typeof child === 'string' || typeof child === 'number') return String(child)
  if (Array.isArray(child)) return child.map(engineChildToText).join('')
  if (typeof Node !== 'undefined' && child instanceof Node) {
    if (typeof HTMLElement !== 'undefined' && child instanceof HTMLElement && child.tagName === 'BR') {
      return '\n'
    }
    return child.textContent ?? ''
  }
  return ''
}

export interface SelectOptionItem {
  v: string | number
  t: string
}

export interface DynModalController {
  closeDynModal: () => void
  openDynModal: (content: EngineChild) => HTMLDivElement
  askConfirm: (title: string, content: EngineChild, okLabel: string, cb: () => void) => void
  askSelect: (
    title: string,
    label: string,
    opts: SelectOptionItem[],
    noteFn: ((val: string) => unknown) | null | undefined,
    okLabel: string,
    cb: (val: string) => void
  ) => void
}

export function createDynModalController(
  getById: (id: string) => HTMLElement | null
): DynModalController {
  function closeDynModal(): void {
    const m = getById('dynModal')
    if (m) m.remove()
  }

  function openDynModal(content: EngineChild): HTMLDivElement {
    closeDynModal()
    const m = document.createElement('div')
    m.id = 'dynModal'
    m.className = 'ov'
    m.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:510000 !important;display:flex;align-items:center;justify-content:center;'
    const nodos = Array.isArray(content) ? content : [content]
    m.replaceChildren(
      ...nodos
        .filter((n): n is Node | string | number => n != null && n !== false && !Array.isArray(n))
        .map((n) => (n instanceof Node ? n : document.createTextNode(String(n))))
    )
    const parent = document.getElementById('popModalV25Native') || document.body
    parent.appendChild(m)
    makeModalsDraggable()
    let mDown = false
    const openTime = Date.now()
    m.addEventListener('mousedown', (e) => {
      mDown = e.target === m
    })
    m.addEventListener('click', (e) => {
      if (Date.now() - openTime < 350) return
      if (e.target === m && mDown) closeDynModal()
      mDown = false
    })
    return m
  }

  // Confirmaciones y selects del POP salen por el host React de diálogos
  // (ModalShell + shadcn Select), igual que el resto de la aplicación. El
  // `#dynModal` queda solo para formularios complejos que arma el motor.
  function askConfirm(title: string, content: EngineChild, okLabel: string, cb: () => void): void {
    void dialogs
      .confirm({
        title,
        message: engineChildToText(content),
        confirmLabel: okLabel,
        cancelLabel: 'Cancelar',
        danger: true,
      })
      .then((ok) => {
        if (ok) cb()
      })
  }

  function askSelect(
    title: string,
    label: string,
    opts: SelectOptionItem[],
    noteFn: ((val: string) => unknown) | null | undefined,
    okLabel: string,
    cb: (val: string) => void
  ): void {
    void dialogs
      .select({
        title,
        label,
        options: opts.map((o) => ({ value: String(o.v), label: o.t })),
        note: noteFn ? (val) => String(noteFn(val) ?? '') : undefined,
        confirmLabel: okLabel,
        cancelLabel: 'Cancelar',
      })
      .then((val) => {
        if (val != null) cb(val)
      })
  }

  return { closeDynModal, openDynModal, askConfirm, askSelect }
}

export type OzTipBuilder = () => EngineChild

export interface OzDynTipController {
  tipOf: WeakMap<Element, OzTipBuilder>
  setOzTip: <T extends Element>(el: T, builder: OzTipBuilder | null | undefined) => T
  showOzDynTip: (e: MouseEvent, content: OzTipBuilder | EngineChild) => void
  hideOzDynTip: () => void
}

export function createOzDynTipController(isBlocked: () => boolean): OzDynTipController {
  const tipOf = new WeakMap<Element, OzTipBuilder>()
  let tipEl: HTMLDivElement | null = null

  function setOzTip<T extends Element>(el: T, builder: OzTipBuilder | null | undefined): T {
    if (el && builder) {
      el.setAttribute('data-oz-tip', '1')
      tipOf.set(el, builder)
    }
    return el
  }

  function showOzDynTip(e: MouseEvent, content: OzTipBuilder | EngineChild): void {
    if (!content || isBlocked()) return
    const resolved = typeof content === 'function' ? content() : content
    if (!resolved) return
    if (!tipEl || !document.body.contains(tipEl)) {
      tipEl = document.createElement('div')
      tipEl.className = 'oz-dyn-tooltip'
      document.body.appendChild(tipEl)
    }
    const nodos = Array.isArray(resolved) ? resolved : [resolved]
    tipEl.replaceChildren(
      ...nodos
        .filter((n): n is Node | string | number => n != null && n !== false && !Array.isArray(n))
        .map((n) => (n instanceof Node ? n : document.createTextNode(String(n))))
    )
    tipEl.classList.add('visible')
    const r = tipEl.getBoundingClientRect()
    let x = e.clientX + 12
    let y = e.clientY + 12
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - 10
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - 10
    tipEl.style.left = `${Math.max(6, x)}px`
    tipEl.style.top = `${Math.max(6, y)}px`
  }

  function hideOzDynTip(): void {
    if (tipEl) tipEl.classList.remove('visible')
  }

  return { tipOf, setOzTip, showOzDynTip, hideOzDynTip }
}
