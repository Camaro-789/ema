import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LOSS, SPLIT_LOSS } from '../enginePure.ts'
import {
  baseColor,
  cableEnd,
  createOpticalModel,
  fmtDbm,
  rankOfEp,
  roleOfEp,
  type OpticalConnection,
  type OpticalEndpoint,
  type OpticalEndpointExtra,
  type OpticalEquipmentLike,
  type OpticalTraceLike,
} from './opticalModel.ts'

function createHarness() {
  const eps = new Map<string, OpticalEndpoint>()
  const connections: OpticalConnection[] = []
  const traces: OpticalTraceLike[] = []
  const originTx: Record<string, number> = {}
  const equipment: OpticalEquipmentLike[] = [
    { id: 'olt1', nombre: 'OLT-1', tipo: 'OLT' },
    { id: 'sw1', nombre: 'SW-Core', tipo: 'SWITCH' },
    { id: 'odf1', nombre: 'ODF-1', tipo: 'ODF' },
    { id: 'splAf', nombre: 'Splitter AF 1:8', tipo: 'SPLITTER', clase: 'AF' },
    { id: 'splAc', nombre: 'Splitter AC 1:8', tipo: 'SPLITTER', clase: 'AC' },
    { id: 'spl2', nombre: 'Splitter AF 1:4', tipo: 'SPLITTER', clase: 'AF' },
  ]
  const splitRatios: Record<string, number> = {
    splAf: 8,
    splAc: 8,
    spl2: 4,
  }
  let seq = 0

  const mkEp = (
    eqId: string | number,
    type: string,
    port: string | number,
    face: string | null = null,
    extra: OpticalEndpointExtra = {}
  ): OpticalEndpoint => {
    const key = `${eqId}|${type}|${face || '-'}|${port}`
    const ep: OpticalEndpoint = { eqId, type, port, face, extra, key }
    eps.set(key, ep)
    return ep
  }

  const model = createOpticalModel({
    getConnections: () => connections,
    getEpByKey: (k) => eps.get(k),
    mkEp,
    splitN: (id) => splitRatios[String(id)] ?? 8,
    splitLoss: (id) => SPLIT_LOSS[splitRatios[String(id)] ?? 8] ?? LOSS.splitter,
    eqOf: (ep) => equipment.find((e) => String(e.id) === String(ep.eqId)),
    epLabel: (ep) => `${ep.type}:${ep.eqId}:${ep.port}${ep.face ? `(${ep.face})` : ''}`,
    getOriginTx: (k) => originTx[k],
    nextConnId: () => ++seq,
    getTraces: () => traces,
  })

  return { eps, connections, traces, originTx, mkEp, model }
}

describe('opticalModel — helpers puros', () => {
  it('formatea dBm con signo y 1 decimal', () => {
    assert.equal(fmtDbm(3), '+3.0')
    assert.equal(fmtDbm(0), '0.0')
    assert.equal(fmtDbm(-14.25), '-14.3')
  })

  it('clasifica roles, rangos y color base de extremos', () => {
    const { mkEp } = createHarness()
    const olt = mkEp('olt1', 'OLT', 'PON 1')
    const sw = mkEp('sw1', 'SWITCH', 'SFP 1')
    const spl = mkEp('splAf', 'SPLITTER', 'IN')
    const odf = mkEp('odf1', 'ODF', 1, 'A')
    const cab = mkEp('cab1', 'CABLE', 'Hilo 1', null, { hex: '#3b82f6' })

    assert.equal(roleOfEp(olt), 'olt')
    assert.equal(roleOfEp(sw), 'switch')
    assert.equal(roleOfEp(spl), 'splitter')
    assert.equal(roleOfEp(odf), 'odf')
    assert.equal(roleOfEp(cab), 'cable')
    assert.ok(rankOfEp(olt) > rankOfEp(sw))
    assert.ok(rankOfEp(sw) > rankOfEp(spl))
    assert.ok(rankOfEp(spl) > rankOfEp(odf))
    assert.ok(rankOfEp(odf) > rankOfEp(cab))

    assert.equal(baseColor(odf, cab), '#3b82f6')
    assert.equal(baseColor(olt, odf), '#1fa84f')
    assert.equal(cableEnd({ id: 1, from: odf, to: cab, origin: false }), cab)
    assert.equal(cableEnd({ id: 2, from: olt, to: odf, origin: true }), null)
  })
})

