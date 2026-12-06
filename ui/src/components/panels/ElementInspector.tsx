import React, { useState } from "react"
import { useApp } from "@/context/AppContext"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import {
  X,
  MapPin,
  Box,
  Cable,
  Trash2,
  ExternalLink,
  Loader2,
  Check,
  Copy,
} from "lucide-react"

export const ElementInspector: React.FC = () => {
  const {
    selectedFeature,
    setSelectedFeature,
    setInsideBoxId,
    refreshFeatures,
  } = useApp()

  const [isDeleting, setIsDeleting] = useState(false)
  const [copiedCoords, setCopiedCoords] = useState(false)

  if (!selectedFeature) return null

  const props = selectedFeature.properties
  const geom = selectedFeature.geometry

  const isBox =
    props.categoria === "cajanap" ||
    props.categoria === "manga" ||
    props.categoria === "mufa" ||
    props.categoria === "armario" ||
    props.categoria === "olt"

  const isCable = props.categoria === "cables"

  const coords =
    geom.type === "Point"
      ? { lon: geom.coordinates[0], lat: geom.coordinates[1] }
      : null

  const copyCoordinates = () => {
    if (!coords) return
    navigator.clipboard.writeText(`${coords.lat.toFixed(6)}, ${coords.lon.toFixed(6)}`)
    setCopiedCoords(true)
    setTimeout(() => setCopiedCoords(false), 2000)
  }

  const handleDelete = async () => {
    if (!confirm(`¿Estás seguro de eliminar este ${props.categoria} #${props.id}? Esta acción no se puede deshacer.`)) {
      return
    }

    setIsDeleting(true)
    try {
      await api.deleteElemento(props.id)
      setSelectedFeature(null)
      await refreshFeatures()
    } catch (err) {
      alert("Error al eliminar elemento: " + (err as Error).message)
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="absolute top-14 right-4 z-20 w-80 bg-slate-900/95 border border-slate-800 text-slate-100 rounded-xl shadow-2xl backdrop-blur-md overflow-hidden select-none animate-in fade-in-0 slide-in-from-right-4 duration-200">
      {/* Cabecera del Inspector */}
      <div className="p-3 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-md flex items-center justify-center text-white"
            style={{ backgroundColor: props.color || "#3b82f6" }}
          >
            {isCable ? (
              <Cable className="w-4 h-4" />
            ) : isBox ? (
              <Box className="w-4 h-4" />
            ) : (
              <MapPin className="w-4 h-4" />
            )}
          </div>
          <div>
            <h3 className="text-xs font-bold text-white capitalize flex items-center gap-1.5">
              <span>{props.categoria} #{props.numero || props.id}</span>
              <span className="text-[10px] text-slate-400 font-mono">ID:{props.id}</span>
            </h3>
            <p className="text-[11px] text-slate-400 truncate max-w-[170px]">
              {props.tipo_nombre || "Sin plantilla asignada"}
            </p>
          </div>
        </div>

        <button
          onClick={() => setSelectedFeature(null)}
          className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Contenido / Atributos Técnicos */}
      <div className="p-3.5 space-y-3 text-xs">
        {/* Coordenadas */}
        {coords && (
          <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800/80 flex items-center justify-between">
            <div>
              <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                Ubicación GPS
              </span>
              <span className="font-mono text-slate-200 text-[11px]">
                {coords.lat.toFixed(5)}, {coords.lon.toFixed(5)}
              </span>
            </div>
            <button
              onClick={copyCoordinates}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              title="Copiar coordenadas"
            >
              {copiedCoords ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}

        {/* Cable: Extremos y Reservas */}
        {isCable && (
          <div className="space-y-1.5 p-2 rounded-lg bg-slate-950/60 border border-slate-800/80">
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
              Conectividad de Cable
            </span>
            <div className="flex justify-between text-slate-300">
              <span>Extremo A:</span>
              <span className="font-mono text-blue-400 font-semibold">
                Elemento #{props.propiedades_instancia?.extremo_A_id ?? "-"}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Extremo B:</span>
              <span className="font-mono text-blue-400 font-semibold">
                Elemento #{props.propiedades_instancia?.extremo_B_id ?? "-"}
              </span>
            </div>
            {props.propiedades_tipo?.fibras && (
              <div className="flex justify-between text-slate-300 pt-1 border-t border-slate-800">
                <span>Capacidad:</span>
                <span className="font-mono text-emerald-400 font-semibold">
                  {props.propiedades_tipo.fibras} Hilos ({props.propiedades_tipo.looses || 1} Tubos)
                </span>
              </div>
            )}
          </div>
        )}

        {/* Propiedades del Tipo */}
        {props.propiedades_tipo && Object.keys(props.propiedades_tipo).length > 0 && (
          <div className="space-y-1">
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
              Especificaciones de Hardware
            </span>
            <div className="grid grid-cols-2 gap-1 text-[11px]">
              {Object.entries(props.propiedades_tipo)
                .filter(([k]) => !k.startsWith("_") && k !== "nombre")
                .map(([key, val]) => (
                  <div key={key} className="p-1 rounded bg-slate-800/60">
                    <span className="text-slate-400 capitalize block text-[10px]">{key}:</span>
                    <span className="text-slate-200 font-medium truncate block">
                      {String(val)}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Observaciones */}
        {props.observaciones && (
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider mb-0.5">
              Observaciones
            </span>
            <p className="text-slate-300 bg-slate-800/40 p-1.5 rounded text-[11px] italic">
              {props.observaciones}
            </p>
          </div>
        )}
      </div>

      {/* Botones de Acción */}
      <div className="p-3 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between gap-2">
        <Button
          variant="destructive"
          size="sm"
          onClick={handleDelete}
          disabled={isDeleting}
          className="gap-1 text-xs h-8"
        >
          {isDeleting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Trash2 className="w-3.5 h-3.5" />
          )}
          <span>Eliminar</span>
        </Button>

        {isBox && (
          <Button
            size="sm"
            onClick={() => setInsideBoxId(props.id)}
            className="gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white h-8"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Diagrama Interno</span>
          </Button>
        )}
      </div>
    </div>
  )
}
