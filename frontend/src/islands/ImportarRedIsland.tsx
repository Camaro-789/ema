import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { WindowShell } from "@/components/ui/window-shell"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  IconWarning as AlertTriangle,
  IconCheckCircle as CheckCircle2,
  IconFileUp as FileUp,
  IconLoader as Loader2,
  IconMapPin as MapPin,
  IconUpload as Upload,
} from "@/lib/ui/icons"
import { useCanWrite } from "./useCanWrite"
import { legacy } from "@/lib/legacy/contracts"
import { showToast } from "@/lib/ui/toast"

interface ImportarRedIslandProps {
  open: boolean
  onClose: () => void
  projectId: number | null
  projectName: string
}

interface Tipo {
  id: number
  nombre_id?: string
  categoria?: string
}

interface ImportedFeature {
  type?: string
  geometry?: { type?: string; coordinates?: unknown } | null
  properties?: Record<string, unknown> | null
}

interface ParseResult {
  format: string
  features: number
  geometry_types: string[]
  geojson: { type: string; features: ImportedFeature[] }
}

interface ImportResult {
  total: number
  creados: number
  omitidos: number
  errores: { indice: number; error: string }[]
}

const CATEGORIAS: { value: string; label: string; geometria: "punto" | "linea" }[] = [
  { value: "poste", label: "Postes", geometria: "punto" },
  { value: "cajanap", label: "Cajas NAP", geometria: "punto" },
  { value: "manga", label: "Mangas", geometria: "punto" },
  { value: "armario", label: "Armarios / POP", geometria: "punto" },
  { value: "ducto", label: "Ductos", geometria: "linea" },
  { value: "cables", label: "Cables", geometria: "linea" },
]

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
  }
  return data as T
}

