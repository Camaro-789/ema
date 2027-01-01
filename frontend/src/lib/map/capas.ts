/**
 * capas.ts
 * Definición de capas MapLibre del mapa FTTH (estilos, filtros y etiquetas).
 */
import type { ExpressionSpecification, Map as MaplibreMap } from 'maplibre-gl'
import {
  getHiddenCategoryAliases,
  labelVisibility,
  type LabelVisibilityState,
} from '@/lib/labels/labelVisibility'
import { legacyContext } from '@/lib/legacy/registry'
import { FTTHCategoriasMapa } from './categorias'

export const MAP_LABEL_LAYER_IDS = Object.freeze([
  'ftth-postes-layer',
  'ftth-labels-layer',
  'ftth-cajas-mangas-labels-layer',
] as const)

const CATS_POSTE = FTTHCategoriasMapa.poste
const CATS_CAJA_MANGA = FTTHCategoriasMapa.cajaManga
const filtroEn = FTTHCategoriasMapa.filtroEn
const filtroFuera = FTTHCategoriasMapa.filtroFuera

interface IconosRegistrar {
  registrarEnMapa?: (map: MaplibreMap, onReady: () => void) => void
}

export function sufijoEstadoExpr(): ExpressionSpecification {
  return ['case',
    ['==', ['get', 'estado'], 'en_proyecto'], ' · EN PROYECTO',
    ['==', ['get', 'estado'], 'certificado'], ' · CERTIFICADO',
    ['==', ['get', 'estado'], 'no_implantado'], ' · NO IMPLANTADO',
    ['==', ['get', 'estado'], 'no_usable'], ' · NO USABLE',
    ['==', ['get', 'licensing_status'], 1], ' · LIC. EN REVISIÓN',
    ['==', ['get', 'licensing_status'], 2], ' · LICENCIADO',
    '',
  ]
}

export function campoTextoEtiquetaExpr(): ExpressionSpecification {
  return ['concat', ['case',
    ['has', 'pendiente'], ['get', 'tipo_nombre'],
    ['!=', ['coalesce', ['get', 'etiqueta'], ''], ''],
    ['concat', ['get', 'tipo_nombre'], ' #',
      ['to-string', ['coalesce', ['get', 'numero'], ['get', 'id']]],
      '\n[', ['get', 'etiqueta'], ']'],
    ['concat', ['get', 'tipo_nombre'], ' #',
      ['to-string', ['coalesce', ['get', 'numero'], ['get', 'id']]]]], sufijoEstadoExpr()]
}

export function campoTextoEtiquetaFiltradaExpr(
  visibility: LabelVisibilityState = labelVisibility.getSnapshot()
): ExpressionSpecification {
  const hidden = getHiddenCategoryAliases(visibility)
  if (hidden.length === 0) {
    return campoTextoEtiquetaExpr()
  }
  return [
    'case',
    ['in', ['downcase', ['coalesce', ['get', 'categoria'], '']], ['literal', hidden]],
    '',
    campoTextoEtiquetaExpr(),
  ]
}

export function aplicarVisibilidadEtiquetasMapa(
  map: MaplibreMap | null | undefined,
  visibility: LabelVisibilityState = labelVisibility.getSnapshot()
): boolean {
  if (!map) return false
  const expr = campoTextoEtiquetaFiltradaExpr(visibility)
  let updated = false
  for (const layerId of MAP_LABEL_LAYER_IDS) {
    if (!map.getLayer(layerId)) continue
    try {
      map.setLayoutProperty(layerId, 'text-field', expr)
      updated = true
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn(`[capas] no se pudo actualizar text-field en ${layerId}:`, msg)
    }
  }
  return updated
}

export function opacidadEstadoExpr(): ExpressionSpecification {
  return ['case',
    ['==', ['get', 'estado'], 'no_implantado'], 0.5,
    ['==', ['get', 'estado'], 'no_usable'], 0.55,
    1,
  ]
}

