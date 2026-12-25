/**
 * seleccion.ts
 * Selección de elementos en el mapa: popup de propiedades, menú contextual,
 * apertura de diagramas y resaltado con pulso azul.
 */
import type { Map as MaplibreMap } from 'maplibre-gl'
import { legacyContext } from '@/lib/legacy/registry'
import { showToast } from '@/lib/ui/toast'
import { isLineCoords, isPointCoords, type InstProps, type MapFeature, type MapFeatureProps, type MapGeometry, type MapaIslandsApi } from './types'

interface DiagramaAbrirApi {
  abrir?: (id: number | string, opts?: Record<string, unknown>) => void
}

interface FlagsPop {
  pop_v25_enabled?: boolean
}

export interface SeleccionDeps {
  getMap: () => MaplibreMap | null | undefined
  getFeatures?: () => MapFeature[]
  getCtxFeature?: () => MapFeature | null | undefined
  getPendientes?: () => unknown[]
  getIslands: () => MapaIslandsApi | null | undefined
  apiUrl: (path: string) => string
  parseInstProps: (raw: unknown) => InstProps
  getColorEtiquetaModal?: (tag: string) => string | undefined
  lanzarPulso: (clave: string, coord: number[], duracion?: number) => void
  guardarObjetos: () => Promise<unknown>
  showPropertiesModal: (props: MapFeatureProps, geometry?: MapGeometry | null) => void
  geometriaCompleta?: (id: number | string) => MapGeometry | null | undefined
  eliminarElemento: (id: number | string, nombre: string, numero: number | string) => void
  iniciarModoMover: (feature: MapFeature) => void
  agregarObjetoAlPoste: (categoria: string, id: number | string, geom?: MapGeometry | null, reservaM?: unknown) => void
  abrirModalExtremosCable: (props: MapFeatureProps, instProps: InstProps) => void
  abrirModalOtdrCable: (props: MapFeatureProps, instProps: InstProps) => void
}

export interface SeleccionMotor {
  resaltarElemento: (id: number | string | null | undefined) => Promise<void>
  textoPuntosRuta: (postesIntermedios: unknown) => string
  showPropertiesPopup: (feature: MapFeature | null | undefined, lngLat?: { lat?: number; lng?: number } | null) => void
  diagramaHabilitado: () => boolean
  tieneDiagrama: (categoria?: string | null) => boolean
  abrirDiagramaGlobal: (id: number | string, categoria?: string, tipoNombre?: string) => void
  abrirDiagramaDelElemento: (props: MapFeatureProps | null | undefined, geometry?: MapGeometry | null) => Promise<boolean>
  showContextMenu: (clientPt: { x: number; y: number }, lngLat?: unknown) => void
  ejecutarAccionContextMenu: (action: string, id: number | string, extra?: Record<string, unknown>) => void
  anchoPanelDerechoMapa: () => number
}

const CATEGORIAS_CON_DIAGRAMA = ['cajanap', 'manga', 'odf', 'armario', 'olt', 'splitter', 'fusion']

