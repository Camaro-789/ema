import React, { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDialogs } from "@/lib/ui/useDialogs"
import { costosApi } from "@/lib/costos/api"
import type { InsumoCategoriaDto, InsumoDto, InsumoPrecioDto } from "@/lib/costos/types"
import { IconAdd, IconDelete, IconExternalLink, IconHistory } from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

export interface InsumosTabProps {
  insumos: InsumoDto[]
  categorias: InsumoCategoriaDto[]
  canWrite: boolean
  onRefresh: () => Promise<void>
}

export const InsumosTab: React.FC<InsumosTabProps> = ({
  insumos,
  categorias,
  canWrite,
  onRefresh,
}) => {
  const { askConfirm } = useDialogs()
  const [form, setForm] = useState({
    categoria_id: "",
    sku: "",
    nombre: "",
    proveedor: "",
    foto_url: "",
    referencia_url: "",
    unidad_base: "und",
    unidad_compra: "und",
    factor_conversion: "1",
    precio_compra: "",
    moneda: "USD",
  })
  const [historial, setHistorial] = useState<{ insumo: InsumoDto; precios: InsumoPrecioDto[] } | null>(null)
  const [nuevoPrecio, setNuevoPrecio] = useState({ moneda: "USD", precio_compra: "", observaciones: "" })

  const crear = async () => {
    if (!form.sku.trim() || !form.nombre.trim()) {
      showToast("SKU y nombre son obligatorios", "error")
      return
    }
    try {
      await costosApi.createInsumo({
        categoria_id: form.categoria_id ? Number(form.categoria_id) : null,
        sku: form.sku,
        nombre: form.nombre,
        proveedor: form.proveedor,
        foto_url: form.foto_url,
        referencia_url: form.referencia_url,
        unidad_base: form.unidad_base,
        unidad_compra: form.unidad_compra,
        factor_conversion: Number(form.factor_conversion) || 1,
        precio_compra: form.precio_compra ? Number(form.precio_compra) : undefined,
        moneda: form.moneda,
      })
      setForm({
        categoria_id: form.categoria_id,
        sku: "",
        nombre: "",
        proveedor: "",
        foto_url: "",
        referencia_url: "",
        unidad_base: "und",
        unidad_compra: "und",
        factor_conversion: "1",
        precio_compra: "",
        moneda: "USD",
      })
      showToast("Insumo creado", "success")
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const eliminar = async (ins: InsumoDto) => {
    const ok = await askConfirm({ title: "Eliminar insumo", message: `¿Eliminar "${ins.nombre}" (${ins.sku})?`, danger: true })
    if (!ok) return
    try {
      await costosApi.deleteInsumo(ins.id)
      if (historial?.insumo.id === ins.id) setHistorial(null)
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const verHistorial = async (ins: InsumoDto) => {
    try {
      const precios = await costosApi.listPrecios(ins.id)
      setHistorial({ insumo: ins, precios })
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const agregarPrecio = async () => {
    if (!historial) return
    const p = Number(nuevoPrecio.precio_compra)
    if (!Number.isFinite(p) || p < 0) return
    try {
      await costosApi.addPrecio(historial.insumo.id, {
        moneda: nuevoPrecio.moneda,
        precio_compra: p,
        observaciones: nuevoPrecio.observaciones,
      })
      setNuevoPrecio({ moneda: nuevoPrecio.moneda, precio_compra: "", observaciones: "" })
      const precios = await costosApi.listPrecios(historial.insumo.id)
      setHistorial({ insumo: historial.insumo, precios })
      await onRefresh()
      showToast("Nuevo precio vigente registrado", "success")
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div className="border border-slate-200 bg-slate-50 p-2.5 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <div>
            <Label className="text-[10px]">SKU</Label>
            <Input value={form.sku} onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))} placeholder="CAB-48H" className="h-7 text-xs font-mono" />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[10px]">Nombre</Label>
            <Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} placeholder="Cable ADSS 48H" className="h-7 text-xs" />
          </div>
          <div>
            <Label className="text-[10px]">Categoría</Label>
            <Select value={form.categoria_id || "__none"} onValueChange={(v) => setForm((p) => ({ ...p, categoria_id: v === "__none" ? "" : v }))}>
              <SelectTrigger className="h-7 text-xs">
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">Sin categoría</SelectItem>
                {categorias.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.nombre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px]">U. Base</Label>
            <Input value={form.unidad_base} onChange={(e) => setForm((p) => ({ ...p, unidad_base: e.target.value }))} placeholder="m / und" className="h-7 text-xs" />
          </div>
          <div>
            <Label className="text-[10px]">U. Compra</Label>
            <Input value={form.unidad_compra} onChange={(e) => setForm((p) => ({ ...p, unidad_compra: e.target.value }))} placeholder="carrete" className="h-7 text-xs" />
          </div>
          <div>
            <Label className="text-[10px]">Factor conv.</Label>
            <Input type="number" step="0.01" value={form.factor_conversion} onChange={(e) => setForm((p) => ({ ...p, factor_conversion: e.target.value }))} className="h-7 text-xs font-mono" />
          </div>
          <div>
            <Label className="text-[10px]">Precio compra</Label>
            <Input type="number" step="0.01" value={form.precio_compra} onChange={(e) => setForm((p) => ({ ...p, precio_compra: e.target.value }))} className="h-7 text-xs font-mono" />
          </div>
          <div>
            <Label className="text-[10px]">Moneda</Label>
            <Select value={form.moneda} onValueChange={(v) => setForm((p) => ({ ...p, moneda: v }))}>
              <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="VES">VES</SelectItem>
                <SelectItem value="COP">COP</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px]">Proveedor</Label>
            <Input value={form.proveedor} onChange={(e) => setForm((p) => ({ ...p, proveedor: e.target.value }))} className="h-7 text-xs" />
          </div>
          <div>
            <Label className="text-[10px]">Foto URL</Label>
            <Input value={form.foto_url} onChange={(e) => setForm((p) => ({ ...p, foto_url: e.target.value }))} className="h-7 text-xs" />
          </div>
          <div>
            <Button type="button" size="sm" onClick={() => void crear()} className="h-7 w-full gap-1 text-xs">
              <IconAdd className="h-3.5 w-3.5" /> Crear insumo
            </Button>
          </div>
        </div>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto max-h-[340px]">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-[#09192d] text-white">
            <tr>
              <th className="px-2 py-1.5 font-semibold">SKU</th>
              <th className="px-2 py-1.5 font-semibold">Insumo</th>
              <th className="px-2 py-1.5 font-semibold">Categoría</th>
              <th className="px-2 py-1.5 font-semibold">Conversión</th>
              <th className="px-2 py-1.5 font-semibold text-right">P. Compra</th>
              <th className="px-2 py-1.5 font-semibold text-right">P. Base</th>
              <th className="px-2 py-1.5 font-semibold text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {insumos.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-slate-500">
                  Sin insumos registrados. Usa &quot;Cargar catálogo MVP&quot; en Monedas y Categorías o crea uno arriba.
                </td>
              </tr>
            ) : (
              insumos.map((ins) => (
                <tr key={ins.id} className="hover:bg-slate-50">
                  <td className="px-2 py-1.5 font-mono text-[11px] font-semibold text-slate-700">{ins.sku}</td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      {ins.foto_url && <img src={ins.foto_url} alt="" className="h-6 w-6 object-cover border border-slate-200" />}
                      <div>
                        <div className="font-semibold text-slate-900">{ins.nombre}</div>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                          {ins.proveedor && <span>{ins.proveedor}</span>}
                          {ins.referencia_url && (
                            <a href={ins.referencia_url} target="_blank" rel="noreferrer" className="text-[#0085c8] inline-flex items-center gap-0.5">
                              ref <IconExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-1.5"><Badge variant="secondary" className="text-[10px]">{ins.categoria_nombre}</Badge></td>
                  <td className="px-2 py-1.5 font-mono text-[10.5px] text-slate-600">
                    1 {ins.unidad_compra} = {ins.factor_conversion} {ins.unidad_base}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono">
                    {ins.precio_vigente ? `${ins.precio_vigente.precio_compra.toFixed(2)} ${ins.precio_vigente.moneda}` : "—"}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono font-semibold text-[#0085c8]">
                    {ins.precio_vigente ? `${ins.precio_vigente.precio_base.toFixed(4)}/${ins.unidad_base}` : "—"}
                  </td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap">
                    <Button type="button" variant="ghost" size="iconSm" onClick={() => void verHistorial(ins)} title="Histórico de precios">
                      <IconHistory className="h-3.5 w-3.5 text-slate-600" />
                    </Button>
                    {canWrite && (
                      <Button type="button" variant="ghost" size="iconSm" onClick={() => void eliminar(ins)} title="Eliminar">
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

      {historial && (
        <div className="border border-sky-200 bg-sky-50/50 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-800">
              Histórico de precios — {historial.insumo.sku} {historial.insumo.nombre}
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={() => setHistorial(null)} className="h-6 text-xs">
              Cerrar
            </Button>
          </div>
          {canWrite && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-24">
                <Label className="text-[10px]">Moneda</Label>
                <Select value={nuevoPrecio.moneda} onValueChange={(v) => setNuevoPrecio((p) => ({ ...p, moneda: v }))}>
                  <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USD">USD</SelectItem>
                    <SelectItem value="VES">VES</SelectItem>
                    <SelectItem value="COP">COP</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="w-32">
                <Label className="text-[10px]">Precio compra ({historial.insumo.unidad_compra})</Label>
                <Input type="number" step="0.01" value={nuevoPrecio.precio_compra} onChange={(e) => setNuevoPrecio((p) => ({ ...p, precio_compra: e.target.value }))} className="h-7 text-xs font-mono" />
              </div>
              <div className="flex-1 min-w-[160px]">
                <Label className="text-[10px]">Observaciones</Label>
                <Input value={nuevoPrecio.observaciones} onChange={(e) => setNuevoPrecio((p) => ({ ...p, observaciones: e.target.value }))} className="h-7 text-xs" />
              </div>
              <Button type="button" size="sm" onClick={() => void agregarPrecio()} className="h-7 text-xs">
                Registrar precio vigente
              </Button>
            </div>
          )}
          <div className="divide-y divide-slate-200 border border-slate-200 bg-white max-h-40 overflow-y-auto">
            {historial.precios.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-2.5 py-1 text-xs">
                <span className="font-mono">
                  Compra: <b>{p.precio_compra.toFixed(2)} {p.moneda}</b> · Base: <b>{p.precio_base.toFixed(4)}/{historial.insumo.unidad_base}</b>
                </span>
                <span className="text-[10px] text-slate-500">
                  {p.vigente_hasta ? `Cerrado ${p.vigente_hasta.slice(0, 10)}` : "VIGENTE"} {p.observaciones ? `· ${p.observaciones}` : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
