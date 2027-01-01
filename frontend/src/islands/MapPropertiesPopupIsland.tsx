import React, { useEffect, useState } from "react"
import { PopupShell } from "@/components/ui/popup-shell"
import { Z_CLASS } from "@/lib/ui/zLayers"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  IconBranch as GitBranch,
  IconMapPin as MapPin,
  IconEdit as Pencil,
} from "@/lib/ui/icons"
import { legacy } from "@/lib/legacy/contracts"
import { getMap } from "@/lib/map/mapService"

export interface MapPropertiesPopupTag {
  label: string
  color: string
}

export interface MapPropertiesPopupPayload {
  id: number | string
  cat: string
  nombre: string
  numero: number | string
  estadoTexto: string
  estadoColor: string
  tipoHubTexto?: string
  coordsLabel?: string
  tags?: MapPropertiesPopupTag[]
  obs?: string
  hasDiagram: boolean
  tipoNombre?: string
  lng: number
  lat: number
}

interface MapPropertiesPopupIslandProps {
  payload: MapPropertiesPopupPayload | null
  onClose: () => void
}

const CAT_ICONS: Record<string, string> = {
  poste: "assets/icons/poste.svg",
  cajanap: "assets/icons/cajanap.svg",
  manga: "assets/icons/manga.svg",
  armario: "assets/icons/armario.svg",
  cables: "assets/icons/cables.svg",
  ducto: "assets/icons/ducto.svg",
  luminaria: "assets/icons/luminaria.svg",
  odf: "assets/icons/odf.svg",
  olt: "assets/icons/olt.svg",
  switches: "assets/icons/switches.svg",
  splitter: "assets/icons/splitter.svg",
  cliente: "assets/icons/cliente.svg",
  inmueble: "assets/icons/cliente.svg",
  abonado: "assets/icons/cliente.svg",
}

export const MapPropertiesPopupIsland: React.FC<MapPropertiesPopupIslandProps> = ({
  payload,
  onClose,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!payload) return
    const map = getMap()
    const actualizar = () => {
      if (map && typeof map.project === "function") {
        const p = map.project([payload.lng, payload.lat])
        if (p) {
          setPos({ x: p.x, y: p.y })
          return
        }
      }
      setPos({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
    }
    const raf = requestAnimationFrame(actualizar)
    if (map && typeof map.on === "function") {
      map.on("move", actualizar)
      map.on("zoom", actualizar)
      map.on("resize", actualizar)
      return () => {
        cancelAnimationFrame(raf)
        map.off("move", actualizar)
        map.off("zoom", actualizar)
        map.off("resize", actualizar)
      }
    }
    return () => cancelAnimationFrame(raf)
  }, [payload])

  const activePos = payload ? pos : null
  if (!payload || !activePos) return null

  const icono = CAT_ICONS[payload.cat]
  const tags = payload.tags || []

  const abrirPropiedades = () => {
    const id = payload.id
    onClose()
    if (legacy.FTTHMapa && typeof legacy.FTTHMapa.showPropertiesModalById === "function") {
      void legacy.FTTHMapa.showPropertiesModalById(id)
    }
  }

  const abrirDiagrama = () => {
    const { id, cat, tipoNombre } = payload
    onClose()
    if (legacy.FTTHMapa && typeof legacy.FTTHMapa.abrirDiagramaGlobal === "function") {
      legacy.FTTHMapa.abrirDiagramaGlobal(id, cat, tipoNombre || cat)
    }
  }

  return (
    <PopupShell
      open
      onClose={onClose}
      x={activePos.x}
      y={activePos.y}
      anchor="bottom-center"
      width={250}
      zIndexClassName={Z_CLASS.popup}
      eyebrow={`${payload.cat} · #${payload.numero}`}
      title={payload.nombre}
      icon={
        icono ? (
          <img src={icono} alt="" className="w-3.5 h-3.5 object-contain brightness-200" />
        ) : (
          <MapPin className="w-3.5 h-3.5 text-[#38bdf8]" />
        )
      }
      closeTitle="Cerrar popup de propiedades"
      bodyClassName="p-3"
    >
      <div className="flex flex-col gap-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500">Estado:</span>
          <span
            className="inline-flex items-center gap-1.5 font-semibold"
            style={{ color: payload.estadoColor }}
          >
            <span
              className="inline-block w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: payload.estadoColor }}
            />
            {payload.estadoTexto}
          </span>
        </div>

        {payload.tipoHubTexto && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Tipo:</span>
            <span className="font-semibold text-slate-800">{payload.tipoHubTexto}</span>
          </div>
        )}

        {payload.coordsLabel && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Coordenadas:</span>
            <span className="font-mono font-medium text-slate-700 text-[10.5px]">
              {payload.coordsLabel}
            </span>
          </div>
        )}

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {tags.map((tag) => (
              <Badge
                key={tag.label}
                variant="outline"
                className="text-[10px] font-bold bg-white border-slate-300 text-slate-800 gap-1 px-1.5 py-0"
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: tag.color }}
                />
                {tag.label}
              </Badge>
            ))}
          </div>
        )}

        {payload.obs && (
          <div className="mt-1 p-2 bg-slate-50 border border-slate-200 text-slate-600 text-[11px] leading-snug break-words">
            {payload.obs}
          </div>
        )}

        <div className="flex flex-col gap-1.5 mt-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={abrirPropiedades}
            className="w-full h-7 text-[11px] font-semibold justify-center gap-1.5 border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800"
          >
            <Pencil className="w-3 h-3" /> Editar Propiedades
          </Button>
          {payload.hasDiagram && (
            <Button
              type="button"
              size="sm"
              onClick={abrirDiagrama}
              className="w-full h-7 text-[11px] font-semibold justify-center gap-1.5 bg-[#09192d] hover:bg-slate-800 text-white"
            >
              <GitBranch className="w-3 h-3" /> Abrir Diagrama
            </Button>
          )}
        </div>
      </div>
    </PopupShell>
  )
}
