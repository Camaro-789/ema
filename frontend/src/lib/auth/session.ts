/**
 * Sesión de autenticación tipada (sustituye a frontend/js/auth-client.js).
 *
 * - Guarda el token en localStorage y lo inyecta en las llamadas `/api/`.
 * - Estado reactivo mediante suscripción (sin eventos globales).
 * - Reacciona a 401 marcando la sesión como requerida.
 */
export interface AuthUser {
  username?: string
  rol?: string
  nombre?: string
  [key: string]: unknown
}

export interface AuthState {
  checking: boolean
  required: boolean
  authEnabled: boolean
  usuario: AuthUser | null
}

const TOKEN_KEY = "fibermap-auth-token"
const ROLES_ESCRITURA = ["admin", "ingeniero", "supervisor", "tecnico"]
const nativeFetch = globalThis.fetch.bind(globalThis)

let state: AuthState = {
  checking: true,
  required: false,
  authEnabled: true,
  usuario: null,
}
const listeners = new Set<(state: AuthState) => void>()
let fetchInstalled = false
let bootstrapStarted = false

function notify(): void {
  listeners.forEach((listener) => listener(state))
}

function setState(patch: Partial<AuthState>): void {
  state = { ...state, ...patch }
  notify()
}

function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || ""
  } catch {
    return ""
  }
}

function setToken(token: string): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* almacenamiento no disponible */
  }
}

function clearToken(): void {
  setToken("")
}

function rolActual(): string {
  if (!state.authEnabled) return "admin"
  return String(state.usuario?.rol || "").toLowerCase() || "anon"
}

function aplicarRol(): void {
  try {
    document.documentElement.dataset.rol = rolActual()
  } catch {
    /* documento aún no listo */
  }
}

function avisarLogin(): void {
  setState({ checking: false, required: true, usuario: null })
  aplicarRol()
}

function avisarListo(): void {
  const usuario =
    !state.authEnabled && !state.usuario
      ? { username: "desarrollo", rol: "admin", nombre: "Modo desarrollo" }
      : state.usuario
  setState({ checking: false, required: false, usuario })
  aplicarRol()
}

/**
 * Parchea `fetch` una sola vez para añadir `Authorization` y capturar 401.
 * Es una integración de red, no un puente de UI: no expone globals nuevos.
 */
export function installAuthFetch(): void {
  if (fetchInstalled) return
  fetchInstalled = true
  globalThis.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
    const token = getToken()
    let opciones: RequestInit = init || {}
    if (token && url.includes("/api/")) {
      const headers = new Headers(
        opciones.headers ||
          (typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined)
      )
      if (!headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`)
      opciones = { ...opciones, headers }
    }
    return nativeFetch(input, opciones).then((respuesta) => {
      if (
        respuesta.status === 401 &&
        url.includes("/api/") &&
        !url.includes("/api/auth/login")
      ) {
        if (url.includes("/api/auth/me")) clearToken()
        avisarLogin()
      }
      return respuesta
    })
  }
}

export async function bootstrapAuth(): Promise<void> {
  if (bootstrapStarted) return
  bootstrapStarted = true
  try {
    const respuesta = await nativeFetch("/api/config/flags", { cache: "no-store" })
    if (respuesta.ok) {
      const flags = await respuesta.json()
      setState({ authEnabled: flags.auth_enabled !== false })
    }
  } catch {
    setState({ authEnabled: true })
  }

  if (!state.authEnabled) {
    avisarListo()
    return
  }

  if (!getToken()) {
    avisarLogin()
    return
  }

  try {
    const respuesta = await nativeFetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${getToken()}` },
    })
    if (respuesta.ok) {
      try {
        const usuario = await respuesta.json()
        setState({ usuario })
      } catch {
        setState({ usuario: null })
      }
      avisarListo()
      return
    }
  } catch {
    /* token inválido o red caída */
  }

  clearToken()
  avisarLogin()
}

function logout(): void {
  setState({ usuario: null })
  clearToken()
  window.location.reload()
}

export const authSession = {
  getState(): AuthState {
    return state
  },

  subscribe(listener: (state: AuthState) => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  getToken,
  setToken,
  clearToken,
  getUser: () => state.usuario,
  getRol: rolActual,
  canWrite: () => ROLES_ESCRITURA.includes(rolActual()),
  isChecking: () => state.checking,
  isRequired: () => state.required,
  isEnabled: () => state.authEnabled,
  logout,
}
