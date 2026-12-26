/**
 * opticalModel.ts
 * Núcleo óptico puro del motor de Armario (POP v25):
 * cálculo de potencia en cascada, recorrido de cadenas, validación física/óptica
 * de conexiones (`validateStep`, `tryConnect`) y reconciliación de orígenes.
 * Sin dependencias de DOM para ejecutarse directamente con `node --test`.
 */
import {
  DOMAIN_MSG,
  LINE_COLOR,
  LOSS,
  TX_KIND,
  portInfo,
} from '../enginePure.ts'

export type OpticalDomain = 'ACCESO' | 'ENLACE'

export interface OpticalEndpointExtra {
  name?: string
  hex?: string
  [key: string]: unknown
}

export interface OpticalEndpoint {
  eqId: string | number
  type: string
  port: string | number
  face: string | null
  extra: OpticalEndpointExtra
  key: string
}

export interface OpticalConnection {
  id: number
  from: OpticalEndpoint
  to: OpticalEndpoint
  origin: boolean
  signal?: OpticalDomain | null
}

export interface OpticalEquipmentLike {
  id: string | number
  nombre?: string
  tipo?: string
  clase?: string
}

export interface OpticalTraceLike {
  connIds?: number[]
  origin?: OpticalEndpoint
  domain?: OpticalDomain | string | null
}

export interface OpticalEnergyEntry {
  start: OpticalEndpoint
  end: OpticalEndpoint
  power: number
  domain: OpticalDomain | null
  copper: boolean
}

export interface ValidateStepOptions {
  asOrigin?: boolean
  signal?: OpticalDomain | null
}

export interface ValidateStepResult {
  ok: boolean
  msg?: string
}

export interface TryConnectOptions {
  signal?: OpticalDomain | null
  keepDir?: boolean
  silent?: boolean
}

export interface TryConnectResult {
  ok: boolean
  msg?: string
  conn?: OpticalConnection
}

export interface OpticalModelDeps {
  getConnections: () => OpticalConnection[]
  getEpByKey: (key: string) => OpticalEndpoint | undefined
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: OpticalEndpointExtra
  ) => OpticalEndpoint
  splitN: (eqId: string | number) => number
  splitLoss: (eqId: string | number) => number
  eqOf: (ep: OpticalEndpoint) => OpticalEquipmentLike | undefined
  epLabel: (ep: OpticalEndpoint) => string
  getOriginTx: (key: string) => number | undefined
  getEquipColor?: () => string
  nextConnId?: () => number
  getTraces?: () => OpticalTraceLike[]
  onBeforeMutate?: () => void
  onAfterConnect?: (conn: OpticalConnection, silent: boolean) => void
}

export interface OpticalModel {
  connOf: (ep: OpticalEndpoint) => OpticalConnection | null
  otherEnd: (ep: OpticalEndpoint) => OpticalEndpoint | null
  connColor: (c: OpticalConnection) => string
  getTx: (ep: OpticalEndpoint) => number
  isOriginEp: (ep: OpticalEndpoint) => boolean
  domainOfOrigin: (oc: OpticalConnection) => OpticalDomain | null
  computeEnergy: () => Map<number, OpticalEnergyEntry>
  chainOf: (ep: OpticalEndpoint) => Set<string>
  originsIn: (...eps: OpticalEndpoint[]) => OpticalEndpoint[]
  originConnOf: (ep: OpticalEndpoint) => OpticalConnection | null
  chainDomain: (ep: OpticalEndpoint) => OpticalDomain | null
  activeDomains: (ep: OpticalEndpoint) => Set<OpticalDomain>
  canBeOrigin: (ep: OpticalEndpoint, signal?: OpticalDomain | null) => ValidateStepResult
  odfPortColor: (id: string | number, n: number | string) => string | null
  validateStep: (
    a: OpticalEndpoint,
    b: OpticalEndpoint,
    opt?: ValidateStepOptions
  ) => ValidateStepResult
  canConnect: (a: OpticalEndpoint, b: OpticalEndpoint, asOrigin?: boolean) => ValidateStepResult
  reconcileChainOrigin: (conn: OpticalConnection) => void
  tryConnect: (
    a: OpticalEndpoint,
    b: OpticalEndpoint,
    asOrigin?: boolean,
    opt?: TryConnectOptions
  ) => TryConnectResult
}

