import React, { useState, useEffect, useCallback } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { api, type FtthTipoItem } from "@/lib/api"
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  Loader2,
  X,
} from "lucide-react"

export interface FieldDef {
  key: string
  label: string
  type: "text" | "number" | "select"
  options?: { value: string; label: string }[]
  placeholder?: string
  defaultValue?: string | number
}

export interface CategoryDef {
  id: string
  label: string
  icon: string
  defaultColor: string
  fields: FieldDef[]
  summaryCols: { key: string; label: string }[]
}

export const FTTH_CATEGORIAS: CategoryDef[] = [
  {
    id: "poste",
    label: "Poste",
    icon: "assets/icons/poste.svg",
    defaultColor: "#8b4513",
    fields: [
      {
        key: "material",
        label: "Material",
        type: "select",
        defaultValue: "Concreto",
        options: [
          { value: "Concreto", label: "Concreto" },
          { value: "Metal", label: "Metal / Hierro" },
          { value: "Madera", label: "Madera" },
          { value: "Fibra", label: "Fibra de Vidrio" },
        ],
      },
      { key: "altura_m", label: "Altura (m)", type: "number", defaultValue: 9, placeholder: "9" },
      { key: "tipo_poste", label: "Tipo / Perfil", type: "text", defaultValue: "Circular", placeholder: "Circular, Tipo H..." },
    ],
    summaryCols: [
      { key: "material", label: "Material" },
      { key: "altura_m", label: "Altura (m)" },
      { key: "tipo_poste", label: "Perfil" },
    ],
  },
  {
    id: "cajanap",
    label: "Caja NAP",
    icon: "assets/icons/cajanap.svg",
    defaultColor: "#2563eb",
    fields: [
      { key: "puertos", label: "Puertos Abonado", type: "number", defaultValue: 16 },
      { key: "bandejas", label: "Bandejas", type: "number", defaultValue: 2 },
      { key: "fusiones", label: "Cap. Fusiones", type: "number", defaultValue: 24 },
      { key: "modelo", label: "Marca / Modelo", type: "text", placeholder: "Ej: NAP-16P IP65" },
    ],
    summaryCols: [
      { key: "puertos", label: "Puertos" },
      { key: "bandejas", label: "Bandejas" },
      { key: "fusiones", label: "Fusiones" },
    ],
  },
  {
    id: "manga",
    label: "Manga",
    icon: "assets/icons/manga.svg",
    defaultColor: "#059669",
    fields: [
      {
        key: "formato",
        label: "Formato",
        type: "select",
        defaultValue: "Domo",
        options: [
          { value: "Domo", label: "Domo (Vertical)" },
          { value: "Inline", label: "Inline (Horizontal)" },
        ],
      },
      { key: "bandejas", label: "Bandejas", type: "number", defaultValue: 4 },
      { key: "fusiones", label: "Cap. Fusiones", type: "number", defaultValue: 48 },
    ],
    summaryCols: [
      { key: "formato", label: "Formato" },
      { key: "bandejas", label: "Bandejas" },
      { key: "fusiones", label: "Fusiones" },
    ],
  },
  {
    id: "armario",
    label: "Armario",
    icon: "assets/icons/armario.svg",
    defaultColor: "#7c3aed",
    fields: [
      { key: "unidades_u", label: "Unidades Rack (U)", type: "number", defaultValue: 42 },
      { key: "modelo", label: "Marca / Modelo", type: "text", placeholder: "Ej: Rack Exterior 24U" },
    ],
    summaryCols: [
      { key: "unidades_u", label: "Rack (U)" },
      { key: "modelo", label: "Modelo" },
    ],
  },
  {
    id: "cables",
    label: "Cable",
    icon: "assets/icons/cables.svg",
    defaultColor: "#0284c7",
    fields: [
      {
        key: "estructura",
        label: "Estructura",
        type: "select",
        defaultValue: "con_buffer",
        options: [
          { value: "con_buffer", label: "Con Buffer (Loose Tubes)" },
          { value: "drop", label: "Drop Plano (Sin Buffer)" },
        ],
      },
      {
        key: "perfil",
        label: "Perfil de Fibra",
        type: "select",
        defaultValue: "eia598a",
        options: [
          { value: "eia598a", label: "EIA/TIA-598-A (12/tubo)" },
          { value: "abnt", label: "ABNT NBR (24/tubo)" },
          { value: "custom", label: "Personalizado (24/tubo)" },
        ],
      },
      { key: "looses", label: "Tubos (Looses)", type: "number", defaultValue: 2 },
      { key: "fibras", label: "Total Fibras", type: "number", defaultValue: 24 },
      { key: "atenuacion", label: "Atenuación (dB/km)", type: "number", defaultValue: 0.35 },
      { key: "marca", label: "Marca / Modelo", type: "text", placeholder: "Ej: Prysmian ADSS-24" },
    ],
    summaryCols: [
      { key: "estructura", label: "Estructura" },
      { key: "looses", label: "Tubos" },
      { key: "fibras", label: "Fibras" },
      { key: "atenuacion", label: "dB/km" },
    ],
  },
  {
    id: "ducto",
    label: "Ducto",
    icon: "assets/icons/ducto.svg",
    defaultColor: "#475569",
    fields: [
      { key: "material", label: "Material", type: "text", defaultValue: "HDPE", placeholder: "HDPE / PVC" },
      { key: "diametro", label: "Diámetro", type: "text", defaultValue: "4 pulgadas" },
      { key: "vias", label: "Vías / Subductos", type: "number", defaultValue: 3 },
    ],
    summaryCols: [
      { key: "material", label: "Material" },
      { key: "diametro", label: "Diámetro" },
      { key: "vias", label: "Vías" },
    ],
  },
  {
    id: "luminaria",
    label: "Luminaria",
    icon: "assets/icons/luminaria.svg",
    defaultColor: "#eab308",
    fields: [
      { key: "tecnologia", label: "Tecnología", type: "text", defaultValue: "LED" },
      { key: "potencia_w", label: "Potencia (W)", type: "number", defaultValue: 100 },
    ],
    summaryCols: [
      { key: "tecnologia", label: "Tecnología" },
      { key: "potencia_w", label: "Potencia (W)" },
    ],
  },
  {
    id: "odf",
    label: "ODF",
    icon: "assets/icons/odf.svg",
    defaultColor: "#0ea5e9",
    fields: [
      { key: "bandejas", label: "Bandejas", type: "number", defaultValue: 2 },
      { key: "puertos_bandeja", label: "Puertos / Bandeja", type: "number", defaultValue: 12 },
      { key: "tamano", label: "Tamaño (U)", type: "number", defaultValue: 1 },
    ],
    summaryCols: [
      { key: "bandejas", label: "Bandejas" },
      { key: "puertos_bandeja", label: "P/Bandeja" },
      { key: "puertos", label: "Total Puertos" },
    ],
  },
  {
    id: "olt",
    label: "OLT",
    icon: "assets/icons/olt.svg",
    defaultColor: "#14b8a6",
    fields: [
      {
        key: "formato",
        label: "Chasis",
        type: "select",
        defaultValue: "compacto",
        options: [
          { value: "compacto", label: "Compacto (1U / 2U)" },
          { value: "modular", label: "Modular (Slots)" },
        ],
      },
      { key: "puertos", label: "Puertos PON", type: "number", defaultValue: 16 },
      { key: "potencia_tx", label: "Potencia TX (dBm)", type: "number", defaultValue: 5 },
      { key: "modelo", label: "Marca / Modelo", type: "text", placeholder: "Ej: Huawei MA5800 / ZTE C320" },
    ],
    summaryCols: [
      { key: "formato", label: "Chasis" },
      { key: "puertos", label: "Puertos PON" },
      { key: "potencia_tx", label: "TX (dBm)" },
    ],
  },
  {
    id: "switches",
    label: "Switch",
    icon: "assets/icons/switches.svg",
    defaultColor: "#3b82f6",
    fields: [
      { key: "puertos", label: "Puertos Totales", type: "number", defaultValue: 24 },
      { key: "modelo", label: "Marca / Modelo", type: "text", placeholder: "Ej: MikroTik CRS326" },
    ],
    summaryCols: [
      { key: "puertos", label: "Puertos" },
      { key: "modelo", label: "Modelo" },
    ],
  },
  {
    id: "splitter",
    label: "Splitter",
    icon: "assets/icons/splitter.svg",
    defaultColor: "#f59e0b",
    fields: [
      {
        key: "division",
        label: "División (Salidas)",
        type: "select",
        defaultValue: "1x8",
        options: [
          { value: "1x2", label: "1x2 (3.7 dB)" },
          { value: "1x4", label: "1x4 (7.2 dB)" },
          { value: "1x8", label: "1x8 (10.5 dB)" },
          { value: "1x16", label: "1x16 (13.8 dB)" },
          { value: "1x32", label: "1x32 (17.1 dB)" },
          { value: "1x64", label: "1x64 (20.5 dB)" },
        ],
      },
      {
        key: "clase",
        label: "Clase / Función",
        type: "select",
        defaultValue: "AF",
        options: [
          { value: "AF", label: "AF — Alimentación / Derivación" },
          { value: "AC", label: "AC — Atención al Cliente (NAP)" },
        ],
      },
      { key: "atenuacion", label: "Atenuación (dB)", type: "number", defaultValue: 10.5 },
    ],
    summaryCols: [
      { key: "division", label: "División" },
      { key: "clase", label: "Clase" },
      { key: "atenuacion", label: "Pérdida (dB)" },
    ],
  },
  {
    id: "fusion",
    label: "Fusión",
    icon: "assets/icons/fusion.svg",
    defaultColor: "#ef4444",
    fields: [
      { key: "atenuacion", label: "Pérdida Típica (dB)", type: "number", defaultValue: 0.05 },
      { key: "tipo", label: "Tipo", type: "text", defaultValue: "Térmica" },
    ],
    summaryCols: [
      { key: "tipo", label: "Tipo" },
      { key: "atenuacion", label: "Pérdida (dB)" },
    ],
  },
  {
    id: "cliente",
    label: "Cliente",
    icon: "assets/icons/cliente.svg",
    defaultColor: "#10b981",
    fields: [
      {
        key: "plan",
        label: "Plan de Servicio",
        type: "select",
        defaultValue: "Plan 100 Mbps",
        options: [
          { value: "Plan 50 Mbps", label: "Plan Básico (50 Mbps)" },
          { value: "Plan 100 Mbps", label: "Plan Estándar (100 Mbps)" },
          { value: "Plan 300 Mbps", label: "Plan Avanzado (300 Mbps)" },
          { value: "Plan 1 Gbps", label: "Plan Corporativo (1 Gbps)" },
        ],
      },
      {
        key: "tipo_acometida",
        label: "Tipo Acometida",
        type: "select",
        defaultValue: "Drop 1 Hilo",
        options: [
          { value: "Drop 1 Hilo", label: "Drop Plano 1 Hilo G.657A2" },
          { value: "Drop 2 Hilos", label: "Drop Redondo 2 Hilos" },
          { value: "Drop 4 Hilos", label: "Drop 4 Hilos (Empresarial)" },
        ],
      },
      { key: "modelo_onu", label: "Modelo ONU / ONT", type: "text", defaultValue: "Huawei EG8145V5", placeholder: "Ej: ZTE F660, Huawei EG8145V5..." },
      {
        key: "conector",
        label: "Conector Drop",
        type: "select",
        defaultValue: "SC/APC",
        options: [
          { value: "SC/APC", label: "SC/APC (Verde)" },
          { value: "SC/UPC", label: "SC/UPC (Azul)" },
        ],
      },
    ],
    summaryCols: [
      { key: "plan", label: "Plan" },
      { key: "tipo_acometida", label: "Acometida" },
      { key: "modelo_onu", label: "ONU" },
    ],
  },
]