describe('opticalModel — computeEnergy y propagación de potencia', () => {
  it('calcula atenuación exacta OLT -> ODF(A↔B) -> Splitter 1:8 -> Cable', () => {
    const { mkEp, model } = createHarness()
    const pon1 = mkEp('olt1', 'OLT', 'PON 1') // TX default +3.0 dBm
    const odf1A = mkEp('odf1', 'ODF', 1, 'A')
    const odf1B = mkEp('odf1', 'ODF', 1, 'B')
    const splIn = mkEp('splAf', 'SPLITTER', 'IN')
    const splOut1 = mkEp('splAf', 'SPLITTER', 'OUT 1')
    const cab1 = mkEp('cab1', 'CABLE', 'Hilo 1', null, { hex: '#3b82f6' })

    const r1 = model.tryConnect(pon1, odf1A)
    const r2 = model.tryConnect(odf1B, splIn)
    const r3 = model.tryConnect(splOut1, cab1)

    assert.equal(r1.ok, true)
    assert.equal(r2.ok, true)
    assert.equal(r3.ok, true)

    const en = model.computeEnergy()
    const e1 = en.get(r1.conn!.id)!
    const e2 = en.get(r2.conn!.id)!
    const e3 = en.get(r3.conn!.id)!

    // +3.0 - 0.3 = +2.7
    assert.ok(Math.abs(e1.power - (3.0 - LOSS.conn)) < 1e-9)
    assert.equal(e1.domain, 'ACCESO')
    assert.equal(e1.copper, false)

    // +2.7 - 0.1 (splice ODF) - 0.3 (conn) = +2.3
    assert.ok(Math.abs(e2.power - (3.0 - LOSS.conn - LOSS.splice - LOSS.conn)) < 1e-9)

    // +2.3 - 10.7 (split 1:8) - 0.3 (conn) = -8.7
    const expected3 = 3.0 - LOSS.conn - LOSS.splice - LOSS.conn - SPLIT_LOSS[8] - LOSS.conn
    assert.ok(Math.abs(e3.power - expected3) < 1e-9)
  })
})