/** Capas base: ductos, cables, nodos, halo de estado y cajas/mangas circulares. */
export function asegurarCapasBase(map: MaplibreMap, srcId: string): void {
  // 1. Capa Ductos (Líneas punteadas)
  if (!map.getLayer('ftth-ductos-layer')) {
    map.addLayer({
      id: 'ftth-ductos-layer',
      type: 'line',
      source: srcId,
      filter: ['==', ['get', 'categoria'], 'ducto'],
      paint: {
        'line-color': ['coalesce', ['get', 'color'], '#ff5722'],
        'line-width': 4,
        'line-dasharray': [2, 1],
        'line-opacity': 1,
      },
    })
  }

  // 1b. Cables SÓLIDOS (estilo de línea "sólido" en las propiedades)
  if (!map.getLayer('ftth-cables-layer')) {
    map.addLayer({
      id: 'ftth-cables-layer',
      type: 'line',
      source: srcId,
      filter: ['all', ['==', ['get', 'categoria'], 'cables'], ['!=', ['get', 'rayado'], true]],
      paint: {
        'line-color': ['coalesce', ['get', 'color'], '#0284c7'],
        'line-width': ['coalesce', ['get', 'grosor'], 4],
        'line-opacity': 1,
      },
    })
  }

  // 1b-bis. Cables RAYADOS (estilo de línea "rayado" / Troncal)
  if (!map.getLayer('ftth-cables-rayado-layer')) {
    map.addLayer({
      id: 'ftth-cables-rayado-layer',
      type: 'line',
      source: srcId,
      filter: ['all', ['==', ['get', 'categoria'], 'cables'], ['==', ['get', 'rayado'], true]],
      paint: {
        'line-color': ['coalesce', ['get', 'color'], '#0284c7'],
        'line-width': ['coalesce', ['get', 'grosor'], 4],
        'line-dasharray': [3, 2],
        'line-opacity': 1,
      },
    })
  }

  // 2. Capa Puntos Vectoriales Circulares (nodos con icono SVG encima)
  if (!map.getLayer('ftth-puntos-layer')) {
    map.addLayer({
      id: 'ftth-puntos-layer',
      type: 'circle',
      source: srcId,
      filter: [
        'all',
        ['!=', ['get', 'categoria'], 'ducto'],
        ['!=', ['get', 'categoria'], 'cables'],
        filtroFuera(CATS_POSTE),
        filtroFuera(CATS_CAJA_MANGA),
      ],
      paint: {
        'circle-color': ['coalesce', ['get', 'color'], '#64748b'],
        'circle-radius': 7,
        'circle-stroke-width': 2,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.95,
      },
    })
  }

  // 2b. Halo de color de estado OZMap detrás de cajas/mangas/POP y demás nodos.
  if (!map.getLayer('ftth-estado-halo-layer')) {
    map.addLayer({
      id: 'ftth-estado-halo-layer',
      type: 'circle',
      source: srcId,
      filter: [
        'all',
        ['!=', ['get', 'categoria'], 'ducto'],
        ['!=', ['get', 'categoria'], 'cables'],
        filtroFuera(CATS_POSTE),
      ],
      paint: {
        'circle-color': ['coalesce', ['get', 'estado_color'], ['get', 'color'], '#64748b'],
        'circle-radius': 11,
        'circle-opacity': 0.16,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': ['coalesce', ['get', 'estado_color'], ['get', 'color'], '#64748b'],
        'circle-stroke-opacity': 0.9,
      },
    })
  }

  // 2c. Cajas NAP/CTO y Mangas: círculo nativo (radio 8.4 = +20 % sobre 7).
  if (!map.getLayer('ftth-cajas-mangas-layer')) {
    map.addLayer({
      id: 'ftth-cajas-mangas-layer',
      type: 'circle',
      source: srcId,
      filter: filtroEn(CATS_CAJA_MANGA),
      paint: {
        'circle-color': ['coalesce', ['get', 'estado_color'], ['get', 'color'], '#64748b'],
        'circle-radius': 8.4,
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.97,
      },
    })
  }
}

/**
 * Capas de símbolos/etiquetas: postes SDF, iconos SVG (armario, ODF, OLT...)
 * y etiquetas de cajas/mangas. Espera a que FTTHIconos registre las imágenes.
 */
