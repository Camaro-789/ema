import { appController } from "@/lib/app/appController"
import { legacy } from "@/lib/legacy/contracts"
import { showToast } from "@/lib/ui/toast"
import React, { useState, useEffect } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  api,
  type FtthTipoItem,
  type FtthEtiquetaItem,
  type FtthColorItem,
  type NodoDTO,
} from "@/lib/api"
import { normalizeTags } from "@/lib/utils"
import {
  IconCopy as Copy,
  IconCheck as Check,
  IconExternalLink as ExternalLink,
  IconAdd as Plus,
  IconInfo as Info,
  IconCable as Cable,
  IconHistory as History,
  IconCamera as Camera,
  IconFileText,
  IconWrench as Wrench,
  IconLoader as Loader2,
  IconBranch as GitBranch,
  IconClose as X,
} from "@/lib/ui/icons"

interface MaintenanceTask {
  id: string
  label: string
  done: boolean
}

const DEFAULT_TASKS: MaintenanceTask[] = [
  { id: "m1", label: "Inspección visual de estructura", done: false },
  { id: "m2", label: "Apriete de tornillería y base", done: false },
  { id: "m3", label: "Verificación de cables y altura", done: false },
]

const CAT_TO_GROUP: Record<string, string> = {
  poste: "postes",
  cajanap: "cajas",
  manga: "cajas",
  armario: "armarios",
  cables: "cables",
  ducto: "ductos",
  odf: "odfs",
  olt: "olts",
  switches: "switches",
  splitter: "splitters",
  cliente: "clientes",
  inmueble: "clientes",
  abonado: "clientes",
}

interface ElementPropertiesIslandProps {
  open: boolean
  onClose: () => void
  elementProps: Record<string, unknown> | null
  elementGeometry: unknown
  projectId: number | null
}

