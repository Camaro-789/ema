/**
 * domHelpers.ts
 * Constructores DOM/SVG seguros (DOM directo, sin tipos laxos), tooltips,
 * menú contextual y shell modal V7 de Caja/Manga.
 */
import { legacyContext } from '@/lib/legacy/registry'
import type { PopPapelState } from './domTypes'

export const SVG_NS_SHELL = 'http://www.w3.org/2000/svg'

export type PopElProps = {
  class?: string
  style?: string
  text?: string | number | null
  attrs?: Record<string, string | number | boolean | null | undefined>
  type?: string
  id?: string
  title?: string
  value?: string | number
  checked?: boolean
  selected?: boolean
  src?: string
  alt?: string
  colspan?: string | number
  rows?: string | number
  placeholder?: string
  min?: string | number
  step?: string | number
  accept?: string
  readonly?: string | boolean
  disabled?: boolean
  name?: string
  [key: string]: unknown
}

export type PopElChild = Node | string | number | boolean | null | undefined

export function apiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  const origin = window.location.origin
  if (origin && origin !== 'null' && !origin.includes('file://')) {
    return origin + (path.startsWith('/') ? path : '/' + path)
  }
  return 'http://127.0.0.1:8000' + (path.startsWith('/') ? path : '/' + path)
}

export function popOpt(valor: string | number, texto: unknown, seleccionado = false): HTMLOptionElement {
  const o = document.createElement('option')
  o.value = String(valor)
  o.textContent = String(texto ?? '')
  if (seleccionado) o.selected = true
  return o
}

export function popEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: PopElProps | null,
  ...hijos: PopElChild[]
): HTMLElementTagNameMap[K] {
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
        for (const [a, val] of Object.entries(v as Record<string, string | number | boolean | null | undefined>)) {
          if (val != null && val !== false) el.setAttribute(a, String(val))
        }
      } else if (k === 'checked' && el instanceof HTMLInputElement) {
        el.checked = Boolean(v)
      } else if (k === 'selected' && el instanceof HTMLOptionElement) {
        el.selected = Boolean(v)
      } else if (
        k === 'value' &&
        (el instanceof HTMLInputElement ||
          el instanceof HTMLOptionElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLTextAreaElement)
      ) {
        el.value = String(v)
      } else if (k === 'disabled' && 'disabled' in el) {
        ;(el as HTMLButtonElement).disabled = Boolean(v)
      } else if (k === 'src' && el instanceof HTMLImageElement) {
        el.src = String(v)
      } else if (k === 'alt' && el instanceof HTMLImageElement) {
        el.alt = String(v)
      } else if (k === 'type' && (el instanceof HTMLInputElement || el instanceof HTMLButtonElement)) {
        el.type = String(v)
      } else if (k === 'id') {
        el.id = String(v)
      } else if (k === 'title') {
        el.title = String(v)
      } else if (k === 'placeholder' && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
        el.placeholder = String(v)
      } else if (k === 'name' && (el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) {
        el.name = String(v)
      } else {
        el.setAttribute(k, String(v))
      }
    }
  }
  for (const h of hijos) {
    if (h == null || h === false) continue
    el.append(h instanceof Node ? h : document.createTextNode(String(h)))
  }
  return el
}

export type SvgFigSpec = [string, Record<string, string | number>]

export function shellSvg(
  tag: string,
  attrs: Record<string, string | number>,
  hijos: readonly Node[] = []
): SVGElement {
  const el = document.createElementNS(SVG_NS_SHELL, tag)
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v))
  for (const h of hijos) el.appendChild(h)
  return el
}

export function shellIcono(
  ancho: number,
  alto: number,
  viewBox: string,
  base: Record<string, string | number>,
  figuras: readonly SvgFigSpec[]
): SVGElement {
  return shellSvg(
    'svg',
    { width: ancho, height: alto, viewBox, fill: 'none', stroke: 'currentColor', ...base },
    figuras.map(([tag, attrs]) => shellSvg(tag, attrs, []))
  )
}

export function shellBtn(
  clase: string,
  attrs: Record<string, string | number | boolean | null | undefined>,
  ...hijos: PopElChild[]
): HTMLButtonElement {
  return popEl('button', { type: 'button', class: clase, attrs }, ...hijos)
}

interface EtiquetaEntityLike {
  etiquetas_colores?: Record<string, string>
  cable_tipo?: { etiquetas_colores?: Record<string, string> }
  propiedades?: { etiquetas_colores?: Record<string, string> }
}

