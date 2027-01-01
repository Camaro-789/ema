import React, { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ModalShell } from "@/components/ui/modal-shell"
import { UserAdminIsland, type UsuarioAdmin } from "@/islands/UserAdminIsland"
import {
  IconChevronDown as ChevronDown,
  IconKey as KeyRound,
  IconLoader as Loader2,
  IconLogOut as LogOut,
  IconShield as Shield,
  IconUsers as Users,
} from "@/lib/ui/icons"
import { authSession } from "@/lib/auth/session"
import { Z_CLASS } from "@/lib/ui/zLayers"

const ROL_LABEL: Record<string, string> = {
  admin: "Administrador",
  ingeniero: "Ingeniero",
  tecnico: "Técnico",
  supervisor: "Supervisor",
  lectura: "Solo lectura",
}

function iniciales(usuario: UsuarioAdmin) {
  const base = (usuario.nombre || usuario.username || "?").trim()
  const partes = base.split(/\s+/).filter(Boolean)
  if (partes.length >= 2) return (partes[0][0] + partes[1][0]).toUpperCase()
  return base.slice(0, 2).toUpperCase()
}

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
  return data as T
}

export const AuthUserIsland: React.FC = () => {
  const [usuario, setUsuario] = useState<UsuarioAdmin | null>(null)
  const [pwOpen, setPwOpen] = useState(false)
  const [usersOpen, setUsersOpen] = useState(false)
  const [actual, setActual] = useState("")
  const [nueva, setNueva] = useState("")
  const [feedback, setFeedback] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let vivo = true
    jsonFetch<UsuarioAdmin>("/api/auth/me")
      .then((u) => {
        if (vivo) setUsuario(u)
      })
      .catch(() => {
        if (vivo) setUsuario(null)
      })
    return () => {
      vivo = false
    }
  }, [])

  if (!usuario) return null

  const esDesarrollo = Number(usuario.id) === 0
  const esAdmin = usuario.rol === "admin" && !esDesarrollo

  const cambiarPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setFeedback(null)
    try {
      await jsonFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ password_actual: actual, password_nueva: nueva }),
      })
      setPwOpen(false)
      setActual("")
      setNueva("")
      setFeedback("Contraseña actualizada.")
    } catch (err) {
      setFeedback((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 h-8 pl-1 pr-2 bg-transparent hover:bg-slate-100 transition-colors"
            title={usuario.nombre || usuario.username}
          >
            <span className="w-7 h-7 rounded-full bg-[#0f172a] text-white flex items-center justify-center text-[10px] font-bold">
              {iniciales(usuario)}
            </span>
            <span className="hidden md:flex flex-col items-start leading-tight">
              <span className="text-[11px] font-bold text-slate-800 max-w-[130px] truncate">
                {esDesarrollo ? "Modo desarrollo" : usuario.nombre || usuario.username}
              </span>
              <span className="text-[9px] uppercase tracking-wider text-slate-500">
                {esDesarrollo ? "sin login" : ROL_LABEL[usuario.rol] || usuario.rol}
              </span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          className={`w-60 ${Z_CLASS.popoverElevated} rounded-none border-slate-200 p-0`}
        >
          <DropdownMenuLabel className="px-3 py-2.5 border-b border-slate-100">
            <div className="text-xs font-bold text-slate-800 truncate">{usuario.username}</div>
            <div className="text-[10px] font-normal normal-case tracking-normal text-slate-500 truncate">
              {usuario.email || "Sin email"}
            </div>
            <div className="mt-1 inline-flex items-center gap-1 text-[9px] text-sky-700">
              <Shield className="w-3 h-3" />
              {ROL_LABEL[usuario.rol] || usuario.rol}
            </div>
          </DropdownMenuLabel>

          {!esDesarrollo && (
            <DropdownMenuItem
              onSelect={() => {
                setPwOpen(true)
                setFeedback(null)
              }}
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              Cambiar contraseña
            </DropdownMenuItem>
          )}

          {esAdmin && (
            <DropdownMenuItem onSelect={() => setUsersOpen(true)}>
              <Users className="w-3.5 h-3.5 text-slate-500" />
              Usuarios y roles
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => authSession.logout()}
            className="text-red-600 focus:text-red-700 focus:bg-red-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ModalShell
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        eyebrow="Seguridad de la cuenta"
        title="Cambiar contraseña"
        icon={<KeyRound className="w-3.5 h-3.5" />}
        widthClassName="w-[420px] max-w-[95vw]"
        closeTitle="Cerrar"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPwOpen(false)}
              className="rounded-none h-8 text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="pw-change-form"
              size="sm"
              disabled={loading || nueva.length < 8}
              className="rounded-none h-8 text-xs bg-[#0f172a] text-white"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Guardar
            </Button>
          </>
        }
      >
        <form id="pw-change-form" onSubmit={cambiarPassword} className="p-4 space-y-3 bg-white">
          <div className="text-[11px] text-slate-500">
            Usuario: <span className="font-semibold text-slate-700">{usuario.username}</span>
          </div>
          <Input
            type="password"
            autoComplete="current-password"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
            placeholder="Contraseña actual"
            className="h-8 text-xs rounded-none border-[#cbd5e1]"
            required
          />
          <Input
            type="password"
            autoComplete="new-password"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            placeholder="Contraseña nueva (mín. 8)"
            className="h-8 text-xs rounded-none border-[#cbd5e1]"
            minLength={8}
            required
          />
          {feedback && <div className="text-xs text-red-600">{feedback}</div>}
        </form>
      </ModalShell>

      <UserAdminIsland
        open={usersOpen}
        onClose={() => setUsersOpen(false)}
        currentUserId={usuario.id}
      />
    </>
  )
}
