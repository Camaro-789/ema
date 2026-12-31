/**
 * otdr.ts
 * Motor OTDR del mapa (cálculo topológico, localización de falla, capas de
 * marca y pulso rojo).
 */
import type { Feature, LineString, Point } from 'geojson'
import type { GeoJSONSource, Map as MaplibreMap } from 'maplibre-gl'
import { currentProject } from '@/lib/project/currentProject'
import { showToast } from '@/lib/ui/toast'
import { FTTHCategoriasMapa } from './categorias'
import { isLineCoords, isPointCoords, type InstProps, type MapFeature, type MapFeatureProps, type MapaIslandsApi } from './types'

export interface OtdrDeps {
  getMap: () => MaplibreMap | null | undefined
  getFeatures: () => MapFeature[]
  parseInstProps: (raw: unknown) => InstProps
  getIslands: () => MapaIslandsApi | null | undefined
}

export interface OtdrNodoRef {
  id: number
  categoria: string
  etiqueta: string
  numero: number | string
}

export interface OtdrPosteRef {
  id: number
  numero: number | string
  distanciaM: number
  etiqueta: string
}

export interface OtdrCableInfo {
  id: number
  nombre: string
  lado: 'entrada' | 'salida'
  extremo_A_id: number
  extremo_B_id: number
}

export interface OtdrCalculo {
  cableId: number
  cableNombre: string
  distanciaM: number
  totalM: number
  coordFalla: number[]
  excedeLongitud: boolean
  postePrev: OtdrPosteRef | null
  posteNext: OtdrPosteRef | null
  atenuacionEstimadaDb: number
  rutaRecorrida: number[][]
  extremoA: OtdrNodoRef | null
  extremoB: OtdrNodoRef | null
  extremoInicio: OtdrNodoRef | null
  extremoFin: OtdrNodoRef | null
  medicionDesde: OtdrNodoRef | null
  referencia: {
    extremoA: OtdrNodoRef | null
    extremoB: OtdrNodoRef | null
    extremoInicio: OtdrNodoRef | null
    extremoFin: OtdrNodoRef | null
    medicionDesde: OtdrNodoRef | null
    direccion: string
    postePrev: OtdrPosteRef | null
    posteNext: OtdrPosteRef | null
  }
}

export interface OtdrMotor {
  calcularEventoOTDR: (
    cableId: number | string,
    distanciaM: number,
    desdeNodoId?: number | string | null,
    dirHint?: string | null
  ) => OtdrCalculo | null
  localizarEventoOTDR: (
    cableId: number | string,
    distanciaM: number,
    desdeNodoId?: number | string | null,
    dirHint?: string | null
  ) => OtdrCalculo | null
  limpiarEventoOTDR: () => void
  obtenerCablesDeNodo: (nodoId: number | string) => OtdrCableInfo[]
  abrirHerramientaOTDRGlobal: () => void
  abrirModalOtdrCable: (props: MapFeatureProps, instProps: InstProps) => void
  iniciarPulsoOtdr: (map: MaplibreMap, layerId: string) => void
  detenerPulsoOtdr: () => void
}

function parsePropsSafe(raw: unknown): InstProps {
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw || '{}')
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as InstProps)
        : {}
    } catch {
      return {}
    }
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as InstProps) : {}
}

