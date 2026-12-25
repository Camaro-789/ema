/**
 * mapa.ts
 * Capas MapLibre, colocación directa de elementos, persistencia en BD y sincronización.
 * Migrado desde `frontend/js/mapa/ftth-mapa.js` a TypeScript estricto.
 */
import type { GeoJSONSource, MapLayerMouseEvent, Map as MaplibreMap } from 'maplibre-gl'
import { appEvents } from '@/lib/events/appEvents'
import { layersBridge } from '@/lib/layers/layersBridge'
import { legacyContext } from '@/lib/legacy/registry'
import { currentProject } from '@/lib/project/currentProject'
import { dialogs } from '@/lib/ui/dialogs'
import { showToast } from '@/lib/ui/toast'
import { FTTHCapasMapa } from './capas'
import { FTTHCategoriasMapa } from './categorias'
import { FTTHClustersMapa, type ClusterFeatureInput, type ClustersFlags } from './clusters'
import { FTTHColocacionMapa, type EstadoColocacion, type MapClickEvent } from './colocacion'
import { getMap as getMapFromService, getMaplibre } from './mapService'
import { FTTHOtdrMapa } from './otdr'
import { FTTHPulsosMapa } from './pulsos'
import { FTTHSeleccionMapa } from './seleccion'
import { FTTHTilesMapa, type TilesFlags } from './tiles'
import { FTTHTrazadoMapa } from './trazado'
import {
  isLineCoords,
  isPointCoords,
  toGeoJsonFeatureCollection,
  type CablePendienteMeta,
  type InstProps,
  type MapFeature,
  type MapFeatureProps,
  type MapGeometry,
  type MapaIslandsApi,
  type PendienteGuardarBody,
  type PendienteGuardarItem,
} from './types'

interface DefaultDef {
  nombre: string
  color: string
  props: InstProps
}

interface TipoCatalogoItem {
  id: number | string
  nombre_id?: string
  nombre?: string
  color_mapa?: string
  [key: string]: unknown
}

interface TiposService {
  getTipos?: (categoria: string) => Promise<TipoCatalogoItem[]>
  openModal?: (categoria: string) => void
}

interface FibraInspectorService {
  abrir?: (id: number | string, extra?: { properties: MapFeatureProps; geometry?: MapGeometry | null }) => void
}

interface ArmarioPropsService {
  abrir?: (id: number | string, extra?: { properties: MapFeatureProps; geometry?: MapGeometry | null }) => void
}

interface ClienteApiItem {
  id?: number | string
  nombre?: string
  codigo?: string
  estado?: string
  implantado?: boolean
  certificado?: boolean
  estado_red?: string
  estado_conexion?: number | string
  direccion?: string
  telefono?: string
  lat?: number | string | null
  lon?: number | string | null
}

interface SerializedPendiente {
  tempId?: string
  body?: PendienteGuardarBody
  etiqueta?: string
  meta?: CablePendienteMeta | null
  color?: string | null
}

interface HilosResponse {
  tubos?: Array<{
    hilos?: Array<{ id?: number | string }>
  }>
}

function getIslandsUi(): MapaIslandsApi {
  return legacyContext.services.ui as MapaIslandsApi
}

function getTiposService(): TiposService {
  return legacyContext.services.tipos as TiposService
}

function getFibraInspectorService(): FibraInspectorService {
  return legacyContext.services.fibraInspector as FibraInspectorService
}

function getArmarioPropsService(): ArmarioPropsService {
  return legacyContext.services.armarioProps as ArmarioPropsService
}

function getFlags(): TilesFlags & ClustersFlags {
  const mod = legacyContext.modules.FTTH_FLAGS
  if (mod && typeof mod === 'object') {
    return mod as TilesFlags & ClustersFlags
  }
  return {}
}

function toClusterFeatures(features: MapFeature[]): ClusterFeatureInput[] {
  const out: ClusterFeatureInput[] = []
  for (const f of features) {
    if (!f) continue
    const geom = f.geometry
    const coords = geom && geom.type === 'Point' && isPointCoords(geom.coordinates) ? geom.coordinates : undefined
    out.push({
      id: f.id,
      geometry: geom ? { type: geom.type, coordinates: coords } : undefined,
      properties: f.properties
        ? { id: f.properties.id, categoria: f.properties.categoria }
        : undefined,
    })
  }
  return out
}

function layerFeatureToMapFeature(feat: { id?: string | number; type?: string; geometry?: { type: string; coordinates?: unknown } | null; properties?: Record<string, unknown> | null } | undefined): MapFeature | undefined {
  if (!feat) return undefined
  const props: MapFeatureProps = {}
  if (feat.properties) {
    for (const [k, v] of Object.entries(feat.properties)) {
      props[k] = v
    }
  }
  return {
    id: feat.id,
    type: feat.type,
    geometry: feat.geometry ? { type: feat.geometry.type, coordinates: feat.geometry.coordinates } : null,
    properties: props,
  }
}

