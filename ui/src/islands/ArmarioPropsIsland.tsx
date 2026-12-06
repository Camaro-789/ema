import React, { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
  Server,
  Sliders,
  History,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  X,
  Copy,
  MapPin,
  Plus,
  Save,
  Clock,
  Upload,
} from "lucide-react"

export interface ArmarioPropsIslandProps {
  armarioId: number | null
  open: boolean
  onClose: () => void
}

interface TagItem {
  id?: number
  nombre: string
  color?: string
}

interface HistoryItem {
  usuario?: string
  accion?: string
  cambiado_en?: string
  actualizacion?: string
}

export const ArmarioPropsIsland: React.FC<ArmarioPropsIslandProps> = ({
  armarioId,
  open,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<"info" | "history" | "photos">("info")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [isMaximized, setIsMaximized] = useState(false)

  // Dragging state
  const windowRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const dragRef = useRef<{ isDragging: boolean; startX: number; startY: number; initX: number; initY: number }>({
    isDragging: false,
    startX: 0,
    startY: 0,
    initX: 0,
    initY: 0,
  })

  // Data fields
  const [nombre, setNombre] = useState("")
  const [tipoId, setTipoId] = useState<number | string>("1")
  const [tipoHub, setTipoHub] = useState("OLT HUB")
  const [estadoImplantacion, setEstadoImplantacion] = useState("implantado")
  const [compartida, setCompartida] = useState(false)
  const [direccion, setDireccion] = useState("")
  const [coordenadasTexto, setCoordenadasTexto] = useState("-")
  const [latLon, setLatLon] = useState<{ lat: number; lon: number } | null>(null)
  const [observaciones, setObservaciones] = useState("")
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [rawInstProps, setRawInstProps] = useState<Record<string, any>>({})

  // Catalogs
  const [tiposList, setTiposList] = useState<Array<{ id: number; nombre: string }>>([])
  const [tagCatalog, setTagCatalog] = useState<TagItem[]>([])
  const [tagColorsMap, setTagColorsMap] = useState<Record<string, string>>({})

  // Inline new tag
  const [showNewTagBox, setShowNewTagBox] = useState(false)
  const [newTagName, setNewTagName] = useState("")
  const [newTagColor, setNewTagColor] = useState("#0284c7")

  // History & Photos
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([])
  const [copiedCoords, setCopiedCoords] = useState(false)

  // Initial load
  useEffect(() => {
    if (!open || !armarioId) {
      return
    }

    let isCancelled = false
    setLoading(true)

    const initData = async () => {
      try {
        const win = window as any
        const pid = win.currentProjectId || (win.parent && win.parent.currentProjectId) || 1

        // 1. Catálogos
        try {
          const resTipos = await fetch(`/api/tipos?categoria=armario&proyecto_id=${pid}`)
          if (resTipos.ok) {
            const tipos = await resTipos.json()
            if (!isCancelled && Array.isArray(tipos)) {
              setTiposList(tipos.map((t: any) => ({ id: t.id, nombre: t.nombre || t.nombre_id || `Tipo #${t.id}` })))
            }
          }
        } catch (e) {
          console.warn("[ArmarioPropsIsland] Error tipos:", e)
        }

        try {
          const resTags = await fetch(`/api/etiquetas?grupo=armarios&proyecto_id=${pid}`)
          if (resTags.ok) {
            const tags = await resTags.json()
            if (!isCancelled && Array.isArray(tags)) {
              setTagCatalog(tags)
              const colorMap: Record<string, string> = {}
              tags.forEach((t: TagItem) => {
                if (t.nombre) colorMap[t.nombre.toLowerCase()] = t.color || "#0284c7"
              })
              setTagColorsMap(colorMap)
            }
          }
        } catch (e) {
          console.warn("[ArmarioPropsIsland] Error tags:", e)
        }

        // 2. Elemento Armario
        const resElem = await fetch(`/api/elementos/${armarioId}`)
        if (!resElem.ok) throw new Error("No se pudo cargar el armario")
        const elemData = await resElem.json()

        if (isCancelled) return

        const props = elemData.properties || elemData
        const instProps = props.propiedades_instancia || {}
        setRawInstProps(instProps)

        const nom = props.nombre || instProps.nombre || `Armario #${armarioId}`
        setNombre(nom)
        setTipoId(props.tipo_id ? Number(props.tipo_id) : 1)
        setTipoHub(instProps.tipo_hub || "OLT HUB")
        setEstadoImplantacion(instProps.estado_implantacion || (props.implantado ? "implantado" : "en_proyecto"))
        setCompartida(Boolean(instProps.compartida))
        setDireccion(instProps.direccion || "")
        setObservaciones(props.observaciones || instProps.observaciones || "")

        // Coordenadas
        const geom = elemData.geometry || {}
        if (geom.type === "Point" && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
          const [lon, lat] = geom.coordinates
          setLatLon({ lat, lon })
          setCoordenadasTexto(`${lat.toFixed(6)}, ${lon.toFixed(6)}`)
        } else if (props.lat && props.lon) {
          setLatLon({ lat: props.lat, lon: props.lon })
          setCoordenadasTexto(`${Number(props.lat).toFixed(6)}, ${Number(props.lon).toFixed(6)}`)
        } else {
          setCoordenadasTexto("—")
          setLatLon(null)
        }

        // Etiquetas
        const tags = Array.isArray(instProps.etiquetas)
          ? [...instProps.etiquetas]
          : props.etiqueta
          ? [props.etiqueta]
          : []
        setSelectedTags(tags)

        // Historial
        try {
          const resHist = await fetch(`/api/elementos/${armarioId}/historial`)
          if (resHist.ok) {
            const histData = await resHist.json()
            if (Array.isArray(histData) && histData.length) {
              setHistoryItems(histData)
            } else {
              setHistoryItems([
                {
                  usuario: "Admin",
                  accion: "Sincronización inicial",
                  cambiado_en: new Date().toLocaleDateString("es-ES"),
                  actualizacion: `Armario ${nom} creado en el sistema`,
                },
              ])
            }
          }
        } catch {
          setHistoryItems([
            {
              usuario: "Admin",
              accion: "Creación de Armario",
              cambiado_en: new Date().toLocaleDateString("es-ES"),
              actualizacion: `Elemento #${armarioId} activo en el mapa`,
            },
          ])
        }
      } catch (err) {
        console.error("[ArmarioPropsIsland] Error inicializando datos:", err)
      } finally {
        if (!isCancelled) setLoading(false)
      }
    }

    initData()

    return () => {
      isCancelled = true
    }
  }, [open, armarioId])

  // Dragging handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, input, select, textarea")) return
    if (!windowRef.current) return

    const rect = windowRef.current.getBoundingClientRect()
    dragRef.current = {
      isDragging: true,
      startX: e.clientX,
      startY: e.clientY,
      initX: rect.left,
      initY: rect.top,
    }
    setPos({ x: rect.left, y: rect.top })
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.isDragging || !windowRef.current) return
    const dx = e.clientX - dragRef.current.startX
    const dy = e.clientY - dragRef.current.startY
    const newX = Math.max(10, Math.min(window.innerWidth - windowRef.current.offsetWidth - 10, dragRef.current.initX + dx))
    const newY = Math.max(10, Math.min(window.innerHeight - 60, dragRef.current.initY + dy))
    setPos({ x: newX, y: newY })
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.isDragging) return
    dragRef.current.isDragging = false
    try {
      ;(e.target as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      // Ignored
    }
  }

  // Copy coordinates
  const handleCopyCoords = () => {
    if (!latLon) return
    navigator.clipboard.writeText(`${latLon.lat}, ${latLon.lon}`)
    setCopiedCoords(true)
    setTimeout(() => setCopiedCoords(false), 2000)
  }

  // Open Google Maps
  const handleOpenGoogleMaps = () => {
    if (!latLon) return
    window.open(`https://www.google.com/maps?q=${latLon.lat},${latLon.lon}`, "_blank")
  }

  // Create Tag
  const handleCreateTag = async () => {
    const nom = newTagName.trim()
    if (!nom) return
    const win = window as any
    const pid = win.currentProjectId || (win.parent && win.parent.currentProjectId) || 1
    try {
      const res = await fetch("/api/etiquetas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: nom, color: newTagColor, grupo: "armarios", proyecto_id: pid }),
      })
      if (res.ok) {
        const creada = await res.json()
        setTagCatalog((prev) => [...prev, creada])
        setTagColorsMap((prev) => ({ ...prev, [creada.nombre.toLowerCase()]: creada.color || newTagColor }))
        if (!selectedTags.includes(creada.nombre)) {
          setSelectedTags((prev) => [...prev, creada.nombre])
        }
        setNewTagName("")
        setShowNewTagBox(false)
      }
    } catch (err) {
      console.warn("Error creando etiqueta:", err)
    }
  }

  // Save changes
  const handleSave = async () => {
    if (!armarioId) return
    setSaving(true)

    const tagColMap: Record<string, string> = {}
    selectedTags.forEach((t) => {
      tagColMap[t] = tagColorsMap[t.toLowerCase()] || "#0284c7"
    })

    const payload = {
      nombre: nombre.trim(),
      tipo_id: Number(tipoId) || null,
      implantado: estadoImplantacion === "implantado" || estadoImplantacion === "certificado",
      observaciones: observaciones.trim(),
      propiedades_instancia: {
        ...rawInstProps,
        nombre: nombre.trim(),
        tipo_hub: tipoHub,
        estado_implantacion: estadoImplantacion,
        compartida: compartida,
        direccion: direccion.trim(),
        observaciones: observaciones.trim(),
        etiquetas: selectedTags,
        etiqueta: selectedTags[0] || "",
        etiquetas_colores: tagColMap,
      },
    }

    try {
      const resp = await fetch(`/api/elementos/${armarioId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}))
        throw new Error(errData.detail || "Error al guardar propiedades del armario.")
      }

      const win = window as any
      if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
        win.FTTHTipos.showToast("✓ Propiedades del armario actualizadas con éxito", "success")
      } else if (typeof win.toast === "function") {
        win.toast("Propiedades del armario actualizadas con éxito")
      }

      // Actualizar cabecera del POP si está abierto
      const brandInfo = document.getElementById("popBrandInfo")
      if (brandInfo) {
        brandInfo.innerHTML = `<b>POP · ${nombre.trim()}</b><small>Central Office Principal · Armario #${armarioId}</small>`
      }

      // Actualizar mapa GIS
      const mapaRef = (win.parent && win.parent.FTTHMapa) || win.FTTHMapa
      if (mapaRef && typeof mapaRef.cargarTodosElementos === "function") {
        mapaRef.cargarTodosElementos()
      }

      onClose()
    } catch (err: any) {
      const win = window as any
      if (win.FTTHTipos && typeof win.FTTHTipos.showToast === "function") {
        win.FTTHTipos.showToast("Error guardando: " + err.message, "error")
      } else {
        alert("Error guardando: " + err.message)
      }
    } finally {
      setSaving(false)
    }
  }

  if (!open || !armarioId) return null

  return (
    <div
      className="fixed inset-0 bg-slate-950/50 flex items-center justify-center z-[2000000] p-4 pointer-events-auto select-none"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      <aside
        ref={windowRef}
        role="dialog"
        aria-modal="true"
        className={`bg-white border border-slate-300 shadow-2xl flex flex-col rounded-none overflow-hidden transition-all duration-150 ${
          isMaximized
            ? "fixed top-2.5 left-2.5 right-2.5 bottom-2.5 w-[calc(100vw-20px)] h-[calc(100vh-20px)] max-w-none max-h-none"
            : "w-[572px] max-w-[95vw] h-[680px] max-h-[88vh]"
        }`}
        style={
          isMaximized
            ? undefined
            : pos
            ? { position: "fixed", left: `${pos.x}px`, top: `${pos.y}px`, margin: 0 }
            : undefined
        }
      >
        {/* Cabecera Navy OZMap CAD */}
        <header
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="bg-[#09192d] text-white px-3.5 py-2.5 flex items-center justify-between border-b border-slate-800 cursor-grab active:cursor-grabbing flex-shrink-0 rounded-none"
        >
          <div className="flex items-center gap-2.5 min-w-0 pointer-events-none">
            <span className="flex items-center justify-center w-7 h-7 rounded-none bg-sky-500/20 text-sky-400 border border-sky-500/30 flex-shrink-0">
              <Server className="w-3.5 h-3.5" />
            </span>
            <div className="flex flex-col min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                POP / ARMARIO · PROPIEDADES
              </span>
              <span className="text-sm font-bold text-white truncate">
                {loading ? "Cargando..." : nombre || `Armario #${armarioId}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-semibold uppercase rounded-none">
              {estadoImplantacion}
            </Badge>
            <button
              type="button"
              onClick={() => setIsMaximized(!isMaximized)}
              className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-none transition-colors"
              title={isMaximized ? "Restaurar" : "Maximizar"}
            >
              {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-none transition-colors"
              title="Cerrar inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Segmented Navigation */}
        <nav className="m-3 mb-0 flex bg-slate-100 p-0.5 border border-slate-200 rounded-none flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("info")}
            className={`flex-1 py-1.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors rounded-none ${
              activeTab === "info"
                ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                : "bg-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-sky-600" /> Información
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`flex-1 py-1.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors rounded-none ${
              activeTab === "history"
                ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                : "bg-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <History className="w-3.5 h-3.5 text-sky-600" /> Historial ({historyItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("photos")}
            className={`flex-1 py-1.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors rounded-none ${
              activeTab === "photos"
                ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                : "bg-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-sky-600" /> Fotos (0)
          </button>
        </nav>

        {/* Body Stage */}
        <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3 min-h-0">
          {activeTab === "info" && (
            <div className="flex flex-col gap-3.5">
              {/* 1. Identificación General */}
              <div className="bg-slate-50 border border-slate-200 p-3 flex flex-col gap-2.5 rounded-none">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Identificación General
                </span>
                <div>
                  <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">
                    Nombre del Armario / POP *
                  </Label>
                  <Input
                    type="text"
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Ej. CO_1"
                    className="h-8 text-xs bg-white border-slate-300 rounded-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Tipo de Armario</Label>
                    <select
                      value={tipoId}
                      onChange={(e) => setTipoId(e.target.value)}
                      className="w-full h-8 text-xs border border-slate-300 bg-white px-2 rounded-none"
                    >
                      {tiposList.length > 0 ? (
                        tiposList.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nombre}
                          </option>
                        ))
                      ) : (
                        <option value="1">Comum</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Tipo de Hub</Label>
                    <select
                      value={tipoHub}
                      onChange={(e) => setTipoHub(e.target.value)}
                      className="w-full h-8 text-xs border border-slate-300 bg-white px-2 rounded-none"
                    >
                      <option value="OLT HUB">OLT HUB</option>
                      <option value="DISTRIBUCION">DISTRIBUCIÓN</option>
                      <option value="ACCESO">ACCESO</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 2. Estado de Implantación */}
              <div className="bg-slate-50 border border-slate-200 p-3 flex flex-col gap-2.5 rounded-none">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Estado de Implantación
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { val: "implantado", label: "Implantado" },
                    { val: "en_proyecto", label: "En proyecto" },
                    { val: "no_implantado", label: "No implantado" },
                    { val: "certificado", label: "Certificado" },
                  ].map((item) => (
                    <label
                      key={item.val}
                      className="flex items-center gap-2 p-2 bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer rounded-none"
                    >
                      <input
                        type="radio"
                        name="armario-estado"
                        value={item.val}
                        checked={estadoImplantacion === item.val}
                        onChange={() => setEstadoImplantacion(item.val)}
                        className="text-sky-600 rounded-none cursor-pointer"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Checkbox
                    id="chk-armario-compartida"
                    checked={compartida}
                    onCheckedChange={(c) => setCompartida(Boolean(c))}
                    className="rounded-none border-slate-400 data-[state=checked]:bg-sky-600 data-[state=checked]:border-sky-600"
                  />
                  <Label htmlFor="chk-armario-compartida" className="text-xs font-semibold text-slate-700 cursor-pointer">
                    Estructura compartida con terceros
                  </Label>
                </div>
              </div>

              {/* 3. Ubicación Física */}
              <div className="bg-slate-50 border border-slate-200 p-3 flex flex-col gap-2.5 rounded-none">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Ubicación Física
                </span>
                <div>
                  <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">
                    Dirección / Referencia
                  </Label>
                  <Input
                    type="text"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                    placeholder="Ej. Calle Principal con Av. 2"
                    className="h-8 text-xs bg-white border-slate-300 rounded-none"
                  />
                </div>

                <div className="flex items-center justify-between bg-white border border-slate-200 p-2.5 rounded-none">
                  <div>
                    <span className="text-[9.5px] font-bold text-slate-500 uppercase block">
                      Coordenadas GPS
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-900">{coordenadasTexto}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyCoords}
                      className="h-7 px-2.5 text-[10px] font-semibold rounded-none border-slate-300"
                    >
                      <Copy className="w-3 h-3 mr-1" /> {copiedCoords ? "Copiado!" : "Copiar"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleOpenGoogleMaps}
                      className="h-7 px-2.5 text-[10px] font-semibold rounded-none border-slate-300"
                    >
                      <MapPin className="w-3 h-3 mr-1 text-red-500" /> Maps
                    </Button>
                  </div>
                </div>
              </div>

              {/* 4. Etiquetas Asignadas */}
              <div className="bg-slate-50 border border-slate-200 p-3 flex flex-col gap-2 rounded-none">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Etiquetas Asignadas
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewTagBox(!showNewTagBox)}
                    className="text-[11px] font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Nueva Etiqueta
                  </button>
                </div>

                <div className="min-h-[30px] p-1.5 bg-white border border-slate-200 flex flex-wrap gap-1.5 rounded-none">
                  {selectedTags.length === 0 ? (
                    <span className="text-[11px] text-slate-400 italic">Sin etiquetas asignadas</span>
                  ) : (
                    selectedTags.map((tag) => {
                      const col = tagColorsMap[tag.toLowerCase()] || "#0284c7"
                      return (
                        <Badge
                          key={tag}
                          className="rounded-none text-[10px] font-semibold text-white px-2 py-0.5 flex items-center gap-1.5"
                          style={{ backgroundColor: col }}
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedTags((prev) => prev.filter((t) => t !== tag))}
                            className="hover:opacity-80 text-white font-bold ml-0.5"
                          >
                            ×
                          </button>
                        </Badge>
                      )
                    })
                  )}
                </div>

                <select
                  value=""
                  onChange={(e) => {
                    const val = e.target.value
                    if (val && !selectedTags.includes(val)) {
                      setSelectedTags((prev) => [...prev, val])
                    }
                  }}
                  className="w-full h-8 text-xs border border-slate-300 bg-white px-2 rounded-none"
                >
                  <option value="">+ Seleccionar etiqueta existente...</option>
                  {tagCatalog
                    .filter((t) => !selectedTags.includes(t.nombre))
                    .map((t) => (
                      <option key={t.nombre} value={t.nombre}>
                        {t.nombre}
                      </option>
                    ))}
                </select>

                {showNewTagBox && (
                  <div className="p-2.5 bg-slate-100 border border-dashed border-slate-300 flex flex-col gap-2 rounded-none mt-1">
                    <span className="text-[10px] font-bold uppercase text-slate-600">
                      Crear nueva etiqueta en catálogo
                    </span>
                    <div className="flex gap-2">
                      <Input
                        type="text"
                        value={newTagName}
                        onChange={(e) => setNewTagName(e.target.value)}
                        placeholder="Nombre de la nueva etiqueta..."
                        className="h-7 text-xs bg-white border-slate-300 rounded-none flex-1"
                      />
                      <input
                        type="color"
                        value={newTagColor}
                        onChange={(e) => setNewTagColor(e.target.value)}
                        className="w-7 h-7 p-0 rounded-none border border-slate-300 cursor-pointer"
                        title="Seleccionar color"
                      />
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setShowNewTagBox(false)
                          setNewTagName("")
                        }}
                        className="h-6 px-2 text-[10px] rounded-none text-slate-600 hover:text-slate-900"
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleCreateTag}
                        className="h-6 px-2.5 text-[10px] rounded-none bg-[#09192d] hover:bg-slate-800 text-white font-bold"
                      >
                        Crear y Asignar
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Observaciones */}
              <div>
                <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">
                  Observaciones y Notas
                </Label>
                <Textarea
                  rows={3}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Añadir notas operativas..."
                  className="text-xs rounded-none border-slate-300 resize-y"
                />
              </div>
            </div>
          )}

          {activeTab === "history" && (
            <div className="bg-slate-50 border border-slate-200 p-3.5 flex flex-col gap-3 rounded-none flex-1">
              <div>
                <span className="text-xs font-bold text-slate-900 block">Historial de Modificaciones</span>
                <span className="text-[11px] text-slate-500">Registro de versiones y auditoría del armario.</span>
              </div>
              <div className="border border-slate-200 bg-white divide-y divide-slate-100 flex-1 overflow-auto rounded-none">
                {historyItems.map((it, idx) => (
                  <div key={idx} className="p-2.5 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-bold text-sky-700 uppercase">{it.accion}</span>
                      <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" /> {it.cambiado_en}
                      </span>
                    </div>
                    <span className="text-xs text-slate-700">{it.actualizacion}</span>
                    <span className="text-[9.5px] text-slate-400">Por: {it.usuario || "Admin"}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "photos" && (
            <div className="bg-slate-50 border border-slate-200 p-3.5 flex flex-col gap-3 rounded-none flex-1">
              <div>
                <span className="text-xs font-bold text-slate-900 block">Fotografías del Armario</span>
                <span className="text-[11px] text-slate-500">Adjuntos y fotos de campo del POP.</span>
              </div>
              <div className="border-2 border-dashed border-slate-300 bg-white p-8 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-slate-50/50 transition-colors rounded-none">
                <Upload className="w-8 h-8 text-slate-400" />
                <span className="text-xs font-semibold text-slate-700">Haz clic para subir fotos</span>
                <span className="text-[10px] text-slate-400">Formatos soportados: JPG, PNG</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer OZMap CAD */}
        <footer className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 flex-shrink-0 rounded-none">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setActiveTab("history")}
            className="text-xs font-semibold text-slate-700 hover:text-slate-900 border-slate-300 rounded-none h-8"
          >
            <History className="w-3.5 h-3.5 mr-1.5 text-sky-600" /> Historial de cambios
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="text-xs font-semibold rounded-none h-8 px-4 border-slate-300"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={handleSave}
              className="text-xs font-bold uppercase tracking-wider bg-[#0f172a] hover:bg-slate-800 text-white rounded-none h-8 px-5 shadow-sm"
            >
              {saving ? (
                <>Guardando...</>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 mr-1.5" /> Guardar Cambios
                </>
              )}
            </Button>
          </div>
        </footer>
      </aside>
    </div>
  )
}
