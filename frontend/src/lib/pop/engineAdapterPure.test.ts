import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  EIA598_BUFFERS,
  construirIndicesPuertosFibras,
  deviceType,
  digitoNumero,
  etiquetaUiDePuerto,
  hiloInfoConBuffer,
  normalizarTextoPuerto,
  portLabel,
  resolverFibraDe,
  resolverPuertoId,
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

  it('resuelve puertoId para SPLITTER, ODF, OLT y SWITCH', () => {
    const puertos = new Map([
      [
        1,
        [
          { id: 101, direccion: 'IN', puerto_no: 1, etiqueta: 'IN' },
          { id: 102, direccion: 'OUT', puerto_no: 1, etiqueta: 'OUT-1' },
          { id: 103, direccion: 'OUT', puerto_no: 2, etiqueta: 'OUT-2' },
        ],
      ],
      [
        2,
        [
          { id: 201, direccion: 'PON', puerto_no: 1, etiqueta: 'PON 1' },
          { id: 202, direccion: 'PON', puerto_no: 2, etiqueta: 'PON 2' },
          { id: 203, direccion: 'SFP', puerto_no: 1, etiqueta: 'SFP+ 1' },
          { id: 204, direccion: 'MGMT', puerto_no: 1, etiqueta: 'RJ45 MGMT' },
        ],
      ],
    ])
    const vacio = new Map<number, Map<string, number>>()
    assert.equal(resolverPuertoId({ eqId: 1, type: 'SPLITTER', port: 'IN' }, puertos, vacio), 101)
    assert.equal(resolverPuertoId({ eqId: 1, type: 'SPLITTER', port: 'OUT 2' }, puertos, vacio), 103)
    assert.equal(
      resolverPuertoId({ eqId: 2, type: 'OLT', port: 'SFP+ 1' }, puertos, vacio, {
        puertos_pon: 2,
        puertos_sfp: 1,
      }),
      203
    )
    assert.equal(resolverPuertoId({ eqId: 2, type: 'OLT', port: 'RJ45 MGMT' }, puertos, vacio), 204)
  })

  it('resuelve fibra real desde índice y genera etiquetas UI por tipo de equipo', () => {
    const fibras = new Map([
      [7, [{ n: 1, fibraId: 501, extremo: 'A' }, { n: 2, fibraId: 502, extremo: 'B' }]],
    ])
    assert.equal(resolverFibraDe({ eqId: 7, port: 'Hilo 2' }, fibras)?.fibraId, 502)
    assert.equal(resolverFibraDe({ eqId: 7, port: 'sin-numero' }, fibras), null)

    assert.equal(etiquetaUiDePuerto({ tipo: 'odf' }, { puerto_no: 12 }, 1), 12)
    assert.equal(etiquetaUiDePuerto({ tipo: 'splitter' }, { direccion: 'IN' }, 1), 'IN')
    assert.equal(etiquetaUiDePuerto({ tipo: 'splitter' }, { direccion: 'OUT', puerto_no: 3 }, 4), 'OUT 3')
    assert.equal(
      etiquetaUiDePuerto({ tipo: 'olt' }, {}, 5, { puertos_pon: 4, puertos_sfp: 2, puertos_rj45_datos: 1 }),
      'SFP+ 1'
    )
    assert.equal(
      etiquetaUiDePuerto({ tipo: 'olt' }, {}, 8, { puertos_pon: 4, puertos_sfp: 2, puertos_rj45_datos: 1 }),
      'RJ45 MGMT'
    )
    assert.equal(etiquetaUiDePuerto({ tipo: 'switch' }, {}, 5), 'RJ45 1')
  })
})