export function crearSeleccionMapa(deps: SeleccionDeps): SeleccionMotor {
  const getFeatures = (): MapFeature[] => (deps.getFeatures ? deps.getFeatures() : [])

  function anchoPanelDerechoMapa(): number {
    const panel =
      document.querySelector('[data-shell="panel"]') ||
      document.querySelector('.inspector-root.active .inspector')
    if (!panel || !panel.getBoundingClientRect) return 0
    try {
      const rect = panel.getBoundingClientRect()
      const w = Number(rect.width) || 0
      if (w <= 0 || rect.right < window.innerWidth - 40) return 0
      return Math.min(Math.round(w) + 16, Math.round(window.innerWidth * 0.55))
    } catch {
      return 0
    }
  }

  /** Centra el mapa en un elemento, compensa panel derecho y lanza pulso azul doble. */
  async function resaltarElemento(id: number | string | null | undefined): Promise<void> {
    const map = deps.getMap()
    if (!map || id == null) return
    const numId = Number(id)
    if (!Number.isFinite(numId)) return

    let feat = getFeatures().find(
      (f) => f && (Number(f.id) === numId || (f.properties && Number(f.properties.id) === numId))
    )
    if (!feat) {
      try {
        const res = await fetch(deps.apiUrl(`/api/elementos/${numId}`))
        if (res.ok) feat = (await res.json()) as MapFeature
      } catch (e) {
        console.warn('[FTTHMapa] No se pudo cargar elemento para resaltar:', e)
      }
    }
    if (!feat || !feat.geometry) return

    let center: unknown = null
    if (feat.geometry.type === 'Point' && isPointCoords(feat.geometry.coordinates)) {
      center = feat.geometry.coordinates
    } else if (feat.geometry.type === 'LineString' && isLineCoords(feat.geometry.coordinates)) {
      const pts = feat.geometry.coordinates
      center = pts[Math.floor(pts.length / 2)]
    }
    if (!isPointCoords(center)) return
    const coord: [number, number] = [Number(center[0]), Number(center[1])]

    const padRight = anchoPanelDerechoMapa()
    map.easeTo({
      center: coord,
      duration: 650,
      padding: { top: 40, bottom: 40, left: 40, right: padRight },
      essential: true,
    })
    deps.lanzarPulso(`ruta:${numId}`, coord, 1500)
  }

  function textoPuntosRuta(postesIntermedios: unknown): string {
    if (!Array.isArray(postesIntermedios) || !postesIntermedios.length) return ''
    return postesIntermedios
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n))
      .join(', ')
  }

  function diagramaHabilitado(): boolean {
    const flags = legacyContext.modules.FTTH_FLAGS as FlagsPop | undefined
    return !(flags && flags.pop_v25_enabled === false)
  }

  function tieneDiagrama(categoria?: string | null): boolean {
    if (!diagramaHabilitado()) return false
    return CATEGORIAS_CON_DIAGRAMA.includes(String(categoria || '').toLowerCase())
  }

  function showPropertiesPopup(
    feature: MapFeature | null | undefined,
    lngLat?: { lat?: number; lng?: number } | null
  ): void {
    const props = feature?.properties || {}
    const cat = String(props.categoria || 'elemento')
    const id = props.id
    const numero = props.numero != null ? props.numero : id
    const instProps = deps.parseInstProps(props.propiedades_instancia)
    const tipoProps = deps.parseInstProps(props.propiedades_tipo)
    const nombre = String(instProps.nombre || instProps.name || props.tipo_nombre || cat)

    let latNum = lngLat && lngLat.lat != null ? Number(lngLat.lat) : null
    let lngNum = lngLat && lngLat.lng != null ? Number(lngLat.lng) : null
    if (feature?.geometry?.type === 'Point' && isPointCoords(feature.geometry.coordinates)) {
      lngNum = Number(feature.geometry.coordinates[0])
      latNum = Number(feature.geometry.coordinates[1])
    }
    if (latNum == null || lngNum == null || !Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      return
    }

    const estadoTexto = String(props.estado_label || props.estado_implantacion || 'Implantado')
    const estadoColor = String(props.estado_color || props.color || '#10b981')

    const tipoHub = instProps.tipo_hub || instProps.nivel || tipoProps.nivel || ''
    const tipoHubTexto =
      tipoHub && typeof tipoHub === 'string' ? tipoHub.replace(/_/g, ' ').toUpperCase() : ''

    let tags: string[] = []
    if (Array.isArray(instProps.etiquetas)) tags = instProps.etiquetas.map(String)
    else if (typeof instProps.etiquetas === 'string' && instProps.etiquetas.trim()) {
      tags = instProps.etiquetas.split(',').map((s) => s.trim()).filter(Boolean)
    } else if (typeof instProps.etiqueta === 'string' && instProps.etiqueta.trim()) {
      tags = instProps.etiqueta.split(',').map((s) => s.trim()).filter(Boolean)
    }

    const obs = String(instProps.observaciones || instProps.notes || '').trim()
    const tieneObs =
      obs && obs.toLowerCase() !== 'sin descripción' && obs.toLowerCase() !== 'sin descripcion'
    const tagCols =
      props.etiquetas_colores ||
      (instProps.etiquetas_colores as Record<string, string> | undefined) ||
      {}

    const islands = deps.getIslands()
    if (!islands || typeof islands.openMapPropertiesPopup !== 'function') return
    islands.openMapPropertiesPopup({
      id,
      cat,
      nombre,
      numero,
      estadoTexto,
      estadoColor,
      tipoHubTexto,
      coordsLabel: `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`,
      tags: tags.map((t) => ({
        label: t,
        color: tagCols[t] || deps.getColorEtiquetaModal?.(t) || '#0284c7',
      })),
      obs: tieneObs ? obs : '',
      hasDiagram: tieneDiagrama(cat),
      tipoNombre: props.tipo_nombre || cat,
      lng: lngNum,
      lat: latNum,
    })
  }

  function abrirDiagramaGlobal(id: number | string, categoria?: string, tipoNombre?: string): void {
    if (!diagramaHabilitado()) return
    const catLower = String(categoria || '').toLowerCase()
    const popNativo = legacyContext.modules.POPNativo as DiagramaAbrirApi | undefined
    const popPapel = legacyContext.modules.FTTHPopPapel as DiagramaAbrirApi | undefined
    const diagrama = legacyContext.modules.FTTHDiagrama as DiagramaAbrirApi | undefined

    if (catLower === 'armario' && popNativo && typeof popNativo.abrir === 'function') {
      popNativo.abrir(id, { categoria, tipoNombre })
      return
    }
    if (['cajanap', 'manga', 'armario'].includes(catLower)) {
      if (popPapel && typeof popPapel.abrir === 'function') {
        popPapel.abrir(id, { categoria, tipoNombre })
      } else {
        showToast(
          'El visor de diagramas no se cargó. Recarga con Ctrl+Shift+R y revisa la consola.',
          'error'
        )
      }
      return
    }
    if (diagrama && typeof diagrama.abrir === 'function') {
      diagrama.abrir(id, { categoria, tipoNombre })
    }
  }

  async function abrirDiagramaDelElemento(
    props: MapFeatureProps | null | undefined,
    geometry?: MapGeometry | null
  ): Promise<boolean> {
    if (!props || !tieneDiagrama(props.categoria)) return false

    let activeProps: MapFeatureProps = props
    const esProvisional =
      (typeof activeProps.id === 'string' && activeProps.id.startsWith('tmp-')) ||
      activeProps.pendiente
    let targetId = activeProps.id
    const pendientes = deps.getPendientes ? deps.getPendientes() || [] : []
    if (esProvisional || pendientes.length > 0) {
      showToast('Guardando elementos para abrir el diagrama...', 'info')
      await deps.guardarObjetos()
      const featActual = getFeatures().find(
        (f) =>
          f &&
          f.properties &&
          (f.properties.id === targetId ||
            (f.properties.categoria === activeProps.categoria &&
              f.properties.poste_ref_id === activeProps.poste_ref_id))
      )
      if (featActual?.properties && typeof featActual.properties.id === 'number') {
        targetId = featActual.properties.id
        activeProps = featActual.properties
      }
    }

    if (targetId == null) return false
    const catLower = String(activeProps.categoria || '').toLowerCase()
    const popNativo = legacyContext.modules.POPNativo as DiagramaAbrirApi | undefined
    const popPapel = legacyContext.modules.FTTHPopPapel as DiagramaAbrirApi | undefined
    const diagrama = legacyContext.modules.FTTHDiagrama as DiagramaAbrirApi | undefined

    if (catLower === 'armario' && popNativo && typeof popNativo.abrir === 'function') {
      popNativo.abrir(targetId, {
        categoria: activeProps.categoria,
        tipoNombre: activeProps.tipo_nombre,
      })
      return true
    }
    if (diagrama && typeof diagrama.abrir === 'function') {
      if (
        ['cajanap', 'manga', 'armario'].includes(catLower) &&
        popPapel &&
        typeof popPapel.abrir === 'function'
      ) {
        popPapel.abrir(targetId, {
          categoria: activeProps.categoria,
          tipoNombre: activeProps.tipo_nombre,
        })
        return true
      }
      diagrama.abrir(targetId, {
        categoria: activeProps.categoria,
        tipoNombre: activeProps.tipo_nombre,
      })
      return true
    }
    deps.showPropertiesModal(activeProps, geometry)
    return false
  }

  function showContextMenu(clientPt: { x: number; y: number }, lngLat?: unknown): void {
    const ctxFeature = deps.getCtxFeature ? deps.getCtxFeature() : null
    if (!ctxFeature || !ctxFeature.properties) return
    const props = ctxFeature.properties
    const cat = String(props.categoria || 'elemento').toLowerCase()
    const islands = deps.getIslands()
    if (islands && typeof islands.openMapContextMenu === 'function') {
      islands.openMapContextMenu({
        x: clientPt.x,
        y: clientPt.y,
        lngLat,
        feature: ctxFeature,
        relatedFeature: null,
        hasDiagram: tieneDiagrama(cat),
      })
    }
  }

  /** Ejecuta una acción elegida en MapContextMenuIsland. */
  function ejecutarAccionContextMenu(
    action: string,
    id: number | string,
    extra?: Record<string, unknown>
  ): void {
    const ctxFeature = deps.getCtxFeature ? deps.getCtxFeature() : null
    const feature =
      getFeatures().find((f) => f?.properties && String(f.properties.id) === String(id)) ||
      (ctxFeature?.properties && String(ctxFeature.properties.id) === String(id)
        ? ctxFeature
        : null) ||
      ctxFeature
    const props = feature?.properties || {}
    const cat = String(props.categoria || 'elemento').toLowerCase()
    const instProps = deps.parseInstProps(props.propiedades_instancia)
    const numero = props.numero || props.id || id
    const geometria = deps.geometriaCompleta?.(id) || feature?.geometry

    if (action === 'delete') {
      deps.eliminarElemento(id, String(props.tipo_nombre || cat), numero)
    } else if (action === 'diagrama') {
      void abrirDiagramaDelElemento(props, geometria)
    } else if (action === 'properties') {
      deps.showPropertiesModal(props, geometria)
    } else if (action === 'move') {
      if (feature) deps.iniciarModoMover(feature)
    } else if (action === 'add-caja') {
      deps.agregarObjetoAlPoste('cajanap', id, feature?.geometry)
    } else if (action === 'add-manga') {
      deps.agregarObjetoAlPoste('manga', id, feature?.geometry)
    } else if (action === 'add-reserva') {
      deps.agregarObjetoAlPoste('reserva', id, feature?.geometry, extra?.reserva_m)
    } else if (action === 'cable-extremos') {
      deps.abrirModalExtremosCable(props, instProps)
    } else if (action === 'cable-otdr') {
      deps.abrirModalOtdrCable(props, instProps)
    }
  }

  return {
    resaltarElemento,
    textoPuntosRuta,
    showPropertiesPopup,
    diagramaHabilitado,
    tieneDiagrama,
    abrirDiagramaGlobal,
    abrirDiagramaDelElemento,
    showContextMenu,
    ejecutarAccionContextMenu,
    anchoPanelDerechoMapa,
  }
}

export const FTTHSeleccionMapa = Object.freeze({ crear: crearSeleccionMapa })