describe('opticalModel — reglas de validación física y óptica', () => {
  it('rechaza mezcla cobre (RJ45) con fibra y colisión de fuentes activas RJ45 <-> RJ45', () => {
    const { mkEp, model } = createHarness()
    const rjOlt = mkEp('olt1', 'OLT', 'RJ45 1')
    const rjSw = mkEp('sw1', 'SWITCH', 'RJ45 1')
    const sfpSw = mkEp('sw1', 'SWITCH', 'SFP 1')
    const odf1A = mkEp('odf1', 'ODF', 1, 'A')

    const m1 = model.validateStep(rjOlt, sfpSw)
    assert.equal(m1.ok, false)
    assert.match(m1.msg || '', /medio físico/)

    const m2 = model.validateStep(rjOlt, odf1A)
    assert.equal(m2.ok, false)
    assert.match(m2.msg || '', /medio físico/)

    const m3 = model.validateStep(rjOlt, rjSw)
    assert.equal(m3.ok, false)
    assert.match(m3.msg || '', /Colisión de fuentes activas/)
  })

  it('rechaza colisión PON <-> PON, puerto ocupado y ODF A↔B del mismo puerto', () => {
    const { mkEp, model } = createHarness()
    const pon1 = mkEp('olt1', 'OLT', 'PON 1')
    const pon2 = mkEp('olt1', 'OLT', 'PON 2')
    const odf1A = mkEp('odf1', 'ODF', 1, 'A')
    const odf1B = mkEp('odf1', 'ODF', 1, 'B')
    const odf2A = mkEp('odf1', 'ODF', 2, 'A')

    assert.equal(model.validateStep(pon1, pon2).ok, false)
    assert.equal(model.validateStep(odf1A, odf1B).ok, false)

    assert.equal(model.tryConnect(pon1, odf1A).ok, true)
    assert.equal(model.validateStep(pon1, odf2A).ok, false)
  })

  it('valida reglas de splitter: AF vs AC, entrada IN vs salida OUT, cascada OUT -> IN y retorno inverso por ODF', () => {
    const { mkEp, model } = createHarness()
    const pon1 = mkEp('olt1', 'OLT', 'PON 1')
    const splAcIn = mkEp('splAc', 'SPLITTER', 'IN')
    const splAfIn = mkEp('splAf', 'SPLITTER', 'IN')
    const splAfOut1 = mkEp('splAf', 'SPLITTER', 'OUT 1')
    const spl2In = mkEp('spl2', 'SPLITTER', 'IN')
    const spl2Out1 = mkEp('spl2', 'SPLITTER', 'OUT 1')
    const odf1A = mkEp('odf1', 'ODF', 1, 'A')
    const odf1B = mkEp('odf1', 'ODF', 1, 'B')

    // PON -> AC directo rechazado
    assert.equal(model.validateStep(pon1, splAcIn).ok, false)
    // PON -> OUT de splitter rechazado
    assert.equal(model.validateStep(pon1, splAfOut1).ok, false)
    // Cascada IN <-> IN o OUT <-> OUT rechazada
    assert.equal(model.validateStep(splAfIn, spl2In).ok, false)
    assert.equal(model.validateStep(splAfOut1, spl2Out1).ok, false)
    // Cascada OUT -> IN permitida
    assert.equal(model.validateStep(splAfOut1, spl2In).ok, true)

    // Alimentación inversa PON -> ODF(A) cuando ODF(B) ya está unido a OUT 1 del splitter
    assert.equal(model.tryConnect(odf1B, splAfOut1).ok, true)
    const rev = model.validateStep(pon1, odf1A)
    assert.equal(rev.ok, false)
    assert.match(rev.msg || '', /Colisión óptica/)
  })

  it('rechaza lazos, mezcla de dominios ACCESO/ENLACE y colisión de dos fuentes activas', () => {
    const { mkEp, model } = createHarness()
    const pon1 = mkEp('olt1', 'OLT', 'PON 1')
    const pon2 = mkEp('olt1', 'OLT', 'PON 2')
    const sfpSw = mkEp('sw1', 'SWITCH', 'SFP 1')
    const odf1A = mkEp('odf1', 'ODF', 1, 'A')
    const odf1B = mkEp('odf1', 'ODF', 1, 'B')
    const odf2A = mkEp('odf1', 'ODF', 2, 'A')
    const odf2B = mkEp('odf1', 'ODF', 2, 'B')

    // Mezcla ACCESO (PON) con ENLACE (SFP)
    assert.equal(model.tryConnect(pon1, odf1A).ok, true)
    const mix = model.validateStep(odf1B, sfpSw)
    assert.equal(mix.ok, false)
    assert.match(mix.msg || '', /ACCESO/)

    // Colisión de dos PON activas por medio de ODF
    const col = model.validateStep(odf1B, pon2)
    assert.equal(col.ok, false)

    // Lazo cerrado dentro de la misma cadena pasiva (ODF 2A <-> ODF 3A y luego ODF 2B <-> ODF 3B)
    const odf3A = mkEp('odf1', 'ODF', 3, 'A')
    const odf3B = mkEp('odf1', 'ODF', 3, 'B')
    assert.equal(model.tryConnect(odf2A, odf3A).ok, true)
    const loopRes = model.validateStep(odf2B, odf3B)
    assert.equal(loopRes.ok, false)
    assert.match(loopRes.msg || '', /lazo/)
  })

  it('promueve origen activo OLT sobre origen provisional de cable al reconciliar la cadena', () => {
    const { mkEp, model, connections } = createHarness()
    const cab1 = mkEp('cab1', 'CABLE', 'Hilo 1', null, { hex: '#3b82f6' })
    const odf1B = mkEp('odf1', 'ODF', 1, 'B')
    const odf1A = mkEp('odf1', 'ODF', 1, 'A')
    const pon1 = mkEp('olt1', 'OLT', 'PON 1')

    // Primero se conecta cable como origen provisional de acceso hacia ODF cara B
    const r1 = model.tryConnect(cab1, odf1B, true, { signal: 'ACCESO' })
    assert.equal(r1.ok, true)
    assert.equal(r1.conn!.origin, true)

    // Luego se conecta PON 1 a ODF cara A: PON 1 debe pasar a ser el único origen de la cadena
    const r2 = model.tryConnect(odf1A, pon1)
    assert.equal(r2.ok, true)
    assert.equal(r2.conn!.from.key, pon1.key)
    assert.equal(r2.conn!.origin, true)
    assert.equal(r1.conn!.origin, false)

    const origins = connections.filter((c) => c.origin)
    assert.equal(origins.length, 1)
    assert.equal(origins[0].from.key, pon1.key)
  })
})
