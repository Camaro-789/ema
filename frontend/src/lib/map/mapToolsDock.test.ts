import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  closeDockPanel,
  getMapToolsDockItem,
  MAP_TOOLS_DOCK_ITEMS,
  toggleDockPanel,
} from './mapToolsDock.ts'

describe('mapToolsDock — estado único del dock vertical izquierdo', () => {
  it('define los 3 módulos en orden fuera de #sidebar-navy', () => {
    assert.deepEqual(
      MAP_TOOLS_DOCK_ITEMS.map((item) => item.key),
      ['herramientas', 'objetos', 'etiquetas']
    )
    assert.equal(getMapToolsDockItem('herramientas').id, 'btn-menu-herramientas')
    assert.equal(getMapToolsDockItem('objetos').requiresWrite, true)
    assert.equal(getMapToolsDockItem('etiquetas').panelId, 'flyout-etiquetas')
  })

  it('abre, cambia entre paneles y cierra al repetir clic o con closeDockPanel', () => {
    assert.equal(toggleDockPanel(null, 'herramientas', true), 'herramientas')
    assert.equal(toggleDockPanel('herramientas', 'objetos', true), 'objetos')
    assert.equal(toggleDockPanel('objetos', 'etiquetas', true), 'etiquetas')
    assert.equal(toggleDockPanel('etiquetas', 'etiquetas', true), null)
    assert.equal(closeDockPanel(), null)
  })

  it('bloquea la apertura de objetos en modo solo lectura', () => {
    assert.equal(toggleDockPanel(null, 'objetos', false), null)
    assert.equal(toggleDockPanel('herramientas', 'objetos', false), 'herramientas')
    assert.equal(toggleDockPanel('objetos', 'objetos', false), null)
    assert.equal(toggleDockPanel(null, 'etiquetas', false), 'etiquetas')
  })
})
