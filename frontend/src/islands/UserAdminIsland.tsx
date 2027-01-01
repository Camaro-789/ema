import React, { useCallback, useEffect, useState } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  IconCheck as Check,
  IconKey as KeyRound,
  IconLoader as Loader2,
  IconRefresh as RefreshCw,
  IconDelete as Trash2,
  IconUserPlus as UserPlus,
  IconUsers as Users,
  IconBuilding as Building2,
} from "@/lib/ui/icons"

export interface UsuarioAdmin {
  id: number
  tenant_id: number
  username: string
  email?: string | null
  nombre?: string | null
  rol: string
  activo: boolean
  creado_en?: string | null
  ultimo_acceso?: string | null
}

type CambiosUsuario = Partial<Pick<UsuarioAdmin, "nombre" | "email" | "rol" | "activo">> & {
  password?: string
}

const ROLES = [
  { value: "admin", label: "Administrador" },
  { value: "ingeniero", label: "Ingeniero" },
  { value: "tecnico", label: "Técnico" },
  { value: "supervisor", label: "Supervisor" },
  { value: "lectura", label: "Solo lectura" },
]

function rolLabel(rol: string) {
  return ROLES.find((r) => r.value === rol)?.label || rol
}

function fecha(valor?: string | null) {
  if (!valor) return "—"
  const d = new Date(valor)
  return Number.isNaN(d.getTime()) ? valor : d.toLocaleString("es-VE")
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

export interface UserAdminIslandProps {
  open: boolean
  onClose: () => void
  currentUserId?: number
}

interface Empresa {
  id: number
  nombre: string
  activo: boolean
  creado_en?: string | null
}

interface ApiKey {
  id: number
  tenant_id: number
  nombre: string
  prefijo: string
  rol: string
  activo: boolean
  creado_en?: string | null
  ultimo_uso?: string | null
}

export const UserAdminIsland: React.FC<UserAdminIslandProps> = ({
  open,
  onClose,
  currentUserId,
}) => {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null)

  const [nuevo, setNuevo] = useState({
    username: "",
    nombre: "",
    email: "",
    rol: "lectura",
    password: "",
  })

  const [resetUser, setResetUser] = useState<UsuarioAdmin | null>(null)
  const [resetPass, setResetPass] = useState("")
  const [borrarUser, setBorrarUser] = useState<UsuarioAdmin | null>(null)

  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [puedeEmpresas, setPuedeEmpresas] = useState(false)
  const [nuevaEmpresa, setNuevaEmpresa] = useState("")
  const [empresaSaving, setEmpresaSaving] = useState(false)

  const [apiKeys, setApiKeys] = useState<ApiKey[]>([])
  const [puedeApiKeys, setPuedeApiKeys] = useState(false)
  const [keyNombre, setKeyNombre] = useState("Integración")
  const [keyRol, setKeyRol] = useState("lectura")
  const [claveNueva, setClaveNueva] = useState("")
  const [keySaving, setKeySaving] = useState(false)

  const cargar = useCallback(async () => {
    setLoading(true)
    setFeedback(null)
    try {
      const data = await jsonFetch<UsuarioAdmin[]>("/api/auth/usuarios")
      setUsuarios(Array.isArray(data) ? data : [])
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) void cargar()
    })
    return () => {
      cancelled = true
    }
  }, [open, cargar])

  const cargarEmpresas = useCallback(async () => {
    try {
      const res = await fetch("/api/tenants", { cache: "no-store" })
      if (res.status === 403) {
        setPuedeEmpresas(false)
        return
      }
      const data = await res.json().catch(() => [])
      if (!res.ok) throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
      setEmpresas(Array.isArray(data) ? data : [])
      setPuedeEmpresas(true)
    } catch {
      setPuedeEmpresas(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) void cargarEmpresas()
    })
    return () => {
      cancelled = true
    }
  }, [open, cargarEmpresas])

  const crearEmpresa = async (e: React.FormEvent) => {
    e.preventDefault()
    const nombre = nuevaEmpresa.trim()
    if (!nombre) return
    setEmpresaSaving(true)
    setFeedback(null)
    try {
      await jsonFetch<Empresa>("/api/tenants", {
        method: "POST",
        body: JSON.stringify({ nombre }),
      })
      setNuevaEmpresa("")
      setFeedback({ type: "ok", msg: "Empresa creada." })
      await cargarEmpresas()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setEmpresaSaving(false)
    }
  }

  const alternarEmpresa = async (empresa: Empresa) => {
    setEmpresaSaving(true)
    setFeedback(null)
    try {
      await jsonFetch<Empresa>(`/api/tenants/${empresa.id}`, {
        method: "PATCH",
        body: JSON.stringify({ activo: !empresa.activo }),
      })
      await cargarEmpresas()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setEmpresaSaving(false)
    }
  }

  const cargarApiKeys = useCallback(async () => {
    try {
      const res = await fetch("/api/api-keys", { cache: "no-store" })
      if (res.status === 403) {
        setPuedeApiKeys(false)
        return
      }
      const data = await res.json().catch(() => [])
      if (!res.ok) throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
      setApiKeys(Array.isArray(data) ? data : [])
      setPuedeApiKeys(true)
    } catch {
      setPuedeApiKeys(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) void cargarApiKeys()
    })
    return () => {
      cancelled = true
    }
  }, [open, cargarApiKeys])

  const crearApiKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!keyNombre.trim()) return
    setKeySaving(true)
    setFeedback(null)
    setClaveNueva("")
    try {
      const data = await jsonFetch<ApiKey & { clave: string }>("/api/api-keys", {
        method: "POST",
        body: JSON.stringify({ nombre: keyNombre.trim(), rol: keyRol }),
      })
      setClaveNueva(data.clave)
      setFeedback({ type: "ok", msg: "Clave creada. Cópiala ahora: no se volverá a mostrar." })
      await cargarApiKeys()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setKeySaving(false)
    }
  }

  const revocarApiKey = async (key: ApiKey) => {
    setKeySaving(true)
    setFeedback(null)
    try {
      await jsonFetch(`/api/api-keys/${key.id}`, { method: "DELETE" })
      setFeedback({ type: "ok", msg: "Clave revocada." })
      await cargarApiKeys()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setKeySaving(false)
    }
  }

  const crear = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      await jsonFetch<UsuarioAdmin>("/api/auth/usuarios", {
        method: "POST",
        body: JSON.stringify({
          username: nuevo.username.trim(),
          nombre: nuevo.nombre.trim() || null,
          email: nuevo.email.trim() || null,
          rol: nuevo.rol,
          password: nuevo.password,
        }),
      })
      setNuevo({ username: "", nombre: "", email: "", rol: "lectura", password: "" })
      setFeedback({ type: "ok", msg: "Usuario creado." })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const actualizar = async (u: UsuarioAdmin, cambios: CambiosUsuario): Promise<boolean> => {
    setSaving(true)
    setFeedback(null)
    try {
      const actualizado = await jsonFetch<UsuarioAdmin>(`/api/auth/usuarios/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify(cambios),
      })
      setUsuarios((prev) => prev.map((x) => (x.id === actualizado.id ? actualizado : x)))
      setFeedback({ type: "ok", msg: "Usuario actualizado." })
      return true
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
      await cargar()
      return false
    } finally {
      setSaving(false)
    }
  }

  const resetPassword = async () => {
    if (!resetUser) return
    setFeedback(null)
    const ok = await actualizar(resetUser, { password: resetPass })
    if (ok) {
      setResetUser(null)
      setResetPass("")
    }
  }

  const eliminar = async () => {
    if (!borrarUser) return
    setSaving(true)
    setFeedback(null)
    try {
      await jsonFetch(`/api/auth/usuarios/${borrarUser.id}`, { method: "DELETE" })
      setBorrarUser(null)
      setFeedback({ type: "ok", msg: "Usuario eliminado." })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <WindowShell
        open={open}
        onClose={onClose}
        title="Usuarios y roles"
        subtitle="Usuarios, roles, empresas y claves de API"
        icon={<Users className="w-4 h-4 text-[#38bdf8] shrink-0" />}
        backdrop
        defaultWidth="760px"
        feedback={feedback}
        headerActions={
          <button
            type="button"
            onClick={cargar}
            disabled={loading}
            className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-white/20 transition-colors"
            title="Recargar"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
        footerLeft={<span>{usuarios.length} usuario(s)</span>}
      >
        <div className="p-4 bg-white space-y-4">
          <form onSubmit={crear} className="border border-[#e3e3e3] bg-[#fafafa] p-3 space-y-2">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#0085c8]">
              <UserPlus className="w-3.5 h-3.5" /> Nuevo usuario
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={nuevo.username}
                onChange={(e) => setNuevo({ ...nuevo, username: e.target.value })}
                placeholder="usuario"
                className="h-8 text-xs rounded-none border-[#cbd5e1]"
                required
                minLength={3}
              />
              <Input
                value={nuevo.nombre}
                onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                placeholder="Nombre visible"
                className="h-8 text-xs rounded-none border-[#cbd5e1]"
              />
              <Input
                type="email"
                value={nuevo.email}
                onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })}
                placeholder="email (opcional)"
                className="h-8 text-xs rounded-none border-[#cbd5e1]"
              />
              <Input
                type="password"
                value={nuevo.password}
                onChange={(e) => setNuevo({ ...nuevo, password: e.target.value })}
                placeholder="Contraseña (mín. 8)"
                className="h-8 text-xs rounded-none border-[#cbd5e1]"
                required
                minLength={8}
              />
              <div className="col-span-2 flex gap-2">
                <Select value={nuevo.rol} onValueChange={(v) => setNuevo({ ...nuevo, rol: v })}>
                  <SelectTrigger className="h-8 text-xs rounded-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="submit"
                  size="sm"
                  disabled={saving || !nuevo.username.trim() || nuevo.password.length < 8}
                  className="h-8 px-3 text-xs rounded-none bg-[#0f172a] hover:bg-slate-800 text-white"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                  Crear
                </Button>
              </div>
            </div>
          </form>

          <div className="border border-[#e3e3e3] overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f1f5f9] text-[#475569]">
                <tr>
                  <th className="px-3 py-2 font-bold">Usuario</th>
                  <th className="px-3 py-2 font-bold">Rol</th>
                  <th className="px-3 py-2 font-bold">Estado</th>
                  <th className="px-3 py-2 font-bold">Último acceso</th>
                  <th className="px-3 py-2 font-bold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-[#64748b]">
                      <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                      Cargando usuarios...
                    </td>
                  </tr>
                ) : usuarios.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-[#64748b]">
                      No hay usuarios.
                    </td>
                  </tr>
                ) : (
                  usuarios.map((u) => (
                    <tr key={u.id} className="border-t border-[#e3e3e3] hover:bg-[#f8fafc]">
                      <td className="px-3 py-2">
                        <div className="font-bold text-[#0f172a]">{u.username}</div>
                        <div className="text-[10px] text-[#64748b]">
                          {u.nombre || "—"}{u.email ? ` · ${u.email}` : ""}
                        </div>
                      </td>
                      <td className="px-3 py-2 w-[150px]">
                        <Select
                          value={u.rol}
                          onValueChange={(v) => actualizar(u, { rol: v })}
                          disabled={saving || u.id === currentUserId}
                        >
                          <SelectTrigger className="h-7 text-[11px] rounded-none">
                            <SelectValue>{rolLabel(u.rol)}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {ROLES.map((r) => (
                              <SelectItem key={r.value} value={r.value}>
                                {r.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => actualizar(u, { activo: !u.activo })}
                          disabled={saving || u.id === currentUserId}
                          title={u.activo ? "Desactivar" : "Activar"}
                        >
                          <Badge
                            className={`rounded-none text-[10px] font-bold ${
                              u.activo
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-slate-100 text-slate-600 border border-slate-200"
                            }`}
                          >
                            {u.activo ? <Check className="w-3 h-3 mr-1" /> : null}
                            {u.activo ? "Activo" : "Inactivo"}
                          </Badge>
                        </button>
                      </td>
                      <td className="px-3 py-2 text-[10px] text-[#64748b] font-mono">
                        {fecha(u.ultimo_acceso)}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setResetUser(u)
                            setResetPass("")
                          }}
                          className="p-1.5 text-[#64748b] hover:text-[#0085c8]"
                          title="Cambiar contraseña"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setBorrarUser(u)}
                          disabled={u.id === currentUserId}
                          className="p-1.5 text-[#64748b] hover:text-red-600 disabled:opacity-30"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {puedeEmpresas && (
            <div className="space-y-2 pt-2 border-t border-[#e3e3e3]">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#0085c8]">
                <Building2 className="w-3.5 h-3.5" /> Empresas (multiempresa)
              </div>
              <form onSubmit={crearEmpresa} className="flex gap-2">
                <Input
                  value={nuevaEmpresa}
                  onChange={(e) => setNuevaEmpresa(e.target.value)}
                  placeholder="Nombre de la nueva empresa"
                  className="h-8 text-xs rounded-none border-[#cbd5e1]"
                  maxLength={120}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={empresaSaving || !nuevaEmpresa.trim()}
                  className="h-8 px-3 text-xs rounded-none bg-[#0f172a] hover:bg-slate-800 text-white"
                >
                  {empresaSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Building2 className="w-3.5 h-3.5" />}
                  Crear empresa
                </Button>
              </form>
              <div className="border border-[#e3e3e3] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f1f5f9] text-[#475569]">
                    <tr>
                      <th className="px-3 py-2 font-bold">#</th>
                      <th className="px-3 py-2 font-bold">Empresa</th>
                      <th className="px-3 py-2 font-bold">Estado</th>
                      <th className="px-3 py-2 font-bold text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {empresas.map((empresa) => (
                      <tr key={empresa.id} className="border-t border-[#e3e3e3] hover:bg-[#f8fafc]">
                        <td className="px-3 py-2 font-mono text-[10px] text-[#64748b]">{empresa.id}</td>
                        <td className="px-3 py-2 font-bold text-[#0f172a]">{empresa.nombre}</td>
                        <td className="px-3 py-2">
                          <Badge
                            className={`rounded-none text-[10px] font-bold ${
                              empresa.activo
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-slate-100 text-slate-600 border border-slate-200"
                            }`}
                          >
                            {empresa.activo ? "Activa" : "Inactiva"}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={empresaSaving || empresa.id === 1}
                            onClick={() => alternarEmpresa(empresa)}
                            className="rounded-none h-7 text-[11px]"
                            title={empresa.id === 1 ? "La empresa principal no puede desactivarse" : ""}
                          >
                            {empresa.activo ? "Desactivar" : "Activar"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {empresas.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-[#64748b]">
                          No hay empresas registradas.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {puedeApiKeys && (
            <div className="space-y-2 pt-2 border-t border-[#e3e3e3]">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#0085c8]">
                <KeyRound className="w-3.5 h-3.5" /> Claves de API
              </div>
              <form onSubmit={crearApiKey} className="flex flex-wrap gap-2">
                <Input
                  value={keyNombre}
                  onChange={(e) => setKeyNombre(e.target.value)}
                  placeholder="Nombre de la integración"
                  className="h-8 text-xs rounded-none border-[#cbd5e1] flex-1 min-w-[180px]"
                  maxLength={120}
                />
                <Select value={keyRol} onValueChange={setKeyRol}>
                  <SelectTrigger className="h-8 text-xs rounded-none w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="submit"
                  size="sm"
                  disabled={keySaving || !keyNombre.trim()}
                  className="h-8 px-3 text-xs rounded-none bg-[#0f172a] hover:bg-slate-800 text-white"
                >
                  {keySaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  Crear clave
                </Button>
              </form>
              {claveNueva && (
                <div className="border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900">
                  <div className="font-bold mb-1">Cópiala ahora; no se volverá a mostrar:</div>
                  <code className="block break-all font-mono text-[10px] bg-white border border-amber-200 p-1.5">
                    {claveNueva}
                  </code>
                </div>
              )}
              <div className="border border-[#e3e3e3] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f1f5f9] text-[#475569]">
                    <tr>
                      <th className="px-3 py-2 font-bold">Prefijo</th>
                      <th className="px-3 py-2 font-bold">Nombre</th>
                      <th className="px-3 py-2 font-bold">Rol</th>
                      <th className="px-3 py-2 font-bold">Último uso</th>
                      <th className="px-3 py-2 font-bold text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apiKeys.map((key) => (
                      <tr key={key.id} className="border-t border-[#e3e3e3] hover:bg-[#f8fafc]">
                        <td className="px-3 py-2 font-mono text-[10px] text-[#64748b]">{key.prefijo}</td>
                        <td className="px-3 py-2 font-bold text-[#0f172a]">{key.nombre}</td>
                        <td className="px-3 py-2">{rolLabel(key.rol)}</td>
                        <td className="px-3 py-2 text-[10px] text-[#64748b] font-mono">
                          {fecha(key.ultimo_uso)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={keySaving}
                            onClick={() => revocarApiKey(key)}
                            className="rounded-none h-7 text-[11px] text-red-600"
                          >
                            Revocar
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {apiKeys.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#64748b]">
                          No hay claves de API.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </WindowShell>

      <Dialog open={Boolean(resetUser)} onOpenChange={(v) => !v && setResetUser(null)}>
        <DialogContent className="max-w-[400px] rounded-none">
          <div className="bg-[#09192d] px-4 py-3 text-white">
            <DialogHeader>
              <DialogTitle className="text-sm text-white">Cambiar contraseña</DialogTitle>
              <DialogDescription className="text-white/60">
                {resetUser ? `Usuario: ${resetUser.username}` : ""}
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-4 space-y-3 bg-white">
            <Input
              type="password"
              value={resetPass}
              onChange={(e) => setResetPass(e.target.value)}
              placeholder="Nueva contraseña (mín. 8)"
              className="h-8 text-xs rounded-none border-[#cbd5e1]"
              minLength={8}
            />
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setResetUser(null)} className="rounded-none h-8 text-xs">
                Cancelar
              </Button>
              <Button
                size="sm"
                onClick={resetPassword}
                disabled={saving || resetPass.length < 8}
                className="rounded-none h-8 text-xs bg-[#0f172a] text-white"
              >
                Guardar
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(borrarUser)} onOpenChange={(v) => !v && setBorrarUser(null)}>
        <DialogContent className="max-w-[400px] rounded-none">
          <div className="bg-[#09192d] px-4 py-3 text-white">
            <DialogHeader>
              <DialogTitle className="text-sm text-white">Eliminar usuario</DialogTitle>
              <DialogDescription className="text-white/60">
                {borrarUser ? `¿Eliminar a ${borrarUser.username}?` : ""}
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-4 bg-white">
            <p className="text-xs text-slate-600 mb-4">
              Esta acción no se puede deshacer. El historial de auditoría se conserva.
            </p>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setBorrarUser(null)} className="rounded-none h-8 text-xs">
                Cancelar
              </Button>
              <Button
                size="sm"
                onClick={eliminar}
                disabled={saving}
                className="rounded-none h-8 text-xs bg-red-600 hover:bg-red-700 text-white"
              >
                Eliminar
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
