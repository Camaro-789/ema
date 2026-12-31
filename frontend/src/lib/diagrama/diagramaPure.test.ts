import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AREA_MARGEN,
  NODO_ALTO,
  NODO_ANCHO,
  NODO_SEP,
  PANEL_MIN_H,
  PANEL_MIN_W,
  POSICION_MAX,
  VISTA_MARGEN,
  VISTA_MAX,
  VISTA_MIN,
  avisoUtil,
  calcularCajaCentrada,
  calcularSitiosGrid,
  divisionDeTipo,
  esNodo,
  etiquetaAparato,
  ladoDeHilo,
  limitarK,
  limitarPosicion,
  limitarTamanoPanel,
  sufijoTipo,
} from './diagramaPure.ts'

describe('diagramaPure', () => {
  it('clasifica nodos y etiquetas de aparatos', () => {
    assert.equal(esNodo('cajanap'), true)
    assert.equal(esNodo('MANGA'), true)
    assert.equal(esNodo('poste'), false)
    assert.equal(etiquetaAparato('splitter'), 'Splitter')
    assert.equal(etiquetaAparato('desconocido'), 'desconocido')
  })

  it('extrae la división de splitters y genera el sufijo', () => {
    assert.equal(divisionDeTipo({ propiedades: { relacion_division: '1x16 (13.7 dB)' } }), '1x16')
    assert.equal(divisionDeTipo({ propiedades_tipo: { division: '2 X 8' } }), '2x8')
    assert.equal(divisionDeTipo({ propiedades: { salidas: 8 } }), '1x8')
    assert.equal(divisionDeTipo({ propiedades: { entradas: 2, salidas: 4 } }), '2x4')
    assert.equal(divisionDeTipo({ propiedades: {} }), '')

    assert.equal(sufijoTipo('splitter', { propiedades: { division: '1x8' } }), ' - 1x8')
    assert.match(sufijoTipo('splitter', { propiedades: {} }), /SIN DIVISION/)
    assert.equal(sufijoTipo('odf', { propiedades: { division: '1x8' } }), '')
  })

  it('determina lado de hilo y filtra avisos redundantes', () => {
    assert.equal(ladoDeHilo({ lado: 'SALIDA', extremo: 'B' }), 'salida')
    assert.equal(ladoDeHilo({ extremo: 'B' }), 'entrada')
    assert.equal(ladoDeHilo({ extremo: 'A' }), 'salida')

    assert.equal(avisoUtil('Hay 4 puertos OUT libres'), false)
    assert.equal(avisoUtil('3 disponibles para clientes'), false)
    assert.equal(avisoUtil('Hilo sin empalmar'), true)
  })

  it('acota zoom, posiciones y tamaño del panel', () => {
    assert.equal(limitarK(0.01), VISTA_MIN)
    assert.equal(limitarK(99), VISTA_MAX)
    assert.equal(limitarPosicion(999999), POSICION_MAX)
    assert.equal(limitarPosicion(-999999), -POSICION_MAX)
    assert.equal(limitarPosicion(12.6), 13)

    assert.deepEqual(limitarTamanoPanel(100, 100, 1280, 800), { w: PANEL_MIN_W, h: PANEL_MIN_H })
    assert.deepEqual(limitarTamanoPanel(5000, 5000, 1280, 800), { w: 1256, h: 776 })
  })

  it('calcula rejilla de 2 columnas respetando posiciones previas y guardadas', () => {
    const pos = calcularSitiosGrid(
      [
        { id: 1 },
        { id: 2 },
        { id: 3 },
        { id: 4, x: 500, y: 20 },
        { id: 5, x: 900, y: 90 },
      ],
      { 5: { x: 10, y: 15 } },
      {}
    )
    assert.deepEqual(pos[1], { x: AREA_MARGEN, y: AREA_MARGEN })
    assert.deepEqual(pos[2], { x: AREA_MARGEN + NODO_ANCHO + NODO_SEP, y: AREA_MARGEN })
    assert.deepEqual(pos[3], { x: AREA_MARGEN, y: AREA_MARGEN + NODO_ALTO + NODO_SEP })
    assert.deepEqual(pos[4], { x: 500, y: 20 })
    assert.deepEqual(pos[5], { x: 10, y: 15 })
  })

  it('centra cajas sin pasar de zoom 1 y respeta pegarAlOrigen', () => {
    const pequena = calcularCajaCentrada({ x: 0, y: 0, w: 200, h: 100 }, 1000, 600, 50)
    assert.ok(pequena)
    assert.equal(pequena.k, 1)
    assert.equal(pequena.x, 400)
    assert.equal(pequena.y, 250)

    const grande = calcularCajaCentrada({ x: 0, y: 0, w: 2000, h: 1000 }, 1000, 600, 0, true)
    assert.ok(grande)
    assert.equal(grande.k, 0.5)
    assert.equal(grande.x, VISTA_MARGEN)
    assert.equal(grande.y, 50)

    assert.equal(calcularCajaCentrada(null, 1000, 600), null)
    assert.equal(calcularCajaCentrada({ x: 0, y: 0, w: 0, h: 100 }, 1000, 600), null)
  })
})
