/**
 * map-draw.ts — Motores de dibujo sobre el mapa MapLibre activo (`getMap()`).
 *
 * Dos herramientas, sin dependencias nuevas:
 *   - `iniciarMedicion()`  → medir distancia en línea, estilo Google Maps:
 *     cursor de marcado (crosshair), un punto por clic, etiqueta con la
 *     distancia acumulada en cada vértice y total en el cursor.
 *   - `iniciarPoligono()`  → encerrar un área tipo Google Earth y devolver el
 *     polígono WGS84 al finalizar (doble clic, Enter, clic en el primer vértice
 *     o clic derecho).
 *
 * Reglas de convivencia con el motor del mapa (ftth-mapa.js):
 *   - Los listeners se registran en fase de captura sobre el contenedor `#map`
 *     y sólo actúan cuando el evento nace en el canvas (los controles de zoom,
 *     popups y nuestra propia isla siguen funcionando).
 *   - Mientras hay una herramienta activa se bloquean click/dblclick/contextmenu
 *     para que no se dispare colocación, menú contextual ni popups legacy.
 *   - El cursor se fuerza con `style.setProperty('cursor', 'crosshair',
 *     'important')`, así los `style.cursor = 'pointer'` del hover legacy no lo
 *     pisan.
 */
import type { GeoJSONSource, Map as MaplibreMap, Marker } from "maplibre-gl"
import { getMaplibre, getMap } from "@/lib/map/mapService"
import {
  anilloCerrado,
  areaAnilloM2,
  centroidePoligono,
  formatearArea,
  formatearDistancia,
  haversineM,
  longitudLineaM,
  poligonoDesdePuntos,
  type InformePolygon,
  type LngLat,
} from "./geo"

export type HerramientaRed = "ninguna" | "medir" | "poligono"

const FUENTE = "informe-dibujo-fuente"
const CAPA_RELLENO = "informe-dibujo-relleno"
const CAPA_LINEA = "informe-dibujo-linea"
const CAPA_PUNTOS = "informe-dibujo-puntos"

const TOLERANCIA_CLIC_PX = 4
const TOLERANCIA_CIERRE_PX = 10

let etiquetasActivas: Marker[] = []

export interface ControlHerramienta {
  /** Cierra el trazado y deja el dibujo visible. */
  finalizar: () => void
  /** Descarta el trazado en curso y limpia el mapa. */
  cancelar: () => void
  /** Limpia el dibujo ya finalizado (no dispara callbacks). */
  limpiar: () => void
  /** Retrocede el último punto/vértice; devuelve false si no había puntos. */
  deshacer: () => boolean
  activa: () => boolean
}

export function obtenerMapa(): MaplibreMap | null {
  const map = getMap()
  if (!map || typeof map.getCanvas !== "function" || typeof map.on !== "function") return null
  return map
}

function coordDeEvento(map: MaplibreMap, e: MouseEvent): LngLat | null {
  try {
    const canvas = map.getCanvas()
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const punto = map.unproject([e.clientX - rect.left, e.clientY - rect.top])
    if (!punto) return null
    const lon = Number(punto.lng)
    const lat = Number(punto.lat)
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
    return [lon, lat]
  } catch {
    return null
  }
}

function pantallaDeCoord(map: MaplibreMap, coord: LngLat): [number, number] | null {
  try {
    const p = map.project(coord)
    if (!p) return null
    return [Number(p.x), Number(p.y)]
  } catch {
    return null
  }
}

function distanciaPantalla(map: MaplibreMap, a: LngLat, b: LngLat): number {
  const pa = pantallaDeCoord(map, a)
  const pb = pantallaDeCoord(map, b)
  if (!pa || !pb) return Infinity
  return Math.hypot(pa[0] - pb[0], pa[1] - pb[1])
}

function ponerCursor(map: MaplibreMap, valor: string | null): void {
  try {
    const canvas = map.getCanvas()
    if (!canvas) return
    if (valor) canvas.style.setProperty("cursor", valor, "important")
    else canvas.style.removeProperty("cursor")
  } catch {
    /* canvas aún no listo */
  }
}