export function renderEtiquetasPills(
  etiquetas: unknown,
  coloresMap?: Record<string, string> | null,
  entity?: EtiquetaEntityLike | null
): HTMLElement | null {
  const list = Array.isArray(etiquetas)
    ? etiquetas.map((t) => String(t))
    : etiquetas
      ? [String(etiquetas)]
      : []
  if (!list.length) return null

  const getColor = (name: string): string => {
    if (!name) return '#0284c7'
    const norm = name.trim().toLowerCase()
    if (coloresMap && coloresMap[name]) return coloresMap[name]
    if (coloresMap && coloresMap[norm]) return coloresMap[norm]
    if (entity) {
      if (entity.etiquetas_colores?.[name]) return entity.etiquetas_colores[name]
      if (entity.etiquetas_colores?.[norm]) return entity.etiquetas_colores[norm]
      if (entity.cable_tipo?.etiquetas_colores?.[name]) return entity.cable_tipo.etiquetas_colores[name]
      if (entity.cable_tipo?.etiquetas_colores?.[norm]) return entity.cable_tipo.etiquetas_colores[norm]
      if (entity.propiedades?.etiquetas_colores?.[name]) return entity.propiedades.etiquetas_colores[name]
      if (entity.propiedades?.etiquetas_colores?.[norm]) return entity.propiedades.etiquetas_colores[norm]
    }
    const cat = legacyContext.pop._catalogoEtiquetas
    if (Array.isArray(cat)) {
      const f = (cat as Array<{ nombre?: string; color?: string }>).find(
        (x) => String(x?.nombre || '').trim().toLowerCase() === norm
      )
      if (f?.color) return f.color
    }
    const mapGlobal = legacyContext.pop._mapaColoresEtiquetas
    if (mapGlobal instanceof Map && mapGlobal.has(norm)) {
      const val = mapGlobal.get(norm)
      if (typeof val === 'string') return val
    }
    return '#0284c7'
  }

  return popEl(
    'div',
    {
      class: 'oz-v6-tags',
      style: 'display:flex; flex-wrap:wrap; gap:3px; margin-top:3px; align-items:center;',
    },
    ...list.map((t) =>
      popEl(
        'span',
        {
          class: 'oz-v6-tag-pill',
          title: `Etiqueta: ${t}`,
          style:
            'display:inline-flex; align-items:center; gap:4.5px; background:#ffffff; border:1px solid #cbd5e1; padding:1.5px 6px; border-radius:5px; box-shadow:0 1px 2px rgba(0,0,0,0.06); line-height:1.2;',
        },
        popEl('span', {
          style: `width:6.5px; height:6.5px; border-radius:50%; background:${getColor(t)}; display:inline-block; flex-shrink:0;`,
        }),
        popEl('span', { style: 'color:#0f172a; font-size:9px; font-weight:700;', text: t })
      )
    )
  )
}

export interface OzOverlayController {
  ensureOzTip: () => HTMLDivElement
  showOzTip: (e: MouseEvent, texto: string | null | undefined) => void
  hideOzTip: () => void
  ensureOzCtx: () => HTMLDivElement
  closeOzCtx: () => void
}

export function createOzOverlayController(getDragging: () => unknown): OzOverlayController {
  let _ozTipEl: HTMLDivElement | null = null
  let _ozCtxEl: HTMLDivElement | null = null

  function ensureOzTip(): HTMLDivElement {
    if (_ozTipEl && document.body.contains(_ozTipEl)) return _ozTipEl
    _ozTipEl = document.createElement('div')
    _ozTipEl.id = 'oz-v6-tooltip'
    _ozTipEl.className = 'oz-v6-tooltip'
    document.body.appendChild(_ozTipEl)
    return _ozTipEl
  }

  function showOzTip(e: MouseEvent, texto: string | null | undefined): void {
    if (!texto || getDragging()) return
    const t = ensureOzTip()
    t.textContent = String(texto)
    t.classList.add('visible')
    const r = t.getBoundingClientRect()
    let x = e.clientX + 12
    let y = e.clientY + 12
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - 10
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - 10
    t.style.left = `${Math.max(6, x)}px`
    t.style.top = `${Math.max(6, y)}px`
  }

  function hideOzTip(): void {
    if (_ozTipEl) _ozTipEl.classList.remove('visible')
  }

  function ensureOzCtx(): HTMLDivElement {
    if (_ozCtxEl && document.body.contains(_ozCtxEl)) return _ozCtxEl
    _ozCtxEl = document.createElement('div')
    _ozCtxEl.id = 'oz-v6-ctx'
    _ozCtxEl.className = 'oz-v6-ctx-menu'
    document.body.appendChild(_ozCtxEl)
    document.addEventListener('mousedown', (ev) => {
      if (_ozCtxEl && !_ozCtxEl.contains(ev.target as Node | null)) {
        _ozCtxEl.classList.remove('visible')
      }
    })
    return _ozCtxEl
  }

  function closeOzCtx(): void {
    if (_ozCtxEl) _ozCtxEl.classList.remove('visible')
  }

  return { ensureOzTip, showOzTip, hideOzTip, ensureOzCtx, closeOzCtx }
}

