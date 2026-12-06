import React, { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, Lock, LogIn, ShieldCheck } from "lucide-react"

interface AuthApi {
  isChecking?: () => boolean
  isRequired?: () => boolean
  isEnabled?: () => boolean
  setToken?: (token: string) => void
}

function authApi(): AuthApi {
  return ((window as any).FTTHAuth || {}) as AuthApi
}

export const AuthIsland: React.FC = () => {
  const [checking, setChecking] = useState(true)
  const [required, setRequired] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const api = authApi()
    setChecking(api.isChecking ? api.isChecking() : false)
    setRequired(api.isRequired ? api.isRequired() : false)
    setEnabled(api.isEnabled ? api.isEnabled() : true)

    const onChecked = () => {
      const actual = authApi()
      setChecking(actual.isChecking ? actual.isChecking() : false)
      setRequired(actual.isRequired ? actual.isRequired() : false)
      setEnabled(actual.isEnabled ? actual.isEnabled() : true)
    }
    const onRequired = () => {
      setChecking(false)
      setRequired(true)
    }

    window.addEventListener("ftth:auth-checked", onChecked)
    window.addEventListener("ftth:auth-required", onRequired)
    return () => {
      window.removeEventListener("ftth:auth-checked", onChecked)
      window.removeEventListener("ftth:auth-required", onRequired)
    }
  }, [])

  if (!enabled || (!checking && !required)) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail || "Usuario o contraseña incorrectos.")
      }
      const data = await res.json()
      const api = authApi()
      if (api.setToken) api.setToken(data.access_token)
      else localStorage.setItem("fibermap-auth-token", data.access_token)
      window.location.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[900000] flex items-center justify-center p-4"
      style={{
        background:
          "radial-gradient(circle at 20% 0%, #123a63 0%, #09192d 45%, #050d18 100%)",
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <div className="w-full max-w-[420px] bg-white shadow-2xl border border-slate-700/40 overflow-hidden">
        <div className="bg-[#09192d] px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 flex items-center justify-center bg-sky-500/15 border border-sky-500/30 text-sky-400">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-400">
                MapOLT / FiberMap
              </div>
              <h1 className="text-lg font-bold leading-tight">Acceso al sistema</h1>
            </div>
          </div>
        </div>

        {checking ? (
          <div className="px-6 py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
            Verificando sesión...
          </div>
        ) : (
          <form onSubmit={submit} className="p-6 space-y-4">
            <p className="text-xs text-slate-500 leading-relaxed">
              Inicia sesión con tu usuario para acceder al mapa, los diagramas y la
              gestión de red.
            </p>

            <div>
              <Label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Usuario
              </Label>
              <Input
                type="text"
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-9 text-sm rounded-none border-slate-300 focus-visible:border-sky-600 focus-visible:ring-sky-600"
                placeholder="admin"
                required
              />
            </div>

            <div>
              <Label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Contraseña
              </Label>
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-9 text-sm rounded-none border-slate-300 focus-visible:border-sky-600 focus-visible:ring-sky-600"
                placeholder="••••••••"
                required
              />
            </div>

            {error && (
              <div className="px-3 py-2 text-xs bg-red-50 border border-red-200 text-red-700">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading || !username.trim() || !password}
              className="w-full h-9 rounded-none bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wider gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {loading ? "Entrando..." : "Entrar"}
            </Button>

            <div className="flex items-center gap-2 text-[10px] text-slate-400 pt-1">
              <Lock className="w-3 h-3" />
              La sesión se guarda en este navegador.
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
