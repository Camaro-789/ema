/**
 * colocacion.ts
 * Flujo de colocación, trazado de cables/ductos, modo mover y clic en el mapa.
 * Migrado desde `frontend/js/mapa/ftth-colocacion.js`. El estado compartido
 * (`modoActivo`, `pendingLine`, `postesIntermedios`, `rutaTrazo`,
 * `contextMenuHandled`) se inyecta en `estado` para que trazado/selección y
 * el host sigan usando los mismos objetos.
 */
import type { GeoJSONSource, MapGeoJSONFeature, MapMouseEvent, Map as MaplibreMap } from 'maplibre-gl'
import { appEvents } from '@/lib/events/appEvents'
import { layersBridge } from '@/lib/layers/layersBridge'
import { currentProject } from '@/lib/project/currentProject'
import { dialogs } from '@/lib/ui/dialogs'
import { showToast } from '@/lib/ui/toast'
import { moverFeaturesAncladasAPoste } from './anclajePoste'
import {
  isPointCoords,
  toGeoJsonFeatureCollection,
  type CablePendienteMeta,
  type InstProps,
  type MapFeature,
  type MapGeometry,
  type ModoActivo,
  type PendienteGuardarBody,
  type PendienteGuardarItem,
  type RutaPaso,
} from './types'

export interface EstadoColocacion {
  modoActivo: ModoActivo | null
  pendingLine: number[][]
  postesIntermedios: number[]
  rutaTrazo: RutaPaso[]
  contextMenuHandled: boolean
}

export type MapClickEvent = MapMouseEvent & { _layerFeature?: MapFeature | null }

interface ModoMover {
  id: number | string
  numero: number | string
  categoria: string
  nombre: string
}

interface TipoCatalogo {
  id: number | string
  nombre?: string
  nombre_id?: string
  color_mapa?: string
}

interface TiposServiceApi {
  getTipos?: (categoria: string) => Promise<TipoCatalogo[]>
  openModal?: (categoria: string) => void
}

interface RecalcCableItem {
  cable_id?: number | string
  coords?: number[][]
}

interface RecalcElementoItem {
  elemento_id?: number | string
  id?: number | string
  lon?: number | string
  lat?: number | string
}

interface MoverElementoResponse {
  cables_recalculados?: RecalcCableItem[]
  elementos_recalculados?: RecalcElementoItem[]
  feature?: {
    properties?: {
      poste_ref_id?: number | string | null
      lon?: number | string | null
      lat?: number | string | null
    }
  }
}

export interface ColocacionDeps {
  estado: EstadoColocacion
  getMap: () => MaplibreMap | null | undefined
  apiUrl: (path: string) => string
  getFeatures: () => MapFeature[]
  setFeatures: (features: MapFeature[]) => void
  cargarTodosElementos: () => Promise<void> | void
  normalizarCategoriaMapa: (cat: unknown) => string
  esCategoriaPoste: (cat: unknown) => boolean
  esCategoriaCajaManga: (cat: unknown) => boolean
  recordarPaso: (paso: { poste?: number | string | null; punto?: number[] } | null | undefined) => void
  recordarPoste: (posteId: number | string | null | undefined) => void
  pulsarElemento: (id: number | string | null | undefined, coord?: number[] | null) => void
  detenerPulsosTrazado: () => void
  showPlacementHint: (msg: string, iconCat?: string) => void
  hidePlacementHint: () => void
  updateDuctPreview: (mouseCoords?: number[]) => void
  removeDuctPreview: () => void
  showReservaPrompt: (onConfirm: (reservaVal: number) => void) => void
  featureProvisional: (
    categoria: string,
    tipoId: number | string,
    tipoNombre: string,
    color: string | undefined,
    geometry: MapGeometry
  ) => MapFeature
  addFeatureToMap: (feat: MapFeature) => void
  encolarPendiente: (
    tempId: string,
    body: PendienteGuardarBody,
    etiqueta: string,
    alGuardar?: ((feature: MapFeature) => Promise<void>) | null,
    meta?: CablePendienteMeta | null,
    color?: string | null
  ) => void
  /** Reubica en su cola el body de los pendientes de guardar anclados al elemento movido. */
  moverAncladosPendientes?: (
    elementoId: number | string,
    lon: number,
    lat: number
  ) => void
  getPendientes?: () => PendienteGuardarItem[]
  getTiposService?: () => TiposServiceApi | null | undefined
  crearAlGuardarCable: (meta: CablePendienteMeta | null) => ((feature: MapFeature) => Promise<void>) | null
}