function parseJsonSafe(val: unknown): Record<string, unknown> {
  if (!val) return {}
  if (typeof val === "object" && !Array.isArray(val)) return val as Record<string, unknown>
  try {
    const parsed = JSON.parse(String(val))
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

export const ElementPropertiesIsland: React.FC<ElementPropertiesIslandProps> = ({
  open,
  onClose,
  elementProps,
  elementGeometry,
  projectId,
}) => {
  const pid = projectId || 1
  const [activeTab, setActiveTab] = useState("info")

  // Campos editables
  const [name, setName] = useState("")
  const [tipoId, setTipoId] = useState<number | "">("")
  const [tipoNombreActual, setTipoNombreActual] = useState("")
  const [numeroActual, setNumeroActual] = useState<number | string>("")
  const [tipoVigente, setTipoVigente] = useState<number | "">("")
  const [baseRevision, setBaseRevision] = useState<number | null>(null)
  const [color, setColor] = useState("#3B82F6")
  const [licencia, setLicencia] = useState("Desconocido")
  const [notes, setNotes] = useState("")
  const [tags, setTags] = useState<string[]>([])
  const [tagsColors, setTagsColors] = useState<Record<string, string>>({})
  const [tasks, setTasks] = useState<MaintenanceTask[]>(DEFAULT_TASKS)
  const [photos, setPhotos] = useState<string[]>([])

  // Campos especializados de cliente
  const [contrato, setContrato] = useState("")
  const [cedula, setCedula] = useState("")
  const [estadoServicio, setEstadoServicio] = useState("Activo")
  // Estado de red OZMap (independiente del estado de servicio del cliente)
  const [estadoRed, setEstadoRed] = useState("implantado")
  const [usablePoste, setUsablePoste] = useState("usable")
  const [licensingStatus, setLicensingStatus] = useState("0")
  const [licensingProtocol, setLicensingProtocol] = useState("")
  const [cajaNapNombre, setCajaNapNombre] = useState("")
  const [puertoNap, setPuertoNap] = useState("")
  const [serialOnu, setSerialOnu] = useState("")
  const [potenciaRx, setPotenciaRx] = useState("-19.5")
  const [dropMetros, setDropMetros] = useState("45")

  // Catálogos auxiliares
  const [tiposCat, setTiposCat] = useState<FtthTipoItem[]>([])
  const [coloresCat, setColoresCat] = useState<FtthColorItem[]>([])
  const [etiquetasCat, setEtiquetasCat] = useState<FtthEtiquetaItem[]>([])
  const [nodoData, setNodoData] = useState<NodoDTO | null>(null)
  const [loadingNodo, setLoadingNodo] = useState(false)

  // Creación inline de etiqueta
  const [showNewTag, setShowNewTag] = useState(false)
  const [newTagName, setNewTagName] = useState("")
  const [newTagColor, setNewTagColor] = useState("#0284c7")

  // UI feedback
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null)

  const flash = (type: "ok" | "err", msg: string) => {
    setFeedback({ type, msg })
    setTimeout(() => setFeedback(null), 3200)
  }

  const cat = String(elementProps?.categoria || "elemento").toLowerCase()
  const isCliente = cat === "cliente" || cat === "inmueble" || cat === "abonado"
  const esCajaRed = ["cajanap", "manga", "armario", "pop", "cto", "ce", "caja", "cajas"].includes(cat) || cat.startsWith("cajanap")
  const esPosteRed = ["poste", "postes", "post", "pole", "poles"].includes(cat)
  const esRed = !isCliente
  const elemId = elementProps?.id != null ? Number(elementProps.id) : null
  const grupo = CAT_TO_GROUP[cat] || "general"
  const canOpenDiagram = ["cajanap", "manga", "mufa", "odf", "olt", "armario", "switches"].includes(cat)

  // Coordenadas
  let lat: number | null = elementProps?.lat != null ? Number(elementProps.lat) : null
  let lon: number | null = elementProps?.lon != null ? Number(elementProps.lon) : null
  const geomObj = elementGeometry as { type?: string; coordinates?: unknown } | null | undefined
  if (geomObj?.type === "Point" && Array.isArray(geomObj.coordinates)) {
    lon = Number(geomObj.coordinates[0])
    lat = Number(geomObj.coordinates[1])
  }

  // Inicializar formulario al abrir o cambiar elemento (estado ajustado en render)
  const [prevOpen, setPrevOpen] = useState(false)
  const [prevElementProps, setPrevElementProps] = useState<Record<string, unknown> | null>(null)
  if (prevOpen !== open || prevElementProps !== elementProps) {
    setPrevOpen(open)
    setPrevElementProps(elementProps)
    if (open && elementProps) {
      setActiveTab("info")
      setShowNewTag(false)
      setFeedback(null)

      const inst = parseJsonSafe(elementProps.propiedades_instancia)
      const tipoNombre = String(elementProps.tipo_nombre || cat)
      const displayName = String(
        inst.name || inst.nombre || `${tipoNombre} #${elementProps.numero || elementProps.id}`
      )

      setName(displayName)
      const tid = elementProps.tipo_id != null && elementProps.tipo_id !== "" ? Number(elementProps.tipo_id) : ""
      setTipoId(tid)
      setTipoVigente(tid)
      setTipoNombreActual(tipoNombre)
      const numVal = elementProps.numero ?? elementProps.id
      setNumeroActual(typeof numVal === "number" || typeof numVal === "string" ? numVal : "")
      setBaseRevision(typeof elementProps.revision === "number" ? elementProps.revision : null)
      setColor(String(inst.color || elementProps.color || "#3B82F6"))
      setLicencia(String(inst.licencia || "Desconocido"))
      setNotes(String(inst.notes || inst.observaciones || elementProps.observaciones || ""))

      setContrato(String(inst.contrato || ""))
      setCedula(String(inst.cedula || inst.dni || ""))
      setEstadoServicio(String(inst.estado_servicio || inst.estado || "Activo"))

      const estadoFeature = String(elementProps.estado || "")
      if (esCajaRed) {
        if (estadoFeature === "en_proyecto" || inst.en_proyecto === true || inst.draft === true) {
          setEstadoRed("en_proyecto")
        } else if (estadoFeature === "certificado" || inst.certificado === true || inst.certified === true || inst.certificada === true) {
          setEstadoRed("certificado")
        } else if (estadoFeature === "no_implantado" || inst.implantado === false || elementProps.implantado === false) {
          setEstadoRed("no_implantado")
        } else {
          setEstadoRed("implantado")
        }
      } else if (esPosteRed) {
        const usable = elementProps.usable !== false && inst.usable !== false && estadoFeature !== "no_usable"
        setUsablePoste(usable ? "usable" : "no_usable")
        setLicensingStatus(String(elementProps.licensing_status ?? inst.licensing_status ?? 0))
        setLicensingProtocol(String(elementProps.licensing_protocol ?? inst.licensing_protocol ?? ""))
      } else if (!isCliente) {
        const noImp = estadoFeature === "no_implantado" || elementProps.implantado === false || inst.implantado === false
        setEstadoRed(noImp ? "no_implantado" : "implantado")
      }
      setCajaNapNombre(String(inst.cajanap_nombre || inst.caja_asociada || ""))
      setPuertoNap(String(inst.puerto_nap || ""))
      setSerialOnu(String(inst.serial_onu || inst.mac_onu || ""))
      setPotenciaRx(String(inst.potencia_rx || "-19.5"))
      setDropMetros(String(inst.drop_metros || "45"))

      setTags(normalizeTags(inst.etiquetas ?? inst.etiqueta ?? elementProps.etiquetas))
      setTagsColors(
        ((inst.etiquetas_colores || elementProps.etiquetas_colores || {}) as Record<string, string>)
      )

      if (Array.isArray(inst.mantenimiento) && inst.mantenimiento.length > 0) {
        setTasks(inst.mantenimiento)
      } else {
        setTasks(DEFAULT_TASKS)
      }

      const initialPhotos: string[] = []
      if (elementProps.foto) initialPhotos.push(String(elementProps.foto))
      if (Array.isArray(inst.fotos)) {
        inst.fotos.forEach((f: string) => {
          if (f && !initialPhotos.includes(f)) initialPhotos.push(f)
        })
      }
      setPhotos(initialPhotos)
    }
  }

  // Cargar catálogos al abrir
  useEffect(() => {
    if (!open || !elementProps) return
    let cancelled = false
    Promise.allSettled([
      api.getTipos(cat, pid),
      api.getColores(pid),
      api.getEtiquetas(pid, grupo),
    ]).then(([tRes, cRes, eRes]) => {
      if (cancelled) return
      if (tRes.status === "fulfilled") setTiposCat(tRes.value)
      if (cRes.status === "fulfilled") setColoresCat(cRes.value)
      if (eRes.status === "fulfilled") setEtiquetasCat(eRes.value)
    })
    return () => {
      cancelled = true
    }
  }, [open, elementProps, cat, grupo, pid])

  // Cargar nodo lógico al entrar en la pestaña Hilos
  useEffect(() => {
    if (!open || !elemId || activeTab !== "hilos") return
    let cancelled = false
    Promise.resolve().then(() => {
      if (cancelled) return
      setLoadingNodo(true)
      api
        .getNodo(elemId)
        .then((d) => {
          if (!cancelled) setNodoData(d)
        })
        .catch(() => {
          if (!cancelled) setNodoData(null)
        })
        .finally(() => {
          if (!cancelled) setLoadingNodo(false)
        })
    })
    return () => {
      cancelled = true
    }
  }, [open, elemId, activeTab])

  if (!open || !elementProps) return null

  const handleCopyCoords = () => {
    if (lat == null || lon == null) return
    navigator.clipboard.writeText(`${lat.toFixed(6)}, ${lon.toFixed(6)}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const handleOpenMaps = () => {
    if (lat == null || lon == null) return
    window.open(`https://www.google.com/maps?q=${lat},${lon}`, "_blank", "noopener,noreferrer")
  }

  const handleAddExistingTag = (tagNombre: string) => {
    const cleanList = normalizeTags([tagNombre])
    if (cleanList.length === 0) return
    const clean = cleanList[0]
    if (tags.includes(clean)) return
    const found = etiquetasCat.find((e) => e.nombre === clean)
    setTags([...tags, clean])
    if (found?.color) {
      setTagsColors({ ...tagsColors, [clean]: found.color })
    }
  }

  const handleCreateInlineTag = async () => {
    const clean = newTagName.trim()
    if (!clean) return
    try {
      const created = await api.createEtiqueta({
        nombre: clean,
        color: newTagColor,
        grupo,
        proyecto_id: pid,
      })
      setEtiquetasCat((prev) => [...prev, created])
      if (!tags.includes(created.nombre)) {
        setTags([...tags, created.nombre])
      }
      setTagsColors({ ...tagsColors, [created.nombre]: created.color || newTagColor })
      setNewTagName("")
      setShowNewTag(false)
      flash("ok", `Etiqueta "${created.nombre}" creada y asignada.`)
    } catch (err) {
      flash("err", (err as Error).message)
    }
  }

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotos((prev) => [...prev, reader.result as string])
      }
    }
    reader.readAsDataURL(file)
  }

  const handleSave = async () => {
    if (!elemId) return
    setSaving(true)
    try {
      const instPrev = parseJsonSafe(elementProps.propiedades_instancia)
      const cleanedTags = normalizeTags(tags)

      if (isCliente) {
        instPrev.contrato = contrato.trim()
        instPrev.cedula = cedula.trim()
        instPrev.estado_servicio = estadoServicio
        instPrev.cajanap_nombre = cajaNapNombre.trim()
        instPrev.puerto_nap = puertoNap.trim()
        instPrev.serial_onu = serialOnu.trim()
        instPrev.potencia_rx = potenciaRx.trim()
        instPrev.drop_metros = Number(dropMetros) || 0
      }

      const payload = {
        ...(baseRevision !== null ? { base_revision: baseRevision } : {}),
        tipo_id: tipoId ? Number(tipoId) : undefined,
        propiedades_instancia: {
          ...instPrev,
          name: name.trim(),
          nombre: name.trim(),
          color,
          licencia,
          notes,
          observaciones: notes,
          etiquetas: cleanedTags,
          etiquetas_colores: tagsColors,
          mantenimiento: tasks,
          fotos: photos,
          ...(esCajaRed
            ? {
                implantado: estadoRed === "implantado" || estadoRed === "certificado",
                en_proyecto: estadoRed === "en_proyecto",
                certificado: estadoRed === "certificado",
                estado_implantacion:
                  estadoRed === "en_proyecto"
                    ? "En proyecto"
                    : estadoRed === "certificado"
                      ? "Certificado"
                      : estadoRed === "no_implantado"
                        ? "No implantado"
                        : "Implantado",
              }
            : esPosteRed
              ? {
                  usable: usablePoste === "usable",
                  licensing_status: Number(licensingStatus) || 0,
                  licensing_protocol: licensingProtocol.trim(),
                }
              : !isCliente
                ? { implantado: estadoRed === "implantado" }
                : {}),
        },
      }
      const tipoCambiado = Boolean(tipoId) && Number(tipoId) !== Number(tipoVigente)
      const nombreAnterior = name.trim()
      const res = await api.updateElemento(elemId, payload)
      const feature = res && res.feature
      const fp = feature && feature.properties ? feature.properties : null
      if (typeof (res as { revision?: unknown })?.revision === "number") {
        setBaseRevision((res as { revision: number }).revision)
      } else if (typeof fp?.revision === "number") {
        setBaseRevision(fp.revision)
      }
      if (fp) {
        setTipoId(fp.tipo_id ?? tipoId)
        setTipoVigente(fp.tipo_id ?? tipoVigente)
        setTipoNombreActual(fp.tipo_nombre || tipoNombreActual)
        setNumeroActual(fp.numero ?? numeroActual)
        if (fp.color) setColor(String(fp.color))
        const instNueva = parseJsonSafe(fp.propiedades_instancia)
        if (tipoCambiado && instNueva.nombre && instNueva.nombre !== nombreAnterior) {
          setName(String(instNueva.nombre))
        }
      }
      setTags(cleanedTags)
      if (tipoCambiado) {
        flash(
          "ok",
          `Tipo cambiado a ${fp?.tipo_nombre || "la nueva plantilla"} · número #${fp?.numero ?? numeroActual}`
        )
      } else {
        flash("ok", "Propiedades guardadas correctamente.")
      }

      // Refrescar mapa sin recargar página
      if (legacy.FTTHMapa && typeof legacy.FTTHMapa.cargarTodosElementos === "function") {
        void legacy.FTTHMapa.cargarTodosElementos()
      }
      showToast(
          tipoCambiado
            ? `Tipo actualizado: ${fp?.tipo_nombre || "plantilla"} #${fp?.numero ?? numeroActual}`
            : `Propiedades de ${name.trim()} guardadas`,
        "success"
      )
    } catch (err) {
      flash("err", (err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const handleOpenDiagram = () => {
    if (elemId && legacy.FTTHMapa && typeof legacy.FTTHMapa.abrirDiagramaDelElemento === "function") {
      onClose()
      legacy.FTTHMapa.abrirDiagramaDelElemento(elemId)
    }
  }

  const tipoProps = parseJsonSafe(elementProps.propiedades_tipo)

  // Lista única de colores para el Select de Radix (incluyendo el color actual si es custom)
  const colorOptions: Array<{ key: string; hex: string; label: string }> = []
  const seenHex = new Set<string>()
  if (color) {
    seenHex.add(color.toLowerCase())
    const matchInCat = coloresCat.find((c) => c.hex.toLowerCase() === color.toLowerCase())
    colorOptions.push({
      key: `curr-${color}`,
      hex: color,
      label: matchInCat ? `${matchInCat.nombre} (${color})` : `Actual (${color})`,
    })
  }
  coloresCat.forEach((c) => {
    const h = (c.hex || "").toLowerCase()
    if (h && !seenHex.has(h)) {
      seenHex.add(h)
      colorOptions.push({ key: `cat-${c.id}`, hex: c.hex, label: `${c.nombre} (${c.hex})` })
    }
  })

  const estadoBadge = isCliente
    ? estadoServicio
    : esPosteRed
      ? usablePoste === "usable"
        ? `Usable · ${licensingStatus === "2" ? "Licenciado" : licensingStatus === "1" ? "En revisión" : "Lic. desconocido"}`
        : "No usable"
      : estadoRed === "en_proyecto"
        ? "En proyecto"
        : estadoRed === "certificado"
          ? "Certificado"
          : estadoRed === "no_implantado"
            ? "No implantado"
            : "Implantado"

  return (
    <WindowShell
      open={open}
      onClose={onClose}
      title={name || `${cat.toUpperCase()} #${elemId}`}
      subtitle={`${cat.toUpperCase()} · ID #${elemId}`}
      statusBadge={estadoBadge}
      feedback={feedback}
      onSave={handleSave}
      saving={saving}
      saveLabel="Guardar Cambios"
      closeLabel="Cerrar"
      defaultWidth="580px"
      footerLeft={
        canOpenDiagram ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleOpenDiagram}
              className="h-8 px-3 text-xs border-[#cbd5e1] bg-white text-[#09192d] hover:bg-[#e6f3fb] hover:text-[#0085c8] hover:border-[#0085c8]"
              title="Abrir diagrama interno del nodo"
            >
              <GitBranch className="w-3.5 h-3.5 text-[#0085c8]" />
              <span>Abrir Diagrama</span>
            </Button>
            {["cajanap", "caja", "nap", "caja-nap", "caja_nap", "manga", "armario", "pop"].includes(cat) &&
              Boolean(elemId) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-action="abrir-ficha-campo"
                  onClick={() =>
                    appController.openFichaCampo({
                      elementoId: Number(elemId),
                      categoria: cat,
                      nombre: name || `${cat.toUpperCase()} #${elemId}`,
                    })
                  }
                  className="h-8 px-3 text-xs border-[#cbd5e1] bg-white text-[#09192d] hover:text-[#0085c8]"
                  title="Generar ficha técnica de campo (hoja blanca A4)"
                >
                  <IconFileText className="w-3.5 h-3.5 text-[#0085c8]" />
                  <span>Ficha de campo</span>
                </Button>
              )}
          </div>
        ) : (
          <span>
            Plantilla:{" "}
            <strong className="text-[#141414]">
              {String(tipoNombreActual || elementProps.tipo_nombre || cat)}
              {numeroActual !== "" && numeroActual != null ? ` #${numeroActual}` : ""}
            </strong>
          </span>
        )
      }
    >
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
        {/* Barra de Pestañas */}
        <div className="px-3 pt-1.5 border-b border-[#e2e8f0] bg-[#f8fafc] shrink-0">
          <TabsList className="gap-0.5 flex-wrap">
            <TabsTrigger value="info">
              <Info className="w-3.5 h-3.5" />
              <span>Información</span>
            </TabsTrigger>
            <TabsTrigger value="hilos">
              <Cable className="w-3.5 h-3.5" />
              <span>Hilos</span>
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="w-3.5 h-3.5" />
              <span>Historial</span>
            </TabsTrigger>
            <TabsTrigger value="photos">
              <Camera className="w-3.5 h-3.5" />
              <span>Fotos ({photos.length})</span>
            </TabsTrigger>
            <TabsTrigger value="tasks">
              <Wrench className="w-3.5 h-3.5" />
              <span>Mantenimiento</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Contenido con Scroll */}
        <div className="flex-1 overflow-y-auto p-4 text-xs bg-white">
          {/* ============ TAB 1: INFORMACIÓN ============ */}
          <TabsContent value="info" className="space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label className="block mb-1.5">Nombre</Label>
                <Input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <Label className="block mb-1.5">Plantilla / Tipo</Label>
                {tiposCat.length > 0 ? (
                  <Select
                    value={tipoId ? String(tipoId) : String(tiposCat[0].id)}
                    onValueChange={(v) => {
                      const nuevoId = Number(v)
                      setTipoId(nuevoId)
                      const t = tiposCat.find((x) => x.id === nuevoId)
                      if (t) {
                        setTipoNombreActual(t.nombre_id)
                        if (t.color_mapa) setColor(t.color_mapa)
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar plantilla..." />
                    </SelectTrigger>
                    <SelectContent>
                      {tiposCat.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.nombre_id}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    type="text"
                    disabled
                    value={String(tipoNombreActual || elementProps.tipo_nombre || "Sin plantilla")}
                  />
                )}
                <p className="text-[10px] text-[#64748b] mt-1 leading-snug">
                  Número visible: <b>#{numeroActual}</b>. Si cambias de plantilla se
                  asigna el siguiente número disponible de la nueva plantilla.
                </p>
              </div>

              <div>
                <Label className="block mb-1.5">Color</Label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-8 h-8 p-0.5 border border-[#cbd5e1] bg-white cursor-pointer shrink-0"
                  />
                  <Select value={color} onValueChange={(v) => setColor(v)}>
                    <SelectTrigger className="flex-1 font-mono">
                      <SelectValue placeholder={color} />
                    </SelectTrigger>
                    <SelectContent>
                      {colorOptions.map((opt) => (
                        <SelectItem key={opt.key} value={opt.hex}>
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="inline-block w-3 h-3 border border-black/20 shrink-0"
                              style={{ backgroundColor: opt.hex }}
                            />
                            <span>{opt.label}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label className="block mb-1.5">Licencia</Label>
                <Select value={licencia} onValueChange={(v) => setLicencia(v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar licencia..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Desconocido">Desconocido</SelectItem>
                    <SelectItem value="Propiedad municipal">Propiedad municipal</SelectItem>
                    <SelectItem value="Privada">Privada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Estado de red OZMap para elementos de infraestructura */}
            {esRed && (
              <div className="p-3 bg-[#f8fafc] border border-[#cbd5e1] space-y-3">
                <div className="flex items-center justify-between border-b border-[#cbd5e1] pb-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#09192d]">
                    Estado de Red (OZMap)
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-sky-500/15 text-sky-700 border border-sky-400/40">
                    {estadoBadge}
                  </span>
                </div>

                {esCajaRed && (
                  <div>
                    <Label className="block mb-1">Estado de implantación</Label>
                    <Select value={estadoRed} onValueChange={setEstadoRed}>
                      <SelectTrigger>
                        <SelectValue placeholder="Estado de implantación..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="implantado">Implantado</SelectItem>
                        <SelectItem value="en_proyecto">En proyecto</SelectItem>
                        <SelectItem value="certificado">Certificado</SelectItem>
                        <SelectItem value="no_implantado">No implantado</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] text-[#64748b] mt-1">
                      OZMap: implantado / en proyecto (draft) / certificado / no implantado.
                    </p>
                  </div>
                )}

                {esPosteRed && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <Label className="block mb-1">Usable</Label>
                      <Select value={usablePoste} onValueChange={setUsablePoste}>
                        <SelectTrigger>
                          <SelectValue placeholder="Usable..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="usable">Usable</SelectItem>
                          <SelectItem value="no_usable">No usable</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="block mb-1">Licenciamiento</Label>
                      <Select value={licensingStatus} onValueChange={setLicensingStatus}>
                        <SelectTrigger>
                          <SelectValue placeholder="Licenciamiento..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">Desconocido</SelectItem>
                          <SelectItem value="1">En revisión</SelectItem>
                          <SelectItem value="2">Licenciado</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="block mb-1">Protocolo</Label>
                      <Input
                        type="text"
                        value={licensingProtocol}
                        onChange={(e) => setLicensingProtocol(e.target.value)}
                        placeholder="Nº trámite"
                      />
                    </div>
                  </div>
                )}

                {!esCajaRed && !esPosteRed && (
                  <div>
                    <Label className="block mb-1">Estado de implantación</Label>
                    <Select value={estadoRed} onValueChange={setEstadoRed}>
                      <SelectTrigger>
                        <SelectValue placeholder="Estado..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="implantado">Implantado</SelectItem>
                        <SelectItem value="no_implantado">No implantado</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] text-[#64748b] mt-1">
                      Cable/splitter/OLT/ODF/DIO/switch usan el estado binario de OZMap.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Panel Especializado de Cliente / Abonado */}
            {isCliente && (
              <div className="p-3 bg-[#f8fafc] border border-[#cbd5e1] space-y-3">
                <div className="flex items-center justify-between border-b border-[#cbd5e1] pb-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#09192d]">
                    Ficha de Abonado & Conexión FTTH
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold ${
                      estadoServicio === "Activo"
                        ? "bg-emerald-500/20 text-emerald-700 border border-emerald-400/30"
                        : estadoServicio === "Suspendido"
                        ? "bg-red-500/20 text-red-700 border border-red-400/30"
                        : "bg-amber-500/20 text-amber-700 border border-amber-400/30"
                    }`}
                  >
                    {estadoServicio}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="block mb-1">Cédula / DNI / RIF</Label>
                    <Input
                      type="text"
                      value={cedula}
                      onChange={(e) => setCedula(e.target.value)}
                      placeholder="Ej: V-18492048"
                    />
                  </div>
                  <div>
                    <Label className="block mb-1">Nº Contrato / ID Servicio</Label>
                    <Input
                      type="text"
                      value={contrato}
                      onChange={(e) => setContrato(e.target.value)}
                      placeholder="Ej: FTTH-2026-084"
                    />
                  </div>

                  <div>
                    <Label className="block mb-1">Estado del Servicio</Label>
                    <Select value={estadoServicio} onValueChange={setEstadoServicio}>
                      <SelectTrigger>
                        <SelectValue placeholder="Estado..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Activo">Activo (Conectado)</SelectItem>
                        <SelectItem value="Suspendido">Suspendido (Mora / Corte)</SelectItem>
                        <SelectItem value="En Instalacion">En Instalación (Pendiente)</SelectItem>
                        <SelectItem value="Factible">Factibilidad Aprobada</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="block mb-1">Serial GPON / MAC de la ONU</Label>
                    <Input
                      type="text"
                      value={serialOnu}
                      onChange={(e) => setSerialOnu(e.target.value)}
                      placeholder="Ej: HWTC1234ABCD"
                    />
                  </div>

                  <div>
                    <Label className="block mb-1">Caja NAP Conectada</Label>
                    <Input
                      type="text"
                      value={cajaNapNombre}
                      onChange={(e) => setCajaNapNombre(e.target.value)}
                      placeholder="Ej: NAP #41"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="block mb-1">Puerto NAP</Label>
                      <Input
                        type="text"
                        value={puertoNap}
                        onChange={(e) => setPuertoNap(e.target.value)}
                        placeholder="Ej: 3"
                      />
                    </div>
                    <div>
                      <Label className="block mb-1">Drop (m)</Label>
                      <Input
                        type="number"
                        value={dropMetros}
                        onChange={(e) => setDropMetros(e.target.value)}
                        placeholder="45"
                      />
                    </div>
                  </div>

                  <div className="col-span-2 flex items-center justify-between p-2 bg-white border border-[#cbd5e1]">
                    <div>
                      <span className="block text-[10px] uppercase font-bold text-[#64748b]">
                        Potencia Óptica Rx
                      </span>
                      <span className="font-mono text-sm font-bold text-emerald-600">
                        {potenciaRx} dBm
                      </span>
                    </div>
                    <span className="text-[10.5px] text-[#64748b]">
                      Rango óptimo GPON: <strong className="text-[#141414]">-15 a -25 dBm</strong>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Etiquetas */}
            <div>
              <Label className="block mb-1.5">Etiquetas</Label>
              <div className="flex flex-wrap items-center gap-1.5 min-h-[34px] p-2 border border-[#cbd5e1] bg-[#f8fafc] mb-2">
                {tags.length === 0 ? (
                  <span className="text-[11px] text-[#64748b] italic px-1">
                    Sin etiquetas asignadas
                  </span>
                ) : (
                  tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: tagsColors[t] || "#0284c7" }}
                    >
                      <span>{t}</span>
                      <button
                        type="button"
                        onClick={() => setTags(tags.filter((x) => x !== t))}
                        className="inline-flex items-center justify-center w-3.5 h-3.5 text-white/80 hover:text-white hover:bg-black/15 transition-colors"
                        title={`Quitar etiqueta ${t}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <div className="flex items-center gap-2">
                <Select
                  key={tags.join("|")}
                  onValueChange={(v) => handleAddExistingTag(v)}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="+ Seleccionar etiqueta existente..." />
                  </SelectTrigger>
                  <SelectContent>
                    {etiquetasCat.length === 0 ? (
                      <SelectItem value="__empty__" disabled>
                        Sin etiquetas en este grupo
                      </SelectItem>
                    ) : (
                      etiquetasCat.map((e) => (
                        <SelectItem key={e.id} value={e.nombre}>
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="inline-block w-2.5 h-2.5 shrink-0"
                              style={{ backgroundColor: e.color || "#0284c7" }}
                            />
                            <span>{e.nombre}</span>
                          </span>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setShowNewTag((v) => !v)}
                  className="h-8 px-3 text-xs shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nueva</span>
                </Button>
              </div>

              {showNewTag && (
                <div className="mt-2 p-2.5 bg-[#f8fafc] border border-[#cbd5e1] flex items-center gap-2">
                  <Input
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="Nombre de etiqueta..."
                    className="flex-1 h-8"
                  />
                  <input
                    type="color"
                    value={newTagColor}
                    onChange={(e) => setNewTagColor(e.target.value)}
                    className="w-8 h-8 p-0.5 border border-[#cbd5e1] bg-white cursor-pointer shrink-0"
                  />
                  <Button
                    type="button"
                    variant="telecom"
                    size="sm"
                    onClick={handleCreateInlineTag}
                    className="h-8 px-3 text-xs shrink-0"
                  >
                    Crear
                  </Button>
                </div>
              )}
            </div>

            {/* Coordenadas + Copiar + Google Maps */}
            {lat != null && lon != null && (
              <div className="p-3 bg-[#f8fafc] border border-[#cbd5e1] flex items-center justify-between gap-3">
                <div>
                  <span className="block text-[10px] uppercase font-bold tracking-wider text-[#64748b] mb-0.5">
                    Coordenadas GPS
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#141414]">
                    {lat.toFixed(6)}, {lon.toFixed(6)}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyCoords}
                    className="h-8 px-2.5 text-xs"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#64748b]" />
                    )}
                    <span>{copied ? "Copiado" : "Copiar"}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenMaps}
                    className="h-8 px-2.5 text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#0085c8]" />
                    <span>Maps</span>
                  </Button>
                </div>
              </div>
            )}

            {/* Especificaciones técnicas de la plantilla */}
            {Object.keys(tipoProps).length > 0 && (
              <div>
                <span className="block text-[10px] uppercase font-bold tracking-wider text-[#64748b] mb-1.5">
                  Especificaciones de Plantilla
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(tipoProps)
                    .filter(([k]) => !k.startsWith("_"))
                    .slice(0, 6)
                    .map(([k, v]) => (
                      <div key={k} className="p-2 bg-[#f8fafc] border border-[#cbd5e1]">
                        <span className="block text-[10px] text-[#64748b] capitalize mb-0.5">
                          {k.replace(/_/g, " ")}
                        </span>
                        <span className="font-mono font-semibold text-[#141414] truncate block">
                          {String(v || "—")}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Observaciones */}
            <div>
              <Label className="block mb-1.5">Observaciones</Label>
              <Textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notas de inspección o detalles técnicos..."
              />
            </div>
          </TabsContent>

          {/* ============ TAB 2: HILOS / TOPOLOGÍA ============ */}
          <TabsContent value="hilos" className="space-y-3">
            {loadingNodo ? (
              <div className="py-10 flex items-center justify-center gap-2 text-[#64748b]">
                <Loader2 className="w-4 h-4 animate-spin text-[#0085c8]" />
                <span>Consultando capa lógica del nodo...</span>
              </div>
            ) : nodoData ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="p-3 bg-[#f8fafc] border border-[#cbd5e1]">
                    <div className="text-lg font-bold font-mono text-[#141414]">
                      {nodoData.dispositivos?.length || 0}
                    </div>
                    <div className="text-[10.5px] text-[#64748b]">Dispositivos</div>
                  </div>
                  <div className="p-3 bg-[#f8fafc] border border-[#cbd5e1]">
                    <div className="text-lg font-bold font-mono text-[#141414]">
                      {nodoData.puertos?.length || 0}
                    </div>
                    <div className="text-[10.5px] text-[#64748b]">Puertos</div>
                  </div>
                  <div className="p-3 bg-[#f8fafc] border border-[#cbd5e1]">
                    <div className="text-lg font-bold font-mono text-[#0085c8]">
                      {nodoData.empalmes?.length || 0}
                    </div>
                    <div className="text-[10.5px] text-[#64748b]">Empalmes</div>
                  </div>
                </div>

                {nodoData.advertencias?.length > 0 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                    {nodoData.advertencias.join(" ")}
                  </div>
                )}

                {nodoData.dispositivos?.length > 0 && (
                  <div className="border border-[#cbd5e1]">
                    <div className="px-3 py-2 bg-[#f8fafc] border-b border-[#cbd5e1] text-[11px] font-bold text-[#334155]">
                      Dispositivos Instalados
                    </div>
                    {nodoData.dispositivos.map((d) => (
                      <div
                        key={d.id}
                        className="px-3 py-2 border-b border-[#f1f5f9] flex items-center justify-between"
                      >
                        <span className="font-semibold text-[#141414]">{d.nombre}</span>
                        <span className="text-[10px] font-mono uppercase text-[#64748b]">
                          {d.tipo}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-10 text-center text-[#64748b] border border-dashed border-[#cbd5e1] bg-[#f8fafc]">
                Sin datos lógicos registrados para este elemento.
              </div>
            )}
          </TabsContent>

          {/* ============ TAB 3: HISTORIAL ============ */}
          <TabsContent value="history" className="space-y-2.5">
            <div className="p-3.5 border border-[#cbd5e1] bg-[#f8fafc] space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-[#141414]">Elemento registrado en BD</span>
                <span className="font-mono text-[#64748b]">ID #{elemId}</span>
              </div>
              <div className="text-[11px] text-[#64748b]">
                Categoría: <strong className="text-[#141414]">{cat}</strong> · Plantilla:{" "}
                <strong className="text-[#141414]">{String(tipoNombreActual || elementProps.tipo_nombre || "—")}</strong>
                {numeroActual !== "" && numeroActual != null ? ` #${numeroActual}` : ""}
              </div>
              {Boolean(elementProps.poste_ref_id) && (
                <div className="text-[11px] text-[#64748b]">
                  Anclado al poste de referencia:{" "}
                  <strong className="text-[#141414]">#{String(elementProps.poste_ref_id)}</strong>
                </div>
              )}
            </div>
          </TabsContent>

          {/* ============ TAB 4: FOTOS ============ */}
          <TabsContent value="photos" className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#64748b]">
                Evidencia fotográfica de campo ({photos.length})
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#141414] text-white cursor-pointer hover:bg-black">
                <Plus className="w-3.5 h-3.5" />
                <span>Adjuntar Foto</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
            {photos.length === 0 ? (
              <div className="py-10 text-center text-[#64748b] border border-dashed border-[#cbd5e1] bg-[#f8fafc]">
                Sin archivos fotográficos adjuntos.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {photos.map((src, idx) => (
                  <div key={idx} className="relative border border-[#cbd5e1] overflow-hidden">
                    <img src={src} alt={`Foto ${idx + 1}`} className="w-full h-36 object-cover block" />
                    <button
                      type="button"
                      onClick={() => setPhotos(photos.filter((_, i) => i !== idx))}
                      className="absolute top-1.5 right-1.5 w-6 h-6 flex items-center justify-center bg-black/75 text-white hover:bg-red-600 transition-colors"
                      title="Quitar foto"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* ============ TAB 5: MANTENIMIENTO ============ */}
          <TabsContent value="tasks" className="space-y-2">
            {tasks.map((t) => (
              <div
                key={t.id}
                onClick={() =>
                  setTasks(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))
                }
                className="p-3 border border-[#cbd5e1] bg-white hover:border-[#0085c8] flex items-center justify-between cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Checkbox
                    checked={t.done}
                    onCheckedChange={() =>
                      setTasks(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))
                    }
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span className={t.done ? "line-through text-[#64748b]" : "font-medium text-[#141414]"}>
                    {t.label}
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 text-[10px] font-semibold ${
                    t.done
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-slate-100 text-slate-600 border border-slate-200"
                  }`}
                >
                  {t.done ? "Completado" : "Pendiente"}
                </span>
              </div>
            ))}
          </TabsContent>
        </div>
      </Tabs>
    </WindowShell>
  )
}
