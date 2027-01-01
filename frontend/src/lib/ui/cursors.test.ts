import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import {
  CURSORS,
  CURSOR_CSS_VARS,
  CursorConectar,
  CursorDividir,
  CursorEliminar,
  CursorEmpalmar,
  CursorLinternaDer,
  CursorLinternaIzq,
  CursorMover,
  CursorProhibido,
  CursorSangrar,
  CursorSeleccionar,
  applyCursor,
  getCursor,
  resolveDiagramToolCursor,
  syncCursorCssVars,
  type CursorHerramienta,
} from './cursors.ts'

const CURSORS_PUBLIC_DIR = path.resolve(import.meta.dirname, '../../../public/cursors')

describe('cursors — registro contextual FTTH', () => {
  it('expone todas las constantes semánticas con url, hotspot y fallback válido', () => {
    const obligatorios = [
      CursorConectar,
      CursorEmpalmar,
      CursorDividir,
      CursorMover,
      CursorSangrar,
      CursorSeleccionar,
      CursorProhibido,
      CursorEliminar,
      CursorLinternaIzq,
      CursorLinternaDer,
    ]
    const fallbacksValidos = new Set(['crosshair', 'pointer', 'move', 'not-allowed'])
    for (const spec of obligatorios) {
      assert.ok(spec.url.startsWith('/cursors/'), `url inválida: ${spec.url}`)
      assert.equal(spec.hotspot.length, 2)
      assert.ok(spec.hotspot[0] >= 0 && spec.hotspot[0] < 24)
      assert.ok(spec.hotspot[1] >= 0 && spec.hotspot[1] < 24)
      assert.ok(fallbacksValidos.has(spec.fallback), `fallback inválido: ${spec.fallback}`)
      assert.equal(
        getCursor(spec.id),
        `url("${spec.url}") ${spec.hotspot[0]} ${spec.hotspot[1]}, ${spec.fallback}`
      )
      const svgPath = path.join(CURSORS_PUBLIC_DIR, spec.file)
      assert.ok(fs.existsSync(svgPath), `falta archivo SVG en public/cursors/: ${spec.file}`)
      const raw = fs.readFileSync(svgPath, 'utf-8')
      assert.ok(raw.includes('width="24"') && raw.includes('height="24"'), `${spec.file} sin 24x24`)
    }
  })

  it('applyCursor aplica el cursor y restaura al pasar null', () => {
    const fakeEl = { style: { cursor: '' } }
    applyCursor(fakeEl, 'empalmar')
    assert.equal(fakeEl.style.cursor, getCursor('empalmar'))
    applyCursor(fakeEl, null)
    assert.equal(fakeEl.style.cursor, '')
  })

  it('syncCursorCssVars registra una variable CSS por cada herramienta', () => {
    const props = new Map<string, string | null>()
    const fakeRoot = {
      style: {
        cursor: '',
        setProperty(name: string, value: string | null) {
          props.set(name, value)
        },
      },
    }
    syncCursorCssVars(fakeRoot)
    for (const key of Object.keys(CURSORS) as CursorHerramienta[]) {
      assert.equal(props.get(CURSOR_CSS_VARS[key]), getCursor(key))
    }
  })

  it('resolveDiagramToolCursor traduce todas las herramientas de diagrama y conexiones', () => {
    assert.equal(resolveDiagramToolCursor('conectar'), 'conectar')
    assert.equal(resolveDiagramToolCursor('fusion'), 'empalmar')
    assert.equal(resolveDiagramToolCursor('cortar'), 'dividir')
    assert.equal(resolveDiagramToolCursor('sangrar'), 'sangrar')
    assert.equal(resolveDiagramToolCursor('mover'), 'mover')
    assert.equal(resolveDiagramToolCursor('select'), 'seleccionar')
    assert.equal(resolveDiagramToolCursor('delete'), 'eliminar')
    assert.equal(resolveDiagramToolCursor('prohibido'), 'prohibido')
    assert.equal(resolveDiagramToolCursor(null), null)
  })
})
