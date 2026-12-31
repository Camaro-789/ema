import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Z_CLASS, Z_LAYER } from './zLayers.ts'

describe('zLayers — tokens de apilamiento', () => {
  it('cada clase Z_CLASS coincide con su token numérico en Z_LAYER', () => {
    for (const [clave, clase] of Object.entries(Z_CLASS)) {
      const numero = Z_LAYER[clave as keyof typeof Z_LAYER]
      assert.equal(clase, `z-[${numero}]`, `Z_CLASS.${clave} no coincide con Z_LAYER.${clave}`)
    }
  })

  it('respeta el orden de capas del motor de ventanas', () => {
    const orden = [
      Z_LAYER.mapControls,
      Z_LAYER.windowBackdrop,
      Z_LAYER.window,
      Z_LAYER.popup,
      Z_LAYER.popover,
      Z_LAYER.dialogContent,
      Z_LAYER.modalOverlay,
      Z_LAYER.modal,
      Z_LAYER.popoverElevated,
      Z_LAYER.submodalOverlay,
      Z_LAYER.submodal,
      Z_LAYER.confirmPopover,
      Z_LAYER.auth,
    ]
    for (let i = 1; i < orden.length; i += 1) {
      assert.ok(orden[i] > orden[i - 1], `capa ${i} (${orden[i]}) debe superar a ${orden[i - 1]}`)
    }
  })

  it('overlays quedan justo debajo de su capa y por encima de la anterior', () => {
    assert.equal(Z_LAYER.windowBackdrop, Z_LAYER.window - 1)
    assert.equal(Z_LAYER.modalOverlay, Z_LAYER.modal - 1)
    assert.equal(Z_LAYER.submodalOverlay, Z_LAYER.submodal - 1)
    assert.equal(Z_LAYER.confirmOverlay, Z_LAYER.confirm - 1)
  })
})
