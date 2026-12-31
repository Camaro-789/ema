import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DOMAIN,
  EXT_TYPES,
  FIBER_COLORS,
  LOSS,
  OZ_BUF_HEX,
  SPLIT_LOSS,
  TX_DEFAULT,
  TX_KIND,
  esc,
  getOltSlots,
  hiloInfo,
  midPoint,
  ozFg,
  ozStroke,
  portInfo,
  powerState,
  repartoOdf,
  roundedPath,
  splitName,
  v25eNum,
} from './enginePure.ts'

describe('enginePure', () => {
  it('conserva tablas ópticas y colores base del armario v25', () => {
    assert.equal(FIBER_COLORS.length, 16)
    assert.equal(SPLIT_LOSS[8], 10.7)
    assert.equal(SPLIT_LOSS[64], 21.0)
    assert.equal(LOSS.conn, 0.3)
    assert.equal(LOSS.splice, 0.1)
    assert.equal(TX_DEFAULT.OLT, 3)
    assert.equal(TX_KIND.PON, 3)
    assert.equal(EXT_TYPES.s18.loss, 10.7)
    assert.equal(DOMAIN.ACCESO.min, -28)
    assert.equal(DOMAIN.ENLACE.max, 0.5)
    assert.equal(splitName('AF', 16), 'Splitter AF 1:16')
  })

  it('clasifica puertos y evalúa rangos de potencia por dominio', () => {
    assert.equal(portInfo({ type: 'OLT', port: 'PON 1' }).domain, 'ACCESO')
    assert.equal(portInfo({ type: 'OLT', port: 'SFP 1' }).domain, 'ENLACE')
    assert.equal(portInfo({ type: 'SWITCH', port: 'RJ45 1' }).media, 'cobre')
    assert.equal(portInfo({ type: 'SPLITTER', port: 'OUT 1' }).origin, false)
    assert.equal(portInfo({ type: 'OTRO', port: 'X' }).kind, '?')

    assert.equal(powerState({ copper: true, power: -99 }), 'ok')
    assert.equal(powerState({ domain: 'ACCESO', power: -25 }), 'ok')
    assert.equal(powerState({ domain: 'ACCESO', power: -29.5 }), 'low')
    assert.equal(powerState({ domain: 'ENLACE', power: -5 }), 'ok')
    assert.equal(powerState({ domain: 'ENLACE', power: 1.2 }), 'high')
    assert.equal(powerState({ domain: 'ENLACE', power: -16 }), 'low')
  })

  it('normaliza enteros seguros, escapa texto y calcula rutas ortogonales', () => {
    assert.equal(v25eNum('42'), 42)
    assert.equal(v25eNum('-7'), -7)
    assert.equal(v25eNum('g1'), 'g1')
    assert.equal(esc('<b>"x"&\'y\'</b>'), '&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;')

    const pts = [
      { x: 0, y: 0 },
      { x: 0.1, y: 0.1 },
      { x: 100, y: 0 },
      { x: 100, y: 20 },
    ]
    assert.equal(roundedPath(pts), 'M 0 0 L 100 0 L 100 20')
    assert.deepEqual(midPoint(pts), { x: 50.05, y: 0.05 })
  })

  it('deduce tarjetas y slots OLT según marca, modelo y slots_detalle', () => {
    const custom = [{ slot: 1, tarjeta: 'Custom', puertos: 8, indice: 1 }]
    assert.deepEqual(getOltSlots({ slots_detalle: custom }), custom)

    const hw = getOltSlots({ marca: 'Huawei', pon: 32 })
    assert.equal(hw.length, 2)
    assert.equal(hw[0].tarjeta, 'H901GPHF 16P')
    assert.equal(hw[1].puertos, 16)

    const zte = getOltSlots({ modelo: 'C320', pon: 16 })
    assert.equal(zte.length, 2)
    assert.equal(zte[0].tarjeta, 'GTGO 8P')

    const vsol = getOltSlots({ marca: 'V-SOL', pon: 8 })
    assert.equal(vsol.length, 1)
    assert.equal(vsol[0].tarjeta, 'VSOL EPON 8P')

    const gen = getOltSlots({ pon: 12 })
    assert.equal(gen.length, 2)
    assert.equal(gen[0].tarjeta, 'Tarjeta GPON 6P')
  })

  it('calcula reparto de bandejas ODF con explícitos, solo n o fallback', () => {
    assert.deepEqual(repartoOdf({ bandejas: 3, puertosBandeja: 8 }), { total: 24, por: 8, n: 3 })
    assert.deepEqual(repartoOdf({ puertos: 25, bandejas: 2 }), { total: 26, por: 13, n: 2 })
    assert.deepEqual(repartoOdf({}), { total: 12, por: 12, n: 1 })
    assert.deepEqual(repartoOdf({ puertos: 24 }), { total: 24, por: 12, n: 2 })
  })

  it('resuelve información de hilo desde fibras reales, 16H y multi-buffer', () => {
    const real = hiloInfo({ fibras: [{ color_hex: '#123456', color: 'Azul', tubo_no: 2 }] }, 0)
    assert.deepEqual(real, { nombre: 'Azul · Tubo 2', hex: '#123456', t: 1 })

    const h16 = hiloInfo({ hilos: 16 }, 13)
    assert.equal(h16.nombre, 'Reserva')

    const multi = hiloInfo({ hilos: 24, cable_tipo: { propiedades: { fibrasLoose: 12 } } }, 12)
    assert.equal(multi.nombre, 'Azul · Tubo 2')
  })

  it('expone paleta OZ_BUF_HEX y garantiza contraste/borde en blanco y amarillo', () => {
    assert.equal(OZ_BUF_HEX.length, 12)
    assert.equal(ozStroke('#ffffff'), '#94a3b8')
    assert.equal(ozStroke('#ffed00'), '#ca8a04')
    assert.equal(ozStroke('#009640'), '#009640')
    assert.equal(ozFg('#ffffff'), '#111111')
    assert.equal(ozFg('#eab308'), '#111111')
    assert.equal(ozFg('#e30613'), '#ffffff')
  })
})
