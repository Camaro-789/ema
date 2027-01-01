import { legacy } from "@/lib/legacy/contracts"
import { currentProject } from "@/lib/project/currentProject"
import { showToast } from "@/lib/ui/toast"
import { Z_CLASS } from "@/lib/ui/zLayers"
import React, { useState } from "react"
import { ShellHeader } from "@/components/ui/shell-header"
import { Button } from "@/components/ui/button"
import {
  IconCheckCircle as CheckCircle2,
  IconTarget as Crosshair,
  IconDownload as Download,
  IconLoader as Loader2,
  IconMapPin as MapPin,
  IconSave as Save,
  IconDelete as Trash2,
} from "@/lib/ui/icons"

export interface OtdrResultPayload {
  proyectoId?: number
  coordFalla?: [number, number]
  cableId?: number
  cableNombre: string
  distanciaM: number
  longitudCableM?: number
  detalleUbicacion: string
  atenuacionEstimadaDb: number
  postePrev?: { id: number; numero: number | string; distanciaM: number; etiqueta?: string } | null
  posteNext?: { id: number; numero: number | string; distanciaM: number; etiqueta?: string } | null
  excedeLongitud?: boolean
  ruta?: [number, number][]
  referencia?: Record<string, any>
}

interface EventoOtdr {
  id: number
  codigo: string
  estado: string
  estado_label?: string
  cable_nombre?: string
  lat?: number
  lon?: number
}

interface OtdrResultPopupIslandProps {
  payload: OtdrResultPayload | null
  onClose: () => void
}

function avisar(mensaje: string, tipo: "success" | "error" | "info" = "info") {
  showToast(mensaje, tipo)
}

