import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calcularDistanciaGeo,
  coordsDeTrazado,
  esPoste,
  longitudTrazado,
  nombreObjeto,
  normalizarTrazado,
  resolverRecorridoFibra,
  type FibraFeature,
} from './fibraGeometria.ts'

describe('fibraGeometria', () => {
  it('calcula distancia Haversine entre coordenadas', () => {
    assert.equal(calcularDistanciaGeo([-72.225, 7.766], [-72.225, 7.766]), 0)
    assert.equal(calcularDistanciaGeo(null, [-72.225, 7.766]), 0)
    assert.equal(calcularDistanciaGeo([1], [2]), 0)
    // ~111.19 m por 0.001 grado de latitud
    const dist = calcularDistanciaGeo([-72.225, 7.766], [-72.225, 7.767])
    assert.ok(dist > 110 && dist < 112.5, `esperado ~111m, obtenido ${dist}`)
  })

  it('normaliza trazados descartando inválidos y fusionando duplicados cercanos', () => {
    const limpio = normalizarTrazado([
      [-72.225, 7.766],
      ['bad', 7.766],
      [-72.2250001, 7.7660001], // < 0.05m del anterior
      [-72.226, 7.766],
    ])
    assert.equal(limpio.length, 2)
    assert.deepEqual(limpio[0], [-72.225, 7.766])
    assert.deepEqual(limpio[1], [-72.226, 7.766])
    assert.ok(longitudTrazado(limpio) > 100)
  })

  it('selecciona la parte más larga en un MultiLineString', () => {
    const corta = [
      [-72.225, 7.766],
      [-72.2251, 7.766],
    ]
    const larga = [
      [-72.225, 7.766],
      [-72.227, 7.766],
    ]
    assert.deepEqual(coordsDeTrazado({ type: 'LineString', coordinates: corta }), corta)
    assert.deepEqual(coordsDeTrazado({ type: 'MultiLineString', coordinates: [corta, larga] }), larga)
    assert.deepEqual(coordsDeTrazado({ type: 'Point', coordinates: [-72.225, 7.766] }), [])
    assert.deepEqual(coordsDeTrazado(null), [])
  })

  it('reconoce postes y construye etiquetas legibles', () => {
    assert.equal(esPoste({ categoria: 'poste' }), true)
    assert.equal(esPoste({ categoria: 'Postes' }), true)
    assert.equal(esPoste({ categoria: 'armario' }), false)
    assert.equal(nombreObjeto({ id: 9, numero: 3, tipo_nombre: 'Poste 9m' }), 'Poste 9m #3')
    assert.equal(
      nombreObjeto({
        id: 9,
        numero: 3,
        tipo_nombre: 'Poste 9m',
        propiedades_instancia: JSON.stringify({ nombre: 'POP Centro' }),
      }),
      'POP Centro'
    )
  })

  it('reconcilia armario, postes, cajas por poste_ref_id, postes_intermedios y trazado_ruta', () => {
    const cArmario: [number, number] = [-72.225, 7.766]
    const cPoste1: [number, number] = [-72.2255, 7.766]
    const cPoste2: [number, number] = [-72.226, 7.766]

    const features: FibraFeature[] = [
      {
        id: 1,
        geometry: { type: 'Point', coordinates: cArmario },
        properties: { id: 1, numero: 1, categoria: 'armario', tipo_nombre: 'Armario' },
      },
      {
        id: 2,
        geometry: { type: 'Point', coordinates: cPoste1 },
        properties: { id: 2, numero: 1, categoria: 'poste', tipo_nombre: 'Poste 9m' },
      },
      {
        id: 3,
        // Desplazada visualmente > 2 m, pero anclada al poste 2 por poste_ref_id
        geometry: { type: 'Point', coordinates: [-72.2255, 7.7662] },
        properties: { id: 3, numero: 1, categoria: 'cajanap', tipo_nombre: 'Caja NAP', poste_ref_id: 2 },
      },
      {
        id: 4,
        geometry: { type: 'Point', coordinates: cPoste2 },
        properties: { id: 4, numero: 2, categoria: 'poste', tipo_nombre: 'Poste 9m' },
      },
    ]

    // Solo pasamos [2, 2] en postes_intermedios: debe deduplicar e incorporar armario (1) al inicio y poste (4) desde trazado_ruta
    const rec = resolverRecorridoFibra(
      [cArmario, cPoste1, cPoste2],
      features,
      [2, 2],
      [{ poste: 1 }, { poste: 2 }, { poste: 4 }]
    )

    assert.equal(rec.ruta_trazado, true)
    assert.deepEqual(
      rec.postes_trazado.map((p) => p.id),
      [1, 2, 4]
    )
    assert.equal(rec.postes_trazado[0].categoria, 'armario')
    assert.equal(rec.postes_trazado[1].otros.length, 1)
    assert.equal(rec.postes_trazado[1].otros[0].id, 3)
    assert.ok(rec.distancia_postes_m > 100)
    assert.equal(rec.tiene_postes, true)
    assert.equal(rec.punta_a?.id, 1)
    assert.equal(rec.punta_b?.id, 4)
  })

  it('proyecta nodos de postes_intermedios fuera de tolerancia conservando categoría real', () => {
    const cStart: [number, number] = [-72.225, 7.766]
    const cEnd: [number, number] = [-72.226, 7.766]
    const features: FibraFeature[] = [
      {
        id: 10,
        geometry: { type: 'Point', coordinates: [-72.225, 7.7661] }, // ~11 m al norte
        properties: { id: 10, numero: 1, categoria: 'armario', tipo_nombre: 'Armario CO' },
      },
      {
        id: 11,
        geometry: { type: 'Point', coordinates: cEnd },
        properties: { id: 11, numero: 2, categoria: 'poste', tipo_nombre: 'Poste' },
      },
    ]

    const rec = resolverRecorridoFibra([cStart, cEnd], features, [10, 11], null)
    assert.equal(rec.postes_trazado.length, 2)
    assert.equal(rec.postes_trazado[0].categoria, 'armario')
    assert.equal(rec.postes_trazado[0].acumulada_m, 0)
    assert.ok((rec.postes_trazado[1].paso_m ?? 0) > 100)
  })
})