export const ImportarRedIsland: React.FC<ImportarRedIslandProps> = ({
  open,
  onClose,
  projectId,
  projectName,
}) => {
  const puedeEscribir = useCanWrite()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [categoria, setCategoria] = useState("poste")
  const [tipos, setTipos] = useState<Tipo[]>([])
  const [tipoId, setTipoId] = useState("")
  const [archivo, setArchivo] = useState<File | null>(null)
  const [parsed, setParsed] = useState<ParseResult | null>(null)
  const [columnas, setColumnas] = useState<string[]>([])
  const [mapLat, setMapLat] = useState("")
  const [mapLon, setMapLon] = useState("")
  const [mapNombre, setMapNombre] = useState("")
  const [deduplicar, setDeduplicar] = useState(true)
  const [parseando, setParseando] = useState(false)
  const [importando, setImportando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ImportResult | null>(null)

  const cargarTipos = useCallback(async (cat: string) => {
    if (!projectId) return
    setError(null)
    try {
      const data = await jsonFetch<Tipo[]>(`/api/tipos/${cat}?proyecto_id=${projectId}`)
      setTipos(data || [])
      setTipoId(data && data.length ? String(data[0].id) : "")
    } catch (err) {
      setTipos([])
      setTipoId("")
      setError((err as Error).message)
    }
  }, [projectId])

  useEffect(() => {
    if (!open || !projectId) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) void cargarTipos(categoria)
    })
    return () => {
      cancelled = true
    }
  }, [open, projectId, categoria, cargarTipos])

  const featuresImportables = useMemo(() => {
    const feats = parsed?.geojson?.features || []
    if (parsed?.format !== "csv" || !mapLat || !mapLon) return feats
    return feats.map((f) => {
      const props = f.properties || {}
      const lat = Number.parseFloat(String(props[mapLat] ?? "").replace(",", "."))
      const lon = Number.parseFloat(String(props[mapLon] ?? "").replace(",", "."))
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return f
      const nuevosProps = { ...props }
      if (mapNombre && props[mapNombre]) nuevosProps.name = props[mapNombre]
      return {
        ...f,
        geometry: { type: "Point", coordinates: [lon, lat] },
        properties: nuevosProps,
      }
    })
  }, [parsed, mapLat, mapLon, mapNombre])

  const conteoImportable = useMemo(() => {
    const geoms = featuresImportables.map((f) => (f.geometry?.type || "").toLowerCase())
    return {
      puntos: geoms.filter((g) => g === "point").length,
      lineas: geoms.filter((g) => g === "linestring").length,
      total: featuresImportables.length,
    }
  }, [featuresImportables])

  const procesarArchivo = async (file: File) => {
    setArchivo(file)
    setParsed(null)
    setResultado(null)
    setError(null)
    setParseando(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const data = await jsonFetch<ParseResult>("/api/v1/formats/import", {
        method: "POST",
        body: form,
      })
      setParsed(data)
      const feats = data.geojson?.features || []
      const cols = Object.keys(feats[0]?.properties || {})
      setColumnas(cols)
      const norm = (s: string) => s.toLowerCase().trim()
      const buscar = (opciones: string[]) =>
        cols.find((c) => opciones.includes(norm(c))) || ""
      setMapLat(buscar(["lat", "latitude", "latitud", "y"]))
      setMapLon(buscar(["lon", "lng", "longitude", "longitud", "x"]))
      setMapNombre(buscar(["name", "nombre", "descripcion", "description"]))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setParseando(false)
    }
  }

  const importar = async () => {
    if (!projectId || !parsed || !tipoId) return
    setImportando(true)
    setError(null)
    setResultado(null)
    try {
      const data = await jsonFetch<ImportResult>("/api/v1/formats/importar-red", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proyecto_id: projectId,
          tipo_id: Number(tipoId),
          categoria,
          features: featuresImportables,
          deduplicar,
        }),
      })
      setResultado(data)
      if (data.creados > 0) {
        showToast(`Importados ${data.creados} elementos en la red.`, "success")
        void legacy.FTTHMapa?.cargarTodosElementos?.()
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setImportando(false)
    }
  }

  const categoriaInfo = CATEGORIAS.find((c) => c.value === categoria)
  const puedeImportar = Boolean(projectId && parsed && tipoId && !importando && featuresImportables.length > 0)

  return (
    <WindowShell
      open={open}
      onClose={onClose}
      title="Importar a la red"
      subtitle={`Proyecto: ${projectName || `#${projectId ?? "-"}`}`}
      icon={<Upload className="w-4 h-4 text-[#38bdf8] shrink-0" />}
      backdrop
      defaultWidth="760px"
      defaultHeight="680px"
      footerLeft={
        <span className="text-[11px] text-[#64748b]">
          La importación crea elementos reales y respeta la numeración del proyecto.
        </span>
      }
    >
      <div className="p-4 bg-white space-y-4 overflow-y-auto">
        {error && (
          <div className="flex items-start gap-2 p-2.5 text-xs bg-red-50 border border-red-200 text-red-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Paso 1: archivo */}
        <section className="border border-[#e2e8f0]">
          <div className="px-3 py-2 bg-[#f8fafc] border-b border-[#e2e8f0] text-xs font-semibold text-[#0f172a]">
            1. Archivo
          </div>
          <div className="p-3 space-y-2">
            <input
              ref={fileRef}
              type="file"
              accept=".kml,.kmz,.gpx,.csv,.geojson,.json,.wkt"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) procesarArchivo(file)
              }}
            />
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-8 text-xs rounded-none"
                onClick={() => fileRef.current?.click()}
                disabled={parseando}
              >
                {parseando ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <FileUp className="w-3.5 h-3.5 mr-1.5" />
                )}
                Seleccionar archivo
              </Button>
              <span className="text-xs text-[#64748b]">
                {archivo ? archivo.name : "KML, KMZ, GPX, CSV, GeoJSON o WKT"}
              </span>
            </div>
            {parsed && (
              <div className="text-xs text-[#0f172a] bg-[#f8fafc] border border-[#e2e8f0] px-2.5 py-2">
                <b>{parsed.features}</b> geometrías · formato <b>{parsed.format}</b> ·{" "}
                {parsed.geometry_types.join(", ") || "sin geometría"}
                <div className="text-[#64748b] mt-1">
                  Puntos: {conteoImportable.puntos} · Líneas: {conteoImportable.lineas}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Paso 2: destino */}
        <section className="border border-[#e2e8f0]">
          <div className="px-3 py-2 bg-[#f8fafc] border-b border-[#e2e8f0] text-xs font-semibold text-[#0f172a]">
            2. Destino
          </div>
          <div className="p-3 grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-medium text-[#64748b]">Categoría</label>
              <Select
                value={categoria}
                onValueChange={(v) => {
                  setCategoria(v)
                  setParsed(null)
                  setResultado(null)
                  setError(null)
                }}
              >
                <SelectTrigger className="h-8 text-xs rounded-none mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIAS.map((c) => (
                    <SelectItem key={c.value} value={c.value} className="text-xs">
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-[#64748b]">Tipo</label>
              <Select value={tipoId} onValueChange={setTipoId}>
                <SelectTrigger className="h-8 text-xs rounded-none mt-1">
                  <SelectValue placeholder="Selecciona tipo..." />
                </SelectTrigger>
                <SelectContent>
                  {tipos.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)} className="text-xs">
                      {t.nombre_id || `Tipo #${t.id}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="px-3 pb-3 text-[11px] text-[#64748b]">
            {categoriaInfo?.geometria === "punto"
              ? "Esta categoría importa puntos (Point)."
              : "Esta categoría importa líneas (LineString)."}
            {parsed && categoriaInfo?.geometria === "punto" && conteoImportable.puntos === 0 && (
              <span className="text-amber-700"> El archivo no tiene puntos compatibles.</span>
            )}
            {parsed && categoriaInfo?.geometria === "linea" && conteoImportable.lineas === 0 && (
              <span className="text-amber-700"> El archivo no tiene líneas compatibles.</span>
            )}
          </div>
        </section>

        {/* Mapeo manual de columnas (CSV) */}
        {parsed?.format === "csv" && columnas.length > 0 && (
          <section className="border border-[#e2e8f0]">
            <div className="px-3 py-2 bg-[#f8fafc] border-b border-[#e2e8f0] text-xs font-semibold text-[#0f172a]">
              Mapeo de columnas (CSV)
            </div>
            <div className="p-3 grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-medium text-[#64748b]">Latitud</label>
                <Select
                  value={mapLat || "__none__"}
                  onValueChange={(v) => setMapLat(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-8 text-xs rounded-none mt-1">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs">—</SelectItem>
                    {columnas.map((c) => (
                      <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#64748b]">Longitud</label>
                <Select
                  value={mapLon || "__none__"}
                  onValueChange={(v) => setMapLon(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-8 text-xs rounded-none mt-1">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs">—</SelectItem>
                    {columnas.map((c) => (
                      <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#64748b]">Nombre (opcional)</label>
                <Select
                  value={mapNombre || "__none__"}
                  onValueChange={(v) => setMapNombre(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-8 text-xs rounded-none mt-1">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs">—</SelectItem>
                    {columnas.map((c) => (
                      <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="px-3 pb-3 text-[11px] text-[#64748b]">
              Columnas detectadas: {columnas.join(", ")}. Se importarán{" "}
              <b>{conteoImportable.puntos}</b> puntos con este mapeo.
            </div>
          </section>
        )}

        {/* Paso 3: vista previa */}
        {parsed && (
          <section className="border border-[#e2e8f0]">
            <div className="px-3 py-2 bg-[#f8fafc] border-b border-[#e2e8f0] text-xs font-semibold text-[#0f172a]">
              3. Vista previa
            </div>
            <div className="p-3 space-y-2">
              <div className="max-h-40 overflow-y-auto border border-[#e2e8f0]">
                <table className="w-full text-[11px]">
                  <thead className="bg-[#f8fafc] text-[#64748b]">
                    <tr>
                      <th className="text-left px-2 py-1 font-medium">Nombre</th>
                      <th className="text-left px-2 py-1 font-medium">Geometría</th>
                    </tr>
                  </thead>
                  <tbody>
                    {featuresImportables.slice(0, 8).map((f, i) => (
                      <tr key={i} className="border-t border-[#f1f5f9]">
                        <td className="px-2 py-1 text-[#0f172a]">
                          {String(f.properties?.name || f.properties?.nombre || `Elemento ${i + 1}`)}
                        </td>
                        <td className="px-2 py-1 text-[#64748b]">{f.geometry?.type || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsed.features > 8 && (
                <div className="text-[11px] text-[#64748b]">
                  … y {parsed.features - 8} más.
                </div>
              )}
              <label className="flex items-center gap-2 text-xs text-[#0f172a] cursor-pointer">
                <Checkbox
                  checked={deduplicar}
                  onCheckedChange={(v) => setDeduplicar(Boolean(v))}
                />
                Omitir duplicados por coordenada o nombre
              </label>
            </div>
          </section>
        )}

        {resultado && (
          <section className="border border-[#bbf7d0] bg-[#f0fdf4]">
            <div className="px-3 py-2 text-xs font-semibold text-[#166534] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              Importación terminada
            </div>
            <div className="px-3 pb-3 text-xs text-[#166534] space-y-1">
              <div>
                Creados: <b>{resultado.creados}</b> · Omitidos: <b>{resultado.omitidos}</b> ·
                Errores: <b>{resultado.errores.length}</b>
              </div>
              {resultado.errores.slice(0, 5).map((e) => (
                <div key={e.indice} className="text-red-700">
                  Fila {e.indice + 1}: {e.error}
                </div>
              ))}
              {resultado.creados > 0 && (
                <Button
                  type="button"
                  className="h-7 text-[11px] rounded-none mt-2 bg-[#0f172a] hover:bg-[#1e293b]"
                  onClick={() => {
                    setParsed(null)
                    setArchivo(null)
                    setResultado(null)
                    if (fileRef.current) fileRef.current.value = ""
                  }}
                >
                  Importar otro archivo
                </Button>
              )}
            </div>
          </section>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <span className="text-[11px] text-[#64748b] mr-auto flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" />
            Los elementos aparecen en el mapa al importar.
          </span>
          <Button
            type="button"
            variant="outline"
            className="h-8 text-xs rounded-none"
            onClick={onClose}
          >
            Cerrar
          </Button>
          <Button
            type="button"
            className="h-8 text-xs rounded-none bg-[#0f172a] hover:bg-[#1e293b]"
            disabled={!puedeEscribir || !puedeImportar}
            onClick={importar}
          >
            {importando ? (
              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5 mr-1.5" />
            )}
            Guardar en la red
          </Button>
        </div>
      </div>
    </WindowShell>
  )
}
