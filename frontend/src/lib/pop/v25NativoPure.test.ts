import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { construirBodyEquipo, firmaDatosNodo } from './v25NativoPure.ts'

describe('v25NativoPure', () => {
  it('genera firma determinista de los datos del armario y detecta cambios', () => {
    assert.equal(firmaDatosNodo(null), '')
    const base = {
      armario_id: 3,
      armario_nombre: 'CO_1',
      dispositivos: [{ id: 10, serie: 'OLT-1', tipo_id: 1, puertos_out: 8 }],
      empalmes: [{ id: 1, fibra_a_id: 2, fibra_b_id: 3 }],
      hilos: [1, 2, 3],
      cables_divisibles: [],
    }
    const f1 = firmaDatosNodo(base)
    const f2 = firmaDatosNodo({ ...base })
    const f3 = firmaDatosNodo({ ...base, hilos: [1, 2, 3, 4] })
    assert.equal(f1, f2)
    assert.notEqual(f1, f3)
  })

  it('construye body para splitter, OLT y switch usando catálogo', () => {
    const catalogTypes = {
      olt: [{ id: 5, propiedades: { puertos_pon: 16 } }],
      switches: [{ id: 9, propiedades: { cantidad_puertos: 24 } }],
      splitter: [{ id: 7, propiedades: {} }],
    }

    const spl = construirBodyEquipo(
      { tipo: 'SPLITTER', ratio: 16, nombre: 'SPL-A', etiqueta: 'Z1' },
      catalogTypes
    )
    assert.equal(spl.tipo, 'splitter')
    assert.equal(spl.tipo_id, 7)
    assert.equal(spl.division, '1x16')
    assert.equal(spl.puertos_out, 16)
    assert.deepEqual(spl.etiquetas, ['Z1'])

    const olt = construirBodyEquipo({ tipo: 'OLT', nombre: 'OLT-1' }, catalogTypes)
    assert.equal(olt.tipo, 'olt')
    assert.equal(olt.tipo_id, 5)
    assert.equal(olt.division, null)
    assert.equal(olt.puertos_out, 16)

    const sw = construirBodyEquipo({ tipo: 'SWITCH' }, catalogTypes)
    assert.equal(sw.tipo, 'switch')
    assert.equal(sw.tipo_id, 9)
    assert.equal(sw.puertos_out, 24)
    assert.equal(sw.estado, 'Implementado')
  })
})
