import { appController } from "@/lib/app/appController"
import { appEvents } from "@/lib/events/appEvents"
import { legacy } from "@/lib/legacy/contracts"
import { currentProject } from "@/lib/project/currentProject"
import { showToast } from "@/lib/ui/toast"
import { Z_CLASS } from "@/lib/ui/zLayers"
import React, { useState, useEffect } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  IconServer as Server,
  IconSliders as Sliders,
  IconHistory as History,
  IconCopy as Copy,
  IconMapPin as MapPin,
  IconAdd as Plus,
  IconClock as Clock,
  IconFileText,
} from "@/lib/ui/icons"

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

const ESTADO_ARMARIO_LABEL: Record<string, string> = {
  implantado: "Implantado",
  en_proyecto: "En proyecto",
  no_implantado: "No implantado",
  certificado: "Certificado",
}

function normalizarEstadoArmario(raw: unknown): string {
  const s = String(raw || "implantado")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_")
  if (s === "implementado" || s === "implementada") return "implantado"
  if (s === "en_proyecto" || s === "proyecto" || s === "draft") return "en_proyecto"
  if (s === "certificado" || s === "certificada") return "certificado"
  if (s === "no_implantado") return "no_implantado"
  return "implantado"
}

export const ArmarioPropsIsland: React.FC<ArmarioPropsIslandProps> = ({
  armarioId,
  open,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<"info" | "history" | "photos">("info")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [baseRevision, setBaseRevision] = useState<number | null>(null)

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
  const [tagPickerValue, setTagPickerValue] = useState("")

  // History & Photos
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([])
  const [copiedCoords, setCopiedCoords] = useState(false)

  // Initial load
  useEffect(() => {
    if (!open || !armarioId) {
      return
    }

    let isCancelled = false

    const initData = async () => {
      await Promise.resolve()
      if (isCancelled) return
      setLoading(true)
      try {
        const pid = currentProject.getId() || 1

        // 1. Catálogos
        try {
          const resTipos = await fetch(`/api/tipos/armario?proyecto_id=${pid}`)
          if (resTipos.ok) {
            const tipos = await resTipos.json()
            if (!isCancelled && Array.isArray(tipos)) {
              setTiposList(
                (tipos as Array<{ id: number; nombre?: string; nombre_id?: string }>).map((t) => ({
                  id: t.id,
                  nombre: t.nombre || t.nombre_id || `Tipo #${t.id}`,
                }))
              )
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
        setBaseRevision(typeof props.revision === "number" ? props.revision : null)

        const nom = props.nombre || instProps.nombre || `Armario #${armarioId}`
        setNombre(nom)
        setTipoId(props.tipo_id ? Number(props.tipo_id) : 1)
        setTipoHub(instProps.tipo_hub || "OLT HUB")
        setEstadoImplantacion(
          normalizarEstadoArmario(
            instProps.estado_implantacion ||
              (props.implantado ? "implantado" : "en_proyecto")
          )
        )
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
        const pid = currentProject.getId() || 1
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
      ...(baseRevision !== null ? { base_revision: baseRevision } : {}),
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

      showToast("Propiedades del armario actualizadas con éxito", "success")

      // Notificar al armario POP (v25Nativo) para actualizar la cabecera
      appEvents.emit("pop:armario-updated", { armarioId, nombre: nombre.trim() })

      // Actualizar mapa GIS
      const mapaRef = legacy.FTTHMapa
      if (mapaRef && typeof mapaRef.cargarTodosElementos === "function") {
        mapaRef.cargarTodosElementos()
      }

      onClose()
    } catch (err) {
      showToast("Error guardando: " + (err instanceof Error ? err.message : String(err)), "error")
    } finally {
      setSaving(false)
    }
  }

  if (!open || !armarioId) return null

  return (
    <WindowShell
      open={open}
      onClose={onClose}
      backdrop
      defaultWidth="572px"
      zIndexClassName={Z_CLASS.armarioProps}
      backdropClassName={Z_CLASS.armarioPropsBackdrop}
      eyebrow="POP / ARMARIO · PROPIEDADES"
      icon={<Server className="w-3.5 h-3.5" />}
      iconVariant="tile"
      title={loading ? "Cargando..." : nombre || `Armario #${armarioId}`}
      statusBadge={ESTADO_ARMARIO_LABEL[estadoImplantacion] || estadoImplantacion}
      closeLabel="Cancelar"
      saveLabel="Guardar Cambios"
      saving={saving}
      onSave={handleSave}
      footerLeft={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setActiveTab("history")}
            className="text-xs font-semibold text-slate-700 hover:text-slate-900 border-slate-300 rounded-none h-8"
          >
            <History className="w-3.5 h-3.5 mr-1.5 text-sky-600" /> Historial de cambios
          </Button>
          {armarioId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-action="abrir-ficha-campo"
              onClick={() =>
                appController.openFichaCampo({
                  elementoId: armarioId,
                  categoria: "armario",
                  nombre: nombre || `Armario #${armarioId}`,
                })
              }
              className="text-xs font-semibold text-slate-700 hover:text-[#0085c8] border-slate-300 rounded-none h-8"
            >
              <IconFileText className="w-3.5 h-3.5 mr-1.5 text-[#0085c8]" /> Ficha de campo
            </Button>
          )}
        </div>
      }
    >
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
                    <Select
                      value={String(tipoId)}
                      onValueChange={(value) => setTipoId(value)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Tipo de armario" />
                      </SelectTrigger>
                      <SelectContent className={Z_CLASS.armarioPropsPopover}>
                        {tiposList.length > 0 ? (
                          tiposList.map((t) => (
                            <SelectItem key={t.id} value={String(t.id)}>
                              {t.nombre}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="1">Comum</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Tipo de Hub</Label>
                    <Select value={tipoHub} onValueChange={setTipoHub}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Tipo de Hub" />
                      </SelectTrigger>
                      <SelectContent className={Z_CLASS.armarioPropsPopover}>
                        <SelectItem value="OLT HUB">OLT HUB</SelectItem>
                        <SelectItem value="DISTRIBUCION">DISTRIBUCIÓN</SelectItem>
                        <SelectItem value="ACCESO">ACCESO</SelectItem>
                      </SelectContent>
                    </Select>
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

                <Select
                  value={tagPickerValue}
                  onValueChange={(val) => {
                    if (val && !selectedTags.includes(val)) {
                      setSelectedTags((prev) => [...prev, val])
                    }
                    setTagPickerValue("")
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="+ Seleccionar etiqueta existente..." />
                  </SelectTrigger>
                  <SelectContent className={Z_CLASS.armarioPropsPopover}>
                    {tagCatalog
                      .filter((t) => !selectedTags.includes(t.nombre))
                      .map((t) => (
                        <SelectItem key={t.nombre} value={t.nombre}>
                          {t.nombre}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>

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

        </div>
    </WindowShell>
  )
}
