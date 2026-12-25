import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DOMAIN,
  EXT_TYPES,
  FIBER_COLORS,
  LOSS,
  SPLIT_LOSS,
  TX_DEFAULT,
  TX_KIND,
  esc,
  midPoint,
  portInfo,
  powerState,
  roundedPath,
  splitName,
  v25eNum,
} from './enginePure.ts'

describe('enginePure', () => {
  it('conserva tablas ópticas y colores base del armario v25', () => {
    assert.equal(FIBER_COLORS.length, 16)
    assert.equal(SPLIT_LOSS[8], 10.7)
    assert.equal(SPLIT_LOSS[64], 21.0)
    assert.equal(LOSS.conn, 0.3)
    assert.equal(LOSS.splice, 0.1)
    assert.equal(TX_DEFAULT.OLT, 3)
    assert.equal(TX_KIND.PON, 3)
    assert.equal(EXT_TYPES.s18.loss, 10.7)
    assert.equal(DOMAIN.ACCESO.min, -28)
    assert.equal(DOMAIN.ENLACE.max, 0.5)
    assert.equal(splitName('AF', 16), 'Splitter AF 1:16')
  })

  it('clasifica puertos y evalúa rangos de potencia por dominio', () => {
    assert.equal(portInfo({ type: 'OLT', port: 'PON 1' }).domain, 'ACCESO')
    assert.equal(portInfo({ type: 'OLT', port: 'SFP 1' }).domain, 'ENLACE')
    assert.equal(portInfo({ type: 'SWITCH', port: 'RJ45 1' }).media, 'cobre')
    assert.equal(portInfo({ type: 'SPLITTER', port: 'OUT 1' }).origin, false)
    assert.equal(portInfo({ type: 'OTRO', port: 'X' }).kind, '?')

    assert.equal(powerState({ copper: true, power: -99 }), 'ok')
    assert.equal(powerState({ domain: 'ACCESO', power: -25 }), 'ok')
    assert.equal(powerState({ domain: 'ACCESO', power: -29.5 }), 'low')
    assert.equal(powerState({ domain: 'ENLACE', power: -5 }), 'ok')
    assert.equal(powerState({ domain: 'ENLACE', power: 1.2 }), 'high')
    assert.equal(powerState({ domain: 'ENLACE', power: -16 }), 'low')
  })

  it('normaliza enteros seguros, escapa texto y calcula rutas ortogonales', () => {
    assert.equal(v25eNum('42'), 42)
    assert.equal(v25eNum('-7'), -7)
    assert.equal(v25eNum('g1'), 'g1')
    assert.equal(esc('<b>"x"&\'y\'</b>'), '&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;')

    const pts = [
      { x: 0, y: 0 },
      { x: 0.1, y: 0.1 },
      { x: 100, y: 0 },
      { x: 100, y: 20 },
    ]
    assert.equal(roundedPath(pts), 'M 0 0 L 100 0 L 100 20')
    assert.deepEqual(midPoint(pts), { x: 50.05, y: 0.05 })
  })
})
