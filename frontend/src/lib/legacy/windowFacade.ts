/**
 * Adaptador interno de `window` para los motores legacy empaquetados.
 *
 * Los scripts clásicos de `frontend/js/**` se concatenan en un único ámbito y
 * reciben este objeto como parámetro `window`. Así siguen usando sus contratos
 * históricos de los motores (`FTTHMapa`, `ShadcnIslands`, `currentProjectId`,
 * …) sin escribir nada en el `window` real del navegador.
 *
 * - Las escrituras viven en un almacén interno (cero globals reales).
 * - Los eventos internos se enrutan al bus `appEvents`.
 * - Los eventos del navegador (resize, beforeunload, online…) sí van al window real.
 * - El proyecto activo delega en `currentProject`.
 */
import { appEvents } from "@/lib/events/appEvents"
import { currentProject } from "@/lib/project/currentProject"

const REAL_EVENT_NAMES = new Set([
  "DOMContentLoaded",
  "resize",
  "beforeunload",
  "unload",
  "message",
  "online",
  "offline",
  "load",
  "blur",
  "focus",
  "storage",
  "pageshow",
  "pagehide",
])

const realWindow: Window = window
const store: Record<PropertyKey, unknown> = Object.create(null)

function isConstructor(value: unknown): boolean {
  if (typeof value !== "function") return false
  try {
    return /^class\s/.test(Function.prototype.toString.call(value))
  } catch {
    return false
  }
}

function realValue(prop: PropertyKey): unknown {
  const value = Reflect.get(realWindow, prop, realWindow)
  if (typeof value === "function" && !isConstructor(value)) {
    const name = typeof prop === "string" ? prop : ""
    // Los constructores no se bindean; los métodos nativos sí para no perder su brand.
    if (!/^[A-Z]/.test(name)) return value.bind(realWindow)
  }
  return value
}

function eventMethod(method: "addEventListener" | "removeEventListener" | "dispatchEvent") {
  return (...args: unknown[]) => {
    if (method === "dispatchEvent") {
      const event = args[0] as Event
      if (event && REAL_EVENT_NAMES.has(event.type)) {
        return realWindow.dispatchEvent(event)
      }
      return appEvents.dispatchEvent(event)
    }
    const name = String(args[0] || "")
    const listener = args[1] as EventListenerOrEventListenerObject
    const options = args[2] as boolean | AddEventListenerOptions | undefined
    if (REAL_EVENT_NAMES.has(name)) {
      realWindow[method](name, listener, options)
    } else {
      appEvents[method](name, listener as EventListener, options)
    }
  }
}

const addEventListener = eventMethod("addEventListener")
const removeEventListener = eventMethod("removeEventListener")
const dispatchEvent = eventMethod("dispatchEvent")

function createFacade(): LegacyWindow {
  const proxy = new Proxy(store, {
    get(_target, prop) {
      if (
        prop === "window" ||
        prop === "self" ||
        prop === "globalThis" ||
        prop === "top" ||
        prop === "parent" ||
        prop === "frames"
      ) {
        return proxy
      }
      if (prop === "addEventListener") return addEventListener
      if (prop === "removeEventListener") return removeEventListener
      if (prop === "dispatchEvent") return dispatchEvent
      if (prop === "currentProjectId") return currentProject.getId()
      if (prop === "currentProjectName") return currentProject.getName()
      if (prop in store) return store[prop]
      return realValue(prop)
    },
    set(_target, prop, value) {
      if (prop === "currentProjectId") {
        currentProject.setId(value == null || value === "" ? null : Number(value))
        return true
      }
      if (prop === "currentProjectName") {
        currentProject.setName(String(value || ""))
        return true
      }
      if (prop === "location") {
        try {
          realWindow.location.href = String(value)
        } catch {
          /* noop */
        }
        return true
      }
      store[prop] = value
      return true
    },
    has(_target, prop) {
      if (prop in store) return true
      if (
        prop === "window" ||
        prop === "self" ||
        prop === "globalThis" ||
        prop === "top" ||
        prop === "parent" ||
        prop === "frames" ||
        prop === "currentProjectId" ||
        prop === "currentProjectName"
      ) {
        return true
      }
      return prop in realWindow
    },
    deleteProperty(_target, prop) {
      delete store[prop]
      return true
    },
    ownKeys() {
      return Reflect.ownKeys(store)
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (prop in store) {
        return { configurable: true, enumerable: true, writable: true, value: store[prop] }
      }
      return undefined
    },
  })
  return proxy as LegacyWindow
}

/** Ventana interna que reciben los legados. Nunca es el `window` real. */
export type LegacyWindow = Record<PropertyKey, unknown> & {
  addEventListener: typeof addEventListener
  removeEventListener: typeof removeEventListener
  dispatchEvent: typeof dispatchEvent
  currentProjectId?: number | null
  currentProjectName?: string
}

export const legacyWindow: LegacyWindow = createFacade()