export function construirShellModal(
  state: PopPapelState,
  title: string,
  category: string,
  renderTab: (cat: string) => Node
): HTMLElement {
  const resizers = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((d) =>
    popEl('div', { class: `oz-v7-resizer-${d}`, attrs: { 'data-v7-resize': d } })
  )
  const cabecera = popEl(
    'header',
    { class: 'oz-v7-header' },
    popEl(
      'div',
      { class: 'oz-v7-header-brand' },
      popEl('span', { class: 'oz-v7-status-dot' }),
      popEl('span', { class: 'oz-v7-header-title', attrs: { id: 'oz-v7-header-title' }, text: title }),
      popEl('span', { class: 'oz-v7-header-sub', text: `${category} · DIAGRAMA VISUAL` })
    ),
    popEl(
      'div',
      { class: 'oz-v7-win-controls' },
      shellBtn('oz-v7-win-btn', { 'data-action': 'v7-toggle-max', title: 'Ampliar / Reducir ventana' }, '🗖'),
      shellBtn('oz-v7-win-btn is-close', { 'data-action': 'close', title: 'Cerrar ventana' }, '✕')
    )
  )

  const iconoPropiedades = () =>
    shellIcono(15, 15, '0 0 24 24', { 'stroke-width': '2' }, [
      ['path', { d: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7' }],
      ['path', { d: 'M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z' }],
    ])

  const otdrSpecs: Array<[string, string, SvgFigSpec[]]> = [
    [
      'v7-otdr-left',
      'OTDR Izquierda',
      [
        ['rect', { x: '1.5', y: '2', width: '25', height: '20', 'stroke-width': '1.8' }],
        ['polyline', { points: '5,5 5,18 23,18', 'stroke-width': '1.1', opacity: '0.5' }],
        ['polyline', { points: '22,7 17,9.5 15.5,5.5 14,11.5 10,13.5 9,15.5 6,16.5', 'stroke-width': '1.9' }],
        ['path', { d: 'M13 6H7M7 6L9.5 4M7 6L9.5 8', 'stroke-width': '1.6' }],
      ],
    ],
    [
      'v7-otdr-right',
      'OTDR Derecha',
      [
        ['rect', { x: '1.5', y: '2', width: '25', height: '20', 'stroke-width': '1.8' }],
        ['polyline', { points: '5,5 5,18 23,18', 'stroke-width': '1.1', opacity: '0.5' }],
        ['polyline', { points: '6,7 11,9.5 12.5,5.5 14,11.5 18,13.5 19,15.5 22,16.5', 'stroke-width': '1.9' }],
        ['path', { d: 'M15 6H21M21 6L18.5 4M21 6L18.5 8', 'stroke-width': '1.6' }],
      ],
    ],
  ]
  const botonesOtdr = otdrSpecs.map(([accion, tip, figuras]) =>
    shellBtn(
      'oz-v7-sq-btn',
      { 'data-action': accion, 'data-tip': tip },
      shellIcono(20, 17, '0 0 28 24', { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, figuras)
    )
  )

  const diagSpecs: Array<[string, string, string, string, SvgFigSpec[]]> = [
    [
      'v7-diag-left',
      'Diagrama Izquierda',
      'M14 7H7a3 3 0 0 0-3 3v4',
      '7 11 4 14 1 11',
      [
        ['rect', { x: '14', y: '4', width: '6', height: '6' }],
        ['rect', { x: '14', y: '14', width: '6', height: '6' }],
      ],
    ],
    [
      'v7-diag-right',
      'Diagrama Derecha',
      'M10 7h7a3 3 0 0 1 3 3v4',
      '17 11 20 14 23 11',
      [
        ['rect', { x: '4', y: '4', width: '6', height: '6' }],
        ['rect', { x: '4', y: '14', width: '6', height: '6' }],
      ],
    ],
  ]
  const botonesDiagrama = diagSpecs.map(([accion, tip, trazo, flecha, cajas]) =>
    shellBtn(
      'oz-v7-sq-btn',
      { 'data-action': accion, 'data-tip': tip },
      shellIcono(16, 15, '0 0 24 24', { 'stroke-width': '2' }, [
        ...cajas,
        ['path', { d: trazo }],
        ['polyline', { points: flecha }],
      ])
    )
  )

  const topbar = popEl(
    'div',
    { class: 'oz-v7-topbar' },
    popEl(
      'div',
      { class: 'oz-v7-btn-group' },
      shellBtn(
        `oz-v7-sq-btn ${state.lampOn ? 'is-on' : ''}`,
        { 'data-action': 'lamp', 'data-tip': 'Linterna' },
        '☼'
      ),
      shellBtn(
        `oz-v7-sq-btn ${state.torchDirection === 'left' ? 'is-active' : ''}`,
        { 'data-tool': 'torch-left', 'data-tip': 'Pasar luz hacia la izquierda' },
        '⇐'
      ),
      shellBtn(
        `oz-v7-sq-btn ${state.torchDirection === 'right' ? 'is-active' : ''}`,
        { 'data-tool': 'torch-right', 'data-tip': 'Pasar luz hacia la derecha' },
        '⇒'
      ),
      ...botonesOtdr,
      ...botonesDiagrama,
      shellBtn(
        'oz-v7-sq-btn',
        { 'data-action': 'v7-open-props-modal', 'data-tip': 'Abrir Ficha de Propiedades de la Caja' },
        iconoPropiedades()
      ),
      shellBtn(
        `oz-v7-sq-btn ${state.showPowerBadges ? 'is-active' : ''}`,
        { 'data-action': 'v7-calc-power', 'data-tip': 'Calcular Potencia' },
        shellIcono(
          16,
          16,
          '0 0 24 24',
          { 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
          [
            ['path', { d: 'M12 14l4-4' }],
            ['path', { d: 'M3.34 19a10 10 0 1 1 17.32 0' }],
            ['circle', { cx: '12', cy: '14', r: '1.5', fill: 'currentColor' }],
            ['path', { d: 'M6 14h1.5M12 7v1.5M16.5 14H18' }],
          ]
        )
      ),
      shellBtn(
        'oz-v7-sq-btn',
        { 'data-action': 'v7-fiber-ends', 'data-tip': 'Inicio y Fin de Fibra' },
        shellIcono(16, 15, '0 0 24 24', { 'stroke-width': '2' }, [
          ['circle', { cx: '5', cy: '6', r: '3' }],
          ['circle', { cx: '19', cy: '18', r: '3' }],
          ['path', { d: 'M8 6h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H9a2 2 0 0 0-2 2v2' }],
          ['line', { x1: '16', y1: '18', x2: '8', y2: '18' }],
        ])
      ),
      popEl(
        'div',
        { style: 'position:relative; display:inline-block;' },
        shellBtn(
          'oz-v7-sq-btn',
          { 'data-action': 'v7-import-menu', 'data-tip': 'Importar Caja (PNG / PDF)' },
          shellIcono(15, 15, '0 0 24 24', { 'stroke-width': '2' }, [
            ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
            ['polyline', { points: '7 10 12 15 17 10' }],
            ['line', { x1: '12', y1: '15', x2: '12', y2: '3' }],
          ])
        ),
        popEl(
          'div',
          {
            class: 'hidden',
            attrs: { id: 'oz-v7-import-dropdown' },
            style:
              'position:absolute; left:0; top:32px; background:#ffffff; border:1px solid #cbd5e1; border-top:3px solid #0284c7; box-shadow:0 12px 28px rgba(0,0,0,0.18); z-index:250000; width:165px;',
          },
          popEl(
            'div',
            {
              style:
                'background:#f8fafc; color:#475569; font-size:10.5px; font-weight:800; padding:6px 10px; text-transform:uppercase; border-bottom:1px solid #e2e8f0;',
              text: 'Formato de Caja',
            }
          ),
          popEl(
            'button',
            {
              type: 'button',
              attrs: { 'data-export-fmt': 'PNG' },
              style:
                'width:100%; text-align:left; padding:8px 10px; font-size:11.5px; font-weight:700; color:#1e293b; background:#fff; border:none; border-bottom:1px solid #f1f5f9; cursor:pointer; display:flex; align-items:center; gap:8px;',
            },
            popEl(
              'span',
              {
                style:
                  'padding:2px 5px; background:#e0f2fe; color:#0284c7; border:1px solid #7dd3fc; font-size:10px; font-weight:800;',
                text: 'PNG',
              }
            ),
            'Imagen PNG'
          ),
          popEl(
            'button',
            {
              type: 'button',
              attrs: { 'data-export-fmt': 'PDF' },
              style:
                'width:100%; text-align:left; padding:8px 10px; font-size:11.5px; font-weight:700; color:#1e293b; background:#fff; border:none; cursor:pointer; display:flex; align-items:center; gap:8px;',
            },
            popEl(
              'span',
              {
                style:
                  'padding:2px 5px; background:#ffe4e6; color:#be123c; border:1px solid #fda4af; font-size:10px; font-weight:800;',
                text: 'PDF',
              }
            ),
            'Documento PDF'
          )
        )
      )
    )
  )

  const inputStyle = 'height:28px; padding:0 6px; font-size:11px; flex:1;'
  const panePropiedades = popEl(
    'div',
    {
      class: `oz-v7-pane ${state.activeRightTab === 'props' ? '' : 'hidden'}`,
      attrs: { id: 'oz-v7-pane-props' },
    },
    shellBtn('', {
      id: 'oz-v7-btn-open-full-props',
      style:
        'width:100%; margin-bottom:12px; padding:7px 10px; background:#0f172a; color:#ffffff; font-size:11.5px; font-weight:700; border:none; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;',
    }),
    popEl('div', { class: 'oz-v7-sec-title', text: 'Identificación' }),
    popEl(
      'div',
      { style: 'margin-bottom:10px;' },
      popEl('label', { class: 'oz-v7-label', text: 'Nombre:' }),
      popEl('input', {
        class: 'oz-v7-input',
        attrs: { type: 'text', id: 'oz-v7-prop-nombre', value: title },
      })
    ),
    popEl(
      'div',
      { style: 'display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;' },
      popEl(
        'div',
        null,
        popEl('label', { class: 'oz-v7-label', text: 'Tipo de Caja (Plantilla):' }),
        popEl('select', {
          class: 'oz-v7-input',
          style: 'border-radius:0 !important;',
          attrs: { id: 'oz-v7-prop-tipo' },
        })
      ),
      popEl(
        'div',
        null,
        popEl('label', { class: 'oz-v7-label', text: 'Instalación:' }),
        popEl('input', {
          class: 'oz-v7-input',
          attrs: { type: 'text', id: 'oz-v7-prop-instalacion', readonly: 'readonly', value: 'Aérea / Poste' },
        })
      )
    ),
    popEl('div', { class: 'oz-v7-divider' }),
    popEl('div', { class: 'oz-v7-sec-title', text: 'Opciones y Estado' }),
    popEl(
      'div',
      { style: 'display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;' },
      popEl(
        'div',
        null,
        popEl('label', { class: 'oz-v7-label', text: 'Estado:' }),
        popEl(
          'select',
          { class: 'oz-v7-input', attrs: { id: 'oz-v7-prop-estado' } },
          popOpt('Implantado', 'Implantado'),
          popOpt('En Proyecto', 'En Proyecto'),
          popOpt('No Implantado', 'No Implantado')
        )
      ),
      popEl(
        'div',
        null,
        popEl('label', { class: 'oz-v7-label', text: 'Certificada:' }),
        popEl(
          'div',
          { style: 'margin-top:6px;' },
          popEl(
            'label',
            {
              style:
                'display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:#0f172a; font-weight:600; cursor:pointer;',
            },
            popEl('input', { attrs: { type: 'checkbox', id: 'oz-v7-prop-certificada', checked: 'checked' } }),
            ' Sí (Operativa)'
          )
        )
      )
    ),
    popEl('div', { class: 'oz-v7-divider' }),
    popEl('div', { class: 'oz-v7-sec-title', text: 'Etiquetas y Observaciones' }),
    popEl(
      'div',
      { style: 'margin-bottom:10px;' },
      popEl('label', { class: 'oz-v7-label', text: 'Etiquetas de Caja:' }),
      popEl('div', {
        style:
          'display:flex; flex-wrap:wrap; gap:5px; min-height:28px; padding:4px 6px; background:#f8fafc; border:1px solid #cbd5e1; margin-bottom:6px;',
        attrs: { id: 'oz-v7-prop-tags-wrap' },
      }),
      popEl(
        'div',
        { style: 'display:flex; gap:6px;' },
        popEl(
          'select',
          { class: 'oz-v7-input', style: inputStyle, attrs: { id: 'oz-v7-prop-tag-select' } },
          popOpt('', '+ Seleccionar etiqueta...')
        ),
        shellBtn(
          '',
          {
            id: 'oz-v7-btn-new-tag',
            style:
              'padding:0 10px; font-size:11px; background:#0284c7; color:#fff; border:none; cursor:pointer; font-weight:700; white-space:nowrap;',
          },
          '+ Nueva'
        )
      ),
      popEl(
        'div',
        {
          style:
            'display:none; flex-direction:column; gap:5px; padding:6px; background:#f1f5f9; border:1px solid #cbd5e1; margin-top:6px;',
          attrs: { id: 'oz-v7-new-tag-box' },
        },
        popEl(
          'div',
          { style: 'display:flex; gap:5px; align-items:center;' },
          popEl('input', {
            class: 'oz-v7-input',
            style: 'flex:1; height:26px;',
            attrs: { type: 'text', id: 'oz-v7-new-tag-name', placeholder: 'Nombre etiqueta...' },
          }),
          popEl('input', {
            style: 'width:28px; height:26px; padding:0; border:1px solid #cbd5e1; cursor:pointer;',
            attrs: { type: 'color', id: 'oz-v7-new-tag-color', value: '#0284c7' },
          })
        ),
        popEl(
          'div',
          { style: 'display:flex; justify-content:flex-end; gap:5px;' },
          shellBtn(
            '',
            {
              id: 'oz-v7-btn-tag-cancel',
              style: 'padding:2px 8px; font-size:10px; background:#e2e8f0; border:none; cursor:pointer; font-weight:600;',
            },
            'Cancelar'
          ),
          shellBtn(
            '',
            {
              id: 'oz-v7-btn-tag-create',
              style:
                'padding:2px 8px; font-size:10px; background:#10b981; color:#fff; border:none; cursor:pointer; font-weight:700;',
            },
            'Crear y agregar'
          )
        )
      )
    ),
    popEl(
      'div',
      null,
      popEl('label', { class: 'oz-v7-label', text: 'Observaciones:' }),
      popEl('textarea', {
        class: 'oz-v7-input',
        attrs: { id: 'oz-v7-prop-obs', rows: '2', placeholder: 'Observaciones o notas sobre esta caja...' },
      })
    ),
    popEl(
      'div',
      { style: 'margin-top:14px; display:flex; gap:8px;' },
      shellBtn(
        '',
        {
          id: 'oz-v7-btn-save-props',
          style:
            'flex:1; padding:8px 12px; background:#0284c7; color:#ffffff; font-size:12px; font-weight:700; border:none; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;',
        },
        shellIcono(14, 14, '0 0 24 24', { 'stroke-width': '2' }, [
          ['path', { d: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z' }],
          ['polyline', { points: '17 21 17 13 7 13 7 21' }],
          ['polyline', { points: '7 3 7 8 15 8' }],
        ]),
        'Guardar Propiedades'
      )
    )
  )

  const paneHistorial = popEl(
    'div',
    {
      class: `oz-v7-pane ${state.activeRightTab === 'history' ? '' : 'hidden'}`,
      attrs: { id: 'oz-v7-pane-history' },
    },
    popEl('div', { class: 'oz-v7-sec-title', text: 'Historial de Modificaciones' }),
    popEl(
      'div',
      { attrs: { id: 'oz-v7-history-list' } },
      popEl('div', {
        style:
          'padding:12px; background:#f8fafc; border:1px solid #e2e8f0; text-align:center; color:#64748b; font-size:11.5px; font-weight:600;',
        text: 'Cargando historial de la caja...',
      })
    )
  )

  const paneImagenes = popEl(
    'div',
    {
      class: `oz-v7-pane ${state.activeRightTab === 'images' ? '' : 'hidden'}`,
      attrs: { id: 'oz-v7-pane-images' },
    },
    popEl('div', { class: 'oz-v7-sec-title', text: 'Cargar Imágenes de la Caja' }),
    popEl(
      'label',
      {
        style:
          'display:block; border:1px dashed #0284c7; background:#f8fafc; padding:14px; text-align:center; cursor:pointer; margin-bottom:12px;',
      },
      popEl('input', { style: 'display:none;', attrs: { type: 'file', id: 'oz-v7-input-image', accept: 'image/*' } }),
      popEl(
        'div',
        {
          style:
            'display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; background:#e0f2fe; color:#0284c7; margin-bottom:6px;',
        },
        shellIcono(18, 18, '0 0 24 24', { 'stroke-width': '2.2' }, [
          ['rect', { x: '3', y: '3', width: '18', height: '18' }],
          ['circle', { cx: '8.5', cy: '8.5', r: '1.5' }],
          ['polyline', { points: '21 15 16 10 5 21' }],
        ])
      ),
      popEl('div', { style: 'font-size:12px; font-weight:700; color:#0284c7;', text: '+ Agregar Imagen' }),
      popEl('div', {
        style: 'font-size:11px; color:#64748b; margin-top:2px;',
        text: 'Haz clic para seleccionar archivo (PNG, JPG)',
      })
    ),
    popEl('div', { attrs: { id: 'oz-v7-images-list' } })
  )

  const panePendientes = popEl(
    'div',
    {
      class: `oz-v7-pane ${state.activeRightTab === 'pending' ? '' : 'hidden'}`,
      attrs: { id: 'oz-v7-pane-pending' },
    },
    popEl('div', { class: 'oz-v7-sec-title', text: 'Agregar Pendiente' }),
    popEl(
      'div',
      { style: 'margin-bottom:8px;' },
      popEl('label', { class: 'oz-v7-label', text: 'Descripción del pendiente:' }),
      popEl('textarea', {
        class: 'oz-v7-input',
        attrs: { id: 'oz-v7-input-pending', rows: '2', placeholder: 'Escribe la tarea o pendiente de esta caja...' },
      })
    ),
    shellBtn(
      '',
      {
        id: 'oz-v7-btn-add-pending',
        style:
          'width:100%; padding:7px 10px; background:#0284c7; color:#ffffff; font-size:11.5px; font-weight:700; text-transform:uppercase; border:none; cursor:pointer; margin-bottom:12px;',
      },
      '+ Agregar Pendiente'
    ),
    popEl('div', { class: 'oz-v7-divider' }),
    popEl('div', { class: 'oz-v7-sec-title', text: 'Pendientes Registrados' }),
    popEl('div', { attrs: { id: 'oz-v7-pending-list' } })
  )

  const drawer = popEl(
    'aside',
    { class: `oz-v7-drawer ${state.activeRightTab ? '' : 'is-closed'}`, attrs: { id: 'oz-v7-right-drawer' } },
    popEl(
      'header',
      { class: 'oz-v7-drawer-header' },
      popEl(
        'div',
        null,
        popEl('div', {
          class: 'oz-v7-drawer-eyebrow',
          attrs: { id: 'oz-v7-drawer-eyebrow' },
          text: '⠿ PROPIEDADES DE CAJA',
        }),
        popEl('div', { class: 'oz-v7-drawer-title', attrs: { id: 'oz-v7-drawer-title' }, text: title })
      ),
      shellBtn('oz-v7-drawer-close', { 'data-action': 'v7-close-drawer', title: 'Cerrar pestaña' }, '×')
    ),
    panePropiedades,
    paneHistorial,
    paneImagenes,
    panePendientes
  )

  const railSpecs: Array<[string, string, number, number, SvgFigSpec[]]> = [
    [
      'props',
      'Propiedades de Caja',
      16,
      2.3,
      [
        ['circle', { cx: '12', cy: '12', r: '10' }],
        ['line', { x1: '12', y1: '7', x2: '12', y2: '13' }],
        ['line', { x1: '12', y1: '17', x2: '12.01', y2: '17' }],
      ],
    ],
    [
      'history',
      'Historial de Modificaciones',
      16,
      2.2,
      [
        ['circle', { cx: '12', cy: '12', r: '10' }],
        ['polyline', { points: '12 6 12 12 16 14' }],
      ],
    ],
    [
      'images',
      'Cargar Imágenes',
      16,
      2.1,
      [
        ['rect', { x: '3', y: '3', width: '18', height: '18' }],
        ['circle', { cx: '8.5', cy: '8.5', r: '1.5' }],
        ['polyline', { points: '21 15 16 10 5 21' }],
      ],
    ],
    [
      'pending',
      'Pendientes / Cargar Pendientes',
      16,
      2.1,
      [
        ['rect', { x: '2', y: '7', width: '20', height: '14' }],
        ['path', { d: 'M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2' }],
        ['line', { x1: '2', y1: '13', x2: '22', y2: '13' }],
      ],
    ],
  ]
  const riel = popEl(
    'div',
    { class: 'oz-v7-right-rail' },
    ...railSpecs.map(([pestana, tip, tam, grosor, figuras]) =>
      shellBtn(
        `oz-v7-sq-btn is-borderless tip-left ${state.activeRightTab === pestana ? 'is-active' : ''}`,
        { 'data-right-tab': pestana, 'data-tip': tip },
        shellIcono(tam, tam, '0 0 24 24', { 'stroke-width': grosor }, figuras)
      )
    )
  )

  const centro = popEl(
    'div',
    { class: 'oz-v7-center' },
    popEl(
      'main',
      { class: 'pop-paper-stage', style: 'flex:1; position:relative; min-width:0; min-height:0; overflow:hidden;' },
      renderTab(category)
    ),
    drawer,
    riel
  )

  const herramientaBtn = (herramienta: string, tip: string, hijos: PopElChild[], extraClase?: string) =>
    shellBtn(`oz-v7-sq-btn tip-up ${extraClase || ''}`, { 'data-tool': herramienta, 'data-tip': tip }, ...hijos)

  const botbar = popEl(
    'div',
    { class: 'oz-v7-botbar' },
    popEl(
      'div',
      { class: 'oz-v7-btn-group' },
      herramientaBtn('cable-salida', 'Agregar cable de salida', ['⇤']),
      herramientaBtn('cable-entrada', 'Agregar cable de entrada', ['⇥']),
      herramientaBtn('cortar', 'Cortar elemento / splitter / fusión', ['✂'], state.activeTool === 'cortar' ? 'is-active' : ''),
      herramientaBtn('splitter', 'Agregar Splitter', [
        shellSvg('svg', { width: 18, height: 18, viewBox: '0 0 100 100', fill: 'none' }, [
          shellSvg('line', { x1: '6', y1: '50', x2: '30', y2: '50', stroke: 'currentColor', 'stroke-width': '7', 'stroke-linecap': 'round' }),
          shellSvg('circle', { cx: '6', cy: '50', r: '4.5', fill: 'currentColor' }),
          shellSvg('rect', { x: '30', y: '40', width: '22', height: '20', rx: '2', stroke: 'currentColor', 'stroke-width': '6' }),
          shellSvg('g', { stroke: 'currentColor', 'stroke-width': '4.5', 'stroke-linecap': 'round' }, [
            shellSvg('path', { d: 'M52,46 C66,46 66,14 84,14' }),
            shellSvg('path', { d: 'M52,49 C68,49 68,34 84,34' }),
            shellSvg('path', { d: 'M52,51 C68,51 68,66 84,66' }),
            shellSvg('path', { d: 'M52,54 C66,54 66,86 84,86' }),
          ]),
          shellSvg('circle', { cx: '84', cy: '14', r: '4.5', fill: 'currentColor' }),
          shellSvg('circle', { cx: '84', cy: '34', r: '4.5', fill: 'currentColor' }),
          shellSvg('circle', { cx: '84', cy: '66', r: '4.5', fill: 'currentColor' }),
          shellSvg('circle', { cx: '84', cy: '86', r: '4.5', fill: 'currentColor' }),
        ]),
      ]),
      herramientaBtn(
        'fusion',
        'Agregar Fusión',
        [
          shellIcono(
            16,
            16,
            '0 0 24 24',
            { 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
            [
              ['rect', { x: '8', y: '8', width: '8', height: '8' }],
              ['path', { d: 'M1 12h7M16 12h7' }],
            ]
          ),
        ],
        state.activeTool === 'fusion' ? 'is-active' : ''
      ),
      herramientaBtn('switch', 'Agregar Switch', [
        shellIcono(
          16,
          16,
          '0 0 24 24',
          { 'stroke-width': '2.1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
          [
            ['rect', { x: '2', y: '6', width: '20', height: '12' }],
            ['path', { d: 'M6 12h.01M10 12h.01M14 12h.01M18 12h.01' }],
          ]
        ),
      ]),
      herramientaBtn('select', 'Seleccionar', ['↖'], !state.activeTool || state.activeTool === 'select' ? 'is-active' : ''),
      herramientaBtn('delete', 'Eliminar elemento', ['⌫'], `is-danger ${state.activeTool === 'delete' ? 'is-active' : ''}`),
      herramientaBtn('undo', 'Deshacer (Ctrl+Z)', ['↶']),
      herramientaBtn('redo', 'Rehacer (Ctrl+Y)', ['↷'])
    ),
    popEl(
      'div',
      { class: 'oz-v7-btn-group' },
      shellBtn(
        'oz-v7-sq-btn is-firm tip-up',
        { 'data-action': 'v7-qr', 'data-tip': 'Código QR de la Caja' },
        shellIcono(
          16,
          16,
          '0 0 24 24',
          { 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
          [
            ['rect', { x: '3', y: '3', width: '7', height: '7' }],
            ['rect', { x: '14', y: '3', width: '7', height: '7' }],
            ['rect', { x: '3', y: '14', width: '7', height: '7' }],
            ['rect', { x: '14', y: '14', width: '3', height: '3' }],
            ['path', { d: 'M21 14v3h-3M14 21h7v-3M17 17h.01' }],
          ]
        )
      ),
      shellBtn('oz-v7-action-btn is-apply', { 'data-action': 'v7-apply' }, 'APLICAR'),
      shellBtn('oz-v7-action-btn is-save-close', { 'data-action': 'v7-save-close' }, 'GUARDAR Y CERRAR')
    )
  )

  return popEl(
    'div',
    {
      class: `pop-paper-shell oz-v7-window ${state.isWinMaximized ? 'is-maximized' : ''}`,
      attrs: { id: 'oz-v7-main-win', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Diagrama de Caja y Manga' },
      style:
        !state.isWinMaximized && state.savedWinRect
          ? `width:${state.savedWinRect.w}px;height:${state.savedWinRect.h}px;`
          : '',
    },
    ...resizers,
    cabecera,
    topbar,
    centro,
    botbar
  )
}
