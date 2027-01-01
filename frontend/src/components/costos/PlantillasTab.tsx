import React, { useState } from "react"
import { DocumentoImprimible } from "@/components/costos/DocumentoImprimible"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { costosApi } from "@/lib/costos/api"
import { alternarBloque, moverBloque, normalizarPlantillaConfig } from "@/lib/costos/plantillas"
import type {
  DocumentoPlantillaDto,
  EmpresaPerfilDto,
  PlantillaConfigJson,
  TipoDocumentoPlantilla,
} from "@/lib/costos/types"
import {
  IconAdd,
  IconDown as IconArrowDown,
  IconUp as IconArrowUp,
  IconDelete,
  IconSave,
} from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"
import { useDialogs } from "@/lib/ui/useDialogs"

const TIPOS_DOC: Array<{ value: TipoDocumentoPlantilla; label: string }> = [
  { value: "cotizacion", label: "Cotización" },
  { value: "lista_materiales", label: "Lista materiales (sin precios)" },
  { value: "ficha_caja", label: "Ficha Caja NAP" },
  { value: "ficha_manga", label: "Ficha Manga" },
  { value: "ficha_armario", label: "Ficha Armario / POP" },
  { value: "informe_zona", label: "Informe de zona" },
]

export interface PlantillasTabProps {
  plantillas: DocumentoPlantillaDto[]
  empresa?: EmpresaPerfilDto | null
  canWrite: boolean
  onRefresh: () => Promise<void>
}

