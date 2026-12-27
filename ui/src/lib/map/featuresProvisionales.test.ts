import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { conservarFeaturesProvisionales } from './featuresProvisionales.ts'
import type { MapFeature } from './types.ts'

function punto(id: number | string, lon: number, lat: number, pendiente?: boolean): MapFeature {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: { id, categoria: 'cajanap', pendiente },
  }
}

describe('featuresProvisionales — recarga del servidor sin perder pendientes', () => {
  it('conserva los provisionales que el servidor aún no conoce', () => {
    const servidor = [punto(10, -72.24, 7.78), punto(11, -72.25, 7.79)]
    const actuales = [
      punto(10, -72.24, 7.78),
      punto('tmp-caja', -72.23, 7.77, true),
      punto('tmp-manga', -72.23, 7.77, true),
      punto(12, -72.26, 7.8),
    ]

    const resultado = conservarFeaturesProvisionales(servidor, actuales)
    assert.deepEqual(
      resultado.map((f) => f.properties?.id),
      [10, 11, 'tmp-caja', 'tmp-manga']
    )
  })

  it('no duplica un id ya presente en el servidor ni un provisional repetido', () => {
    const servidor = [punto(10, -72.24, 7.78)]
    const actuales = [
      punto('tmp-caja', -72.23, 7.77, true),
      punto('tmp-caja', -72.23, 7.77, true),
      punto(10, -72.24, 7.78, true),
    ]

    const resultado = conservarFeaturesProvisionales(servidor, actuales)
    assert.deepEqual(
      resultado.map((f) => f.properties?.id),
      [10, 'tmp-caja']
    )
  })

  it('sin provisionales devuelve solo los features del servidor', () => {
    const servidor = [punto(10, -72.24, 7.78)]
    const actuales = [punto(10, -72.24, 7.78), punto(11, -72.25, 7.79)]
    assert.deepEqual(conservarFeaturesProvisionales(servidor, actuales), servidor)
  })
})
