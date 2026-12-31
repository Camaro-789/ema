/**
 * mapaClientes.ts
 * Carga y renderizado de la capa de clientes CRM y su popup en MapLibre.
 */
import type { GeoJSONSource, MapLayerMouseEvent, Map as MaplibreMap } from 'maplibre-gl'
import { appEvents } from '@/lib/events/appEvents'
import { currentProject } from '@/lib/project/currentProject'
import { getMaplibre } from './mapService'
import { toGeoJsonFeatureCollection, type MapFeature } from './types'
import type { ClienteApiItem } from './mapaTypes'

export interface MapaClientesDeps {
  apiUrl: (path: string) => string
  getMap: () => MaplibreMap | null
}

export function createMapaClientesLoader(deps: MapaClientesDeps) {
  const { apiUrl, getMap } = deps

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


  return { cargarClientesMapa }
}
