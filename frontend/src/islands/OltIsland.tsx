import React, { useCallback, useEffect, useMemo, useState } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useCanWrite } from "./useCanWrite"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  IconWarning as AlertTriangle,
  IconCheckCircle as CheckCircle2,
  IconLoader as Loader2,
  IconRefresh as RefreshCw,
  IconServer as Server,
  IconWifi as Wifi,
} from "@/lib/ui/icons"

interface OltIslandProps {
  open: boolean
  onClose: () => void
  projectId: number | null
  projectName: string
}

interface Elemento {
  properties: {
    id: number
    categoria: string
    nombre?: string
    tipo_nombre?: string
    propiedades_instancia?: Record<string, any>
  }
}
interface Onu {
  id: number
  serial: string
  mac: string | null
  modelo: string | null
  estado: string
  potencia_dbm: number | null
  puerto_pon: string | null
  cliente_id: number | null
}
interface Alarma {
  id: number
  tipo: string
  severidad: string
  mensaje: string
  activa: boolean
  creada_en: string | null
}
interface Adaptador {
  nombre: string
  disponible: boolean
  descripcion: string
}

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
  return data as T
}

const ESTADO_CLASE: Record<string, string> = {
  activo: "bg-emerald-50 text-emerald-700 border-emerald-200",
  degradado: "bg-amber-50 text-amber-700 border-amber-200",
  offline: "bg-red-50 text-red-700 border-red-200",
  provisionando: "bg-sky-50 text-sky-700 border-sky-200",
}

