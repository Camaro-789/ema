import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { accionLegible, distanciaLegible, fechaLegible } from './clientesModel.ts'

describe('clientesModel — formateadores puros', () => {
  it('traduce acciones conocidas y normaliza desconocidas', () => {
    assert.equal(accionLegible('asignar_puerto'), 'Puerto asignado')
    assert.equal(accionLegible('otra_accion_nueva'), 'otra accion nueva')
  })

  it('formatea distancias en metros y kilómetros', () => {
    assert.equal(distanciaLegible(450), '450 m')
    assert.equal(distanciaLegible(1250), '1.25 km')
  })

  it('maneja fechas vacías o inválidas sin lanzar excepción', () => {
    assert.equal(fechaLegible(null), '')
    assert.equal(fechaLegible('no-es-fecha'), 'no-es-fecha')
    assert.ok(fechaLegible('2026-12-31T12:00:00Z').length > 0)
  })
})
