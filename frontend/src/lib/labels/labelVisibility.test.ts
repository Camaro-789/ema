import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  createLabelVisibilityStore,
  ETIQUETA_TIPOS,
  normalizeEtiquetaTipoKey,
  shouldShowLabelForType,
} from './labelVisibility.ts'

describe('labelVisibility — estado en memoria por sesión', () => {
  it('inicia los 13 tipos de Agregar objetos visibles por defecto', () => {
    const store = createLabelVisibilityStore()
    assert.equal(ETIQUETA_TIPOS.length, 13)
    const snap = store.getSnapshot()
    for (const item of ETIQUETA_TIPOS) {
      assert.equal(snap[item.key], true, `${item.key} debe iniciar visible`)
      assert.equal(store.isVisible(item.key), true)
    }
  })

  it('permite alternar cada tipo individualmente y notifica a suscriptores', () => {
    const store = createLabelVisibilityStore()
    let avisos = 0
    const unsub = store.subscribe(() => {
      avisos += 1
    })
    for (const item of ETIQUETA_TIPOS) {
      const next = store.toggle(item.key)
      assert.equal(next, false)
      assert.equal(store.isVisible(item.key), false)
    }
    assert.equal(avisos, ETIQUETA_TIPOS.length)

    store.setAll(true)
    for (const item of ETIQUETA_TIPOS) {
      assert.equal(store.isVisible(item.key), true)
    }
    unsub()
  })

  it('normaliza alias sin ocultar tipos desconocidos', () => {
    const store = createLabelVisibilityStore()
    assert.equal(normalizeEtiquetaTipoKey('caja_nap'), 'cajanap')
    assert.equal(normalizeEtiquetaTipoKey('postes'), 'poste')
    assert.equal(normalizeEtiquetaTipoKey('empalme'), 'fusion')
    assert.equal(normalizeEtiquetaTipoKey('switch'), 'switches')
    assert.equal(normalizeEtiquetaTipoKey('desconocido'), null)

    store.setVisible('cajanap', false)
    assert.equal(shouldShowLabelForType('caja_nap', store.getSnapshot()), false)
    assert.equal(shouldShowLabelForType('desconocido', store.getSnapshot()), true)
  })

  it('no persiste en localStorage ni BD', () => {
    const src = readFileSync(new URL('./labelVisibility.ts', import.meta.url), 'utf8')
    const codigo = src
      .split(/\r?\n/)
      .filter((linea) => {
        const s = linea.trim()
        return !s.startsWith('//') && !s.startsWith('*') && !s.startsWith('/*')
      })
      .join('\n')
    assert.equal(/\blocalStorage\b/.test(codigo), false)
    assert.equal(/\bsessionStorage\b/.test(codigo), false)
  })
})
