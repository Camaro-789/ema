import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FTTHCableReglas } from './reglasCable.ts'

describe('FTTHCableReglas', () => {
  it('normaliza cables con_buffer válidos y calcula fibrasLoose y plantilla_visual', () => {
    const r = FTTHCableReglas.normalizar({ estructura: 'con_buffer', looses: 4, fibras: 48, perfil: 'eia598a' })
    assert.equal(r.ok, true)
    assert.equal(r.error, '')
    assert.equal(r.props.estructura, 'con_buffer')
    assert.equal(r.props.looses, 4)
    assert.equal(r.props.fibras, 48)
    assert.equal(r.props.fibrasLoose, 12)
    assert.equal(r.props.plantilla_visual, 'fibra_cable')
  })

  it('normaliza cables drop válidos (1, 2, 4, 6, 8 hilos) y elimina perfil', () => {
    for (const hilos of [1, 2, 4, 6, 8]) {
      const r = FTTHCableReglas.normalizar({ estructura: 'drop', fibras: hilos, perfil: 'eia598a' })
      assert.equal(r.ok, true)
      assert.equal(r.props.looses, 1)
      assert.equal(r.props.fibrasLoose, hilos)
      assert.equal(r.props.perfil, undefined)
      assert.equal(r.props.plantilla_visual, 'fibra_cable_drop')
    }
  })

  it('rechaza cables drop con tamaños inválidos o sin fibras', () => {
    const sinFibras = FTTHCableReglas.normalizar({ estructura: 'drop' })
    assert.equal(sinFibras.ok, false)
    const invalido = FTTHCableReglas.normalizar({ estructura: 'drop', fibras: 12 })
    assert.equal(invalido.ok, false)
    assert.match(invalido.error, /solo admite/)
  })

  it('rechaza estructuras inválidas, looses fuera de rango, no divisibles y exceso por perfil', () => {
    assert.equal(FTTHCableReglas.normalizar({ estructura: 'aereo', looses: 1, fibras: 12 }).ok, false)
    assert.equal(FTTHCableReglas.normalizar({ estructura: 'con_buffer', looses: 0, fibras: 12 }).ok, false)
    assert.equal(FTTHCableReglas.normalizar({ estructura: 'con_buffer', looses: 97, fibras: 97 }).ok, false)
    assert.equal(FTTHCableReglas.normalizar({ estructura: 'con_buffer', looses: 3, fibras: 10 }).ok, false)
    const excesoEia = FTTHCableReglas.normalizar({ estructura: 'con_buffer', looses: 1, fibras: 24, perfil: 'eia598a' })
    assert.equal(excesoEia.ok, false)
    const okAbnt = FTTHCableReglas.normalizar({ estructura: 'con_buffer', looses: 1, fibras: 24, perfil: 'abnt' })
    assert.equal(okAbnt.ok, true)
  })

  it('calcula fibrasPorBuffer, maxFibrasPorBuffer, esDrop y describir', () => {
    assert.equal(FTTHCableReglas.esDrop({ estructura: 'DROP' }), true)
    assert.equal(FTTHCableReglas.esDrop({ estructura: 'con_buffer' }), false)
    assert.equal(FTTHCableReglas.fibrasPorBuffer(48, 4), 12)
    assert.equal(FTTHCableReglas.fibrasPorBuffer(10, 3), null)
    assert.equal(FTTHCableReglas.maxFibrasPorBuffer('eia598a'), 12)
    assert.equal(FTTHCableReglas.maxFibrasPorBuffer('abnt'), 24)
    assert.equal(FTTHCableReglas.maxFibrasPorBuffer('desconocido'), 24)
    assert.match(FTTHCableReglas.describir({ estructura: 'drop', fibras: 2 }), /DROP: 2 hilo/)
    assert.match(FTTHCableReglas.describir({ estructura: 'con_buffer', looses: 2, fibras: 24 }), /24 hilos = 2 buffer/)
  })
})
