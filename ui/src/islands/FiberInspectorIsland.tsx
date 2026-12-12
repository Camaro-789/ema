import React, { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Cable,
  Route,
  X,
  MapPin,
  RefreshCw,
  Plus,
  Box,
  Disc,
  Server,
  FileText,
} from "lucide-react"

export interface TimelineNode {
  id: number
  orden: number
  nombre: string
  categoria: string
  pasoM: number | null
  acumuladaM: number | null
  otros?: Array<{ id: number; nombre: string; categoria: string }>
}

export interface RouteSummaryData {
  armarios: number
  postes: number
  totalMeters: number
  rutaTrazado: boolean
  aviso?: string
}

export interface FiberInspectorIslandProps {
  cableId: number | null
  open: boolean
  onClose: () => void
}

const COLOR_PRESETS = [
  "#0071e3",
  "#0284c7",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#111111",
]

export const FiberInspectorIsland: React.FC<FiberInspectorIslandProps> = ({
  cableId,
  open,
  onClose,
}) => {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<"info" | "ruta">("info")

  // --- Form State ---
  const [nombre, setNombre] = useState("")
  const [tipoId, setTipoId] = useState<number | null>(null)
  const [nivel, setNivel] = useState("Distribución")
  const [color, setColor] = useState("#0071e3")
  const [estiloLinea, setEstiloLinea] = useState<"solido" | "rayado">("solido")
  const [implantado, setImplantado] = useState(false)
  const [observaciones, setObservaciones] = useState("")
  const [etiquetas, setEtiquetas] = useState<string[]>([])

  // --- Catalogs ---
  const [tiposList, setTiposList] = useState<Array<{ id: number; nombre: string }>>([])
  const [etiquetasCatalogo, setEtiquetasCatalogo] = useState<Array<{ id: number; nombre: string; color?: string }>>([])
  const [newTagName, setNewTagName] = useState("")
  const [creatingTag, setCreatingTag] = useState(false)

  // --- Trazado Metrics ---
  const [puntaA, setPuntaA] = useState("—")
  const [puntaB, setPuntaB] = useState("—")
  const [postesRutaTexto, setPostesRutaTexto] = useState("—")
  const [distPostesTexto, setDistPostesTexto] = useState("—")
  const [looses, setLooses] = useState(1)
  const [ocupacionBadge, setOcupacionBadge] = useState("0 / 12")
  const [longitudPlana, setLongitudPlana] = useState(0)

  // --- Route Timeline ---
  const [routeSummary, setRouteSummary] = useState<RouteSummaryData | null>(null)
  const [timelineNodes, setTimelineNodes] = useState<TimelineNode[]>([])

  // Raw original instance properties to preserve unseen attributes
  const [rawInstProps, setRawInstProps] = useState<Record<string, any>>({})

  useEffect(() => {
    if (!open || !cableId) {
      return
    }

    let isCancelled = false
    setLoading(true)

    const loadData = async () => {
      try {
        const win = window as any
        const resCable = await fetch(`/api/elementos/${cableId}`)
        if (!resCable.ok) throw new Error("No se pudo cargar la fibra")
        const cableData = await resCable.json()

        if (isCancelled) return

        const props = cableData.properties || cableData
        const instProps = props.propiedades_instancia || {}
        setRawInstProps(instProps)

        // Asignación de campos
        setNombre(props.nombre || instProps.nombre || `Cable #${cableId}`)
        setTipoId(props.tipo_id ? Number(props.tipo_id) : null)
        setNivel(instProps.nivel || "Distribución")
        setColor(instProps.color || props.color || "#0071e3")
        setEstiloLinea(
          instProps.rayado === true || instProps.estilo_linea === "rayado" ? "rayado" : "solido"
        )
        setImplantado(instProps.implantado === true)
        setObservaciones(instProps.notes || instProps.observaciones || props.observaciones || "")

        // Etiquetas
        let rawTags = instProps.etiquetas || instProps.etiqueta || props.etiquetas || props.etiqueta || []
        if (typeof rawTags === "string") {
          rawTags = rawTags.split(",").map((s: string) => s.trim()).filter(Boolean)
        } else if (!Array.isArray(rawTags)) {
          rawTags = []
        }
        setEtiquetas([...rawTags])

        // Cargar tipos de cable del proyecto
        const proyId = props.proyecto_id || win.currentProjectId
        if (proyId) {
          try {
            const resTipos = await fetch(`/api/tipos/cables?proyecto_id=${proyId}`)
            if (resTipos.ok) {
              const tipos = await resTipos.json()
              const cablesTipos = (Array.isArray(tipos) ? tipos : [])
                .filter((t: any) => String(t.categoria || "").toLowerCase() === "cables")
                .map((t: any) => ({
                  id: Number(t.id),
                  nombre: t.nombre_id || t.nombre || `Tipo #${t.id}`,
                }))
              setTiposList(cablesTipos)
            }
          } catch {
            // Ignorar fallback
          }

          try {
            const resTags = await fetch(`/api/etiquetas?proyecto_id=${proyId}&grupo=cables`)
            if (resTags.ok) {
              const tags = await resTags.json()
              setEtiquetasCatalogo(Array.isArray(tags) ? tags : [])
            }
          } catch {
            // Ignorar fallback
          }
        }

        // Cargar ocupación de hilos y tubos
        try {
          const resHilos = await fetch(`/api/cables/${cableId}/hilos`)
          if (resHilos.ok) {
            const hData = await resHilos.json()
            const tubos = hData.tubos || []
            const totalH = tubos.reduce((s: number, t: any) => s + (t.hilos || []).length, 0)
            const usadasH = tubos.reduce(
              (s: number, t: any) =>
                s + (t.hilos || []).filter((h: any) => h.estado && h.estado !== "libre").length,
              0
            )
            setLooses(tubos.length || 1)
            setOcupacionBadge(`${usadasH} / ${totalH || 12}`)
          }
        } catch {
          // fallback
        }

        // Resolución del Trazado Geométrico
        let features: any[] = []
        if (proyId) {
          try {
            const resFeat = await fetch(`/api/elementos/todos?proyecto_id=${proyId}`)
            if (resFeat.ok) {
              const geojson = await resFeat.json()
              features = geojson.features || []
            }
          } catch {
            // fallback
          }
        }

        // Recuperar geometría canónica del cable
        const enInventario = features.find(
          (f: any) => Number(f.id ?? f.properties?.id) === Number(cableId),
        )
        const geom = (enInventario && enInventario.geometry) || cableData.geometry || null

        if (win.FTTHFibraInspector && typeof win.FTTHFibraInspector.resolverRecorridoFibra === "function") {
          const coords = win.FTTHFibraInspector.coordsDeTrazado(geom)
          const recorrido = win.FTTHFibraInspector.resolverRecorridoFibra(
            coords,
            features,
            instProps.postes_intermedios,
            instProps.trazado_ruta
          )

          const distTotal = recorrido.total_m || 0
          setLongitudPlana(distTotal)

          // Puntas
          const pA = (recorrido.punta_a && recorrido.punta_a.nombre) || instProps.extremo_a || "—"
          const pB = (recorrido.punta_b && recorrido.punta_b.nombre) || instProps.extremo_b || "—"
          setPuntaA(pA)
          setPuntaB(pB)

          const listaRuta =
            recorrido.postes_trazado && recorrido.postes_trazado.length
              ? recorrido.postes_trazado
              : recorrido.postes || []

          const nArm = listaRuta.filter((p: any) => p.categoria === "armario").length
          const nPost = listaRuta.filter((p: any) => p.categoria === "poste" || p.es_poste).length

          const itemsDesc: string[] = []
          if (nArm) itemsDesc.push(`${nArm} armario${nArm > 1 ? "s" : ""}`)
          if (nPost) itemsDesc.push(`${nPost} poste${nPost > 1 ? "s" : ""}`)

          setPostesRutaTexto(
            itemsDesc.length
              ? `${itemsDesc.join(", ")}${recorrido.ruta_trazado ? " (orden de trazado)" : ""}`
              : "— (sin postes ni armarios)"
          )

          setDistPostesTexto(
            listaRuta.length >= 2 ? `${recorrido.distancia_postes_m.toFixed(1)} m` : "—"
          )

          setRouteSummary({
            armarios: nArm,
            postes: nPost,
            totalMeters: distTotal,
            rutaTrazado: Boolean(recorrido.ruta_trazado),
          })

          // Nodos para el timeline
          const mappedNodes: TimelineNode[] = listaRuta.map((p: any, idx: number) => ({
            id: Number(p.id),
            orden: idx + 1,
            nombre: p.nombre || `Poste #${p.id}`,
            categoria: p.categoria || "poste",
            pasoM: p.paso_m != null ? Number(p.paso_m) : null,
            acumuladaM: p.acumulada_m != null ? Number(p.acumulada_m) : null,
            otros: p.otros || [],
          }))
          setTimelineNodes(mappedNodes)

          // Si tiene postes o armarios, abrir pestaña de ruta por conveniencia
          if (nArm + nPost > 0) {
            setActiveTab("ruta")
          } else {
            setActiveTab("info")
          }
        }
      } catch (err) {
        console.error("[FiberInspectorIsland] Error cargando datos:", err)
      } finally {
        if (!isCancelled) setLoading(false)
      }
    }

    loadData()

    return () => {
      isCancelled = true
    }
  }, [open, cableId])

  const handleSave = async () => {
    if (!cableId) return
    setSaving(true)
    try {
      const payload = {
        tipo_id: tipoId ? Number(tipoId) : undefined,
        propiedades_instancia: {
          ...rawInstProps,
          nombre: nombre.trim() || `Cable #${cableId}`,
          color,
          nivel,
          estilo_linea: estiloLinea,
          rayado: estiloLinea === "rayado",
          implantado,
          notes: observaciones.trim(),
          observaciones: observaciones.trim(),
          etiquetas,
          etiqueta: etiquetas[0] || "",
        },
      }

      const res = await fetch(`/api/elementos/${cableId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      const win = window as any
      if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
        win.FTTHTipos.showToast("✓ Propiedades de fibra guardadas", "success")
      }

      if (win.FTTHMapa && typeof win.FTTHMapa.cargarTodosElementos === "function") {
        win.FTTHMapa.cargarTodosElementos()
      }

      if (win.FTTHPopPapel && typeof win.FTTHPopPapel.recargarNodoActual === "function") {
        win.FTTHPopPapel.recargarNodoActual()
      }

      onClose()
    } catch (err: any) {
      const win = window as any
      if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
        win.FTTHTipos.showToast("Error al guardar fibra: " + err.message, "error")
      }
    } finally {
      setSaving(false)
    }
  }

  const handleCreateTag = async () => {
    if (!newTagName.trim()) return
    const win = window as any
    const proyId = win.currentProjectId
    try {
      const res = await fetch("/api/etiquetas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: newTagName.trim(),
          color: color || "#0284c7",
          categoria: "cables",
          proyecto_id: proyId,
        }),
      })
      if (res.ok) {
        const created = await res.json()
        setEtiquetasCatalogo((prev) => [...prev, created])
        if (!etiquetas.includes(created.nombre)) {
          setEtiquetas((prev) => [...prev, created.nombre])
        }
        setNewTagName("")
        setCreatingTag(false)
      }
    } catch (err) {
      console.warn("Error creando etiqueta:", err)
    }
  }

  const handleNodeClick = (nodeId: number) => {
    const win = window as any
    if (win.FTTHMapa && typeof win.FTTHMapa.resaltarElemento === "function") {
      win.FTTHMapa.resaltarElemento(nodeId)
    }
  }

  if (!open || !cableId) return null

  return (
    <div
      className="fixed top-0 right-0 bottom-0 z-[550000] w-[420px] sm:w-[460px] bg-white border-l border-slate-300 shadow-2xl flex flex-col pointer-events-auto select-none"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      {/* Header Navy OZMap */}
      <div className="bg-[#09192d] text-white p-3.5 flex items-center justify-between border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex items-center justify-center w-8 h-8 rounded-none bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex-shrink-0">
            <Cable className="w-4 h-4" />
          </span>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
              Propiedades de Fibra
            </span>
            <span className="text-sm font-bold text-white truncate">
              {loading ? "Cargando..." : nombre || `Cable #${cableId}`}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-none transition-colors"
          title="Cerrar inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs Segmented */}
      <div className="px-3 pt-2.5 bg-slate-100 border-b border-slate-200 flex-shrink-0">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "info" | "ruta")}>
          <TabsList className="grid grid-cols-2 w-full h-8 bg-slate-200/80 p-0.5 rounded-none">
            <TabsTrigger
              value="info"
              className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" /> Información
            </TabsTrigger>
            <TabsTrigger
              value="ruta"
              className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
            >
              <Route className="w-3.5 h-3.5" /> Ruta de fibra
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Body Scrollable */}
      <div className="flex-1 overflow-y-auto p-4 text-xs">
        {activeTab === "info" && (
          <div className="flex flex-col gap-4">
            {/* 1. Identificación */}
            <div className="flex flex-col gap-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
                Identificación
              </span>

              <div className="flex flex-col gap-1">
                <Label className="text-[11px] font-semibold text-slate-700">Nombre:</Label>
                <div className="flex gap-1.5">
                  <Input
                    type="text"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    className="h-8 text-xs border-slate-300"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2 text-slate-500 hover:text-slate-800"
                    title="Regenerar nombre por defecto"
                    onClick={() => setNombre(`Cable #${cableId}`)}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] font-semibold text-slate-700">Tipo de cable:</Label>
                  <select
                    value={tipoId ? String(tipoId) : ""}
                    onChange={(e) => setTipoId(e.target.value ? Number(e.target.value) : null)}
                    className="h-8 text-xs border border-slate-300 rounded-none px-2 bg-white text-slate-900"
                  >
                    <option value="">Seleccionar tipo...</option>
                    {tiposList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] font-semibold text-slate-700">Nivel:</Label>
                  <select
                    value={nivel}
                    onChange={(e) => setNivel(e.target.value)}
                    className="h-8 text-xs border border-slate-300 rounded-none px-2 bg-white text-slate-900"
                  >
                    <option value="Distribución">Distribución</option>
                    <option value="Alimentación">Alimentación</option>
                    <option value="Acceso (Drop)">Acceso (Drop)</option>
                    <option value="Terciario">Terciario</option>
                  </select>
                </div>
              </div>

              {/* Etiquetas */}
              <div className="flex flex-col gap-1.5">
                <Label className="text-[11px] font-semibold text-slate-700">Etiquetas:</Label>
                <div className="flex flex-wrap gap-1.5 min-h-7 p-1.5 rounded-none border border-slate-200 bg-slate-50">
                  {etiquetas.length > 0 ? (
                    etiquetas.map((tag) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                        className="text-[10.5px] px-2 py-0.5 bg-slate-200 text-slate-800 gap-1"
                      >
                        {tag}
                        <X
                          className="w-3 h-3 cursor-pointer hover:text-red-600"
                          onClick={() => setEtiquetas(etiquetas.filter((t) => t !== tag))}
                        />
                      </Badge>
                    ))
                  ) : (
                    <span className="text-[10.5px] text-slate-400 italic">
                      Sin etiquetas asignadas
                    </span>
                  )}
                </div>

                <div className="flex gap-1.5 mt-0.5">
                  <select
                    onChange={(e) => {
                      const val = e.target.value
                      if (val && !etiquetas.includes(val)) {
                        setEtiquetas([...etiquetas, val])
                      }
                      e.target.value = ""
                    }}
                    className="h-7 text-xs border border-slate-300 rounded-none px-2 bg-white flex-1"
                  >
                    <option value="">+ Seleccionar etiqueta existente...</option>
                    {etiquetasCatalogo.map((catTag) => (
                      <option key={catTag.id} value={catTag.nombre}>
                        {catTag.nombre}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-[10.5px] text-[#0085c8] border-[#0085c8] hover:bg-blue-50"
                    onClick={() => setCreatingTag(!creatingTag)}
                  >
                    <Plus className="w-3 h-3" /> Nueva
                  </Button>
                </div>

                {creatingTag && (
                  <div className="p-2 rounded-none border border-slate-300 bg-slate-50 flex gap-1.5 mt-1">
                    <Input
                      type="text"
                      placeholder="Nueva etiqueta..."
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      className="h-7 text-xs border-slate-300 flex-1"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 px-2 text-xs bg-[#09192d] text-white"
                      onClick={handleCreateTag}
                    >
                      Guardar
                    </Button>
                  </div>
                )}
              </div>

              {/* Color y Estilo */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] font-semibold text-slate-700">Color:</Label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-7 h-7 rounded-none border border-slate-300 cursor-pointer p-0.5 bg-white"
                    />
                    <div className="flex flex-wrap gap-1">
                      {COLOR_PRESETS.slice(0, 4).map((c) => (
                        <span
                          key={c}
                          onClick={() => setColor(c)}
                          className="w-4 h-4 rounded-none cursor-pointer border border-slate-300"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] font-semibold text-slate-700">Estilo:</Label>
                  <select
                    value={estiloLinea}
                    onChange={(e) => setEstiloLinea(e.target.value as "solido" | "rayado")}
                    className="h-8 text-xs border border-slate-300 rounded-none px-2 bg-white text-slate-900"
                  >
                    <option value="solido">Línea sólida</option>
                    <option value="rayado">Línea rayada (Troncal)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 2. Trazado y Puntas */}
            <div className="flex flex-col gap-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
                Trazado y Métricas
              </span>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-0.5 p-2 rounded-none bg-slate-50 border border-slate-200">
                  <span className="text-[9.5px] font-bold text-slate-500 uppercase">
                    Punta Inicial (A)
                  </span>
                  <span className="text-xs font-semibold text-slate-800 truncate">{puntaA}</span>
                </div>
                <div className="flex flex-col gap-0.5 p-2 rounded-none bg-slate-50 border border-slate-200">
                  <span className="text-[9.5px] font-bold text-slate-500 uppercase">
                    Punta Final (B)
                  </span>
                  <span className="text-xs font-semibold text-slate-800 truncate">{puntaB}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-0.5 p-2 rounded-none bg-slate-50 border border-slate-200">
                  <span className="text-[9.5px] font-bold text-slate-500 uppercase">
                    Postes en Ruta
                  </span>
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {postesRutaTexto}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 p-2 rounded-none bg-slate-50 border border-slate-200">
                  <span className="text-[9.5px] font-bold text-slate-500 uppercase">
                    Distancia Entre Postes
                  </span>
                  <span className="text-xs font-semibold text-slate-800 font-mono">
                    {distPostesTexto}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-0.5 p-2 rounded-none bg-slate-50 border border-slate-200">
                  <span className="text-[9.5px] font-bold text-slate-500 uppercase">
                    Buffers (Looses)
                  </span>
                  <span className="text-xs font-semibold text-slate-800 font-mono">
                    {looses}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 p-2 rounded-none bg-slate-50 border border-slate-200">
                  <span className="text-[9.5px] font-bold text-slate-500 uppercase">
                    Ocupación
                  </span>
                  <span className="text-xs font-semibold text-slate-800 font-mono">
                    {ocupacionBadge}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-0.5 p-2 rounded-none bg-slate-50 border border-slate-200">
                  <span className="text-[9.5px] font-bold text-slate-500 uppercase">
                    Longitud Plana
                  </span>
                  <span className="text-xs font-semibold text-slate-800 font-mono">
                    {longitudPlana.toFixed(2)} m
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 p-2 rounded-none bg-slate-50 border border-slate-200">
                  <span className="text-[9.5px] font-bold text-slate-500 uppercase">
                    Implantación
                  </span>
                  <label className="flex items-center gap-1.5 cursor-pointer mt-0.5">
                    <input
                      type="checkbox"
                      checked={implantado}
                      onChange={(e) => setImplantado(e.target.checked)}
                      className="accent-[#0085c8] w-3.5 h-3.5"
                    />
                    <span className="text-xs font-semibold text-slate-800">
                      {implantado ? "Implantado" : "No implantado"}
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* 3. Observaciones */}
            <div className="flex flex-col gap-1">
              <Label className="text-[11px] font-semibold text-slate-700">Observaciones:</Label>
              <textarea
                rows={3}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Notas sobre este cable de fibra óptica..."
                className="text-xs border border-slate-300 rounded-none p-2 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#0085c8]"
              />
            </div>
          </div>
        )}

        {activeTab === "ruta" && (
          <div className="flex flex-col gap-3">
            {/* Resumen de Ruta */}
            {routeSummary && (
              <div className="p-2.5 rounded-none border border-cyan-200 bg-cyan-50/50 flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-800 flex items-center gap-1">
                    <Route className="w-3.5 h-3.5" /> Recorrido Físico
                  </span>
                  <Badge variant="optical" className="text-[9.5px] font-mono font-bold">
                    {routeSummary.totalMeters.toFixed(1)} m total
                  </Badge>
                </div>
                <div className="text-[11px] text-cyan-900 font-semibold flex items-center gap-2">
                  <span>{routeSummary.postes} poste(s)</span>
                  <span>·</span>
                  <span>{routeSummary.armarios} armario(s)</span>
                  {routeSummary.rutaTrazado && (
                    <>
                      <span>·</span>
                      <span className="text-cyan-700 italic">orden de trazado</span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Timeline Vertical */}
            {timelineNodes.length > 0 ? (
              <div className="flex flex-col relative pl-4 border-l-2 border-slate-200 ml-3 space-y-4 py-2">
                {timelineNodes.map((node, idx) => {
                  const isStart = idx === 0
                  const isEnd = idx === timelineNodes.length - 1
                  const isArm = node.categoria === "armario"

                  return (
                    <div
                      key={node.id}
                      onClick={() => handleNodeClick(node.id)}
                      className="relative group cursor-pointer"
                    >
                      {/* Dot icon en la línea */}
                      <span
                        className={`absolute -left-[23px] top-0.5 w-4 h-4 rounded-none flex items-center justify-center font-mono text-[9px] font-bold text-white shadow-sm transition-transform group-hover:scale-110 ${
                          isStart
                            ? "bg-emerald-600 ring-2 ring-emerald-200"
                            : isEnd
                            ? "bg-red-600 ring-2 ring-red-200"
                            : isArm
                            ? "bg-amber-600"
                            : "bg-slate-700"
                        }`}
                      >
                        {node.orden}
                      </span>

                      {/* Card Content */}
                      <div className="p-2.5 rounded-none border border-slate-200 bg-slate-50 group-hover:border-blue-400 group-hover:bg-blue-50/30 transition-colors flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isArm ? (
                              <Server className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                            ) : (
                              <MapPin className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
                            )}
                            <b className="text-xs text-slate-900 truncate">{node.nombre}</b>
                          </div>

                          <span className="text-[10px] font-mono text-slate-500 flex-shrink-0">
                            {isStart ? (
                              <span className="text-emerald-700 font-bold">Inicio (0 m)</span>
                            ) : node.pasoM != null ? (
                              `+${node.pasoM.toFixed(1)} m`
                            ) : (
                              "sin medida"
                            )}
                          </span>
                        </div>

                        {/* Objetos montados en el poste (Caja NAP, Manga, Reserva) */}
                        {node.otros && node.otros.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {node.otros.map((obj) => (
                              <Badge
                                key={obj.id}
                                variant="outline"
                                className="text-[9px] font-semibold bg-white border-slate-300 text-slate-700 gap-1 px-1.5 py-0"
                              >
                                {obj.categoria === "cajanap" ? (
                                  <Box className="w-2.5 h-2.5 text-cyan-600" />
                                ) : (
                                  <Disc className="w-2.5 h-2.5 text-purple-600" />
                                )}
                                {obj.nombre}
                              </Badge>
                            ))}
                          </div>
                        )}

                        {node.acumuladaM != null && !isStart && (
                          <span className="text-[9.5px] text-slate-400 font-mono">
                            acumulado: {node.acumuladaM.toFixed(1)} m
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-none">
                Esta fibra no pasa por postes ni armarios registrados.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 flex-shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          disabled={saving}
          className="text-xs"
        >
          Cancelar
        </Button>
        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={handleSave}
          disabled={saving || loading}
          className="text-xs bg-[#0085c8] hover:bg-[#006fa8]"
        >
          {saving ? "Guardando..." : "Guardar Cambios"}
        </Button>
      </div>
    </div>
  )
}