export function crearOtdrMapa(deps: OtdrDeps): OtdrMotor {
  const getFeatures = (): MapFeature[] => deps.getFeatures() || []
  let _otdrPulseFrame: number | null = null

  function _refNodoOtdr(nodoId: number | string | null | undefined): OtdrNodoRef | null {
    if (nodoId == null || nodoId === '') return null
    const id = Number(nodoId)
    if (!Number.isFinite(id)) return null
    const feat = getFeatures().find((f) => Number(f.id || f.properties?.id) === id)
    if (!feat || !feat.properties) {
      return { id, categoria: '', etiqueta: `Nodo #${id}`, numero: id }
    }
    const p = feat.properties
    const inst = deps.parseInstProps(p.propiedades_instancia)
    const categoria = String(p.categoria || '').toLowerCase()
    const etiqueta = String(inst.name || inst.nombre || p.tipo_nombre || categoria || 'Nodo')
    const numero = p.numero != null ? p.numero : feat.id != null ? feat.id : (p.id ?? id)
    return { id: Number(feat.id || p.id || id), categoria, etiqueta, numero }
  }

  function _detenerPulsoOtdr(): void {
    if (_otdrPulseFrame != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(_otdrPulseFrame)
    }
    _otdrPulseFrame = null
  }

  function _iniciarPulsoOtdr(map: MaplibreMap, layerId: string): void {
    _detenerPulsoOtdr()
    if (!map || !map.getLayer(layerId)) return
    const pulseId = layerId
    const pointId = 'ftth-otdr-point-layer'
    const glowId = 'ftth-otdr-glow-layer'
    const pintar = (
      capa: string,
      propiedad: 'circle-radius' | 'circle-opacity' | 'circle-stroke-opacity',
      valor: number
    ) => {
      try {
        if (map.getLayer(capa)) map.setPaintProperty(capa, propiedad, valor)
      } catch {
        /* capa retirada durante el cambio de estilo */
      }
    }
    const duracion = 1300
    const inicio =
      typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()
    const paso = (ahora: number) => {
      if (!map.getLayer(pulseId)) {
        _otdrPulseFrame = null
        return
      }
      const transcurrido = Math.max(0, ahora - inicio)
      const t = (transcurrido % duracion) / duracion
      const opacidad = Math.pow(1 - t, 0.75)
      pintar(pulseId, 'circle-radius', 10 + 34 * t)
      pintar(pulseId, 'circle-opacity', 0.28 * opacidad)
      pintar(pulseId, 'circle-stroke-opacity', 0.95 * opacidad)
      const latido = 0.5 - 0.5 * Math.cos(2 * Math.PI * t)
      pintar(pointId, 'circle-radius', 8 + 3.5 * latido)
      pintar(glowId, 'circle-radius', 16 + 8 * latido)
      pintar(glowId, 'circle-opacity', 0.28 + 0.16 * latido)
      if (typeof map.triggerRepaint === 'function') map.triggerRepaint()
      _otdrPulseFrame = requestAnimationFrame(paso)
    }
    _otdrPulseFrame = requestAnimationFrame(paso)
  }

  function _distanciaGeoMetros(p1: number[], p2: number[]): number {
    if (!p1 || !p2) return 0
    const rad = Math.PI / 180
    const R = 6371000
    const dLat = (p2[1] - p1[1]) * rad
    const dLon = (p2[0] - p1[0]) * rad
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  }

  function obtenerCablesDeNodo(nodoId: number | string): OtdrCableInfo[] {
    const nid = Number(nodoId)
    const nodoFeat = getFeatures().find((f) => Number(f.id || f.properties?.id) === nid)
    const posteRefId = nodoFeat?.properties ? Number(nodoFeat.properties.poste_ref_id) : null

    return getFeatures()
      .filter((f) => {
        if (!f?.properties || f.properties.categoria !== 'cables') return false
        const p = f.properties
        const inst = parsePropsSafe(p.propiedades_instancia)
        const extA = Number(p.extremo_A_id || inst.extremo_A_id)
        const extB = Number(p.extremo_B_id || inst.extremo_B_id)
        if (extA === nid || extB === nid) return true
        if (posteRefId && (extA === posteRefId || extB === posteRefId)) return true
        if (
          posteRefId &&
          Array.isArray(inst.postes_intermedios) &&
          inst.postes_intermedios.map(Number).includes(posteRefId)
        ) {
          return true
        }
        return false
      })
      .map((f) => {
        const p = f.properties || {}
        const inst = parsePropsSafe(p.propiedades_instancia)
        const extA = Number(p.extremo_A_id || inst.extremo_A_id)
        const extB = Number(p.extremo_B_id || inst.extremo_B_id)
        let lado: 'entrada' | 'salida' = 'entrada'
        if (extA === nid || (posteRefId && extA === posteRefId)) lado = 'salida'
        return {
          id: Number(f.id || p.id),
          nombre: String(inst.name || inst.nombre || p.tipo_nombre || `Cable #${f.id || p.id}`),
          lado,
          extremo_A_id: extA,
          extremo_B_id: extB,
        }
      })
  }

  function abrirHerramientaOTDRGlobal(): void {
    const cables = getFeatures().filter((f) => f.properties?.categoria === 'cables')
    if (!cables.length) {
      showToast('No hay cables de fibra óptica registrados en el proyecto activo', 'warning')
      return
    }
    const cableOpts = cables.map((c) => {
      const p = c.properties || {}
      const inst = deps.parseInstProps(p.propiedades_instancia)
      const cNom = String(inst.name || inst.nombre || p.tipo_nombre || `Cable #${c.id || p.id}`)
      let distAprox = 0
      if (c.geometry && isLineCoords(c.geometry.coordinates)) {
        const coords = c.geometry.coordinates
        for (let i = 1; i < coords.length; i++) {
          distAprox += _distanciaGeoMetros(coords[i - 1], coords[i])
        }
      }
      return { id: Number(c.id || p.id), nombre: cNom, distanciaAprox: distAprox }
    })
    const islands = deps.getIslands()
    if (islands && typeof islands.openOtdrModal === 'function') {
      islands.openOtdrModal({
        mode: 'global',
        cables: cableOpts,
        cableId: cableOpts[0]?.id,
      })
    }
  }

  function calcularEventoOTDR(
    cableId: number | string,
    distanciaM: number,
    desdeNodoId: number | string | null = null,
    dirHint: string | null = null
  ): OtdrCalculo | null {
    const feat = getFeatures().find((f) => Number(f.id || f.properties?.id) === Number(cableId))
    if (!feat?.geometry || feat.geometry.type !== 'LineString' || !isLineCoords(feat.geometry.coordinates)) {
      return null
    }
    const coords = feat.geometry.coordinates
    if (coords.length < 2 || !Array.isArray(coords[0]) || coords[0].length < 2) return null

    const props = feat.properties || {}
    const inst = parsePropsSafe(props.propiedades_instancia)

    let revertir = false
    if (desdeNodoId != null) {
      const extB = Number(props.extremo_B_id || inst.extremo_B_id)
      if (extB === Number(desdeNodoId)) {
        revertir = true
      } else {
        const nodoFeat = getFeatures().find(
          (f) => Number(f.id || f.properties?.id) === Number(desdeNodoId)
        )
        if (nodoFeat?.geometry && isPointCoords(nodoFeat.geometry.coordinates)) {
          const dInicio = _distanciaGeoMetros(nodoFeat.geometry.coordinates, coords[0])
          const dFin = _distanciaGeoMetros(nodoFeat.geometry.coordinates, coords[coords.length - 1])
          if (dFin < dInicio) revertir = true
        }
      }
    } else if (dirHint === 'right' || dirHint === 'salida') {
      revertir = false
    } else if (dirHint === 'left' || dirHint === 'entrada') {
      revertir = true
    }

    const ruta = revertir ? [...coords].reverse() : [...coords]

    let totalM = 0
    const segDists: number[] = []
    for (let i = 1; i < ruta.length; i++) {
      const d = _distanciaGeoMetros(ruta[i - 1], ruta[i])
      segDists.push(d)
      totalM += d
    }

    const distObjetivo = Math.max(0, Number(distanciaM) || 0)
    let acumulado = 0
    let coordFalla = ruta[ruta.length - 1]
    let segIdx = Math.max(0, ruta.length - 2)

    for (let i = 0; i < segDists.length; i++) {
      const segLen = segDists[i]
      if (acumulado + segLen >= distObjetivo) {
        segIdx = i
        const distEnSeg = distObjetivo - acumulado
        const ratio = segLen > 0 ? distEnSeg / segLen : 0
        coordFalla = [
          ruta[i][0] + ratio * (ruta[i + 1][0] - ruta[i][0]),
          ruta[i][1] + ratio * (ruta[i + 1][1] - ruta[i][1]),
        ]
        break
      }
      acumulado += segLen
    }

    const postes = getFeatures().filter(
      (f) => f.properties && FTTHCategoriasMapa.esPoste(f.properties.categoria)
    )
    let postePrev: MapFeature | null = null
    let posteNext: MapFeature | null = null
    let minDPrev = Infinity
    let minDNext = Infinity

    postes.forEach((p) => {
      if (!p.geometry || !isPointCoords(p.geometry.coordinates)) return
      const pCoords = p.geometry.coordinates
      const dAlPunto = _distanciaGeoMetros(coordFalla, pCoords)
      const dAlInicio = _distanciaGeoMetros(ruta[0], pCoords)
      if (dAlInicio <= distObjetivo && dAlPunto < minDPrev) {
        minDPrev = dAlPunto
        postePrev = p
      }
      if (dAlInicio > distObjetivo && dAlPunto < minDNext) {
        minDNext = dAlPunto
        posteNext = p
      }
    })

    const buildPosteRef = (poste: MapFeature | null, dist: number): OtdrPosteRef | null => {
      if (!poste) return null
      const pProps = poste.properties || {}
      const instP = parsePropsSafe(pProps.propiedades_instancia)
      const pid = Number(poste.id || pProps.id)
      const numero = (instP.numero ?? pProps.numero ?? poste.id ?? pid) as number | string
      return {
        id: pid,
        numero,
        distanciaM: dist,
        etiqueta: _refNodoOtdr(pid)?.etiqueta || '',
      }
    }

    const attEstimadaDb = (distObjetivo / 1000.0) * 0.35
    const extremoA = _refNodoOtdr((props.extremo_A_id ?? inst.extremo_A_id) as number | string | null)
    const extremoB = _refNodoOtdr((props.extremo_B_id ?? inst.extremo_B_id) as number | string | null)
    const extremoInicio = revertir ? extremoB : extremoA
    const extremoFin = revertir ? extremoA : extremoB
    const medicionDesde = _refNodoOtdr(desdeNodoId)
    const postePrevRef = buildPosteRef(postePrev, minDPrev)
    const posteNextRef = buildPosteRef(posteNext, minDNext)

    return {
      cableId: Number(cableId),
      cableNombre: String(inst.name || inst.nombre || props.tipo_nombre || `Cable #${cableId}`),
      distanciaM: distObjetivo,
      totalM,
      coordFalla,
      excedeLongitud: distObjetivo > totalM,
      postePrev: postePrevRef,
      posteNext: posteNextRef,
      atenuacionEstimadaDb: Number(attEstimadaDb.toFixed(2)),
      rutaRecorrida: ruta.slice(0, segIdx + 1).concat([coordFalla]),
      extremoA,
      extremoB,
      extremoInicio,
      extremoFin,
      medicionDesde,
      referencia: {
        extremoA,
        extremoB,
        extremoInicio,
        extremoFin,
        medicionDesde,
        direccion: revertir ? 'B→A' : 'A→B',
        postePrev: postePrevRef,
        posteNext: posteNextRef,
      },
    }
  }

  function localizarEventoOTDR(
    cableId: number | string,
    distanciaM: number,
    desdeNodoId: number | string | null = null,
    dirHint: string | null = null
  ): OtdrCalculo | null {
    const res = calcularEventoOTDR(cableId, distanciaM, desdeNodoId, dirHint)
    if (!res) {
      showToast('No se encontró el cable para el cálculo OTDR', 'error')
      return null
    }

    const map = deps.getMap()
    if (!map) return res

    const srcId = 'ftth-otdr-source'
    const pointLayerId = 'ftth-otdr-point-layer'
    const glowLayerId = 'ftth-otdr-glow-layer'
    const lineLayerId = 'ftth-otdr-line-layer'

    const geoData: GeoJSON.FeatureCollection<Point | LineString> = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: res.coordFalla },
          properties: {
            tipo: 'evento_falla',
            titulo: `OTDR: ${res.distanciaM.toFixed(1)} m`,
            cable: res.cableNombre,
          },
        } satisfies Feature<Point>,
        {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: res.rutaRecorrida },
          properties: { tipo: 'traza_otdr' },
        } satisfies Feature<LineString>,
      ],
    }

    const existingSrc = map.getSource(srcId) as GeoJSONSource | undefined
    if (existingSrc) {
      existingSrc.setData(geoData)
    } else {
      map.addSource(srcId, { type: 'geojson', data: geoData })
    }

    if (!map.getLayer(lineLayerId)) {
      map.addLayer({
        id: lineLayerId,
        type: 'line',
        source: srcId,
        filter: ['==', ['get', 'tipo'], 'traza_otdr'],
        paint: {
          'line-color': '#ef4444',
          'line-width': 4.5,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.95,
        },
      })
    } else {
      map.setLayoutProperty(lineLayerId, 'visibility', 'visible')
    }

    if (!map.getLayer(glowLayerId)) {
      map.addLayer({
        id: glowLayerId,
        type: 'circle',
        source: srcId,
        filter: ['==', ['get', 'tipo'], 'evento_falla'],
        paint: {
          'circle-radius': 18,
          'circle-color': '#ef4444',
          'circle-opacity': 0.35,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#b91c1c',
        },
      })
    } else {
      map.setLayoutProperty(glowLayerId, 'visibility', 'visible')
    }

    const pulseLayerId = 'ftth-otdr-pulse-layer'
    if (!map.getLayer(pulseLayerId)) {
      map.addLayer({
        id: pulseLayerId,
        type: 'circle',
        source: srcId,
        filter: ['==', ['get', 'tipo'], 'evento_falla'],
        paint: {
          'circle-radius': 12,
          'circle-color': '#ef4444',
          'circle-opacity': 0.32,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ef4444',
          'circle-stroke-opacity': 0.9,
        },
      })
    } else {
      map.setLayoutProperty(pulseLayerId, 'visibility', 'visible')
    }

    if (!map.getLayer(pointLayerId)) {
      map.addLayer({
        id: pointLayerId,
        type: 'circle',
        source: srcId,
        filter: ['==', ['get', 'tipo'], 'evento_falla'],
        paint: {
          'circle-radius': 8,
          'circle-color': '#dc2626',
          'circle-stroke-width': 3,
          'circle-stroke-color': '#ffffff',
        },
      })
    } else {
      map.setLayoutProperty(pointLayerId, 'visibility', 'visible')
    }
    _iniciarPulsoOtdr(map, pulseLayerId)

    map.flyTo({
      center: [res.coordFalla[0], res.coordFalla[1]],
      zoom: 18.5,
      duration: 1000,
    })

    let detalleUbicacion = ''
    if (res.postePrev && res.posteNext) {
      detalleUbicacion = `Entre Poste #${res.postePrev.numero} (a ${res.postePrev.distanciaM.toFixed(1)} m) y Poste #${res.posteNext.numero}`
    } else if (res.postePrev) {
      detalleUbicacion = `A ${res.postePrev.distanciaM.toFixed(1)} m del Poste #${res.postePrev.numero}`
    } else if (res.posteNext) {
      detalleUbicacion = `A ${res.posteNext.distanciaM.toFixed(1)} m antes del Poste #${res.posteNext.numero}`
    } else {
      detalleUbicacion = `Punto GPS: ${res.coordFalla[1].toFixed(6)}, ${res.coordFalla[0].toFixed(6)}`
    }

    const islands = deps.getIslands()
    if (islands && typeof islands.openOtdrResult === 'function') {
      islands.openOtdrResult({
        proyectoId: Number(
          currentProject.getId() ||
            (window.localStorage && localStorage.getItem('fibermap-project-id')) ||
            1
        ),
        coordFalla: res.coordFalla,
        cableId: res.cableId,
        cableNombre: res.cableNombre,
        distanciaM: res.distanciaM,
        longitudCableM: res.totalM,
        detalleUbicacion,
        atenuacionEstimadaDb: res.atenuacionEstimadaDb,
        postePrev: res.postePrev,
        posteNext: res.posteNext,
        excedeLongitud: res.excedeLongitud,
        ruta: res.rutaRecorrida,
        referencia: res.referencia,
      })
    }

    showToast(
      `🎯 Evento OTDR localizado a ${res.distanciaM.toFixed(1)} m [${detalleUbicacion}]`,
      'warning'
    )

    return res
  }

  function limpiarEventoOTDR(): void {
    _detenerPulsoOtdr()
    const islands = deps.getIslands()
    if (islands && typeof islands.closeOtdrResult === 'function') islands.closeOtdrResult()
    const map = deps.getMap()
    if (!map) return
    const srcId = 'ftth-otdr-source'
    const pointLayerId = 'ftth-otdr-point-layer'
    const glowLayerId = 'ftth-otdr-glow-layer'
    const pulseLayerId = 'ftth-otdr-pulse-layer'
    const lineLayerId = 'ftth-otdr-line-layer'

    if (map.getLayer(pointLayerId)) map.setLayoutProperty(pointLayerId, 'visibility', 'none')
    if (map.getLayer(glowLayerId)) map.setLayoutProperty(glowLayerId, 'visibility', 'none')
    if (map.getLayer(pulseLayerId)) map.setLayoutProperty(pulseLayerId, 'visibility', 'none')
    if (map.getLayer(lineLayerId)) map.setLayoutProperty(lineLayerId, 'visibility', 'none')
    const src = map.getSource(srcId) as GeoJSONSource | undefined
    if (src) src.setData({ type: 'FeatureCollection', features: [] })
  }

  function abrirModalOtdrCable(props: MapFeatureProps, instProps: InstProps): void {
    const cId = Number(props.id)
    const cNom = String(instProps?.name || instProps?.nombre || props.tipo_nombre || `Cable #${cId}`)
    const extA = instProps.extremo_A_id || props.extremo_A_id || null
    const extB = instProps.extremo_B_id || props.extremo_B_id || null
    const islands = deps.getIslands()
    if (islands && typeof islands.openOtdrModal === 'function') {
      islands.openOtdrModal({ mode: 'cable', cableId: cId, cableNombre: cNom, extA, extB })
    }
  }

  return {
    calcularEventoOTDR,
    localizarEventoOTDR,
    limpiarEventoOTDR,
    obtenerCablesDeNodo,
    abrirHerramientaOTDRGlobal,
    abrirModalOtdrCable,
    iniciarPulsoOtdr: _iniciarPulsoOtdr,
    detenerPulsoOtdr: _detenerPulsoOtdr,
  }
}

export const FTTHOtdrMapa = Object.freeze({ crear: crearOtdrMapa })