export interface ColocacionMotor {
  activarModoColocacion: (
    categoria: string,
    tipoId: number | string,
    tipoNombre: string,
    color?: string
  ) => void
  desactivarModoColocacion: () => void
  iniciarModoMoverElemento: (feature: MapFeature | null | undefined) => void
  handleMapClick: (e: MapClickEvent) => Promise<void>
  handleMapDblClick: (e: MapMouseEvent) => void
  handleMapMouseMove: (e: MapMouseEvent) => void
  handleMapContextMenu: (e: MapMouseEvent) => void
  finishCableTraceAtPoint: (
    coords: number[] | null | undefined,
    targetNodeId?: number | string | null,
    pasoFinal?: { poste?: number | string | null; punto?: number[] } | null,
    targetNodeCategoria?: string | null
  ) => void
  colocarElemento: (
    categoria: string,
    tipoId: number | string | null | undefined,
    tipoNombre: string,
    pos: { lat: number; lon: number },
    color?: string,
    posteRefId?: number | string | null,
    extraInstProps?: InstProps
  ) => Promise<void>
  colocarDucto: (
    tipoId: number | string | null | undefined,
    tipoNombre: string,
    coords: number[][],
    color?: string,
    catOverride?: string,
    nodoFinId?: number | string | null,
    nodoInicioId?: number | string | null,
    reservaM?: number | string | null,
    postesIntermedios?: Array<number | string>,
    rutaTrazo?: RutaPaso[],
    extremoAId?: number | string | null,
    extremoBId?: number | string | null,
    reservaAM?: number | string | null,
    reservaBM?: number | string | null
  ) => Promise<void>
  agregarObjetoAlPoste: (
    categoriaTarget: string,
    posteId: number | string,
    geometry?: MapGeometry | null,
    reservaM?: number | string | null
  ) => Promise<void>
  setModoSimple: (soloUno: boolean) => void
  cancelarTrazadoCable: () => void
  cancelarColocacionPorEscape: () => boolean
  estaMoviendo: () => boolean
}

function renderedToMapFeature(feat: MapGeoJSONFeature): MapFeature {
  const propsRecord: Record<string, unknown> = {}
  if (feat.properties) {
    for (const [k, v] of Object.entries(feat.properties)) {
      propsRecord[k] = v
    }
  }
  return {
    id: feat.id,
    type: feat.type,
    geometry: feat.geometry
      ? { type: feat.geometry.type, coordinates: (feat.geometry as { coordinates?: unknown }).coordinates }
      : null,
    properties: propsRecord,
  }
}

