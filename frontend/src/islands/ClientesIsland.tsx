import { legacy } from "@/lib/legacy/contracts"
import { layersBridge } from "@/lib/layers/layersBridge"
import { getMap } from "@/lib/map/mapService"
import React, { useCallback, useEffect, useMemo, useState } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCanWrite } from "./useCanWrite"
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
  FileText,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Users,
  Wifi,
} from "lucide-react"

export interface ClienteItem {
  id: number
  tenant_id: number
  proyecto_id: number
  codigo?: string | null
  nombre: string
  documento?: string | null
  telefono?: string | null
  email?: string | null
  direccion?: string | null
  lat?: number | null
  lon?: number | null
  estado: string
  implantado?: boolean
  certificado?: boolean
  estado_red?: string
  estado_red_label?: string
  estado_conexion?: number
  notas?: string | null
  creado_en?: string | null
  actualizado_en?: string | null
  contratos?: ContratoItem[]
  onts?: OntItem[]
}

export interface ContratoItem {
  id: number
  cliente_id: number
  plan?: string | null
  estado: string
  fecha_alta?: string | null
  fecha_baja?: string | null
  precio?: number | null
  moneda: string
  notas?: string | null
}

export interface OntItem {
  id: number
  cliente_id: number
  serie?: string | null
  modelo?: string | null
  mac?: string | null
  estado: string
  potencia_dbm?: number | null
  elemento_id?: number | null
  puerto_id?: number | null
  notas?: string | null
}

interface CtoItem {
  id: number
  nombre?: string | null
  categoria?: string | null
  numero?: number | null
  lat?: number | null
  lon?: number | null
  total: number
  libres: number
}

interface PuertoCtoItem {
  id: number
  dispositivo_id?: number | null
  direccion: string
  puerto_no: number
  etiqueta: string
  tipo_conector?: string | null
  estado: string
  disponible: boolean
  asignacion?: AsignacionItem | null
}

interface AsignacionItem {
  id: number
  cliente_id: number
  elemento_id?: number | null
  puerto_id?: number | null
  estado: string
  fecha_asignacion?: string | null
  fecha_liberacion?: string | null
  notas?: string | null
  elemento?: { id?: number | null; nombre?: string | null; categoria?: string | null }
  puerto?: { id?: number | null; etiqueta?: string | null; direccion?: string | null; puerto_no?: number | null }
}

interface ViabilidadItem extends CtoItem {
  distancia_m: number
}

interface HistorialItem {
  id: number
  usuario: string
  accion: string
  fecha?: string | null
  detalle?: string | null
}

const ESTADOS_CLIENTE = [
  { value: "prospecto", label: "Prospecto" },
  { value: "activo", label: "Activo" },
  { value: "suspendido", label: "Suspendido" },
  { value: "retirado", label: "Retirado" },
]

const ESTADOS_CONTRATO = [
  { value: "activo", label: "Activo" },
  { value: "suspendido", label: "Suspendido" },
  { value: "cancelado", label: "Cancelado" },
]

const ESTADOS_ONT = [
  { value: "instalada", label: "Instalada" },
  { value: "en_stock", label: "En stock" },
  { value: "falla", label: "Falla" },
  { value: "retirada", label: "Retirada" },
]

const FORM_CLIENTE = {
  nombre: "",
  documento: "",
  telefono: "",
  email: "",
  direccion: "",
  lat: "",
  lon: "",
  estado: "activo",
  estado_red: "implantado",
  estado_conexion: "0",
  notas: "",
  codigo: "",
}

const FORM_CONTRATO = {
  id: 0,
  plan: "",
  estado: "activo",
  fecha_alta: "",
  fecha_baja: "",
  precio: "",
  moneda: "USD",
  notas: "",
}

const FORM_ONT = {
  id: 0,
  serie: "",
  modelo: "",
  mac: "",
  estado: "instalada",
  potencia_dbm: "",
  notas: "",
}

const ACCION_HISTORIAL: Record<string, string> = {
  crear_cliente: "Cliente creado",
  crear_clientes: "Contrato u ONT creado",
  actualizar_clientes: "Cliente actualizado",
  eliminar_clientes: "Cliente eliminado",
  asignar_puerto: "Puerto asignado",
  actualizar_puerto: "Puerto actualizado",
  liberar_puerto: "Puerto liberado",
  crear_usuario: "Usuario creado",
  actualizar_usuario: "Usuario actualizado",
}

function accionLegible(accion: string) {
  return ACCION_HISTORIAL[accion] || accion.replace(/_/g, " ")
}

function fechaLegible(valor?: string | null) {
  if (!valor) return ""
  const d = new Date(valor)
  return Number.isNaN(d.getTime()) ? valor : d.toLocaleString("es-VE")
}

function estadoClienteBadge(estado: string) {
  const map: Record<string, string> = {
    prospecto: "bg-amber-50 text-amber-700 border-amber-200",
    activo: "bg-emerald-50 text-emerald-700 border-emerald-200",
    suspendido: "bg-red-50 text-red-700 border-red-200",
    retirado: "bg-slate-100 text-slate-600 border-slate-200",
  }
  const label = ESTADOS_CLIENTE.find((e) => e.value === estado)?.label || estado
  return <Badge className={`rounded-none text-[10px] font-bold border ${map[estado] || map.retirado}`}>{label}</Badge>
}

function estadoContratoBadge(estado: string) {
  const map: Record<string, string> = {
    activo: "bg-emerald-50 text-emerald-700 border-emerald-200",
    suspendido: "bg-amber-50 text-amber-700 border-amber-200",
    cancelado: "bg-slate-100 text-slate-600 border-slate-200",
  }
  const label = ESTADOS_CONTRATO.find((e) => e.value === estado)?.label || estado
  return <Badge className={`rounded-none text-[10px] font-bold border ${map[estado] || map.cancelado}`}>{label}</Badge>
}

