import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  EIA598_BUFFERS,
  construirIndicesPuertosFibras,
  deviceType,
  digitoNumero,
  hiloInfoConBuffer,
  normalizarTextoPuerto,
  portLabel,
} from './engineAdapterPure.ts'

describe('engineAdapterPure', () => {
  it('normaliza etiquetas de puerto, extrae dígitos y clasifica tipos de equipo', () => {
    assert.equal(portLabel({ etiqueta: 'PON 1' }), 'PON 1')
    assert.equal(portLabel({ direccion: 'OUT', puerto_no: 4 }), 'OUT 4')
    assert.equal(deviceType({ tipo: 'switches' }), 'SWITCH')
    assert.equal(deviceType({ tipo: 'OLT' }), 'OLT')
    assert.equal(deviceType({ tipo: 'odf' }), 'ODF')
    assert.equal(deviceType({ clase: 'AF' }), 'SPLITTER')

    assert.equal(normalizarTextoPuerto('  pon_1-a  '), 'PON 1 A')
    assert.equal(digitoNumero('SFP+ 12'), 12)
    assert.equal(digitoNumero('IN'), 0)
  })

  it('construye índices ordenados de puertos por equipo y fibras por cable', () => {
    const { puertosPorEquipo, fibrasPorCable } = construirIndicesPuertosFibras(
      [
        { id: 20, dispositivo_id: 5, etiqueta: 'PON 2' },
        { id: 10, dispositivo_id: 5, etiqueta: 'PON 1' },
        { id: 30, dispositivo_id: 0, etiqueta: 'IGN' },
      ],
      [
        { cable_id: 7, fibra_id: 101, hilo_global_no: 1, extremo: 'A' },
        { cable_id: 7, fibra_id: 102, global: 2 },
      ]
    )
    assert.deepEqual(
      puertosPorEquipo.get(5)?.map((p) => p.id),
      [10, 20]
    )
    assert.equal(puertosPorEquipo.has(0), false)
    assert.deepEqual(fibrasPorCable.get(7), [
      { n: 1, fibraId: 101, extremo: 'A' },
      { n: 2, fibraId: 102, extremo: null },
    ])
  })

  it('formatea hilos con buffers EIA-598-A para cables <= 12 y > 12 hilos', () => {
    assert.equal(EIA598_BUFFERS.length, 12)

    const drop = hiloInfoConBuffer({ hilos: 8 }, 0)
    assert.equal(drop.nombre, 'Azul')
    assert.equal(drop.bufferNum, 1)
    assert.equal(drop.hiloEnBuffer, 1)

    const troncal = hiloInfoConBuffer({ hilos: 48 }, 13)
    assert.equal(troncal.nombre, 'Naranja (B02-H02)')
    assert.equal(troncal.bufferNum, 2)
    assert.equal(troncal.bufferName, 'Naranja')
    assert.equal(troncal.hiloEnBuffer, 2)
  })
})