const OtdrResultContent: React.FC<{
  payload: OtdrResultPayload
  onClose: () => void
}> = ({ payload, onClose }) => {
  const [evento, setEvento] = useState<EventoOtdr | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [exportando, setExportando] = useState<"kml" | "geojson" | null>(null)
  const [error, setError] = useState("")

  const coordenadas =
    payload.coordFalla && payload.coordFalla.length >= 2 ? payload.coordFalla : null

  const desactivar = () => {
    onClose()
    if (legacy.FTTHMapa && typeof legacy.FTTHMapa.limpiarEventoOTDR === "function") {
      legacy.FTTHMapa.limpiarEventoOTDR()
    }
  }

  const registrarEvento = async (): Promise<EventoOtdr | null> => {
    if (evento) return evento
    if (!coordenadas) {
      setError("La falla no tiene coordenadas válidas para registrar.")
      return null
    }
    setGuardando(true)
    setError("")
    try {
      const proyectoId = Number(
        payload.proyectoId ||
          currentProject.getId() ||
          localStorage.getItem("fibermap-project-id") ||
          1
      )
      const [lon, lat] = coordenadas
      const postePrev = payload.postePrev ||
        (payload.referencia && payload.referencia.postePrev) ||
        null
      const posteNext = payload.posteNext ||
        (payload.referencia && payload.referencia.posteNext) ||
        null
      const body = {
        proyecto_id: proyectoId,
        cable_id: payload.cableId ?? null,
        cable_nombre: payload.cableNombre,
        distancia_m: payload.distanciaM,
        longitud_cable_m: payload.longitudCableM ?? null,
        lat,
        lon,
        atenuacion_estimada_db: payload.atenuacionEstimadaDb,
        ubicacion_descripcion: payload.detalleUbicacion,
        poste_prev_id: postePrev && postePrev.id != null ? Number(postePrev.id) : null,
        poste_next_id: posteNext && posteNext.id != null ? Number(posteNext.id) : null,
        ruta: payload.ruta || [],
        referencia: payload.referencia || { postePrev, posteNext },
        origen: "otdr",
        severidad: payload.excedeLongitud ? "critica" : "alta",
      }
      const res = await fetch("/api/otdr/eventos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
      }
      const creado = data as EventoOtdr
      setEvento(creado)
      avisar(`Incidencia OTDR registrada: ${creado.codigo}`, "success")
      return creado
    } catch (err) {
      const mensaje = err instanceof Error && err.message ? String(err.message) : "Error de red"
      setError(mensaje)
      avisar(`No se pudo registrar la falla: ${mensaje}`, "error")
      return null
    } finally {
      setGuardando(false)
    }
  }

  const exportar = async (formato: "kml" | "geojson") => {
    if (exportando) return
    if (!coordenadas) {
      setError("La falla no tiene coordenadas válidas para exportar.")
      return
    }
    setExportando(formato)
    setError("")
    try {
      // Toda exportación queda registrada para trazabilidad y para la app móvil.
      const ev = evento || (await registrarEvento())
      if (!ev) return
      const res = await fetch(`/api/otdr/eventos/${ev.id}/export?formato=${formato}`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(String((data as { detail?: string }).detail || `Error ${res.status}`))
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const enlace = document.createElement("a")
      enlace.href = url
      enlace.download = `${ev.codigo}.${formato === "kml" ? "kml" : "geojson"}`
      document.body.appendChild(enlace)
      enlace.click()
      enlace.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
      avisar(
        formato === "kml"
          ? `KML exportado (${ev.codigo})`
          : `GeoJSON exportado (${ev.codigo})`,
        "success"
      )
    } catch (err) {
      const mensaje = err instanceof Error && err.message ? String(err.message) : "Error de red"
      setError(mensaje)
      avisar(`No se pudo exportar la falla: ${mensaje}`, "error")
    } finally {
      setExportando(null)
    }
  }

  const ocupado = guardando || exportando !== null

  return (
    <div
      data-shell="otdr-window"
      className={`fixed bottom-4 right-4 ${Z_CLASS.trace} w-[360px] max-w-[calc(100vw-32px)] pointer-events-auto select-none`}
    >
      <div className="bg-white border border-slate-300 shadow-2xl overflow-hidden">
        <ShellHeader
          compact
          icon={<Crosshair className="w-3.5 h-3.5" />}
          eyebrow={`OTDR · ${payload.distanciaM.toFixed(1)} m`}
          title="Posible Falla / Corte"
          statusBadge={
            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-red-500/20 text-red-300 border border-red-400/30 shrink-0">
              ACTIVO
            </span>
          }
          onClose={desactivar}
          closeTitle="Desactivar OTDR y limpiar marca"
        />

        <div className="p-3 bg-white flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-slate-800 truncate">{payload.cableNombre}</div>
            {payload.excedeLongitud && (
              <span className="text-[9.5px] font-bold uppercase px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                Excede longitud
              </span>
            )}
          </div>
          <div className="flex items-start gap-1.5 text-[11px] text-slate-600">
            <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
            <span>{payload.detalleUbicacion}</span>
          </div>
          <div className="text-[10.5px] text-slate-500 bg-slate-50 border border-slate-200 px-2 py-1.5 flex flex-col gap-1">
            <div>
              Atenuación teórica: <b className="text-slate-700">-{payload.atenuacionEstimadaDb} dB</b>{" "}
              ({(payload.distanciaM / 1000).toFixed(2)} km de fibra)
            </div>
            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
              {payload.longitudCableM != null ? (
                <span>
                  Longitud del cable: <b className="text-slate-700">{payload.longitudCableM.toFixed(1)} m</b>
                </span>
              ) : (
                <span />
              )}
              {coordenadas && (
                <span className="font-mono text-slate-600">
                  {coordenadas[1].toFixed(6)}, {coordenadas[0].toFixed(6)}
                </span>
              )}
            </div>
          </div>

          {evento && (
            <div className="flex items-center gap-1.5 text-[10px] px-2 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                Incidencia <b>{evento.codigo}</b> registrada ·{" "}
                {evento.estado_label || evento.estado}
              </span>
            </div>
          )}
          {error && (
            <div className="text-[10px] px-2 py-1 bg-red-50 border border-red-200 text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 mt-0.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => registrarEvento()}
              disabled={ocupado || Boolean(evento)}
              title={
                evento
                  ? "Incidencia guardada en el servidor"
                  : "Guardar la falla para seguimiento y despacho"
              }
              className={`h-8 text-[10.5px] font-bold uppercase rounded-none gap-1.5 ${
                evento
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 disabled:opacity-100"
                  : "border-slate-300 text-slate-700"
              }`}
            >
              {guardando ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : evento ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {guardando ? "Registrando..." : evento ? "Registrada" : "Registrar falla"}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => exportar("kml")}
              disabled={ocupado || !coordenadas}
              title="Registrar si hace falta y descargar KML con el punto y la traza"
              className="h-8 text-[10.5px] font-bold uppercase rounded-none bg-[#0085c8] hover:bg-[#026aa2] text-white gap-1.5"
            >
              {exportando === "kml" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {exportando === "kml" ? "Exportando..." : "Exportar KML"}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => exportar("geojson")}
              disabled={ocupado || !coordenadas}
              className="text-[10px] text-slate-500 hover:text-[#0085c8] underline disabled:opacity-50 disabled:no-underline"
            >
              Exportar GeoJSON (app móvil)
            </button>
            <span className="text-[9.5px] text-slate-400">Exportar registra la falla</span>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={desactivar}
            className="mt-1 w-full h-8 text-[11px] font-bold uppercase rounded-none bg-red-600 hover:bg-red-700 text-white gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Desactivar OTDR / Limpiar Marca
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * Ventana flotante de OTDR activo.
 * Se superpone al mapa y a los diagramas con la misma jerarquía visual que la
 * ventana de "pasar luz" (TraceInspectorIsland, z-[560000]). Cerrar o pulsar
 * "Desactivar OTDR" limpia el punto rojo y las capas del evento en el mapa.
 * Permite registrar la incidencia en backend y exportarla en KML/GeoJSON.
 */
export const OtdrResultPopupIsland: React.FC<OtdrResultPopupIslandProps> = ({
  payload,
  onClose,
}) => {
  if (!payload) return null
  const clave = `${payload.cableId ?? payload.cableNombre}-${payload.distanciaM}-${
    payload.coordFalla ? payload.coordFalla.join(",") : ""
  }`
  return <OtdrResultContent key={clave} payload={payload} onClose={onClose} />
}
