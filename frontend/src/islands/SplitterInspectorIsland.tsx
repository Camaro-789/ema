import { legacy } from "@/lib/legacy/contracts"
import { showToast } from "@/lib/ui/toast"
import { Z_CLASS } from "@/lib/ui/zLayers"
import React, { useState, useEffect } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { ModalShell } from "@/components/ui/modal-shell"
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
  IconFork as GitFork,
  IconSliders as Sliders,
  IconNetwork as Network,
  IconHistory as History,
  IconEdit as Pencil,
  IconAdd as Plus,
  IconFileCode as FileCode,
  IconClock as Clock,
} from "@/lib/ui/icons"

interface SplitterDeviceRecord {
  id?: number | string
  serie?: string
  nombre?: string
  tipo_id?: number | string | null
  tipo_nombre?: string
  clase?: string
  division?: string
  ratio?: number
  atenuacion_db?: number | null
  puertos_in?: number
  puertos_out?: number
  propiedades?: Record<string, unknown>
  propiedades_tipo?: Record<string, unknown>
  cliente?: boolean
  implantado?: boolean
  etiquetas?: string[]
  observaciones?: string
  creado_en?: string
  actualizado_en?: string
  [key: string]: unknown
}

interface SplitterNodeDataLike {
  dispositivos?: SplitterDeviceRecord[]
  puertos?: Array<Record<string, unknown>>
  empalmes?: Array<Record<string, unknown>>
  [key: string]: unknown
}

export interface SplitterInspectorIslandProps {
  deviceId: number | null
  open: boolean
  opts?: {
    elemId?: number | null
    nodeData?: SplitterNodeDataLike | null
    onUpdated?: (device: SplitterDeviceRecord | null) => void
  } | null
  onClose: () => void
}

interface SplitterPortItem {
  id: number
  puerto_no: number
  direccion: string
  potencia_actual: number | null
  potencia_instalacion: number | null
  bloqueado: boolean
  etiquetas: string
  observacion: string
  atenuacion_db?: number | null
}

interface TagItem {
  id?: number
  nombre: string
  color?: string
}

interface HistoryItem {
  usuario?: string
  user?: string
  autor?: string
  accion?: string
  action?: string
  title?: string
  cambiado_en?: string
  fecha?: string
  date?: string
  created_at?: string
  actualizacion?: string
  detalle?: string
  descripcion?: string
  cambios?: unknown
  detalles?: unknown
}

function formatDate(f: unknown): string {
  if (!f) return "—"
  try {
    const d = new Date(f as string | number | Date)
    if (isNaN(d.getTime())) return String(f)
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  } catch {
    return String(f)
  }
}

