import React, { useEffect, useState } from "react"
import { DocumentoImprimible } from "@/components/costos/DocumentoImprimible"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { WindowShell } from "@/components/ui/window-shell"
import { costosApi } from "@/lib/costos/api"
import { normalizarPlantillaConfig } from "@/lib/costos/plantillas"
import { imprimirHojaReact } from "@/lib/costos/printSheet"
import type {
  DocumentoPlantillaDto,
  EmpresaPerfilDto,
  FichaCampoOpenPayload,
  FichaElementoDto,
} from "@/lib/costos/types"
import { IconFileText, IconPrint } from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

export interface FichaCampoModalIslandProps {
  payload: FichaCampoOpenPayload
  onClose: () => void
}

export const FichaCampoModalIsland: React.FC<FichaCampoModalIslandProps> = ({
  payload,
  onClose,
}) => {
  const [ficha, setFicha] = useState<FichaElementoDto | null>(null)
  const [empresa, setEmpresa] = useState<EmpresaPerfilDto | null>(null)
  const [plantillas, setPlantillas] = useState<DocumentoPlantillaDto[]>([])
  const [plantillaId, setPlantillaId] = useState<number | null>(null)
  const [checklistEstado, setChecklistEstado] = useState<boolean[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        const [fData, emp] = await Promise.all([
          costosApi.getFicha(payload.elementoId),
          costosApi.getEmpresa(),
        ])
        const pls = await costosApi.listPlantillas(fData.tipo_documento)
        if (cancelled) return
        setFicha(fData)
        setEmpresa(emp)
        setPlantillas(pls)
        const def = pls.find((p) => p.predeterminada) ?? pls[0] ?? null
        setPlantillaId(def ? def.id : null)
        const items = def?.config_json?.checklist?.length
          ? def.config_json.checklist
          : fData.checklist_defecto
        setChecklistEstado(items.map(() => false))
      } catch (err) {
        if (!cancelled) showToast((err as Error).message, "error")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [payload.elementoId])

  const plantillaActiva =
    plantillas.find((p) => p.id === plantillaId) ?? plantillas[0] ?? null
  const cfg = ficha
    ? normalizarPlantillaConfig(plantillaActiva?.config_json, ficha.tipo_documento)
    : null
  const checklistItems = cfg
    ? (cfg.checklist.length > 0 ? cfg.checklist : ficha?.checklist_defecto ?? [])
    : []

  return (
    <WindowShell
      open
      onClose={onClose}
      eyebrow="Hoja blanca · Ficha técnica"
      title={`Ficha de campo — ${ficha?.nombre || payload.nombre || `#${payload.elementoId}`}`}
      icon={<IconFileText className="h-4 w-4 text-cyan-300" />}
      iconVariant="tile"
      defaultWidth="980px"
      defaultHeight="700px"
      footerLeft={
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-2 ftth-no-print">
            <span className="text-[11px] text-slate-600">Plantilla:</span>
            <Select
              value={plantillaId ? String(plantillaId) : "__none"}
              onValueChange={(v) => setPlantillaId(v === "__none" ? null : Number(v))}
            >
              <SelectTrigger className="h-7 w-56 text-xs">
                <SelectValue placeholder="Plantilla" />
              </SelectTrigger>
              <SelectContent>
                {plantillas.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => imprimirHojaReact()}
            className="gap-1.5 text-xs ftth-no-print"
          >
            <IconPrint className="h-3.5 w-3.5" /> Imprimir / PDF A4
          </Button>
        </div>
      }
    >
      <div className="flex-1 min-h-0 overflow-y-auto p-3 bg-slate-100">
        {loading || !ficha || !cfg ? (
          <div className="p-6 text-center text-xs text-slate-500">Cargando ficha técnica...</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-3 ftth-print-hide border border-slate-200 bg-white p-2.5 flex flex-col gap-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Checklist interactivo
              </div>
              {checklistItems.map((item, idx) => (
                <label key={`${item}-${idx}`} className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <Checkbox
                    checked={Boolean(checklistEstado[idx])}
                    onCheckedChange={(v) =>
                      setChecklistEstado((prev) => {
                        const next = [...prev]
                        next[idx] = v === true
                        return next
                      })
                    }
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
            <div className="lg:col-span-9">
              <DocumentoImprimible
                tipoDocumento={ficha.tipo_documento}
                config={cfg}
                empresa={empresa}
                folio={`FC-${ficha.categoria.toUpperCase()}-${ficha.elemento_id}`}
                proyectoNombre={`Proyecto #${ficha.proyecto_id}`}
                ficha={ficha}
                checklistEstado={checklistEstado}
              />
            </div>
          </div>
        )}
      </div>
    </WindowShell>
  )
}
