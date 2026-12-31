import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  collectDescendantIds,
  elementLabel,
  findFolderInfoInTree,
  normalizeCategory,
  updateFolderVisible,
  walkFolders,
  type FolderData,
} from './layersTree.ts'

function arbolEjemplo(): FolderData[] {
  return [
    {
      id: 1,
      nombre: 'Sector Norte',
      visible: true,
      subcarpetas: [
        {
          id: 2,
          nombre: 'Troncal A',
          visible: true,
          subcarpetas: [
            { id: 3, nombre: 'Ramal 1', visible: true, subcarpetas: [], elementos: [] },
          ],
          elementos: [],
        },
      ],
      elementos: [],
    },
    { id: 4, nombre: 'Sector Sur', visible: false, subcarpetas: [], elementos: [] },
  ]
}

describe('layersTree — utilidades puras del árbol de capas', () => {
  it('normaliza alias de categorías', () => {
    assert.equal(normalizeCategory('CTO'), 'cajanap')
    assert.equal(normalizeCategory('postes'), 'poste')
    assert.equal(normalizeCategory('switch'), 'switches')
    assert.equal(normalizeCategory(''), '')
  })

  it('recorre, encuentra carpetas y recolecta descendientes', () => {
    const arbol = arbolEjemplo()
    const visitados: number[] = []
    walkFolders(arbol, (f) => visitados.push(f.id))
    assert.deepEqual(visitados, [1, 2, 3, 4])

    const info = findFolderInfoInTree(arbol, 3)
    assert.ok(info)
    assert.equal(info.parentId, 2)
    assert.equal(info.folder.nombre, 'Ramal 1')

    assert.deepEqual(Array.from(collectDescendantIds(arbol[0])), [2, 3])
  })

  it('actualiza visibilidad sin mutar el árbol original', () => {
    const arbol = arbolEjemplo()
    const actualizado = updateFolderVisible(arbol, 2, false)
    assert.equal(actualizado[0].subcarpetas[0].visible, false)
    assert.equal(arbol[0].subcarpetas[0].visible, true)
  })

  it('arma etiquetas de elementos desde JSON string o propiedades', () => {
    assert.equal(
      elementLabel({
        elemento_tipo: 'cto',
        elemento_id: 9,
        propiedades_instancia: '{"nombre":"NAP-01","numero":4}',
      }),
      'NAP-01 #4'
    )
    assert.equal(
      elementLabel({ elemento_tipo: 'pole', elemento_id: 7 }),
      'Poste #7'
    )
  })
})
