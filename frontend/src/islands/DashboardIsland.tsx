import React, { useEffect, useState, useCallback } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { api, type GeoJsonFeature } from "@/lib/api"
import {
  IconGrid as LayoutGrid,
  IconRefresh as RefreshCw,
  IconLoader as Loader2,
  IconCable as Cable,
  IconMapPin as MapPin,
  IconBox as Box,
  IconServer as Server,
  IconLayers as Layers,
  IconLightbulb as Lightbulb,
  IconActivity as Activity,
  IconGauge as Gauge,
  IconUsers as Users,
} from "@/lib/ui/icons"

interface DashboardIslandProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: number | null
  projectName: string
}

interface ResumenRed {
  puertos: { total: number; libres: number; ocupados: number; reservados: number; saturacion_pct: number }
  clientes: { total: number; contratos_activos: number; onts: number }
  cables: { total: number; metros: number; km: number }
  salud: { total: number; errores: number; avisos: number }
}

function haversineMeters(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const R = 6371e3
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dp = ((lat2 - lat1) * Math.PI) / 180
  const dl = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function calcCableMeters(features: GeoJsonFeature[]): number {
  let total = 0
  for (const f of features) {
    if (f.properties?.categoria !== "cables") continue
    const coords = f.geometry?.coordinates
    if (f.geometry?.type !== "LineString" || !Array.isArray(coords) || coords.length < 2) {
      continue
    }
    for (let i = 1; i < coords.length; i++) {
      const a = coords[i - 1]
      const b = coords[i]
      if (!Array.isArray(a) || !Array.isArray(b)) continue
      const [lon1, lat1] = a
      const [lon2, lat2] = b
      if (typeof lon1 === "number" && typeof lat1 === "number" && typeof lon2 === "number" && typeof lat2 === "number") {
        total += haversineMeters(lon1, lat1, lon2, lat2)
      }
    }
    const inst = f.properties?.propiedades_instancia || {}
    total += Number(inst.reserva_A_m || 0) + Number(inst.reserva_B_m || 0)
  }
  return Math.round(total)
}

export const DashboardIsland: React.FC<DashboardIslandProps> = ({
  open,
  onOpenChange,
  projectId,
  projectName,
}) => {
  const [features, setFeatures] = useState<GeoJsonFeature[]>([])
  const [resumen, setResumen] = useState<ResumenRed | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadStats = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setError(null)
    try {
      const [data, reporte] = await Promise.all([
        api.getElementosTodos(projectId),
        fetch(`/api/reportes/resumen?proyecto_id=${projectId}`).then(async (res) => {
          if (!res.ok) return null
          return (await res.json()) as ResumenRed
        }),
      ])
      setFeatures(data.features || [])
      setResumen(reporte)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    if (!open || !projectId) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) void loadStats()
    })
    return () => {
      cancelled = true
    }
  }, [open, projectId, loadStats])

  const countBy = (cats: string[]) =>
    features.filter((f) => cats.includes((f.properties?.categoria || "").toLowerCase())).length

  const totalCableM = calcCableMeters(features)
  const totalCableLabel =
    totalCableM >= 1000 ? `${(totalCableM / 1000).toFixed(2)} km` : `${totalCableM} m`

  const cards = [
    { label: "Postes", value: countBy(["poste", "postes"]), icon: MapPin },
    { label: "Cajas NAP", value: countBy(["cajanap", "caja", "cto"]), icon: Box },
    { label: "Mangas", value: countBy(["manga", "mufa"]), icon: Box },
    { label: "Armarios / POP", value: countBy(["armario", "pop"]), icon: Server },
    { label: "Cables", value: countBy(["cables", "cable"]), icon: Cable },
    { label: "Ductos", value: countBy(["ducto", "ductos"]), icon: Layers },
    { label: "OLTs", value: countBy(["olt"]), icon: Server },
    { label: "ODFs", value: countBy(["odf"]), icon: Server },
    { label: "Luminarias", value: countBy(["luminaria", "luminarias"]), icon: Lightbulb },
  ]

  return (
    <WindowShell
      open={open}
      onClose={() => onOpenChange(false)}
      title="Dashboard de Infraestructura"
      subtitle={`Proyecto activo: ${projectName || `#${projectId ?? "-"}`}`}
      icon={<LayoutGrid className="w-4 h-4 text-[#38bdf8] shrink-0" />}
      backdrop={true}
      defaultWidth="660px"
      headerActions={
        <button
          type="button"
          onClick={loadStats}
          disabled={loading}
          className="w-7 h-7 flex items-center justify-center bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition-colors"
          title="Actualizar estadísticas"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      }
      footerLeft={<span>Datos en vivo desde SQLite / PostGIS</span>}
    >
      {/* Cuerpo */}
      <div className="p-4 bg-white space-y-4 overflow-y-auto">
          {error && (
            <div className="p-2.5 text-xs bg-red-50 border border-red-200 text-red-700">
              {error}
            </div>
          )}

          {/* Barra de resumen rápido */}
          <div className="flex items-center justify-between px-3 py-2 bg-[#fafafa] border border-[#e3e3e3] text-xs">
            <div>
              <span className="text-[#64748b]">Total de elementos en mapa: </span>
              <strong className="text-[#141414] font-mono">{features.length}</strong>
            </div>
            <div>
              <span className="text-[#64748b]">Tendido de fibra estimado: </span>
              <strong className="text-[#0085c8] font-mono">{totalCableLabel}</strong>
            </div>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748b]">
              <Loader2 className="w-4 h-4 animate-spin text-[#0085c8]" />
              <span>Calculando inventario de planta externa...</span>
            </div>
          ) : (
            <>
            <div className="grid grid-cols-3 gap-2.5">
              {cards.map((c) => {
                const Icon = c.icon
                return (
                  <div
                    key={c.label}
                    className="bg-[#fafafa] border border-[#e3e3e3] p-3 flex flex-col items-center justify-center text-center hover:border-[#0085c8] transition-colors"
                  >
                    <Icon className="w-4 h-4 text-[#64748b] mb-1" />
                    <div className="text-2xl font-bold text-[#141414] font-mono leading-tight">
                      {c.value}
                    </div>
                    <div className="text-[11px] font-medium text-[#64748b] mt-0.5">
                      {c.label}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="border border-[#e3e3e3] bg-white p-3 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#475569]">
                <span>Distribución de la red</span>
                <span className="font-mono text-[#64748b]">{features.length} elementos</span>
              </div>
              {cards.filter((c) => c.value > 0).length === 0 ? (
                <div className="text-[11px] text-[#64748b] py-2 text-center">
                  El proyecto aún no tiene elementos.
                </div>
              ) : (
                cards
                  .filter((c) => c.value > 0)
                  .map((c) => {
                    const pct = features.length ? (c.value / features.length) * 100 : 0
                    return (
                      <div key={c.label}>
                        <div className="flex items-center justify-between text-[10px] text-[#475569]">
                          <span>{c.label}</span>
                          <span className="font-mono">
                            {c.value} · {pct.toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-1.5 bg-[#f1f5f9] mt-0.5">
                          <div
                            className="h-1.5 bg-[#0085c8]"
                            style={{ width: `${Math.max(2, pct)}%` }}
                          />
                        </div>
                      </div>
                    )
                  })
              )}
            </div>

            {resumen && (
              <div className="grid grid-cols-4 gap-2.5">
                {[
                  {
                    label: "Puertos libres",
                    value: `${resumen.puertos.libres}/${resumen.puertos.total}`,
                    sub: `${resumen.puertos.saturacion_pct}% saturación`,
                    icon: Gauge,
                  },
                  {
                    label: "Clientes",
                    value: resumen.clientes.total,
                    sub: `${resumen.clientes.contratos_activos} contratos activos`,
                    icon: Users,
                  },
                  {
                    label: "Fibra",
                    value: `${resumen.cables.km} km`,
                    sub: `${resumen.cables.total} cables`,
                    icon: Cable,
                  },
                  {
                    label: "Salud de red",
                    value: resumen.salud.errores ? `${resumen.salud.errores} err` : "OK",
                    sub: `${resumen.salud.avisos} avisos`,
                    icon: Activity,
                  },
                ].map((c) => {
                  const Icon = c.icon
                  return (
                    <div
                      key={c.label}
                      className="bg-white border border-[#e3e3e3] p-2.5 flex flex-col items-center justify-center text-center hover:border-[#0085c8] transition-colors"
                    >
                      <Icon className="w-3.5 h-3.5 text-[#0085c8] mb-1" />
                      <div className="text-lg font-bold text-[#141414] font-mono leading-tight">
                        {c.value}
                      </div>
                      <div className="text-[10px] font-medium text-[#64748b]">{c.label}</div>
                      <div className="text-[9px] text-[#94a3b8]">{c.sub}</div>
                    </div>
                  )
                })}
              </div>
            )}
            </>
          )}
        </div>
    </WindowShell>
  )
}