export function crearColocacionMapa(deps: ColocacionDeps): ColocacionMotor {
  const d = deps
  const estado = d.estado
  const getMap = () => d.getMap()
  const apiUrl = (path: string) => d.apiUrl(path)
  const cargarTodosElementos = () => d.cargarTodosElementos()
  const normalizarCategoriaMapa = (cat: unknown) => d.normalizarCategoriaMapa(cat)
  const esCategoriaPoste = (cat: unknown) => d.esCategoriaPoste(cat)
  const esCategoriaCajaManga = (cat: unknown) => d.esCategoriaCajaManga(cat)
  const _esCaja = (cat: unknown) => esCategoriaCajaManga(cat)
  const _recordarPaso = (paso: { poste?: number | string | null; punto?: number[] } | null | undefined) =>
    d.recordarPaso(paso)
  const _recordarPoste = (posteId: number | string | null | undefined) => d.recordarPoste(posteId)
  const _pulsarElemento = (id: number | string | null | undefined, coord?: number[] | null) =>
    d.pulsarElemento(id, coord)
  const _detenerPulsosTrazado = () => d.detenerPulsosTrazado()
  const _featureProvisional = (
    categoria: string,
    tipoId: number | string,
    tipoNombre: string,
    color: string | undefined,
    geometry: MapGeometry
  ) => d.featureProvisional(categoria, tipoId, tipoNombre, color, geometry)
  const _addFeatureToMap = (feat: MapFeature) => d.addFeatureToMap(feat)
  const _encolarPendiente = (
    tempId: string,
    body: PendienteGuardarBody,
    etiqueta: string,
    alGuardar?: ((feature: MapFeature) => Promise<void>) | null,
    meta?: CablePendienteMeta | null,
    color?: string | null
  ) => d.encolarPendiente(tempId, body, etiqueta, alGuardar, meta, color)
  const showReservaPrompt = (onConfirm: (reservaVal: number) => void) => d.showReservaPrompt(onConfirm)

  let modoSimple = true // Por defecto: UN solo objeto; ilimitado solo si se elige.
  let maplibreClickHandled = false
  let modoMover: ModoMover | null = null
  let hoveredNodeId: number | string | null = null
  let loteColocado: string[] = [] // tempIds colocados en el lote/sesión actual

  function _getPendientes(): PendienteGuardarItem[] {
    try {
      if (typeof d.getPendientes === 'function') return d.getPendientes() || []
      return []
    } catch {
      return []
    }
  }

  function _detalleLote(tempIds: string[]): {
    items: Array<{ tempId: string; etiqueta: string; categoria: string | null }>
    totalPendientes: number
  } {
    const pendientes = _getPendientes()
    const porId = new Map(pendientes.map((item) => [String(item.tempId), item]))
    const items: Array<{ tempId: string; etiqueta: string; categoria: string | null }> = []
    for (const tempId of tempIds || []) {
      const item = porId.get(String(tempId))
      if (!item) continue
      items.push({
        tempId: item.tempId,
        etiqueta: item.etiqueta || '',
        categoria: (item.body && item.body.categoria) || null,
      })
    }
    return { items, totalPendientes: pendientes.length }
  }

  function _avisarResumenColocacion(fase: string, sigueActiva: boolean, tempIds: string[] = loteColocado): void {
    const { items, totalPendientes } = _detalleLote(tempIds)
    if (!items.length) return
    appEvents.emit('ftth:colocacion-resumen', {
      fase,
      modalidad: modoSimple ? 'simple' : 'ilimitado',
      cantidad: items.length,
      tempIds: items.map((item) => item.tempId),
      items,
      totalPendientes,
      sigueActiva: Boolean(sigueActiva),
    })
  }

  function _cerrarLoteColocacion(): void {
    if (!loteColocado.length) return
    const lote = loteColocado
    loteColocado = []
    const pendientes = _getPendientes()
    const vigentes = new Set(pendientes.map((item) => String(item.tempId)))
    const idsVigentes = lote.filter((tempId) => vigentes.has(String(tempId)))
    if (idsVigentes.length) _avisarResumenColocacion('final', false, idsVigentes)
  }

  function finishCableTraceAtPoint(
    coords: number[] | null | undefined,
    targetNodeId: number | string | null = null,
    pasoFinal: { poste?: number | string | null; punto?: number[] } | null = null,
    targetNodeCategoria: string | null = null
  ): void {
    if (!estado.modoActivo || estado.modoActivo.categoria !== 'cables' || estado.pendingLine.length === 0) return
    if (coords && Array.isArray(coords)) {
      estado.pendingLine.push(coords)
      _recordarPaso(pasoFinal || { punto: coords })
    }
    const { tipoId, tipoNombre, color, nodoInicioId, nodoInicioCategoria } = estado.modoActivo
    // Extremos del cable: NO se anclan solos a una CAJA (ver CATS_CAJA_TRAZO), así
    // el cable no «se mete solo» al diagrama de la caja donde termina/empieza.
    const extA = _esCaja(nodoInicioCategoria) ? null : (nodoInicioId ?? null)
    const extB = _esCaja(targetNodeCategoria) ? null : targetNodeId
    const lineToSave = [...estado.pendingLine]
    // La ruta física va EN ORDEN de clic: es lo que necesita el motor de fallas
    const postesRuta = [...estado.postesIntermedios]
    // La ruta paso por paso (postes + puntos libres): con esto el backend rehace
    // la geometría del cable cuando un poste se mueve.
    const rutaTrazo = estado.rutaTrazo.length >= 2 ? [...estado.rutaTrazo] : []

    _removeDuctPreview()
    estado.pendingLine = []
    estado.postesIntermedios = []
    estado.rutaTrazo = []
    desactivarModoColocacion()

    showReservaPrompt((reservaVal) => {
      showToast('Finalizando y guardando cable de fibra...', 'info')
      void colocarDucto(
        tipoId,
        tipoNombre || 'Cable',
        lineToSave,
        color,
        'cables',
        extB,
        extA,
        reservaVal,
        postesRuta,
        rutaTrazo,
        extA,
        extB, // extremo_A_id, extremo_B_id (null si el nodo es caja)
        0,
        0 // reserva_A_m, reserva_B_m (defaults, se editan luego)
      )
    })
  }

  // ── Modo Colocación ───────────────────────────────────────────────────────
  function activarModoColocacion(
    categoria: string,
    tipoId: number | string,
    tipoNombre: string,
    color = '#1d68bd'
  ): void {
    // Si venía un lote ilimitado abierto, se cierra y su resumen queda visible.
    if (loteColocado.length) _cerrarLoteColocacion()
    estado.modoActivo = { categoria, tipoId, tipoNombre, color }
    estado.pendingLine = []
    estado.postesIntermedios = [] // ruta nueva: se arranca sin postes
    estado.rutaTrazo = []
    appEvents.emit('ftth:objeto-seleccionado', { categoria })

    console.log('Modo colocación activado:', estado.modoActivo)

    const map = getMap()
    if (map) map.getCanvas().style.cursor = 'crosshair'

    const modoTxt = modoSimple ? '1 objeto' : 'varios objetos'
    showPlacementHint(
      categoria === 'ducto'
        ? `Ducto (${modoTxt}): clic para marcar puntos, doble clic para terminar`
        : `${tipoNombre} (${modoTxt}): haz clic en el mapa`,
      categoria
    )

    showToast(`Modo activo: ${tipoNombre}. Haz clic en el mapa.`, 'success')
  }

  function desactivarModoColocacion(): void {
    estado.modoActivo = null
    estado.pendingLine = []
    estado.postesIntermedios = []
    estado.rutaTrazo = []
    _detenerPulsosTrazado()
    const map = getMap()
    if (map) map.getCanvas().style.cursor = ''
    hidePlacementHint()
    appEvents.emit('ftth:objeto-seleccionado', { categoria: null })
    _cerrarLoteColocacion()
  }

  function showPlacementHint(msg: string, iconCat?: string): void {
    d.showPlacementHint(msg, iconCat)
  }

  function hidePlacementHint(): void {
    d.hidePlacementHint()
  }

  // ── Modo Mover Objeto ─────────────────────────────────────────────────────
  function iniciarModoMoverElemento(feature: MapFeature | null | undefined): void {
    if (!feature || !feature.properties) return
    const props = feature.properties
    const elemId = props.id
    if (elemId == null) return
    const numero = props.numero ?? elemId
    const categoria = String(props.categoria || '')
    modoMover = {
      id: elemId,
      numero,
      categoria,
      nombre: String(props.tipo_nombre || categoria),
    }

    const map = getMap()
    if (map) map.getCanvas().style.cursor = 'crosshair'

    showPlacementHint(
      `Moviendo ${props.tipo_nombre || categoria} #${numero}: Haz clic en la nueva ubicación del mapa`,
      categoria
    )

    showToast(`Modo Mover activo para #${numero}. Haz clic en la nueva ubicación.`, 'info')
  }

  // ── Clic en el Mapa ───────────────────────────────────────────────────────
  async function handleMapClick(e: MapClickEvent): Promise<void> {
    const { lng, lat } = e.lngLat

    // ANTI-DOBLE-DISPARO: un clic en varias capas debe procesarse UNA vez.
    if (estado.modoActivo && maplibreClickHandled) {
      return
    }

    // Caso 1: Modo Mover Objeto Activo
    if (modoMover) {
      const elemId = modoMover.id
      const nombre = modoMover.nombre
      const etiqueta = modoMover.numero || elemId
      modoMover = null

      const map = getMap()
      if (map) map.getCanvas().style.cursor = ''
      hidePlacementHint()

      try {
        console.log(`Moviendo elemento #${elemId} a:`, { lat, lon: lng })
        showToast('Guardando nueva ubicación...', 'info')

        const res = await fetch(apiUrl(`/api/elementos/${elemId}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: Number(lat), lon: Number(lng) }),
        })

        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as { detail?: unknown } | null
          const detail =
            errBody && typeof errBody.detail === 'string' && errBody.detail.trim()
              ? errBody.detail
              : `Error ${res.status}`
          throw new Error(detail)
        }
        const data = (await res.json().catch(() => ({}))) as MoverElementoResponse
        const seguidos = data.cables_recalculados || []
        const puntosSeguidos = data.elementos_recalculados || []
        console.log(
          '[geometria] al mover el objeto #' + etiqueta + ' el servidor recalculó:',
          seguidos,
          puntosSeguidos
        )

        // 1) El objeto movido, con su coordenada nueva
        const propsServidor = data.feature?.properties
        let featuresNuevas = d.getFeatures().map((f) => {
          if (f.properties && f.properties.id === elemId) {
            return {
              ...f,
              geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
              properties:
                propsServidor && propsServidor.poste_ref_id !== undefined
                  ? { ...f.properties, poste_ref_id: propsServidor.poste_ref_id }
                  : f.properties,
            }
          }
          return f
        })

        // 1a) Cajas/mangas/reservas ancladas al elemento movido (incluidas las
        //     provisionales que aún no conoce el servidor porque están pendientes
        //     de GUARDAR): siguen al poste en el mapa y en su body pendiente.
        featuresNuevas = moverFeaturesAncladasAPoste(featuresNuevas, elemId, Number(lng), Number(lat))
        d.moverAncladosPendientes?.(elemId, Number(lng), Number(lat))

        // 1b) Cajas/mangas que el servidor recolocó (p. ej. las montadas en un poste movido)
        if (Array.isArray(puntosSeguidos) && puntosSeguidos.length) {
          const porId = new Map<number, [number, number]>()
          puntosSeguidos.forEach((p) => {
            const id = Number(p.elemento_id != null ? p.elemento_id : p.id)
            const pLon = Number(p.lon)
            const pLat = Number(p.lat)
            if (id && Number.isFinite(pLon) && Number.isFinite(pLat)) porId.set(id, [pLon, pLat])
          })
          if (porId.size) {
            featuresNuevas = featuresNuevas.map((f) => {
              const id = Number(f.properties && f.properties.id)
              const coord = porId.get(id)
              if (!coord) return f
              return {
                ...f,
                geometry: { type: 'Point', coordinates: coord },
                properties: { ...f.properties, lon: coord[0], lat: coord[1] },
              }
            })
          }
        }

        // 2) Los cables recalculados se parchean con la geometría de esta respuesta
        const nuevasCoords = new Map<number, number[][]>()
        seguidos.forEach((c) => {
          const id = Number(c.cable_id)
          if (id && Array.isArray(c.coords) && c.coords.length >= 2) nuevasCoords.set(id, c.coords)
        })
        if (nuevasCoords.size) {
          featuresNuevas = featuresNuevas.map((f) => {
            const coords = f.properties && nuevasCoords.get(Number(f.properties.id))
            if (!coords) return f
            return { ...f, geometry: { type: 'LineString', coordinates: coords } }
          })
          console.log('[geometria] líneas repintadas en el mapa desde la respuesta:', [...nuevasCoords.keys()])
        }
        d.setFeatures(featuresNuevas)
        const src = getMap()?.getSource('ftth-elementos') as GeoJSONSource | undefined
        if (src) src.setData(toGeoJsonFeatureCollection(d.getFeatures()))

        // 3) Refresco completo desde el servidor como respaldo
        if (seguidos.length || puntosSeguidos.length) {
          try {
            await cargarTodosElementos()
          } catch (err) {
            console.warn('[geometria] el refresco completo falló (la línea ya está pintada):', err)
          }
        }

        if (layersBridge && typeof layersBridge.loadCarpetas === 'function') {
          layersBridge.loadCarpetas()
        }

        showToast(
          `✓ Objeto ${nombre} #${etiqueta} movido` +
            (seguidos.length ? ` · ${seguidos.length} cable(s) siguieron al elemento` : '') +
            (puntosSeguidos.length ? ` · ${puntosSeguidos.length} elemento(s) anclado(s) reubicado(s)` : ''),
          'success'
        )
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        console.error('Error al mover elemento:', err)
        showToast('Error al mover: ' + msg, 'error')
      }
      return
    }

    // Caso 2: Modo Colocación Activo
    if (!estado.modoActivo) {
      console.log('Clic en el mapa sin modo activo: no hay nada que colocar ni mover')
      return
    }

    // Marcar que MapLibre procesó este click
    maplibreClickHandled = true
    setTimeout(() => {
      maplibreClickHandled = false
    }, 100)

    const { categoria, tipoId, tipoNombre, color } = estado.modoActivo
    console.log('Clic en mapa capturado (MapLibre):', { categoria, tipoId, tipoNombre, lng, lat })

    if (categoria === 'ducto' || categoria === 'cables') {
      let ptLng = lng
      let ptLat = lat
      let pasoVertice: { poste: number | string } | null = null

      if (categoria === 'cables') {
        const map = getMap()
        if (map) {
          let feat: MapFeature | null = e._layerFeature || null
          if (!feat) {
            const bbox: [[number, number], [number, number]] = [
              [e.point.x - 16, e.point.y - 16],
              [e.point.x + 16, e.point.y + 16],
            ]
            const capasVecinas = [
              'ftth-puntos-layer',
              'ftth-cajas-mangas-layer',
              'ftth-postes-layer',
              'ftth-labels-layer',
              'ftth-cajas-mangas-labels-layer',
            ]
            if (map.getLayer('ftth-tiles-points-layer')) capasVecinas.push('ftth-tiles-points-layer')
            const nearby = map.queryRenderedFeatures(bbox, { layers: capasVecinas })
            const elegida =
              nearby.find(
                (f) =>
                  esCategoriaPoste(f.properties?.categoria) ||
                  String(f.properties?.categoria || '').toLowerCase() === 'armario'
              ) ||
              nearby[0] ||
              null
            feat = elegida ? renderedToMapFeature(elegida) : null
          }

          if (feat && feat.properties) {
            const catClic = normalizarCategoriaMapa(feat.properties.categoria)
            const esPosteClic = esCategoriaPoste(catClic)
            const featId = feat.properties.id
            if (esPosteClic || esCategoriaCajaManga(catClic) || ['odf', 'olt', 'armario'].includes(catClic)) {
              if (feat.geometry && feat.geometry.type === 'Point' && isPointCoords(feat.geometry.coordinates)) {
                ptLng = Number(feat.geometry.coordinates[0])
                ptLat = Number(feat.geometry.coordinates[1])
              }
              if (estado.pendingLine.length === 0) {
                // Primer clic: este objeto es el ORIGEN del cable
                estado.modoActivo.nodoInicioId = featId ?? null
                estado.modoActivo.nodoInicioCategoria = catClic
              } else if ((esPosteClic || catClic === 'armario') && featId != null) {
                // El trazado YA venía andando: este objeto es un punto de paso
                _recordarPoste(featId)
              }
              // Confirmación visual: el objeto «recibe» el trazado
              if (featId != null) _pulsarElemento(featId)
              // El vértice es el elemento (poste o armario)
              if ((esPosteClic || catClic === 'armario') && featId != null) {
                pasoVertice = { poste: featId }
              }
            }
          }
        }
      }

      estado.pendingLine.push([ptLng, ptLat])
      _recordarPaso(pasoVertice || { punto: [ptLng, ptLat] })

      if (estado.pendingLine.length === 1) {
        if (categoria === 'ducto') {
          showPlacementHint('Ducto: Clic para añadir puntos, doble clic para finalizar', 'ducto')
        } else {
          showPlacementHint(
            'Cable: Clic en postes para trazar. Clic derecho en un poste → anclar/paso. Clic derecho en caja/manga → finalizar',
            'cables'
          )
        }
      }
      _updateDuctPreview()
      return
    }

    // Colocar elemento puntual (se pinta al instante y se confirma con el servidor)
    await colocarElemento(categoria, tipoId, tipoNombre || categoria, { lat, lon: lng }, color)
  }

  function handleMapDblClick(e: MapMouseEvent): void {
    if (!estado.modoActivo) return
    e.preventDefault()
    if (estado.pendingLine.length < 2) {
      showToast('Se necesitan al menos 2 puntos para trazar', 'error')
      return
    }
    const { categoria, tipoId, tipoNombre, color } = estado.modoActivo

    if (categoria === 'cables') {
      finishCableTraceAtPoint([e.lngLat.lng, e.lngLat.lat])
    } else {
      _removeDuctPreview()
      void colocarDucto(tipoId, tipoNombre || categoria, [...estado.pendingLine], color)
      estado.pendingLine = []
      desactivarModoColocacion()
    }
  }

  function handleMapMouseMove(e: MapMouseEvent): void {
    const map = getMap()
    if (!map) return

    // A) Live line preview following cursor while tracing
    if (
      estado.modoActivo &&
      (estado.modoActivo.categoria === 'ducto' || estado.modoActivo.categoria === 'cables') &&
      estado.pendingLine.length > 0
    ) {
      _updateDuctPreview([e.lngLat.lng, e.lngLat.lat])
    }

    // B) Visual effect: scale up node icon when cursor is over a box/manga/poste during cable tracing
    if (estado.modoActivo && estado.modoActivo.categoria === 'cables' && estado.pendingLine.length > 0) {
      const bbox: [[number, number], [number, number]] = [
        [e.point.x - 14, e.point.y - 14],
        [e.point.x + 14, e.point.y + 14],
      ]
      const capasHover = [
        'ftth-labels-layer',
        'ftth-cajas-mangas-labels-layer',
        'ftth-cajas-mangas-layer',
        'ftth-postes-layer',
        'ftth-puntos-layer',
      ]
      if (map.getLayer('ftth-tiles-points-layer')) capasHover.push('ftth-tiles-points-layer')
      const nearby = map.queryRenderedFeatures(bbox, { layers: capasHover })
      const feat = nearby.length ? nearby[0] : null

      if (feat && feat.properties) {
        const cat = normalizarCategoriaMapa(feat.properties.categoria)
        if (esCategoriaCajaManga(cat) || esCategoriaPoste(cat) || ['odf', 'olt', 'armario'].includes(cat)) {
          const rawFid = feat.id !== undefined ? feat.id : feat.properties.id
          const fid = typeof rawFid === 'number' || typeof rawFid === 'string' ? rawFid : null
          if (fid !== null && hoveredNodeId !== fid) {
            if (hoveredNodeId !== null) {
              try {
                map.setFeatureState({ source: 'ftth-elementos', id: hoveredNodeId }, { hover: false })
              } catch {
                // fuente no disponible
              }
            }
            hoveredNodeId = fid
            try {
              map.setFeatureState({ source: 'ftth-elementos', id: hoveredNodeId }, { hover: true })
            } catch {
              // fuente no disponible
            }
          }
          return
        }
      }
    }

    if (hoveredNodeId !== null) {
      try {
        map.setFeatureState({ source: 'ftth-elementos', id: hoveredNodeId }, { hover: false })
      } catch {
        // fuente no disponible
      }
      hoveredNodeId = null
    }
  }

  function handleMapContextMenu(e: MapMouseEvent): void {
    if (!estado.modoActivo || estado.modoActivo.categoria !== 'cables' || estado.pendingLine.length === 0) return
    if (estado.contextMenuHandled) {
      estado.contextMenuHandled = false
      return
    }
    finishCableTraceAtPoint([e.lngLat.lng, e.lngLat.lat])
  }

  function _updateDuctPreview(mouseCoords?: number[]): void {
    d.updateDuctPreview(mouseCoords)
  }

  function _removeDuctPreview(): void {
    d.removeDuctPreview()
  }

  function _toast(msg: string, tipo?: 'info' | 'success' | 'warning' | 'error'): void {
    showToast(msg, tipo)
  }

  // ── Guardado en Base de Datos de Elementos ────────────────────────────────
  async function colocarElemento(
    categoria: string,
    tipoId: number | string | null | undefined,
    tipoNombre: string,
    pos: { lat: number; lon: number },
    color?: string,
    posteRefId: number | string | null = null,
    extraInstProps: InstProps = {}
  ): Promise<void> {
    const projectId = currentProject.getId()
    if (!projectId) {
      _toast('Selecciona un proyecto primero.', 'warning')
      return
    }

    if (!tipoId) {
      _toast('Elige una plantilla de tipo antes de colocar el objeto', 'error')
      desactivarModoColocacion()
      return
    }

    const instProps: InstProps = { ...extraInstProps }

    const body: PendienteGuardarBody = {
      proyecto_id: Number(projectId),
      tipo_id: tipoId,
      categoria,
      lat: Number(pos.lat),
      lon: Number(pos.lon),
      poste_ref_id: posteRefId ? Number(posteRefId) : null,
      propiedades_instancia: instProps,
    }

    // 1) Pintado inmediato (optimista)
    const provisional = _featureProvisional(categoria, tipoId, tipoNombre, color, {
      type: 'Point',
      coordinates: [Number(pos.lon), Number(pos.lat)],
    })
    if (!provisional.properties) provisional.properties = {}
    provisional.properties.poste_ref_id = posteRefId ? Number(posteRefId) : null
    provisional.properties.propiedades_instancia = instProps
    const tempId = String(provisional.properties.id ?? '')
    _addFeatureToMap(provisional)

    // 2) Queda pendiente hasta pulsar GUARDAR
    _encolarPendiente(tempId, body, tipoNombre, null, null, color ?? null)
    loteColocado.push(tempId)
    const ancladoMsg = posteRefId ? ` (anclado al poste #${posteRefId})` : ''
    showToast(`✓ ${tipoNombre} colocado${ancladoMsg} · pendiente de guardar`, 'success')

    if (modoSimple) desactivarModoColocacion()
    else _avisarResumenColocacion('progreso', true)
  }

  async function colocarDucto(
    tipoId: number | string | null | undefined,
    tipoNombre: string,
    coords: number[][],
    color?: string,
    catOverride = 'ducto',
    nodoFinId: number | string | null = null,
    nodoInicioId: number | string | null = null,
    reservaM: number | string | null = null,
    postesIntermedios: Array<number | string> = [],
    rutaTrazo: RutaPaso[] = [],
    extremoAId: number | string | null = null,
    extremoBId: number | string | null = null,
    reservaAM: number | string | null = 0,
    reservaBM: number | string | null = 0
  ): Promise<void> {
    const projectId = currentProject.getId()
    if (!projectId) return
    if (!tipoId) {
      showToast(`Elige una plantilla de tipo antes de dibujar el ${catOverride}`, 'error')
      return
    }
    const propsInst: InstProps = {}
    if (reservaM !== null && reservaM !== undefined && reservaM !== '') {
      propsInst.reserva_m = reservaM
    }
    // Cable OZmap: extremos lógicos y reservas por extremo
    if (catOverride === 'cables') {
      if (extremoAId != null) propsInst.extremo_A_id = Number(extremoAId)
      if (extremoBId != null) propsInst.extremo_B_id = Number(extremoBId)
      if (reservaAM !== null && reservaAM !== undefined && reservaAM !== '') {
        propsInst.reserva_A_m = Number(reservaAM)
      }
      if (reservaBM !== null && reservaBM !== undefined && reservaBM !== '') {
        propsInst.reserva_B_m = Number(reservaBM)
      }
    }
    // Ruta física del cable, poste por poste y EN ORDEN de trazado
    if (Array.isArray(postesIntermedios) && postesIntermedios.length) {
      propsInst.postes_intermedios = postesIntermedios
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n))
    }
    // Ruta paso por paso (postes en vivo + puntos libres)
    if (
      Array.isArray(postesIntermedios) &&
      postesIntermedios.length &&
      Array.isArray(rutaTrazo) &&
      rutaTrazo.length >= 2
    ) {
      propsInst.trazado_ruta = rutaTrazo
    }

    console.log(
      '[linea] guardando',
      catOverride,
      '→',
      'postes_intermedios=',
      propsInst.postes_intermedios || [],
      '| trazado_ruta=',
      propsInst.trazado_ruta || [],
      '| vertices=',
      (coords || []).length
    )

    const body: PendienteGuardarBody = {
      proyecto_id: Number(projectId),
      tipo_id: tipoId,
      categoria: catOverride,
      coords_json: coords,
      propiedades_instancia: propsInst,
    }

    // Pintado inmediato del trazo (sin esperar al servidor)
    const provisional = _featureProvisional(catOverride, tipoId, tipoNombre, color, {
      type: 'LineString',
      coordinates: coords,
    })
    const tempId = String(provisional.properties?.id ?? '')
    _addFeatureToMap(provisional)

    // Metadatos serializables: el borrador se puede reconstruir tras recargar.
    const meta: CablePendienteMeta | null =
      catOverride === 'cables' ? { cat: catOverride, nodoInicioId, nodoFinId } : null

    _encolarPendiente(
      tempId,
      body,
      `${catOverride === 'cables' ? 'Cable' : 'Ducto'} "${tipoNombre}"`,
      catOverride === 'cables' ? d.crearAlGuardarCable(meta) : null,
      meta,
      color ?? null
    )
    loteColocado.push(tempId)
    showToast(
      `✓ ${catOverride === 'cables' ? 'Cable' : 'Ducto'} "${tipoNombre}" colocado · pendiente de guardar`,
      'success'
    )

    if (modoSimple) desactivarModoColocacion()
    else _avisarResumenColocacion('progreso', true)
  }

  async function agregarObjetoAlPoste(
    categoriaTarget: string,
    posteId: number | string,
    geometry?: MapGeometry | null,
    reservaM?: number | string | null
  ): Promise<void> {
    let lat: number | null = null
    let lon: number | null = null
    if (geometry && isPointCoords(geometry.coordinates)) {
      lon = Number(geometry.coordinates[0])
      lat = Number(geometry.coordinates[1])
    }
    if (!lat || !lon) {
      _toast('No se pudieron obtener las coordenadas del poste', 'error')
      return
    }

    const tiposSrv = d.getTiposService ? d.getTiposService() : null
    let tipos: TipoCatalogo[] = []
    if (tiposSrv && typeof tiposSrv.getTipos === 'function') {
      tipos = await tiposSrv.getTipos(categoriaTarget)
    }

    if (!tipos || !tipos.length) {
      showToast(`Crea una plantilla de tipo para "${categoriaTarget}" primero.`, 'warning')
      if (tiposSrv && typeof tiposSrv.openModal === 'function') {
        tiposSrv.openModal(categoriaTarget)
      }
      return
    }

    const t = tipos[0]
    const color =
      t.color_mapa ||
      (categoriaTarget === 'cajanap' ? '#0071e3' : categoriaTarget === 'manga' ? '#9333ea' : '#f59e0b')

    const extraProps: InstProps = {}
    if (categoriaTarget === 'reserva') {
      let m = reservaM
      if (m == null || !Number.isFinite(Number(m))) {
        const resMStr = await dialogs.prompt({
          title: 'Reserva de cable',
          label: 'Cantidad de metros de reserva en este poste (m):',
          initialValue: '10',
        })
        if (resMStr === null) return
        m = parseFloat(resMStr) || 10
      }
      extraProps.reserva_m = Number(m)
    }

    await colocarElemento(
      categoriaTarget,
      t.id,
      t.nombre || t.nombre_id || categoriaTarget,
      { lat, lon },
      color,
      posteId,
      extraProps
    )
  }

  function setModoSimple(soloUno: boolean): void {
    modoSimple = Boolean(soloUno)
  }

  // ── Cancelación de trazado (Escape) ──────────────────────────────────────
  function cancelarTrazadoCable(): void {
    if (!estado.modoActivo || estado.modoActivo.categoria !== 'cables') return
    if (estado.pendingLine.length === 0) return
    _removeDuctPreview()
    estado.pendingLine = []
    estado.postesIntermedios = []
    estado.rutaTrazo = []
    desactivarModoColocacion()
    _toast('Trazado de cable cancelado', 'info')
  }

  // Escape en colocación: suelta el modo activo y cierra el lote actual.
  function cancelarColocacionPorEscape(): boolean {
    if (!estado.modoActivo) return false
    desactivarModoColocacion()
    return true
  }

  function estaMoviendo(): boolean {
    return Boolean(modoMover)
  }

  return {
    activarModoColocacion,
    desactivarModoColocacion,
    iniciarModoMoverElemento,
    handleMapClick,
    handleMapDblClick,
    handleMapMouseMove,
    handleMapContextMenu,
    finishCableTraceAtPoint,
    colocarElemento,
    colocarDucto,
    agregarObjetoAlPoste,
    setModoSimple,
    cancelarTrazadoCable,
    cancelarColocacionPorEscape,
    estaMoviendo,
  }
}

export const FTTHColocacionMapa = Object.freeze({ crear: crearColocacionMapa })