export const SplitterInspectorIsland: React.FC<SplitterInspectorIslandProps> = ({
  deviceId,
  open,
  opts,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<"propiedades" | "puertos">("propiedades")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  // Data state
  const [device, setDevice] = useState<SplitterDeviceRecord | null>(null)
  const [elemId, setElemId] = useState<number | null>(null)
  const [serie, setSerie] = useState("")
  const [tipoNombre, setTipoNombre] = useState("Splitter")
  const [esBalanceado, setEsBalanceado] = useState(true)
  const [tipoEntrada, setTipoEntrada] = useState("Fusión")
  const [tipoSalida, setTipoSalida] = useState("Conector")
  const [numIn, setNumIn] = useState(1)
  const [numOut, setNumOut] = useState(16)
  const [esCliente, setEsCliente] = useState(false)
  const [implantado, setImplantado] = useState(true)
  const [creadoFmt, setCreadoFmt] = useState("—")
  const [actualizadoFmt, setActualizadoFmt] = useState("—")
  const [observaciones, setObservaciones] = useState("")
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [tagCatalog, setTagCatalog] = useState<TagItem[]>([])
  const [tagColorsMap, setTagColorsMap] = useState<Record<string, string>>({})

  // New tag form inside properties tab
  const [showNewTagBox, setShowNewTagBox] = useState(false)
  const [newTagName, setNewTagName] = useState("")
  const [newTagColor, setNewTagColor] = useState("#0284c7")
  const [tagPickerValue, setTagPickerValue] = useState("")

  // Ports state
  const [puertosList, setPuertosList] = useState<SplitterPortItem[]>([])

  // Modal: Edit individual port
  const [editingPort, setEditingPort] = useState<SplitterPortItem | null>(null)
  const [portPotInst, setPortPotInst] = useState<string>("")
  const [portPotAct, setPortPotAct] = useState<string>("")
  const [portBloqueado, setPortBloqueado] = useState(false)
  const [portEtiqueta, setPortEtiqueta] = useState("")
  const [portObs, setPortObs] = useState("")
  const [savingPort, setSavingPort] = useState(false)

  // Modal: History
  const [showHistory, setShowHistory] = useState(false)
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [selectedHistoryDetail, setSelectedHistoryDetail] = useState<string | null>(null)

  const deviceKey = open && deviceId ? String(deviceId) : null
  const [prevDeviceKey, setPrevDeviceKey] = useState(deviceKey)
  if (prevDeviceKey !== deviceKey) {
    setPrevDeviceKey(deviceKey)
    if (!deviceKey) setDevice(null)
  }

  // Initial load
  useEffect(() => {
    if (!open || !deviceId) return

    let isCancelled = false

    const initData = async () => {
      await Promise.resolve()
      if (isCancelled) return
      setLoading(true)
      try {
        const effectiveElemId =
          opts?.elemId ||
          legacy.currentArmarioId ||
          (legacy.FTTHDiagrama && typeof legacy.FTTHDiagrama.boxId === "function" ? legacy.FTTHDiagrama.boxId() : null)

        setElemId(effectiveElemId ? Number(effectiveElemId) : null)

        // 1. Cargar catálogo de etiquetas
        const pid = legacy.currentProjectId || (legacy.parent && legacy.parent.currentProjectId) || 1
        try {
          const tRes = await fetch(`/api/etiquetas?grupo=splitters&proyecto_id=${pid}`)
          if (tRes.ok) {
            const cat = await tRes.json()
            if (!isCancelled && Array.isArray(cat)) {
              setTagCatalog(cat)
              const colorMap: Record<string, string> = {}
              cat.forEach((t: TagItem) => {
                if (t.nombre) colorMap[t.nombre.toLowerCase()] = t.color || "#0284c7"
              })
              setTagColorsMap(colorMap)
            }
          }
        } catch (e) {
          console.warn("[SplitterInspectorIsland] Error cargando etiquetas:", e)
        }

        // 2. Obtener nodeData provisto o desde API
        let nodeData = opts?.nodeData || null
        if (!nodeData && effectiveElemId) {
          try {
            const res = await fetch(`/api/elementos/${effectiveElemId}/nodo`)
            if (res.ok) {
              nodeData = await res.json()
            }
          } catch (err) {
            console.warn("[SplitterInspectorIsland] No se pudo cargar nodo desde API:", err)
          }
        }

        if (!nodeData) {
          if (legacy.nodeData && Array.isArray(legacy.nodeData.dispositivos)) {
            nodeData = legacy.nodeData
          } else if (legacy.parent && legacy.parent.nodeData && Array.isArray(legacy.parent.nodeData.dispositivos)) {
            nodeData = legacy.parent.nodeData
          }
        }

        let dev: SplitterDeviceRecord | null = null
        if (nodeData && Array.isArray(nodeData.dispositivos)) {
          dev = nodeData.dispositivos.find((item) => Number(item.id) === Number(deviceId)) || null
        }

        if (!dev && typeof legacy.eqById === "function") {
          const eq = legacy.eqById(deviceId)
          if (eq) {
            dev = {
              id: eq.id,
              serie: eq.nombre,
              tipo_id: eq.tipo_id || null,
              tipo_nombre: eq.tipo_nombre || (eq.ratio ? `Splitter 1:${eq.ratio}` : "Splitter"),
              clase: eq.clase || "AF",
              division: eq.ratio ? `1:${eq.ratio}` : eq.division || "1x16",
              propiedades: { ...(eq.propiedades || {}), clase: eq.clase, ratio: eq.ratio, loss: eq.loss },
              cliente: eq.clase === "AC",
              implantado: true,
              etiquetas: Array.isArray(eq.tags) ? [...eq.tags] : [],
              observaciones: eq.nota || "",
            }
          }
        }

        if (!dev) {
          console.error(`[SplitterInspectorIsland] Dispositivo #${deviceId} no encontrado.`)
          setLoading(false)
          return
        }

        if (isCancelled) return

        const devProps = dev.propiedades || {}
        const splitterTypes = legacy.splitterTypes || (legacy.parent && legacy.parent.splitterTypes) || []
        const catalogTypes = legacy.catalogTypes || (legacy.parent && legacy.parent.catalogTypes) || {}
        const catTipos = (splitterTypes || []).concat(catalogTypes["splitter"] || [])
        const tipoPlantilla = catTipos.find((t) => Number(t.id) === Number(dev.tipo_id)) || {}
        const propsTipo = (tipoPlantilla.propiedades || dev.propiedades_tipo || {}) as Record<string, unknown>

        const tNombre = String(
          dev.tipo_nombre ||
            tipoPlantilla.nombre_id ||
            propsTipo.codigo ||
            propsTipo.nombre ||
            (dev.division ? `Splitter ${dev.division}` : "Splitter")
        )
        const divisionStr = String(
          dev.division || propsTipo.division || (tNombre.match(/\d+x\d+/i) ? tNombre.match(/\d+x\d+/i)?.[0] : "1x16")
        )
        const balanceado =
          propsTipo.balanceado !== false &&
          !String(divisionStr).toLowerCase().includes("desb") &&
          !String(propsTipo.codigo || "").toLowerCase().includes("desb")

        // Puertos
        let puertos: SplitterPortItem[] = (nodeData?.puertos || [])
          .filter((p) => Number(p.dispositivo_id) === Number(dev.id))
          .map((p) => ({
            id: Number(p.id),
            puerto_no: Number(p.puerto_no),
            direccion: String(p.direccion || "OUT").toUpperCase(),
            potencia_actual: p.potencia_actual != null ? Number(p.potencia_actual) : null,
            potencia_instalacion: p.potencia_instalacion != null ? Number(p.potencia_instalacion) : null,
            bloqueado: Boolean(p.bloqueado),
            etiquetas: String(p.etiquetas || ""),
            observacion: String(p.observacion || ""),
            atenuacion_db: p.atenuacion_db != null ? Number(p.atenuacion_db) : (dev.atenuacion_db ?? null),
          }))

        if (!puertos.length && typeof legacy.portsOfEq === "function") {
          const eqPorts = ((legacy.portsOfEq as (id: unknown) => Array<Record<string, unknown>>)(dev.id)) || []
          puertos = eqPorts.map((ep, idx) => ({
            id: Number(ep.id || ep.portId || Number(dev.id) * 100 + idx + 1),
            puerto_no: Number(ep.portNo || (idx === 0 && ep.dir === "in" ? 1 : ep.dir === "in" ? 1 : idx)),
            direccion: String(ep.dir || (idx === 0 ? "in" : "out")).toUpperCase(),
            potencia_actual: ep.potencia_dbm != null ? Number(ep.potencia_dbm) : null,
            potencia_instalacion: ep.potencia_instalacion != null ? Number(ep.potencia_instalacion) : null,
            bloqueado: Boolean(ep.bloqueado),
            etiquetas: String(ep.etiqueta || ""),
            observacion: String(ep.observacion || ""),
            atenuacion_db: 10.5,
          }))
        }

        const pInList = puertos.filter((p) => p.direccion === "IN")
        const pOutList = puertos.filter((p) => p.direccion === "OUT").sort((a, b) => a.puerto_no - b.puerto_no)

        const calculatedIn = pInList.length || dev.puertos_in || 1
        const calculatedOut = pOutList.length || dev.puertos_out || (dev.ratio ? Number(dev.ratio) : 16)

        // Entradas / Salidas tipo
        let tIn = "Fusión"
        if (pInList.length && nodeData) {
          const inId = pInList[0].id
          const empIn = (nodeData.empalmes || []).find(
            (e) =>
              Number(e.puerto_id) === Number(inId) ||
              Number(e.puerto_origen_id) === Number(inId) ||
              (e.fibra_a_id && Number(e.fibra_a_id) === -Number(inId)) ||
              (e.fibra_b_id && Number(e.fibra_b_id) === -Number(inId))
          )
          if (empIn) {
            const empProps = (empIn.propiedades && typeof empIn.propiedades === "object"
              ? empIn.propiedades
              : {}) as Record<string, unknown>
            tIn =
              empIn.tipo === "conector" || empProps.tipo_enlace === "conector"
                ? "Conector"
                : "Fusión"
          }
        }

        let tOut = "Conector"
        if (pOutList.length && nodeData) {
          const outIds = new Set(pOutList.map((p) => Number(p.id)))
          const empOut = (nodeData.empalmes || []).filter(
            (e) =>
              outIds.has(Number(e.puerto_id)) ||
              outIds.has(Number(e.puerto_origen_id)) ||
              (e.fibra_a_id && outIds.has(-Number(e.fibra_a_id))) ||
              (e.fibra_b_id && outIds.has(-Number(e.fibra_b_id)))
          )
          if (empOut.length && empOut.every((e) => e.tipo === "paso" || e.tipo === "fusion")) {
            tOut = "Fusión"
          }
        }

        const isCli =
          dev.cliente === true ||
          String(dev.clase || "").toUpperCase() === "AC" ||
          devProps.cliente === true ||
          String(devProps.clase || "").toUpperCase() === "AC"
        const isImp = dev.implantado !== false && devProps.implantado !== false

        const tags = Array.isArray(dev.etiquetas)
          ? [...dev.etiquetas]
          : Array.isArray(devProps.etiquetas)
          ? [...devProps.etiquetas]
          : dev.etiqueta
          ? [dev.etiqueta]
          : []

        setDevice(dev)
        setSerie(dev.serie || "")
        setTipoNombre(tNombre)
        setEsBalanceado(balanceado)
        setTipoEntrada(tIn)
        setTipoSalida(tOut)
        setNumIn(calculatedIn)
        setNumOut(calculatedOut)
        setEsCliente(isCli)
        setImplantado(isImp)
        setCreadoFmt(formatDate(dev.creado_en))
        setActualizadoFmt(formatDate(dev.actualizado_en || dev.creado_en))
        setObservaciones(dev.observaciones || "")
        setSelectedTags(tags)
        setPuertosList(puertos)
      } catch (err) {
        console.error("[SplitterInspectorIsland] Error inicializando datos:", err)
      } finally {
        if (!isCancelled) setLoading(false)
      }
    }

    initData()

    return () => {
      isCancelled = true
    }
  }, [open, deviceId, opts])

  // Tag creation
  const handleCreateNewTag = async () => {
    const nom = newTagName.trim()
    if (!nom) return
    const col = newTagColor || "#0284c7"
    const pid = legacy.currentProjectId || (legacy.parent && legacy.parent.currentProjectId) || 1

    try {
      const res = await fetch("/api/etiquetas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: nom, color: col, grupo: "splitters", proyecto_id: pid }),
      })
      if (res.ok) {
        const creada = await res.json()
        setTagCatalog((prev) => [...prev, creada])
        setTagColorsMap((prev) => ({ ...prev, [creada.nombre.toLowerCase()]: creada.color || col }))
        if (!selectedTags.includes(creada.nombre)) {
          setSelectedTags((prev) => [...prev, creada.nombre])
        }
        setNewTagName("")
        setShowNewTagBox(false)
      }
    } catch (err) {
      console.error("Error creando etiqueta:", err)
    }
  }

  // Tag removal
  const handleRemoveTag = (tagToRemove: string) => {
    setSelectedTags((prev) => prev.filter((t) => t !== tagToRemove))
  }

  // Save Splitter Properties
  const handleSaveProperties = async () => {
    if (!deviceId) return
    setSaving(true)

    const tagColMap: Record<string, string> = {}
    selectedTags.forEach((t) => {
      tagColMap[t] = tagColorsMap[t.toLowerCase()] || "#0284c7"
    })

    const devProps = device?.propiedades || {}
    const payload = {
      serie: serie.trim(),
      observaciones: observaciones.trim(),
      cliente: esCliente,
      clase: esCliente ? "AC" : "AF",
      implantado: implantado,
      etiquetas: selectedTags,
      etiqueta: selectedTags.join(", "),
      etiquetas_colores: tagColMap,
      propiedades: {
        ...devProps,
        cliente: esCliente,
        clase: esCliente ? "AC" : "AF",
        implantado: implantado,
        etiquetas: selectedTags,
        etiqueta: selectedTags.join(", "),
        etiquetas_colores: tagColMap,
      },
    }

    try {
      if (elemId) {
        const response = await fetch(`/api/elementos/${elemId}/dispositivos/${deviceId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.detail || "No se pudo actualizar el splitter.")
      }

      // Sincronizar memoria de forma inmutable
      setDevice((prev: typeof device) =>
        prev
          ? {
              ...prev,
              serie: serie.trim(),
              observaciones: observaciones.trim(),
              cliente: esCliente,
              clase: esCliente ? "AC" : "AF",
              implantado,
              etiquetas: selectedTags,
              etiqueta: selectedTags.join(", "),
              etiquetas_colores: tagColMap,
              propiedades: payload.propiedades,
            }
          : prev
      )

      if (typeof legacy.eqById === "function") {
        const eq = legacy.eqById(deviceId)
        if (eq) {
          eq.nombre = serie.trim()
          eq.clase = esCliente ? "AC" : "AF"
          eq.etiquetas = [...selectedTags]
          eq.tags = [...selectedTags]
          eq.etiqueta = selectedTags[0] || ""
          eq.nota = observaciones.trim()
          if (!eq.propiedades) eq.propiedades = {}
          eq.propiedades.etiquetas = [...selectedTags]
          eq.propiedades.etiqueta = selectedTags[0] || ""
          eq.propiedades.etiquetas_colores = tagColMap
        }
      }

      if (legacy.FTTHTipos && typeof legacy.FTTHTipos.showToast === "function") {
        legacy.FTTHTipos.showToast("Propiedades de splitter guardadas con éxito", "success")
      } else if (typeof legacy.mostrarAviso === "function") {
        legacy.mostrarAviso("Propiedades de splitter guardadas con éxito.", "success")
      }

      // Invalidar cachés
      if (legacy.nodeCache && typeof legacy.nodeCache.delete === "function" && elemId) {
        legacy.nodeCache.delete(elemId)
      }
      if (legacy.armarioDataCache && typeof legacy.armarioDataCache.delete === "function" && elemId) {
        legacy.armarioDataCache.delete(String(elemId))
      }
      if (legacy.parent?.armarioDataCache && typeof legacy.parent.armarioDataCache.delete === "function" && elemId) {
        legacy.parent.armarioDataCache.delete(String(elemId))
      }

      if (typeof opts?.onUpdated === "function") {
        opts.onUpdated(device)
      }

      if (typeof legacy.cargarNodo === "function") {
        await legacy.cargarNodo()
      } else if (typeof legacy.renderDyn === "function") {
        legacy.renderDyn()
      } else if (typeof legacy.updateUI === "function") {
        legacy.updateUI()
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    } finally {
      setSaving(false)
    }
  }

  // Open Edit Port Dialog
  const handleOpenEditPort = (p: SplitterPortItem) => {
    setEditingPort(p)
    setPortPotInst(p.potencia_instalacion != null ? String(p.potencia_instalacion) : "")
    setPortPotAct(p.potencia_actual != null ? String(p.potencia_actual) : "")
    setPortBloqueado(Boolean(p.bloqueado))
    setPortEtiqueta(p.etiquetas || "")
    setPortObs(p.observacion || "")
  }

  // Save Port Configuration
  const handleSavePort = async () => {
    if (!editingPort || !elemId) return
    setSavingPort(true)

    const payload = {
      potencia_instalacion: portPotInst.trim() !== "" ? parseFloat(portPotInst) : null,
      limpiar_potencia_instalacion: portPotInst.trim() === "",
      potencia_actual: portPotAct.trim() !== "" ? parseFloat(portPotAct) : null,
      limpiar_potencia_actual: portPotAct.trim() === "",
      bloqueado: portBloqueado,
      etiquetas: portEtiqueta,
      observacion: portObs.trim(),
    }

    try {
      const res = await fetch(`/api/elementos/${elemId}/puertos/${editingPort.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "No se pudo actualizar el puerto.")

      // Actualizar en lista local
      setPuertosList((prev) =>
        prev.map((item) =>
          item.id === editingPort.id
            ? {
                ...item,
                potencia_instalacion: payload.potencia_instalacion,
                potencia_actual: payload.potencia_actual,
                bloqueado: payload.bloqueado,
                etiquetas: payload.etiquetas,
                observacion: payload.observacion,
              }
            : item
        )
      )

      if (legacy.FTTHTipos && typeof legacy.FTTHTipos.showToast === "function") {
        legacy.FTTHTipos.showToast(`Puerto OUT ${editingPort.puerto_no} actualizado correctamente`, "success")
      } else if (typeof legacy.mostrarAviso === "function") {
        legacy.mostrarAviso(`Puerto OUT ${editingPort.puerto_no} actualizado correctamente.`, "success")
      }

      setEditingPort(null)

      if (legacy.nodeCache && typeof legacy.nodeCache.delete === "function") {
        legacy.nodeCache.delete(elemId)
      }
      if (legacy.armarioDataCache && typeof legacy.armarioDataCache.delete === "function") {
        legacy.armarioDataCache.delete(String(elemId))
      }
      if (typeof legacy.cargarNodo === "function") {
        await legacy.cargarNodo()
      } else if (typeof legacy.renderDyn === "function") {
        legacy.renderDyn()
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    } finally {
      setSavingPort(false)
    }
  }

  // Load History
  const handleOpenHistory = async () => {
    setShowHistory(true)
    setLoadingHistory(true)
    try {
      let entries: HistoryItem[] = []
      if (elemId) {
        const res = await fetch(`/api/elementos/${elemId}/historial`)
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data)) {
            const nom = (serie || tipoNombre || "").toLowerCase()
            entries = (data as HistoryItem[]).filter((item) => {
              const txt = JSON.stringify(item).toLowerCase()
              return txt.includes(nom) || txt.includes("splitter") || txt.includes(String(deviceId))
            })
            if (!entries.length && data.length) {
              entries = data.slice(0, 10)
            }
          }
        }
      }

      if (!entries.length) {
        entries = [
          {
            usuario: "Admin",
            accion: "Actualización de propiedades",
            cambiado_en: actualizadoFmt !== "—" ? actualizadoFmt : creadoFmt,
            actualizacion: `serie: "${serie || tipoNombre}", cliente: ${esCliente ? "Sí" : "No"}, implantado: ${
              implantado ? "Sí" : "No"
            }, salidas: ${numOut}`,
            detalles: {
              serie: serie || tipoNombre,
              tipo: tipoNombre,
              balanceado: esBalanceado ? "Sí" : "No",
              entradas: numIn,
              salidas: numOut,
              cliente: esCliente,
              implantado: implantado,
              etiquetas: selectedTags.join(", ") || "Ninguna",
              observaciones: observaciones || "Ninguna",
            },
          },
          {
            usuario: "Técnico de Red",
            accion: "Creación de Splitter",
            cambiado_en: creadoFmt !== "—" ? creadoFmt : new Date().toLocaleString("es-ES"),
            actualizacion: `Creación del elemento ${tipoNombre} en Nodo #${elemId || "-"}`,
            detalles: {
              tipo: tipoNombre,
              elemento_id: elemId,
              fecha_creacion: creadoFmt,
            },
          },
        ]
      }
      setHistoryItems(entries)
    } catch (e) {
      console.warn("Error cargando historial:", e)
    } finally {
      setLoadingHistory(false)
    }
  }

  if (!open || !deviceId) return null

  const outPorts = puertosList.filter((p) => p.direccion === "OUT").sort((a, b) => a.puerto_no - b.puerto_no)

  return (
    <>
      <WindowShell
        open={open}
        onClose={onClose}
        eyebrow="Propiedades de Splitter"
        title={loading ? "Cargando..." : serie || tipoNombre}
        icon={<GitFork className="w-4 h-4" />}
        iconVariant="tile"
        defaultWidth="572px"
        zIndexClassName={Z_CLASS.modal}
        statusBadge={implantado ? "Implantado" : "No implantado"}
        closeLabel="Cerrar"
        saveLabel="Guardar cambios"
        saving={saving}
        onSave={handleSaveProperties}
        footerLeft={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenHistory}
            className="text-xs font-semibold text-slate-700 hover:text-slate-900 border-slate-300 rounded-none h-8"
          >
            <History className="w-3.5 h-3.5 mr-1.5 text-sky-600" /> Historial de cambios
          </Button>
        }
      >
          {/* Segmented Navigation */}
          <nav className="m-3 mb-0 flex bg-slate-100 p-0.5 border border-slate-200 rounded-none flex-shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("propiedades")}
              className={`flex-1 py-1.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors rounded-none ${
                activeTab === "propiedades"
                  ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                  : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-sky-600" /> Propiedades
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("puertos")}
              className={`flex-1 py-1.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors rounded-none ${
                activeTab === "puertos"
                  ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                  : "bg-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Network className="w-3.5 h-3.5 text-sky-600" /> Configuraciones de los puertos
            </button>
          </nav>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3 min-h-0">
            {activeTab === "propiedades" ? (
              <div className="flex flex-col gap-3.5">
                {/* 1. Identificación */}
                <div>
                  <h4 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                    Identificación
                  </h4>
                  <div className="space-y-2.5">
                    <div>
                      <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Nombre:</Label>
                      <Input
                        type="text"
                        value={serie}
                        onChange={(e) => setSerie(e.target.value)}
                        placeholder="Ej. SPLITTER AF 1:16"
                        className="h-8 text-xs rounded-none border-slate-300"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Tipo:</Label>
                        <Input
                          type="text"
                          readOnly
                          value={tipoNombre}
                          className="h-8 text-xs bg-slate-50 text-slate-600 border-slate-200 rounded-none cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Balanceado:</Label>
                        <Input
                          type="text"
                          readOnly
                          value={esBalanceado ? "Sí" : "No"}
                          className="h-8 text-xs bg-slate-50 text-slate-600 border-slate-200 rounded-none cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Tipo de Entrada:</Label>
                        <Input
                          type="text"
                          readOnly
                          value={tipoEntrada}
                          title="Extraído automáticamente según el tipo de conexión"
                          className="h-8 text-xs bg-slate-50 text-slate-600 border-slate-200 rounded-none cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Tipo de Salida:</Label>
                        <Input
                          type="text"
                          readOnly
                          value={tipoSalida}
                          title="Extraído automáticamente"
                          className="h-8 text-xs bg-slate-50 text-slate-600 border-slate-200 rounded-none cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Número de entradas:</Label>
                        <Input
                          type="text"
                          readOnly
                          value={numIn}
                          className="h-8 text-xs bg-slate-50 text-slate-600 border-slate-200 rounded-none cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Número de salidas:</Label>
                        <Input
                          type="text"
                          readOnly
                          value={numOut}
                          className="h-8 text-xs bg-slate-50 text-slate-600 border-slate-200 rounded-none cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="h-px bg-slate-200" />

                {/* 2. Opciones y Estado */}
                <div>
                  <h4 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                    Opciones y Estado
                  </h4>
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex items-center gap-2 pt-1">
                        <Checkbox
                          id="chk-splitter-cliente"
                          checked={esCliente}
                          onCheckedChange={(c) => setEsCliente(Boolean(c))}
                          className="rounded-none border-slate-400 data-[state=checked]:bg-sky-600 data-[state=checked]:border-sky-600"
                        />
                        <Label
                          htmlFor="chk-splitter-cliente"
                          className="text-xs font-semibold text-slate-800 cursor-pointer"
                        >
                          Sí (Splitter AC)
                        </Label>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <Checkbox
                          id="chk-splitter-implantado"
                          checked={implantado}
                          onCheckedChange={(c) => setImplantado(Boolean(c))}
                          className="rounded-none border-slate-400 data-[state=checked]:bg-sky-600 data-[state=checked]:border-sky-600"
                        />
                        <Label
                          htmlFor="chk-splitter-implantado"
                          className="text-xs font-semibold text-slate-800 cursor-pointer"
                        >
                          Implantado
                        </Label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Creado:</Label>
                        <Input
                          type="text"
                          readOnly
                          value={creadoFmt}
                          className="h-8 text-[11px] bg-slate-50 text-slate-500 border-slate-200 rounded-none cursor-not-allowed font-mono"
                        />
                      </div>
                      <div>
                        <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Actualizado en:</Label>
                        <Input
                          type="text"
                          readOnly
                          value={actualizadoFmt}
                          className="h-8 text-[11px] bg-slate-50 text-slate-500 border-slate-200 rounded-none cursor-not-allowed font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="h-px bg-slate-200" />

                {/* 3. Etiquetas y Observaciones */}
                <div>
                  <h4 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                    Etiquetas y Observaciones
                  </h4>
                  <div className="space-y-2.5">
                    <div>
                      <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">
                        Etiquetas de Splitter:
                      </Label>
                      <div className="min-h-[32px] p-1.5 bg-slate-50 border border-slate-300 rounded-none flex flex-wrap gap-1.5 mb-2">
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
                                  onClick={() => handleRemoveTag(tag)}
                                  className="hover:opacity-80 text-white font-bold ml-0.5"
                                  title="Quitar etiqueta"
                                >
                                  ×
                                </button>
                              </Badge>
                            )
                          })
                        )}
                      </div>

                      <div className="flex gap-2">
                        <Select
                          value={tagPickerValue}
                          onValueChange={(val) => {
                            if (val && !selectedTags.includes(val)) {
                              setSelectedTags((prev) => [...prev, val])
                            }
                            setTagPickerValue("")
                          }}
                        >
                          <SelectTrigger className="flex-1 h-8 text-xs">
                            <SelectValue placeholder="+ Seleccionar etiqueta de splitter..." />
                          </SelectTrigger>
                          <SelectContent className={Z_CLASS.popoverElevated}>
                            {tagCatalog
                              .filter((t) => !selectedTags.includes(t.nombre))
                              .map((t) => (
                                <SelectItem key={t.nombre} value={t.nombre}>
                                  {t.nombre}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setShowNewTagBox(!showNewTagBox)}
                          className="h-8 px-2.5 text-xs font-semibold rounded-none bg-sky-600 text-white hover:bg-sky-700 border-none"
                        >
                          <Plus className="w-3.5 h-3.5 mr-1" /> Nueva
                        </Button>
                      </div>

                      {showNewTagBox && (
                        <div className="mt-2 p-2 bg-slate-100 border border-slate-300 rounded-none flex flex-col gap-2">
                          <div className="flex gap-2 items-center">
                            <Input
                              type="text"
                              value={newTagName}
                              onChange={(e) => setNewTagName(e.target.value)}
                              placeholder="Nombre de la nueva etiqueta..."
                              className="h-7 text-xs rounded-none bg-white border-slate-300"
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
                              onClick={handleCreateNewTag}
                              className="h-6 px-2.5 text-[10px] rounded-none bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                            >
                              Crear y agregar
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <Label className="text-[10.5px] font-bold text-slate-700 mb-1 block">Observaciones:</Label>
                      <Textarea
                        rows={2}
                        value={observaciones}
                        onChange={(e) => setObservaciones(e.target.value)}
                        placeholder="Observaciones o notas sobre este splitter..."
                        className="text-xs rounded-none border-slate-300 resize-y"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* TAB 2: CONFIGURACIONES DE LOS PUERTOS OUT */
              <div className="flex flex-col flex-1 min-h-0">
                <div className="bg-[#09192d] text-white px-3 py-2 flex items-center justify-between border-b border-slate-800 rounded-none flex-shrink-0">
                  <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <Network className="w-3.5 h-3.5 text-sky-400" /> Configuraciones de los puertos
                  </span>
                  <Badge className="bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[10px] font-mono rounded-none">
                    {outPorts.length} salidas
                  </Badge>
                </div>

                <div className="border border-slate-200 border-t-0 overflow-x-auto flex-1 bg-white min-h-[220px]">
                  <table className="w-full border-collapse text-[10.5px] text-center">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-tight">
                        <th className="py-2 px-1.5 border-r border-slate-200">Puerto</th>
                        <th className="py-2 px-1.5 border-r border-slate-200">Atenuación</th>
                        <th className="py-2 px-1.5 border-r border-slate-200">Pot. Inst.</th>
                        <th className="py-2 px-1.5 border-r border-slate-200">Pot. Actual</th>
                        <th className="py-2 px-1.5 border-r border-slate-200">Bloqueado</th>
                        <th className="py-2 px-1.5 border-r border-slate-200">Etiquetas</th>
                        <th className="py-2 px-1.5 border-r border-slate-200">Observación</th>
                        <th className="py-2 px-1.5 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {outPorts.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-slate-400 italic">
                            No hay puertos de salida registrados
                          </td>
                        </tr>
                      ) : (
                        outPorts.map((p) => {
                          const attVal =
                            p.atenuacion_db != null ? Number(p.atenuacion_db).toFixed(1) : "10.5"
                          const potInstVal =
                            p.potencia_instalacion != null
                              ? `${Number(p.potencia_instalacion).toFixed(2)} dBm`
                              : "—"
                          const potActVal =
                            p.potencia_actual != null ? `${Number(p.potencia_actual).toFixed(2)} dBm` : "—"
                          return (
                            <tr
                              key={p.id}
                              className="hover:bg-sky-50/50 transition-colors"
                            >
                              <td className="py-2 px-1.5 border-r border-slate-100 font-bold text-slate-800">
                                OUT {p.puerto_no}
                              </td>
                              <td className="py-2 px-1.5 border-r border-slate-100 font-mono text-slate-600">
                                {attVal} dB
                              </td>
                              <td className="py-2 px-1.5 border-r border-slate-100 font-mono text-slate-600">
                                {potInstVal}
                              </td>
                              <td className="py-2 px-1.5 border-r border-slate-100 font-mono text-slate-600">
                                {potActVal}
                              </td>
                              <td className="py-2 px-1.5 border-r border-slate-100 text-slate-700">
                                {p.bloqueado ? (
                                  <span className="text-red-600 font-bold">Sí</span>
                                ) : (
                                  <span className="text-slate-500">No</span>
                                )}
                              </td>
                              <td className="py-2 px-1.5 border-r border-slate-100 text-slate-600 text-[10px]">
                                {p.etiquetas || "—"}
                              </td>
                              <td className="py-2 px-1.5 border-r border-slate-100 text-slate-600 text-[10px] max-w-[100px] truncate">
                                {p.observacion || "—"}
                              </td>
                              <td className="py-2 px-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditPort(p)}
                                  className="p-1 text-sky-600 hover:text-sky-800 hover:bg-sky-100 rounded-none transition-colors"
                                  title={`Editar puerto OUT ${p.puerto_no}`}
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
      </WindowShell>

      {/* SUBMODAL: EDITAR PUERTO OUT (z-[565000]) */}
      {editingPort && (
        <ModalShell
          open
          onClose={() => setEditingPort(null)}
          eyebrow={`Editar puerto · OUT ${editingPort.puerto_no}`}
          title={serie || tipoNombre || "Puerto de splitter"}
          icon={<Pencil className="w-3.5 h-3.5" />}
          widthClassName="w-[400px] max-w-[95vw]"
          contentClassName={Z_CLASS.submodal}
          overlayClassName={Z_CLASS.submodalOverlay}
          closeTitle="Cerrar edición de puerto"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingPort(null)}
                className="h-7 px-3 text-xs font-bold uppercase rounded-none border-slate-400 text-slate-700"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingPort}
                onClick={handleSavePort}
                className="h-7 px-4 text-xs font-bold uppercase bg-[#0f172a] hover:bg-slate-800 text-white rounded-none"
              >
                {savingPort ? "Guardando..." : "GUARDAR"}
              </Button>
            </>
          }
        >
            <div className="p-4 flex flex-col gap-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <Label className="text-xs font-bold text-slate-700 flex-1">
                  Potencia de instalación (dBm):
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={portPotInst}
                  onChange={(e) => setPortPotInst(e.target.value)}
                  placeholder="Ej: -8.50"
                  className="w-36 h-7 text-xs rounded-none border-slate-300 font-mono text-right"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <Label className="text-xs font-bold text-slate-700 flex-1">
                  Potencia actual (dBm):
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={portPotAct}
                  onChange={(e) => setPortPotAct(e.target.value)}
                  placeholder="Ej: -10.00"
                  className="w-36 h-7 text-xs rounded-none border-slate-300 font-mono text-right"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <Label className="text-xs font-bold text-slate-700 flex-1">Bloqueado:</Label>
                <div className="w-36 flex items-center gap-2">
                  <Checkbox
                    id="chk-puerto-bloqueado"
                    checked={portBloqueado}
                    onCheckedChange={(c) => setPortBloqueado(Boolean(c))}
                    className="rounded-none border-slate-400 data-[state=checked]:bg-red-600 data-[state=checked]:border-red-600"
                  />
                  <Label htmlFor="chk-puerto-bloqueado" className="font-semibold text-slate-700 cursor-pointer">
                    {portBloqueado ? "Sí" : "No"}
                  </Label>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <Label className="text-xs font-bold text-slate-700 flex-1">Etiquetas:</Label>
                <Select
                  value={portEtiqueta || "none"}
                  onValueChange={(v) => setPortEtiqueta(v === "none" ? "" : v)}
                >
                  <SelectTrigger className="w-36 h-7 text-xs">
                    <SelectValue placeholder="(Sin etiquetas)" />
                  </SelectTrigger>
                  <SelectContent className={Z_CLASS.confirmPopover}>
                    <SelectItem value="none">(Sin etiquetas)</SelectItem>
                    {tagCatalog.map((t) => (
                      <SelectItem key={t.nombre} value={t.nombre}>
                        {t.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5 pt-1">
                <Label className="text-xs font-bold text-slate-700">Observación:</Label>
                <Textarea
                  rows={3}
                  value={portObs}
                  onChange={(e) => setPortObs(e.target.value)}
                  placeholder="Observaciones de este puerto..."
                  className="text-xs rounded-none border-slate-300 resize-y"
                />
              </div>

            </div>
        </ModalShell>
      )}

      {/* SUBMODAL: HISTORIAL DE CAMBIOS (z-[565000]) */}
      {showHistory && (
        <ModalShell
          open
          onClose={() => setShowHistory(false)}
          eyebrow="Historial de cambios"
          title={serie || tipoNombre}
          icon={<History className="w-3.5 h-3.5" />}
          widthClassName="w-[780px] max-w-[96vw]"
          contentClassName={Z_CLASS.submodal}
          overlayClassName={Z_CLASS.submodalOverlay}
          closeTitle="Cerrar historial"
          footerClassName="justify-between"
          footer={
            <>
              <span className="text-xs text-slate-500 font-medium">
                {historyItems.length} registro{historyItems.length === 1 ? "" : "s"}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowHistory(false)}
                className="h-7 px-4 text-xs font-semibold rounded-none border-slate-300"
              >
                Cerrar
              </Button>
            </>
          }
        >
            <div className="flex-1 overflow-auto bg-white min-h-[200px]">
              <table className="w-full border-collapse text-xs text-left text-slate-800">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 border-r border-slate-200 w-[15%]">Usuario</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 w-[22%]">Acción</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 w-[18%] whitespace-nowrap">
                      Cambiado en
                    </th>
                    <th className="py-2.5 px-3 border-r border-slate-200 w-[30%]">Actualización</th>
                    <th className="py-2.5 px-3 w-[15%] text-center">Visualizar solicitud</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingHistory ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 italic">
                        Cargando historial de cambios...
                      </td>
                    </tr>
                  ) : historyItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 italic">
                        No hay registros en el historial
                      </td>
                    </tr>
                  ) : (
                    historyItems.map((item, idx) => {
                      const user = item.usuario || item.user || item.autor || "Admin"
                      const acc = item.accion || item.action || item.title || "Actualización"
                      const when = item.cambiado_en || item.fecha || item.date || item.created_at || "—"
                      const upd =
                        item.actualizacion ||
                        item.detalle ||
                        item.descripcion ||
                        (typeof item.cambios === "object" ? JSON.stringify(item.cambios) : "Actualización de configuración")
                      const jsonText = JSON.stringify(item.detalles || item, null, 2)

                      return (
                        <tr key={idx} className="hover:bg-sky-50/40 transition-colors">
                          <td className="py-2.5 px-3 border-r border-slate-100 font-semibold text-slate-700">
                            <div className="flex items-center gap-1.5">
                              <span className="w-5 h-5 flex items-center justify-center rounded-none bg-sky-100 text-sky-700 text-[10px] font-bold">
                                {user.charAt(0).toUpperCase()}
                              </span>
                              <span>{user}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-100 font-medium text-slate-800">
                            {acc}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-100 text-slate-500 text-[10.5px] whitespace-nowrap font-mono">
                            <Clock className="w-3 h-3 inline mr-1 opacity-70" />
                            {when}
                          </td>
                          <td className="py-2.5 px-3 border-r border-slate-100 text-slate-600 font-mono text-[10.5px] break-words">
                            {upd}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => setSelectedHistoryDetail(jsonText)}
                              className="px-2 py-1 text-[10px] font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-none transition-colors"
                            >
                              Visualizar solicitud
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
        </ModalShell>
      )}

      {/* SUBMODAL: DETALLE JSON DE SOLICITUD (z-[565000]) */}
      {selectedHistoryDetail && (
        <ModalShell
          open
          onClose={() => setSelectedHistoryDetail(null)}
          eyebrow="Historial de cambios"
          title="Detalle completo de la solicitud"
          icon={<FileCode className="w-3.5 h-3.5" />}
          widthClassName="w-[520px] max-w-[95vw]"
          contentClassName={Z_CLASS.submodal}
          overlayClassName={Z_CLASS.submodalOverlay}
          closeTitle="Cerrar detalle"
          footer={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedHistoryDetail(null)}
              className="h-7 px-4 text-xs font-semibold rounded-none border-slate-300"
            >
              Cerrar
            </Button>
          }
        >
            <div className="p-3.5 bg-slate-100 max-h-[60vh] overflow-auto">
              <pre className="p-3 bg-white border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap break-all rounded-none">
                {selectedHistoryDetail}
              </pre>
            </div>
        </ModalShell>
      )}
    </>
  )
}
