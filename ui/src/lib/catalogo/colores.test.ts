import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FTTHColores } from './colores.ts'

describe('FTTHColores (TIA-598-C)', () => {
  it('mantiene los 12 colores canónicos y cicla correctamente a partir del 13', () => {
    assert.equal(FTTHColores.TOTAL, 12)
    assert.equal(FTTHColores.paleta().length, 12)
    assert.deepEqual(FTTHColores.porNumero(1), { n: 1, nombre: 'Azul', hex: '#1E90FF', ciclo: 1 })
    assert.deepEqual(FTTHColores.porNumero(12), { n: 12, nombre: 'Aguamarina', hex: '#06B6D4', ciclo: 1 })
    assert.deepEqual(FTTHColores.porNumero(13), { n: 1, nombre: 'Azul', hex: '#1E90FF', ciclo: 2 })
    assert.deepEqual(FTTHColores.porNumero(25), { n: 1, nombre: 'Azul', hex: '#1E90FF', ciclo: 3 })
    assert.equal(FTTHColores.porNumero(0).n, 1)
    assert.equal(FTTHColores.porNumero('invalido').n, 1)
  })

  it('resuelve hex, nombre, hexPorNombre (sin acentos ni mayúsculas) y nombrePorHex', () => {
    assert.equal(FTTHColores.hex(3), '#22C55E')
    assert.equal(FTTHColores.nombre(3), 'Verde')
    assert.equal(FTTHColores.hexPorNombre('Marrón'), '#8B4513')
    assert.equal(FTTHColores.hexPorNombre('marron'), '#8B4513')
    assert.equal(FTTHColores.hexPorNombre('  AGUAMARINA '), '#06B6D4')
    assert.equal(FTTHColores.hexPorNombre(''), '')
    assert.equal(FTTHColores.hexPorNombre('inexistente'), '')
    assert.equal(FTTHColores.nombrePorHex('#1e90ff'), 'Azul')
    assert.equal(FTTHColores.nombrePorHex('#FFFFFF'), '')
    assert.equal(FTTHColores.nombrePorHex(null), '')
  })
})
