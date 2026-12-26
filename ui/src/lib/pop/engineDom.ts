/**
 * engineDom.ts
 * Helpers DOM/SVG puros compartidos por el motor nativo de Armario (POP v25).
 */

export type EngineChild = Node | string | number | boolean | null | undefined | EngineChild[]

export interface EngineDomProps {
  class?: string
  style?: string
  text?: string | number
  attrs?: Record<string, string | number | boolean | null | undefined>
  [key: string]: unknown
}

export const SVG_NS = 'http://www.w3.org/2000/svg'

export function domEl(
  tag: string,
  props?: EngineDomProps | null,
  ...hijos: EngineChild[]
): HTMLElement {
  const el = document.createElement(tag)
  if (props) {
    for (const k of Object.keys(props)) {
      const v = props[k]
      if (v == null || v === false) continue
      if (k === 'class') {
        el.className = String(v)
      } else if (k === 'style') {
        el.style.cssText = String(v)
      } else if (k === 'text') {
        el.textContent = String(v)
      } else if (k === 'attrs' && typeof v === 'object') {
        for (const [a, val] of Object.entries(v as Record<string, unknown>)) {
          if (val != null && val !== false) el.setAttribute(a, String(val))
        }
      } else if (k in el && k !== 'list') {
        try {
          Reflect.set(el, k, v)
        } catch {
          el.setAttribute(k, String(v))
        }
      } else {
        el.setAttribute(k, String(v))
      }
    }
  }
  const appendChildItem = (item: EngineChild): void => {
    if (Array.isArray(item)) {
      item.forEach(appendChildItem)
      return
    }
    if (item == null || item === false) return
    el.append(item instanceof Node ? item : document.createTextNode(String(item)))
  }
  hijos.forEach(appendChildItem)
  return el
}

export function v25eSvgEl(
  tag: string,
  attrs?: Record<string, string | number | boolean | null | undefined> | null,
  ...hijos: EngineChild[]
): SVGElement {
  const el = document.createElementNS(SVG_NS, tag)
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null && v !== false) el.setAttribute(k, String(v))
    }
  }
  const appendChildItem = (item: EngineChild): void => {
    if (Array.isArray(item)) {
      item.forEach(appendChildItem)
      return
    }
    if (item == null || item === false) return
    el.append(item instanceof Node ? item : document.createTextNode(String(item)))
  }
  hijos.forEach(appendChildItem)
  return el
}

export function v25eOpcion(
  valor: string | number,
  texto: string | number | null | undefined,
  seleccionado?: boolean
): HTMLOptionElement {
  const o = document.createElement('option')
  o.value = String(valor)
  o.textContent = String(texto ?? '')
  if (seleccionado) o.selected = true
  return o
}

export function v25eFijarBoton(btn: HTMLElement, icono: string, texto: string): void {
  const s = document.createElement('span')
  s.textContent = icono
  btn.replaceChildren(s, document.createTextNode(` ${texto}`))
}

export function mkBtn(txt: string, fn: () => void, cls = ''): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = `btn sm ${cls}`
  b.textContent = txt
  b.onclick = fn
  return b
}

export function clearSvg(svg: Element | null | undefined): void {
  if (!svg) return
  Array.from(svg.children).forEach((ch) => {
    if (ch.tagName.toLowerCase() !== 'defs' && ch.id !== 'liveLine') ch.remove()
  })
}

const modalDragInitSet = new WeakSet<HTMLElement>()

export function makeModalsDraggable(): void {
  document.querySelectorAll<HTMLElement>('.modal h2').forEach((h2) => {
    if (modalDragInitSet.has(h2)) return
    modalDragInitSet.add(h2)
    h2.style.cursor = 'grab'
    h2.title = 'Arrastra para mover la ventana'
    let isDragging = false
    let startX = 0
    let startY = 0
    let initLeft = 0
    let initTop = 0
    const modal = h2.closest<HTMLElement>('.modal')
    if (!modal) return
    h2.addEventListener('mousedown', (e) => {
      const target = e.target as Element | null
      if (
        target?.closest('button') ||
        target?.closest('input') ||
        target?.closest('span[onclick]')
      ) {
        return
      }
      isDragging = true
      h2.style.cursor = 'grabbing'
      startX = e.clientX
      startY = e.clientY
      const r = modal.getBoundingClientRect()
      initLeft = r.left
      initTop = r.top
      modal.style.position = 'fixed'
      modal.style.left = `${initLeft}px`
      modal.style.top = `${initTop}px`
      modal.style.margin = '0'
      modal.style.transform = 'none'
      const onMove = (ev: MouseEvent) => {
        if (!isDragging) return
        const dx = ev.clientX - startX
        const dy = ev.clientY - startY
        modal.style.left = `${Math.max(10, Math.min(window.innerWidth - modal.offsetWidth - 10, initLeft + dx))}px`
        modal.style.top = `${Math.max(10, Math.min(window.innerHeight - 60, initTop + dy))}px`
      }
      const onUp = () => {
        isDragging = false
        h2.style.cursor = 'grab'
        document.removeEventListener('mousemove', onMove)
        document.removeEventListener('mouseup', onUp)
      }
      document.addEventListener('mousemove', onMove)
      document.addEventListener('mouseup', onUp)
    })
  })
}