function crearFTTHMapa() {
  // ── Familias de categorías del mapa ───────────────────────────────────────
  const catsMapa = FTTHCategoriasMapa
  const CATS_POSTE = catsMapa.poste
  const normalizarCategoriaMapa = catsMapa.normalizar
  const esCategoriaPoste = catsMapa.esPoste
  const esCategoriaCajaManga = catsMapa.esCajaManga

  // ── Estado ────────────────────────────────────────────────────────────────
  let _pendientesGuardar: PendienteGuardarItem[] = []
  let _currentFeatures: MapFeature[] = []
  let _ctxFeature: MapFeature | null = null

  const _estadoColocacion: EstadoColocacion = {
    modoActivo: null,
    pendingLine: [],
    postesIntermedios: [],
    rutaTrazo: [],
    contextMenuHandled: false,
  }

  // ── Trazado ───────────────────────────────────────────────────────────────
  const _trazadoMapa = FTTHTrazadoMapa.crear({
    getMap: () => getMap(),
    getModoActivo: () => _estadoColocacion.modoActivo,
    getPendingLine: () => _estadoColocacion.pendingLine,
    getRutaTrazo: () => _estadoColocacion.rutaTrazo,
    getPostesIntermedios: () => _estadoColocacion.postesIntermedios,
  })

  function _recordarPaso(paso: { poste?: number | string | null; punto?: number[] } | null | undefined): void {
    _trazadoMapa.recordarPaso(paso)
  }

  function _recordarPoste(posteId: number | string | null | undefined): void {
    _trazadoMapa.recordarPoste(posteId)
  }

  // ── Pulsos azules ─────────────────────────────────────────────────────────
  const _motorPulsosMapa = FTTHPulsosMapa.crear({ maxPulsos: 24 })

  function _coordsElementoEnMapa(id: number | string | null | undefined): [number, number] | null {
    const objetivo = Number(id)
    if (!Number.isFinite(objetivo)) return null
    const feat =
      _currentFeatures.find((f) => f && f.properties && Number(f.properties.id) === objetivo) ||
      _currentFeatures.find((f) => f && Number(f.id) === objetivo)
    if (!feat) return null
    if (feat.geometry && feat.geometry.type === 'Point' && isPointCoords(feat.geometry.coordinates)) {
      return [Number(feat.geometry.coordinates[0]), Number(feat.geometry.coordinates[1])]
    }
    const p = feat.properties || {}
    if (p.lon != null && p.lat != null) return [Number(p.lon), Number(p.lat)]
    return null
  }

  function _detenerPulsosTrazado(): void {
    _motorPulsosMapa.detener(getMap())
  }

  function _lanzarPulsoEnCoordenada(clave: string, coord: number[], duracion = 1150): void {
    const map = getMap()
    if (!map) return
    _motorPulsosMapa.lanzar(map, clave, coord, duracion)
  }

  function _pulsarElemento(id: number | string | null | undefined, coordOverride: number[] | null = null): void {
    const map = getMap()
    if (!map || id == null) return
    const coord = coordOverride || _coordsElementoEnMapa(id)
    if (!coord) return
    try {
      map.setFeatureState({ source: 'ftth-elementos', id }, { pulsado: true })
      setTimeout(() => {
        try {
          map.setFeatureState({ source: 'ftth-elementos', id }, { pulsado: false })
        } catch {
          // el objeto pudo desaparecer
        }
      }, 260)
    } catch {
      // fuente aún no creada
    }
    _lanzarPulsoEnCoordenada(String(id), coord, 1250)
  }

  // ── Selección / popup / contexto ──────────────────────────────────────────
  const _seleccionMapa = FTTHSeleccionMapa.crear({
    getMap: () => getMap(),
    getFeatures: () => _currentFeatures,
    apiUrl: (path) => apiUrl(path),
    lanzarPulso: (clave, coord, duracion) => _lanzarPulsoEnCoordenada(clave, coord, duracion),
    parseInstProps: (raw) => parseInstProps(raw),
    getColorEtiquetaModal: () => _getColorEtiquetaModal(),
    getIslands: () => getIslandsUi(),
    getPendientes: () => _pendientesGuardar,
    guardarObjetos: () => guardarObjetos(),
    showPropertiesModal: (props, geometry) => showPropertiesModal(props, geometry),
    getCtxFeature: () => _ctxFeature,
    eliminarElemento: (id, nombre, numero) => {
      void eliminarElemento(id, nombre, numero)
    },
    geometriaCompleta: (id) => _geometriaCompleta(id),
    iniciarModoMover: (feature) => iniciarModoMoverElemento(feature),
    agregarObjetoAlPoste: (cat, id, geom, reserva) => {
      void agregarObjetoAlPoste(
        cat,
        id,
        geom,
        typeof reserva === 'number' || typeof reserva === 'string' ? reserva : null
      )
    },
    abrirModalExtremosCable: (props, inst) => abrirModalExtremosCable(props, inst),
    abrirModalOtdrCable: (props, inst) => abrirModalOtdrCable(props, inst),
  })

  // ── Tiles / clusters opcionales ───────────────────────────────────────────
  const _tilesMapa = FTTHTilesMapa.crear({
    getMap: () => getMap(),
    getFlags: () => getFlags(),
  })
  const _clustersMapa = FTTHClustersMapa.crear({
    getMap: () => getMap(),
    getFlags: () => getFlags(),
  })

  function _hidratarFeatureEvento(feature: MapFeature | undefined): MapFeature | undefined {
    const props = (feature && feature.properties) || {}
    const id = Number(props.id != null ? props.id : feature && feature.id)
    if (!Number.isFinite(id)) return feature
    const completa = _currentFeatures.find((f) => f && f.properties && Number(f.properties.id) === id)
    return completa || feature
  }

  function _actualizarEscalaMapa(map: MaplibreMap | null | undefined, features: MapFeature[]): void {
    if (!map) return
    try {
      if (_tilesMapa.asegurar(map)) {
        _bindLayerInteractions(map, _tilesMapa.capas)
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('[mapa] teselas vectoriales:', msg)
    }
    try {
      if (_clustersMapa.habilitado()) {
        _clustersMapa.actualizar(map, toClusterFeatures(features || _currentFeatures || []))
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('[mapa] clustering:', msg)
    }
    try {
      if (_tilesMapa.habilitado() && _tilesMapa.estado(map).activo) {
        _aplicarFiltrosCarpetasMapa()
      }
    } catch {
      // filtros no listos
    }
  }

  function _alCambiarFlagsEscala(): void {
    _actualizarEscalaMapa(getMap(), _currentFeatures)
  }

  // ── Colocación / trazado ──────────────────────────────────────────────────
  const _colocacionMapa = FTTHColocacionMapa.crear({
    estado: _estadoColocacion,
    getMap: () => getMap(),
    apiUrl: (path) => apiUrl(path),
    getFeatures: () => _currentFeatures,
    setFeatures: (features) => {
      _currentFeatures = features
    },
    cargarTodosElementos: () => cargarTodosElementos(),
    normalizarCategoriaMapa: (cat) => normalizarCategoriaMapa(cat == null ? undefined : String(cat)),
    esCategoriaPoste: (cat) => esCategoriaPoste(cat == null ? undefined : String(cat)),
    esCategoriaCajaManga: (cat) => esCategoriaCajaManga(cat == null ? undefined : String(cat)),
    recordarPaso: (paso) => _recordarPaso(paso),
    recordarPoste: (posteId) => _recordarPoste(posteId),
    pulsarElemento: (id, coord) => _pulsarElemento(id, coord),
    detenerPulsosTrazado: () => _detenerPulsosTrazado(),
    showPlacementHint: (msg, iconCat) => _trazadoMapa.showPlacementHint(msg, iconCat),
    hidePlacementHint: () => _trazadoMapa.hidePlacementHint(),
    updateDuctPreview: (mouseCoords) => _trazadoMapa.updateDuctPreview(mouseCoords),
    removeDuctPreview: () => _trazadoMapa.removeDuctPreview(),
    showReservaPrompt: (onConfirm) => showReservaPrompt(onConfirm),
    featureProvisional: (categoria, tipoId, tipoNombre, color, geometry) =>
      _featureProvisional(categoria, tipoId, tipoNombre, color, geometry),
    addFeatureToMap: (feat) => _addFeatureToMap(feat),
    encolarPendiente: (tempId, body, etiqueta, alGuardar, meta, color) =>
      _encolarPendiente(tempId, body, etiqueta, alGuardar, meta, color),
    getPendientes: () => _pendientesGuardar,
    getTiposService: () => getTiposService(),
    crearAlGuardarCable: (meta) => _crearAlGuardarCable(meta),
  })

  // ── Tooltip de hover sobre elementos del mapa ─────────────────────────────
  const CATS_TOOLTIP = new Set([
    ...CATS_POSTE, 'cajanap', 'caja', 'nap', 'cto',
    'manga', 'mangas', 'splitter', 'fusion',
    'odf', 'olt', 'armario', 'switches', 'luminaria', 'reserva',
  ])

  let _tooltipEl: HTMLDivElement | null = null

  function _getTooltipEl(): HTMLDivElement {
    if (!_tooltipEl) {
      _tooltipEl = document.createElement('div')
      _tooltipEl.id = 'ftth-map-tooltip'
      document.body.appendChild(_tooltipEl)
    }
    return _tooltipEl
  }

  function _mostrarTooltip(x: number, y: number, tipoNombre: unknown, numero: unknown): void {
    const el = _getTooltipEl()
    const tipoEl = document.createElement('span')
    tipoEl.className = 'tt-tipo'
    tipoEl.textContent = String(tipoNombre ?? '')
    const nodos: Node[] = [tipoEl]
    if (numero != null) {
      const numEl = document.createElement('span')
      numEl.className = 'tt-num'
      numEl.textContent = `#${String(numero)}`
      nodos.push(numEl)
    }
    el.replaceChildren(...nodos)
    el.style.left = `${x + 14}px`
    el.style.top = `${y - 36}px`
    el.classList.add('visible')
  }

  function _ocultarTooltip(): void {
    const el = _getTooltipEl()
    el.classList.remove('visible')
  }

  // ── Resaltar un elemento desde el inspector ───────────────────────────────
  async function resaltarElemento(id: number | string | null | undefined): Promise<void> {
    return _seleccionMapa.resaltarElemento(id)
  }

  const DEFAULT_DEFS: Record<string, DefaultDef> = {
    poste: { nombre: 'Poste Estándar 9m', color: '#64748b', props: { material: 'Concreto', altura_m: 9.0, tipo_poste: 'Sencillo' } },
    cajanap: { nombre: 'Caja NAP 16P', color: '#eab308', props: { capacidad_puertos: '16 Puertos', tipo_instalacion: 'Aérea en Poste', splitter_interno: '1x16 PLC' } },
    manga: { nombre: 'Manga Fusión 48H', color: '#a855f7', props: { tipo_manga: 'Aérea', capacidad_fusion: '48 hilos', puertos_entrada: 4 } },
    ducto: { nombre: 'Ducto HDPE 110mm', color: '#ff5722', props: { tipo_ducto: 'HDPE' } },
    luminaria: { nombre: 'Luminaria LED', color: '#06b6d4', props: { estado_funcionamiento: 'Activa' } },
    odf: { nombre: 'ODF 24P SC/APC', color: '#3b82f6', props: { modelo_marca: 'Generico', capacidad_puertos: '24', tipo_conector: 'SC/APC' } },
    olt: { nombre: 'OLT GPON 8P', color: '#ef4444', props: { marca_modelo: 'Huawei', tecnologia: 'GPON', cantidad_puertos_pon: 8 } },
    splitter: { nombre: 'Splitter 1x8', color: '#f97316', props: { relacion_division: '1x8 (10.7 dB)', tipo_conector: 'SC/APC' } },
    armario: { nombre: 'Armario OLT HUB', color: '#008000', props: { prefijo: 'CO_', nivel: 'olt_hub', colorImp: '#008000', colorNoImp: '#78909c', colorProj: '#ff00ff' } },
    cables: { nombre: 'Cable ADSS 144H', color: '#0284c7', props: { marca: 'Prysmian', modelo: 'ADSS-144', looses: 12, fibras: 144, atenuacion: 0.4 } },
    switches: { nombre: 'Switch 24 Puertos', color: '#6366f1', props: { marca: 'Cisco', modelo: 'Catalyst 2960', puertos: 24, administrable: true } },
    fusion: { nombre: 'Fusión Estándar', color: '#ec4899', props: { cliente: false, atenuacion: 0.1 } },
  }

  const CAT_LABELS: Record<string, string> = {
    poste: 'Poste',
    cajanap: 'Caja NAP',
    manga: 'Manga',
    ducto: 'Ducto',
    luminaria: 'Luminaria',
    odf: 'ODF',
    olt: 'OLT',
    splitter: 'Splitter',
    armario: 'Armario',
    cables: 'Cable de Fibra',
    switches: 'Switch',
    fusion: 'Fusión',
  }

  function apiUrl(path: string): string {
    if (path.startsWith('http://') || path.startsWith('https://')) return path
    const origin = window.location.origin
    if (origin && origin !== 'null' && !origin.includes('file://')) {
      return origin + (path.startsWith('/') ? path : '/' + path)
    }
    return 'http://127.0.0.1:8000' + (path.startsWith('/') ? path : '/' + path)
  }

  function getMap(): MaplibreMap | null {
    return getMapFromService()
  }

  // ── Carga y renderizado de capas en MapLibre ──────────────────────────────
  async function cargarTodosElementos(): Promise<void> {
    const map = getMap()
    const projectId = currentProject.getId()
    if (!map || !projectId) return

    try {
      const res = await fetch(
        apiUrl(`/api/elementos/todos?proyecto_id=${projectId}&_t=${Date.now()}`),
        { cache: 'no-store' }
      )
      if (!res.ok) return
      const geojson = (await res.json()) as { features?: MapFeature[] }
      _currentFeatures = (geojson && geojson.features) || []
      _pintarColeccion(map, _currentFeatures)
      _updateStats()
      if (layersBridge && typeof layersBridge.updateMapFilter === 'function') {
        layersBridge.updateMapFilter()
      }
      cargarClientesMapa().catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e)
        console.warn('[mapa] clientes:', msg)
      })
    } catch (err) {
      console.error('Error cargando elementos FTTH:', err)
    }
  }

  // ── Capa de clientes ──────────────────────────────────────────────────────
  async function cargarClientesMapa(): Promise<void> {
    const map = getMap()
    const projectId = currentProject.getId()
    if (!map || !projectId) return
    try {
      const res = await fetch(
        apiUrl(`/api/clientes?proyecto_id=${projectId}&_t=${Date.now()}`),
        { cache: 'no-store' }
      )
      if (!res.ok) return
      const clientes = (await res.json()) as unknown
      const rows = Array.isArray(clientes) ? (clientes as ClienteApiItem[]) : []
      const features: MapFeature[] = rows
        .filter((c) => c && c.lat != null && c.lon != null)
        .map((c) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [Number(c.lon), Number(c.lat)] },
          properties: {
            id: c.id,
            nombre: c.nombre || '',
            codigo: c.codigo || '',
            estado: c.estado || 'activo',
            implantado: c.implantado !== false,
            certificado: Boolean(c.certificado),
            estado_red:
              c.estado_red ||
              (c.certificado ? 'certificado' : c.implantado === false ? 'no_implantado' : 'implantado'),
            estado_conexion: Number(c.estado_conexion || 0),
            direccion: c.direccion || '',
            telefono: c.telefono || '',
          },
        }))
      const coleccion = toGeoJsonFeatureCollection(features)
      const src = map.getSource('ftth-clientes') as GeoJSONSource | undefined
      if (src && typeof src.setData === 'function') {
        src.setData(coleccion)
      } else if (!map.getSource('ftth-clientes')) {
        map.addSource('ftth-clientes', { type: 'geojson', data: coleccion })
      }
      if (!map.getLayer('ftth-clientes-layer')) {
        map.addLayer({
          id: 'ftth-clientes-layer',
          type: 'circle',
          source: 'ftth-clientes',
          paint: {
            'circle-radius': 6,
            'circle-color': [
              'match', ['get', 'estado'],
              'activo', '#10b981',
              'prospecto', '#f59e0b',
              'suspendido', '#ef4444',
              '#64748b',
            ],
            'circle-stroke-color': [
              'case',
              ['==', ['get', 'certificado'], true], '#16a34a',
              ['==', ['get', 'implantado'], false], '#94a3b8',
              '#ffffff',
            ],
            'circle-stroke-width': [
              'case',
              ['==', ['get', 'certificado'], true], 3,
              1.5,
            ],
            'circle-opacity': [
              'case',
              ['==', ['get', 'implantado'], false], 0.55,
              1,
            ],
          },
        })
        map.on('click', 'ftth-clientes-layer', (e: MapLayerMouseEvent) => {
          const f = e.features && e.features[0]
          if (!f) return
          const p = (f.properties || {}) as Record<string, unknown>
          const redLabel =
            p.estado_red === 'certificado'
              ? 'Certificado'
              : p.implantado === false
                ? 'No implantado'
                : 'Implantado'
          const popupEl = document.createElement('div')
          popupEl.style.cssText = 'font-family:Inter,sans-serif;min-width:190px;'
          const addLinea = (texto: string, css: string) => {
            const linea = document.createElement('div')
            linea.style.cssText = css
            linea.textContent = texto
            popupEl.appendChild(linea)
          }
          addLinea(String(p.nombre || 'Cliente'), 'font-weight:700;color:#0f172a;font-size:12px;')
          addLinea(String(p.codigo || ''), 'font-family:monospace;color:#0085c8;font-size:10px;margin-top:1px;')
          addLinea(String(p.direccion || 'Sin dirección'), 'color:#64748b;font-size:10.5px;margin-top:3px;')
          addLinea(String(p.telefono || ''), 'color:#64748b;font-size:10.5px;')
          addLinea(
            `Red: ${redLabel}${p.estado_conexion === 1 ? ' · ERROR' : ''}`,
            'color:#64748b;font-size:10.5px;'
          )
          const btnFicha = document.createElement('button')
          btnFicha.type = 'button'
          btnFicha.textContent = 'Abrir ficha'
          btnFicha.style.cssText =
            'margin-top:6px;width:100%;height:26px;border:0;background:#0f172a;color:#fff;font-size:10px;font-weight:700;cursor:pointer;'
          btnFicha.addEventListener('click', () => {
            appEvents.emit('ftth:abrir-cliente', { id: Number(p.id) })
          })
          popupEl.appendChild(btnFicha)
          const maplibregl = getMaplibre()
          if (maplibregl) {
            new maplibregl.Popup({ offset: 10, closeButton: true })
              .setLngLat(e.lngLat)
              .setDOMContent(popupEl)
              .addTo(map)
          }
        })
        map.on('mouseenter', 'ftth-clientes-layer', () => {
          map.getCanvas().style.cursor = 'pointer'
        })
        map.on('mouseleave', 'ftth-clientes-layer', () => {
          map.getCanvas().style.cursor = ''
        })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.warn('[mapa] no se pudieron cargar los clientes:', msg)
      if (map && !map.isStyleLoaded()) {
        map.once('styledata', () => {
          void cargarClientesMapa()
        })
      }
    }
  }

  function _pintarColeccion(map: MaplibreMap, features: MapFeature[]): boolean {
    const normalizadas = (features || []).map((f) => {
      if (!f) return f
      const rawId = f.id != null ? f.id : f.properties && f.properties.id != null ? f.properties.id : null
      const parsedNum = Number(rawId)
      const finalId = rawId != null && !Number.isNaN(parsedNum) ? parsedNum : rawId
      return finalId != null && f.id !== finalId ? { ...f, id: finalId } : f
    })
    _currentFeatures = normalizadas
    const coleccion = toGeoJsonFeatureCollection(normalizadas)
    const src = map.getSource('ftth-elementos') as GeoJSONSource | undefined

    if (src && typeof src.setData === 'function') {
      src.setData(coleccion)
      _asegurarCapas(map, normalizadas)
      return true
    }

    const crear = () => {
      try {
        _ensureFTTHLayers(map, normalizadas)
        return true
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        console.warn('[mapa] aún no se pueden crear las capas FTTH:', msg)
        return false
      }
    }
    if (!crear()) map.once('styledata', crear)
    return false
  }

  function _asegurarCapas(map: MaplibreMap, features: MapFeature[]): void {
    try {
      _ensureFTTHLayers(map, features)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('[mapa] las capas FTTH no se pudieron actualizar:', msg)
    }
  }

  function _aplicarFiltrosCarpetasMapa(): void {
    try {
      if (layersBridge && typeof layersBridge.updateMapFilter === 'function') {
        layersBridge.updateMapFilter()
      }
    } catch {
      // filtros de carpetas aún no disponibles
    }
  }

  function _ensureFTTHLayers(map: MaplibreMap, features: MapFeature[]): void {
    const srcId = 'ftth-elementos'
    const geojson = toGeoJsonFeatureCollection(features)
    const src = map.getSource(srcId) as GeoJSONSource | undefined
    if (src) {
      src.setData(geojson)
    } else {
      map.addSource(srcId, { type: 'geojson', data: geojson })
    }

    FTTHCapasMapa.asegurarCapasBase(map, srcId)
    try {
      _bindLayerInteractions(map, [
        'ftth-ductos-layer',
        'ftth-cables-layer',
        'ftth-cables-rayado-layer',
        'ftth-puntos-layer',
        'ftth-cajas-mangas-layer',
      ])
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('[mapa] interacciones base FTTH:', msg)
    }

    FTTHCapasMapa.asegurarCapasEtiquetas(map, srcId, () => {
      try {
        _bindLayerInteractions(map, [
          'ftth-postes-layer',
          'ftth-labels-layer',
          'ftth-cajas-mangas-labels-layer',
        ])
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        console.warn('[mapa] interacciones de etiquetas FTTH:', msg)
      }
      _aplicarFiltrosCarpetasMapa()
      _actualizarEscalaMapa(map, features || _currentFeatures || [])
    })
    _aplicarFiltrosCarpetasMapa()
    _actualizarEscalaMapa(map, features || _currentFeatures || [])
  }

  // ── Prompt para finalizar cable ───────────────────────────────────────────
  function showReservaPrompt(onConfirm: (reservaVal: number) => void): void {
    const islands = getIslandsUi()
    if (islands && typeof islands.openReservaPrompt === 'function') {
      islands.openReservaPrompt({ onConfirm })
      return
    }
    onConfirm(0)
  }

  function abrirModalExtremosCable(props: MapFeatureProps, instProps: InstProps): void {
    const islands = getIslandsUi()
    if (!islands || typeof islands.openCableExtremos !== 'function') return
    const cId = props.id
    const cNom =
      (instProps && (instProps.name || instProps.nombre)) || props.tipo_nombre || `Cable #${String(cId ?? '')}`
    islands.openCableExtremos({ cableId: cId, cableName: cNom, instProps })
  }

  // ── Diagnóstico y Localización de Eventos / Fallas OTDR ───────────────────
  const _otdrMapa = FTTHOtdrMapa.crear({
    getMap: () => getMap(),
    getFeatures: () => _currentFeatures,
    parseInstProps: (raw) => parseInstProps(raw),
    getIslands: () => getIslandsUi(),
  })

  function calcularEventoOTDR(
    cableId: number | string,
    distanciaM: number | string,
    desdeNodoId: number | string | null = null,
    dirHint: string | null = null
  ) {
    return _otdrMapa.calcularEventoOTDR(cableId, Number(distanciaM), desdeNodoId, dirHint)
  }

  function localizarEventoOTDR(
    cableId: number | string,
    distanciaM: number | string,
    desdeNodoId: number | string | null = null,
    dirHint: string | null = null
  ) {
    return _otdrMapa.localizarEventoOTDR(cableId, Number(distanciaM), desdeNodoId, dirHint)
  }

  function limpiarEventoOTDR() {
    return _otdrMapa.limpiarEventoOTDR()
  }

  function obtenerCablesDeNodo(nodoId: number | string) {
    return _otdrMapa.obtenerCablesDeNodo(nodoId)
  }

  function abrirHerramientaOTDRGlobal() {
    return _otdrMapa.abrirHerramientaOTDRGlobal()
  }

  function abrirModalOtdrCable(props: MapFeatureProps, instProps: InstProps) {
    return _otdrMapa.abrirModalOtdrCable(props, instProps)
  }

  function finishCableTraceAtPoint(
    coords: number[] | null | undefined,
    targetNodeId: number | string | null = null,
    pasoFinal: { poste?: number | string | null; punto?: number[] } | null = null,
    targetNodeCategoria: string | null = null
  ): void {
    return _colocacionMapa.finishCableTraceAtPoint(coords, targetNodeId, pasoFinal, targetNodeCategoria)
  }

  // Cursor y menú contextual sobre una o varias capas
  const _capasInteraccionMapa = new WeakMap<MaplibreMap, Set<string>>()

  function _bindLayerInteractions(map: MaplibreMap, layerIds: readonly string[]): void {
    let registradas = _capasInteraccionMapa.get(map)
    if (!registradas) {
      registradas = new Set<string>()
      _capasInteraccionMapa.set(map, registradas)
    }
    layerIds.forEach((layerId) => {
      if (registradas.has(layerId)) return
      registradas.add(layerId)

      map.on('contextmenu', layerId, (e: MapLayerMouseEvent) => {
        e.preventDefault()
        if (e.originalEvent) {
          try {
            e.originalEvent.preventDefault()
            e.originalEvent.stopPropagation()
          } catch {
            // evento no cancelable
          }
        }
        _estadoColocacion.contextMenuHandled = true
        const rawFeat = layerFeatureToMapFeature(e.features && e.features[0])
        _ctxFeature = _hidratarFeatureEvento(rawFeat) || null

        if (_ctxFeature && _ctxFeature.properties && _ctxFeature.properties.pendiente === true) {
          showToast(
            'Ese objeto aún no está guardado: pulsa GUARDAR antes de moverlo o borrarlo',
            'warning'
          )
          return
        }

        // Modo trazado de cables activo
        if (
          _estadoColocacion.modoActivo &&
          _estadoColocacion.modoActivo.categoria === 'cables' &&
          _estadoColocacion.pendingLine.length > 0
        ) {
          const cat =
            _ctxFeature && _ctxFeature.properties && _ctxFeature.properties.categoria
              ? String(_ctxFeature.properties.categoria).toLowerCase()
              : ''

          // Caso A: Nodo final — anclar y terminar el trazado
          if (
            (esCategoriaCajaManga(cat) || ['odf', 'olt'].includes(cat)) &&
            _ctxFeature &&
            _ctxFeature.geometry &&
            isPointCoords(_ctxFeature.geometry.coordinates)
          ) {
            const ptLng = Number(_ctxFeature.geometry.coordinates[0])
            const ptLat = Number(_ctxFeature.geometry.coordinates[1])
            const targetNodeId = _ctxFeature.properties?.id ?? null
            finishCableTraceAtPoint([ptLng, ptLat], targetNodeId, null, cat)
            return
          }

          // Caso B: Poste o Armario — menú React de paso o anclaje
          if (
            (esCategoriaPoste(cat) || cat === 'armario') &&
            _ctxFeature &&
            _ctxFeature.geometry &&
            isPointCoords(_ctxFeature.geometry.coordinates)
          ) {
            const esArmario = cat === 'armario'
            const posteId = _ctxFeature.properties?.id ?? null
            const posteNombre =
              _ctxFeature.properties?.tipo_nombre ||
              (esArmario ? `Armario #${String(posteId ?? '')}` : `Poste #${String(posteId ?? '')}`)
            const ptLng = Number(_ctxFeature.geometry.coordinates[0])
            const ptLat = Number(_ctxFeature.geometry.coordinates[1])
            const islands = getIslandsUi()
            const posteNum = Number(posteId)
            const pasoPoste = Number.isFinite(posteNum) && posteNum > 0 ? posteNum : undefined
            if (islands && typeof islands.openCablePosteMenu === 'function') {
              islands.openCablePosteMenu({
                x: Math.min(e.point.x, window.innerWidth - 260),
                y: Math.min(e.point.y, window.innerHeight - 180),
                nombre: posteNombre,
                esArmario,
                onAnclar: () => {
                  _pulsarElemento(posteId)
                  finishCableTraceAtPoint(
                    [ptLng, ptLat],
                    posteId,
                    pasoPoste !== undefined ? { poste: pasoPoste } : null,
                    cat
                  )
                },
                onPaso: () => {
                  _estadoColocacion.pendingLine.push([ptLng, ptLat])
                  if (pasoPoste !== undefined) _recordarPaso({ poste: pasoPoste })
                  _recordarPoste(posteId)
                  _pulsarElemento(posteId)
                  _trazadoMapa.updateDuctPreview()
                  showToast(`Punto de paso en ${posteNombre} marcado`, 'info')
                },
              })
            }
            return
          }

          finishCableTraceAtPoint([e.lngLat.lng, e.lngLat.lat])
          return
        }

        const clientPt =
          e.originalEvent && typeof e.originalEvent.clientX === 'number'
            ? { x: e.originalEvent.clientX, y: e.originalEvent.clientY }
            : { x: e.point.x, y: e.point.y }
        showContextMenu(clientPt, e.lngLat)
      })

      map.on('mouseenter', layerId, (e: MapLayerMouseEvent) => {
        if (!_estadoColocacion.modoActivo) {
          map.getCanvas().style.cursor = 'pointer'
          const rawFeat = layerFeatureToMapFeature(e.features && e.features[0])
          const feat = _hidratarFeatureEvento(rawFeat)
          if (feat && feat.properties) {
            const props = feat.properties
            const cat = String(props.categoria || '').toLowerCase()
            if (CATS_TOOLTIP.has(cat)) {
              const label = CAT_LABELS[cat] || props.tipo_nombre || cat
              const nombre = props.tipo_nombre || label
              const numero = props.numero != null ? props.numero : props.id
              _mostrarTooltip(e.originalEvent.clientX, e.originalEvent.clientY, nombre, numero)
            }
          }
        }
      })

      map.on('mousemove', layerId, (e: MapLayerMouseEvent) => {
        if (_tooltipEl && _tooltipEl.classList.contains('visible')) {
          _tooltipEl.style.left = `${e.originalEvent.clientX + 14}px`
          _tooltipEl.style.top = `${e.originalEvent.clientY - 36}px`
        }
      })

      map.on('mouseleave', layerId, () => {
        if (!_estadoColocacion.modoActivo) map.getCanvas().style.cursor = ''
        _ocultarTooltip()
      })

      map.on('click', layerId, (e: MapLayerMouseEvent) => {
        if (_colocacionMapa.estaMoviendo()) return
        const rawFeat = layerFeatureToMapFeature(e.features && e.features[0])
        if (_estadoColocacion.modoActivo) {
          const clickEvt: MapClickEvent = e
          clickEvt._layerFeature = _hidratarFeatureEvento(rawFeat) || null
          void handleMapClick(clickEvt)
          return
        }
        const feature = _hidratarFeatureEvento(rawFeat)
        if (!feature || !feature.properties) return
        showPropertiesPopup(feature, e.lngLat)
      })
    })
  }

  // ── Popup de Propiedades (Clic Izquierdo) ─────────────────────────────────
  function showPropertiesPopup(
    feature: MapFeature | null | undefined,
    lngLat?: { lat?: number; lng?: number } | null
  ): void {
    return _seleccionMapa.showPropertiesPopup(feature, lngLat)
  }

  function abrirDiagramaGlobal(id: number | string, categoria?: string, tipoNombre?: string): void {
    return _seleccionMapa.abrirDiagramaGlobal(id, categoria, tipoNombre)
  }

  function tieneDiagrama(categoria?: string | null): boolean {
    return _seleccionMapa.tieneDiagrama(categoria)
  }

  async function abrirDiagramaDelElemento(
    props: MapFeatureProps | null | undefined,
    geometry?: MapGeometry | null
  ): Promise<boolean> {
    return _seleccionMapa.abrirDiagramaDelElemento(props, geometry)
  }

  // ── Apilado de objetos por zoom ───────────────────────────────────────────
  const STACK_ZOOM_START = 17
  const STACK_ZOOM_FULL = 19
  const STACK_PX_MAX = 22

  function _stackProgress(zoom: number): number {
    if (zoom <= STACK_ZOOM_START) return 0
    if (zoom >= STACK_ZOOM_FULL) return 1
    return (zoom - STACK_ZOOM_START) / (STACK_ZOOM_FULL - STACK_ZOOM_START)
  }

  function _pixelesALatDelta(map: MaplibreMap, lon: number, lat: number, pixeles: number): number {
    try {
      const screenPt = map.project([lon, lat])
      const offsetPt = map.unproject([screenPt.x, screenPt.y - pixeles])
      return offsetPt.lat - lat
    } catch {
      return pixeles * 0.0000001
    }
  }

  function _aplicarDesplazamientoVerticalPostes(rawFeatures: MapFeature[]): MapFeature[] {
    if (!Array.isArray(rawFeatures) || !rawFeatures.length) return rawFeatures || []

    const map = getMap()
    const zoom = map ? map.getZoom() : 0
    const progress = _stackProgress(zoom)

    const polesById = new Map<number, { id: number; coords: [number, number] }>()
    rawFeatures.forEach((f) => {
      if (
        f &&
        f.properties &&
        esCategoriaPoste(f.properties.categoria) &&
        f.geometry &&
        f.geometry.type === 'Point' &&
        isPointCoords(f.geometry.coordinates)
      ) {
        const id = Number(f.id || f.properties.id)
        polesById.set(id, { id, coords: [Number(f.geometry.coordinates[0]), Number(f.geometry.coordinates[1])] })
      }
    })

    const anchoredGroups = new Map<number, MapFeature[]>()
    rawFeatures.forEach((f) => {
      if (!f || !f.properties || f.geometry?.type !== 'Point' || !isPointCoords(f.geometry.coordinates)) return
      const cat = normalizarCategoriaMapa(f.properties.categoria)
      if (esCategoriaPoste(cat) || cat === 'ducto' || cat === 'cables') return

      let poleId = Number(f.properties.poste_ref_id)
      if (!poleId || !polesById.has(poleId)) {
        const [lon, lat] = f.geometry.coordinates
        for (const [pid, pdata] of polesById.entries()) {
          const [plon, plat] = pdata.coords
          if (Math.abs(lon - plon) < 0.00002 && Math.abs(lat - plat) < 0.00002) {
            poleId = pid
            f.properties.poste_ref_id = pid
            break
          }
        }
      }
      if (poleId && polesById.has(poleId)) {
        const list = anchoredGroups.get(poleId)
        if (list) list.push(f)
        else anchoredGroups.set(poleId, [f])
      }
    })

    const prioridades: Record<string, number> = {
      reserva: 1, luminaria: 1,
      manga: 2, fusion: 2,
      cajanap: 3, caja: 3, splitter: 3, olt: 3, odf: 3, armario: 3,
    }

    return rawFeatures.map((f) => {
      if (!f || !f.properties || f.geometry?.type !== 'Point') return f
      const poleId = Number(f.properties.poste_ref_id)
      if (!poleId || !polesById.has(poleId)) return f

      const poleData = polesById.get(poleId)
      if (!poleData) return f
      const group = anchoredGroups.get(poleId) || []

      group.sort((a, b) => {
        const instA = parseInstProps(a.properties?.propiedades_instancia)
        const instB = parseInstProps(b.properties?.propiedades_instancia)
        const catA = String(a.properties?.categoria || '').toLowerCase()
        const catB = String(b.properties?.categoria || '').toLowerCase()
        const prioA = instA.tipo === 'Reserva' || instA.reserva_m ? 1 : prioridades[catA] || 3
        const prioB = instB.tipo === 'Reserva' || instB.reserva_m ? 1 : prioridades[catB] || 3
        if (prioA !== prioB) return prioA - prioB
        return (Number(a.id || a.properties?.id) || 0) - (Number(b.id || b.properties?.id) || 0)
      })

      const idxInGroup = group.indexOf(f)
      if (idxInGroup < 0) return f
      if (progress === 0 || !map) return f

      const [plon, plat] = poleData.coords
      const pixelesNorte = STACK_PX_MAX * progress * (idxInGroup + 1)
      const latDelta = _pixelesALatDelta(map, plon, plat, pixelesNorte)

      return {
        ...f,
        geometry: { ...f.geometry, coordinates: [plon, plat + latDelta] },
      }
    })
  }

  function _setFeatureData(): void {
    const src = getMap()?.getSource('ftth-elementos') as GeoJSONSource | undefined
    if (src) {
      const featuresWithId = _currentFeatures.map((f) => {
        if (!f) return f
        const fid = f.id ?? (f.properties && f.properties.id)
        return { ...f, id: fid }
      })
      const shifted = _aplicarDesplazamientoVerticalPostes(featuresWithId)
      src.setData(toGeoJsonFeatureCollection(shifted))
    }
  }

  // ── Cola de objetos pendientes ────────────────────────────────────────────
  function _encolarPendiente(
    tempId: string,
    body: PendienteGuardarBody,
    etiqueta: string,
    alGuardar: ((feature: MapFeature) => Promise<void>) | null = null,
    meta: CablePendienteMeta | null = null,
    color: string | null = null
  ): void {
    _pendientesGuardar.push({ tempId, body, etiqueta, alGuardar, meta, color })
    _avisarPendientes()
  }

  function _clavePendientes(): string {
    return `fibermap-pendientes-${currentProject.getId() || 'global'}`
  }

  function _persistirPendientes(): void {
    try {
      const items = _pendientesGuardar.map((i) => ({
        tempId: i.tempId,
        body: i.body,
        etiqueta: i.etiqueta,
        meta: i.meta,
        color: i.color,
      }))
      localStorage.setItem(_clavePendientes(), JSON.stringify(items))
    } catch (e) {
      console.warn('[pendientes] no se pudo guardar el borrador:', e)
    }
  }

  function _avisarPendientes(): void {
    _persistirPendientes()
    appEvents.emit('ftth-pendientes', { n: _pendientesGuardar.length })
  }

  function pendientesCount(): number {
    return _pendientesGuardar.length
  }

  function descartarPendientes(tempIds: Array<string | number>): number {
    const ids = new Set((Array.isArray(tempIds) ? tempIds : []).map((id) => String(id)))
    if (!ids.size) return 0
    const antes = _pendientesGuardar.length
    _pendientesGuardar = _pendientesGuardar.filter((item) => !ids.has(String(item.tempId)))
    const eliminados = antes - _pendientesGuardar.length
    ids.forEach((tempId) => _quitarFeature(tempId))
    _avisarPendientes()
    return eliminados
  }

  function _crearAlGuardarCable(
    meta: CablePendienteMeta | null
  ): ((feature: MapFeature) => Promise<void>) | null {
    if (!meta) return null
    return async (feature: MapFeature) => {
      const { nodoInicioId, nodoFinId } = meta
      const cableId = feature.properties?.id
      if (cableId == null) return
      try {
        const mRes = await fetch(apiUrl(`/api/cables/${cableId}/materializar-hilos`), {
          method: 'POST',
        })
        if (!mRes.ok) return
        if (!nodoInicioId && !nodoFinId) return
        const hRes = await fetch(apiUrl(`/api/cables/${cableId}/hilos`))
        if (!hRes.ok) return
        const hData = (await hRes.json()) as HilosResponse
        const promises: Array<Promise<Response>> = []
        for (const t of hData.tubos || []) {
          for (const h of t.hilos || []) {
            if (h.id == null) continue
            if (nodoInicioId) {
              promises.push(
                fetch(apiUrl(`/api/fibras/${h.id}/extremos/A`), {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ nodo_id: nodoInicioId }),
                })
              )
            }
            if (nodoFinId) {
              promises.push(
                fetch(apiUrl(`/api/fibras/${h.id}/extremos/B`), {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ nodo_id: nodoFinId }),
                })
              )
            }
          }
        }
        await Promise.allSettled(promises)
      } catch (e) {
        console.warn('[pendientes] error materializando o anclando:', e)
      }
    }
  }

  let _pendientesRestaurados = false
  function _restaurarPendientes(): void {
    if (_pendientesRestaurados) return
    _pendientesRestaurados = true
    let items: SerializedPendiente[] = []
    try {
      const raw = localStorage.getItem(_clavePendientes())
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed)) items = parsed as SerializedPendiente[]
      }
    } catch (e) {
      console.warn('[pendientes] borrador ilegible, se descarta:', e)
      return
    }
    const existentes = new Set(_pendientesGuardar.map((i) => i.tempId))
    for (const it of items) {
      if (!it || !it.tempId || existentes.has(it.tempId)) continue
      const body = it.body || { proyecto_id: 0, tipo_id: 0, categoria: 'poste' }
      const categoria = body.categoria || 'poste'
      const esLineal = categoria === 'cables' || categoria === 'ducto'
      const geometria: MapGeometry = esLineal
        ? { type: 'LineString', coordinates: body.coords_json || [] }
        : { type: 'Point', coordinates: [Number(body.lon), Number(body.lat)] }
      const feat = _featureProvisional(
        categoria,
        body.tipo_id,
        it.etiqueta || categoria,
        it.color || '#1d68bd',
        geometria
      )
      if (!feat.properties) feat.properties = {}
      feat.properties.id = it.tempId
      feat.properties.pendiente = true
      feat.properties.propiedades_instancia = body.propiedades_instancia || {}
      _addFeatureToMap(feat)
      const alGuardar = it.meta && it.meta.cat === 'cables' ? _crearAlGuardarCable(it.meta) : null
      _pendientesGuardar.push({
        tempId: it.tempId,
        body,
        etiqueta: it.etiqueta || categoria,
        alGuardar,
        meta: it.meta ?? null,
        color: it.color ?? null,
      })
    }
    _avisarPendientes()
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', (e: BeforeUnloadEvent) => {
      if (!_pendientesGuardar.length) return
      e.preventDefault()
      e.returnValue = ''
    })
  }

  function _featureProvisional(
    categoria: string,
    tipoId: number | string,
    tipoNombre: string,
    color: string | undefined,
    geometry: MapGeometry
  ): MapFeature {
    return {
      type: 'Feature',
      geometry,
      properties: {
        id: 'tmp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
        pendiente: true,
        categoria,
        tipo_id: tipoId,
        tipo_nombre: tipoNombre || categoria,
        color: color || '#1d68bd',
        propiedades_tipo: {},
        propiedades_instancia: {},
      },
    }
  }

  function _geometriaCompleta(id: number | string): MapGeometry | null {
    const objetivo = Number(id)
    if (!Number.isFinite(objetivo)) return null
    const feat = _currentFeatures.find((f) => f && f.properties && Number(f.properties.id) === objetivo)
    return (feat && feat.geometry) || null
  }

  function _replaceFeature(tempId: string, feature: MapFeature): void {
    let encontrada = false
    _currentFeatures = _currentFeatures.map((f) => {
      if (f.properties && f.properties.id === tempId) {
        encontrada = true
        return feature
      }
      return f
    })
    if (!encontrada) _currentFeatures.push(feature)
    _setFeatureData()
    _actualizarEscalaMapa(getMap(), _currentFeatures)
    _updateStats()
  }

  function _quitarFeature(tempId: string): void {
    _currentFeatures = _currentFeatures.filter((f) => !(f.properties && f.properties.id === tempId))
    _setFeatureData()
    _actualizarEscalaMapa(getMap(), _currentFeatures)
    _updateStats()
  }

  function _addFeatureToMap(feature: MapFeature): void {
    const map = getMap()
    if (!map) return
    _currentFeatures.push(feature)
    if (map.getSource('ftth-elementos')) {
      _setFeatureData()
      _actualizarEscalaMapa(map, _currentFeatures)
    } else {
      _ensureFTTHLayers(map, _currentFeatures)
    }
    _updateStats()
  }

  function _updateStats(): void {
    const count = (cat: string) => _currentFeatures.filter((f) => f.properties && f.properties.categoria === cat).length
    const el = (id: string, val: number) => {
      const node = document.getElementById(id)
      if (node) node.textContent = String(val)
    }
    el('stat-postes', count('poste'))
    el('stat-cajas', count('cajanap'))
    el('stat-mangas', count('manga'))
    el('stat-ductos', count('ducto'))
    el('stat-olts', count('olt'))
    el('stat-odfs', count('odf'))
  }

  function _toast(msg: string, tipo?: 'info' | 'success' | 'warning' | 'error'): void {
    showToast(msg, tipo)
  }

  // ── Selección Directa de Objeto desde la Barra Lateral ───────────────────
  async function seleccionarObjeto(categoria: string): Promise<void> {
    const projectId = currentProject.getId()
    if (!projectId) {
      _toast('Debes seleccionar o crear un proyecto arriba a la izquierda antes de agregar elementos.', 'warning')
      return
    }

    appEvents.emit('ftth:objeto-seleccionado', { categoria })

    const tiposSrv = getTiposService()
    let tipos: TipoCatalogoItem[] = []
    try {
      if (tiposSrv && typeof tiposSrv.getTipos === 'function') {
        tipos = await tiposSrv.getTipos(categoria)
      }
    } catch (e) {
      console.warn('Error buscando tipos:', e)
    }

    if (tipos && tipos.length > 0) {
      mostrarPickerDeTipos(categoria, tipos)
    } else {
      console.log('No hay tipos para', categoria, '— auto-creando...')
      const def = DEFAULT_DEFS[categoria] || {
        nombre: `${CAT_LABELS[categoria] || categoria} Estándar`,
        color: '#1d68bd',
        props: {},
      }
      try {
        const res = await fetch(apiUrl('/api/tipos/'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            proyecto_id: Number(projectId),
            categoria,
            nombre_id: def.nombre,
            color_mapa: def.color,
            foto: null,
            observaciones: 'Creado automáticamente por selección rápida',
            propiedades: def.props,
          }),
        })
        if (res.ok) {
          const nuevoTipo = (await res.json()) as TipoCatalogoItem
          activarModoColocacion(
            categoria,
            nuevoTipo.id,
            nuevoTipo.nombre_id || def.nombre,
            nuevoTipo.color_mapa || def.color
          )
        } else if (tiposSrv && typeof tiposSrv.openModal === 'function') {
          tiposSrv.openModal(categoria)
        }
      } catch (err) {
        console.error('Error auto-creando tipo:', err)
        if (tiposSrv && typeof tiposSrv.openModal === 'function') {
          tiposSrv.openModal(categoria)
        }
      }
    }
  }

  function mostrarPickerDeTipos(categoria: string, tipos: TipoCatalogoItem[]): void {
    const islands = getIslandsUi()
    if (!islands || typeof islands.openTypePicker !== 'function') return
    islands.openTypePicker({
      categoria,
      tipos,
      onSelect: (sel: { id: number | string; nombre: string; color?: string }) => {
        activarModoColocacion(categoria, sel.id, sel.nombre, sel.color)
      },
    })
  }

  // ── Modo Colocación / clic en mapa ────────────────────────────────────────
  function activarModoColocacion(
    categoria: string,
    tipoId: number | string,
    tipoNombre: string,
    color = '#1d68bd'
  ): void {
    return _colocacionMapa.activarModoColocacion(categoria, tipoId, tipoNombre, color)
  }

  function desactivarModoColocacion(): void {
    return _colocacionMapa.desactivarModoColocacion()
  }

  function iniciarModoMoverElemento(feature: MapFeature | null | undefined): void {
    return _colocacionMapa.iniciarModoMoverElemento(feature)
  }

  function handleMapClick(e: MapClickEvent): Promise<void> {
    return _colocacionMapa.handleMapClick(e)
  }

  function handleMapDblClick(e: MapLayerMouseEvent): void {
    return _colocacionMapa.handleMapDblClick(e)
  }

  function handleMapMouseMove(e: MapLayerMouseEvent): void {
    return _colocacionMapa.handleMapMouseMove(e)
  }

  function handleMapContextMenu(e: MapLayerMouseEvent): void {
    return _colocacionMapa.handleMapContextMenu(e)
  }

  function agregarObjetoAlPoste(
    categoriaTarget: string,
    posteId: number | string,
    geometry?: MapGeometry | null,
    reservaM?: number | string | null
  ): Promise<void> {
    return _colocacionMapa.agregarObjetoAlPoste(categoriaTarget, posteId, geometry, reservaM)
  }

  function setModoSimple(soloUno: boolean): void {
    return _colocacionMapa.setModoSimple(soloUno)
  }

  // ── Menú Contextual (Clic Derecho) ────────────────────────────────────────
  function showContextMenu(clientPt: { x: number; y: number }, lngLat?: unknown): void {
    return _seleccionMapa.showContextMenu(clientPt, lngLat)
  }

  function ejecutarAccionContextMenu(
    action: string,
    id: number | string,
    extra?: Record<string, unknown>
  ): void {
    return _seleccionMapa.ejecutarAccionContextMenu(action, id, extra)
  }

  async function eliminarElemento(id: number | string, nombre: string, numero?: number | string): Promise<void> {
    const ok = await dialogs.confirm({
      title: 'Eliminar elemento',
      message: `¿Eliminar ${nombre} #${String(numero || id)}?`,
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    try {
      const res = await fetch(apiUrl(`/api/elementos/${id}`), { method: 'DELETE' })
      if (!res.ok) throw new Error(`Error ${res.status}`)
      _currentFeatures = _currentFeatures.filter((f) => f.properties?.id !== id)
      const src = getMap()?.getSource('ftth-elementos') as GeoJSONSource | undefined
      if (src) src.setData(toGeoJsonFeatureCollection(_currentFeatures))
      if (layersBridge && typeof layersBridge.loadCarpetas === 'function') {
        layersBridge.loadCarpetas()
      }
      _toast('Elemento eliminado ✓', 'success')
      _updateStats()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      _toast(msg, 'error')
    }
  }

  // ── Propiedades: delegadas a las islas React ──────────────────────────────
  function parseInstProps(raw: unknown): InstProps {
    let instProps = raw
    if (typeof instProps === 'string') {
      try {
        instProps = JSON.parse(instProps) as unknown
      } catch {
        instProps = {}
      }
    }
    if (!instProps || Array.isArray(instProps) || typeof instProps !== 'object') return {}
    return instProps as InstProps
  }

  function _getColorEtiquetaModal(): string {
    return '#0284c7'
  }

  function loadPropHistory(): Promise<unknown[]> {
    return Promise.resolve([])
  }

  function loadPropPhotos(): Promise<unknown[]> {
    return Promise.resolve([])
  }

  function showPropertiesModal(props: MapFeatureProps | null | undefined, geometry?: MapGeometry | null): void {
    if (!props) return
    const catLower = String(props.categoria || '').toLowerCase()
    const fibra = getFibraInspectorService()
    if (catLower === 'cables' && fibra && typeof fibra.abrir === 'function' && props.id != null) {
      fibra.abrir(props.id, { properties: props, geometry })
      return
    }
    const armario = getArmarioPropsService()
    if (
      ['armario', 'pop'].includes(catLower) &&
      armario &&
      typeof armario.abrir === 'function' &&
      props.id != null
    ) {
      armario.abrir(props.id, { properties: props, geometry })
      return
    }
    const islands = getIslandsUi()
    if (islands && typeof islands.openElementProperties === 'function') {
      islands.openElementProperties(props, geometry)
    }
  }

  async function showPropertiesModalById(id: number | string | null | undefined, ev?: Event): Promise<void> {
    if (ev) {
      try {
        ev.preventDefault()
        ev.stopPropagation()
      } catch {
        // evento no cancelable
      }
    }
    if (!id) return
    try {
      const res = await fetch(apiUrl(`/api/elementos/${id}`))
      if (!res.ok) {
        const msg = `No se pudieron abrir las propiedades del elemento #${String(id)} (la API respondió ${res.status}).`
        showToast(msg, 'warning')
        return
      }
      const fetched = (await res.json()) as { properties?: MapFeatureProps; geometry?: MapGeometry | null } & MapFeatureProps
      showPropertiesModal(fetched.properties || fetched, fetched.geometry)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('Error loading element properties:', e)
      showToast(`No se pudieron abrir las propiedades del elemento #${String(id)}: ${msg}`, 'warning')
    }
  }

  function switchPropTab(): void {
    // noop legacy
  }

  async function guardarPropiedadesElemento(): Promise<void> {
    // noop legacy
  }

  // ── Inicialización ────────────────────────────────────────────────────────
  let _initialized = false
  let _stackRaf: number | null = null
  let _contextMenuBound = false

  function _handleZoomForStack(): void {
    if (_stackRaf !== null) return
    _stackRaf = requestAnimationFrame(() => {
      _stackRaf = null
      _setFeatureData()
    })
  }

  function _handleKeyDown(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
    _colocacionMapa.cancelarTrazadoCable()
    _colocacionMapa.cancelarColocacionPorEscape()
  }

  function _handleCanvasContextMenu(e: MouseEvent): void {
    e.preventDefault()
  }

  function init(): void {
    const map = getMap()
    if (!map) {
      console.error('FTTHMapa.init(): mapa no está disponible!')
      return
    }

    if (_initialized) {
      console.log('FTTHMapa.init(): ya inicializado, re-registrando handlers...')
    }
    _initialized = true

    console.log('FTTHMapa.init(): inicializando handlers de clic...')

    map.off('click', handleMapClick)
    map.on('click', handleMapClick)
    map.off('dblclick', handleMapDblClick)
    map.on('dblclick', handleMapDblClick)
    map.off('mousemove', handleMapMouseMove)
    map.on('mousemove', handleMapMouseMove)
    map.off('contextmenu', handleMapContextMenu)
    map.on('contextmenu', handleMapContextMenu)

    map.off('zoom', _handleZoomForStack)
    map.on('zoom', _handleZoomForStack)

    if (!_contextMenuBound) {
      _contextMenuBound = true
      map.getCanvas().addEventListener('contextmenu', _handleCanvasContextMenu, { capture: false })
    }

    document.removeEventListener('keydown', _handleKeyDown)
    document.addEventListener('keydown', _handleKeyDown)

    appEvents.removeEventListener('project-changed', cargarTodosElementos)
    appEvents.addEventListener('project-changed', cargarTodosElementos)
    appEvents.removeEventListener('ftth:flags', _alCambiarFlagsEscala)
    appEvents.addEventListener('ftth:flags', _alCambiarFlagsEscala)

    _restaurarPendientes()
    _actualizarEscalaMapa(map, _currentFeatures)

    if (typeof map.isStyleLoaded === 'function' && map.isStyleLoaded()) {
      void cargarTodosElementos()
    } else {
      map.once('load', () => {
        void cargarTodosElementos()
      })
    }
  }

  function _resolverTemporales(body: PendienteGuardarBody, idsReales: Map<string, number | string>): PendienteGuardarBody {
    const props = body && body.propiedades_instancia
    if (!props || !idsReales.size) return body
    const cambio = (v: unknown) => (typeof v === 'string' && idsReales.has(v) ? idsReales.get(v) : v)
    if (Array.isArray(props.postes_intermedios)) {
      props.postes_intermedios = props.postes_intermedios.map(cambio)
    }
    if (Array.isArray(props.trazado_ruta)) {
      props.trazado_ruta = props.trazado_ruta.map((p) =>
        p && typeof p === 'object' && 'poste' in p
          ? { ...(p as Record<string, unknown>), poste: cambio((p as Record<string, unknown>).poste) }
          : p
      )
    }
    return body
  }

  async function guardarObjetos(): Promise<number> {
    const enCola = _pendientesGuardar.slice()
    if (!enCola.length) {
      showToast('No hay objetos pendientes de guardar', 'info')
      return 0
    }
    let guardados = 0
    const pendientesRestantes: PendienteGuardarItem[] = []
    const fallos: string[] = []
    const idsReales = new Map<string, number | string>()

    for (const item of enCola) {
      try {
        const res = await fetch(apiUrl('/api/elementos/'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(_resolverTemporales(item.body, idsReales)),
        })
        if (!res.ok) {
          const err = (await res.json().catch(() => ({ detail: 'Error de red' }))) as {
            detail?: string
            message?: string
          }
          throw new Error(err.detail || err.message || `Error ${res.status}`)
        }
        const feature = (await res.json()) as MapFeature
        _replaceFeature(item.tempId, feature)
        const realId = feature.properties?.id
        if (item.tempId && realId != null) idsReales.set(item.tempId, realId)
        console.log('[guardar] guardado:', realId, item.etiqueta)
        if (item.alGuardar) {
          try {
            await item.alGuardar(feature)
          } catch (e) {
            console.warn('[guardar] pos-proceso:', e)
          }
        }
        guardados++
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        pendientesRestantes.push(item)
        console.error('[guardar] falló', item.etiqueta, err)
        fallos.push(`${item.etiqueta}: ${msg}`)
      }
    }

    _pendientesGuardar = pendientesRestantes
    _avisarPendientes()

    try {
      if (layersBridge && typeof layersBridge.loadCarpetas === 'function') {
        layersBridge.loadCarpetas()
      }
      await cargarTodosElementos()
    } catch (e) {
      console.warn('[guardar] no se pudo refrescar del servidor:', e)
    }
    _updateStats()
    desactivarModoColocacion()
    console.log(`[guardar] pendientes guardados=${guardados} fallos=${fallos.length}`)

    if (fallos.length) {
      showToast(`Guardados ${guardados} · ${fallos.length} con error: ${fallos[0]}`, 'error')
    } else {
      showToast(`✓ ${guardados} objeto(s) guardado(s)`, 'success')
    }
    return guardados
  }

  async function eliminarElementoDirecto(id: number | string): Promise<void> {
    const numId = Number(id)
    _currentFeatures = _currentFeatures.filter((f) => f.properties?.id !== numId)
    const src = getMap()?.getSource('ftth-elementos') as GeoJSONSource | undefined
    if (src) src.setData(toGeoJsonFeatureCollection(_currentFeatures))
    const res = await fetch(apiUrl(`/api/elementos/${id}`), { method: 'DELETE' })
    if (!res.ok) throw new Error(`Error ${res.status}`)
    _updateStats()
  }

  async function irAElemento(id: number | string): Promise<void> {
    const map = getMap()
    if (!map || !id) return
    const numId = Number(id)

    let feat = _currentFeatures.find((f) => Number(f.id || (f.properties && f.properties.id)) === numId)
    if (!feat) {
      try {
        const res = await fetch(apiUrl(`/api/elementos/${numId}?_t=${Date.now()}`), { cache: 'no-store' })
        if (res.ok) feat = (await res.json()) as MapFeature
      } catch {
        // elemento no encontrado
      }
    }
    if (!feat || !feat.geometry) return

    let center: [number, number] | null = null
    if (feat.geometry.type === 'Point' && isPointCoords(feat.geometry.coordinates)) {
      center = [Number(feat.geometry.coordinates[0]), Number(feat.geometry.coordinates[1])]
    } else if (feat.geometry.type === 'LineString' && isLineCoords(feat.geometry.coordinates)) {
      const coords = feat.geometry.coordinates
      const mid = Math.floor(coords.length / 2)
      if (isPointCoords(coords[mid])) {
        center = [Number(coords[mid][0]), Number(coords[mid][1])]
      }
    }

    if (center) {
      map.flyTo({ center, zoom: 19, duration: 1200 })
      const props = feat.properties || {}
      const catLabel = props.tipo_nombre || props.categoria || 'Elemento'
      showToast(`Enfocando ${catLabel} #${String(props.numero || numId)} en el mapa`, 'info')
      const targetFeat = feat
      const targetCenter = center
      setTimeout(() => {
        showPropertiesPopup(targetFeat, { lng: targetCenter[0], lat: targetCenter[1] })
      }, 1250)
    }
  }

  function fitToElements(): void {
    const map = getMap()
    const maplibregl = getMaplibre()
    if (!map || !maplibregl || !_currentFeatures.length) return
    const bounds = new maplibregl.LngLatBounds()
    let count = 0
    _currentFeatures.forEach((f) => {
      if (!f.geometry) return
      if (f.geometry.type === 'Point' && isPointCoords(f.geometry.coordinates)) {
        bounds.extend([Number(f.geometry.coordinates[0]), Number(f.geometry.coordinates[1])])
        count++
      } else if (f.geometry.type === 'LineString' && isLineCoords(f.geometry.coordinates)) {
        f.geometry.coordinates.forEach((pt) => {
          if (isPointCoords(pt)) {
            bounds.extend([Number(pt[0]), Number(pt[1])])
            count++
          }
        })
      }
    })
    if (count > 0) {
      map.fitBounds(bounds, { padding: 80, maxZoom: 18, duration: 1000 })
      showToast('Centrado en los elementos del mapa', 'info')
    }
  }

  // ── Iluminación de trazabilidad óptica en el mapa exterior ────────────────
  let _traceAnimId: number | null = null

  async function iluminarTraza(cableIds: Array<number | string>): Promise<void> {
    const map = getMap()
    if (!map) return
    const cIds = (cableIds || []).map(Number).filter(Number.isFinite)
    if (!cIds.length) {
      limpiarTraza()
      return
    }

    const features = _currentFeatures.filter(
      (f) => f && cIds.includes(Number(f.id || (f.properties && f.properties.id)))
    )
    if (features.length < cIds.length) {
      for (const cid of cIds) {
        if (!features.some((f) => Number(f.id || (f.properties && f.properties.id)) === cid)) {
          try {
            const res = await fetch(apiUrl(`/api/elementos/${cid}`))
            if (res.ok) {
              const feat = (await res.json()) as MapFeature
              if (feat && feat.geometry) features.push(feat)
            }
          } catch {
            // se omite cable no encontrado
          }
        }
      }
    }

    if (!features.length) return

    const col = '#f59e0b'
    const fc = toGeoJsonFeatureCollection(features)

    const srcId = 'ftth-trace-pulse-source'
    const glowLayerId = 'ftth-trace-glow-layer'
    const pulseLayerId = 'ftth-trace-pulse-layer'

    if (map.getLayer(pulseLayerId)) {
      try {
        map.removeLayer(pulseLayerId)
      } catch {
        // capa no existente
      }
    }

    const src = map.getSource(srcId) as GeoJSONSource | undefined
    if (src) {
      src.setData(fc)
    } else {
      map.addSource(srcId, { type: 'geojson', data: fc })
    }

    if (!map.getLayer(glowLayerId)) {
      map.addLayer({
        id: glowLayerId,
        type: 'line',
        source: srcId,
        paint: {
          'line-color': col,
          'line-width': 6.5,
          'line-opacity': 0.95,
        },
      })
    } else {
      map.setPaintProperty(glowLayerId, 'line-color', col)
      map.setPaintProperty(glowLayerId, 'line-width', 6.5)
      map.setPaintProperty(glowLayerId, 'line-opacity', 0.95)
      map.setLayoutProperty(glowLayerId, 'visibility', 'visible')
    }

    const maplibregl = getMaplibre()
    if (maplibregl) {
      try {
        const bounds = new maplibregl.LngLatBounds()
        features.forEach((f) => {
          if (f.geometry && f.geometry.type === 'LineString' && isLineCoords(f.geometry.coordinates)) {
            f.geometry.coordinates.forEach((c) => {
              if (isPointCoords(c)) bounds.extend([Number(c[0]), Number(c[1])])
            })
          }
        })
        if (!bounds.isEmpty()) {
          map.fitBounds(bounds, { padding: 90, maxZoom: 18, duration: 500 })
        }
      } catch {
        // bounds vacíos
      }
    }

    if (_traceAnimId !== null) {
      cancelAnimationFrame(_traceAnimId)
      _traceAnimId = null
    }
  }

  function limpiarTraza(): void {
    if (_traceAnimId !== null) {
      cancelAnimationFrame(_traceAnimId)
      _traceAnimId = null
    }
    const map = getMap()
    if (!map) return
    const srcId = 'ftth-trace-pulse-source'
    const glowLayerId = 'ftth-trace-glow-layer'
    const pulseLayerId = 'ftth-trace-pulse-layer'

    if (map.getLayer(pulseLayerId)) {
      try {
        map.removeLayer(pulseLayerId)
      } catch {
        // capa ya eliminada
      }
    }
    if (map.getLayer(glowLayerId)) {
      map.setLayoutProperty(glowLayerId, 'visibility', 'none')
    }
    const src = map.getSource(srcId) as GeoJSONSource | undefined
    if (src) {
      src.setData({ type: 'FeatureCollection', features: [] })
    }
  }

  return {
    init,
    cargarTodosElementos,
    fitToElements,
    seleccionarObjeto,
    activarModoColocacion,
    desactivarModoColocacion,
    setModoSimple,
    guardarObjetos,
    pendientesCount,
    descartarPendientes,
    getPendientes: () => _pendientesGuardar,
    mostrarPickerDeTipos,
    eliminarElementoDirecto,
    guardarPropiedadesElemento,
    switchPropTab,
    loadPropHistory,
    loadPropPhotos,
    showPropertiesModal,
    showPropertiesModalById,
    ejecutarAccionContextMenu,
    irAElemento,
    resaltarElemento,
    iluminarTraza,
    limpiarTraza,
    obtenerFeature: (id: number | string) =>
      _currentFeatures.find((f) => (f.properties && f.properties.id == id) || f.id == id),
    tieneDiagrama,
    abrirDiagramaDelElemento,
    abrirDiagramaGlobal,
    calcularEventoOTDR,
    localizarEventoOTDR,
    limpiarEventoOTDR,
    obtenerCablesDeNodo,
    abrirHerramientaOTDRGlobal,
    categorias: catsMapa,
  }
}

export const FTTHMapa = crearFTTHMapa()
