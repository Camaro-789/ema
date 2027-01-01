import { legacy } from "@/lib/legacy/contracts"
import { currentProject } from "@/lib/project/currentProject"
import { showToast } from "@/lib/ui/toast"
import { Z_CLASS } from "@/lib/ui/zLayers"
import React, { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { PanelShell } from "@/components/ui/panel-shell"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  IconCable as Cable,
  IconRoute as Route,
  IconClose as X,
  IconMapPin as MapPin,
  IconRefresh as RefreshCw,
  IconAdd as Plus,
  IconBox as Box,
  IconDisc as Disc,
  IconServer as Server,
  IconFileText as FileText,
} from "@/lib/ui/icons"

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
  const [tagPickerValue, setTagPickerValue] = useState("")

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

    const loadData = async () => {
      await Promise.resolve()
      if (isCancelled) return
      setLoading(true)
      try {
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
        // El estado de red autoritativo vive en el FEATURE (nivel superior,
        // `props.implantado`). `propiedades_instancia` puede no traer la bandera
        // (p. ej. cables creados por el trazado, que sólo guardan extremos y
        // postes): leer sólo la instancia dejaba el switch en "No implantado" y,
        // al guardar el color, el cable pasaba a `no_implantado` y el mapa lo
        // pintaba punteado con el color de estado en vez del color elegido.
        const implantadoInicial =
          typeof props.implantado === "boolean"
            ? props.implantado
            : instProps.implantado !== false
        setImplantado(implantadoInicial)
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
        const proyId = props.proyecto_id || currentProject.getId()
        if (proyId) {
          try {
            const resTipos = await fetch(`/api/tipos/cables?proyecto_id=${proyId}`)
            if (resTipos.ok) {
              const tipos = await resTipos.json()
              type TipoRaw = { id?: number | string; categoria?: string; nombre_id?: string; nombre?: string }
              const cablesTipos = (Array.isArray(tipos) ? (tipos as TipoRaw[]) : [])
                .filter((t) => String(t.categoria || "").toLowerCase() === "cables")
                .map((t) => ({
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
            type HiloRaw = { estado?: string }
            type TuboRaw = { hilos?: HiloRaw[] }
            const tubos: TuboRaw[] = Array.isArray(hData.tubos) ? hData.tubos : []
            const totalH = tubos.reduce((s, t) => s + (t.hilos || []).length, 0)
            const usadasH = tubos.reduce(
              (s, t) =>
                s + (t.hilos || []).filter((h) => h.estado && h.estado !== "libre").length,
              0
            )
            setLooses(tubos.length || 1)
            setOcupacionBadge(`${usadasH} / ${totalH || 12}`)
          }
        } catch {
          // fallback
        }

        // Resolución del Trazado Geométrico
        type GeoFeatRaw = { id?: number | string; geometry?: unknown; properties?: { id?: number | string } }
        let features: GeoFeatRaw[] = []
        if (proyId) {
          try {
            const resFeat = await fetch(`/api/elementos/todos?proyecto_id=${proyId}`)
            if (resFeat.ok) {
              const geojson = await resFeat.json()
              features = Array.isArray(geojson.features) ? geojson.features : []
            }
          } catch {
            // fallback
          }
        }

        // Recuperar geometría canónica del cable
        const enInventario = features.find(
          (f) => Number(f.id ?? f.properties?.id) === Number(cableId),
        )
        const geom = (enInventario && enInventario.geometry) || cableData.geometry || null

        type NodoRutaRaw = {
          id?: number | string
          nombre?: string
          categoria?: string
          es_poste?: boolean
          paso_m?: number | string | null
          acumulada_m?: number | string | null
          otros?: TimelineNode["otros"]
        }
        type RecorridoRaw = {
          total_m?: number
          punta_a?: { nombre?: string }
          punta_b?: { nombre?: string }
          postes_trazado?: NodoRutaRaw[]
          postes?: NodoRutaRaw[]
          ruta_trazado?: boolean
          distancia_postes_m?: number
        }
        const fibraGeo = legacy.FTTHFibraGeometria
        if (fibraGeo && typeof fibraGeo.resolverRecorridoFibra === "function") {
          const coords = fibraGeo.coordsDeTrazado(geom)
          const recorrido = (fibraGeo.resolverRecorridoFibra as (
            c: unknown,
            f: unknown,
            pi: unknown,
            tr: unknown
          ) => RecorridoRaw)(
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

          const listaRuta: NodoRutaRaw[] =
            recorrido.postes_trazado && recorrido.postes_trazado.length
              ? recorrido.postes_trazado
              : recorrido.postes || []

          const nArm = listaRuta.filter((p) => p.categoria === "armario").length
          const nPost = listaRuta.filter((p) => p.categoria === "poste" || p.es_poste).length

          const itemsDesc: string[] = []
          if (nArm) itemsDesc.push(`${nArm} armario${nArm > 1 ? "s" : ""}`)
          if (nPost) itemsDesc.push(`${nPost} poste${nPost > 1 ? "s" : ""}`)

          setPostesRutaTexto(
            itemsDesc.length
              ? `${itemsDesc.join(", ")}${recorrido.ruta_trazado ? " (orden de trazado)" : ""}`
              : "— (sin postes ni armarios)"
          )

          setDistPostesTexto(
            listaRuta.length >= 2 ? `${(recorrido.distancia_postes_m || 0).toFixed(1)} m` : "—"
          )

          setRouteSummary({
            armarios: nArm,
            postes: nPost,
            totalMeters: distTotal,
            rutaTrazado: Boolean(recorrido.ruta_trazado),
          })

          // Nodos para el timeline
          const mappedNodes: TimelineNode[] = listaRuta.map((p, idx) => ({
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

      showToast("Propiedades de fibra guardadas", "success")

      if (legacy.FTTHMapa && typeof legacy.FTTHMapa.cargarTodosElementos === "function") {
        void legacy.FTTHMapa.cargarTodosElementos()
      }

      if (legacy.FTTHPopPapel && typeof legacy.FTTHPopPapel.recargarNodoActual === "function") {
        legacy.FTTHPopPapel.recargarNodoActual()
      }

      onClose()
    } catch (err) {
      showToast("Error al guardar fibra: " + (err instanceof Error ? err.message : String(err)), "error")
    } finally {
      setSaving(false)
    }
  }

  const handleCreateTag = async () => {
    if (!newTagName.trim()) return
    const proyId = currentProject.getId()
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
    if (legacy.FTTHMapa && typeof legacy.FTTHMapa.resaltarElemento === "function") {
      legacy.FTTHMapa.resaltarElemento(nodeId)
    }
  }

  if (!open || !cableId) return null

  return (
    <PanelShell
      open={open}
      onClose={onClose}
      eyebrow="Propiedades de Fibra"
      title={loading ? "Cargando..." : nombre || `Cable #${cableId}`}
      icon={<Cable className="w-4 h-4" />}
      zIndexClassName={Z_CLASS.modal}
      statusBadge={implantado ? "Implantado" : "No implantado"}
      closeTitle="Cerrar inspector"
      subHeader={
        <div className="px-3 pt-2.5 bg-slate-100 border-b border-slate-200">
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
      }
      footer={
        <>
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
        </>
      }
    >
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
                  <Select
                    value={tipoId ? String(tipoId) : "none"}
                    onValueChange={(value) => setTipoId(value === "none" ? null : Number(value))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Seleccionar tipo..." />
                    </SelectTrigger>
                    <SelectContent className={Z_CLASS.popoverElevated}>
                      <SelectItem value="none">Seleccionar tipo...</SelectItem>
                      {tiposList.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1">
                  <Label className="text-[11px] font-semibold text-slate-700">Nivel:</Label>
                  <Select value={nivel} onValueChange={setNivel}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Nivel" />
                    </SelectTrigger>
                    <SelectContent className={Z_CLASS.popoverElevated}>
                      <SelectItem value="Distribución">Distribución</SelectItem>
                      <SelectItem value="Alimentación">Alimentación</SelectItem>
                      <SelectItem value="Acceso (Drop)">Acceso (Drop)</SelectItem>
                      <SelectItem value="Terciario">Terciario</SelectItem>
                    </SelectContent>
                  </Select>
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
                  <Select
                    value={tagPickerValue}
                    onValueChange={(val) => {
                      if (val && !etiquetas.includes(val)) {
                        setEtiquetas([...etiquetas, val])
                      }
                      setTagPickerValue("")
                    }}
                  >
                    <SelectTrigger className="h-7 text-xs flex-1">
                      <SelectValue placeholder="+ Seleccionar etiqueta existente..." />
                    </SelectTrigger>
                    <SelectContent className={Z_CLASS.popoverElevated}>
                      {etiquetasCatalogo
                        .filter((catTag) => !etiquetas.includes(catTag.nombre))
                        .map((catTag) => (
                          <SelectItem key={catTag.id} value={catTag.nombre}>
                            {catTag.nombre}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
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
                  <Select
                    value={estiloLinea}
                    onValueChange={(value) => setEstiloLinea(value as "solido" | "rayado")}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Estilo de línea" />
                    </SelectTrigger>
                    <SelectContent className={Z_CLASS.popoverElevated}>
                      <SelectItem value="solido">Línea sólida</SelectItem>
                      <SelectItem value="rayado">Línea rayada (Troncal)</SelectItem>
                    </SelectContent>
                  </Select>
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
                  <label
                    htmlFor="fiber-implantado"
                    className="flex items-center gap-1.5 cursor-pointer mt-0.5"
                  >
                    <Checkbox
                      id="fiber-implantado"
                      checked={implantado}
                      onCheckedChange={(checked) => setImplantado(checked === true)}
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
              <Textarea
                rows={3}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Notas sobre este cable de fibra óptica..."
                className="text-xs"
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
                      data-route-node-id={node.id}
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
    </PanelShell>
  )
}
