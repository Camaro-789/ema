import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  alternarBloque,
  generarMatrizQrDeterminista,
  moverBloque,
  normalizarPlantillaConfig,
} from './plantillas.ts'

describe('plantillas — motor hoja blanca configurable', () => {
  it('normaliza una plantilla vacía con bloques y valores por defecto', () => {
    const cfg = normalizarPlantillaConfig(null, 'cotizacion')
    assert.equal(cfg.encabezado.mostrarLogo, true)
    assert.equal(cfg.bloques.length, 3)
    assert.equal(cfg.bloques[1].tipo, 'tabla_bom_costos')
    assert.equal(cfg.bloques[1].mostrarPrecios, true)
  })

  it('reordena y alterna visibilidad de bloques sin mutar el arreglo original', () => {
    const cfg = normalizarPlantillaConfig(null, 'ficha_caja')
    const origFirst = cfg.bloques[0].id
    const movidos = moverBloque(cfg.bloques, 0, 1)
    assert.equal(cfg.bloques[0].id, origFirst)
    assert.equal(movidos[1].id, origFirst)
    assert.equal(movidos[0].orden, 1)
    assert.equal(movidos[1].orden, 2)

    const alternados = alternarBloque(movidos, origFirst)
    assert.equal(alternados.find((b) => b.id === origFirst)?.visible, false)
  })

  it('genera matriz visual QR determinista de 21x21', () => {
    const a = generarMatrizQrDeterminista('COT-1-001|v1')
    const b = generarMatrizQrDeterminista('COT-1-001|v1')
    const c = generarMatrizQrDeterminista('COT-1-002|v1')
    assert.equal(a.length, 21)
    assert.equal(a[0].length, 21)
    assert.deepEqual(a, b)
    assert.notDeepEqual(a, c)
    assert.equal(a[0][0], true)
    assert.equal(a[3][3], true)
  })
})