function limpiarEtiquetas(): void {
  for (const marcador of etiquetasActivas) {
    try {
      marcador.remove()
    } catch {
      /* marcador ya retirado */
    }
  }
  etiquetasActivas = []
}

function crearEtiqueta(
  map: MaplibreMap,
  texto: string,
  coord: LngLat,
  variante: "punto" | "total" | "area"
): void {
  const ml = getMaplibre()
  if (!ml || typeof ml.Marker !== "function") return
  const el = document.createElement("div")
  el.textContent = texto
  el.style.pointerEvents = "none"
  el.style.fontFamily = "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif"
  el.style.fontSize = "10px"
  el.style.fontWeight = "700"
  el.style.lineHeight = "1.45"
  el.style.whiteSpace = "nowrap"
  el.style.padding = "1px 5px"
  el.style.borderRadius = "0"
  el.style.border = "1px solid #0b4a6f"
  el.style.boxShadow = "2px 2px 0 rgba(11,74,111,0.35)"
  if (variante === "punto") {
    el.style.background = "#ffffff"
    el.style.color = "#0b4a6f"
  } else if (variante === "area") {
    el.style.background = "#0085c8"
    el.style.border = "1px solid #006fa8"
    el.style.color = "#ffffff"
  } else {
    el.style.background = "#09192d"
    el.style.color = "#ffffff"
  }
  try {
    const marcador = new ml.Marker({ element: el, anchor: "bottom", offset: [0, -8] })
      .setLngLat([coord[0], coord[1]])
      .addTo(map)
    etiquetasActivas.push(marcador)
  } catch {
    /* sin motor de marcadores: el trazado sigue funcionando sin etiqueta */
  }
}

// ── Fuente y capas del dibujo temporal ───────────────────────────────────────

export interface Dibujo {
  linea?: LngLat[] | null
  poligono?: LngLat[][] | null
  puntos?: LngLat[]
}

function asegurarFuente(map: MaplibreMap): boolean {
  if (!map || typeof map.addSource !== "function") return false
  try {
    if (!map.getSource(FUENTE)) {
      map.addSource(FUENTE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      })
    }
    if (!map.getLayer(CAPA_RELLENO)) {
      map.addLayer({
        id: CAPA_RELLENO,
        type: "fill",
        source: FUENTE,
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: {
          "fill-color": "#0085c8",
          "fill-opacity": 0.18,
          "fill-outline-color": "#0b4a6f",
        },
      })
    }
    if (!map.getLayer(CAPA_LINEA)) {
      map.addLayer({
        id: CAPA_LINEA,
        type: "line",
        source: FUENTE,
        filter: ["in", ["geometry-type"], ["literal", ["LineString", "Polygon"]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#0b4a6f", "line-width": 2.5 },
      })
    }
    if (!map.getLayer(CAPA_PUNTOS)) {
      map.addLayer({
        id: CAPA_PUNTOS,
        type: "circle",
        source: FUENTE,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": 6,
          "circle-color": "#ffffff",
          "circle-stroke-color": "#0b4a6f",
          "circle-stroke-width": 2.5,
        },
      })
    }
    return true
  } catch {
    return false
  }
}

function pintar(map: MaplibreMap, dibujo: Dibujo): void {
  if (!asegurarFuente(map)) return
  const features: GeoJSON.Feature[] = []
  if (dibujo.poligono && dibujo.poligono.length) {
    const anillos = dibujo.poligono
      .map((anillo) => anilloCerrado(anillo))
      .filter((anillo) => anillo.length >= 4)
    if (anillos.length) {
      features.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: anillos },
        properties: {},
      })
    }
  }
  if (dibujo.linea && dibujo.linea.length >= 2) {
    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: dibujo.linea },
      properties: {},
    })
  }
  for (const punto of dibujo.puntos || []) {
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [punto[0], punto[1]] },
      properties: {},
    })
  }
  try {
    const src = map.getSource(FUENTE) as GeoJSONSource | undefined
    if (src && typeof src.setData === "function") {
      src.setData({ type: "FeatureCollection", features })
    }
  } catch {
    /* estilo recargándose: se repinta en el siguiente movimiento */
  }
}

