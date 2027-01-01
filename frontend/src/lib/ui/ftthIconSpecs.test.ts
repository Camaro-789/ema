import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  FTTH_ICON_SPECS,
  ICON_SIZES,
  normalizeFtthElementIconId,
  normalizeHabladorIconId,
  type FtthIconId,
} from './ftthIconSpecs.ts'

describe('ftthIconSpecs — registro vectorial de iconos FTTH', () => {
  it('define los tamaños estándar 16, 20 y 24', () => {
    assert.deepEqual(Object.values(ICON_SIZES), [16, 20, 24])
  })

  it('cada icono FTTH tiene viewBox válido, primitivas y respeta currentColor', () => {
    const obligatorios: FtthIconId[] = [
      'splitter',
      'olt',
      'odf',
      'otdr',
      'otdr-left',
      'otdr-right',
      'empalme',
      'sangrado',
      'cajanap',
      'manga',
      'armario',
      'poste',
      'ducto',
      'cables',
      'switches',
      'reserva',
      'luminaria',
      'cliente',
      'linterna',
      'linterna-izq',
      'linterna-der',
      'filtro',
      'etiquetas',
      'hablador-poste',
      'hablador-cajanap',
      'hablador-manga',
      'hablador-ducto',
      'hablador-splitter',
      'hablador-switches',
      'hablador-odf',
      'hablador-fusion',
      'hablador-luminaria',
      'hablador-armario',
      'hablador-olt',
      'hablador-cables',
      'hablador-cliente',
    ]
    for (const id of obligatorios) {
      const spec = FTTH_ICON_SPECS[id]
      assert.ok(spec, `falta spec para ${id}`)
      assert.match(spec.viewBox, /^0 0 \d+ \d+$/)
      assert.ok(spec.primitives.length > 0, `${id} no tiene primitivas`)
      for (const prim of spec.primitives) {
        if ('fill' in prim && prim.fill) assert.equal(prim.fill, 'currentColor', `${id} debe usar currentColor`)
        if (prim.stroke) assert.equal(prim.stroke, 'currentColor', `${id} debe usar currentColor`)
      }
    }
  })

  it('normaliza alias de infraestructura FTTH al icono canónico y al hablador compuesto', () => {
    assert.equal(normalizeFtthElementIconId('caja_nap'), 'cajanap')
    assert.equal(normalizeFtthElementIconId('cable'), 'cables')
    assert.equal(normalizeFtthElementIconId('fusion'), 'empalme')
    assert.equal(normalizeFtthElementIconId('switch'), 'switches')
    assert.equal(normalizeFtthElementIconId('desconocido'), 'poste')

    assert.equal(normalizeHabladorIconId('poste'), 'hablador-poste')
    assert.equal(normalizeHabladorIconId('caja_nap'), 'hablador-cajanap')
    assert.equal(normalizeHabladorIconId('fusion'), 'hablador-fusion')
    assert.equal(normalizeHabladorIconId('cable'), 'hablador-cables')
    assert.equal(normalizeHabladorIconId('desconocido'), 'hablador-poste')
  })
})
