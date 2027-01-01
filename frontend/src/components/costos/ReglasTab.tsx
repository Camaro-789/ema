import React, { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDialogs } from "@/lib/ui/useDialogs"
import { costosApi } from "@/lib/costos/api"
import type { InsumoDto, ReglaConsumoDto } from "@/lib/costos/types"
import { IconAdd, IconDelete } from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

const OBJETIVO_CATEGORIAS = [
  "poste", "cajanap", "manga", "cables", "ducto", "armario", "splitter", "fusion", "odf", "olt", "switches", "luminaria",
]

export interface ReglasTabProps {
  reglas: ReglaConsumoDto[]
  insumos: InsumoDto[]
  canWrite: boolean
  onRefresh: () => Promise<void>
}

export const ReglasTab: React.FC<ReglasTabProps> = ({
  reglas,
  insumos,
  canWrite,
  onRefresh,
}) => {
  const { askConfirm } = useDialogs()
  const [form, setForm] = useState({
    nombre: "",
    objetivo_categoria: "poste",
    objetivo_tipo_id: "",
    insumo_id: "",
    base_calculo: "por_unidad",
    cantidad_por_base: "1",
    etiqueta_aplicacion: "",
    merma_pct: "0",
    aplica_estado: "todos",
  })

  const crear = async () => {
    if (!form.nombre.trim() || !form.insumo_id) {
      showToast("Nombre e insumo son obligatorios", "error")
      return
    }
    try {
      await costosApi.createRegla({
        nombre: form.nombre,
        objetivo_categoria: form.objetivo_categoria,
        objetivo_tipo_id: form.objetivo_tipo_id.trim() ? Number(form.objetivo_tipo_id) : null,
        insumo_id: Number(form.insumo_id),
        base_calculo: form.base_calculo,
        cantidad_por_base: Number(form.cantidad_por_base) || 1,
        etiqueta_aplicacion: form.etiqueta_aplicacion,
        merma_pct: Number(form.merma_pct) || 0,
        aplica_estado: form.aplica_estado,
      })
      setForm((p) => ({ ...p, nombre: "", etiqueta_aplicacion: "", objetivo_tipo_id: "" }))
      showToast("Regla creada", "success")
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const eliminar = async (r: ReglaConsumoDto) => {
    const ok = await askConfirm({ title: "Eliminar regla", message: `¿Eliminar regla "${r.nombre}"?`, danger: true })
    if (!ok) return
    try {
      await costosApi.deleteRegla(r.id)
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div className="border border-slate-200 bg-slate-50 p-2.5 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <div className="sm:col-span-2">
            <Label className="text-[10px]">Nombre de regla</Label>
            <Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} placeholder="Flejes por poste (lado A + B)" className="h-7 text-xs" />
          </div>
          <div>
            <Label className="text-[10px]">Categoría obj.</Label>
            <Select value={form.objetivo_categoria} onValueChange={(v) => setForm((p) => ({ ...p, objetivo_categoria: v }))}>
              <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {OBJETIVO_CATEGORIAS.map((cat) => (
                  <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px]">ID Subtipo (opc.)</Label>
            <Input value={form.objetivo_tipo_id} onChange={(e) => setForm((p) => ({ ...p, objetivo_tipo_id: e.target.value }))} placeholder="Prioridad > cat." className="h-7 text-xs font-mono" />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[10px]">Insumo</Label>
            <Select value={form.insumo_id || "__none"} onValueChange={(v) => setForm((p) => ({ ...p, insumo_id: v === "__none" ? "" : v }))}>
              <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Seleccionar insumo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">Seleccionar...</SelectItem>
                {insumos.map((i) => (
                  <SelectItem key={i.id} value={String(i.id)}>{i.sku} · {i.nombre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px]">Base cálculo</Label>
            <Select value={form.base_calculo} onValueChange={(v) => setForm((p) => ({ ...p, base_calculo: v }))}>
              <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="por_unidad">Por unidad</SelectItem>
                <SelectItem value="por_metro_cable">Por metro recortado</SelectItem>
                <SelectItem value="por_puerto">Por puerto</SelectItem>
                <SelectItem value="por_fusion">Por fusión</SelectItem>
                <SelectItem value="fijo_zona">Fijo por zona</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px]">Cantidad</Label>
            <Input type="number" step="0.01" value={form.cantidad_por_base} onChange={(e) => setForm((p) => ({ ...p, cantidad_por_base: e.target.value }))} className="h-7 text-xs font-mono" />
          </div>
          <div>
            <Label className="text-[10px]">Merma %</Label>
            <Input type="number" step="0.1" value={form.merma_pct} onChange={(e) => setForm((p) => ({ ...p, merma_pct: e.target.value }))} className="h-7 text-xs font-mono" />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[10px]">Aplicación</Label>
            <Input value={form.etiqueta_aplicacion} onChange={(e) => setForm((p) => ({ ...p, etiqueta_aplicacion: e.target.value }))} placeholder="1 lado A + 1 lado B" className="h-7 text-xs" />
          </div>
          <Button type="button" size="sm" onClick={() => void crear()} className="h-7 gap-1 text-xs">
            <IconAdd className="h-3.5 w-3.5" /> Crear
          </Button>
        </div>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto max-h-[340px]">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-[#09192d] text-white">
            <tr>
              <th className="px-2 py-1.5 font-semibold">Regla</th>
              <th className="px-2 py-1.5 font-semibold">Objetivo / Prioridad</th>
              <th className="px-2 py-1.5 font-semibold">Insumo</th>
              <th className="px-2 py-1.5 font-semibold">Base</th>
              <th className="px-2 py-1.5 font-semibold text-right">Cant.</th>
              <th className="px-2 py-1.5 font-semibold text-right">Merma</th>
              <th className="px-2 py-1.5 font-semibold text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {reglas.length === 0 ? (
              <tr><td colSpan={7} className="p-4 text-center text-slate-500">Sin reglas registradas.</td></tr>
            ) : (
              reglas.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-2 py-1.5">
                    <div className="font-semibold text-slate-900">{r.nombre}</div>
                    {r.etiqueta_aplicacion && <div className="text-[10px] text-slate-500">{r.etiqueta_aplicacion}</div>}
                  </td>
                  <td className="px-2 py-1.5">
                    <Badge variant={r.objetivo_tipo_id != null ? "default" : "secondary"} className="text-[10px]">
                      {r.objetivo_categoria}
                      {r.objetivo_tipo_id != null ? ` · subtipo #${r.objetivo_tipo_id}` : " · general"}
                    </Badge>
                  </td>
                  <td className="px-2 py-1.5 font-mono text-[11px]">{r.insumo_sku} · {r.insumo_nombre}</td>
                  <td className="px-2 py-1.5 text-[11px] text-slate-600">{r.base_calculo}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{r.cantidad_por_base}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{r.merma_pct}%</td>
                  <td className="px-2 py-1.5 text-right">
                    {canWrite && (
                      <Button type="button" variant="ghost" size="iconSm" onClick={() => void eliminar(r)} title="Eliminar regla">
                        <IconDelete className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
