import { appEvents } from "@/lib/events/appEvents"
import { useDialogs } from "@/lib/ui/useDialogs"
import React, { useState, useEffect, useCallback } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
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
import {
  api,
  type FtthColorItem,
  type FtthEtiquetaItem,
} from "@/lib/api"
import {
  IconPalette as Palette,
  IconTag as Tag,
  IconLayers as Layers,
  IconUserCog as UserCog,
  IconAdd as Plus,
  IconEdit as Pencil,
  IconDelete as Trash2,
  IconCopy as Copy,
  IconSearch as Search,
  IconLoader as Loader2,
} from "@/lib/ui/icons"

export type PersTab = "colores" | "etiquetas" | "plantillas" | "perfiles"

const GRUPOS_ETIQUETAS = [
  { id: "todas", label: "Todas" },
  { id: "cables", label: "Cables" },
  { id: "splitters", label: "Splitters" },
  { id: "cajas", label: "Cajas NAP / Manga" },
  { id: "armarios", label: "Armarios" },
  { id: "olts", label: "OLTs" },
  { id: "odfs", label: "ODFs" },
  { id: "switches", label: "Switches" },
  { id: "postes", label: "Postes" },
  { id: "ductos", label: "Ductos" },
  { id: "puertos_splitter", label: "Puertos Splitter" },
  { id: "clientes", label: "Clientes" },
]

interface PersonalizacionIslandProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTab: PersTab
  projectId: number | null
  projectName: string
}