export const PlantillasTab: React.FC<PlantillasTabProps> = ({
  plantillas,
  empresa = null,
  canWrite,
  onRefresh,
}) => {
  const { askConfirm } = useDialogs()
  const [selectedId, setSelectedId] = useState<number | null>(plantillas[0]?.id ?? null)
  const selected = plantillas.find((p) => p.id === selectedId) ?? plantillas[0] ?? null
  const [drafts, setDrafts] = useState<Record<number, { nombre: string; predeterminada: boolean; config: PlantillaConfigJson }>>({})
  const [nuevoNombre, setNuevoNombre] = useState("")
  const [nuevoTipo, setNuevoTipo] = useState<TipoDocumentoPlantilla>("cotizacion")
  const [saving, setSaving] = useState(false)

  const currentDraft = selected
    ? drafts[selected.id] ?? {
        nombre: selected.nombre,
        predeterminada: selected.predeterminada,
        config: normalizarPlantillaConfig(selected.config_json, selected.tipo_documento),
      }
    : null

  const updateDraft = (updater: (cfg: PlantillaConfigJson) => PlantillaConfigJson) => {
    if (!selected || !currentDraft) return
    setDrafts((prev) => ({
      ...prev,
      [selected.id]: {
        ...currentDraft,
        config: updater(currentDraft.config),
      },
    }))
  }

  const updateMeta = (patch: Partial<{ nombre: string; predeterminada: boolean }>) => {
    if (!selected || !currentDraft) return
    setDrafts((prev) => ({
      ...prev,
      [selected.id]: {
        ...currentDraft,
        ...patch,
      },
    }))
  }

  const crear = async () => {
    if (!nuevoNombre.trim()) return
    try {
      const base = plantillas.find((p) => p.tipo_documento === nuevoTipo)
      const created = await costosApi.createPlantilla({
        tipo_documento: nuevoTipo,
        nombre: nuevoNombre.trim(),
        predeterminada: false,
        config_json: normalizarPlantillaConfig(base?.config_json, nuevoTipo),
      })
      setNuevoNombre("")
      setSelectedId(created.id)
      showToast("Plantilla creada", "success")
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const guardar = async () => {
    if (!selected || !currentDraft) return
    setSaving(true)
    try {
      await costosApi.updatePlantilla(selected.id, {
        tipo_documento: selected.tipo_documento,
        nombre: currentDraft.nombre.trim() || selected.nombre,
        predeterminada: currentDraft.predeterminada,
        config_json: currentDraft.config,
      })
      showToast("Plantilla guardada", "success")
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    } finally {
      setSaving(false)
    }
  }

  const eliminar = async (pl: DocumentoPlantillaDto) => {
    const ok = await askConfirm({
      title: "Eliminar plantilla",
      message: `¿Eliminar "${pl.nombre}"?`,
      danger: true,
    })
    if (!ok) return
    try {
      await costosApi.deletePlantilla(pl.id)
      if (selectedId === pl.id) setSelectedId(null)
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-slate-50 p-2">
          <Input
            value={nuevoNombre}
            onChange={(e) => setNuevoNombre(e.target.value)}
            placeholder="Nombre de nueva plantilla hoja blanca"
            className="h-7 flex-1 min-w-[180px] text-xs"
          />
          <Select value={nuevoTipo} onValueChange={(v) => setNuevoTipo(v as TipoDocumentoPlantilla)}>
            <SelectTrigger className="h-7 w-56 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TIPOS_DOC.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" onClick={() => void crear()} className="h-7 gap-1 text-xs">
            <IconAdd className="h-3.5 w-3.5" /> Nueva plantilla
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Columna izquierda: controles declarativos */}
        <div className="lg:col-span-5 flex flex-col gap-2.5">
          <div className="border border-slate-200 bg-white max-h-40 overflow-y-auto divide-y divide-slate-100">
            {plantillas.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`flex items-center justify-between px-2.5 py-1.5 text-xs cursor-pointer ${
                  selected?.id === p.id ? "bg-sky-50 text-[#0085c8] font-semibold" : "hover:bg-slate-50"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{p.nombre}</div>
                  <div className="text-[10px] font-normal text-slate-500">{p.tipo_documento}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {p.predeterminada && <Badge variant="optical" className="text-[9.5px] px-1">Defecto</Badge>}
                  {canWrite && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="iconSm"
                      onClick={(e) => {
                        e.stopPropagation()
                        void eliminar(p)
                      }}
                      aria-label="Eliminar plantilla"
                    >
                      <IconDelete className="h-3 w-3 text-red-600" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {selected && currentDraft && (
            <div className="border border-slate-200 bg-white p-2.5 flex flex-col gap-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <Label className="text-[10px]">Nombre plantilla</Label>
                  <Input
                    value={currentDraft.nombre}
                    disabled={!canWrite}
                    onChange={(e) => updateMeta({ nombre: e.target.value })}
                    className="h-7 text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <Label className="text-[10px]">Título del documento</Label>
                  <Input
                    value={currentDraft.config.encabezado.tituloDocumento}
                    disabled={!canWrite}
                    onChange={(e) =>
                      updateDraft((c) => ({
                        ...c,
                        encabezado: { ...c.encabezado, tituloDocumento: e.target.value },
                      }))
                    }
                    className="h-7 text-xs"
                  />
                </div>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <Checkbox
                    checked={currentDraft.predeterminada}
                    disabled={!canWrite}
                    onCheckedChange={(v) => updateMeta({ predeterminada: v === true })}
                  />
                  Predeterminada
                </label>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <Checkbox
                    checked={currentDraft.config.encabezado.mostrarLogo}
                    disabled={!canWrite}
                    onCheckedChange={(v) =>
                      updateDraft((c) => ({
                        ...c,
                        encabezado: { ...c.encabezado, mostrarLogo: v === true },
                      }))
                    }
                  />
                  Mostrar logo
                </label>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <Checkbox
                    checked={currentDraft.config.firmas.habilitado}
                    disabled={!canWrite}
                    onCheckedChange={(v) =>
                      updateDraft((c) => ({
                        ...c,
                        firmas: { ...c.firmas, habilitado: v === true },
                      }))
                    }
                  />
                  Bloque de firmas
                </label>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <Checkbox
                    checked={currentDraft.config.qr.habilitado}
                    disabled={!canWrite}
                    onCheckedChange={(v) =>
                      updateDraft((c) => ({
                        ...c,
                        qr: { ...c.qr, habilitado: v === true },
                      }))
                    }
                  />
                  Código QR
                </label>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Bloques ordenables
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200">
                  {currentDraft.config.bloques.map((b, idx) => (
                    <div key={b.id} className="flex items-center justify-between gap-1.5 px-2 py-1">
                      <label className="flex min-w-0 items-center gap-1.5 text-[11px]">
                        <Checkbox
                          checked={b.visible}
                          disabled={!canWrite}
                          onCheckedChange={() =>
                            updateDraft((c) => ({ ...c, bloques: alternarBloque(c.bloques, b.id) }))
                          }
                        />
                        <span className="truncate">{b.titulo}</span>
                      </label>
                      {canWrite && (
                        <div className="flex shrink-0 items-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="iconSm"
                            disabled={idx === 0}
                            onClick={() =>
                              updateDraft((c) => ({ ...c, bloques: moverBloque(c.bloques, idx, -1) }))
                            }
                            aria-label="Subir bloque"
                          >
                            <IconArrowUp className="h-3 w-3" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="iconSm"
                            disabled={idx === currentDraft.config.bloques.length - 1}
                            onClick={() =>
                              updateDraft((c) => ({ ...c, bloques: moverBloque(c.bloques, idx, 1) }))
                            }
                            aria-label="Bajar bloque"
                          >
                            <IconArrowDown className="h-3 w-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <Label className="text-[10px]">Notas / Términos</Label>
                <Textarea
                  value={currentDraft.config.notas}
                  disabled={!canWrite}
                  onChange={(e) => updateDraft((c) => ({ ...c, notas: e.target.value }))}
                  rows={2}
                  className="text-xs"
                />
              </div>

              {canWrite && (
                <Button type="button" size="sm" onClick={() => void guardar()} disabled={saving} className="gap-1.5">
                  <IconSave className="h-3.5 w-3.5" />
                  {saving ? "Guardando..." : "Guardar plantilla"}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Columna derecha: vista previa A4 en vivo */}
        <div className="lg:col-span-7 border border-slate-200 bg-slate-100 p-3 max-h-[540px] overflow-y-auto">
          {selected && currentDraft ? (
            <DocumentoImprimible
              tipoDocumento={selected.tipo_documento}
              config={currentDraft.config}
              empresa={empresa}
              folio="DEMO-001 v1"
              proyectoNombre="Proyecto de vista previa"
              areaM2={48500}
              perimetroM={910}
              moneda={empresa?.moneda_base || "USD"}
              resumenConteos={{ poste: 8, cajanap: 2, manga: 1, cables: 2 }}
              lineas={[
                {
                  insumo_id: null,
                  categoria_snapshot: "Herrajes",
                  sku_snapshot: "HER-FLEJE",
                  nombre_snapshot: "Fleje acero inoxidable (kit fijación)",
                  unidad_snapshot: "und",
                  cantidad_base: 16,
                  merma_pct: 0,
                  cantidad_final: 16,
                  precio_unitario_snapshot: 1.5,
                  moneda_origen: "USD",
                  subtotal_visualizacion: 24,
                  origen_regla_json: {},
                  es_manual: false,
                  orden: 1,
                },
              ]}
              subtotal={24}
              impuestoPct={16}
              total={27.84}
            />
          ) : (
            <div className="p-6 text-center text-xs text-slate-500">Selecciona o crea una plantilla.</div>
          )}
        </div>
      </div>
    </div>
  )
}
