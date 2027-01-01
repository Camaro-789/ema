import React, { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useDialogs } from "@/lib/ui/useDialogs"
import { costosApi } from "@/lib/costos/api"
import type { InsumoCategoriaDto, MonedaTasaDto } from "@/lib/costos/types"
import { IconAdd, IconDelete, IconRefresh } from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

export interface TasasCategoriasTabProps {
  tasas: MonedaTasaDto[]
  categorias: InsumoCategoriaDto[]
  canWrite: boolean
  onRefresh: () => Promise<void>
}

export const TasasCategoriasTab: React.FC<TasasCategoriasTabProps> = ({
  tasas,
  categorias,
  canWrite,
  onRefresh,
}) => {
  const { askConfirm } = useDialogs()
  const [ori, setOri] = useState("USD")
  const [dst, setDst] = useState("VES")
  const [tasaVal, setTasaVal] = useState("45")
  const [catCod, setCatCod] = useState("")
  const [catNom, setCatNom] = useState("")
  const [busy, setBusy] = useState(false)

  const handleSeed = async () => {
    setBusy(true)
    try {
      const res = await costosApi.seedMvp()
      showToast(
        `Catálogo MVP: +${res.categorias_creadas} cat., +${res.insumos_creados} ins., +${res.reglas_creadas} reglas`,
        "success"
      )
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    } finally {
      setBusy(false)
    }
  }

  const addTasa = async () => {
    const val = Number(tasaVal)
    if (!Number.isFinite(val) || val <= 0) {
      showToast("La tasa debe ser mayor que 0", "error")
      return
    }
    try {
      await costosApi.createTasa({ moneda_origen: ori, moneda_destino: dst, tasa: val, fuente: "manual" })
      showToast("Tasa registrada", "success")
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const delTasa = async (id: number) => {
    const ok = await askConfirm({ title: "Eliminar tasa", message: "¿Deseas eliminar esta tasa de cambio?", danger: true })
    if (!ok) return
    try {
      await costosApi.deleteTasa(id)
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const addCat = async () => {
    if (!catCod.trim() || !catNom.trim()) return
    try {
      await costosApi.createCategoria({ codigo: catCod, nombre: catNom, orden: categorias.length + 1 })
      setCatCod("")
      setCatNom("")
      showToast("Categoría creada", "success")
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const delCat = async (id: number) => {
    const ok = await askConfirm({ title: "Eliminar categoría", message: "¿Deseas eliminar esta categoría?", danger: true })
    if (!ok) return
    try {
      await costosApi.deleteCategoria(id)
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div className="flex items-center justify-between border border-sky-200 bg-sky-50 px-3 py-2">
          <div className="text-xs text-slate-700">
            Carga categorías, tasas USD/VES/COP, insumos (incluyendo carrete 1000m y mano de obra) y reglas MVP.
          </div>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleSeed()} className="gap-1.5 shrink-0">
            <IconRefresh className="h-3.5 w-3.5" />
            Cargar catálogo MVP
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <section className="border border-slate-200 bg-white p-3 flex flex-col gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">Monedas y tasas</h3>
          {canWrite && (
            <div className="grid grid-cols-4 gap-1.5 items-end">
              <div>
                <Label className="text-[10px]">Origen</Label>
                <Input value={ori} onChange={(e) => setOri(e.target.value.toUpperCase())} className="h-7 text-xs" />
              </div>
              <div>
                <Label className="text-[10px]">Destino</Label>
                <Input value={dst} onChange={(e) => setDst(e.target.value.toUpperCase())} className="h-7 text-xs" />
              </div>
              <div>
                <Label className="text-[10px]">Tasa</Label>
                <Input type="number" step="0.0001" value={tasaVal} onChange={(e) => setTasaVal(e.target.value)} className="h-7 text-xs font-mono" />
              </div>
              <Button type="button" size="sm" onClick={() => void addTasa()} className="h-7 gap-1 text-xs">
                <IconAdd className="h-3 w-3" /> Añadir
              </Button>
            </div>
          )}
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200">
            {tasas.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">Sin tasas registradas.</div>
            ) : (
              tasas.map((t) => (
                <div key={t.id} className="flex items-center justify-between px-2.5 py-1.5 text-xs">
                  <span className="font-mono font-semibold text-slate-800">
                    1 {t.moneda_origen} = {t.tasa} {t.moneda_destino}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">{t.fuente}</Badge>
                    {canWrite && (
                      <Button type="button" variant="ghost" size="iconSm" onClick={() => void delTasa(t.id)} aria-label="Eliminar tasa">
                        <IconDelete className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="border border-slate-200 bg-white p-3 flex flex-col gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">Categorías de insumo</h3>
          {canWrite && (
            <div className="grid grid-cols-3 gap-1.5 items-end">
              <div>
                <Label className="text-[10px]">Código</Label>
                <Input value={catCod} onChange={(e) => setCatCod(e.target.value)} placeholder="herrajes" className="h-7 text-xs" />
              </div>
              <div>
                <Label className="text-[10px]">Nombre</Label>
                <Input value={catNom} onChange={(e) => setCatNom(e.target.value)} placeholder="Herrajes" className="h-7 text-xs" />
              </div>
              <Button type="button" size="sm" onClick={() => void addCat()} className="h-7 gap-1 text-xs">
                <IconAdd className="h-3 w-3" /> Crear
              </Button>
            </div>
          )}
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200">
            {categorias.length === 0 ? (
              <div className="p-3 text-xs text-slate-500">Sin categorías registradas.</div>
            ) : (
              categorias.map((c) => (
                <div key={c.id} className="flex items-center justify-between px-2.5 py-1.5 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800">{c.nombre}</span>
                    <span className="ml-2 font-mono text-[10px] text-slate-500">{c.codigo}</span>
                  </div>
                  {canWrite && (
                    <Button type="button" variant="ghost" size="iconSm" onClick={() => void delCat(c.id)} aria-label="Eliminar categoría">
                      <IconDelete className="h-3.5 w-3.5 text-red-600" />
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