export const OltIsland: React.FC<OltIslandProps> = ({
  open,
  onClose,
  projectId,
  projectName,
}) => {
  const puedeEscribir = useCanWrite()
  const [olts, setOlts] = useState<Elemento[]>([])
  const [oltId, setOltId] = useState("")
  const [onus, setOnus] = useState<Onu[]>([])
  const [alarmas, setAlarmas] = useState<Alarma[]>([])
  const [adaptadores, setAdaptadores] = useState<Adaptador[]>([])
  const [loading, setLoading] = useState(false)
  const [sincronizando, setSincronizando] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null)
  const [nueva, setNueva] = useState({ serial: "", modelo: "HG8245H", puerto_pon: "PON 1" })

  const cargarOnus = useCallback(async (id: string) => {
    if (!id) {
      setOnus([])
      setAlarmas([])
      return
    }
    const [o, a] = await Promise.all([
      jsonFetch<Onu[]>(`/api/olt/elementos/${id}/onus`),
      jsonFetch<Alarma[]>(`/api/olt/elementos/${id}/alarmas`),
    ])
    setOnus(o)
    setAlarmas(a)
  }, [])

  const cargar = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setFeedback(null)
    try {
      const [todos, ad] = await Promise.all([
        jsonFetch<{ features: Elemento[] }>(`/api/elementos/todos?proyecto_id=${projectId}`),
        jsonFetch<Adaptador[]>("/api/olt/adaptadores"),
      ])
      const lista = (todos.features || []).filter(
        (f) => String(f.properties?.categoria || "").toLowerCase() === "olt"
      )
      setOlts(lista)
      setAdaptadores(ad)
      const actual = oltId || (lista[0] ? String(lista[0].properties.id) : "")
      setOltId(actual)
      if (actual) await cargarOnus(actual)
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setLoading(false)
    }
  }, [projectId, oltId, cargarOnus])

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

  const sincronizar = async () => {
    if (!oltId) return
    setSincronizando(true)
    setFeedback(null)
    try {
      const res = await jsonFetch<{ onus: number; alarmas: number }>(
        `/api/olt/elementos/${oltId}/sincronizar`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ adaptador: "simulado", config: { onus: 4 } }),
        }
      )
      setFeedback({ type: "ok", msg: `Sincronizado: ${res.onus} ONUs, ${res.alarmas} alarmas.` })
      await cargarOnus(oltId)
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    } finally {
      setSincronizando(false)
    }
  }

  const aprovisionar = async () => {
    if (!oltId || !nueva.serial.trim()) {
      setFeedback({ type: "err", msg: "El serial es obligatorio." })
      return
    }
    try {
      await jsonFetch(`/api/olt/elementos/${oltId}/aprovisionar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nueva),
      })
      setNueva({ serial: "", modelo: "HG8245H", puerto_pon: "PON 1" })
      setFeedback({ type: "ok", msg: "ONU aprovisionada." })
      await cargarOnus(oltId)
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const reconocer = async (id: number) => {
    try {
      await jsonFetch(`/api/olt/alarmas/${id}/reconocer`, { method: "POST" })
      await cargarOnus(oltId)
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const darDeBaja = async (onu: Onu) => {
    try {
      await jsonFetch(`/api/olt/elementos/${oltId}/onus/${onu.id}`, { method: "DELETE" })
      setFeedback({ type: "ok", msg: `ONU ${onu.serial} dada de baja.` })
      await cargarOnus(oltId)
    } catch (err) {
      setFeedback({ type: "err", msg: (err as Error).message })
    }
  }

  const resumen = useMemo(() => {
    const estados: Record<string, number> = {}
    onus.forEach((o) => { estados[o.estado] = (estados[o.estado] || 0) + 1 })
    return {
      total: onus.length,
      activas: alarmas.filter((a) => a.activa).length,
      estados,
    }
  }, [onus, alarmas])

  const oltActual = olts.find((o) => String(o.properties.id) === oltId)

  return (
    <WindowShell
      open={open}
      onClose={onClose}
      title="OLT / ONT"
      subtitle={`Proyecto: ${projectName || `#${projectId ?? "-"}`}`}
      icon={<Server className="w-4 h-4 text-[#38bdf8] shrink-0" />}
      backdrop
      defaultWidth="980px"
      defaultHeight="700px"
      feedback={feedback}
      footerLeft={<span>Inventario, alarmas y aprovisionamiento con adaptador simulado.</span>}
      headerActions={
        <Button
          type="button"
          size="sm"
          className="h-7 text-xs rounded-none bg-white/10 hover:bg-white/20"
          onClick={sincronizar}
          disabled={!puedeEscribir || !oltId || sincronizando}
        >
          {sincronizando ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1" />}
          Sincronizar
        </Button>
      }
    >
      <div className="p-4 space-y-3 overflow-y-auto">
        {loading ? (
          <div className="py-10 text-center text-xs text-[#64748b]">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> Cargando OLT...
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#64748b]">OLT:</span>
              <Select
                value={oltId || "__none__"}
                onValueChange={(v) => {
                  const id = v === "__none__" ? "" : v
                  setOltId(id)
                  cargarOnus(id)
                }}
              >
                <SelectTrigger className="h-8 w-72 text-xs rounded-none">
                  <SelectValue placeholder="Selecciona OLT..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__" className="text-xs">Sin OLT</SelectItem>
                  {olts.map((o) => (
                    <SelectItem key={o.properties.id} value={String(o.properties.id)} className="text-xs">
                      #{o.properties.id} · {o.properties.nombre || o.properties.tipo_nombre || "OLT"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {oltActual && (
                <Badge variant="outline" className="rounded-none text-[10px]">
                  {oltActual.properties.tipo_nombre || "OLT"}
                </Badge>
              )}
              <span className="text-[11px] text-[#64748b] ml-auto">
                Adaptadores: {adaptadores.map((a) => `${a.nombre}${a.disponible ? "" : " (n/d)"}`).join(", ")}
              </span>
            </div>

            {olts.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#64748b] border border-[#e2e8f0]">
                El proyecto no tiene ninguna OLT. Créala en el mapa para sincronizar.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-2.5">
                  {[
                    { label: "ONUs", value: resumen.total, icon: Wifi },
                    { label: "Activas", value: resumen.estados.activo || 0, icon: CheckCircle2 },
                    { label: "Degradadas", value: resumen.estados.degradado || 0, icon: AlertTriangle },
                    { label: "Alarmas activas", value: resumen.activas, icon: AlertTriangle },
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

                <div className="border border-[#e2e8f0]">
                  <div className="px-3 py-2 bg-[#f1f5f9] border-b text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                    Inventario de ONUs
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    <table className="w-full text-[11px]">
                      <thead className="bg-[#f8fafc] text-[#64748b]">
                        <tr>
                          <th className="text-left px-2 py-1 font-medium">Serial</th>
                          <th className="text-left px-2 py-1 font-medium">Modelo</th>
                          <th className="text-left px-2 py-1 font-medium">PON</th>
                          <th className="text-left px-2 py-1 font-medium">Estado</th>
                          <th className="text-right px-2 py-1 font-medium">Potencia</th>
                          <th className="text-right px-2 py-1 font-medium">Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {onus.map((o) => (
                          <tr key={o.id} className="border-t border-[#f1f5f9]">
                            <td className="px-2 py-1 font-mono">{o.serial}</td>
                            <td className="px-2 py-1">{o.modelo || "—"}</td>
                            <td className="px-2 py-1">{o.puerto_pon || "—"}</td>
                            <td className="px-2 py-1">
                              <Badge className={`rounded-none text-[9px] border ${ESTADO_CLASE[o.estado] || ""}`}>{o.estado}</Badge>
                            </td>
                            <td className="px-2 py-1 text-right font-mono">{o.potencia_dbm != null ? `${o.potencia_dbm} dBm` : "—"}</td>
                            <td className="px-2 py-1 text-right">
                              <Button variant="outline" size="sm" className="rounded-none h-6 text-[10px] text-red-600" onClick={() => darDeBaja(o)}>
                                Baja
                              </Button>
                            </td>
                          </tr>
                        ))}
                        {onus.length === 0 && (
                          <tr><td colSpan={6} className="px-2 py-4 text-center text-[#64748b]">Sin ONUs. Pulsa Sincronizar.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-[#e2e8f0]">
                    <div className="px-3 py-2 bg-[#f1f5f9] border-b text-[10px] font-bold uppercase tracking-wider text-[#475569]">Aprovisionar ONU</div>
                    <div className="p-3 space-y-2">
                      <Input placeholder="Serial" value={nueva.serial} onChange={(e) => setNueva({ ...nueva, serial: e.target.value })} className="h-7 text-xs rounded-none" />
                      <div className="grid grid-cols-2 gap-2">
                        <Input placeholder="Modelo" value={nueva.modelo} onChange={(e) => setNueva({ ...nueva, modelo: e.target.value })} className="h-7 text-xs rounded-none" />
                        <Input placeholder="PON" value={nueva.puerto_pon} onChange={(e) => setNueva({ ...nueva, puerto_pon: e.target.value })} className="h-7 text-xs rounded-none" />
                      </div>
                      <Button className="h-7 text-[11px] rounded-none bg-[#0f172a] hover:bg-[#1e293b]" disabled={!puedeEscribir} onClick={aprovisionar}>
                        Aprovisionar
                      </Button>
                    </div>
                  </div>

                  <div className="border border-[#e2e8f0]">
                    <div className="px-3 py-2 bg-[#f1f5f9] border-b text-[10px] font-bold uppercase tracking-wider text-[#475569]">Alarmas</div>
                    <div className="p-3 space-y-1.5 max-h-40 overflow-y-auto">
                      {alarmas.map((a) => (
                        <div key={a.id} className="flex items-start gap-2 text-[11px]">
                          <Badge className={`rounded-none text-[9px] border ${a.severidad === "critica" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                            {a.severidad}
                          </Badge>
                          <span className={`flex-1 ${a.activa ? "text-[#0f172a]" : "text-[#94a3b8] line-through"}`}>{a.mensaje}</span>
                          {a.activa && (
                            <Button variant="outline" size="sm" className="rounded-none h-6 text-[10px]" disabled={!puedeEscribir} onClick={() => reconocer(a.id)}>
                              Reconocer
                            </Button>
                          )}
                        </div>
                      ))}
                      {alarmas.length === 0 && <div className="text-[11px] text-[#64748b]">Sin alarmas.</div>}
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </WindowShell>
  )
}
