import React, { useCallback, useEffect, useMemo, useState } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useCanWrite } from "./useCanWrite"
import {
  IconWarning as AlertTriangle,
  IconBarChart as BarChart3,
  IconCable as Cable,
  IconCalendarClock as CalendarClock,
  IconCheckCircle as CheckCircle2,
  IconDownload as Download,
  IconFileSpreadsheet as FileSpreadsheet,
  IconLoader as Loader2,
  IconMapPin as MapPin,
  IconPlay as Play,
  IconPrint as Printer,
  IconRefresh as RefreshCw,
  IconDelete as Trash2,
  IconUsers as Users,
  IconWifi as Wifi,
} from "@/lib/ui/icons"

interface Resumen {
  proyecto_id: number
  elementos: { total: number; por_categoria: Record<string, number> }
  clientes: { total: number; por_estado: Record<string, number>; contratos_activos: number; onts: number }
  puertos: { total: number; libres: number; ocupados: number; reservados: number; saturacion_pct: number }
  cables: { total: number; metros: number; km: number }
  salud: { total: number; errores: number; avisos: number }
}

interface OcupacionItem {
  id: number
  nombre: string
  categoria?: string | null
  numero?: number | null
  total: number
  libres: number
  ocupados: number
  reservados: number
  clientes: number
  saturacion_pct: number
}

interface CapacidadItem {
  dispositivo_id: number
  elemento_id: number
  elemento: string
  serie?: string | null
  division?: string | null
  atenuacion_db?: number | null
  total: number
  libres: number
  ocupados: number
  saturacion_pct: number
}

interface Cobertura {
  total: number
  por_estado: Record<string, number>
  con_puerto: number
  sin_puerto: number
  cobertura_pct: number
  ctos_total: number
  ctos_con_libres: number
  ctos_saturadas: number
}

interface Hallazgo {
  regla: string
  severidad: string
  entidad: string
  entidad_id?: number | string | null
  mensaje: string
}

interface Salud {
  proyecto_id: number
  total: number
  errores: number
  avisos: number
  hallazgos: Hallazgo[]
}

interface Programado {
  id: number
  proyecto_id: number
  nombre: string
  formato: string
  frecuencia: string
  activo: boolean
  proxima_ejecucion: string | null
  ultima_ejecucion: string | null
  ultimo_archivo: string | null
}

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
  }
  return (await res.json()) as T
}

function esc(valor: unknown) {
  return String(valor ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c
  ))
}

function barraColor(pct: number) {
  if (pct >= 85) return "bg-red-500"
  if (pct >= 60) return "bg-amber-500"
  return "bg-emerald-500"
}