function estadoOntBadge(estado: string) {
  const map: Record<string, string> = {
    instalada: "bg-emerald-50 text-emerald-700 border-emerald-200",
    en_stock: "bg-sky-50 text-sky-700 border-sky-200",
    falla: "bg-red-50 text-red-700 border-red-200",
    retirada: "bg-slate-100 text-slate-600 border-slate-200",
  }
  const label = ESTADOS_ONT.find((e) => e.value === estado)?.label || estado
  return <Badge className={`rounded-none text-[10px] font-bold border ${map[estado] || map.retirada}`}>{label}</Badge>
}

function estadoAsignacionBadge(estado: string) {
  const map: Record<string, string> = {
    activa: "bg-emerald-50 text-emerald-700 border-emerald-200",
    reservada: "bg-amber-50 text-amber-700 border-amber-200",
    liberada: "bg-slate-100 text-slate-600 border-slate-200",
  }
  const label = estado === "activa" ? "Activa" : estado === "reservada" ? "Reservada" : "Liberada"
  return <Badge className={`rounded-none text-[10px] font-bold border ${map[estado] || map.liberada}`}>{label}</Badge>
}

function distanciaLegible(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`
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

export interface ClientesIslandProps {
  open: boolean
  onClose: () => void
  projectId: number | null
  projectName: string
  initialClientId?: number | null
}

export const ClientesIsland: React.FC<ClientesIslandProps> = ({
  open,
  onClose,
  projectId,
  projectName,
  initialClientId,
}) => {
  const puedeEscribir = useCanWrite()
  const [clientes, setClientes] = useState<ClienteItem[]>([])
  const [pagina, setPagina] = useState(0)
  const [totalClientes, setTotalClientes] = useState(0)
  const TAMANO_PAGINA = 100
  const [cliente, setCliente] = useState<ClienteItem | null>(null)
  const [modoNuevo, setModoNuevo] = useState(false)
  const [q, setQ] = useState("")
  const [filtroEstado, setFiltroEstado] = useState("todos")
  const [tab, setTab] = useState("datos")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null)
  const [form, setForm] = useState({ ...FORM_CLIENTE })
  const [contratoForm, setContratoForm] = useState({ ...FORM_CONTRATO })
  const [ontForm, setOntForm] = useState({ ...FORM_ONT })
  const [historial, setHistorial] = useState<HistorialItem[]>([])
  const [borrar, setBorrar] = useState<{ tipo: "cliente" | "contrato" | "ont"; id: number; nombre: string } | null>(null)
  const [ctos, setCtos] = useState<CtoItem[]>([])
  const [ctoSeleccionada, setCtoSeleccionada] = useState("")
  const [puertosCto, setPuertosCto] = useState<PuertoCtoItem[]>([])
  const [asignaciones, setAsignaciones] = useState<AsignacionItem[]>([])
  const [viabilidad, setViabilidad] = useState<ViabilidadItem[]>([])
  const [formAsignacion, setFormAsignacion] = useState({
    elemento_id: "",
    puerto_id: "",
    estado: "activa",
    notas: "",
  })

  const refrescarMapa = () => {
    if (legacy.FTTHMapa && typeof legacy.FTTHMapa.cargarTodosElementos === "function") {
      void legacy.FTTHMapa.cargarTodosElementos()
    }
  }

  const cargarClientes = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setFeedback(null)
    try {
      const params = new URLSearchParams({ proyecto_id: String(projectId) })
      if (q.trim()) params.set("q", q.trim())
      if (filtroEstado !== "todos") params.set("estado", filtroEstado)
      params.set("limite", String(TAMANO_PAGINA))
      params.set("offset", String(pagina * TAMANO_PAGINA))
      const res = await fetch(`/api/clientes?${params.toString()}`, { cache: "no-store" })
      const data = await res.json().catch(() => ([]))
      if (!res.ok) throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
      setClientes(Array.isArray(data) ? data : [])
      const total = Number(res.headers.get("X-Total-Count") || (Array.isArray(data) ? data.length : 0))
      setTotalClientes(Number.isFinite(total) ? total : 0)
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setLoading(false)
    }
  }, [projectId, q, filtroEstado, pagina])

  useEffect(() => {
    setPagina(0)
  }, [q, filtroEstado])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(cargarClientes, 300)
    return () => clearTimeout(timer)
  }, [open, cargarClientes])

  useEffect(() => {
    if (!open || !projectId) {
      setCliente(null)
      setModoNuevo(false)
      setClientes([])
    }
  }, [open, projectId])

  // El panel de capas comparte el lateral derecho; al abrir clientes se cierra
  // para no tapar la ficha.
  useEffect(() => {
    if (!open) return
    layersBridge.close()
    // Panel legacy de carpetas (no es la isla React): se oculta por clase.
    document.getElementById("folders-panel")?.classList.add("hidden")
  }, [open])

  const seleccionar = async (c: ClienteItem, limpiarFeedback = true, resetTab = true) => {
    if (limpiarFeedback) setFeedback(null)
    setModoNuevo(false)
    if (resetTab) setTab("datos")
    try {
      const data = await jsonFetch<ClienteItem>(`/api/clientes/${c.id}`)
      setCliente(data)
      setForm({
        nombre: data.nombre || "",
        documento: data.documento || "",
        telefono: data.telefono || "",
        email: data.email || "",
        direccion: data.direccion || "",
        lat: data.lat != null ? String(data.lat) : "",
        lon: data.lon != null ? String(data.lon) : "",
        estado: data.estado || "activo",
        estado_red:
          data.estado_red ||
          (data.certificado
            ? "certificado"
            : data.implantado === false
              ? "no_implantado"
              : "implantado"),
        estado_conexion: String(data.estado_conexion ?? 0),
        notas: data.notas || "",
        codigo: data.codigo || "",
      })
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  useEffect(() => {
    if (!open || !initialClientId) return
    seleccionar({ id: initialClientId } as ClienteItem)
    // `seleccionar` se recrea con el render; el disparo depende del id pedido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialClientId])

  const nuevo = () => {
    setCliente(null)
    setModoNuevo(true)
    setTab("datos")
    setFeedback(null)
    setForm({ ...FORM_CLIENTE })
  }

  const guardarCliente = async () => {
    if (!projectId) return
    setSaving(true)
    setFeedback(null)
    try {
      const body = {
        nombre: form.nombre.trim(),
        documento: form.documento.trim() || null,
        telefono: form.telefono.trim() || null,
        email: form.email.trim() || null,
        direccion: form.direccion.trim() || null,
        lat: form.lat.trim() ? Number(form.lat) : null,
        lon: form.lon.trim() ? Number(form.lon) : null,
        estado: form.estado,
        implantado: form.estado_red !== "no_implantado",
        certificado: form.estado_red === "certificado",
        estado_conexion: Number(form.estado_conexion) || 0,
        notas: form.notas.trim() || null,
        codigo: form.codigo.trim() || null,
      }
      const guardado = modoNuevo
        ? await jsonFetch<ClienteItem>("/api/clientes", {
            method: "POST",
            body: JSON.stringify({ ...body, proyecto_id: projectId }),
          })
        : await jsonFetch<ClienteItem>(`/api/clientes/${cliente?.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          })
      setModoNuevo(false)
      await cargarClientes()
      refrescarMapa()
      await seleccionar(guardado, false)
      setFeedback({ type: "ok", msg: "Cliente guardado." })
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const cargarHistorial = useCallback(async (id: number) => {
    try {
      const data = await jsonFetch<HistorialItem[]>(`/api/clientes/${id}/historial`)
      setHistorial(Array.isArray(data) ? data : [])
    } catch {
      setHistorial([])
    }
  }, [])

  useEffect(() => {
    if (open && cliente && tab === "historial") cargarHistorial(cliente.id)
  }, [open, cliente, tab, cargarHistorial])

  const cargarCtos = useCallback(async () => {
    if (!projectId) return
    try {
      const data = await jsonFetch<CtoItem[]>(`/api/clientes/ctos?proyecto_id=${projectId}&solo_con_libres=true`)
      setCtos(Array.isArray(data) ? data : [])
    } catch {
      setCtos([])
    }
  }, [projectId])

  const cargarPuertosCto = useCallback(async (elementoId: number) => {
    try {
      const data = await jsonFetch<{ puertos: PuertoCtoItem[] }>(
        `/api/clientes/ctos/${elementoId}/puertos`
      )
      setPuertosCto(Array.isArray(data.puertos) ? data.puertos : [])
    } catch {
      setPuertosCto([])
    }
  }, [])

  const cargarAsignaciones = useCallback(async (clienteId: number) => {
    try {
      const data = await jsonFetch<AsignacionItem[]>(`/api/clientes/${clienteId}/puertos`)
      setAsignaciones(Array.isArray(data) ? data : [])
    } catch {
      setAsignaciones([])
    }
  }, [])

  useEffect(() => {
    if (!open || tab !== "cto" || !cliente) return
    cargarAsignaciones(cliente.id)
    cargarCtos()
  }, [open, tab, cliente, cargarAsignaciones, cargarCtos])

  useEffect(() => {
    if (!ctoSeleccionada) {
      setPuertosCto([])
      return
    }
    const id = Number(ctoSeleccionada)
    if (Number.isFinite(id)) cargarPuertosCto(id)
  }, [ctoSeleccionada, cargarPuertosCto])

  const asignarPuerto = async () => {
    if (!cliente || !formAsignacion.elemento_id || !formAsignacion.puerto_id) return
    setSaving(true)
    setFeedback(null)
    try {
      await jsonFetch(`/api/clientes/${cliente.id}/puertos`, {
        method: "POST",
        body: JSON.stringify({
          elemento_id: Number(formAsignacion.elemento_id),
          puerto_id: Number(formAsignacion.puerto_id),
          estado: formAsignacion.estado,
          notas: formAsignacion.notas.trim() || null,
        }),
      })
      setFormAsignacion({ elemento_id: formAsignacion.elemento_id, puerto_id: "", estado: "activa", notas: "" })
      await cargarAsignaciones(cliente.id)
      await cargarPuertosCto(Number(formAsignacion.elemento_id))
      await cargarCtos()
      setFeedback({ type: "ok", msg: "Puerto asignado." })
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const cambiarAsignacion = async (a: AsignacionItem, estado: "activa" | "liberada") => {
    if (!cliente) return
    setSaving(true)
    setFeedback(null)
    try {
      const url = estado === "liberada"
        ? `/api/clientes/${cliente.id}/puertos/${a.id}/liberar`
        : `/api/clientes/${cliente.id}/puertos/${a.id}`
      await jsonFetch(url, {
        method: estado === "liberada" ? "POST" : "PATCH",
        body: estado === "liberada" ? undefined : JSON.stringify({ estado }),
      })
      await cargarAsignaciones(cliente.id)
      if (ctoSeleccionada) await cargarPuertosCto(Number(ctoSeleccionada))
      await cargarCtos()
      setFeedback({ type: "ok", msg: estado === "liberada" ? "Puerto liberado." : "Reserva activada." })
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const buscarViabilidad = async () => {
    if (!cliente || !projectId || cliente.lat == null || cliente.lon == null) {
      setFeedback({ type: "err", msg: "El cliente necesita latitud y longitud para calcular viabilidad." })
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      const data = await jsonFetch<ViabilidadItem[]>(
        `/api/clientes/viabilidad?proyecto_id=${projectId}&lat=${cliente.lat}&lon=${cliente.lon}&radio_m=5000`
      )
      setViabilidad(Array.isArray(data) ? data : [])
      if (!data.length) setFeedback({ type: "err", msg: "No se encontraron CTOs con puertos libres en 5 km." })
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const guardarContrato = async () => {
    if (!cliente) return
    setSaving(true)
    setFeedback(null)
    try {
      const body = {
        plan: contratoForm.plan.trim() || null,
        estado: contratoForm.estado,
        fecha_alta: contratoForm.fecha_alta || null,
        fecha_baja: contratoForm.fecha_baja || null,
        precio: contratoForm.precio.trim() ? Number(contratoForm.precio) : null,
        moneda: contratoForm.moneda.trim() || "USD",
        notas: contratoForm.notas.trim() || null,
      }
      if (contratoForm.id) {
        await jsonFetch(`/api/clientes/${cliente.id}/contratos/${contratoForm.id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        })
      } else {
        await jsonFetch(`/api/clientes/${cliente.id}/contratos`, {
          method: "POST",
          body: JSON.stringify(body),
        })
      }
      setContratoForm({ ...FORM_CONTRATO })
      await seleccionar(cliente, false, false)
      setFeedback({ type: "ok", msg: "Contrato guardado." })
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const guardarOnt = async () => {
    if (!cliente) return
    setSaving(true)
    setFeedback(null)
    try {
      const body = {
        serie: ontForm.serie.trim() || null,
        modelo: ontForm.modelo.trim() || null,
        mac: ontForm.mac.trim() || null,
        estado: ontForm.estado,
        potencia_dbm: ontForm.potencia_dbm.trim() ? Number(ontForm.potencia_dbm) : null,
        notas: ontForm.notas.trim() || null,
      }
      if (ontForm.id) {
        await jsonFetch(`/api/clientes/${cliente.id}/onts/${ontForm.id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        })
      } else {
        await jsonFetch(`/api/clientes/${cliente.id}/onts`, {
          method: "POST",
          body: JSON.stringify(body),
        })
      }
      setOntForm({ ...FORM_ONT })
      await seleccionar(cliente, false, false)
      setFeedback({ type: "ok", msg: "ONT guardada." })
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const confirmarBorrado = async () => {
    if (!borrar) return
    setSaving(true)
    setFeedback(null)
    try {
      if (borrar.tipo === "cliente") {
        await jsonFetch(`/api/clientes/${borrar.id}`, { method: "DELETE" })
        setCliente(null)
        setModoNuevo(false)
        setForm({ ...FORM_CLIENTE })
        await cargarClientes()
        refrescarMapa()
        setFeedback({ type: "ok", msg: "Cliente eliminado." })
      } else if (borrar.tipo === "contrato" && cliente) {
        await jsonFetch(`/api/clientes/${cliente.id}/contratos/${borrar.id}`, { method: "DELETE" })
        await seleccionar(cliente, false, false)
        setFeedback({ type: "ok", msg: "Contrato eliminado." })
      } else if (borrar.tipo === "ont" && cliente) {
        await jsonFetch(`/api/clientes/${cliente.id}/onts/${borrar.id}`, { method: "DELETE" })
        await seleccionar(cliente, false, false)
        setFeedback({ type: "ok", msg: "ONT eliminada." })
      }
      setBorrar(null)
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const contratos = useMemo(() => cliente?.contratos || [], [cliente])
  const onts = useMemo(() => cliente?.onts || [], [cliente])

  return (
    <>
      <WindowShell
        open={open}
        onClose={onClose}
        title="Clientes / Abonados"
        subtitle={`Proyecto: ${projectName || `#${projectId ?? "-"}`}`}
        icon={<Users className="w-4 h-4 text-[#38bdf8] shrink-0" />}
        backdrop
        defaultWidth="1060px"
        defaultHeight="700px"
        feedback={feedback}
        footerLeft={
          <span>
            {clientes.length} cliente(s) · {cliente ? `Seleccionado: ${cliente.nombre}` : "Sin selección"}
          </span>
        }
        headerActions={
          <button
            type="button"
            onClick={cargarClientes}
            disabled={loading}
            className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-white/20 transition-colors"
            title="Recargar clientes"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      >
        <div className="flex-1 min-h-0 grid grid-cols-[300px_1fr]">
          {/* Lista */}
          <aside className="border-r border-[#e2e8f0] bg-[#f8fafc] flex flex-col min-h-0">
            <div className="p-3 border-b border-[#e2e8f0] space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-2 top-2.5" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar nombre, documento, dirección..."
                  className="h-8 pl-7 text-xs rounded-none border-[#cbd5e1]"
                />
              </div>
              <div className="flex gap-2">
                <Select value={filtroEstado} onValueChange={setFiltroEstado}>
                  <SelectTrigger className="h-8 text-xs rounded-none flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    {ESTADOS_CLIENTE.map((e) => (
                      <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  onClick={nuevo}
                  className="h-8 px-2.5 rounded-none bg-[#0f172a] hover:bg-slate-800 text-white text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {loading && clientes.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#64748b]">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                  Cargando clientes...
                </div>
              ) : clientes.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#64748b]">
                  No hay clientes en este proyecto.
                </div>
              ) : (
                clientes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => seleccionar(c)}
                    className={`w-full text-left px-3 py-2.5 border-b border-[#e2e8f0] hover:bg-white transition-colors ${
                      cliente?.id === c.id ? "bg-white border-l-2 border-l-[#0085c8]" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0f172a] truncate">{c.nombre}</span>
                      {estadoClienteBadge(c.estado)}
                    </div>
                    <div className="text-[10px] text-[#64748b] font-mono mt-0.5">{c.codigo || `#${c.id}`}</div>
                    <div className="text-[10px] text-[#64748b] truncate mt-0.5">{c.direccion || "Sin dirección"}</div>
                  </button>
                ))
              )}
            </div>
            <div className="shrink-0 border-t border-[#e2e8f0] px-3 py-1.5 flex items-center justify-between text-[10px] text-[#64748b]">
              <span>
                {totalClientes === 0
                  ? "0 clientes"
                  : `${pagina * TAMANO_PAGINA + 1}–${Math.min(
                      (pagina + 1) * TAMANO_PAGINA,
                      totalClientes,
                    )} de ${totalClientes}`}
              </span>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagina === 0 || loading}
                  onClick={() => setPagina((p) => Math.max(0, p - 1))}
                  className="h-6 px-2 rounded-none text-[10px]"
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={(pagina + 1) * TAMANO_PAGINA >= totalClientes || loading}
                  onClick={() => setPagina((p) => p + 1)}
                  className="h-6 px-2 rounded-none text-[10px]"
                >
                  Siguiente
                </Button>
              </div>
            </div>
          </aside>

          {/* Detalle */}
          <section className="flex flex-col min-h-0 bg-white">
            {!cliente && !modoNuevo ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                <Users className="w-10 h-10 text-[#cbd5e1] mb-3" />
                <div className="text-sm font-bold text-[#334155]">Selecciona un cliente</div>
                <div className="text-xs text-[#64748b] mt-1 max-w-[320px]">
                  Consulta su ficha, contratos, ONT e historial. O crea un cliente nuevo.
                </div>
                {puedeEscribir && (
                  <Button onClick={nuevo} size="sm" className="mt-4 rounded-none bg-[#0f172a] text-white text-xs h-8">
                    <Plus className="w-3.5 h-3.5" /> Nuevo cliente
                  </Button>
                )}
              </div>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-[#e2e8f0] flex items-start justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#0f172a] truncate">
                        {modoNuevo ? "Nuevo cliente" : cliente?.nombre}
                      </h3>
                      {!modoNuevo && cliente && estadoClienteBadge(cliente.estado)}
                    </div>
                    <div className="text-[10px] text-[#64748b] font-mono mt-0.5">
                      {modoNuevo ? "Se asignará un código al guardar" : cliente?.codigo || `#${cliente?.id}`}
                    </div>
                  </div>
                  {!modoNuevo && cliente && (
                    <div className="flex items-center gap-1 shrink-0">
                      {cliente.lat != null && cliente.lon != null && (
                        <button
                          type="button"
                          onClick={() => {
                            const mapa = getMap()
                            if (mapa) {
                              mapa.flyTo({ center: [Number(cliente.lon), Number(cliente.lat)], zoom: 18 })
                            }
                            onClose()
                          }}
                          className="p-1.5 text-[#64748b] hover:text-[#0085c8]"
                          title="Ver en el mapa"
                        >
                          <MapPin className="w-4 h-4" />
                        </button>
                      )}
                      {puedeEscribir && (
                        <button
                          type="button"
                          onClick={() => setBorrar({ tipo: "cliente", id: cliente.id, nombre: cliente.nombre })}
                          className="p-1.5 text-[#64748b] hover:text-red-600"
                          title="Eliminar cliente"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <Tabs value={tab} onValueChange={setTab} className="flex-1 flex flex-col min-h-0">
                  <TabsList className="mx-4 mt-2 justify-start rounded-none bg-[#f1f5f9] p-1 border border-[#e2e8f0] shrink-0">
                    <TabsTrigger value="datos" className="rounded-none text-xs">Datos</TabsTrigger>
                    <TabsTrigger value="contratos" className="rounded-none text-xs" disabled={modoNuevo}>
                      Contratos ({contratos.length})
                    </TabsTrigger>
                    <TabsTrigger value="onts" className="rounded-none text-xs" disabled={modoNuevo}>
                      ONT ({onts.length})
                    </TabsTrigger>
                    <TabsTrigger value="cto" className="rounded-none text-xs" disabled={modoNuevo}>
                      CTO / Puerto
                    </TabsTrigger>
                    <TabsTrigger value="historial" className="rounded-none text-xs" disabled={modoNuevo}>
                      Historial
                    </TabsTrigger>
                  </TabsList>

                  <div className="flex-1 overflow-y-auto p-4">
                    <TabsContent value="datos" className="m-0">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Nombre *</label>
                          <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1]" placeholder="Nombre completo o razón social" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Documento</label>
                          <Input value={form.documento} onChange={(e) => setForm({ ...form, documento: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1]" placeholder="V-12345678" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Código</label>
                          <Input value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1] font-mono" placeholder="Automático" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Teléfono</label>
                          <Input value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1]" placeholder="0414-0000000" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Email</label>
                          <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1]" placeholder="cliente@correo.com" />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Dirección</label>
                          <Input value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1]" placeholder="Calle, número, sector" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Latitud</label>
                          <Input value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1] font-mono" placeholder="7.766" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Longitud</label>
                          <Input value={form.lon} onChange={(e) => setForm({ ...form, lon: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1] font-mono" placeholder="-72.225" />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Estado</label>
                          <Select value={form.estado} onValueChange={(v) => setForm({ ...form, estado: v })}>
                            <SelectTrigger className="h-8 text-xs rounded-none">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ESTADOS_CLIENTE.map((e) => (
                                <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Estado de red (OZMap)</label>
                          <Select value={form.estado_red} onValueChange={(v) => setForm({ ...form, estado_red: v })}>
                            <SelectTrigger className="h-8 text-xs rounded-none">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="no_implantado">No implantado</SelectItem>
                              <SelectItem value="implantado">Implantado</SelectItem>
                              <SelectItem value="certificado">Certificado</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Conexión de red</label>
                          <Select value={form.estado_conexion} onValueChange={(v) => setForm({ ...form, estado_conexion: v })}>
                            <SelectTrigger className="h-8 text-xs rounded-none">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="0">OK</SelectItem>
                              <SelectItem value="1">ERROR</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Notas</label>
                          <Textarea value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })}
                                    rows={3} className="text-xs rounded-none border-[#cbd5e1]" placeholder="Observaciones del cliente..." />
                        </div>
                      </div>
                      <div className="flex justify-end mt-4">
                        <Button onClick={guardarCliente} disabled={!puedeEscribir || saving || !form.nombre.trim()}
                                className="rounded-none h-8 px-4 text-xs bg-[#0085c8] hover:bg-[#006fa8] text-white font-semibold">
                          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                          Guardar cliente
                        </Button>
                      </div>
                    </TabsContent>

                    <TabsContent value="contratos" className="m-0 space-y-3">
                      <div className="border border-[#e2e8f0] bg-[#f8fafc] p-3">
                        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#0085c8] mb-2">
                          <FileText className="w-3.5 h-3.5" />
                          {contratoForm.id ? "Editar contrato" : "Nuevo contrato"}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div className="col-span-2">
                            <Input value={contratoForm.plan} onChange={(e) => setContratoForm({ ...contratoForm, plan: e.target.value })}
                                   placeholder="Plan (ej. Fibra 300 Mbps)" className="h-8 text-xs rounded-none border-[#cbd5e1]" />
                          </div>
                          <Select value={contratoForm.estado} onValueChange={(v) => setContratoForm({ ...contratoForm, estado: v })}>
                            <SelectTrigger className="h-8 text-xs rounded-none">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ESTADOS_CONTRATO.map((e) => (
                                <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Input type="date" value={contratoForm.fecha_alta} onChange={(e) => setContratoForm({ ...contratoForm, fecha_alta: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1]" />
                          <Input type="date" value={contratoForm.fecha_baja} onChange={(e) => setContratoForm({ ...contratoForm, fecha_baja: e.target.value })}
                                 className="h-8 text-xs rounded-none border-[#cbd5e1]" />
                          <div className="flex gap-1">
                            <Input value={contratoForm.precio} onChange={(e) => setContratoForm({ ...contratoForm, precio: e.target.value })}
                                   placeholder="Precio" className="h-8 text-xs rounded-none border-[#cbd5e1]" />
                            <Input value={contratoForm.moneda} onChange={(e) => setContratoForm({ ...contratoForm, moneda: e.target.value })}
                                   placeholder="USD" className="h-8 w-16 text-xs rounded-none border-[#cbd5e1] font-mono" />
                          </div>
                          <div className="col-span-3">
                            <Textarea value={contratoForm.notas} onChange={(e) => setContratoForm({ ...contratoForm, notas: e.target.value })}
                                      rows={2} className="text-xs rounded-none border-[#cbd5e1]" placeholder="Notas del contrato..." />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2 mt-2">
                          {contratoForm.id ? (
                            <Button variant="outline" size="sm" onClick={() => setContratoForm({ ...FORM_CONTRATO })}
                                    className="rounded-none h-8 text-xs">Cancelar</Button>
                          ) : null}
                          <Button onClick={guardarContrato} disabled={!puedeEscribir || saving}
                                  className="rounded-none h-8 px-3 text-xs bg-[#0f172a] text-white">
                            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            Guardar
                          </Button>
                        </div>
                      </div>

                      <div className="border border-[#e2e8f0]">
                        {contratos.length === 0 ? (
                          <div className="p-6 text-center text-xs text-[#64748b]">Sin contratos registrados.</div>
                        ) : (
                          contratos.map((c) => (
                            <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2 border-b border-[#e2e8f0] last:border-b-0">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#0f172a] truncate">{c.plan || "Sin plan"}</div>
                                <div className="text-[10px] text-[#64748b] font-mono">
                                  {c.precio != null ? `${c.precio} ${c.moneda}` : "Sin precio"}
                                  {c.fecha_alta ? ` · alta ${c.fecha_alta}` : ""}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {estadoContratoBadge(c.estado)}
                                <button type="button" className="p-1 text-[#64748b] hover:text-[#0085c8]" title="Editar"
                                        onClick={() => setContratoForm({
                                          id: c.id, plan: c.plan || "", estado: c.estado,
                                          fecha_alta: c.fecha_alta || "", fecha_baja: c.fecha_baja || "",
                                          precio: c.precio != null ? String(c.precio) : "",
                                          moneda: c.moneda || "USD", notas: c.notas || "",
                                        })}>
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" className="p-1 text-[#64748b] hover:text-red-600" title="Eliminar"
                                        onClick={() => setBorrar({ tipo: "contrato", id: c.id, nombre: c.plan || `Contrato #${c.id}` })}>
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </TabsContent>

                    <TabsContent value="onts" className="m-0 space-y-3">
                      <div className="border border-[#e2e8f0] bg-[#f8fafc] p-3">
                        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#0085c8] mb-2">
                          <Wifi className="w-3.5 h-3.5" />
                          {ontForm.id ? "Editar ONT/ONU" : "Nueva ONT/ONU"}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <Input value={ontForm.serie} onChange={(e) => setOntForm({ ...ontForm, serie: e.target.value })}
                                 placeholder="Serie" className="h-8 text-xs rounded-none border-[#cbd5e1] font-mono" />
                          <Input value={ontForm.modelo} onChange={(e) => setOntForm({ ...ontForm, modelo: e.target.value })}
                                 placeholder="Modelo" className="h-8 text-xs rounded-none border-[#cbd5e1]" />
                          <Input value={ontForm.mac} onChange={(e) => setOntForm({ ...ontForm, mac: e.target.value })}
                                 placeholder="MAC" className="h-8 text-xs rounded-none border-[#cbd5e1] font-mono" />
                          <Select value={ontForm.estado} onValueChange={(v) => setOntForm({ ...ontForm, estado: v })}>
                            <SelectTrigger className="h-8 text-xs rounded-none">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ESTADOS_ONT.map((e) => (
                                <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Input value={ontForm.potencia_dbm} onChange={(e) => setOntForm({ ...ontForm, potencia_dbm: e.target.value })}
                                 placeholder="Potencia dBm" className="h-8 text-xs rounded-none border-[#cbd5e1] font-mono" />
                          <div className="text-[10px] text-[#64748b] flex items-center px-1">
                            CTO/puerto se asigna en Fase 3
                          </div>
                          <div className="col-span-3">
                            <Textarea value={ontForm.notas} onChange={(e) => setOntForm({ ...ontForm, notas: e.target.value })}
                                      rows={2} className="text-xs rounded-none border-[#cbd5e1]" placeholder="Notas de la ONT..." />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2 mt-2">
                          {ontForm.id ? (
                            <Button variant="outline" size="sm" onClick={() => setOntForm({ ...FORM_ONT })}
                                    className="rounded-none h-8 text-xs">Cancelar</Button>
                          ) : null}
                          <Button onClick={guardarOnt} disabled={!puedeEscribir || saving}
                                  className="rounded-none h-8 px-3 text-xs bg-[#0f172a] text-white">
                            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            Guardar
                          </Button>
                        </div>
                      </div>

                      <div className="border border-[#e2e8f0]">
                        {onts.length === 0 ? (
                          <div className="p-6 text-center text-xs text-[#64748b]">Sin ONT registradas.</div>
                        ) : (
                          onts.map((o) => (
                            <div key={o.id} className="flex items-center justify-between gap-3 px-3 py-2 border-b border-[#e2e8f0] last:border-b-0">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#0f172a] font-mono truncate">{o.serie || "Sin serie"}</div>
                                <div className="text-[10px] text-[#64748b] font-mono">
                                  {o.modelo || "Sin modelo"} · {o.mac || "Sin MAC"}
                                  {o.potencia_dbm != null ? ` · ${o.potencia_dbm} dBm` : ""}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {estadoOntBadge(o.estado)}
                                <button type="button" className="p-1 text-[#64748b] hover:text-[#0085c8]" title="Editar"
                                        onClick={() => setOntForm({
                                          id: o.id, serie: o.serie || "", modelo: o.modelo || "", mac: o.mac || "",
                                          estado: o.estado, potencia_dbm: o.potencia_dbm != null ? String(o.potencia_dbm) : "",
                                          notas: o.notas || "",
                                        })}>
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" className="p-1 text-[#64748b] hover:text-red-600" title="Eliminar"
                                        onClick={() => setBorrar({ tipo: "ont", id: o.id, nombre: o.serie || `ONT #${o.id}` })}>
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </TabsContent>

                    <TabsContent value="cto" className="m-0 space-y-3">
                      <div className="border border-[#e2e8f0]">
                        <div className="px-3 py-2 bg-[#f1f5f9] border-b border-[#e2e8f0] flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                            <Wifi className="w-3.5 h-3.5 text-[#0085c8]" />
                            Puertos asignados
                          </span>
                          <span className="text-[10px] text-[#64748b]">
                            {asignaciones.filter((a) => a.estado !== "liberada").length} activo(s)
                          </span>
                        </div>
                        {asignaciones.length === 0 ? (
                          <div className="p-6 text-center text-xs text-[#64748b]">
                            Este cliente no tiene puertos asignados.
                          </div>
                        ) : (
                          asignaciones.map((a) => (
                            <div key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 border-b border-[#e2e8f0] last:border-b-0">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#0f172a]">
                                  {a.elemento?.nombre || `CTO #${a.elemento_id || "-"}`}
                                  <span className="font-mono text-[#0085c8]"> · {a.puerto?.etiqueta || `#${a.puerto_id || "-"}`}</span>
                                </div>
                                <div className="text-[10px] text-[#64748b] font-mono">
                                  {a.fecha_asignacion ? fechaLegible(a.fecha_asignacion) : ""}
                                  {a.fecha_liberacion ? ` · liberado ${fechaLegible(a.fecha_liberacion)}` : ""}
                                  {a.notas ? ` · ${a.notas}` : ""}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {estadoAsignacionBadge(a.estado)}
                                {a.estado === "reservada" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => cambiarAsignacion(a, "activa")}
                                    disabled={saving}
                                    className="rounded-none h-7 text-[10px] px-2"
                                  >
                                    Activar
                                  </Button>
                                )}
                                {a.estado !== "liberada" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => cambiarAsignacion(a, "liberada")}
                                    disabled={saving}
                                    className="rounded-none h-7 text-[10px] px-2 border-red-200 text-red-600 hover:bg-red-50"
                                  >
                                    Liberar
                                  </Button>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="border border-[#e2e8f0] bg-[#f8fafc] p-3">
                        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#0085c8] mb-2">
                          <MapPin className="w-3.5 h-3.5" />
                          Asignar / reservar puerto
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">CTO / contenedor</label>
                            <Select
                              value={formAsignacion.elemento_id}
                              onValueChange={(v) => {
                                setFormAsignacion({ ...formAsignacion, elemento_id: v, puerto_id: "" })
                                setCtoSeleccionada(v)
                              }}
                            >
                              <SelectTrigger className="h-8 text-xs rounded-none">
                                <SelectValue placeholder="Selecciona CTO..." />
                              </SelectTrigger>
                              <SelectContent>
                                {ctos.map((c) => (
                                  <SelectItem key={c.id} value={String(c.id)}>
                                    {c.nombre || `CTO #${c.id}`} · {c.libres}/{c.total} libres
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Puerto</label>
                            <Select
                              value={formAsignacion.puerto_id}
                              onValueChange={(v) => setFormAsignacion({ ...formAsignacion, puerto_id: v })}
                              disabled={!formAsignacion.elemento_id}
                            >
                              <SelectTrigger className="h-8 text-xs rounded-none">
                                <SelectValue placeholder={formAsignacion.elemento_id ? "Selecciona puerto..." : "Primero elige CTO"} />
                              </SelectTrigger>
                              <SelectContent>
                                {puertosCto.map((p) => (
                                  <SelectItem key={p.id} value={String(p.id)} disabled={!p.disponible}>
                                    {p.etiqueta} · {p.estado}{p.disponible ? "" : " (no disponible)"}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Estado</label>
                            <Select
                              value={formAsignacion.estado}
                              onValueChange={(v) => setFormAsignacion({ ...formAsignacion, estado: v })}
                            >
                              <SelectTrigger className="h-8 text-xs rounded-none">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="activa">Activa (ocupa el puerto)</SelectItem>
                                <SelectItem value="reservada">Reservada</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748b] mb-1">Notas</label>
                            <Input
                              value={formAsignacion.notas}
                              onChange={(e) => setFormAsignacion({ ...formAsignacion, notas: e.target.value })}
                              placeholder="Opcional"
                              className="h-8 text-xs rounded-none border-[#cbd5e1]"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end mt-2">
                          <Button
                            onClick={asignarPuerto}
                            disabled={saving || !formAsignacion.elemento_id || !formAsignacion.puerto_id}
                            className="rounded-none h-8 px-4 text-xs bg-[#0085c8] hover:bg-[#006fa8] text-white font-semibold"
                          >
                            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            Asignar puerto
                          </Button>
                        </div>
                      </div>

                      <div className="border border-[#e2e8f0] p-3">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#0085c8]" />
                            Viabilidad por ubicación
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={buscarViabilidad}
                            disabled={saving || cliente?.lat == null || cliente?.lon == null}
                            className="rounded-none h-7 text-[10px] px-2"
                          >
                            Buscar cobertura
                          </Button>
                        </div>
                        {viabilidad.length === 0 ? (
                          <div className="text-[10px] text-[#64748b]">
                            Usa las coordenadas del cliente para ver las CTOs con puertos libres más cercanas.
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {viabilidad.map((v) => (
                              <div key={v.id} className="flex items-center justify-between gap-2 px-2 py-1.5 border border-[#e2e8f0] bg-white">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#0f172a] truncate">{v.nombre || `CTO #${v.id}`}</div>
                                  <div className="text-[10px] text-[#64748b] font-mono">
                                    {distanciaLegible(v.distancia_m)} · {v.libres}/{v.total} puertos libres
                                  </div>
                                </div>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setCtoSeleccionada(String(v.id))
                                    setFormAsignacion({ ...formAsignacion, elemento_id: String(v.id), puerto_id: "" })
                                  }}
                                  className="rounded-none h-7 text-[10px] px-2"
                                >
                                  Usar
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </TabsContent>

                    <TabsContent value="historial" className="m-0">
                      {historial.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[#64748b]">
                          Sin historial registrado para este cliente.
                        </div>
                      ) : (
                        <ul className="space-y-1">
                          {historial.map((h) => (
                            <li key={h.id} className="flex items-start gap-2 px-3 py-2 border border-[#e2e8f0] bg-white">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#0085c8] mt-1.5 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[#0f172a]">{accionLegible(h.accion)}</div>
                                <div className="text-[10px] text-[#64748b] font-mono">{fechaLegible(h.fecha)} · {h.usuario}</div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </TabsContent>
                  </div>
                </Tabs>
              </>
            )}
          </section>
        </div>
      </WindowShell>

      <Dialog open={Boolean(borrar)} onOpenChange={(v) => !v && setBorrar(null)}>
        <DialogContent className="max-w-[420px] rounded-none">
          <div className="bg-[#09192d] px-4 py-3 text-white">
            <DialogHeader>
              <DialogTitle className="text-sm text-white">Confirmar eliminación</DialogTitle>
              <DialogDescription className="text-white/60">
                {borrar ? `¿Eliminar ${borrar.nombre}?` : ""}
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-4 bg-white">
            <p className="text-xs text-slate-600 mb-4">
              Esta acción no se puede deshacer. El historial de auditoría se conserva.
            </p>
            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setBorrar(null)} className="rounded-none h-8 text-xs">
                Cancelar
              </Button>
              <Button onClick={confirmarBorrado} disabled={saving}
                      className="rounded-none h-8 text-xs bg-red-600 hover:bg-red-700 text-white">
                Eliminar
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
