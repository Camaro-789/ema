import React, { useCallback, useEffect, useMemo, useState } from "react"
import { DocumentoImprimible } from "@/components/costos/DocumentoImprimible"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { WindowShell } from "@/components/ui/window-shell"
import { useCanWrite } from "@/islands/useCanWrite"
import { authSession } from "@/lib/auth/session"
import { costosApi } from "@/lib/costos/api"
import { normalizarPlantillaConfig } from "@/lib/costos/plantillas"
import { imprimirHojaReact } from "@/lib/costos/printSheet"
import type {
  BomCalculoDto,
  CotizacionDto,
  CotizacionLineaDto,
  CotizacionOpenPayload,
  DocumentoPlantillaDto,
  EmpresaPerfilDto,
} from "@/lib/costos/types"
import { formatearArea, formatearDistancia } from "@/lib/informe/geo"
import {
  IconAdd,
  IconCalculator,
  IconDelete,
  IconFileSpreadsheet,
  IconPrint,
  IconRefresh,
  IconSave,
} from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

export interface CotizacionModalIslandProps {
  payload: CotizacionOpenPayload
  onClose: () => void
}

export const CotizacionModalIsland: React.FC<CotizacionModalIslandProps> = ({
  payload,
  onClose,
}) => {
  const canWrite = useCanWrite()
  const [alcance, setAlcance] = useState<"todo" | "solo_pendientes">("todo")
  const [mermaGlobal, setMermaGlobal] = useState("5")
  const [moneda, setMoneda] = useState("USD")
  const [tasaOverride, setTasaOverride] = useState("")
  const [impuestoPct, setImpuestoPct] = useState("16")
  const [titulo, setTitulo] = useState(
    `Cotización ${payload.proyectoNombre || `Proyecto #${payload.proyectoId ?? ""}`}`
  )
  const [notas, setNotas] = useState("")
  const [calculando, setCalculando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [calculo, setCalculo] = useState<BomCalculoDto | null>(null)
  const [lineas, setLineas] = useState<CotizacionLineaDto[]>([])
  const [savedList, setSavedList] = useState<CotizacionDto[]>([])
  const [cotizacionActiva, setCotizacionActiva] = useState<CotizacionDto | null>(null)
  const [plantillas, setPlantillas] = useState<DocumentoPlantillaDto[]>([])
  const [plantillaId, setPlantillaId] = useState<number | null>(null)
  const [empresa, setEmpresa] = useState<EmpresaPerfilDto | null>(null)
  const [manual, setManual] = useState({
    categoria: "Adicional",
    nombre: "",
    unidad: "und",
    cantidad: "1",
    precio: "0",
  })

  const calcular = useCallback(async () => {
    if (!payload.proyectoId || !payload.poligono) return
    setCalculando(true)
    try {
      const res = await costosApi.calcularBom({
        proyecto_id: payload.proyectoId,
        poligono_geojson: payload.poligono,
        alcance,
        merma_global_pct: Number(mermaGlobal) || 0,
        moneda,
        tasa_override: tasaOverride.trim() ? Number(tasaOverride) : null,
        impuesto_pct: Number(impuestoPct) || 0,
      })
      setCalculo(res)
      setLineas(res.lineas)
      setCotizacionActiva(null)
    } catch (err) {
      showToast((err as Error).message, "error")
    } finally {
      setCalculando(false)
    }
  }, [payload.proyectoId, payload.poligono, alcance, mermaGlobal, moneda, tasaOverride, impuestoPct])

  useEffect(() => {
    if (!payload.proyectoId || !payload.poligono) return
    let cancelled = false
    const init = async () => {
      try {
        const [emp, pls, cots, bom] = await Promise.all([
          costosApi.getEmpresa(),
          costosApi.listPlantillas("cotizacion"),
          costosApi.listCotizaciones(payload.proyectoId),
          costosApi.calcularBom({
            proyecto_id: payload.proyectoId as number,
            poligono_geojson: payload.poligono as { type: "Polygon"; coordinates: number[][][] },
            alcance: "todo",
            merma_global_pct: 5,
            moneda: "USD",
            impuesto_pct: 16,
          }),
        ])
        if (cancelled) return
        setEmpresa(emp)
        setPlantillas(pls)
        const def = pls.find((p) => p.predeterminada) ?? pls[0] ?? null
        setPlantillaId(def ? def.id : null)
        setSavedList(cots)
        setCalculo(bom)
        setLineas(bom.lineas)
      } catch (err) {
        if (!cancelled) showToast((err as Error).message, "error")
      }
    }
    void init()
    return () => {
      cancelled = true
    }
  }, [payload.proyectoId, payload.poligono])

  const totales = useMemo(() => {
    const subtotal = lineas.reduce((acc, l) => acc + Number(l.subtotal_visualizacion || 0), 0)
    const imp = Number(impuestoPct) || 0
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      impuesto: Math.round(subtotal * (imp / 100) * 100) / 100,
      total: Math.round(subtotal * (1 + imp / 100) * 100) / 100,
    }
  }, [lineas, impuestoPct])

  const updateCantidad = (idx: number, raw: string) => {
    const qty = Math.max(0, Number(raw) || 0)
    setLineas((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l
        const cantFinal = Math.round(qty * (1 + Number(l.merma_pct || 0) / 100) * 100) / 100
        return {
          ...l,
          cantidad_base: qty,
          cantidad_final: cantFinal,
          subtotal_visualizacion: Math.round(cantFinal * l.precio_unitario_snapshot * 100) / 100,
        }
      })
    )
    setCotizacionActiva(null)
  }

  const addManualLine = () => {
    if (!manual.nombre.trim()) return
    const qty = Math.max(0, Number(manual.cantidad) || 0)
    const price = Math.max(0, Number(manual.precio) || 0)
    const sub = Math.round(qty * price * 100) / 100
    setLineas((prev) => [
      ...prev,
      {
        insumo_id: null,
        categoria_snapshot: manual.categoria.trim() || "Adicional",
        sku_snapshot: "MANUAL",
        nombre_snapshot: manual.nombre.trim(),
        unidad_snapshot: manual.unidad.trim() || "und",
        cantidad_base: qty,
        merma_pct: 0,
        cantidad_final: qty,
        precio_unitario_snapshot: price,
        moneda_origen: moneda,
        subtotal_visualizacion: sub,
        origen_regla_json: { prioridad: "manual" },
        es_manual: true,
        orden: prev.length + 1,
      },
    ])
    setManual((p) => ({ ...p, nombre: "", cantidad: "1", precio: "0" }))
    setCotizacionActiva(null)
  }

  const guardarSnapshot = async (): Promise<CotizacionDto | null> => {
    if (!payload.proyectoId) return null
    setGuardando(true)
    try {
      const saved = await costosApi.createCotizacion({
        proyecto_id: payload.proyectoId,
        titulo: titulo.trim() || "Cotización de zona",
        poligono_geojson: payload.poligono,
        area_m2: calculo?.area_m2 ?? payload.areaM2,
        perimetro_m: calculo?.perimetro_m ?? payload.perimetroM,
        alcance_filtro: alcance,
        merma_global_pct: Number(mermaGlobal) || 0,
        moneda_visualizacion: moneda,
        tasa_snapshot: calculo?.tasa_snapshot ?? { [`${moneda}->${moneda}`]: 1 },
        impuesto_pct: Number(impuestoPct) || 0,
        resumen_poligono_json: (calculo?.resumen_poligono_json ?? {}) as Record<string, unknown>,
        plantilla_id: plantillaId,
        notas,
        lineas,
      })
      setCotizacionActiva(saved)
      setSavedList((prev) => [saved, ...prev])
      showToast(`Cotización ${saved.codigo} v${saved.version} guardada (snapshot congelado)`, "success")
      return saved
    } catch (err) {
      showToast((err as Error).message, "error")
      return null
    } finally {
      setGuardando(false)
    }
  }

  const descargarXlsx = async () => {
    let target = cotizacionActiva
    if (!target) {
      if (!canWrite) {
        showToast("Guarda primero una versión con un usuario con permiso de escritura", "error")
        return
      }
      target = await guardarSnapshot()
      if (!target) return
    }
    try {
      const token = authSession.getToken()
      const res = await fetch(`/api/costos/cotizaciones/${target.id}/xlsx`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${target.codigo}_v${target.version}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
      showToast("Excel XLSX exportado", "success")
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const cargarVersion = async (idStr: string) => {
    const id = Number(idStr)
    if (!Number.isFinite(id) || id <= 0) return
    try {
      const det = await costosApi.getCotizacion(id)
      setCotizacionActiva(det)
      setTitulo(det.titulo)
      setMoneda(det.moneda_visualizacion)
      setImpuestoPct(String(det.impuesto_pct))
      setNotas(det.notas)
      setLineas(det.lineas ?? [])
      showToast(`Versión cargada: ${det.codigo} v${det.version}`, "info")
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const cableDentro = calculo?.resumen_poligono_json.cables_metros_dentro ?? 0
  const cableCompleto = calculo?.resumen_poligono_json.cables_metros_completos ?? 0
  const plantillaActiva = plantillas.find((p) => p.id === plantillaId) ?? plantillas[0] ?? null
  const cfgImpresion = normalizarPlantillaConfig(plantillaActiva?.config_json, "cotizacion")

  return (
    <WindowShell
      open
      onClose={onClose}
      eyebrow="Presupuesto BOM · Polígono recortado"
      title="Cotización / Presupuesto"
      subtitle={`${payload.proyectoNombre || `Proyecto #${payload.proyectoId}`} · ${formatearArea(payload.areaM2)} · perímetro ${formatearDistancia(payload.perimetroM)}`}
      icon={<IconCalculator className="h-4 w-4 text-cyan-300" />}
      iconVariant="tile"
      defaultWidth="1160px"
      defaultHeight="700px"
      footerLeft={
        <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Cable en polígono: <b className="font-mono">{formatearDistancia(cableDentro)}</b>{" "}
              <span className="text-slate-500">(de {formatearDistancia(cableCompleto)} total)</span>
            </span>
            <Badge variant="optical" className="font-mono">
              Total: {totales.total.toFixed(2)} {moneda}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => imprimirHojaReact()} className="gap-1.5 text-xs">
              <IconPrint className="h-3.5 w-3.5" /> Imprimir / PDF A4
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => void descargarXlsx()} className="gap-1.5 text-xs">
              <IconFileSpreadsheet className="h-3.5 w-3.5" /> Exportar XLSX
            </Button>
            {canWrite && (
              <Button type="button" size="sm" onClick={() => void guardarSnapshot()} disabled={guardando} className="gap-1.5 text-xs">
                <IconSave className="h-3.5 w-3.5" />
                {guardando ? "Guardando..." : "Guardar versión"}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-1 flex-col gap-3 min-h-0 overflow-y-auto p-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 border border-slate-200 bg-slate-50 p-2.5 items-end">
          <div className="sm:col-span-2">
            <Label className="text-[10px]">Título</Label>
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} className="h-7 text-xs" />
          </div>
          <div>
            <Label className="text-[10px]">Alcance</Label>
            <Select value={alcance} onValueChange={(v) => setAlcance(v as "todo" | "solo_pendientes")}>
              <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todo">Todo el área</SelectItem>
                <SelectItem value="solo_pendientes">Solo pendientes</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px]">Merma %</Label>
            <Input type="number" step="0.5" value={mermaGlobal} onChange={(e) => setMermaGlobal(e.target.value)} className="h-7 text-xs font-mono" />
          </div>
          <div>
            <Label className="text-[10px]">Moneda</Label>
            <Select value={moneda} onValueChange={setMoneda}>
              <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="VES">VES</SelectItem>
                <SelectItem value="COP">COP</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px]">Tasa override</Label>
            <Input type="number" step="0.0001" value={tasaOverride} onChange={(e) => setTasaOverride(e.target.value)} placeholder="auto" className="h-7 text-xs font-mono" />
          </div>
          <Button type="button" size="sm" onClick={() => void calcular()} disabled={calculando} className="h-7 gap-1 text-xs">
            <IconRefresh className="h-3.5 w-3.5" /> {calculando ? "..." : "Recalcular"}
          </Button>
          <div>
            <Label className="text-[10px]">Impuesto %</Label>
            <Input type="number" step="0.1" value={impuestoPct} onChange={(e) => setImpuestoPct(e.target.value)} className="h-7 text-xs font-mono" />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[10px]">Plantilla</Label>
            <Select value={plantillaId ? String(plantillaId) : "__none"} onValueChange={(v) => setPlantillaId(v === "__none" ? null : Number(v))}>
              <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Plantilla" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">Estándar</SelectItem>
                {plantillas.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>{p.nombre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[10px]">Versiones guardadas ({savedList.length})</Label>
            <Select value={cotizacionActiva ? String(cotizacionActiva.id) : "__curr"} onValueChange={(v) => { if (v !== "__curr") void cargarVersion(v) }}>
              <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Actual sin guardar" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__curr">Cálculo actual</SelectItem>
                {savedList.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.codigo} v{c.version} · {c.total.toFixed(2)} {c.moneda_visualizacion}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label className="text-[10px]">Notas</Label>
            <Input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Condiciones comerciales" className="h-7 text-xs" />
          </div>
        </div>

        <div className="border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#09192d] text-white">
              <tr>
                <th className="px-2 py-1.5">Categoría</th>
                <th className="px-2 py-1.5">SKU / Insumo</th>
                <th className="px-2 py-1.5">Origen</th>
                <th className="px-2 py-1.5">Und.</th>
                <th className="px-2 py-1.5 text-right">Cant. Base</th>
                <th className="px-2 py-1.5 text-right">Merma</th>
                <th className="px-2 py-1.5 text-right">Cant. Final</th>
                <th className="px-2 py-1.5 text-right">P. Unit. ({moneda})</th>
                <th className="px-2 py-1.5 text-right">Subtotal</th>
                <th className="px-2 py-1.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lineas.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-4 text-center text-slate-500">
                    Sin líneas calculadas. Asegúrate de tener el catálogo y reglas MVP cargados en &quot;Catálogo de Insumos y Costos&quot;.
                  </td>
                </tr>
              ) : (
                lineas.map((l, idx) => (
                  <tr key={`${l.sku_snapshot}-${idx}`} className="hover:bg-slate-50">
                    <td className="px-2 py-1.5"><Badge variant="secondary" className="text-[10px]">{l.categoria_snapshot}</Badge></td>
                    <td className="px-2 py-1.5">
                      <div className="font-semibold text-slate-900">{l.nombre_snapshot}</div>
                      <div className="font-mono text-[10px] text-slate-500">{l.sku_snapshot}</div>
                    </td>
                    <td className="px-2 py-1.5 text-[10px] text-slate-500">
                      {String(l.origen_regla_json?.etiqueta_aplicacion || l.origen_regla_json?.prioridad || "")}
                    </td>
                    <td className="px-2 py-1.5 font-mono">{l.unidad_snapshot}</td>
                    <td className="px-2 py-1.5 text-right">
                      <Input
                        type="number"
                        step="0.01"
                        disabled={!canWrite}
                        value={String(l.cantidad_base)}
                        onChange={(e) => updateCantidad(idx, e.target.value)}
                        className="h-6 w-20 ml-auto text-right font-mono text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono">{l.merma_pct}%</td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold">{l.cantidad_final.toFixed(2)}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{l.precio_unitario_snapshot.toFixed(4)}</td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold text-[#0085c8]">
                      {l.subtotal_visualizacion.toFixed(2)}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      {canWrite && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="iconSm"
                          onClick={() => setLineas((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Quitar línea"
                        >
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

        {canWrite && (
          <div className="flex flex-wrap items-end gap-2 border border-slate-200 bg-slate-50 p-2">
            <Input value={manual.categoria} onChange={(e) => setManual((p) => ({ ...p, categoria: e.target.value }))} placeholder="Categoría" className="h-7 w-28 text-xs" />
            <Input value={manual.nombre} onChange={(e) => setManual((p) => ({ ...p, nombre: e.target.value }))} placeholder="Concepto manual adicional" className="h-7 flex-1 min-w-[160px] text-xs" />
            <Input value={manual.unidad} onChange={(e) => setManual((p) => ({ ...p, unidad: e.target.value }))} placeholder="und" className="h-7 w-16 text-xs" />
            <Input type="number" step="0.01" value={manual.cantidad} onChange={(e) => setManual((p) => ({ ...p, cantidad: e.target.value }))} placeholder="Cant" className="h-7 w-20 text-xs font-mono" />
            <Input type="number" step="0.01" value={manual.precio} onChange={(e) => setManual((p) => ({ ...p, precio: e.target.value }))} placeholder="P. Unit." className="h-7 w-24 text-xs font-mono" />
            <Button type="button" size="sm" variant="outline" onClick={addManualLine} className="h-7 gap-1 text-xs">
              <IconAdd className="h-3.5 w-3.5" /> Añadir ítem
            </Button>
          </div>
        )}

        <div className="flex justify-end">
          <div className="w-72 border border-slate-200 bg-slate-50 p-2.5 flex flex-col gap-1 font-mono text-xs">
            <div className="flex justify-between"><span>Subtotal:</span><span>{totales.subtotal.toFixed(2)} {moneda}</span></div>
            <div className="flex justify-between"><span>Impuesto ({impuestoPct}%):</span><span>{totales.impuesto.toFixed(2)} {moneda}</span></div>
            <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold text-[#09192d]">
              <span>TOTAL:</span><span>{totales.total.toFixed(2)} {moneda}</span>
            </div>
          </div>
        </div>

        {/* Vista de impresión A4 con plantilla hoja blanca */}
        <div className="hidden print:block">
          <DocumentoImprimible
            tipoDocumento="cotizacion"
            config={cfgImpresion}
            empresa={empresa}
            folio={
              cotizacionActiva
                ? `${cotizacionActiva.codigo} v${cotizacionActiva.version}`
                : "BORRADOR"
            }
            proyectoNombre={payload.proyectoNombre}
            areaM2={calculo?.area_m2 ?? payload.areaM2}
            perimetroM={calculo?.perimetro_m ?? payload.perimetroM}
            moneda={moneda}
            lineas={lineas}
            resumenConteos={calculo?.resumen_poligono_json.conteo_por_categoria ?? {}}
            subtotal={totales.subtotal}
            impuestoPct={Number(impuestoPct) || 0}
            total={totales.total}
            notasExtra={notas}
          />
        </div>
      </div>
    </WindowShell>
  )
}
