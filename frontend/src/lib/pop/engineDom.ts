/**
 * engineDom.ts
 * Helpers DOM/SVG puros compartidos por el motor nativo de Armario (POP v25).
 */

import { TYPE_COLOR } from './enginePure'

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

export function v25eFijarBoton(btn: HTMLElement, icono: string | Node, texto: string): void {
  const s = document.createElement('span')
  s.style.cssText = 'display:inline-flex;align-items:center;'
  if (typeof icono === 'string') s.textContent = icono
  else s.appendChild(icono)
  btn.replaceChildren(s, document.createTextNode(` ${texto}`))
}

export function mkBtn(
  txt: string | Node | readonly (string | Node)[],
  fn: () => void,
  cls = ''
): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = `btn sm ${cls}`
  b.style.cssText = 'display:inline-flex;align-items:center;gap:4px;'
  if (Array.isArray(txt)) {
    b.append(...txt)
  } else {
    b.append(txt as string | Node)
  }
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

export type V25eEjecutarFn = (
  accion: string | null,
  el: Element,
  ev: Event,
  arg: string | null,
  arg2: string | null,
  arg3: string | null
) => void

export function instalarDespachadorV25e(ejecutar: V25eEjecutarFn): void {
  const despachar = (ev: Event) => {
    const objetivo = ev.target instanceof Element ? ev.target : null
    if (!objetivo || !objetivo.closest) return
    const attr = `data-v25e-${ev.type}`
    const stopEl = objetivo.closest('[data-v25e-stop]')
    let accionEl = objetivo.closest(`[${attr}]`)
    if (accionEl && stopEl && !stopEl.contains(accionEl)) accionEl = null
    if (!accionEl && !stopEl) return
    if (accionEl) {
      ejecutar(
        accionEl.getAttribute(attr),
        accionEl,
        ev,
        accionEl.getAttribute('data-v25e-arg'),
        accionEl.getAttribute('data-v25e-arg2'),
        accionEl.getAttribute('data-v25e-arg3')
      )
    }
    if (stopEl) {
      ev.stopPropagation()
      ev.stopImmediatePropagation()
    }
  }
  ;(['click', 'keydown', 'input'] as const).forEach((tipo) => {
    document.addEventListener(tipo, despachar, true)
  })
}

export function instalarPanScroll(
  getScrollEl: () => HTMLElement | null,
  onPanEnd: () => void
): void {
  const scrollEl = getScrollEl()
  if (!scrollEl) return
  let pan: { x: number; y: number; l: number; t: number } | null = null

  scrollEl.addEventListener('mousedown', (e: MouseEvent) => {
    const target = e.target as Element | null
    const bg = !target?.closest('.dnode,.conn,.dport,.xtag,.dhead,button')
    if (!((e.button === 0 && bg) || e.button === 1)) return
    if (e.button === 1) e.preventDefault()
    const sc = getScrollEl()
    if (!sc) return
    pan = { x: e.clientX, y: e.clientY, l: sc.scrollLeft, t: sc.scrollTop }
    document.body.classList.add('panning')
  })

  document.addEventListener('mousemove', (e: MouseEvent) => {
    if (!pan) return
    const sc = getScrollEl()
    if (!sc) return
    sc.scrollLeft = pan.l - (e.clientX - pan.x)
    sc.scrollTop = pan.t - (e.clientY - pan.y)
  })

  document.addEventListener('mouseup', () => {
    if (pan) {
      pan = null
      document.body.classList.remove('panning')
      onPanEnd()
    }
  })
}

export function inyectarEstilosScrollbar(): void {
  if (document.getElementById('mapolt-slim-scroll-style')) return
  const st = document.createElement('style')
  st.id = 'mapolt-slim-scroll-style'
  st.textContent = `
      * {
        scrollbar-width: none !important;
        -ms-overflow-style: none !important;
      }
      ::-webkit-scrollbar {
        display: none !important;
        width: 0px !important;
        height: 0px !important;
      }
      .dnode {
        overflow: visible !important;
      }
      .dnode .drow {
        overflow: visible !important;
      }
      .mx-device-ports {
        overflow-y: auto !important;
        overflow-x: hidden !important;
      }
    `
  document.head.appendChild(st)
}

export function matrixPanelHeader(
  id: string | number,
  title: string,
  subtitle: string,
  type: string,
  count: string,
  open: boolean,
  actionNodes: EngineChild,
  tagNodes: EngineChild = []
): HTMLElement {
  const acts = (Array.isArray(actionNodes) ? actionNodes : [actionNodes]).filter(Boolean)
  const tags = (Array.isArray(tagNodes) ? tagNodes : [tagNodes]).filter(Boolean)
  return domEl(
    'div',
    {
      class: `mx-accordion-head ${open ? 'open' : ''}`,
      attrs: {
        role: 'button',
        tabindex: '0',
        'data-v25e-click': 'toggle-matrix-panel',
        'data-v25e-keydown': 'toggle-matrix-panel',
        'data-v25e-arg': String(id),
        'aria-expanded': open ? 'true' : 'false',
      },
    },
    domEl('span', {
      class: 'mx-acc-type',
      style: `background:${TYPE_COLOR[type] || '#475569'};flex-shrink:0;`,
      text: type,
    }),
    domEl(
      'span',
      {
        class: 'mx-acc-title',
        style:
          'display:flex;flex-direction:column;gap:2px;flex:1 1 auto;min-width:0;overflow:hidden;',
      },
      domEl(
        'b',
        {
          style:
            'font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;max-width:100%;',
        },
        title,
        ...(tags.length ? [' ', ...tags] : [])
      ),
      domEl('small', {
        style:
          'font-size:9.5px;opacity:0.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;max-width:100%;',
        text: subtitle,
      })
    ),
    domEl('span', { class: 'mx-acc-count', style: 'flex-shrink:0;white-space:nowrap;', text: count }),
    acts.length
      ? domEl(
          'span',
          {
            class: 'mx-acc-actions',
            style: 'flex-shrink:0;display:flex;gap:3px;',
            attrs: { 'data-v25e-stop': '1' },
          },
          ...acts
        )
      : null,
    domEl('span', { class: 'mx-acc-chevron', style: 'flex-shrink:0;', text: open ? '−' : '+' })
  )
}

export function eqActionsNodes(eq: { id?: number | string }): HTMLElement[] {
  const id = String(eq.id ?? '')
  return [
    domEl('button', {
      title: 'Editar nombre, etiqueta, estado y propiedades',
      attrs: { 'data-v25e-click': 'open-edit-modal', 'data-v25e-arg': id },
      text: '✎',
    }),
    domEl('button', {
      title: 'Mover a otro gabinete',
      attrs: { 'data-v25e-click': 'move-equipment', 'data-v25e-arg': id },
      text: '⇄',
    }),
    domEl('button', {
      title: 'Eliminar equipo',
      attrs: { 'data-v25e-click': 'delete-equipment', 'data-v25e-arg': id },
      text: '✕',
    }),
  ]
}