export function asegurarCapasEtiquetas(
  map: MaplibreMap,
  srcId: string,
  alListo?: () => void
): void {
  const crear = (): void => {
    // 1. Postes (SDF - cuadrado redondeado coloreable por tipo)
    if (!map.getLayer('ftth-postes-layer')) {
      try {
        map.addLayer({
          id: 'ftth-postes-layer',
          type: 'symbol',
          source: srcId,
          filter: filtroEn(CATS_POSTE),
          layout: {
            'icon-image': 'ftth-shape-square',
            'icon-size': 0.75,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'icon-offset': [0, 0],
            'icon-anchor': 'center',
            'text-field': campoTextoEtiquetaFiltradaExpr(),
            'text-size': 12,
            'text-offset': [0, 0.9],
            'text-anchor': 'top',
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          },
          paint: {
            'icon-color': ['coalesce', ['get', 'color'], '#64748b'],
            'icon-halo-color': '#ffffff',
            'icon-halo-width': 2,
            'icon-halo-blur': 0,
            'text-color': '#0f172a',
            'text-halo-color': '#ffffff',
            'text-halo-width': 2,
            'icon-opacity': opacidadEstadoExpr(),
            'text-opacity': opacidadEstadoExpr(),
          },
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        console.warn('[mapa] la capa ftth-postes-layer no se pudo crear:', msg)
      }
    }

    // 2. Nodos con SVG (armario, ODF, OLT, etc.). Cajas/mangas ya no están aquí.
    if (!map.getLayer('ftth-labels-layer')) {
      try {
        map.addLayer({
          id: 'ftth-labels-layer',
          type: 'symbol',
          source: srcId,
          filter: [
            'all',
            ['!=', ['get', 'categoria'], 'ducto'],
            ['!=', ['get', 'categoria'], 'cables'],
            filtroFuera(CATS_POSTE),
            filtroFuera(CATS_CAJA_MANGA),
          ],
          layout: {
            'icon-image': [
              'concat',
              'ftth-ico-',
              ['match', ['downcase', ['get', 'categoria']],
                'caja', 'cajanap',
                'nap', 'cajanap',
                'caja-nap', 'cajanap',
                'caja_nap', 'cajanap',
                ['downcase', ['get', 'categoria']],
              ],
            ],
            'icon-size': 0.34,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'icon-offset': [0, -10],
            'icon-anchor': 'bottom',
            'text-field': campoTextoEtiquetaFiltradaExpr(),
            'text-size': 12,
            'text-offset': [0, 1.1],
            'text-anchor': 'top',
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          },
          paint: {
            'text-color': '#0f172a',
            'text-halo-color': '#ffffff',
            'text-halo-width': 2,
            'icon-opacity': opacidadEstadoExpr(),
            'text-opacity': opacidadEstadoExpr(),
          },
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        console.warn('[mapa] la capa ftth-labels-layer no se pudo crear:', msg)
      }
    }

    // 3. Etiquetas de cajas/mangas (solo texto; el marcador es el círculo).
    if (!map.getLayer('ftth-cajas-mangas-labels-layer')) {
      try {
        map.addLayer({
          id: 'ftth-cajas-mangas-labels-layer',
          type: 'symbol',
          source: srcId,
          filter: filtroEn(CATS_CAJA_MANGA),
          layout: {
            'text-field': campoTextoEtiquetaFiltradaExpr(),
            'text-size': 12,
            'text-offset': [0, 1.15],
            'text-anchor': 'top',
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          },
          paint: {
            'text-color': '#0f172a',
            'text-halo-color': '#ffffff',
            'text-halo-width': 2,
            'text-opacity': opacidadEstadoExpr(),
          },
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        console.warn('[mapa] la capa ftth-cajas-mangas-labels-layer no se pudo crear:', msg)
      }
    }

    if (typeof alListo === 'function') {
      try {
        alListo()
      } catch (e) {
        console.warn('[capas] callback alListo falló:', e)
      }
    }
  }

  const iconos = legacyContext.modules.FTTHIconos as IconosRegistrar | undefined
  if (iconos && typeof iconos.registrarEnMapa === 'function') {
    iconos.registrarEnMapa(map, crear)
  } else {
    crear()
  }
}

export const FTTHCapasMapa = Object.freeze({
  asegurarCapasBase,
  asegurarCapasEtiquetas,
  sufijoEstadoExpr,
  campoTextoEtiquetaExpr,
  campoTextoEtiquetaFiltradaExpr,
  aplicarVisibilidadEtiquetasMapa,
  opacidadEstadoExpr,
})
