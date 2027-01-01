import { appEvents } from "@/lib/events/appEvents"
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { useCanWrite } from "./useCanWrite"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  IconWarning as AlertTriangle,
  IconCheckCircle as CheckCircle2,
  IconClipboard as ClipboardList,
  IconClock as Clock,
  IconLoader as Loader2,
  IconPlay as Play,
  IconAdd as Plus,
  IconDelete as Trash2,
  IconUpload as Upload,
  IconUsers as Users,
} from "@/lib/ui/icons"

interface OperacionesIslandProps {
  open: boolean
  onClose: () => void
  projectId: number | null
  projectName: string
}

interface Cuadrilla {
  id: number
  proyecto_id: number
  nombre: string
  lider: string | null
  integrantes: string[]
  telefono: string | null
  activo: boolean
}

interface ChecklistItem {
  id: number
  texto: string
  hecho: boolean
}

interface Evidencia {
  nombre: string
  archivo: string
  subido_en: string
  bytes?: number
}

interface Orden {
  id: number
  proyecto_id: number
  codigo: string
  tipo: string
  titulo: string
  descripcion: string | null
  prioridad: string
  estado: string
  cuadrilla_id: number | null
  fecha_programada: string | null
  sla_horas: number
  sla_limite: string | null
  sla_vencida: boolean
  fecha_creacion: string | null
  fecha_inicio: string | null
  fecha_cierre: string | null
  checklist: ChecklistItem[]
  evidencias: Evidencia[]
  firma: string | null
  notas: string | null
}

interface ResumenOps {
  total: number
  por_estado: Record<string, number>
  por_prioridad: Record<string, number>
  sla_vencidas: number
  cuadrillas_activas: number
}

const ESTADOS = [
  { value: "pendiente", label: "Pendiente" },
  { value: "asignada", label: "Asignada" },
  { value: "en_curso", label: "En curso" },
  { value: "completada", label: "Completada" },
  { value: "cancelada", label: "Cancelada" },
]
const PRIORIDADES = ["baja", "media", "alta", "critica"]
const TIPOS = ["instalacion", "reparacion", "retiro", "inspeccion"]

const ESTADO_CLASE: Record<string, string> = {
  pendiente: "bg-amber-50 text-amber-700 border-amber-200",
  asignada: "bg-sky-50 text-sky-700 border-sky-200",
  en_curso: "bg-indigo-50 text-indigo-700 border-indigo-200",
  completada: "bg-emerald-50 text-emerald-700 border-emerald-200",
  cancelada: "bg-slate-100 text-slate-600 border-slate-200",
}
const PRIORIDAD_CLASE: Record<string, string> = {
  baja: "bg-slate-100 text-slate-600 border-slate-200",
  media: "bg-sky-50 text-sky-700 border-sky-200",
  alta: "bg-amber-50 text-amber-700 border-amber-200",
  critica: "bg-red-50 text-red-700 border-red-200",
}

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
  return data as T
}

const COLA_KEY = "mapolt_ops_queue_v1"

interface ColaItem {
  tipo: "estado" | "checklist"
  ordenId: number
  payload: Record<string, any>
  ts: number
}

function leerCola(): ColaItem[] {
  try {
    const raw = localStorage.getItem(COLA_KEY)
    const data = raw ? JSON.parse(raw) : []
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

function guardarCola(items: ColaItem[]) {
  try {
    localStorage.setItem(COLA_KEY, JSON.stringify(items))
  } catch {
    /* almacenamiento lleno o bloqueado */
  }
}

const SignaturePad: React.FC<{ onSave: (dataUrl: string) => void }> = ({ onSave }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dibujando = useRef(false)
  const ultimo = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.lineWidth = 2
    ctx.lineCap = "round"
    ctx.strokeStyle = "#0f172a"
  }, [])

  const punto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    }
  }

  const iniciar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dibujando.current = true
    ultimo.current = punto(e)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const mover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dibujando.current) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx || !ultimo.current) return
    const p = punto(e)
    ctx.beginPath()
    ctx.moveTo(ultimo.current.x, ultimo.current.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    ultimo.current = p
  }

  const terminar = () => {
    dibujando.current = false
    ultimo.current = null
  }

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        width={520}
        height={140}
        className="w-full border border-[#cbd5e1] bg-white touch-none cursor-crosshair"
        onPointerDown={iniciar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerLeave={terminar}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-none h-7 text-[11px]"
        onClick={() => {
          const canvas = canvasRef.current
          if (canvas) onSave(canvas.toDataURL("image/png"))
        }}
      >
        Guardar firma
      </Button>
    </div>
  )
}