export const PersonalizacionIsland: React.FC<PersonalizacionIslandProps> = ({
  open,
  onOpenChange,
  initialTab,
  projectId,
  projectName,
}) => {
  const [activeTab, setActiveTab] = useState<PersTab>(initialTab)
  const pid = projectId || 1

  // --- Estado Colores ---
  const [colores, setColores] = useState<FtthColorItem[]>([])
  const [loadingColores, setLoadingColores] = useState(false)
  const [colorSearch, setColorSearch] = useState("")
  const [editingColorId, setEditingColorId] = useState<number | null>(null)
  const [colorName, setColorName] = useState("")
  const [colorHex, setColorHex] = useState("#0085c8")
  const [savingColor, setSavingColor] = useState(false)

  // --- Estado Etiquetas ---
  const [etiquetas, setEtiquetas] = useState<FtthEtiquetaItem[]>([])
  const [loadingEtiquetas, setLoadingEtiquetas] = useState(false)
  const [tagSearch, setTagSearch] = useState("")
  const [tagGroupFilter, setTagGroupFilter] = useState("todas")
  const [editingTagId, setEditingTagId] = useState<number | null>(null)
  const [tagName, setTagName] = useState("")
  const [tagColor, setTagColor] = useState("#0284c7")
  const [tagGrupo, setTagGrupo] = useState("cables")
  const [savingTag, setSavingTag] = useState(false)

  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null)

  const { askConfirm, dialogs } = useDialogs()

  const flash = (type: "ok" | "err", msg: string) => {
    setFeedback({ type, msg })
    setTimeout(() => setFeedback(null), 3200)
  }

  const [prevOpen, setPrevOpen] = useState(open)
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab)
  if (prevOpen !== open || prevInitialTab !== initialTab) {
    setPrevOpen(open)
    setPrevInitialTab(initialTab)
    setActiveTab(initialTab)
  }

  const loadColores = useCallback(async () => {
    setLoadingColores(true)
    try {
      const list = await api.getColores(pid)
      setColores(list)
    } catch (err) {
      flash("err", (err as Error).message)
    } finally {
      setLoadingColores(false)
    }
  }, [pid])

  const loadEtiquetas = useCallback(async () => {
    setLoadingEtiquetas(true)
    try {
      const list = await api.getEtiquetas(pid, tagGroupFilter)
      setEtiquetas(list)
    } catch (err) {
      flash("err", (err as Error).message)
    } finally {
      setLoadingEtiquetas(false)
    }
  }, [pid, tagGroupFilter])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (cancelled) return
      if (activeTab === "colores") void loadColores()
      if (activeTab === "etiquetas") void loadEtiquetas()
    })
    return () => {
      cancelled = true
    }
  }, [open, activeTab, loadColores, loadEtiquetas])

  // --- Acciones Colores ---
  const resetColorForm = () => {
    setEditingColorId(null)
    setColorName("")
    setColorHex("#0085c8")
  }

  const handleSaveColor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!colorName.trim()) return
    setSavingColor(true)
    try {
      if (editingColorId) {
        await api.updateColor(editingColorId, { nombre: colorName.trim(), hex: colorHex })
        flash("ok", `Color "${colorName.trim()}" actualizado.`)
      } else {
        await api.createColor({ nombre: colorName.trim(), hex: colorHex, proyecto_id: pid })
        flash("ok", `Color "${colorName.trim()}" creado.`)
      }
      resetColorForm()
      await loadColores()
      appEvents.emit("ftth:colores-updated")
    } catch (err) {
      flash("err", (err as Error).message)
    } finally {
      setSavingColor(false)
    }
  }

  const handleDuplicateColor = async (c: FtthColorItem) => {
    try {
      await api.createColor({ nombre: `${c.nombre} (Copia)`, hex: c.hex, proyecto_id: pid })
      flash("ok", `Color "${c.nombre}" duplicado.`)
      await loadColores()
    } catch (err) {
      flash("err", (err as Error).message)
    }
  }

  const handleDeleteColor = async (c: FtthColorItem) => {
    const ok = await askConfirm({
      title: "Eliminar color",
      message: `¿Eliminar el color "${c.nombre}"?`,
      confirmLabel: "Eliminar",
      danger: true,
    })
    if (!ok) return
    try {
      await api.deleteColor(c.id)
      flash("ok", `Color "${c.nombre}" eliminado.`)
      await loadColores()
      appEvents.emit("ftth:colores-updated")
    } catch (err) {
      flash("err", (err as Error).message)
    }
  }

  // --- Acciones Etiquetas ---
  const resetTagForm = () => {
    setEditingTagId(null)
    setTagName("")
    setTagColor("#0284c7")
    setTagGrupo(tagGroupFilter === "todas" ? "cables" : tagGroupFilter)
  }

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tagName.trim()) return
    setSavingTag(true)
    try {
      if (editingTagId) {
        await api.updateEtiqueta(editingTagId, {
          nombre: tagName.trim(),
          color: tagColor,
          grupo: tagGrupo,
        })
        flash("ok", `Etiqueta "${tagName.trim()}" actualizada.`)
      } else {
        await api.createEtiqueta({
          nombre: tagName.trim(),
          color: tagColor,
          grupo: tagGrupo,
          proyecto_id: pid,
        })
        flash("ok", `Etiqueta "${tagName.trim()}" creada.`)
      }
      resetTagForm()
      await loadEtiquetas()
      appEvents.emit("ftth:etiquetas-updated")
    } catch (err) {
      flash("err", (err as Error).message)
    } finally {
      setSavingTag(false)
    }
  }

  const handleDeleteTag = async (t: FtthEtiquetaItem) => {
    const ok = await askConfirm({
      title: "Eliminar etiqueta",
      message: `¿Eliminar la etiqueta "${t.nombre}"?`,
      confirmLabel: "Eliminar",
      danger: true,
    })
    if (!ok) return
    try {
      await api.deleteEtiqueta(t.id)
      flash("ok", `Etiqueta "${t.nombre}" eliminada.`)
      await loadEtiquetas()
      appEvents.emit("ftth:etiquetas-updated")
    } catch (err) {
      flash("err", (err as Error).message)
    }
  }

  const filteredColores = colores.filter(
    (c) =>
      c.nombre.toLowerCase().includes(colorSearch.toLowerCase()) ||
      c.hex.toLowerCase().includes(colorSearch.toLowerCase())
  )

  const filteredEtiquetas = etiquetas.filter(
    (t) =>
      t.nombre.toLowerCase().includes(tagSearch.toLowerCase()) ||
      t.grupo.toLowerCase().includes(tagSearch.toLowerCase())
  )

  return (
    <WindowShell
      open={open}
      onClose={() => onOpenChange(false)}
      title="Personalización de Red"
      subtitle={`Catálogo cromático, etiquetas corporativas y perfiles de fibra — Proyecto: ${projectName || `#${pid}`}`}
      feedback={feedback}
      backdrop={true}
      defaultWidth="920px"
      defaultHeight="82vh"
      footerLeft={<span>Sincronizado con /api/colores y /api/etiquetas</span>}
    >
      {/* Pestañas */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as PersTab)}
        className="flex-1 flex flex-col min-h-0 bg-white"
      >
          <div className="px-5 pt-3 border-b border-[#e3e3e3] bg-[#fafafa] shrink-0">
            <TabsList className="rounded-none bg-transparent p-0 h-auto gap-1">
              <TabsTrigger
                value="colores"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0085c8] data-[state=active]:bg-white data-[state=active]:text-[#09192d] px-4 py-2 text-xs font-semibold gap-1.5"
              >
                <Palette className="w-3.5 h-3.5 text-[#ec4899]" />
                <span>Colores de Cables ({colores.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="etiquetas"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0085c8] data-[state=active]:bg-white data-[state=active]:text-[#09192d] px-4 py-2 text-xs font-semibold gap-1.5"
              >
                <Tag className="w-3.5 h-3.5 text-[#0284c7]" />
                <span>Etiquetas ({etiquetas.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="plantillas"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0085c8] data-[state=active]:bg-white data-[state=active]:text-[#09192d] px-4 py-2 text-xs font-semibold gap-1.5"
              >
                <Layers className="w-3.5 h-3.5 text-[#8b5cf6]" />
                <span>Plantillas</span>
              </TabsTrigger>
              <TabsTrigger
                value="perfiles"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0085c8] data-[state=active]:bg-white data-[state=active]:text-[#09192d] px-4 py-2 text-xs font-semibold gap-1.5"
              >
                <UserCog className="w-3.5 h-3.5 text-[#10b981]" />
                <span>Perfiles de Fibra</span>
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {/* ==================== TAB COLORES ==================== */}
            <TabsContent value="colores" className="m-0 space-y-4">
              {/* Formulario crear/editar color */}
              <form
                onSubmit={handleSaveColor}
                className="p-3 bg-[#fafafa] border border-[#e3e3e3] flex flex-wrap items-end gap-3"
              >
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-[11px] font-semibold text-[#334155] mb-1">
                    {editingColorId ? "Editando Nombre del Color" : "Nuevo Color"}
                  </label>
                  <input
                    type="text"
                    required
                    value={colorName}
                    onChange={(e) => setColorName(e.target.value)}
                    placeholder="Ej: 13 Turquesa o Troncal Alta"
                    className="w-full h-8 px-2.5 text-xs border border-[#cbd5e1] bg-white text-[#141414] focus:outline-none focus:border-[#0085c8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#334155] mb-1">
                    Muestra / HEX
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={colorHex}
                      onChange={(e) => setColorHex(e.target.value)}
                      className="w-9 h-8 p-0.5 border border-[#cbd5e1] bg-white cursor-pointer"
                    />
                    <input
                      type="text"
                      value={colorHex}
                      onChange={(e) => setColorHex(e.target.value)}
                      className="w-24 h-8 px-2 text-xs font-mono border border-[#cbd5e1] bg-white text-[#141414] focus:outline-none focus:border-[#0085c8]"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {editingColorId && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={resetColorForm}
                      className="rounded-none h-8 text-xs border-[#cbd5e1]"
                    >
                      Cancelar
                    </Button>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    disabled={savingColor}
                    className="rounded-none h-8 text-xs bg-[#141414] hover:bg-black text-white gap-1"
                  >
                    {savingColor ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{editingColorId ? "Actualizar" : "Crear Color"}</span>
                  </Button>
                </div>
              </form>

              {/* Buscador */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={colorSearch}
                  onChange={(e) => setColorSearch(e.target.value)}
                  placeholder="Filtrar colores por nombre o código HEX..."
                  className="w-full h-8 pl-8 pr-3 text-xs border border-[#e3e3e3] bg-white text-[#141414] focus:outline-none focus:border-[#0085c8]"
                />
              </div>

              {/* Tabla OZMap de colores */}
              {loadingColores ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748b]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0085c8]" />
                  <span>Cargando catálogo cromático...</span>
                </div>
              ) : (
                <div className="border border-[#e3e3e3] overflow-hidden">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f8fafc] border-b border-[#e3e3e3] text-left text-[11px] uppercase tracking-wider text-[#64748b]">
                        <th className="py-2 px-3 w-16">Muestra</th>
                        <th className="py-2 px-3">Nombre</th>
                        <th className="py-2 px-3 w-32">Código HEX</th>
                        <th className="py-2 px-3 w-28 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredColores.map((c) => (
                        <tr
                          key={c.id}
                          className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors"
                        >
                          <td className="py-2 px-3">
                            <span
                              className="inline-block w-6 h-4 border border-black/20 align-middle"
                              style={{ backgroundColor: c.hex }}
                            />
                          </td>
                          <td className="py-2 px-3 font-medium text-[#141414]">{c.nombre}</td>
                          <td className="py-2 px-3 font-mono text-[#64748b]">{c.hex}</td>
                          <td className="py-2 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingColorId(c.id)
                                  setColorName(c.nombre)
                                  setColorHex(c.hex)
                                }}
                                className="p-1 text-[#64748b] hover:text-[#0085c8] bg-transparent border-0 cursor-pointer"
                                title="Editar"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateColor(c)}
                                className="p-1 text-[#64748b] hover:text-[#141414] bg-transparent border-0 cursor-pointer"
                                title="Duplicar"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteColor(c)}
                                className="p-1 text-[#64748b] hover:text-red-600 bg-transparent border-0 cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredColores.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-[#64748b]">
                            Sin coincidencias.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>

            {/* ==================== TAB ETIQUETAS ==================== */}
            <TabsContent value="etiquetas" className="m-0 space-y-4">
              {/* Formulario crear/editar etiqueta */}
              <form
                onSubmit={handleSaveTag}
                className="p-3 bg-[#fafafa] border border-[#e3e3e3] flex flex-wrap items-end gap-3"
              >
                <div className="flex-1 min-w-[170px]">
                  <Label className="block mb-1">
                    {editingTagId ? "Editando Etiqueta" : "Nueva Etiqueta"}
                  </Label>
                  <Input
                    type="text"
                    required
                    value={tagName}
                    onChange={(e) => setTagName(e.target.value)}
                    placeholder="Ej: Troncal Prioritaria"
                  />
                </div>
                <div className="w-44">
                  <Label className="block mb-1">
                    Grupo
                  </Label>
                  <Select value={tagGrupo} onValueChange={(v) => setTagGrupo(v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar grupo..." />
                    </SelectTrigger>
                    <SelectContent>
                      {GRUPOS_ETIQUETAS.filter((g) => g.id !== "todas").map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#334155] mb-1">
                    Color
                  </label>
                  <input
                    type="color"
                    value={tagColor}
                    onChange={(e) => setTagColor(e.target.value)}
                    className="w-9 h-8 p-0.5 border border-[#cbd5e1] bg-white cursor-pointer"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {editingTagId && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={resetTagForm}
                      className="rounded-none h-8 text-xs border-[#cbd5e1]"
                    >
                      Cancelar
                    </Button>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    disabled={savingTag}
                    className="rounded-none h-8 text-xs bg-[#141414] hover:bg-black text-white gap-1"
                  >
                    {savingTag ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{editingTagId ? "Actualizar" : "Crear Etiqueta"}</span>
                  </Button>
                </div>
              </form>

              {/* Filtros por grupo */}
              <div className="flex flex-wrap gap-1">
                {GRUPOS_ETIQUETAS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setTagGroupFilter(g.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
                      tagGroupFilter === g.id
                        ? "bg-[#141414] text-white border-[#141414]"
                        : "bg-white text-[#475569] border-[#e3e3e3] hover:border-[#0085c8]"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              {/* Buscador */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  placeholder="Buscar etiqueta por nombre o grupo..."
                  className="w-full h-8 pl-8 pr-3 text-xs border border-[#e3e3e3] bg-white text-[#141414] focus:outline-none focus:border-[#0085c8]"
                />
              </div>

              {/* Tabla etiquetas */}
              {loadingEtiquetas ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#64748b]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0085c8]" />
                  <span>Cargando etiquetas...</span>
                </div>
              ) : (
                <div className="border border-[#e3e3e3] overflow-hidden">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f8fafc] border-b border-[#e3e3e3] text-left text-[11px] uppercase tracking-wider text-[#64748b]">
                        <th className="py-2 px-3">Etiqueta</th>
                        <th className="py-2 px-3 w-40">Grupo</th>
                        <th className="py-2 px-3 w-24 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEtiquetas.map((t) => (
                        <tr
                          key={t.id}
                          className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors"
                        >
                          <td className="py-2 px-3">
                            <span
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold text-white"
                              style={{ backgroundColor: t.color || "#0284c7" }}
                            >
                              {t.nombre}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[#64748b] capitalize">{t.grupo}</td>
                          <td className="py-2 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTagId(t.id)
                                  setTagName(t.nombre)
                                  setTagColor(t.color || "#0284c7")
                                  setTagGrupo(t.grupo || "cables")
                                }}
                                className="p-1 text-[#64748b] hover:text-[#0085c8] bg-transparent border-0 cursor-pointer"
                                title="Editar"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTag(t)}
                                className="p-1 text-[#64748b] hover:text-red-600 bg-transparent border-0 cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredEtiquetas.length === 0 && (
                        <tr>
                          <td colSpan={3} className="py-6 text-center text-[#64748b]">
                            No se encontraron etiquetas.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>

            {/* ==================== TAB PLANTILLAS ==================== */}
            <TabsContent value="plantillas" className="m-0">
              <div className="p-6 border border-[#e3e3e3] bg-[#fafafa] space-y-2 text-xs">
                <h3 className="font-bold text-[#141414] text-sm">Plantillas Visuales de Red</h3>
                <p className="text-[#64748b]">
                  Las plantillas de hardware (Postes, Cajas NAP, Mangas, Armarios, Cables, Splitters, ODFs, OLTs y Switches) se gestionan desde el menú <strong>Tipos de Objetos</strong> en el rail lateral izquierdo.
                </p>
              </div>
            </TabsContent>

            {/* ==================== TAB PERFILES ==================== */}
            <TabsContent value="perfiles" className="m-0">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-4 border border-[#e3e3e3] bg-[#fafafa]">
                  <div className="font-bold text-[#141414] mb-1">EIA / TIA-598-A (Por defecto)</div>
                  <p className="text-[#64748b]">Estándar internacional de 12 fibras por tubo holgado (Azul a Aguamarina).</p>
                </div>
                <div className="p-4 border border-[#e3e3e3] bg-[#fafafa]">
                  <div className="font-bold text-[#141414] mb-1">ABNT NBR</div>
                  <p className="text-[#64748b]">Perfil sudamericano compatible con buffers de hasta 24 hilos.</p>
                </div>
                <div className="p-4 border border-[#e3e3e3] bg-[#fafafa]">
                  <div className="font-bold text-[#141414] mb-1">Custom / Personalizado</div>
                  <p className="text-[#64748b]">Permite hasta 24 fibras por buffer con colores definidos en la pestaña Colores.</p>
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>
        {dialogs}
    </WindowShell>
  )
}
