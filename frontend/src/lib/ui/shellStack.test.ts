import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createShellStack, type EscapeKeyEvent } from './shellStackCore.ts'

function escapeEvent(extra: Partial<EscapeKeyEvent> = {}): EscapeKeyEvent & { prevented: boolean } {
  const event = {
    key: 'Escape',
    defaultPrevented: false,
    prevented: false,
    preventDefault() {
      event.prevented = true
      event.defaultPrevented = true
    },
    ...extra,
  }
  return event
}

describe('shellStack — Escape coordinado', () => {
  it('con dos ventanas abiertas solo cierra la última registrada', () => {
    const stack = createShellStack()
    const cerradas: string[] = []
    stack.push({ onClose: () => cerradas.push('primera') })
    const quitarSegunda = stack.push({ onClose: () => cerradas.push('segunda') })

    const evento = escapeEvent()
    assert.equal(stack.handleKeyDown(evento), true)
    assert.deepEqual(cerradas, ['segunda'])
    assert.equal(evento.prevented, true)
    // Al cerrarse la superior, su componente se desmonta y la retira de la pila.
    quitarSegunda()
    assert.equal(stack.size(), 1)

    stack.handleKeyDown(escapeEvent())
    assert.deepEqual(cerradas, ['segunda', 'primera'])
  })

  it('al retirar la capa superior vuelve a responder la de abajo', () => {
    const stack = createShellStack()
    const cerradas: string[] = []
    stack.push({ onClose: () => cerradas.push('fondo') })
    const quitar = stack.push({ onClose: () => cerradas.push('frente') })
    quitar()
    assert.equal(stack.size(), 1)

    stack.handleKeyDown(escapeEvent())
    assert.deepEqual(cerradas, ['fondo'])
  })

  it('respeta defaultPrevented y teclas que no son Escape', () => {
    const stack = createShellStack()
    const cerradas: string[] = []
    stack.push({ onClose: () => cerradas.push('x') })

    assert.equal(stack.handleKeyDown(escapeEvent({ defaultPrevented: true })), false)
    assert.equal(stack.handleKeyDown(escapeEvent({ key: 'Enter' })), false)
    assert.deepEqual(cerradas, [])
  })

  it('no cierra si hay un overlay de Radix abierto por encima', () => {
    let overlayAbierto = true
    const stack = createShellStack({ hasUpperOverlay: () => overlayAbierto })
    const cerradas: string[] = []
    stack.push({ onClose: () => cerradas.push('ventana') })

    assert.equal(stack.handleKeyDown(escapeEvent()), false)
    assert.deepEqual(cerradas, [])

    overlayAbierto = false
    assert.equal(stack.handleKeyDown(escapeEvent()), true)
    assert.deepEqual(cerradas, ['ventana'])
  })

  it('una capa con closeOnEscape=false bloquea el cierre de las de abajo', () => {
    const stack = createShellStack()
    const cerradas: string[] = []
    stack.push({ onClose: () => cerradas.push('fondo') })
    stack.push({ closeOnEscape: false, onClose: () => cerradas.push('frente') })

    assert.equal(stack.handleKeyDown(escapeEvent()), false)
    assert.deepEqual(cerradas, [])
  })
})