/** Borra capas, fuente, etiquetas y restaura el cursor del mapa. */
export function limpiarDibujo(map: MaplibreMap | null = obtenerMapa()): void {
  limpiarEtiquetas()
  if (!map) return
  try {
    for (const capa of [CAPA_PUNTOS, CAPA_LINEA, CAPA_RELLENO]) {
      if (map.getLayer(capa)) map.removeLayer(capa)
    }
    if (map.getSource(FUENTE)) map.removeSource(FUENTE)
  } catch {
    /* capas aún no creadas */
  }
  ponerCursor(map, null)
}

// ── Listeners en fase de captura (sólo si el evento nace en el canvas) ───────

interface ManejadoresCanvas {
  click?: (e: MouseEvent, coord: LngLat) => void
  dblclick?: (e: MouseEvent, coord: LngLat) => void
  contextmenu?: (e: MouseEvent, coord: LngLat) => void
  mousemove?: (e: MouseEvent, coord: LngLat) => void
}

function escucharCanvas(map: MaplibreMap, manejadores: ManejadoresCanvas): () => void {
  const contenedor = map.getContainer ? (map.getContainer() as HTMLElement) : null
  const canvas = map.getCanvas ? (map.getCanvas() as HTMLElement) : null
  if (!contenedor || !canvas) return () => {}
  const altas: Array<[string, EventListener]> = []

  const registrar = (
    tipo: "click" | "dblclick" | "contextmenu" | "mousemove",
    bloquear: boolean
  ) => {
    const fn = manejadores[tipo]
    if (!fn) return
    const listener: EventListener = (evento) => {
      const ev = evento as MouseEvent
      if (ev.target !== canvas) return
      if (bloquear) {
        ev.preventDefault()
        ev.stopPropagation()
      }
      const coord = coordDeEvento(map, ev)
      if (!coord) return
      fn(ev, coord)
    }
    contenedor.addEventListener(tipo, listener, { capture: true })
    altas.push([tipo, listener])
  }

  registrar("click", true)
  registrar("dblclick", true)
  registrar("contextmenu", true)
  registrar("mousemove", false)

  return () => {
    for (const [tipo, listener] of altas) {
      contenedor.removeEventListener(tipo, listener, { capture: true })
    }
  }
}

function escucharTeclado(manejador: (e: KeyboardEvent) => void): () => void {
  const fn = (e: KeyboardEvent) => {
    // No interceptar mientras hay un diálogo Radix abierto encima.
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
    manejador(e)
  }
  window.addEventListener("keydown", fn)
  return () => window.removeEventListener("keydown", fn)
}

// ── Herramienta 1: medir distancia en línea (estilo Google Maps) ─────────────

export interface OpcionesMedicion {
  onCambio?: (totalM: number, puntos: number) => void
  onFinalizar?: (totalM: number, puntos: number) => void
  onCancelar?: () => void
}

