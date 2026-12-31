import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { dialogs } from './dialogs.ts'

describe('dialogs — servicio global de confirmación/captura/selección', () => {
  it('select resuelve con la opción elegida', async () => {
    const promesa = dialogs.select({
      title: 'Mover cable',
      options: [
        { value: 'g1', label: 'Gabinete 1' },
        { value: 'g2', label: 'Gabinete 2' },
      ],
    })
    assert.equal(dialogs.getSnapshot()?.kind, 'select')
    dialogs.resolve('g2')
    assert.equal(await promesa, 'g2')
    assert.equal(dialogs.getSnapshot(), null)
  })

  it('select cancelado resuelve null', async () => {
    const promesa = dialogs.select({ options: [{ value: 'a', label: 'A' }] })
    dialogs.resolve(null)
    assert.equal(await promesa, null)
    assert.equal(dialogs.getSnapshot(), null)
  })

  it('una confirmación pendiente se cancela al abrir una selección', async () => {
    const confirmacion = dialogs.confirm('¿Eliminar cable?')
    const seleccion = dialogs.select({ options: [{ value: 'x', label: 'X' }] })
    assert.equal(await confirmacion, false)
    dialogs.resolve('x')
    assert.equal(await seleccion, 'x')
  })
})
