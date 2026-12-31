import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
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
})
