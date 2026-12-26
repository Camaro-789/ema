import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  anilloCerrado,
  areaAnilloM2,
  areaPoligonoM2,
  booleanIntersects,
  booleanPointInPolygon,
  cajaEnvolventePoligono,
  centroidePoligono,
  filterFeaturesByPolygon,
  formatearArea,
  formatearDistancia,
  haversineM,
  longitudLineaM,
  longitudTotalM,
  perimetroAnilloM,
  poligonoDesdePuntos,
  poligonoEsValido,
  puntoEnPoligono,
  type InformeFeature,
  type LngLat,
} from './geo.ts'

describe('informe/geo — geometría espacial pura', () => {
  const cuadrado: LngLat[] = [
    [-72.23, 7.76],
    [-72.22, 7.76],
    [-72.22, 7.77],
    [-72.23, 7.77],
  ]
  const poly = poligonoDesdePuntos(cuadrado)

  it('cierra anillos, valida polígonos y calcula centroide y bbox', () => {
    const cerrado = anilloCerrado(cuadrado)
    assert.equal(cerrado.length, 5)
    assert.deepEqual(cerrado[0], cerrado[4])
    assert.equal(poligonoEsValido(poly), true)
    assert.equal(poligonoEsValido(null), false)
    assert.equal(poligonoEsValido({ type: 'Polygon', coordinates: [[[-72, 7], [-72, 7]]] }), false)

    const centro = centroidePoligono(poly)
    assert.ok(centro)
    assert.ok(Math.abs(centro[0] - -72.225) < 1e-6)
    assert.ok(Math.abs(centro[1] - 7.765) < 1e-6)

    const bbox = cajaEnvolventePoligono(poly)
    assert.deepEqual(bbox, [-72.23, 7.76, -72.22, 7.77])
  })

  it('calcula distancias haversine, longitud de línea, perímetro y área (con huecos)', () => {
    const d = haversineM([-72.23, 7.76], [-72.23, 7.77])
    assert.ok(d > 1050 && d < 1150, `esperado ~1111m, obtuvo ${d}`)
    assert.equal(longitudLineaM([]), 0)
    assert.ok(perimetroAnilloM(cuadrado) > 4000)

    const area = areaAnilloM2(cuadrado)
    assert.ok(area > 1_100_000 && area < 1_300_000, `esperado ~1.22 km², obtuvo ${area}`)

    const hueco: LngLat[] = [
      [-72.227, 7.763],
      [-72.223, 7.763],
      [-72.223, 7.767],
      [-72.227, 7.767],
    ]
    const polyConHueco = {
      type: 'Polygon' as const,
      coordinates: [anilloCerrado(cuadrado), anilloCerrado(hueco)],
    }
    assert.ok(areaPoligonoM2(polyConHueco) < area)
    assert.equal(puntoEnPoligono([-72.225, 7.765], polyConHueco), false)
    assert.equal(puntoEnPoligono([-72.229, 7.761], polyConHueco), true)
  })

  it('evalúa punto en polígono (interior, borde, exterior) y filtra datasets por polígono', () => {
    assert.equal(booleanPointInPolygon([-72.225, 7.765], poly), true)
    assert.equal(booleanPointInPolygon([-72.23, 7.765], poly), true)
    assert.equal(booleanPointInPolygon([-72.25, 7.765], poly), false)

    const pDentro: InformeFeature = {
      type: 'Feature',
      id: 1,
      geometry: { type: 'Point', coordinates: [-72.225, 7.765] },
      properties: {},
    }
    const pFuera: InformeFeature = {
      type: 'Feature',
      id: 2,
      geometry: { type: 'Point', coordinates: [-72.3, 7.8] },
      properties: {},
    }
    const cableCruza: InformeFeature = {
      type: 'Feature',
      id: 3,
      geometry: { type: 'LineString', coordinates: [[-72.24, 7.765], [-72.21, 7.765]] },
      properties: {},
    }
    const cableFuera: InformeFeature = {
      type: 'Feature',
      id: 4,
      geometry: { type: 'LineString', coordinates: [[-72.24, 7.79], [-72.21, 7.79]] },
      properties: {},
    }

    assert.equal(booleanIntersects(cableCruza, poly), true)
    assert.equal(booleanIntersects(cableFuera, poly), false)

    const filtrado = filterFeaturesByPolygon(
      { cajas: [pDentro, pFuera], cables: [cableCruza, cableFuera] },
      poly
    )
    assert.equal(filtrado.cajas.length, 1)
    assert.equal(filtrado.cajas[0].id, 1)
    assert.equal(filtrado.cables.length, 1)
    assert.equal(filtrado.cables[0].id, 3)

    // Polígono inválido nunca cae al catálogo global
    const vacio = filterFeaturesByPolygon({ cajas: [pDentro] }, null)
    assert.equal(vacio.cajas.length, 0)

    assert.ok(longitudTotalM([cableCruza]) > 3000)
    assert.match(formatearDistancia(0), /^0\.0 m$/)
    assert.match(formatearDistancia(500), /500.*m/)
    assert.match(formatearDistancia(1500), /1[.,]50 km/)
    assert.match(formatearArea(0), /^0 m²$/)
    assert.match(formatearArea(500), /500 m²/)
    assert.match(formatearArea(25000), /2[.,]50 ha/)
  })
})