export function iniciarMedicion(map: MaplibreMap, opciones: OpcionesMedicion = {}): ControlHerramienta {
  const puntos: LngLat[] = []
  let cursor: LngLat | null = null
  let activa = true
  let soltarCanvas: (() => void) | null = null
  let soltarTeclado: (() => void) | null = null

  const totalDe = (lista: LngLat[]) => longitudLineaM(lista)

  function repintar(): void {
    const conCursor: LngLat[] = cursor && puntos.length ? [...puntos, cursor] : [...puntos]
    const total = totalDe(conCursor)
    pintar(map, {
      linea: conCursor.length >= 2 ? conCursor : null,
      poligono: null,
      puntos,
    })
    limpiarEtiquetas()
    let acumulado = 0
    for (let i = 1; i < puntos.length; i += 1) {
      acumulado += haversineM(puntos[i - 1], puntos[i])
      crearEtiqueta(map, formatearDistancia(acumulado), puntos[i], "punto")
    }
    if (cursor && puntos.length) {
      crearEtiqueta(map, `Total ${formatearDistancia(total)}`, cursor, "total")
    }
    opciones.onCambio?.(total, puntos.length)
  }

  function desactivar(): void {
    if (!activa) return
    activa = false
    if (soltarCanvas) {
      soltarCanvas()
      soltarCanvas = null
    }
    if (soltarTeclado) {
      soltarTeclado()
      soltarTeclado = null
    }
    ponerCursor(map, null)
  }

  function finalizar(): void {
    if (!activa) return
    const total = totalDe(puntos)
    const cantidad = puntos.length
    desactivar()
    cursor = null
    repintar()
    opciones.onFinalizar?.(total, cantidad)
  }

  function cancelar(): void {
    desactivar()
    limpiarDibujo(map)
    puntos.length = 0
    cursor = null
    opciones.onCancelar?.()
  }

  function limpiar(): void {
    desactivar()
    limpiarDibujo(map)
    puntos.length = 0
    cursor = null
  }

  function deshacer(): boolean {
    if (!activa || puntos.length === 0) return false
    puntos.pop()
    cursor = null
    repintar()
    return true
  }

  asegurarFuente(map)
  ponerCursor(map, "crosshair")

  soltarCanvas = escucharCanvas(map, {
    click: (_e, coord) => {
      const ultimo = puntos[puntos.length - 1]
      if (ultimo && distanciaPantalla(map, ultimo, coord) < TOLERANCIA_CLIC_PX) return
      puntos.push(coord)
      cursor = coord
      repintar()
    },
    dblclick: () => finalizar(),
    contextmenu: () => finalizar(),
    mousemove: (_e, coord) => {
      if (!activa) return
      cursor = coord
      repintar()
    },
  })

  soltarTeclado = escucharTeclado((e) => {
    if (e.key === "Escape") {
      e.preventDefault()
      // Esc retrocede el último punto; si ya no quedan puntos cierra la herramienta.
      if (!deshacer()) cancelar()
    } else if (e.key === "Enter") {
      e.preventDefault()
      finalizar()
    }
  })

  return {
    finalizar,
    cancelar,
    limpiar,
    deshacer,
    activa: () => activa,
  }
}

// ── Herramienta 2: área de informe (polígono estilo Google Earth) ────────────

export interface OpcionesPoligono {
  onProgreso?: (puntos: number, areaM2: number) => void
  onFinalizar: (poligono: InformePolygon, areaM2: number, puntos: number) => void
  onCancelar?: () => void
}

