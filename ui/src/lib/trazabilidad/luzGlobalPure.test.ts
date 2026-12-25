import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  clasificarPasoLuz,
  crearEstadoLuzInicial,
  esCableIluminado,
  esEmpalmeIluminado,
  esFibraIluminada,
  esHiloIluminado,
  esPuertoIluminado,
  filtrarPasosVisibles,
  formatearPotenciaLuz,
  normalizarDireccionLuz,
  normalizarHilosIluminados,
} from './luzGlobalPure.ts'

describe('luzGlobalPure', () => {
  it('normaliza direcciones de traza y potencia dBm', () => {
    assert.equal(normalizarDireccionLuz('left'), 'left')
    assert.equal(normalizarDireccionLuz(null, 'L'), 'left')
    assert.equal(normalizarDireccionLuz('right'), 'right')
    assert.equal(normalizarDireccionLuz(null, 'R'), 'right')
    assert.equal(normalizarDireccionLuz(null, null), 'right')

    assert.equal(formatearPotenciaLuz(-14.5), '-14.50 dBm')
    assert.equal(formatearPotenciaLuz(3.25), '+3.25 dBm')
    assert.equal(formatearPotenciaLuz(null), 'Sin lectura dBm')
    assert.equal(formatearPotenciaLuz(''), 'Sin lectura dBm')
  })

  it('normaliza hilos iluminados aceptando camelCase y snake_case', () => {
    const res = normalizarHilosIluminados([
      { cableId: '12', hiloNum: '3', fibraId: '99' },
      { cable_id: 14, hilo_num: 1, fibra_id: 105 },
      { cableId: 'invalido', hiloNum: 2 },
    ])
    assert.deepEqual(res, [
      { cableId: 12, hiloNum: 3, fibraId: 99 },
      { cableId: 14, hiloNum: 1, fibraId: 105 },
    ])
  })

  it('filtra salidas OUT sueltas de splitters y clasifica etiquetas', () => {
    const visibles = filtrarPasosVisibles([
      { nombre: 'OLT Central' },
      { nombre: 'Splitter 1x8 · Puerto OUT 3' },
      { nombre: 'Splitter 1x8 · Puerto OUT 3 → Caja NAP 1' },
      'Manga Troncal',
    ])
    assert.equal(visibles.length, 3)

    assert.equal(clasificarPasoLuz('Caja NAP Centro').iconText, 'NAP')
    assert.equal(clasificarPasoLuz('Manga Sur').iconText, 'MGA')
    assert.equal(clasificarPasoLuz('↳ Splitter 1x8').iconText, 'SPL')
    assert.equal(clasificarPasoLuz('OLT Huawei').iconText, 'OLT')
    assert.equal(clasificarPasoLuz('ODF Principal').iconText, 'ODF')
    assert.equal(clasificarPasoLuz('Cable Troncal 48F').iconText, 'FIB')
    assert.equal(clasificarPasoLuz('Punto genérico').iconText, '')
  })

  it('evalúa iluminación exacta de puertos, fibras, hilos, cables y empalmes', () => {
    const base = crearEstadoLuzInicial()
    assert.equal(esPuertoIluminado(base, 10), false)
    assert.equal(esCableIluminado(base, 5), false)

    const activo = {
      ...base,
      activa: true,
      litPorts: [10, 11],
      litFibers: [200],
      cableId: 5,
      hiloNum: 2,
      fibraId: 201,
      cableIds: [5, 7],
      connKeys: ['emp_44', '99'],
      hilosIluminados: [{ cableId: 7, hiloNum: 4, fibraId: 300 }],
    }
    assert.equal(esPuertoIluminado(activo, 10), true)
    assert.equal(esPuertoIluminado(activo, 12), false)
    assert.equal(esFibraIluminada(activo, 200), true)
    assert.equal(esFibraIluminada(activo, 201), true)
    assert.equal(esFibraIluminada(activo, 202), false)
    assert.equal(esHiloIluminado(activo, 5, 2), true)
    assert.equal(esHiloIluminado(activo, 7, 4), true)
    assert.equal(esHiloIluminado(activo, 7, 1), false)
    assert.equal(esCableIluminado(activo, 7), true)
    assert.equal(esCableIluminado(activo, 8), false)
    assert.equal(esEmpalmeIluminado(activo, 44), true)
    assert.equal(esEmpalmeIluminado(activo, 99), true)
    assert.equal(esEmpalmeIluminado(activo, 100), false)
  })
})
