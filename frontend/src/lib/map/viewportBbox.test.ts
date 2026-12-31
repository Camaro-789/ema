import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  boundsContainedInViewport,
  boundsIntersectViewport,
  computeFeaturesBounds,
  formatExpandedBbox,
  mergeViewportFeatures,
  shouldUseViewportBbox,
  VIEWPORT_BBOX_MIN_ZOOM,
  VIEWPORT_BBOX_THRESHOLD,
} from './viewportBbox.ts'
import type { MapFeature } from './types.ts'

function makeFeature(id: number | string, pendiente = false): MapFeature {
  return {
    type: 'Feature',
    id,
    geometry: { type: 'Point', coordinates: [-72.22, 7.77] },
    properties: { id, categoria: 'poste', pendiente },
  }
}

describe('viewportBbox — carga espacial para proyectos grandes', () => {
  it('activa bbox solo cuando supera el umbral y el zoom es suficiente', () => {
    assert.equal(shouldUseViewportBbox(VIEWPORT_BBOX_THRESHOLD, VIEWPORT_BBOX_MIN_ZOOM), false)
    assert.equal(shouldUseViewportBbox(VIEWPORT_BBOX_THRESHOLD + 1, VIEWPORT_BBOX_MIN_ZOOM - 1), false)
    assert.equal(shouldUseViewportBbox(VIEWPORT_BBOX_THRESHOLD + 1, VIEWPORT_BBOX_MIN_ZOOM), true)
  })

  it('calcula bbox expandido y acotado al rango geográfico', () => {
    const bbox = formatExpandedBbox({
      getWest: () => -72.24,
      getSouth: () => 7.75,
      getEast: () => -72.20,
      getNorth: () => 7.79,
    }, 0.25)
    assert.equal(bbox, '-72.250000,7.740000,-72.190000,7.800000')
  })

  it('mezcla features parciales sin perder los de otras zonas ni provisionales', () => {
    const actuales = [makeFeature(1), makeFeature(2), makeFeature('tmp-1', true)]
    const servidor = [makeFeature(2), makeFeature(3)]
    const result = mergeViewportFeatures(servidor, actuales, true)
    const ids = result.map((f) => f.id)
    assert.deepEqual(ids, [1, 2, 3, 'tmp-1'])
  })

  it('calcula bounds ignorando pendientes y coordenadas vacías', () => {
    const line: MapFeature = {
      type: 'Feature',
      id: 10,
      geometry: {
        type: 'LineString',
        coordinates: [[-72.236, 7.771], [-72.233, 7.774]],
      },
      properties: { id: 10, categoria: 'cables' },
    }
    const zero: MapFeature = {
      type: 'Feature',
      id: 11,
      geometry: { type: 'Point', coordinates: [0, 0] },
      properties: { id: 11, categoria: 'poste' },
    }
    const pending: MapFeature = {
      type: 'Feature',
      id: 'tmp-2',
      geometry: { type: 'Point', coordinates: [-70, 8] },
      properties: { id: 'tmp-2', categoria: 'poste', pendiente: true },
    }
    assert.equal(computeFeaturesBounds([zero, pending]), null)
    assert.deepEqual(computeFeaturesBounds([line, zero, pending]), [
      [-72.236, 7.771],
      [-72.233, 7.774],
    ])
  })

  it('detecta si los elementos quedan fuera del viewport actual', () => {
    const sasaBounds: [[number, number], [number, number]] = [
      [-72.23663, 7.77087],
      [-72.23293, 7.77369],
    ]
    const defaultViewport = {
      getWest: () => -72.22876,
      getSouth: () => 7.76374,
      getEast: () => -72.22124,
      getNorth: () => 7.76826,
    }
    assert.equal(boundsIntersectViewport(sasaBounds, defaultViewport), false)

    const sasaViewport = {
      getWest: () => -72.238,
      getSouth: () => 7.769,
      getEast: () => -72.231,
      getNorth: () => 7.775,
    }
    assert.equal(boundsIntersectViewport(sasaBounds, sasaViewport), true)
    assert.equal(boundsIntersectViewport(sasaBounds, null), false)

    const sanCristobalParcial: [[number, number], [number, number]] = [
      [-72.23218, 7.76632],
      [-72.22748, 7.76759],
    ]
    assert.equal(boundsContainedInViewport(sanCristobalParcial, defaultViewport), false)
    assert.equal(boundsContainedInViewport(sasaBounds, sasaViewport), true)
  })
})