export function iniciarPoligono(map: MaplibreMap, opciones: OpcionesPoligono): ControlHerramienta {
  const puntos: LngLat[] = []
  let cursor: LngLat | null = null
  let activa = true
  let soltarCanvas: (() => void) | null = null
  let soltarTeclado: (() => void) | null = null

  function repintar(): void {
    const base: LngLat[] = [...puntos]
    if (cursor && puntos.length >= 2) base.push(cursor)
    const cerrado = base.length >= 3 ? anilloCerrado(base) : null
    pintar(map, {
      linea: !cerrado && base.length >= 2 ? base : null,
      poligono: cerrado ? [cerrado] : null,
      puntos,
    })
    limpiarEtiquetas()
    if (cerrado) {
      const area = areaAnilloM2(cerrado)
      const centro = centroidePoligono({ type: "Polygon", coordinates: [cerrado] })
      if (centro) crearEtiqueta(map, formatearArea(area), centro, "area")
      opciones.onProgreso?.(puntos.length, area)
    } else {
      opciones.onProgreso?.(puntos.length, 0)
    }
  }

  function desactivar(): void {
    if (!activa) return
    activa = false
    if (soltarCanvas) {
      soltarCanvas()
      soltarCanvas = null
    }
    if (soltarTeclado) {
      soltarTeclado()
      soltarTeclado = null
    }
    ponerCursor(map, null)
  }

  function finalizar(): void {
    if (!activa) return
    // Con menos de 3 vértices no hay área: se sigue esperando más clics.
    if (puntos.length < 3) return
    const poligono = poligonoDesdePuntos(puntos)
    const anillo = anilloCerrado(puntos)
    desactivar()
    cursor = null
    pintar(map, { poligono: [anillo], puntos })
    limpiarEtiquetas()
    const area = areaAnilloM2(anillo)
    const centro = centroidePoligono(poligono)
    if (centro) crearEtiqueta(map, formatearArea(area), centro, "area")
    opciones.onFinalizar(poligono, area, puntos.length)
  }

  function cancelar(): void {
    desactivar()
    limpiarDibujo(map)
    puntos.length = 0
    cursor = null
    opciones.onCancelar?.()
  }

  function limpiar(): void {
    desactivar()
    limpiarDibujo(map)
    puntos.length = 0
    cursor = null
  }

  function deshacer(): boolean {
    if (!activa || puntos.length === 0) return false
    puntos.pop()
    cursor = null
    repintar()
    return true
  }

  asegurarFuente(map)
  ponerCursor(map, "crosshair")

  soltarCanvas = escucharCanvas(map, {
    click: (_e, coord) => {
      const primero = puntos[0]
      if (
        puntos.length >= 3 &&
        primero &&
        distanciaPantalla(map, primero, coord) < TOLERANCIA_CIERRE_PX
      ) {
        finalizar()
        return
      }
      const ultimo = puntos[puntos.length - 1]
      if (ultimo && distanciaPantalla(map, ultimo, coord) < TOLERANCIA_CLIC_PX) return
      puntos.push(coord)
      cursor = coord
      repintar()
    },
    dblclick: () => finalizar(),
    contextmenu: () => finalizar(),
    mousemove: (_e, coord) => {
      if (!activa) return
      cursor = coord
      repintar()
    },
  })

  soltarTeclado = escucharTeclado((e) => {
    if (e.key === "Escape") {
      e.preventDefault()
      // Esc retrocede el último vértice; si ya no quedan vértices cierra la herramienta.
      if (!deshacer()) cancelar()
    } else if (e.key === "Enter") {
      e.preventDefault()
      finalizar()
    }
  })

  return {
    finalizar,
    cancelar,
    limpiar,
    deshacer,
    activa: () => activa,
  }
}

/** Pinta un polígono ya cerrado (sin interacción). `null` limpia el dibujo. */
export function dibujarPoligonoEstatico(map: MaplibreMap | null, poligono: InformePolygon | null): void {
  limpiarDibujo(map)
  if (!map || !poligono) return
  const anillo = anilloCerrado(poligono.coordinates?.[0] || [])
  if (anillo.length < 4) return
  pintar(map, { poligono: [anillo], puntos: anillo.slice(0, -1) })
  const centro = centroidePoligono(poligono)
  if (centro) crearEtiqueta(map, formatearArea(areaAnilloM2(anillo)), centro, "area")
  ponerCursor(map, null)
}

/** Encuadra el mapa en una lista de coordenadas (resaltar conjunto filtrado). */
export function encuadrarEnCoordenadas(map: MaplibreMap | null, coords: LngLat[], padding = 80): void {
  if (!map || !coords.length) return
  try {
    const LngLatBounds = getMaplibre()?.LngLatBounds
    if (typeof LngLatBounds !== "function") return
    const bounds = new LngLatBounds()
    for (const c of coords) bounds.extend([c[0], c[1]])
    if (bounds.isEmpty()) return
    map.fitBounds(bounds, { padding, maxZoom: 19, duration: 600 })
  } catch {
    /* mapa no listo */
  }
}
