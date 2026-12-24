import React, { useEffect, useRef, useState } from "react"
import { Crosshair, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatearCoordenada, parsearCoordenadas } from "@/lib/map/coordinates"

interface Marcador {
  remove: () => void
}

function toast(texto: string, tipo: "info" | "error" | "success" = "info"): void {
  const w = window as any
  if (typeof w.FTTHTipos?.showToast === "function") w.FTTHTipos.showToast(texto, tipo)
}

export const CoordinateSearchIsland: React.FC = () => {
  const [texto, setTexto] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [ultima, setUltima] = useState<string | null>(null)
  const marcadorRef = useRef<Marcador | null>(null)

  useEffect(() => {
    return () => {
      marcadorRef.current?.remove()
      marcadorRef.current = null
    }
  }, [])

  const buscar = (event: React.SyntheticEvent) => {
    event.preventDefault()
    const coord = parsearCoordenadas(texto)
    if (!coord) {
      setError("Escribe dos coordenadas válidas: latitud, longitud (ej. 7.766, -72.225).")
      return
    }
    const map = (window as any).map
    if (!map || typeof map.flyTo !== "function") {
      setError("El mapa aún no está listo para buscar coordenadas.")
      return
    }

    setError(null)
    const zoom = Math.max(Number(map.getZoom?.() || 15), 18)
    map.flyTo({ center: [coord.lon, coord.lat], zoom, essential: true })

    marcadorRef.current?.remove()
    marcadorRef.current = null
    const maplibre = (window as any).maplibregl
    if (maplibre && typeof maplibre.Marker === "function") {
      try {
        const marker = new maplibre.Marker({ color: "#0085c8" })
          .setLngLat([coord.lon, coord.lat])
          .addTo(map)
        marcadorRef.current = marker
      } catch {
        // Si el mapa cambia de estilo durante la búsqueda, el centro sigue siendo válido.
      }
    }

    const resumen = formatearCoordenada(coord)
    setUltima(resumen)
    toast(`Coordenada localizada: ${resumen}`, "success")
  }

  const limpiar = () => {
    setTexto("")
    setError(null)
    setUltima(null)
    marcadorRef.current?.remove()
    marcadorRef.current = null
  }

  return (
    <form
      onSubmit={buscar}
      className="flex w-full max-w-[560px] flex-col"
      role="search"
      aria-label="Buscar coordenadas en el mapa"
    >
      <div className="flex h-9 w-full items-center gap-1.5 border border-slate-200 bg-slate-50 px-2">
        <Crosshair className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        <label htmlFor="coordinate-search-input" className="sr-only">
          Buscar coordenadas
        </label>
        <Input
          id="coordinate-search-input"
          type="search"
          value={texto}
          onChange={(event) => {
            setTexto(event.target.value)
            if (error) setError(null)
          }}
          placeholder="Buscar coordenadas (lat, lon): 7.766, -72.225"
          autoComplete="off"
          spellCheck={false}
          className="h-7 flex-1 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-0"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "coordinate-search-error" : undefined}
        />
        {texto && (
          <Button
            type="button"
            variant="ghost"
            size="iconSm"
            className="h-7 w-7 text-slate-500 hover:text-slate-800"
            onClick={limpiar}
            title="Limpiar búsqueda de coordenadas"
            aria-label="Limpiar búsqueda de coordenadas"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          onClick={(event) => buscar(event)}
          className="h-7 gap-1 px-2.5 text-[11px]"
          title="Buscar y centrar el mapa en la coordenada"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          Buscar
        </Button>
      </div>
      {error && (
        <span
          id="coordinate-search-error"
          role="alert"
          className="mt-1 bg-white px-1 text-[10.5px] font-medium text-red-600"
        >
          {error}
        </span>
      )}
      {!error && ultima && (
        <span className="mt-1 bg-white px-1 text-[10.5px] text-slate-500">
          Última coordenada: {ultima}
        </span>
      )}
    </form>
  )
}
