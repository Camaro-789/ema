import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  EIA598_BUFFERS,
  agruparCablesDeNodo,
  depurarPuntosMapa,
  divisionTipo,
  esTipoAC,
  expandCajaRoute,
  numeroHiloEnCable,
  partirCadenaEnMitad,
  puntosAD,
  soltarAnclasAutoMapa,
  strokeForFiberColor,
  textOnFiberColor,
  tituloCategoria,
} from './popPapelPure.ts'
import type { Waypoint } from './types.ts'

describe('popPapelPure', () => {
  it('mantiene paleta EIA-598 de 12 colores y reglas de contraste', () => {
    assert.equal(EIA598_BUFFERS.length, 12)
    assert.equal(textOnFiberColor('#ffffff'), '#111111')
    assert.equal(textOnFiberColor('#eab308'), '#111111')
    assert.equal(textOnFiberColor('#2563eb'), '#ffffff')
    assert.equal(strokeForFiberColor('#f8fafc'), '#94a3b8')
    assert.equal(strokeForFiberColor('#eab308'), '#ca8a04')
    assert.equal(strokeForFiberColor('#16a34a'), '#16a34a')
    assert.equal(tituloCategoria('armario'), 'POP / ARMARIO')
    assert.equal(tituloCategoria('cajanap'), 'CAJA NAP')
    assert.equal(tituloCategoria('manga'), 'MANGA')
  })

  it('evalúa división y clase AF/AC de splitters', () => {
    assert.equal(divisionTipo({ propiedades: { relacion_division: '1x16' } }), '1x16')
    assert.equal(divisionTipo({ propiedades: { entradas: 2, salidas: 8 } }), '2x8')
    assert.equal(esTipoAC({ nombre_id: '1x8 AF', propiedades: { cliente: true } }), false)
    assert.equal(esTipoAC({ nombre_id: '1x8 AC', propiedades: {} }), true)
    assert.equal(esTipoAC({ nombre_id: '1x8', propiedades: { clase: 'AC' } }), true)
    assert.equal(esTipoAC({ nombre_id: '1x8', propiedades: {} }), false)
  })

  it('agrupa cables por lado y numera hilos correctamente', () => {
    const grupos = agruparCablesDeNodo([
      { cable_id: 1, cable: 'Tronc', lado: 'entrada', fibra_id: 10, etiquetas: ['TRONCAL'] },
      { cable_id: 1, cable: 'Tronc', lado: 'salida', fibra_id: 11 },
      { cable_id: 2, cable: 'Dist', lado: 'salida', fibra_id: 20, hilo_global_no: 3 },
    ])
    assert.equal(grupos.length, 3)
    assert.equal(grupos[0].nombreVisible, 'Tronc (ENTRADA)')
    assert.equal(grupos[0].etiqueta, 'TRONCAL')
    assert.equal(grupos[1].nombreVisible, 'Tronc (SALIDA)')
    assert.equal(grupos[2].nombreVisible, 'Dist')

    assert.equal(numeroHiloEnCable({ cable_id: 2, hilo_global_no: 3 }), 3)
    assert.equal(
      numeroHiloEnCable(
        { cable_id: 1, fibra_id: 11 },
        [
          { cable_id: 1, fibra_id: 11 },
          { cable_id: 1, fibra_id: 10 },
        ]
      ),
      2
    )
  })

  it('depura waypoints priorizando puntos del usuario y suelta anclas auto', () => {
    const map: Record<string, Waypoint[]> = {
      a: [
        { x: 10, y: 20, auto: true },
        { x: 10.4, y: 20.2, auto: false },
        { x: 50, y: 60, auto: true },
      ],
      b: [{ x: 5, y: 5, auto: true }],
    }
    depurarPuntosMapa(map)
    assert.equal(map.a.length, 2)
    assert.equal(map.a[0].auto, false)
    assert.equal(map.a[0].x, 10.4)

    soltarAnclasAutoMapa(map)
    assert.equal(map.a.length, 1)
    assert.equal(map.b, undefined)
  })

  it('genera rutas ortogonales a 90° y las parte a la mitad exacta', () => {
    const route = expandCajaRoute({ x: 0, y: 0 }, [], { x: 100, y: 40 })
    assert.ok(route.pts.length >= 4)
    for (let i = 0; i < route.pts.length - 1; i++) {
      const a = route.pts[i]
      const b = route.pts[i + 1]
      const ortho = Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5
      assert.equal(ortho, true, `segmento no ortogonal: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`)
    }
    assert.match(puntosAD(route.pts), /^M0,0 L/)

    const split = partirCadenaEnMitad([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ])
    assert.deepEqual(split.chain1[split.chain1.length - 1], { x: 100, y: 0 })
    assert.deepEqual(split.chain2[0], { x: 100, y: 0 })
  })
})