function Barra({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2 min-w-[110px]">
      <div className="flex-1 h-1.5 bg-slate-200 overflow-hidden">
        <div className={`h-full ${barraColor(pct)}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className="text-[10px] font-mono text-[#64748b] w-9 text-right">{pct}%</span>
    </div>
  )
}

async function descargar(url: string, nombre: string) {
  const res = await fetch(url)
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
  }
  const blob = await res.blob()
  const enlace = document.createElement("a")
  enlace.href = URL.createObjectURL(blob)
  enlace.download = nombre
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 2000)
}

export interface ReportesIslandProps {
  open: boolean
  onClose: () => void
  projectId: number | null
  projectName: string
}

export const ReportesIsland: React.FC<ReportesIslandProps> = ({
  open,
  onClose,
  projectId,
  projectName,
}) => {
  const puedeEscribir = useCanWrite()
  const [resumen, setResumen] = useState<Resumen | null>(null)
  const [ocupacion, setOcupacion] = useState<OcupacionItem[]>([])
  const [capacidad, setCapacidad] = useState<CapacidadItem[]>([])
  const [cobertura, setCobertura] = useState<Cobertura | null>(null)
  const [salud, setSalud] = useState<Salud | null>(null)
  const [loading, setLoading] = useState(false)
  const [descargando, setDescargando] = useState<string | null>(null)
  const [tab, setTab] = useState("resumen")
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null)
  const [programados, setProgramados] = useState<Programado[]>([])
  const [progNombre, setProgNombre] = useState("Reporte de red")
  const [progFormato, setProgFormato] = useState("xlsx")
  const [progFrecuencia, setProgFrecuencia] = useState("diaria")
  const [guardandoProg, setGuardandoProg] = useState(false)

  const cargar = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setFeedback(null)
    try {
      const [r, o, c, co, s] = await Promise.all([
        jsonFetch<Resumen>(`/api/reportes/resumen?proyecto_id=${projectId}`),
        jsonFetch<OcupacionItem[]>(`/api/reportes/ocupacion?proyecto_id=${projectId}`),
        jsonFetch<CapacidadItem[]>(`/api/reportes/capacidad?proyecto_id=${projectId}`),
        jsonFetch<Cobertura>(`/api/reportes/cobertura?proyecto_id=${projectId}`),
        jsonFetch<Salud>(`/api/reportes/salud?proyecto_id=${projectId}`),
      ])
      setResumen(r)
      setOcupacion(o)
      setCapacidad(c)
      setCobertura(co)
      setSalud(s)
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

  const cargarProgramados = useCallback(async () => {
    if (!projectId) return
    try {
      const data = await jsonFetch<Programado[]>(`/api/reportes/programados?proyecto_id=${projectId}`)
      setProgramados(data || [])
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }, [projectId])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) void cargarProgramados()
    })
    return () => {
      cancelled = true
    }
  }, [open, cargarProgramados])

  const crearProgramado = async () => {
    if (!projectId) return
    setGuardandoProg(true)
    setFeedback(null)
    try {
      await jsonFetch<Programado>("/api/reportes/programados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proyecto_id: projectId,
          nombre: progNombre || "Reporte de red",
          formato: progFormato,
          frecuencia: progFrecuencia,
        }),
      })
      setFeedback({ type: "ok", msg: "Reporte programado creado." })
      await cargarProgramados()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setGuardandoProg(false)
    }
  }

  const ejecutarProgramado = async (id: number) => {
    setFeedback(null)
    try {
      const res = await jsonFetch<Programado>(`/api/reportes/programados/${id}/ejecutar`, {
        method: "POST",
      })
      setFeedback({ type: "ok", msg: `Reporte generado: ${res.ultimo_archivo || "archivo"}` })
      await cargarProgramados()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const eliminarProgramado = async (id: number) => {
    setFeedback(null)
    try {
      await jsonFetch(`/api/reportes/programados/${id}`, { method: "DELETE" })
      setFeedback({ type: "ok", msg: "Reporte programado eliminado." })
      await cargarProgramados()
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const exportar = async (tipo: string, url: string, nombre: string) => {
    setDescargando(tipo)
    setFeedback(null)
    try {
      await descargar(url, nombre)
      setFeedback({ type: "ok", msg: `Descarga iniciada: ${nombre}` })
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setDescargando(null)
    }
  }

  const imprimir = () => {
    if (!resumen) return
    const win = window.open("", "_blank", "width=900,height=700")
    if (!win) {
      setFeedback({ type: "err", msg: "El navegador bloqueó la ventana de impresión." })
      return
    }
    const filasOcupacion = ocupacion
      .slice(0, 40)
      .map((x) => `<tr><td>${esc(x.nombre)}</td><td>${x.total}</td><td>${x.libres}</td><td>${x.ocupados}</td><td>${x.reservados}</td><td>${x.saturacion_pct}%</td></tr>`)
      .join("")
    const filasSalud = (salud?.hallazgos || [])
      .slice(0, 40)
      .map((h) => `<tr><td>${esc(h.severidad)}</td><td>${esc(h.entidad)}</td><td>${esc(h.mensaje)}</td></tr>`)
      .join("")
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Reporte ${esc(projectName)}</title>
      <style>
        body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:28px;}
        h1{font-size:18px;margin:0 0 4px;} h2{font-size:13px;margin:22px 0 8px;border-bottom:1px solid #cbd5e1;padding-bottom:4px;}
        .muted{color:#64748b;font-size:11px;}
        .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0;}
        .card{border:1px solid #e2e8f0;padding:10px;}
        .card b{display:block;font-size:20px;} .card span{font-size:10px;color:#64748b;}
        table{width:100%;border-collapse:collapse;font-size:10px;} th,td{border:1px solid #e2e8f0;padding:4px 6px;text-align:left;}
        th{background:#f1f5f9;} 
      </style></head><body>
      <h1>MapOLT / FiberMap — Reporte de red</h1>
      <div class="muted">Proyecto: ${esc(projectName || `#${projectId}`)} · Generado: ${esc(new Date().toLocaleString("es-VE"))}</div>
      <div class="cards">
        <div class="card"><b>${resumen.elementos.total}</b><span>Elementos</span></div>
        <div class="card"><b>${resumen.clientes.total}</b><span>Clientes</span></div>
        <div class="card"><b>${resumen.puertos.libres}/${resumen.puertos.total}</b><span>Puertos libres</span></div>
        <div class="card"><b>${resumen.cables.km} km</b><span>Fibra</span></div>
      </div>
      <h2>Ocupación por CTO</h2>
      <table><thead><tr><th>CTO</th><th>Total</th><th>Libres</th><th>Ocupados</th><th>Reservados</th><th>Saturación</th></tr></thead>
      <tbody>${filasOcupacion || '<tr><td colspan="6">Sin datos</td></tr>'}</tbody></table>
      <h2>Salud de red</h2>
      <table><thead><tr><th>Severidad</th><th>Entidad</th><th>Mensaje</th></tr></thead>
      <tbody>${filasSalud || '<tr><td colspan="3">Sin hallazgos</td></tr>'}</tbody></table>
      </body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  const categorias = useMemo(() => {
    const entries = Object.entries(resumen?.elementos.por_categoria || {})
    entries.sort((a, b) => b[1] - a[1])
    return entries.slice(0, 8)
  }, [resumen])

  return (
    <WindowShell
      open={open}
      onClose={onClose}
      title="Reportes de Red"
      subtitle={`Proyecto: ${projectName || `#${projectId ?? "-"}`}`}
      icon={<BarChart3 className="w-4 h-4 text-[#38bdf8] shrink-0" />}
      backdrop
      defaultWidth="1020px"
      defaultHeight="700px"
      feedback={feedback}
      footerLeft={<span>Datos reales desde la base del proyecto · exportación y PDF</span>}
      headerActions={
        <button
          type="button"
          onClick={cargar}
          disabled={loading}
          className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-white/20 transition-colors"
          title="Recargar reportes"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      }
    >
      {loading && !resumen ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-xs text-[#64748b]">
          <Loader2 className="w-4 h-4 animate-spin text-[#0085c8]" />
          Calculando reportes...
        </div>
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="flex-1 flex flex-col min-h-0">
          <div className="px-4 pt-3 flex items-center justify-between gap-3 shrink-0">
            <TabsList className="justify-start rounded-none bg-[#f1f5f9] p-1 border border-[#e2e8f0]">
              <TabsTrigger value="resumen" className="rounded-none text-xs">Resumen</TabsTrigger>
              <TabsTrigger value="ocupacion" className="rounded-none text-xs">Ocupación</TabsTrigger>
              <TabsTrigger value="capacidad" className="rounded-none text-xs">Capacidad</TabsTrigger>
              <TabsTrigger value="cobertura" className="rounded-none text-xs">Cobertura</TabsTrigger>
              <TabsTrigger value="salud" className="rounded-none text-xs">Salud de red</TabsTrigger>
              <TabsTrigger value="programados" className="rounded-none text-xs">Programados</TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={imprimir} className="rounded-none h-8 text-xs">
                <Printer className="w-3.5 h-3.5" /> PDF
              </Button>
              <Button
                variant="outline" size="sm"
                onClick={() => exportar("red-csv", `/api/reportes/export/red?proyecto_id=${projectId}&formato=csv`, `red_${projectId}.csv`)}
                disabled={Boolean(descargando)}
                className="rounded-none h-8 text-xs"
              >
                {descargando === "red-csv" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                Red CSV
              </Button>
              <Button
                variant="outline" size="sm"
                onClick={() => exportar("red-xlsx", `/api/reportes/export/red?proyecto_id=${projectId}&formato=xlsx`, `red_${projectId}.xlsx`)}
                disabled={Boolean(descargando)}
                className="rounded-none h-8 text-xs"
              >
                {descargando === "red-xlsx" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                Excel
              </Button>
              <Button
                variant="outline" size="sm"
                onClick={() => exportar("red-kml", `/api/reportes/export/red?proyecto_id=${projectId}&formato=kml`, `red_${projectId}.kml`)}
                disabled={Boolean(descargando)}
                className="rounded-none h-8 text-xs"
              >
                {descargando === "red-kml" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                KML
              </Button>
              <Button
                variant="outline" size="sm"
                onClick={() => exportar("red-geojson", `/api/reportes/export/red?proyecto_id=${projectId}&formato=geojson`, `red_${projectId}.geojson`)}
                disabled={Boolean(descargando)}
                className="rounded-none h-8 text-xs"
              >
                {descargando === "red-geojson" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                GeoJSON
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <TabsContent value="resumen" className="m-0 space-y-4">
              <div className="grid grid-cols-4 gap-2.5">
                <div className="border border-[#e2e8f0] bg-[#fafafa] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b] flex items-center gap-1"><MapPin className="w-3 h-3" /> Elementos</div>
                  <div className="text-2xl font-bold font-mono text-[#0f172a]">{resumen?.elementos.total ?? 0}</div>
                </div>
                <div className="border border-[#e2e8f0] bg-[#fafafa] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b] flex items-center gap-1"><Users className="w-3 h-3" /> Clientes</div>
                  <div className="text-2xl font-bold font-mono text-[#0f172a]">{resumen?.clientes.total ?? 0}</div>
                  <div className="text-[10px] text-[#64748b]">{resumen?.clientes.contratos_activos ?? 0} contratos activos</div>
                </div>
                <div className="border border-[#e2e8f0] bg-[#fafafa] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b] flex items-center gap-1"><Wifi className="w-3 h-3" /> Puertos libres</div>
                  <div className="text-2xl font-bold font-mono text-[#0085c8]">{resumen?.puertos.libres ?? 0}<span className="text-sm text-[#64748b]">/{resumen?.puertos.total ?? 0}</span></div>
                  <div className="text-[10px] text-[#64748b]">{resumen?.puertos.saturacion_pct ?? 0}% saturación</div>
                </div>
                <div className="border border-[#e2e8f0] bg-[#fafafa] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b] flex items-center gap-1"><Cable className="w-3 h-3" /> Fibra</div>
                  <div className="text-2xl font-bold font-mono text-[#0f172a]">{resumen?.cables.km ?? 0} km</div>
                  <div className="text-[10px] text-[#64748b]">{resumen?.cables.total ?? 0} cables</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="border border-[#e2e8f0]">
                  <div className="px-3 py-2 bg-[#f1f5f9] border-b border-[#e2e8f0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    Elementos por categoría
                  </div>
                  <div className="p-3 space-y-1.5">
                    {categorias.map(([cat, n]) => (
                      <div key={cat} className="flex items-center justify-between text-xs">
                        <span className="text-[#334155] capitalize">{cat.replace(/_/g, " ")}</span>
                        <span className="font-mono font-bold text-[#0f172a]">{n}</span>
                      </div>
                    ))}
                    {categorias.length === 0 && <div className="text-xs text-[#64748b]">Sin elementos.</div>}
                  </div>
                </div>
                <div className="border border-[#e2e8f0]">
                  <div className="px-3 py-2 bg-[#f1f5f9] border-b border-[#e2e8f0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    Clientes por estado
                  </div>
                  <div className="p-3 space-y-1.5">
                    {Object.entries(resumen?.clientes.por_estado || {}).map(([estado, n]) => (
                      <div key={estado} className="flex items-center justify-between text-xs">
                        <span className="text-[#334155] capitalize">{estado}</span>
                        <span className="font-mono font-bold text-[#0f172a]">{n}</span>
                      </div>
                    ))}
                    {Object.keys(resumen?.clientes.por_estado || {}).length === 0 && (
                      <div className="text-xs text-[#64748b]">Sin clientes.</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="border border-[#e2e8f0] p-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  <span className="text-[#334155]">Salud de red:</span>
                  <Badge className="rounded-none text-[10px] bg-red-50 text-red-700 border border-red-200">{resumen?.salud.errores ?? 0} errores</Badge>
                  <Badge className="rounded-none text-[10px] bg-amber-50 text-amber-700 border border-amber-200">{resumen?.salud.avisos ?? 0} avisos</Badge>
                </div>
                <Button variant="outline" size="sm" onClick={() => setTab("salud")} className="rounded-none h-7 text-[10px]">
                  Ver detalle
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="ocupacion" className="m-0">
              <div className="border border-[#e2e8f0] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f1f5f9] text-[#475569]">
                    <tr>
                      <th className="px-3 py-2 font-bold">CTO / contenedor</th>
                      <th className="px-3 py-2 font-bold">Categoría</th>
                      <th className="px-3 py-2 font-bold text-right">Total</th>
                      <th className="px-3 py-2 font-bold text-right">Libres</th>
                      <th className="px-3 py-2 font-bold text-right">Ocup.</th>
                      <th className="px-3 py-2 font-bold text-right">Reserv.</th>
                      <th className="px-3 py-2 font-bold text-right">Clientes</th>
                      <th className="px-3 py-2 font-bold">Saturación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ocupacion.length === 0 ? (
                      <tr><td colSpan={8} className="px-3 py-8 text-center text-[#64748b]">Sin CTOs en el proyecto.</td></tr>
                    ) : (
                      ocupacion.map((x) => (
                        <tr key={x.id} className="border-t border-[#e2e8f0] hover:bg-[#f8fafc]">
                          <td className="px-3 py-2 font-semibold text-[#0f172a]">{x.nombre}</td>
                          <td className="px-3 py-2 text-[#64748b] capitalize">{x.categoria || "-"}</td>
                          <td className="px-3 py-2 text-right font-mono">{x.total}</td>
                          <td className="px-3 py-2 text-right font-mono text-emerald-700">{x.libres}</td>
                          <td className="px-3 py-2 text-right font-mono text-red-700">{x.ocupados}</td>
                          <td className="px-3 py-2 text-right font-mono text-amber-700">{x.reservados}</td>
                          <td className="px-3 py-2 text-right font-mono">{x.clientes}</td>
                          <td className="px-3 py-2"><Barra pct={x.saturacion_pct} /></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            <TabsContent value="capacidad" className="m-0">
              <div className="border border-[#e2e8f0] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f1f5f9] text-[#475569]">
                    <tr>
                      <th className="px-3 py-2 font-bold">Splitter</th>
                      <th className="px-3 py-2 font-bold">Elemento</th>
                      <th className="px-3 py-2 font-bold">División</th>
                      <th className="px-3 py-2 font-bold text-right">Total OUT</th>
                      <th className="px-3 py-2 font-bold text-right">Libres</th>
                      <th className="px-3 py-2 font-bold text-right">Ocupados</th>
                      <th className="px-3 py-2 font-bold">Saturación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {capacidad.length === 0 ? (
                      <tr><td colSpan={7} className="px-3 py-8 text-center text-[#64748b]">Sin splitters registrados.</td></tr>
                    ) : (
                      capacidad.map((x) => (
                        <tr key={x.dispositivo_id} className="border-t border-[#e2e8f0] hover:bg-[#f8fafc]">
                          <td className="px-3 py-2 font-mono font-semibold text-[#0f172a]">{x.serie || `SPL-${x.dispositivo_id}`}</td>
                          <td className="px-3 py-2 text-[#334155]">{x.elemento}</td>
                          <td className="px-3 py-2 text-[#64748b]">{x.division || "-"}</td>
                          <td className="px-3 py-2 text-right font-mono">{x.total}</td>
                          <td className="px-3 py-2 text-right font-mono text-emerald-700">{x.libres}</td>
                          <td className="px-3 py-2 text-right font-mono text-red-700">{x.ocupados}</td>
                          <td className="px-3 py-2"><Barra pct={x.saturacion_pct} /></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            <TabsContent value="cobertura" className="m-0 space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="border border-[#e2e8f0] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">Clientes con puerto</div>
                  <div className="text-2xl font-bold font-mono text-emerald-700">{cobertura?.con_puerto ?? 0}</div>
                  <div className="text-[10px] text-[#64748b]">{cobertura?.cobertura_pct ?? 0}% de cobertura</div>
                </div>
                <div className="border border-[#e2e8f0] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">Clientes sin puerto</div>
                  <div className="text-2xl font-bold font-mono text-amber-700">{cobertura?.sin_puerto ?? 0}</div>
                  <div className="text-[10px] text-[#64748b]">de {cobertura?.total ?? 0} clientes</div>
                </div>
                <div className="border border-[#e2e8f0] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">CTOs con puertos libres</div>
                  <div className="text-2xl font-bold font-mono text-[#0085c8]">{cobertura?.ctos_con_libres ?? 0}</div>
                  <div className="text-[10px] text-[#64748b]">{cobertura?.ctos_saturadas ?? 0} saturadas</div>
                </div>
              </div>
              <div className="border border-[#e2e8f0]">
                <div className="px-3 py-2 bg-[#f1f5f9] border-b border-[#e2e8f0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                  Distribución de clientes por estado
                </div>
                <div className="p-3 grid grid-cols-4 gap-2">
                  {Object.entries(cobertura?.por_estado || {}).map(([estado, n]) => (
                    <div key={estado} className="border border-[#e2e8f0] p-2 text-center">
                      <div className="text-lg font-bold font-mono text-[#0f172a]">{n}</div>
                      <div className="text-[10px] text-[#64748b] capitalize">{estado}</div>
                    </div>
                  ))}
                  {Object.keys(cobertura?.por_estado || {}).length === 0 && (
                    <div className="col-span-4 text-xs text-[#64748b]">Sin clientes registrados.</div>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="salud" className="m-0 space-y-3">
              <div className="flex items-center gap-2">
                <Badge className="rounded-none text-[10px] bg-red-50 text-red-700 border border-red-200">
                  <AlertTriangle className="w-3 h-3 mr-1" /> {salud?.errores ?? 0} errores
                </Badge>
                <Badge className="rounded-none text-[10px] bg-amber-50 text-amber-700 border border-amber-200">
                  {salud?.avisos ?? 0} avisos
                </Badge>
                <span className="text-[10px] text-[#64748b]">{salud?.total ?? 0} hallazgos</span>
              </div>
              <div className="border border-[#e2e8f0]">
                {(salud?.hallazgos || []).length === 0 ? (
                  <div className="p-6 text-center text-xs text-emerald-700 flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> Red sin hallazgos.
                  </div>
                ) : (
                  (salud?.hallazgos || []).map((h, idx) => (
                    <div key={`${h.regla}-${idx}`} className="flex items-start gap-2 px-3 py-2 border-b border-[#e2e8f0] last:border-b-0">
                      <Badge className={`rounded-none text-[9px] font-bold border shrink-0 ${
                        h.severidad === "error"
                          ? "bg-red-50 text-red-700 border-red-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}>
                        {h.severidad}
                      </Badge>
                      <div className="min-w-0">
                        <div className="text-xs text-[#0f172a]">{h.mensaje}</div>
                        <div className="text-[10px] text-[#64748b] font-mono">{h.regla} · {h.entidad} #{h.entidad_id ?? "-"}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </TabsContent>

            <TabsContent value="programados" className="m-0 space-y-3">
              <div className="border border-[#e2e8f0]">
                <div className="px-3 py-2 bg-[#f1f5f9] border-b border-[#e2e8f0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                  Nuevo reporte programado
                </div>
                <div className="p-3 grid grid-cols-4 gap-2">
                  <Input
                    value={progNombre}
                    onChange={(e) => setProgNombre(e.target.value)}
                    placeholder="Nombre"
                    className="h-8 text-xs rounded-none"
                  />
                  <Select value={progFormato} onValueChange={setProgFormato}>
                    <SelectTrigger className="h-8 text-xs rounded-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="xlsx" className="text-xs">Excel (XLSX)</SelectItem>
                      <SelectItem value="csv" className="text-xs">CSV</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={progFrecuencia} onValueChange={setProgFrecuencia}>
                    <SelectTrigger className="h-8 text-xs rounded-none">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="diaria" className="text-xs">Diaria</SelectItem>
                      <SelectItem value="semanal" className="text-xs">Semanal</SelectItem>
                      <SelectItem value="mensual" className="text-xs">Mensual</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    className="h-8 text-xs rounded-none bg-[#0f172a] hover:bg-[#1e293b]"
                    disabled={!puedeEscribir || guardandoProg}
                    onClick={crearProgramado}
                  >
                    {guardandoProg ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <CalendarClock className="w-3.5 h-3.5 mr-1.5" />}
                    Programar
                  </Button>
                </div>
                <div className="px-3 pb-3 text-[11px] text-[#64748b]">
                  El programador revisa cada minuto y genera el archivo en
                  <span className="font-mono"> data/reportes_programados/</span>.
                </div>
              </div>

              <div className="border border-[#e2e8f0]">
                <div className="px-3 py-2 bg-[#f1f5f9] border-b border-[#e2e8f0] text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                  Programados ({programados.length})
                </div>
                <div className="divide-y divide-[#f1f5f9]">
                  {programados.map((p) => (
                    <div key={p.id} className="p-3 flex items-center gap-3">
                      <CalendarClock className="w-4 h-4 text-[#0085c8] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#0f172a]">
                          {p.nombre} <Badge variant="outline" className="rounded-none text-[9px] ml-1">{p.formato.toUpperCase()}</Badge>
                          <Badge variant="outline" className="rounded-none text-[9px] ml-1">{p.frecuencia}</Badge>
                        </div>
                        <div className="text-[10px] text-[#64748b] font-mono">
                          Próxima: {p.proxima_ejecucion ? new Date(p.proxima_ejecucion).toLocaleString() : "—"}
                          {p.ultima_ejecucion && ` · Última: ${new Date(p.ultima_ejecucion).toLocaleString()}`}
                        </div>
                        <div className="text-[10px] text-[#64748b] truncate">
                          {p.ultimo_archivo || "Sin archivo generado todavía"}
                        </div>
                      </div>
                      <Button variant="outline" size="sm" className="rounded-none h-7 text-[11px]" disabled={!puedeEscribir} onClick={() => ejecutarProgramado(p.id)}>
                        <Play className="w-3 h-3 mr-1" /> Ejecutar
                      </Button>
                      <Button variant="outline" size="sm" className="rounded-none h-7 text-[11px] text-red-600" disabled={!puedeEscribir} onClick={() => eliminarProgramado(p.id)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  ))}
                  {programados.length === 0 && (
                    <div className="p-4 text-xs text-[#64748b]">No hay reportes programados.</div>
                  )}
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      )}
    </WindowShell>
  )
}
