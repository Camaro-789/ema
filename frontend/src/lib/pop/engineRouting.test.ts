import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calcularRutaOrtogonal,
  depurarListaWaypoints,
  limpiarTrazado,
  orientacionDeSalida,
  tramoOrtogonal,
} from './engineRouting.ts'

describe('engineRouting', () => {
  it('genera tramos ortogonales para todos los pares de orientación y puntos alineados', () => {
    assert.deepEqual(tramoOrtogonal({ x: 0, y: 0 }, 'h', { x: 100, y: 0 }, 'h'), [
      { x: 100, y: 0 },
    ])
    assert.deepEqual(tramoOrtogonal({ x: 0, y: 0 }, 'h', { x: 100, y: 50 }, 'v'), [
      { x: 100, y: 0 },
      { x: 100, y: 50 },
    ])
    assert.deepEqual(tramoOrtogonal({ x: 0, y: 0 }, 'v', { x: 100, y: 50 }, 'h'), [
      { x: 0, y: 50 },
      { x: 100, y: 50 },
    ])
    assert.deepEqual(tramoOrtogonal({ x: 0, y: 0 }, 'h', { x: 100, y: 50 }, 'h'), [
      { x: 50, y: 0 },
      { x: 50, y: 50 },
      { x: 100, y: 50 },
    ])
    assert.deepEqual(tramoOrtogonal({ x: 0, y: 0 }, 'v', { x: 100, y: 60 }, 'v'), [
      { x: 0, y: 30 },
      { x: 100, y: 30 },
      { x: 100, y: 60 },
    ])
  })

  it('detecta orientación de salida y limpia puntos colineales con y sin iv', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
    ]
    assert.equal(orientacionDeSalida(pts, 0), 'h')
    assert.equal(orientacionDeSalida(pts, 2), 'v')
    assert.equal(orientacionDeSalida(pts, 9), 'h')

    assert.deepEqual(limpiarTrazado(pts), [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
    ])

    const conIv = limpiarTrazado(pts, ['a', 'b', 'c'])
    assert.deepEqual(conIv.pts, [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
    ])
    assert.deepEqual(conIv.iv, ['b', 'c'])
  })

  it('calcula rutas ortogonales sin y con waypoints manuales', () => {
    const opuestos = calcularRutaOrtogonal({ x: 0, y: 0 }, 'right', { x: 200, y: 100 }, 'left', 2)
    assert.deepEqual(opuestos, [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ])

    const mismoLado = calcularRutaOrtogonal({ x: 0, y: 0 }, 'right', { x: 10, y: 80 }, 'right', 0)
    assert.deepEqual(mismoLado, [
      { x: 0, y: 0 },
      { x: 36, y: 0 },
      { x: 36, y: 80 },
      { x: 10, y: 80 },
    ])

    const vueltaAtras = calcularRutaOrtogonal({ x: 100, y: 0 }, 'right', { x: 0, y: 100 }, 'left', 0)
    assert.equal(vueltaAtras[0].x, 100)
    assert.equal(vueltaAtras[vueltaAtras.length - 1].x, 0)
    assert.equal(vueltaAtras.length, 6)

    const conWp = calcularRutaOrtogonal({ x: 0, y: 0 }, 'right', { x: 200, y: 100 }, 'left', 0, [
      { x: 80, y: 50, o: 'v' },
    ])
    assert.deepEqual(conWp, [
      { x: 0, y: 0 },
      { x: 80, y: 0 },
      { x: 80, y: 100 },
      { x: 200, y: 100 },
    ])
  })

  it('depura waypoints duplicados priorizando los del usuario sobre anclas auto', () => {
    const dep = depurarListaWaypoints([
      { x: 50, y: 50, o: 'h', auto: true },
      { x: 50.4, y: 50.2, o: 'v', auto: false },
      { x: 120, y: 80, o: 'h', auto: true },
    ])
    assert.equal(dep.length, 2)
    assert.equal(dep[0].auto, false)
    assert.equal(dep[0].o, 'v')
    assert.equal(dep[1].x, 120)
  })
})
