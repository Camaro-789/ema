import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  normalizarPasosTraza,
  resolverConsultaTrazaLuz,
} from './mapOltLightTracePure.ts'

describe('mapOltLightTracePure — traza de luz desde el armario', () => {
  it('prioriza puerto_id cuando hay un puerto real', () => {
    assert.deepEqual(resolverConsultaTrazaLuz(365, 417), {
      campo: 'puerto_id',
      valor: '365',
    })
    assert.deepEqual(resolverConsultaTrazaLuz('365', 417), {
      campo: 'puerto_id',
      valor: '365',
    })
  })

  it('usa fibra_id como respaldo si no hay puerto real', () => {
    assert.deepEqual(resolverConsultaTrazaLuz(null, 417), {
      campo: 'fibra_id',
      valor: '417',
    })
    assert.deepEqual(resolverConsultaTrazaLuz(undefined, '417'), {
      campo: 'fibra_id',
      valor: '417',
    })
    assert.equal(resolverConsultaTrazaLuz(null, null), null)
    assert.equal(resolverConsultaTrazaLuz('', ''), null)
  })

  it('conserva los pasos completos del backend sin mezclarlos con los locales', () => {
    const backend = [
      'OLT 1 (Huawei) · Puerto PON 1',
      'ODF-36-SC · Puerto BIDI-3',
      'Cable #127 · Hilo 1 (Azul)',
      'CAJA NAP #47 ▼',
    ]
    const locales = ['Punto · OLT 1 PON 1', 'Tramo 127']
    assert.deepEqual(normalizarPasosTraza(backend, locales), backend)
    assert.deepEqual(normalizarPasosTraza([...backend, backend[0]], locales), backend)
    assert.deepEqual(normalizarPasosTraza([], locales), locales)
    assert.deepEqual(normalizarPasosTraza(null, locales), locales)
  })
})