const SPLITTER_LOSS_MAP: Record<string, number> = {
  "1x2": 3.7,
  "1x4": 7.2,
  "1x8": 10.5,
  "1x16": 13.8,
  "1x32": 17.1,
  "1x64": 20.5,
}

interface TiposCatalogIslandProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialCategory: string
  projectId: number | null
  projectName: string
}

export const TiposCatalogIsland: React.FC<TiposCatalogIslandProps> = ({
  open,
  onOpenChange,
  initialCategory,
  projectId,
  projectName,
}) => {
  const pid = projectId || 1
  const [activeCat, setActiveCat] = useState(initialCategory || "poste")
  const [items, setItems] = useState<FtthTipoItem[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")

  // Estado formulario crear/editar
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [nombreId, setNombreId] = useState("")
  const [colorMapa, setColorMapa] = useState("#0284c7")
  const [observaciones, setObservaciones] = useState("")
  const [propsForm, setPropsForm] = useState<Record<string, any>>({})
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null)

  const catDef = FTTH_CATEGORIAS.find((c) => c.id === activeCat) || FTTH_CATEGORIAS[0]

  const flash = (type: "ok" | "err", msg: string) => {
    setFeedback({ type, msg })
    setTimeout(() => setFeedback(null), 4000)
  }

  useEffect(() => {
    if (initialCategory) {
      setActiveCat(initialCategory)
    }
  }, [initialCategory, open])

  const loadItems = useCallback(async () => {
    setLoading(true)
    try {
      const list = await api.getTipos(activeCat, pid)
      setItems(list)
    } catch (err) {
      flash("err", (err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [activeCat, pid])

  useEffect(() => {
    if (open) {
      setFormOpen(false)
      setEditingId(null)
      loadItems()
    }
  }, [open, activeCat, loadItems])

  const openCreate = () => {
    setEditingId(null)
    setNombreId("")
    setColorMapa(catDef.defaultColor)
    setObservaciones("")
    const defaults: Record<string, any> = {}
    catDef.fields.forEach((f) => {
      if (f.defaultValue !== undefined) defaults[f.key] = f.defaultValue
    })
    setPropsForm(defaults)
    setFormOpen(true)
  }

  const openEdit = (item: FtthTipoItem) => {
    setEditingId(item.id)
    setNombreId(item.nombre_id)
    setColorMapa(item.color_mapa || catDef.defaultColor)
    setObservaciones(item.observaciones || "")
    setPropsForm({ ...(item.propiedades || {}) })
    setFormOpen(true)
  }

  const handlePropChange = (key: string, value: any) => {
    const next = { ...propsForm, [key]: value }
    // Sugerir atenuación automática en splitters
    if (activeCat === "splitter" && key === "division" && SPLITTER_LOSS_MAP[value]) {
      next.atenuacion = SPLITTER_LOSS_MAP[value]
      next.relacion_division = value
    }
    // Si es cable drop, fijar looses=1
    if (activeCat === "cables" && key === "estructura" && value === "drop") {
      next.looses = 1
      if (![1, 2, 4, 6, 8].includes(Number(next.fibras))) {
        next.fibras = 2
      }
    }
    setPropsForm(next)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nombreId.trim()) return
    setSaving(true)
    try {
      const cleanedProps: Record<string, any> = { ...propsForm }
      catDef.fields.forEach((f) => {
        if (f.type === "number" && cleanedProps[f.key] !== undefined && cleanedProps[f.key] !== "") {
          cleanedProps[f.key] = Number(cleanedProps[f.key])
        }
      })
      if (activeCat === "splitter" && cleanedProps.division) {
        cleanedProps.relacion_division = cleanedProps.division
      }

      const payload = {
        proyecto_id: pid,
        categoria: activeCat,
        nombre_id: nombreId.trim(),
        color_mapa: colorMapa,
        observaciones: observaciones.trim() || null,
        propiedades: cleanedProps,
      }

      if (editingId) {
        await api.updateTipo(editingId, payload)
        flash("ok", `Plantilla "${nombreId.trim()}" actualizada correctamente.`)
      } else {
        await api.createTipo(payload)
        flash("ok", `Plantilla "${nombreId.trim()}" creada en ${catDef.label}.`)
      }

      setFormOpen(false)
      setEditingId(null)
      await loadItems()
      window.dispatchEvent(new CustomEvent("ftth:tipos-updated", { detail: { categoria: activeCat } }))
    } catch (err) {
      flash("err", (err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (item: FtthTipoItem) => {
    if (!confirm(`¿Eliminar la plantilla "${item.nombre_id}"?`)) return
    try {
      await api.deleteTipo(item.id)
      flash("ok", `Plantilla "${item.nombre_id}" eliminada.`)
      await loadItems()
      window.dispatchEvent(new CustomEvent("ftth:tipos-updated", { detail: { categoria: activeCat } }))
    } catch (err) {
      flash("err", (err as Error).message)
    }
  }

  const filtered = items.filter((it) =>
    it.nombre_id.toLowerCase().includes(search.toLowerCase()) ||
    JSON.stringify(it.propiedades || {}).toLowerCase().includes(search.toLowerCase())
  )

  return (
    <WindowShell
      open={open}
      onClose={() => onOpenChange(false)}
      title={`Catálogo de Tipos de Objetos — ${catDef.label}`}
      subtitle={`Plantillas técnicas del proyecto: ${projectName || `#${pid}`}`}
      feedback={feedback}
      backdrop={true}
      defaultWidth="1040px"
      defaultHeight="82vh"
      footerLeft={
        <span>
          Mostrando <strong className="text-[#141414]">{filtered.length}</strong> de{" "}
          <strong className="text-[#141414]">{items.length}</strong> plantillas en {catDef.label}
        </span>
      }
    >
      {/* Cuerpo dividido: Rail de Categorías + Tabla/Formulario */}
      <div className="flex flex-1 min-h-0 bg-white">
          {/* Columna izquierda: 12 Categorías */}
          <aside className="w-48 shrink-0 border-r border-[#e3e3e3] bg-[#fafafa] overflow-y-auto py-1">
            {FTTH_CATEGORIAS.map((cat) => {
              const active = cat.id === activeCat
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCat(cat.id)}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-left border-0 border-l-[3px] cursor-pointer transition-colors ${
                    active
                      ? "bg-[#e6f3fb] border-l-[#0085c8] text-[#0085c8]"
                      : "bg-transparent border-l-transparent text-[#334155] hover:bg-[#f1f5f9]"
                  }`}
                >
                  <img src={cat.icon} alt="" className="w-4 h-4 object-contain shrink-0" />
                  <span className="truncate">{cat.label}</span>
                </button>
              )
            })}
          </aside>

          {/* Columna derecha: Tabla y Formulario */}
          <div className="flex-1 flex flex-col min-w-0 p-4 overflow-y-auto space-y-4">
            {/* Barra de herramientas */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Buscar plantilla de ${catDef.label}...`}
                  className="w-full h-8 pl-8 pr-3 text-xs border border-[#e3e3e3] bg-white text-[#141414] focus:outline-none focus:border-[#0085c8]"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={loadItems}
                  disabled={loading}
                  className="rounded-none h-8 text-xs border-[#d4d4d8]"
                  title="Refrescar lista"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={openCreate}
                  className="rounded-none h-8 text-xs bg-[#141414] hover:bg-black text-white gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nuevo {catDef.label}</span>
                </Button>
              </div>
            </div>

            {/* Formulario dinámico (Crear / Editar) */}
            {formOpen && (
              <form
                onSubmit={handleSave}
                className="border border-[#09192d] bg-[#fafafa] p-4 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-[#e3e3e3] pb-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#09192d]">
                    {editingId ? `Editar ${catDef.label}` : `Crear Nuevo ${catDef.label}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="text-[#64748b] hover:text-[#141414] bg-transparent border-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <Label className="block mb-1">
                      Nombre / Código de Plantilla *
                    </Label>
                    <Input
                      type="text"
                      required
                      value={nombreId}
                      onChange={(e) => setNombreId(e.target.value)}
                      placeholder={`Ej: ${catDef.label.toUpperCase()}-STD-01`}
                    />
                  </div>

                  <div>
                    <Label className="block mb-1">
                      Color en Mapa
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={colorMapa}
                        onChange={(e) => setColorMapa(e.target.value)}
                        className="w-9 h-8 p-0.5 border border-[#cbd5e1] bg-white cursor-pointer"
                      />
                      <Input
                        type="text"
                        value={colorMapa}
                        onChange={(e) => setColorMapa(e.target.value)}
                        className="flex-1 font-mono"
                      />
                    </div>
                  </div>

                  {catDef.fields.map((field) => (
                    <div key={field.key}>
                      <Label className="block mb-1">
                        {field.label}
                      </Label>
                      {field.type === "select" ? (
                        <Select
                          value={String(propsForm[field.key] ?? field.defaultValue ?? field.options?.[0]?.value ?? "")}
                          onValueChange={(v) => handlePropChange(field.key, v)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={field.label} />
                          </SelectTrigger>
                          <SelectContent>
                            {field.options?.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          type={field.type}
                          step={field.type === "number" ? "any" : undefined}
                          value={propsForm[field.key] ?? ""}
                          placeholder={field.placeholder}
                          onChange={(e) => handlePropChange(field.key, e.target.value)}
                        />
                      )}
                    </div>
                  ))}

                  <div className="sm:col-span-3">
                    <Label className="block mb-1">
                      Observaciones
                    </Label>
                    <Input
                      type="text"
                      value={observaciones}
                      onChange={(e) => setObservaciones(e.target.value)}
                      placeholder="Notas técnicas opcionales..."
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#e3e3e3]">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFormOpen(false)}
                    className="rounded-none h-8 text-xs border-[#cbd5e1]"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={saving}
                    className="rounded-none h-8 text-xs bg-[#0085c8] hover:bg-[#006fa8] text-white gap-1"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editingId ? "Guardar Cambios" : "Guardar Plantilla"}</span>
                  </Button>
                </div>
              </form>
            )}

            {/* Tabla de plantillas */}
            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#64748b]">
                <Loader2 className="w-4 h-4 animate-spin text-[#0085c8]" />
                <span>Cargando plantillas de {catDef.label}...</span>
              </div>
            ) : (
              <div className="border border-[#e3e3e3] overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f8fafc] border-b border-[#e3e3e3] text-left text-[11px] uppercase tracking-wider text-[#64748b]">
                      <th className="py-2 px-3 w-12">Color</th>
                      <th className="py-2 px-3">Nombre / ID</th>
                      {catDef.summaryCols.map((col) => (
                        <th key={col.key} className="py-2 px-3">
                          {col.label}
                        </th>
                      ))}
                      <th className="py-2 px-3 w-24 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => (
                      <tr
                        key={item.id}
                        className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors"
                      >
                        <td className="py-2 px-3">
                          <span
                            className="inline-block w-5 h-4 border border-black/20 align-middle"
                            style={{ backgroundColor: item.color_mapa || catDef.defaultColor }}
                          />
                        </td>
                        <td className="py-2 px-3 font-semibold text-[#141414]">
                          {item.nombre_id}
                          <span className="ml-1.5 text-[10px] font-mono text-[#8f8f8f]">
                            #{item.id}
                          </span>
                        </td>
                        {catDef.summaryCols.map((col) => (
                          <td key={col.key} className="py-2 px-3 text-[#475569] font-mono">
                            {item.propiedades?.[col.key] ?? "—"}
                          </td>
                        ))}
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="p-1 text-[#64748b] hover:text-[#0085c8] bg-transparent border-0 cursor-pointer"
                              title="Editar plantilla"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="p-1 text-[#64748b] hover:text-red-600 bg-transparent border-0 cursor-pointer"
                              title="Eliminar plantilla"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filtered.length === 0 && (
                      <tr>
                        <td
                          colSpan={catDef.summaryCols.length + 3}
                          className="py-8 text-center text-[#64748b]"
                        >
                          No hay plantillas registradas en <strong>{catDef.label}</strong>. Pulsa{" "}
                          <strong>+ Nuevo {catDef.label}</strong> para crear una.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
    </WindowShell>
  )
}
