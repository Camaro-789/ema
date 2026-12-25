import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildFusionPathD,
  computeSplitterOutputDbm,
  findConflictingFusions,
  formatDbmLabel,
  parseDbmValue,
  projectPointOnSegment,
  softSnap,
  type FusionRecord,
} from './fusionesPure.ts'

describe('fusionesPure', () => {
  it('aplica snap suave a 0°, 45° y 90° y respeta umbral', () => {
    // Cerca de 0° (dy pequeño)
    const r0 = softSnap({ x: 0, y: 0 }, { x: 100, y: 5 })
    assert.equal(r0.snapped, true)
    assert.ok(Math.abs(r0.y) < 1e-6)
    assert.ok(r0.x > 100)

    // Cerca de 45°
    const r45 = softSnap({ x: 0, y: 0 }, { x: 100, y: 95 })
    assert.equal(r45.snapped, true)
    assert.ok(Math.abs(r45.x - r45.y) < 1e-6)

    // Cerca de 90°
    const r90 = softSnap({ x: 0, y: 0 }, { x: 4, y: 100 })
    assert.equal(r90.snapped, true)
    assert.ok(Math.abs(r90.x) < 1e-6)

    // Fuera de umbral (22.5°)
    const rOff = softSnap({ x: 0, y: 0 }, { x: 100, y: 41.4 })
    assert.equal(rOff.snapped, false)
    assert.deepEqual({ x: rOff.x, y: rOff.y }, { x: 100, y: 41.4 })

    // Distancia < 5 px no hace snap
    const rShort = softSnap({ x: 10, y: 10 }, { x: 12, y: 11 })
    assert.equal(rShort.snapped, false)
    assert.equal(rShort.x, 12)
    assert.equal(rShort.y, 11)
  })

  it('construye paths SVG estrictamente rectos (solo M y L)', () => {
    const simple = buildFusionPathD({ x: 1, y: 2 }, [], { x: 10, y: 20 })
    assert.equal(simple, 'M 1,2 L 10,20')
    assert.equal(/[QCA]/i.test(simple), false)

    const withWp = buildFusionPathD(
      { x: 0, y: 0 },
      [
        { x: 5, y: 5 },
        { x: 10, y: 5 },
      ],
      { x: 20, y: 10 }
    )
    assert.equal(withWp, 'M 0,0 L 5,5 L 10,5 L 20,10')
    assert.equal(/[QCA]/i.test(withWp), false)
  })

  it('proyecta puntos sobre segmentos con clamping [0.05, 0.95]', () => {
    const mid = projectPointOnSegment({ x: 50, y: 10 }, { x: 0, y: 0 }, { x: 100, y: 0 })
    assert.deepEqual(mid, { x: 50, y: 0 })

    const before = projectPointOnSegment({ x: -100, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 })
    assert.equal(before.x, 5)

    const after = projectPointOnSegment({ x: 500, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 })
    assert.equal(after.x, 95)

    const degenerate = projectPointOnSegment({ x: 5, y: 5 }, { x: 10, y: 10 }, { x: 10, y: 10 })
    assert.deepEqual(degenerate, { x: 10, y: 10 })
  })

  it('parsea, formatea y propaga valores dBm', () => {
    assert.equal(parseDbmValue('-4.25 dBm'), -4.25)
    assert.equal(parseDbmValue('0 dBm'), 0)
    assert.equal(parseDbmValue(undefined), -3.5)
    assert.equal(parseDbmValue('sin dato', -5), -5)

    assert.equal(formatDbmLabel('-4.25 dBm'), '(-4.25 dBm)')
    assert.equal(formatDbmLabel(-10.5), '(-10.5 dBm)')
    assert.equal(formatDbmLabel(null), '(— dBm)')

    assert.ok(Math.abs(computeSplitterOutputDbm(-3.5, 10.7) - -14.2) < 1e-6)
  })

  it('detecta fusiones previas en conflicto por hilo y extremo', () => {
    const list: FusionRecord[] = [
      { id: 1, strandId: 10, extremo: 'entrada', portId: 5 },
      { id: 2, strandId: 20, extremo: 'entrada', strandBId: 10, extremoB: 'salida' },
      { id: 3, strandId: 30, extremo: 'entrada', portId: 6 },
    ]
    assert.deepEqual(
      findConflictingFusions(list, 10, 'entrada').map((f) => f.id),
      [1]
    )
    assert.deepEqual(
      findConflictingFusions(list, 10, 'salida').map((f) => f.id),
      [2]
    )
    assert.deepEqual(findConflictingFusions(list, 99, 'entrada'), [])
  })
})
