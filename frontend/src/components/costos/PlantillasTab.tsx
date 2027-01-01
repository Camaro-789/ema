import React, { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDialogs } from "@/lib/ui/useDialogs"
import { costosApi } from "@/lib/costos/api"
import type { DocumentoPlantillaDto, TipoDocumentoPlantilla } from "@/lib/costos/types"
import { IconAdd, IconDelete } from "@/lib/ui/icons"
import { showToast } from "@/lib/ui/toast"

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
  canWrite: boolean
  onRefresh: () => Promise<void>
}

export const PlantillasTab: React.FC<PlantillasTabProps> = ({
  plantillas,
  canWrite,
  onRefresh,
}) => {
  const { askConfirm } = useDialogs()
  const [nombre, setNombre] = useState("")
  const [tipo, setTipo] = useState<TipoDocumentoPlantilla>("cotizacion")

  const crear = async () => {
    if (!nombre.trim()) return
    try {
      const base = plantillas.find((p) => p.tipo_documento === tipo)
      await costosApi.createPlantilla({
        tipo_documento: tipo,
        nombre: nombre.trim(),
        predeterminada: false,
        config_json: base?.config_json ?? {
          encabezado: { mostrarLogo: true, mostrarDatosFiscales: true, mostrarFolio: true, mostrarFecha: true, tituloDocumento: nombre.trim() },
          metadatos: { proyecto: true, cliente: false, areaPerimetro: true, gps: false, tecnico: false, vigencia: true },
          bloques: [],
          firmas: { habilitado: true, izquierda: "Elaborado por", derecha: "Aprobado por" },
          qr: { habilitado: true, etiqueta: "Verificación" },
          piePagina: "",
          notas: "",
          checklist: [],
        },
      })
      setNombre("")
      showToast("Plantilla creada", "success")
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  const eliminar = async (pl: DocumentoPlantillaDto) => {
    const ok = await askConfirm({ title: "Eliminar plantilla", message: `¿Eliminar "${pl.nombre}"?`, danger: true })
    if (!ok) return
    try {
      await costosApi.deletePlantilla(pl.id)
      await onRefresh()
    } catch (err) {
      showToast((err as Error).message, "error")
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-slate-50 p-2.5">
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre de nueva plantilla" className="h-7 flex-1 min-w-[180px] text-xs" />
          <Select value={tipo} onValueChange={(v) => setTipo(v as TipoDocumentoPlantilla)}>
            <SelectTrigger className="h-7 w-56 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TIPOS_DOC.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" onClick={() => void crear()} className="h-7 gap-1 text-xs">
            <IconAdd className="h-3.5 w-3.5" /> Crear plantilla
          </Button>
        </div>
      )}
      <div className="divide-y divide-slate-200 border border-slate-200 bg-white">
        {plantillas.map((p) => (
          <div key={p.id} className="flex items-center justify-between px-3 py-2 text-xs">
            <div>
              <div className="font-semibold text-slate-900">{p.nombre}</div>
              <div className="text-[10.5px] text-slate-500">{p.tipo_documento}</div>
            </div>
            <div className="flex items-center gap-2">
              {p.predeterminada && <Badge variant="optical" className="text-[10px]">Predeterminada</Badge>}
              {canWrite && (
                <Button type="button" variant="ghost" size="iconSm" onClick={() => void eliminar(p)} aria-label="Eliminar plantilla">
                  <IconDelete className="h-3.5 w-3.5 text-red-600" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
