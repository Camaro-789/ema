import React, { useEffect, useRef } from "react"
import * as maplibregl from "maplibre-gl"
import type { FeatureCollection } from "geojson"
import "maplibre-gl/dist/maplibre-gl.css"
import { useApp } from "@/context/AppContext"
import { MousePointer, MapPin, Box, Spline, X, Cable } from "lucide-react"

export const MapView: React.FC = () => {
  const mapContainer = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef<maplibregl.Marker[]>([])

  const {
    currentProject,
    features,
    activeTool,
    setSelectedFeature,
    openCreationModal,
    setInsideBoxId,
    cableStartNode,
    setCableStartNode,
    setCableEndNode,
    setIsCreatingCable,
  } = useApp()

  // 1. Inicializar Mapa MapLibre GL
  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return

    const initialLon = currentProject?.center_lon ?? -72.228
    const initialLat = currentProject?.center_lat ?? 7.766
    const initialZoom = currentProject?.zoom_level ?? 15

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: [
              "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
            ],
            tileSize: 256,
            attribution: "&copy; OpenStreetMap Contributors",
          },
        },
        layers: [
          {
            id: "osm-tiles",
            type: "raster",
            source: "osm",
            minzoom: 0,
            maxzoom: 19,
          },
        ],
      },
      center: [initialLon, initialLat],
      zoom: initialZoom,
    })

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "top-right")
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left")

    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // 2. Centrar mapa si el proyecto cambia
  useEffect(() => {
    const map = mapRef.current
    if (!map || !currentProject) return

    if (currentProject.center_lat && currentProject.center_lon) {
      map.flyTo({
        center: [currentProject.center_lon, currentProject.center_lat],
        zoom: currentProject.zoom_level || 15,
        essential: true,
      })
    }
  }, [currentProject])

  // 3. Manejar clics sobre el mapa para herramientas de creación
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const onMapClick = (e: maplibregl.MapMouseEvent) => {
      if (activeTool === "poste") {
        openCreationModal({ lat: e.lngLat.lat, lon: e.lngLat.lng }, "poste")
      } else if (activeTool === "caja") {
        openCreationModal({ lat: e.lngLat.lat, lon: e.lngLat.lng }, "cajanap")
      } else if (activeTool === "select") {
        setSelectedFeature(null)
      }
    }

    map.on("click", onMapClick)
    return () => {
      map.off("click", onMapClick)
    }
  }, [activeTool, openCreationModal, setSelectedFeature])

  // 4. Renderizar Capas de Cables (LineStrings) y Marcadores de Nodos
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []

    const cableFeatures = features.filter((f) => f.geometry.type === "LineString")
    const pointFeatures = features.filter((f) => f.geometry.type === "Point")

    // A) Capa Vectorial de Cables en MapLibre GL
    const cablesGeoJson: FeatureCollection = {
      type: "FeatureCollection",
      features: cableFeatures.map((c) => ({
        type: "Feature",
        geometry: c.geometry,
        properties: {
          id: c.properties.id,
          tipo_nombre: c.properties.tipo_nombre || "Cable Óptico",
          color: c.properties.color || "#0284c7",
          fibras: c.properties.propiedades_tipo?.fibras || 12,
        },
      })),
    }

    const updateCablesLayer = () => {
      if (!map.isStyleLoaded()) return

      const sourceId = "ftth-cables-source"
      const layerId = "ftth-cables-layer"
      const casingLayerId = "ftth-cables-casing"

      const existingSource = map.getSource(sourceId) as maplibregl.GeoJSONSource
      if (existingSource) {
        existingSource.setData(cablesGeoJson)
      } else {
        map.addSource(sourceId, {
          type: "geojson",
          data: cablesGeoJson,
        })

        // Sombra / Borde exterior
        map.addLayer({
          id: casingLayerId,
          type: "line",
          source: sourceId,
          layout: {
            "line-join": "round",
            "line-cap": "round",
          },
          paint: {
            "line-color": "#09192d",
            "line-width": 6,
            "line-opacity": 0.5,
          },
        })

        // Línea central de fibra
        map.addLayer({
          id: layerId,
          type: "line",
          source: sourceId,
          layout: {
            "line-join": "round",
            "line-cap": "round",
          },
          paint: {
            "line-color": ["get", "color"],
            "line-width": 4,
            "line-opacity": 0.95,
          },
        })

        map.on("click", layerId, (e) => {
          if (!e.features || e.features.length === 0) return
          const featId = e.features[0].properties.id
          const found = features.find((f) => f.properties.id === Number(featId))
          if (found) {
            setSelectedFeature(found)
          }
        })

        map.on("mouseenter", layerId, () => {
          map.getCanvas().style.cursor = "pointer"
        })
        map.on("mouseleave", layerId, () => {
          map.getCanvas().style.cursor = ""
        })
      }
    }

    if (map.isStyleLoaded()) {
      updateCablesLayer()
    } else {
      map.once("styledata", updateCablesLayer)
    }

    // B) Marcadores de Nodos (Postes, Cajas, Armarios, Mufas)
    pointFeatures.forEach((point) => {
      const pCoords = point.geometry.coordinates
      if (!pCoords || pCoords.length < 2) return

      const props = point.properties
      const cat = (props.categoria || "").toLowerCase()
      const isCableStart = cableStartNode?.properties.id === props.id

      const elDiv = document.createElement("div")
      elDiv.className = `cursor-pointer transition-transform hover:scale-125 select-none ${
        isCableStart ? "ring-4 ring-purple-400 ring-offset-2 ring-offset-slate-900 rounded scale-110" : ""
      }`

      let bgColor = "#d97706" // poste
      let icon = "P"
      let badgeLabel = props.numero != null ? `${props.numero}` : `${props.id}`

      if (cat === "cajanap") {
        bgColor = "#2563eb"
        icon = "NAP"
      } else if (cat === "manga" || cat === "mufa") {
        bgColor = "#059669"
        icon = "MUF"
      } else if (cat === "armario" || cat === "olt") {
        bgColor = "#7c3aed"
        icon = "OLT"
      }

      elDiv.innerHTML = `
        <div style="background-color: ${bgColor};" class="text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow-lg border border-white flex items-center gap-1">
          <span class="opacity-90">${icon}</span>
          <span>#${badgeLabel}</span>
        </div>
      `

      elDiv.addEventListener("click", (ev) => {
        ev.stopPropagation()
        if (activeTool === "cable") {
          if (!cableStartNode) {
            setCableStartNode(point)
          } else if (cableStartNode.properties.id !== point.properties.id) {
            setCableEndNode(point)
            setIsCreatingCable(true)
          }
          return
        }
        setSelectedFeature(point)
      })

      elDiv.addEventListener("dblclick", (ev) => {
        ev.stopPropagation()
        if (cat === "cajanap" || cat === "manga" || cat === "mufa" || cat === "armario" || cat === "olt") {
          setInsideBoxId(props.id)
        }
      })

      const marker = new maplibregl.Marker({ element: elDiv })
        .setLngLat([pCoords[0], pCoords[1]])
        .addTo(map)

      markersRef.current.push(marker)
    })
  }, [features, activeTool, cableStartNode, setSelectedFeature, setInsideBoxId, setCableStartNode, setCableEndNode, setIsCreatingCable])

  const getToolIcon = () => {
    switch (activeTool) {
      case "poste":
        return <MapPin className="w-3.5 h-3.5 text-amber-400" />
      case "caja":
        return <Box className="w-3.5 h-3.5 text-blue-400" />
      case "cable":
        return <Spline className="w-3.5 h-3.5 text-purple-400" />
      default:
        return <MousePointer className="w-3.5 h-3.5 text-slate-300" />
    }
  }

  return (
    <div className="relative flex-1 h-[calc(100vh-48px)] bg-slate-950 overflow-hidden">
      <div ref={mapContainer} className="w-full h-full" />

      {/* Indicador de Herramienta Activa */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <div className="bg-slate-900/90 text-slate-100 border border-slate-700/80 px-3 py-1.5 rounded-lg shadow-xl backdrop-blur-xs flex items-center gap-2 text-xs">
          {getToolIcon()}
          <span className="text-slate-400">Modo:</span>
          <span className="font-semibold capitalize text-white">{activeTool}</span>
        </div>

        <div className="bg-slate-900/90 text-slate-300 border border-slate-700/80 px-2.5 py-1.5 rounded-lg shadow-xl backdrop-blur-xs text-xs font-mono">
          {features.length} elementos
        </div>
      </div>

      {/* Banner interactivo cuando la herramienta Cable está activa */}
      {activeTool === "cable" && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 bg-slate-900/95 border border-purple-500/40 text-slate-100 px-4 py-2 rounded-xl shadow-2xl backdrop-blur-md flex items-center gap-3 text-xs animate-in fade-in-0 duration-200">
          <Cable className="w-4 h-4 text-purple-400 animate-pulse" />
          {cableStartNode ? (
            <div className="flex items-center gap-2">
              <span>
                Extremo A: <strong className="text-purple-300">{cableStartNode.properties.categoria} #{cableStartNode.properties.numero || cableStartNode.properties.id}</strong>. Haz clic en el Poste o Caja de destino (Extremo B).
              </span>
              <button
                onClick={() => setCableStartNode(null)}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer ml-1"
                title="Cancelar selección de inicio"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span>Haz clic en el Poste o Caja donde inicia el cable (Extremo A).</span>
          )}
        </div>
      )}
    </div>
  )
}
