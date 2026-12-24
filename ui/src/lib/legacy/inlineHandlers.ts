/**
 * Adaptador de manejadores inline (`onclick="..."`, etc.) de los motores legacy.
 *
 * Los fragmentos HTML de los motores congelados siguen trayendo atributos `on*`.
 * El navegador los compilaría contra el window real (donde ya no hay globals).
 * Aquí se neutralizan al insertarse en el DOM y se ejecutan desde un evaluador
 * delegado con el facade interno como ámbito léxico. Las islas React no usan
 * atributos inline y quedan intactas.
 */
import { legacyWindow } from "./windowFacade"

const EVENT_ATTRS = [
  "onclick",
  "ondblclick",
  "oninput",
  "onchange",
  "onsubmit",
  "onkeydown",
  "onkeyup",
  "onmousedown",
  "onmouseup",
  "onmousemove",
  "onmouseover",
  "onmouseout",
  "onwheel",
  "onscroll",
  "onfocus",
  "onblur",
  "onload",
  "onerror",
  "oncontextmenu",
]

const NON_BUBBLING = new Set(["scroll", "focus", "blur", "load", "error"])

const compiled = new Map<string, (this: Element, event: Event) => unknown>()

function compile(code: string): (this: Element, event: Event) => unknown {
  let fn = compiled.get(code)
  if (!fn) {
    // El código proviene de plantillas legacy controladas; conserva su semántica
    // (this = elemento, event, identificadores del facade interno).
    const factory = new Function(
      "__scope",
      `return function(event){ with (__scope) { ${code} } }`
    ) as (scope: unknown) => (this: Element, event: Event) => unknown
    fn = factory(legacyWindow)
    compiled.set(code, fn)
  }
  return fn
}

function convertElement(el: Element): void {
  for (const attr of EVENT_ATTRS) {
    const code = el.getAttribute(attr)
    if (code === null) continue
    el.removeAttribute(attr)
    el.setAttribute(`data-legacy-${attr}`, code)
  }
}

function convertTree(root: Node): void {
  if (root.nodeType === Node.ELEMENT_NODE) convertElement(root as Element)
  const elements = root instanceof Element || root instanceof DocumentFragment
    ? root.querySelectorAll("*")
    : null
  elements?.forEach((el) => convertElement(el))
}

function invokeInline(event: Event, attr: string): void {
  const list = event.composedPath ? event.composedPath() : []
  const nodes: Element[] = []
  if (list.length) {
    for (const node of list) {
      if (node instanceof Element) nodes.push(node)
    }
  } else {
    let node = event.target instanceof Element ? event.target : null
    while (node) {
      nodes.push(node)
      node = node.parentElement
    }
  }
  for (const el of nodes) {
    const code = el.getAttribute(`data-legacy-${attr}`)
    if (!code) continue
    let result: unknown
    try {
      result = compile(code).call(el, event)
    } catch (error) {
      console.error(`[legacy-inline] ${attr}:`, error)
    }
    if (result === false) event.preventDefault()
    if (event.cancelBubble) break
  }
}

let installed = false

export function installLegacyInlineHandlers(): void {
  if (installed) return
  installed = true

  convertTree(document.documentElement)

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "childList") {
        mutation.addedNodes.forEach((node) => convertTree(node))
      } else if (mutation.type === "attributes" && mutation.target instanceof Element) {
        convertElement(mutation.target)
      }
    }
  })
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: EVENT_ATTRS,
  })

  for (const attr of EVENT_ATTRS) {
    const name = attr.slice(2)
    document.addEventListener(
      name,
      (event) => invokeInline(event, attr),
      NON_BUBBLING.has(name) ? true : false
    )
  }
}