const bad = (msg: string): ValidateStepResult => ({ ok: false, msg })

export function baseColor(a: OpticalEndpoint, b: OpticalEndpoint): string {
  for (const t of ['SWITCH', 'OLT', 'SPLITTER']) {
    if (a.type === t || b.type === t) return LINE_COLOR[t] || '#666'
  }
  if (a.type === 'CABLE' && a.extra.hex) return a.extra.hex
  if (b.type === 'CABLE' && b.extra.hex) return b.extra.hex
  return '#666'
}

export function cableEnd(c: OpticalConnection): OpticalEndpoint | null {
  if (c.from.type === 'CABLE') return c.from
  if (c.to.type === 'CABLE') return c.to
  return null
}

export function fmtDbm(v: number): string {
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`
}

export function roleOfEp(ep: OpticalEndpoint): 'cable' | 'odf' | 'splitter' | 'switch' | 'olt' {
  if (ep.type === 'CABLE') return 'cable'
  if (ep.type === 'ODF') return 'odf'
  if (ep.type === 'SPLITTER') return 'splitter'
  if (ep.type === 'SWITCH') return 'switch'
  return 'olt'
}

export function rankOfEp(ep: OpticalEndpoint): number {
  const ranks: Record<string, number> = {
    olt: 10,
    switch: 9,
    splitter: 8,
    odf: 6,
    cable: 1,
  }
  return ranks[roleOfEp(ep)] || 2
}

export function createOpticalModel(deps: OpticalModelDeps): OpticalModel {
  let localSeq = 0
  const nextId = (): number => (deps.nextConnId ? deps.nextConnId() : ++localSeq)
  const equipColor = (): string => (deps.getEquipColor ? deps.getEquipColor() : '#dae2e1')

  const connOf = (ep: OpticalEndpoint): OpticalConnection | null => {
    const conns = deps.getConnections()
    return conns.find((c) => c.from.key === ep.key || c.to.key === ep.key) || null
  }

  const otherEnd = (ep: OpticalEndpoint): OpticalEndpoint | null => {
    const c = connOf(ep)
    return c ? (c.from.key === ep.key ? c.to : c.from) : null
  }

  const connColor = (c: OpticalConnection): string => {
    const ce = cableEnd(c)
    return ce && ce.extra.hex ? ce.extra.hex : equipColor()
  }

  const getTx = (ep: OpticalEndpoint): number => {
    const custom = deps.getOriginTx(ep.key)
    if (custom !== undefined) return custom
    return TX_KIND[portInfo(ep).kind] ?? 0
  }

  const isOriginEp = (ep: OpticalEndpoint): boolean =>
    deps.getConnections().some((c) => c.origin && c.from.key === ep.key)

  const domainOfOrigin = (oc: OpticalConnection): OpticalDomain | null =>
    portInfo(oc.from).domain || oc.signal || null

  const computeEnergy = (): Map<number, OpticalEnergyEntry> => {
    const res = new Map<number, OpticalEnergyEntry>()
    const walk = (
      cur: OpticalEndpoint,
      p: number,
      seen: Set<number>,
      dom: OpticalDomain | null,
      cu: boolean
    ): void => {
      const c = connOf(cur)
      if (!c || seen.has(c.id)) return
      seen.add(c.id)
      const end = c.from.key === cur.key ? c.to : c.from
      const pw = p - LOSS.conn
      if (!res.has(c.id)) {
        res.set(c.id, { start: cur, end, power: pw, domain: dom, copper: cu })
      }
      if (end.type === 'ODF') {
        walk(
          deps.mkEp(end.eqId, 'ODF', end.port, end.face === 'A' ? 'B' : 'A', end.extra),
          pw - LOSS.splice,
          seen,
          dom,
          cu
        )
      } else if (end.type === 'SPLITTER' && end.port === 'IN') {
        const n = deps.splitN(end.eqId)
        const sLoss = deps.splitLoss(end.eqId)
        for (let i = 1; i <= n; i++) {
          walk(deps.mkEp(end.eqId, 'SPLITTER', `OUT ${i}`), pw - sLoss, seen, dom, cu)
        }
      }
    }

    deps
      .getConnections()
      .filter((c) => c.origin)
      .forEach((oc) => {
        walk(
          oc.from,
          getTx(oc.from),
          new Set<number>(),
          domainOfOrigin(oc),
          portInfo(oc.from).media === 'cobre'
        )
      })
    return res
  }

  const chainOf = (ep: OpticalEndpoint): Set<string> => {
    const seen = new Set<string>([ep.key])
    const q: OpticalEndpoint[] = [ep]
    const add = (e: OpticalEndpoint): void => {
      if (!seen.has(e.key)) {
        seen.add(e.key)
        q.push(e)
      }
    }
    while (q.length) {
      const e = q.pop()
      if (!e) break
      const o = otherEnd(e)
      if (o) add(o)
      if (e.type === 'ODF') {
        add(deps.mkEp(e.eqId, 'ODF', e.port, e.face === 'A' ? 'B' : 'A', e.extra))
      }
      if (e.type === 'SPLITTER') {
        if (e.port === 'IN') {
          const n = deps.splitN(e.eqId)
          for (let i = 1; i <= n; i++) add(deps.mkEp(e.eqId, 'SPLITTER', `OUT ${i}`))
        } else {
          add(deps.mkEp(e.eqId, 'SPLITTER', 'IN'))
        }
      }
    }
    return seen
  }

  const originsIn = (...eps: OpticalEndpoint[]): OpticalEndpoint[] => {
    const out = new Map<string, OpticalEndpoint>()
    const conns = deps.getConnections()
    eps.forEach((ep) => {
      const s = chainOf(ep)
      conns
        .filter((c) => c.origin && s.has(c.from.key))
        .forEach((c) => out.set(c.from.key, c.from))
    })
    return [...out.values()]
  }

  const originConnOf = (ep: OpticalEndpoint): OpticalConnection | null => {
    const s = chainOf(ep)
    return deps.getConnections().find((c) => c.origin && s.has(c.from.key)) || null
  }

  const chainDomain = (ep: OpticalEndpoint): OpticalDomain | null => {
    const oc = originConnOf(ep)
    return oc ? domainOfOrigin(oc) : null
  }

  const activeDomains = (ep: OpticalEndpoint): Set<OpticalDomain> => {
    const out = new Set<OpticalDomain>()
    chainOf(ep).forEach((k) => {
      const e = deps.getEpByKey(k)
      if (e) {
        const pi = portInfo(e)
        if (pi.active && pi.domain) out.add(pi.domain)
      }
    })
    return out
  }

  const canBeOrigin = (
    ep: OpticalEndpoint,
    signal?: OpticalDomain | null
  ): ValidateStepResult => {
    const pi = portInfo(ep)
    if (!pi.origin) {
      return bad(
        'El origen debe ser una PON/SFP/RJ45 de OLT o switch, o un hilo de cable. El ODF y el splitter solo transmiten la señal.'
      )
    }
    if (isOriginEp(ep)) return { ok: true }
    const o = originsIn(ep).filter((x) => portInfo(x).active || !pi.active)
    if (o.length) {
      return bad(
        `Ya existe un origen en esta cadena (${deps.epLabel(o[0])}). Solo un origen inicia la potencia.`
      )
    }
    if (pi.needsSignal && !signal) {
      return bad('Indica qué tipo de señal entra por este hilo (acceso o enlace).')
    }
    const d = pi.domain || signal
    const act = activeDomains(ep)
    if (d && [...act].some((x) => x !== d)) return bad(DOMAIN_MSG)
    return { ok: true }
  }

  const odfPortColor = (id: string | number, n: number | string): string | null => {
    const c =
      connOf(deps.mkEp(id, 'ODF', n, 'B')) || connOf(deps.mkEp(id, 'ODF', n, 'A'))
    return c ? connColor(c) : null
  }

  const validateStep = (
    a: OpticalEndpoint,
    b: OpticalEndpoint,
    opt: ValidateStepOptions = {}
  ): ValidateStepResult => {
    let asOrigin = !!opt.asOrigin

    if (a.key === b.key) return bad('Origen y destino son el mismo puerto.')

    const pa = portInfo(a)
    const pb = portInfo(b)

    // 1. Verificación de medio físico: Cobre (RJ45) vs Fibra
    const ka = pa.kind
    const kb = pb.kind
    const isCopperA = ka === 'RJ45' || pa.media === 'cobre'
    const isCopperB = kb === 'RJ45' || pb.media === 'cobre'

    if (isCopperA !== isCopperB) {
      return bad(
        'Incompatibilidad de medio físico: un puerto RJ45 (cobre) no puede unirse a un puerto óptico (PON, SFP, ODF, Splitter o Hilo).'
      )
    }

    // 2. Si ambos son cobre (RJ45)
    if (isCopperA && isCopperB) {
      if (
        a.type === 'ODF' ||
        b.type === 'ODF' ||
        a.type === 'SPLITTER' ||
        b.type === 'SPLITTER' ||
        a.type === 'CABLE' ||
        b.type === 'CABLE'
      ) {
        return bad('Un puerto RJ45 de cobre no puede conectarse a ODF, splitters ni cables de fibra.')
      }
    }

    // 3. No colisión de emisores activos PON
    if (pa.kind === 'PON' && pb.kind === 'PON') {
      return bad('Colisión óptica: no se pueden conectar dos puertos PON transmisores entre sí.')
    }

    // 4. Puertos ya ocupados (físico 1:1)
    for (const ep of [a, b]) {
      const o = otherEnd(ep)
      if (o) {
        return bad(
          `${deps.epLabel(ep)} ya está conectado con ${deps.epLabel(o)}. Desconéctalo primero (clic sobre la línea).`
        )
      }
    }

    // 5. Mismo equipo en puertos que son el mismo punto interno
    if (a.type === b.type && String(a.eqId) === String(b.eqId)) {
      if (a.type === 'ODF' && a.port === b.port) {
        return bad(
          'Las caras A y B del mismo puerto del ODF ya están unidas internamente por su acoplador.'
        )
      }
    }

    // Helper para verificar si un camino óptico termina entrando en un splitter
    const forwardWalkToSplitter = (startEp: OpticalEndpoint): OpticalEndpoint | null => {
      const seen = new Set<number>()
      const check = (cur: OpticalEndpoint): OpticalEndpoint | null => {
        const c = connOf(cur)
        if (!c || seen.has(c.id)) return null
        seen.add(c.id)
        const end = c.from.key === cur.key ? c.to : c.from
        if (end.type === 'SPLITTER') return end
        if (end.type === 'ODF') {
          const oppFace = end.face === 'A' ? 'B' : 'A'
          return check(deps.mkEp(end.eqId, 'ODF', end.port, oppFace, end.extra))
        }
        return null
      }
      if (startEp.type === 'ODF') {
        const oppFace = startEp.face === 'A' ? 'B' : 'A'
        return check(deps.mkEp(startEp.eqId, 'ODF', startEp.port, oppFace, startEp.extra))
      }
      return check(startEp)
    }

    // 6. Reglas universales de Splitter
    const spl = [a, b].filter((e) => e.type === 'SPLITTER')
    if (spl.length) {
      const okOther = (ep: OpticalEndpoint): boolean =>
        ep.type === 'SPLITTER' ||
        ep.type === 'ODF' ||
        ep.type === 'CABLE' ||
        (ep.type === 'OLT' && portInfo(ep).kind === 'PON')
      if (!okOther(a) || !okOther(b)) {
        return bad(
          'Un splitter óptico solo se conecta a puertos PON, a otros splitters, a ODF o a cables de fibra.'
        )
      }

      const isIn = (ep: OpticalEndpoint): boolean => ep.type === 'SPLITTER' && ep.port === 'IN'

      for (const x of spl) {
        const y = x === a ? b : a
        const hasPonSource =
          portInfo(y).kind === 'PON' || originsIn(y).some((o) => portInfo(o).kind === 'PON')
        if (hasPonSource) {
          if (!isIn(x)) {
            return bad(
              `Colisión óptica: la potencia de la PON no puede entrar por una salida (${String(x.port)}) del splitter. Debe entrar por la entrada IN.`
            )
          }
          const q = deps.eqOf(x)
          if (q && q.clase === 'AC' && portInfo(y).kind === 'PON') {
            return bad(
              'Una PON solo puede conectarse a un splitter AF (primario), no a un AC (cliente).'
            )
          }
        }
      }

      // Entre dos splitters: cascada OUT -> IN
      if (spl.length === 2 && isIn(a) === isIn(b)) {
        return bad('Entre splitters conecta una salida OUT con una entrada IN (cascada).')
      }
    }

    // 7. PON como origen o destino: prevenir alimentación inversa
    if (pa.kind === 'PON' || pb.kind === 'PON') {
      const ponEp = pa.kind === 'PON' ? a : b
      const otherEp = ponEp === a ? b : a
      const hitSpl = forwardWalkToSplitter(otherEp)
      if (hitSpl && hitSpl.port !== 'IN') {
        return bad(
          `Colisión óptica: la potencia de la PON entraría por una salida (${String(hitSpl.port)}) del splitter a través del ODF. La señal de la OLT solo puede alimentar la entrada IN.`
        )
      }
    }

    if (pb.kind === 'PON') {
      const oc = originConnOf(a)
      const upstream = asOrigin
        ? pa.kind === 'HILO' && (opt.signal || 'ACCESO') === 'ACCESO'
        : !!(oc && portInfo(oc.from).kind === 'HILO' && (chainDomain(a) || 'ACCESO') === 'ACCESO')
      if (!upstream && pa.kind !== 'ODF' && pa.kind !== 'SPLITTER' && pa.kind !== 'HILO') {
        return bad(
          'Una PON es origen. Solo puede recibir una conexión desde ODF, Splitter o hilo de red de acceso.'
        )
      }
    }
    if (pa.kind === 'PON' && !asOrigin) {
      asOrigin = true
    }

    // Estilo OZMap: ODF y Splitter son pasivos (nunca son origen por sí mismos).
    if (!pa.origin) {
      asOrigin = false
      opt.asOrigin = false
    } else if (asOrigin && !pa.active && (originsIn(b).length > 0 || pb.active)) {
      asOrigin = false
      opt.asOrigin = false
    }

    if (asOrigin) {
      const co = canBeOrigin(a, opt.signal || (pa.needsSignal ? 'ACCESO' : null))
      if (!co.ok) return co
    }

    // 8. Lazos dentro de la misma cadena
    if (chainOf(a).has(b.key)) {
      return bad('Esta conexión cerraría un lazo dentro de la misma cadena.')
    }

    // 9. Dominios (ACCESO vs ENLACE)
    const doms = new Set<OpticalDomain>([...activeDomains(a), ...activeDomains(b)])
    const dA = asOrigin ? pa.domain || opt.signal || null : chainDomain(a)
    const dB = chainDomain(b) || pb.domain
    if (dA) doms.add(dA)
    if (dB) doms.add(dB)

    if (doms.size > 1 && doms.has('ACCESO') && doms.has('ENLACE')) {
      return bad(DOMAIN_MSG)
    }

    if (
      doms.has('ENLACE') &&
      [a, b].some((ep) =>
        [...chainOf(ep)].some((k) => {
          const e = deps.getEpByKey(k)
          return Boolean(e && e.type === 'SPLITTER')
        })
      )
    ) {
      return bad(
        'Los splitters solo transportan señal PON (ACCESO). No se pueden usar en una cadena de enlace de datos.'
      )
    }

    // 10. Orígenes activos (un origen activo OLT/Switch promueve y reemplaza orígenes provisionales de cable)
    const activeOrigA = originsIn(a).filter((o) => portInfo(o).active)
    const activeOrigB = originsIn(b).filter((o) => portInfo(o).active)
    if (pa.active && !activeOrigA.some((o) => o.key === a.key)) activeOrigA.push(a)
    if (pb.active && !activeOrigB.some((o) => o.key === b.key)) activeOrigB.push(b)

    if (activeOrigA.length > 0 && activeOrigB.length > 0) {
      const diffActive = activeOrigA.some((oa) => !activeOrigB.some((ob) => ob.key === oa.key))
      if (diffActive) {
        return bad(
          `Colisión de fuentes activas: esta conexión uniría dos orígenes transmisores (${deps.epLabel(activeOrigA[0])} y ${deps.epLabel(activeOrigB[0])}).`
        )
      }
    }

    return { ok: true }
  }

  const canConnect = (
    a: OpticalEndpoint,
    b: OpticalEndpoint,
    asOrigin = false
  ): ValidateStepResult => validateStep(a, b, { asOrigin })

  const reconcileChainOrigin = (c: OpticalConnection): void => {
    const conns = deps.getConnections()
    const traces = deps.getTraces ? deps.getTraces() : []
    const chain = chainOf(c.from)
    const chainConns = conns.filter((x) => chain.has(x.from.key) || chain.has(x.to.key))
    let activeOrigConn = chainConns.find((x) => x.origin && portInfo(x.from).active)
    if (!activeOrigConn) {
      const connWithActive = chainConns.find(
        (x) => portInfo(x.from).active || portInfo(x.to).active
      )
      if (connWithActive) {
        if (!portInfo(connWithActive.from).active && portInfo(connWithActive.to).active) {
          const tmp = connWithActive.from
          connWithActive.from = connWithActive.to
          connWithActive.to = tmp
        }
        connWithActive.origin = true
        activeOrigConn = connWithActive
      }
    }
    if (activeOrigConn) {
      const winner = activeOrigConn
      chainConns.forEach((x) => {
        if (x !== winner && x.origin && !portInfo(x.from).active) {
          x.origin = false
        }
      })
      traces.forEach((t) => {
        if (t.connIds && t.connIds.some((id) => chainConns.some((cc) => cc.id === id))) {
          t.origin = winner.from
          t.domain = portInfo(winner.from).domain || t.domain || 'ACCESO'
        }
      })
    } else {
      const passiveOrigs = chainConns.filter((x) => x.origin)
      if (passiveOrigs.length > 1) {
        passiveOrigs.slice(1).forEach((x) => {
          x.origin = false
        })
      }
    }
  }

  const tryConnect = (
    aIn: OpticalEndpoint,
    bIn: OpticalEndpoint,
    asOriginIn = false,
    opt: TryConnectOptions = {}
  ): TryConnectResult => {
    let a = aIn
    let b = bIn
    let asOrigin = asOriginIn

    const pa0 = portInfo(a)
    const pb0 = portInfo(b)
    if (pb0.active && !pa0.active) {
      const t = a
      a = b
      b = t
      asOrigin = true
    } else if (pa0.active) {
      asOrigin = true
    } else if (!pa0.origin && pb0.origin && originsIn(a, b).length === 0) {
      const t = a
      a = b
      b = t
      asOrigin = true
    } else if (!pa0.origin && !pb0.origin) {
      asOrigin = false
    }

    const sig: OpticalDomain | null = opt.signal || (portInfo(a).needsSignal ? 'ACCESO' : null)
    const vOpt: ValidateStepOptions = { asOrigin, signal: sig }
    const r = validateStep(a, b, vOpt)
    if (!r.ok) return r
    asOrigin = !!vOpt.asOrigin

    let from = a
    let to = b
    if (!opt.keepDir && !asOrigin && rankOfEp(a) > rankOfEp(b)) {
      from = b
      to = a
    }

    const c: OpticalConnection = { id: nextId(), from, to, origin: asOrigin }
    if (asOrigin && portInfo(from).needsSignal) c.signal = sig

    deps.onBeforeMutate?.()
    deps.getConnections().push(c)
    reconcileChainOrigin(c)
    deps.onAfterConnect?.(c, !!opt.silent)

    return {
      ok: true,
      conn: c,
      msg: `Conectado: ${deps.epLabel(c.from)} → ${deps.epLabel(c.to)}${c.origin ? ` · origen TX ${fmtDbm(getTx(c.from))} dBm` : ''}`,
    }
  }

  return {
    connOf,
    otherEnd,
    connColor,
    getTx,
    isOriginEp,
    domainOfOrigin,
    computeEnergy,
    chainOf,
    originsIn,
    originConnOf,
    chainDomain,
    activeDomains,
    canBeOrigin,
    odfPortColor,
    validateStep,
    canConnect,
    reconcileChainOrigin,
    tryConnect,
  }
}