export const OperacionesIsland: React.FC<OperacionesIslandProps> = ({
  open,
  onClose,
  projectId,
  projectName,
}) => {
  const puedeEscribir = useCanWrite()
  const [tab, setTab] = useState("ordenes")
  const [ordenes, setOrdenes] = useState<Orden[]>([])
  const [cuadrillas, setCuadrillas] = useState<Cuadrilla[]>([])
  const [resumen, setResumen] = useState<ResumenOps | null>(null)
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null)
  const [filtroEstado, setFiltroEstado] = useState("todos")
  const [seleccionada, setSeleccionada] = useState<Orden | null>(null)
  const [crearOpen, setCrearOpen] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [nuevaCuadrilla, setNuevaCuadrilla] = useState({ nombre: "", lider: "", telefono: "" })
  const [firmaNombre, setFirmaNombre] = useState("")
  const [colaPendiente, setColaPendiente] = useState(() => leerCola().length)
  const [nuevaOrden, setNuevaOrden] = useState({
    titulo: "", tipo: "instalacion", prioridad: "media", sla_horas: "24",
    cuadrilla_id: "", descripcion: "", fecha_programada: "", checklistTexto: "",
  })
  const evidenciaRef = useRef<HTMLInputElement | null>(null)

  const cargar = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    try {
      const [o, c, r] = await Promise.all([
        jsonFetch<Orden[]>(`/api/operaciones/ordenes?proyecto_id=${projectId}`),
        jsonFetch<Cuadrilla[]>(`/api/operaciones/cuadrillas?proyecto_id=${projectId}`),
        jsonFetch<ResumenOps>(`/api/operaciones/resumen?proyecto_id=${projectId}`),
      ])
      setOrdenes(o)
      setCuadrillas(c)
      setResumen(r)
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setLoading(false)
    }
  }, [projectId])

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

  const flushQueue = useCallback(async () => {
    const items = leerCola()
    if (!items.length) {
      setColaPendiente(0)
      return
    }
    const rest: ColaItem[] = []
    for (const item of items) {
      try {
        const url = item.tipo === "estado"
          ? `/api/operaciones/ordenes/${item.ordenId}/estado`
          : `/api/operaciones/ordenes/${item.ordenId}/checklist`
        const res = await fetch(url, {
          method: item.tipo === "estado" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.payload),
        })
        if (!res.ok) {
          if (res.status >= 500) {
            rest.push(item)
          } else {
            const data = await res.json().catch(() => ({}))
            setFeedback({ type: "err", msg: String((data as { detail?: string }).detail || `No se pudo sincronizar ${item.tipo}`) })
          }
        }
      } catch {
        rest.push(item)
      }
    }
    guardarCola(rest)
    setColaPendiente(rest.length)
    if (rest.length === 0) {
      setFeedback({ type: "ok", msg: "Cambios pendientes sincronizados." })
      await cargar()
    }
  }, [cargar])

  useEffect(() => {
    let cancelled = false
    const alVolver = () => { void flushQueue() }
    window.addEventListener("online", alVolver)
    appEvents.addEventListener("mapolt:online", alVolver)
    if (navigator.onLine) {
      Promise.resolve().then(() => {
        if (!cancelled) void flushQueue()
      })
    }
    return () => {
      cancelled = true
      window.removeEventListener("online", alVolver)
      appEvents.removeEventListener("mapolt:online", alVolver)
    }
  }, [flushQueue])

  const encolar = (item: ColaItem) => {
    const items = leerCola()
    items.push(item)
    guardarCola(items)
    setColaPendiente(items.length)
  }

  const visibles = useMemo(
    () => ordenes.filter((o) => filtroEstado === "todos" || o.estado === filtroEstado),
    [ordenes, filtroEstado]
  )

  const agenda = useMemo(() => {
    const grupos = new Map<string, Orden[]>()
    for (const o of ordenes) {
      const fecha = o.fecha_programada || o.fecha_creacion
      const clave = fecha ? new Date(fecha).toISOString().slice(0, 10) : "9999-12-31"
      if (!grupos.has(clave)) grupos.set(clave, [])
      grupos.get(clave)!.push(o)
    }
    return [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [ordenes])

  const nombreCuadrilla = (id: number | null) =>
    cuadrillas.find((c) => c.id === id)?.nombre || "Sin cuadrilla"

  const crearOrden = async () => {
    if (!projectId || !nuevaOrden.titulo.trim()) {
      setFeedback({ type: "err", msg: "El título es obligatorio." })
      return
    }
    setGuardando(true)
    try {
      await jsonFetch<Orden>("/api/operaciones/ordenes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proyecto_id: projectId,
          titulo: nuevaOrden.titulo,
          tipo: nuevaOrden.tipo,
          prioridad: nuevaOrden.prioridad,
          descripcion: nuevaOrden.descripcion || null,
          cuadrilla_id: nuevaOrden.cuadrilla_id ? Number(nuevaOrden.cuadrilla_id) : null,
          sla_horas: Number(nuevaOrden.sla_horas) || 24,
          fecha_programada: nuevaOrden.fecha_programada || null,
          checklist: nuevaOrden.checklistTexto
            .split("\n")
            .map((t) => t.trim())
            .filter(Boolean)
            .map((texto) => ({ texto, hecho: false })),
        }),
      })
      setFeedback({ type: "ok", msg: "Orden creada." })
      setCrearOpen(false)
      setNuevaOrden({ titulo: "", tipo: "instalacion", prioridad: "media", sla_horas: "24", cuadrilla_id: "", descripcion: "", fecha_programada: "", checklistTexto: "" })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setGuardando(false)
    }
  }

  const crearCuadrilla = async () => {
    if (!projectId || !nuevaCuadrilla.nombre.trim()) {
      setFeedback({ type: "err", msg: "El nombre de la cuadrilla es obligatorio." })
      return
    }
    try {
      await jsonFetch<Cuadrilla>("/api/operaciones/cuadrillas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proyecto_id: projectId,
          nombre: nuevaCuadrilla.nombre,
          lider: nuevaCuadrilla.lider || null,
          telefono: nuevaCuadrilla.telefono || null,
        }),
      })
      setNuevaCuadrilla({ nombre: "", lider: "", telefono: "" })
      setFeedback({ type: "ok", msg: "Cuadrilla creada." })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const cambiarEstado = async (orden: Orden, estado: string) => {
    try {
      const actualizada = await jsonFetch<Orden>(`/api/operaciones/ordenes/${orden.id}/estado`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado }),
      })
      setSeleccionada(actualizada)
      setFeedback({ type: "ok", msg: `Orden ${actualizada.codigo}: ${estado}` })
      await cargar()
    } catch (err) {
      if (!navigator.onLine) {
        encolar({ tipo: "estado", ordenId: orden.id, payload: { estado }, ts: Date.now() })
        setSeleccionada({ ...orden, estado })
        setFeedback({ type: "ok", msg: "Sin conexión: cambio guardado y se sincronizará." })
      } else {
        setFeedback({ type: "err", msg: (err as Error).message })
      }
    }
  }

  const asignarCuadrilla = async (orden: Orden, cuadrillaId: string) => {
    try {
      const actualizada = await jsonFetch<Orden>(`/api/operaciones/ordenes/${orden.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cuadrilla_id: cuadrillaId ? Number(cuadrillaId) : null }),
      })
      setSeleccionada(actualizada)
      setFeedback({ type: "ok", msg: "Cuadrilla actualizada." })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const alternarChecklist = async (orden: Orden, item: ChecklistItem) => {
    const items = orden.checklist.map((x) =>
      x.id === item.id ? { ...x, hecho: !x.hecho } : x
    )
    try {
      const actualizada = await jsonFetch<Orden>(`/api/operaciones/ordenes/${orden.id}/checklist`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      })
      setSeleccionada(actualizada)
      await cargar()
    } catch (err) {
      if (!navigator.onLine) {
        encolar({ tipo: "checklist", ordenId: orden.id, payload: { items }, ts: Date.now() })
        setSeleccionada({ ...orden, checklist: items })
        setFeedback({ type: "ok", msg: "Sin conexión: checklist guardado localmente." })
      } else {
        setFeedback({ type: "err", msg: (err as Error).message })
      }
    }
  }

  const subirEvidencia = async (orden: Orden, file: File) => {
    try {
      const form = new FormData()
      form.append("archivo", file)
      const actualizada = await jsonFetch<Orden>(`/api/operaciones/ordenes/${orden.id}/evidencias`, {
        method: "POST",
        body: form,
      })
      setSeleccionada(actualizada)
      setFeedback({ type: "ok", msg: "Evidencia subida." })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const guardarFirma = async (orden: Orden, firma: string) => {
    try {
      const actualizada = await jsonFetch<Orden>(`/api/operaciones/ordenes/${orden.id}/firma`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firma, nombre: firmaNombre || null }),
      })
      setSeleccionada(actualizada)
      setFeedback({ type: "ok", msg: "Firma guardada." })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const eliminarOrden = async (orden: Orden) => {
    try {
      await jsonFetch(`/api/operaciones/ordenes/${orden.id}`, { method: "DELETE" })
      setSeleccionada(null)
      setFeedback({ type: "ok", msg: "Orden eliminada." })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const eliminarCuadrilla = async (c: Cuadrilla) => {
    try {
      await jsonFetch(`/api/operaciones/cuadrillas/${c.id}`, { method: "DELETE" })
      setFeedback({ type: "ok", msg: "Cuadrilla eliminada." })
      await cargar()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  return (
    <WindowShell
      open={open}
      onClose={onClose}
      title="Operaciones de campo"
      subtitle={`Proyecto: ${projectName || `#${projectId ?? "-"}`}`}
      icon={<ClipboardList className="w-4 h-4 text-[#38bdf8] shrink-0" />}
      backdrop
      defaultWidth="1060px"
      defaultHeight="720px"
      feedback={feedback}
      footerLeft={
        <span>
          Órdenes, cuadrillas, SLA, checklist y evidencias.
          {colaPendiente > 0 && (
            <b className="ml-1 text-amber-700">· {colaPendiente} cambio(s) por sincronizar</b>
          )}
        </span>
      }
      headerActions={
        puedeEscribir ? (
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs rounded-none bg-white/10 hover:bg-white/20"
            onClick={() => setCrearOpen(true)}
          >
            <Plus className="w-3.5 h-3.5 mr-1" /> Nueva orden
          </Button>
        ) : null
      }
    >
      {loading && ordenes.length === 0 ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-xs text-[#64748b]">
          <Loader2 className="w-4 h-4 animate-spin text-[#0085c8]" /> Cargando operaciones...
        </div>
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="flex-1 flex flex-col min-h-0">
          <div className="px-4 pt-3 shrink-0">
            <TabsList className="justify-start rounded-none bg-[#f1f5f9] p-1 border border-[#e2e8f0]">
              <TabsTrigger value="ordenes" className="rounded-none text-xs">Órdenes ({ordenes.length})</TabsTrigger>
              <TabsTrigger value="cuadrillas" className="rounded-none text-xs">Cuadrillas ({cuadrillas.length})</TabsTrigger>
              <TabsTrigger value="agenda" className="rounded-none text-xs">Agenda</TabsTrigger>
              <TabsTrigger value="resumen" className="rounded-none text-xs">Cumplimiento</TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <TabsContent value="ordenes" className="m-0 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#64748b]">Filtrar estado:</span>
                <Select value={filtroEstado} onValueChange={setFiltroEstado}>
                  <SelectTrigger className="h-8 w-40 text-xs rounded-none">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos" className="text-xs">Todos</SelectItem>
                    {ESTADOS.map((e) => (
                      <SelectItem key={e.value} value={e.value} className="text-xs">{e.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-[11px] text-[#64748b]">{visibles.length} visibles</span>
              </div>

              <div className="border border-[#e2e8f0] divide-y divide-[#f1f5f9]">
                {visibles.map((o) => (
                  <div key={o.id} className="p-3 flex items-center gap-3 hover:bg-[#fafafa]">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] text-[#64748b]">{o.codigo}</span>
                        <span className="text-xs font-semibold text-[#0f172a]">{o.titulo}</span>
                        <Badge className={`rounded-none text-[9px] border ${ESTADO_CLASE[o.estado] || ""}`}>{o.estado}</Badge>
                        <Badge className={`rounded-none text-[9px] border ${PRIORIDAD_CLASE[o.prioridad] || ""}`}>{o.prioridad}</Badge>
                        {o.sla_vencida && (
                          <Badge className="rounded-none text-[9px] border bg-red-50 text-red-700 border-red-200">
                            <AlertTriangle className="w-2.5 h-2.5 mr-0.5" /> SLA
                          </Badge>
                        )}
                      </div>
                      <div className="text-[10px] text-[#64748b] mt-0.5">
                        {nombreCuadrilla(o.cuadrilla_id)} · SLA {o.sla_horas} h
                        {o.fecha_programada && ` · Programada ${new Date(o.fecha_programada).toLocaleString()}`}
                      </div>
                    </div>
                    <Button variant="outline" size="sm" className="rounded-none h-7 text-[11px]" onClick={() => setSeleccionada(o)}>
                      Abrir
                    </Button>
                  </div>
                ))}
                {visibles.length === 0 && (
                  <div className="p-6 text-center text-xs text-[#64748b]">No hay órdenes con ese filtro.</div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="agenda" className="m-0 space-y-3">
              {agenda.map(([fecha, items]) => (
                <div key={fecha} className="border border-[#e2e8f0]">
                  <div className="px-3 py-2 bg-[#f1f5f9] border-b border-[#e2e8f0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    {fecha === "9999-12-31" ? "Sin fecha programada" : new Date(fecha + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}
                  </div>
                  <div className="divide-y divide-[#f1f5f9]">
                    {items.map((o) => (
                      <div key={o.id} className="p-2.5 flex items-center gap-2">
                        <span className="font-mono text-[10px] text-[#64748b] w-24">{o.codigo}</span>
                        <span className="text-xs text-[#0f172a] flex-1">{o.titulo}</span>
                        <Badge className={`rounded-none text-[9px] border ${ESTADO_CLASE[o.estado] || ""}`}>{o.estado}</Badge>
                        <span className="text-[10px] text-[#64748b]">{nombreCuadrilla(o.cuadrilla_id)}</span>
                        <Button variant="outline" size="sm" className="rounded-none h-6 text-[10px]" onClick={() => setSeleccionada(o)}>Abrir</Button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {agenda.length === 0 && (
                <div className="p-6 text-center text-xs text-[#64748b]">No hay órdenes en la agenda.</div>
              )}
            </TabsContent>

            <TabsContent value="cuadrillas" className="m-0 space-y-3">
              <div className="border border-[#e2e8f0] p-3 grid grid-cols-4 gap-2">
                <Input placeholder="Nombre de cuadrilla" value={nuevaCuadrilla.nombre}
                  onChange={(e) => setNuevaCuadrilla({ ...nuevaCuadrilla, nombre: e.target.value })}
                  className="h-8 text-xs rounded-none" />
                <Input placeholder="Líder" value={nuevaCuadrilla.lider}
                  onChange={(e) => setNuevaCuadrilla({ ...nuevaCuadrilla, lider: e.target.value })}
                  className="h-8 text-xs rounded-none" />
                <Input placeholder="Teléfono" value={nuevaCuadrilla.telefono}
                  onChange={(e) => setNuevaCuadrilla({ ...nuevaCuadrilla, telefono: e.target.value })}
                  className="h-8 text-xs rounded-none" />
                {puedeEscribir && (
                  <Button className="h-8 text-xs rounded-none bg-[#0f172a] hover:bg-[#1e293b]" onClick={crearCuadrilla}>
                    <Users className="w-3.5 h-3.5 mr-1" /> Crear cuadrilla
                  </Button>
                )}
              </div>
              <div className="border border-[#e2e8f0] divide-y divide-[#f1f5f9]">
                {cuadrillas.map((c) => (
                  <div key={c.id} className="p-3 flex items-center gap-3">
                    <Users className="w-4 h-4 text-[#0085c8]" />
                    <div className="flex-1">
                      <div className="text-xs font-semibold text-[#0f172a]">{c.nombre}</div>
                      <div className="text-[10px] text-[#64748b]">
                        {c.lider || "Sin líder"} · {c.integrantes.length} integrantes · {c.telefono || "sin teléfono"}
                      </div>
                    </div>
                    {puedeEscribir && (
                      <Button variant="outline" size="sm" className="rounded-none h-7 text-[11px] text-red-600" onClick={() => eliminarCuadrilla(c)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                ))}
                {cuadrillas.length === 0 && (
                  <div className="p-6 text-center text-xs text-[#64748b]">No hay cuadrillas.</div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="resumen" className="m-0 space-y-3">
              <div className="grid grid-cols-5 gap-2.5">
                {[
                  { label: "Pendientes", value: resumen?.por_estado.pendiente ?? 0, icon: Clock },
                  { label: "Asignadas", value: resumen?.por_estado.asignada ?? 0, icon: Users },
                  { label: "En curso", value: resumen?.por_estado.en_curso ?? 0, icon: Play },
                  { label: "Completadas", value: resumen?.por_estado.completada ?? 0, icon: CheckCircle2 },
                  { label: "SLA vencidas", value: resumen?.sla_vencidas ?? 0, icon: AlertTriangle },
                ].map((c) => {
                  const Icon = c.icon
                  return (
                    <div key={c.label} className="border border-[#e2e8f0] bg-[#fafafa] p-3 text-center">
                      <Icon className="w-4 h-4 mx-auto text-[#64748b] mb-1" />
                      <div className="text-2xl font-bold font-mono text-[#0f172a]">{c.value}</div>
                      <div className="text-[10px] text-[#64748b]">{c.label}</div>
                    </div>
                  )
                })}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="border border-[#e2e8f0]">
                  <div className="px-3 py-2 bg-[#f1f5f9] border-b text-[10px] font-bold uppercase tracking-wider text-[#475569]">Por prioridad</div>
                  <div className="p-3 space-y-1.5">
                    {PRIORIDADES.map((p) => (
                      <div key={p} className="flex justify-between text-xs">
                        <span className="capitalize text-[#334155]">{p}</span>
                        <span className="font-mono font-bold">{resumen?.por_prioridad[p] ?? 0}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="border border-[#e2e8f0]">
                  <div className="px-3 py-2 bg-[#f1f5f9] border-b text-[10px] font-bold uppercase tracking-wider text-[#475569]">Equipo</div>
                  <div className="p-3 text-xs text-[#334155] space-y-1.5">
                    <div className="flex justify-between"><span>Cuadrillas activas</span><b className="font-mono">{resumen?.cuadrillas_activas ?? 0}</b></div>
                    <div className="flex justify-between"><span>Total órdenes</span><b className="font-mono">{resumen?.total ?? 0}</b></div>
                  </div>
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      )}

      {/* Crear orden */}
      <Dialog open={crearOpen} onOpenChange={setCrearOpen}>
        <DialogContent className="max-w-lg rounded-none">
          <DialogHeader>
            <DialogTitle className="text-sm">Nueva orden de trabajo</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Input placeholder="Título de la orden" value={nuevaOrden.titulo}
              onChange={(e) => setNuevaOrden({ ...nuevaOrden, titulo: e.target.value })}
              className="h-8 text-xs rounded-none" />
            <Textarea placeholder="Descripción" value={nuevaOrden.descripcion}
              onChange={(e) => setNuevaOrden({ ...nuevaOrden, descripcion: e.target.value })}
              className="text-xs rounded-none min-h-[60px]" />
            <Textarea placeholder="Checklist: una tarea por línea" value={nuevaOrden.checklistTexto}
              onChange={(e) => setNuevaOrden({ ...nuevaOrden, checklistTexto: e.target.value })}
              className="text-xs rounded-none min-h-[60px]" />
            <div className="grid grid-cols-3 gap-2">
              <Select value={nuevaOrden.tipo} onValueChange={(v) => setNuevaOrden({ ...nuevaOrden, tipo: v })}>
                <SelectTrigger className="h-8 text-xs rounded-none"><SelectValue /></SelectTrigger>
                <SelectContent>{TIPOS.map((t) => <SelectItem key={t} value={t} className="text-xs capitalize">{t}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={nuevaOrden.prioridad} onValueChange={(v) => setNuevaOrden({ ...nuevaOrden, prioridad: v })}>
                <SelectTrigger className="h-8 text-xs rounded-none"><SelectValue /></SelectTrigger>
                <SelectContent>{PRIORIDADES.map((p) => <SelectItem key={p} value={p} className="text-xs capitalize">{p}</SelectItem>)}</SelectContent>
              </Select>
              <Input type="number" min={1} value={nuevaOrden.sla_horas}
                onChange={(e) => setNuevaOrden({ ...nuevaOrden, sla_horas: e.target.value })}
                className="h-8 text-xs rounded-none" placeholder="SLA horas" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select value={nuevaOrden.cuadrilla_id || "__none__"}
                onValueChange={(v) => setNuevaOrden({ ...nuevaOrden, cuadrilla_id: v === "__none__" ? "" : v })}>
                <SelectTrigger className="h-8 text-xs rounded-none"><SelectValue placeholder="Cuadrilla" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__" className="text-xs">Sin asignar</SelectItem>
                  {cuadrillas.map((c) => <SelectItem key={c.id} value={String(c.id)} className="text-xs">{c.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input type="datetime-local" value={nuevaOrden.fecha_programada}
                onChange={(e) => setNuevaOrden({ ...nuevaOrden, fecha_programada: e.target.value })}
                className="h-8 text-xs rounded-none" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-none h-8 text-xs" onClick={() => setCrearOpen(false)}>Cancelar</Button>
            <Button className="rounded-none h-8 text-xs bg-[#0f172a] hover:bg-[#1e293b]" disabled={!puedeEscribir || guardando} onClick={crearOrden}>
              {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Plus className="w-3.5 h-3.5 mr-1" />}
              Crear orden
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detalle de orden */}
      <Dialog open={Boolean(seleccionada)} onOpenChange={(v) => { if (!v) setSeleccionada(null) }}>
        <DialogContent className="max-w-2xl rounded-none max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm flex items-center gap-2">
              {seleccionada?.codigo} · {seleccionada?.titulo}
              {seleccionada && (
                <Badge className={`rounded-none text-[9px] border ${ESTADO_CLASE[seleccionada.estado] || ""}`}>{seleccionada.estado}</Badge>
              )}
            </DialogTitle>
          </DialogHeader>
          {seleccionada && (
            <div className="space-y-3">
              <div className="text-xs text-[#334155]">{seleccionada.descripcion || "Sin descripción."}</div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#64748b]">Cuadrilla:</span>
                <Select value={seleccionada.cuadrilla_id ? String(seleccionada.cuadrilla_id) : "__none__"}
                  onValueChange={(v) => asignarCuadrilla(seleccionada, v === "__none__" ? "" : v)}>
                  <SelectTrigger className="h-7 w-52 text-xs rounded-none"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs">Sin asignar</SelectItem>
                    {cuadrillas.map((c) => <SelectItem key={c.id} value={String(c.id)} className="text-xs">{c.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
                <span className="text-[10px] text-[#64748b]">SLA {seleccionada.sla_horas} h{seleccionada.sla_vencida ? " · VENCIDA" : ""}</span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {!["completada", "cancelada"].includes(seleccionada.estado) &&
                  ESTADOS.filter((e) => e.value !== "pendiente" || seleccionada.estado === "asignada").map((e) => (
                    <Button key={e.value} variant="outline" size="sm" className="rounded-none h-7 text-[11px]"
                      onClick={() => cambiarEstado(seleccionada, e.value)}>
                      {e.label}
                    </Button>
                  ))}
                {["completada", "cancelada"].includes(seleccionada.estado) && (
                  <span className="text-[11px] text-[#64748b]">
                    Orden cerrada{seleccionada.fecha_cierre ? ` el ${new Date(seleccionada.fecha_cierre).toLocaleString()}` : ""}.
                  </span>
                )}
                {puedeEscribir && (
                  <Button variant="outline" size="sm" className="rounded-none h-7 text-[11px] text-red-600 ml-auto"
                    onClick={() => eliminarOrden(seleccionada)}>
                    <Trash2 className="w-3 h-3 mr-1" /> Eliminar
                  </Button>
                )}
              </div>

              <div className="border border-[#e2e8f0]">
                <div className="px-3 py-2 bg-[#f1f5f9] border-b text-[10px] font-bold uppercase tracking-wider text-[#475569]">Checklist</div>
                <div className="p-3 space-y-1.5">
                  {seleccionada.checklist.map((item) => (
                    <label key={item.id} className="flex items-center gap-2 text-xs text-[#0f172a] cursor-pointer">
                      <Checkbox checked={item.hecho} onCheckedChange={() => alternarChecklist(seleccionada, item)} />
                      <span className={item.hecho ? "line-through text-[#94a3b8]" : ""}>{item.texto}</span>
                    </label>
                  ))}
                  {seleccionada.checklist.length === 0 && <div className="text-xs text-[#64748b]">Sin checklist.</div>}
                </div>
              </div>

              <div className="border border-[#e2e8f0]">
                <div className="px-3 py-2 bg-[#f1f5f9] border-b text-[10px] font-bold uppercase tracking-wider text-[#475569]">Evidencias</div>
                <div className="p-3 space-y-2">
                  <input ref={evidenciaRef} type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) subirEvidencia(seleccionada, f); e.target.value = "" }} />
                  <Button variant="outline" size="sm" className="rounded-none h-7 text-[11px]"
                    onClick={() => evidenciaRef.current?.click()}>
                    <Upload className="w-3 h-3 mr-1" /> Subir foto/PDF
                  </Button>
                  <div className="space-y-1">
                    {seleccionada.evidencias.map((ev) => (
                      <a key={ev.archivo} className="block text-[11px] text-[#0085c8] hover:underline"
                        href={`/api/operaciones/ordenes/${seleccionada.id}/evidencias/${ev.archivo}`}
                        target="_blank" rel="noreferrer">
                        {ev.nombre} · {ev.subido_en}
                      </a>
                    ))}
                    {seleccionada.evidencias.length === 0 && <div className="text-xs text-[#64748b]">Sin evidencias.</div>}
                  </div>
                </div>
              </div>

              <div className="border border-[#e2e8f0]">
                <div className="px-3 py-2 bg-[#f1f5f9] border-b text-[10px] font-bold uppercase tracking-wider text-[#475569]">Firma del cliente</div>
                <div className="p-3 space-y-2">
                  {seleccionada.firma ? (
                    <div className="space-y-1">
                      <img src={seleccionada.firma} alt="Firma" className="max-h-24 border border-[#e2e8f0] bg-white" />
                      <div className="text-[10px] text-[#166534]">Firma registrada.</div>
                    </div>
                  ) : (
                    <>
                      <Input
                        placeholder="Nombre de quien firma"
                        value={firmaNombre}
                        onChange={(e) => setFirmaNombre(e.target.value)}
                        className="h-7 text-xs rounded-none"
                      />
                      <SignaturePad onSave={(data) => guardarFirma(seleccionada, data)} />
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </WindowShell>
  )
}
