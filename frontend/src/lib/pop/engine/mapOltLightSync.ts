/**
 * mapOltLightSync.ts
 * Sincronización bidireccional de luz óptica entre el motor de Armario (POP v25),
 * el mapa/cajas (`FTTHLuzGlobal`) y el servidor (`/api/traza-luz`).
 */
import type { OpticalConnection, OpticalEndpoint, OpticalEnergyEntry } from './opticalModel'
import type { DynCableLike } from './dynView'
import type { TorchLockState, TorchState } from './torchTrace'
import { normalizarPasosTraza, resolverConsultaTrazaLuz } from './mapOltLightTracePure'

export interface ExternalTorchLock extends TorchLockState {
  __externo?: boolean
  __hilo?: string
}

export interface GlobalLightStateLike {
  activa?: boolean
  fuente?: string
  direccion?: string
  dir?: string
  origen?: string
  cableId?: number | string | null
  hiloNum?: number | string | null
  cableIds?: Array<number | string>
  hilosIluminados?: Array<{ cableId?: number | string; hiloNum?: number | string }>
  litFibers?: Array<number | string>
  litPorts?: Array<number | string>
  connKeys?: Array<number | string>
}

export interface MapOltLightSyncDeps {
  getTorch: () => TorchState
  getTorchLock: () => ExternalTorchLock | null
  setTorchLock: (lock: ExternalTorchLock | null) => void
  getConnections: () => OpticalConnection[]
  getEnergy: () => Map<number, OpticalEnergyEntry>
  getCables: () => Array<DynCableLike & { fibras?: Array<{ fibra_id?: number; id?: number; global?: number; hilo_global_no?: number }> }>
  getEpByKey: (key: string) => OpticalEndpoint | undefined
  isDynBusy: () => boolean
  isLuzDesdePadre: () => boolean
  setLuzDesdePadre: (v: boolean) => void
  getLuzGlobalEstado: () => GlobalLightStateLike | null
  getCommOn: () => boolean
  partnersOf: (ep: OpticalEndpoint) => OpticalEndpoint[]
  epLabel: (ep: OpticalEndpoint) => string
  epRank: (ep: OpticalEndpoint) => number
  connColor: (c: OpticalConnection) => string
  hiloEp: (k: DynCableLike, idx: number) => OpticalEndpoint
  fibraDe: (ep: { type: string; eqId: string | number; port: string }) => { fibraId?: number | string } | null
  puertoIdDe: (ep: OpticalEndpoint) => number | string | null
  origTorchSetLock: (target: { cid?: number; ep?: OpticalEndpoint }) => void
  origTorchClear: () => void
  origToggleComm: () => void
  origTorchSanitize: () => void
  renderTorchWin: () => void
  updateUI: () => void
  post: (type: string, payload?: Record<string, unknown>) => void
}

export interface MapOltLightSyncController {
  torchSetLockWrapped: (target: { cid?: number; ep?: OpticalEndpoint }) => void
  torchClearWrapped: () => void
  toggleCommWrapped: () => void
  torchSanitizeWrapped: () => void
  sincronizarLuzDesdePadre: (luzEstado?: GlobalLightStateLike | null) => void
  bindDynRowClick: () => void
}

const boundDynWraps = new WeakSet<HTMLElement>()

export function createMapOltLightSyncController(
  deps: MapOltLightSyncDeps
): MapOltLightSyncController {
  const hiloDeEp = (
    ep: OpticalEndpoint | null | undefined
  ): { cableId: string | number; hiloNum: number } | null => {
    if (!ep || ep.type !== 'CABLE') return null
    const m = /(\d+)/.exec(String(ep.port || ''))
    return m ? { cableId: ep.eqId, hiloNum: Number(m[1]) } : null
  }

  const buildLocalPhysicalChain = (
    startCid: number,
    conns: OpticalConnection[]
  ): {
    ids: Set<number>
    items: Array<{ cid: number; src: string; dst: string; root: number }>
    eps: Set<string>
    eqIds: Set<string>
    cIds: Set<string>
    cabIds: Set<string>
  } => {
    const ids = new Set<number>()
    const items: Array<{ cid: number; src: string; dst: string; root: number }> = []
    const eps = new Set<string>()
    const eqIds = new Set<string>()
    const cIds = new Set<string>()
    const cabIds = new Set<string>()
    const cola = [startCid]
    const vis = new Set<number>(cola)

    while (cola.length) {
      const cid = cola.shift()
      if (cid === undefined) break
      const cn = conns.find((x) => x.id === cid)
      if (!cn) continue
      ids.add(cid)
      items.push({ cid, src: cn.from.key, dst: cn.to.key, root: startCid })
      ;[cn.from, cn.to].forEach((ep) => {
        if (!ep) return
        eps.add(ep.key)
        if (ep.type === 'CABLE') {
          cIds.add(String(ep.eqId))
          return
        }
        eqIds.add(String(ep.eqId))
        deps.partnersOf(ep).forEach((opp) => {
          const oc = conns.find((c) => c.from.key === opp.key || c.to.key === opp.key)
          if (oc && !vis.has(oc.id)) {
            vis.add(oc.id)
            cola.push(oc.id)
            eps.add(opp.key)
          }
        })
      })
    }

    return { ids, items, eps, eqIds, cIds, cabIds }
  }

  const torchSetLockWrapped = (target: { cid?: number; ep?: OpticalEndpoint }): void => {
    deps.origTorchSetLock(target)
    if (deps.isLuzDesdePadre()) return

    try {
      const conns = deps.getConnections()
      let L = deps.getTorchLock()

      if (!L && target && conns.length) {
        let startCid = target.cid || null
        if (!startCid && target.ep) {
          const cDirect = conns.find(
            (x) => x.from.key === target.ep?.key || x.to.key === target.ep?.key
          )
          if (cDirect) startCid = cDirect.id
        }

        if (startCid) {
          const chain = buildLocalPhysicalChain(startCid, conns)
          const firstConn = conns.find((x) => x.id === startCid)
          const lbl = target.ep
            ? deps.epLabel(target.ep)
            : firstConn
              ? `${deps.epLabel(firstConn.from)} ⇄ ${deps.epLabel(firstConn.to)}`
              : 'Traza óptica'
          L = {
            label: lbl,
            origin: firstConn ? deps.epLabel(firstConn.from) : lbl,
            seeds: [],
            dir: deps.getTorch().dir || 'R',
            directConnId: startCid,
            roots: new Set([startCid]),
            originCid: startCid,
            ids: chain.ids,
            items: chain.items,
            eps: chain.eps,
            eqIds: chain.eqIds,
            cableIds: chain.cIds,
            cabIds: chain.cabIds,
            hilos: new Set(),
            fusionIds: new Set(),
            pasos: [],
            __externo: true,
          }
          deps.setTorchLock(L)
          deps.updateUI()
        } else if (target.ep && target.ep.type === 'CABLE') {
          const hSolo = hiloDeEp(target.ep)
          if (hSolo && hSolo.cableId) {
            const lbl = `Hilo · ${deps.epLabel(target.ep)}`
            L = {
              label: lbl,
              origin: lbl,
              seeds: [target.ep.key],
              dir: deps.getTorch().dir || 'R',
              directConnId: null,
              roots: new Set(),
              originCid: null,
              ids: new Set(),
              items: [],
              eps: new Set([target.ep.key]),
              eqIds: new Set(),
              cableIds: new Set([String(hSolo.cableId)]),
              cabIds: new Set(['mapolt']),
              hilos: new Set([`${String(hSolo.cableId)}:${hSolo.hiloNum}`]),
              fusionIds: new Set(),
              pasos: [],
              __externo: true,
            }
            deps.setTorchLock(L)
            deps.updateUI()
          }
        }
      }

      if (!L) return

      const cableIds = Array.from(L.cableIds || []).map(Number).filter(Number.isFinite)
      const en = deps.getEnergy()
      const enTarget =
        (target && target.cid ? en.get(target.cid) : undefined) ||
        (L.originCid ? en.get(L.originCid) : undefined) ||
        null
      const potVal = enTarget && enTarget.power != null ? enTarget.power : null

      let hilo: { cableId: string | number; hiloNum: number } | null = null
      if (target && target.ep) hilo = hiloDeEp(target.ep)
      if (!hilo && target && target.cid) {
        const c = conns.find((x) => x.id === target.cid)
        if (c) hilo = hiloDeEp(c.from) || hiloDeEp(c.to)
      }
      if (!hilo && Array.isArray(L.items)) {
        for (const it of L.items) {
          const c = conns.find((x) => x.id === it.cid)
          if (c) {
            hilo = hiloDeEp(c.from) || hiloDeEp(c.to)
            if (hilo) break
          }
        }
      }

      let color = '#f59e0b'
      if (hilo) {
        const targetHilo = hilo
        const c =
          conns.find(
            (x) =>
              hiloDeEp(x.from)?.hiloNum === targetHilo.hiloNum &&
              String(x.from.eqId) === String(targetHilo.cableId)
          ) ||
          conns.find(
            (x) =>
              hiloDeEp(x.to)?.hiloNum === targetHilo.hiloNum &&
              String(x.to.eqId) === String(targetHilo.cableId)
          )
        if (c) color = deps.connColor(c)
      }

      const steps: string[] = []
      if (L.label) {
        const cleanOrigin = L.label
          .replace(/^Tramo · /, '')
          .replace(/^Hilo · /, '')
          .replace(/^Punto · /, '')
        steps.push(cleanOrigin)
      }
      if (Array.isArray(L.pasos) && L.pasos.length) {
        L.pasos.forEach((p) => {
          if (p && p.txt && !steps.includes(p.txt)) steps.push(p.txt)
        })
      } else if (Array.isArray(L.items)) {
        L.items.forEach((it) => {
          const c = conns.find((x) => x.id === it.cid)
          const txt = c ? `${deps.epLabel(c.from)} → ${deps.epLabel(c.to)}` : `Tramo ${it.cid}`
          if (!steps.includes(txt)) steps.push(txt)
        })
      }

      const dirTorch: 'L' | 'R' = L.dir || deps.getTorch().dir || 'R'
      const fibraReal = hilo
        ? deps.fibraDe({ type: 'CABLE', eqId: hilo.cableId, port: `Hilo ${hilo.hiloNum}` })
        : null

      const basePayload = {
        dir: dirTorch,
        direccion: dirTorch === 'L' ? 'left' : 'right',
        origin: L.label || L.origin,
        origen: L.label || L.origin,
        potVal,
        potencia: potVal,
        color,
        cableIds,
        cableId: hilo ? Number(hilo.cableId) : null,
        hiloNum: hilo ? hilo.hiloNum : null,
        fibraId: fibraReal?.fibraId ? Number(fibraReal.fibraId) : null,
        hilosIluminados: Array.from(L.hilos || [])
          .map((s) => {
            const p = String(s).split(':')
            return { cableId: Number(p[0]), hiloNum: Number(p[1]) }
          })
          .filter((h) => Number.isFinite(h.cableId) && Number.isFinite(h.hiloNum)),
        items: steps,
      }
      deps.post('torch-lock', basePayload)

      // Si el punto de partida es un puerto real (OLT, ODF, splitter…), la traza
      // debe nacer en ese puerto: consultar por `fibra_id` (deducida del primer
      // tramo) perdía los pasos anteriores al cable y cortaba el recorrido.
      let puertoRealId: number | string | null = null
      if (target && target.ep && target.ep.type !== 'CABLE') {
        puertoRealId = deps.puertoIdDe(target.ep)
      }
      if (!puertoRealId && !fibraReal?.fibraId && L.eps) {
        for (const k of L.eps) {
          const epObj = deps.getEpByKey(k)
          if (epObj && epObj.type !== 'CABLE') {
            puertoRealId = deps.puertoIdDe(epObj)
            if (puertoRealId) break
          }
        }
      }
      const consulta = resolverConsultaTrazaLuz(puertoRealId, fibraReal?.fibraId)

      if (consulta) {
        const q = new URLSearchParams({ direccion: dirTorch === 'L' ? 'left' : 'right' })
        q.set(consulta.campo, consulta.valor)
        const lockRef = L
        fetch(`/api/traza-luz?${q.toString()}`)
          .then((r) => (r.ok ? r.json() : null))
          .then(
            (
              data: {
                cable_ids?: Array<number | string>
                nodos_ids?: unknown[]
                fibras_ids?: unknown[]
                puertos_ids?: unknown[]
                empalmes_ids?: Array<number | string>
                hilos_iluminados?: unknown[]
                pasos?: string[]
              } | null
            ) => {
              if (!data || deps.getTorchLock() !== lockRef) return
              const mergedCables = Array.from(
                new Set([
                  ...basePayload.cableIds,
                  ...(data.cable_ids || []).map(Number).filter(Number.isFinite),
                ])
              )
              // El backend devuelve la secuencia completa y ordenada desde el
              // punto de partida; se usa tal cual en lugar de mezclarla con los
              // pasos locales parciales.
              const mergedItems = normalizarPasosTraza(data.pasos, steps)
              if (data.pasos && data.pasos.length) {
                lockRef.pasos = mergedItems.map((p) => ({ tipo: 'FUSIÓN', txt: p }))
                deps.renderTorchWin()
              }
              deps.post('torch-lock', {
                ...basePayload,
                cableIds: mergedCables,
                nodosIds: data.nodos_ids || [],
                litFibers: data.fibras_ids || [],
                litPorts: data.puertos_ids || [],
                connKeys: (data.empalmes_ids || []).map((id) => `emp_${String(id)}`),
                hilosIluminados: data.hilos_iluminados || [],
                items: mergedItems,
              })
            }
          )
          .catch((err: unknown) => console.warn('[mapOltLightSync] error consultando traza:', err))
      }
    } catch (e) {
      console.warn('Error en puente torchSetLock:', e)
    }
  }

  const torchClearWrapped = (): void => {
    deps.origTorchClear()
    if (!deps.isLuzDesdePadre()) {
      try {
        deps.post('torch-unlock', {})
      } catch {
        // ignore
      }
    }
  }

  const toggleCommWrapped = (): void => {
    deps.origToggleComm()
    try {
      deps.post('comm-toggle', { commOn: deps.getCommOn() })
    } catch {
      // ignore
    }
  }

  const torchSanitizeWrapped = (): void => {
    const lock = deps.getTorchLock()
    if (lock && lock.__externo) return
    deps.origTorchSanitize()
  }

  const bindDynRowClick = (): void => {
    const dynWrapEl = document.getElementById('dynWrap')
    if (!dynWrapEl || boundDynWraps.has(dynWrapEl)) return
    boundDynWraps.add(dynWrapEl)
    dynWrapEl.addEventListener('click', (e) => {
      try {
        if (!deps.getTorch().dir || deps.isDynBusy()) return
        const target = e.target instanceof Element ? e.target : null
        if (!target || target.closest('.conn, .dport')) return
        const row = target.closest('.drow')
        if (!row) return
        const pt = row.querySelector<HTMLElement>('.dport')
        const epKey = pt?.dataset.ep
        const pEp = epKey ? deps.getEpByKey(epKey) : undefined
        if (pEp) torchSetLockWrapped({ ep: pEp })
      } catch {
        // ignore
      }
    })
  }

  const sincronizarLuzDesdePadre = (luzEstadoIn?: GlobalLightStateLike | null): void => {
    const luzEstado = luzEstadoIn || deps.getLuzGlobalEstado()
    const lockActual = deps.getTorchLock()
    deps.setLuzDesdePadre(true)
    try {
      if (!luzEstado || !luzEstado.activa) {
        if (lockActual) torchClearWrapped()
        return
      }
      if (luzEstado.fuente === 'armario' && lockActual) return

      const cableList = deps.getCables()
      const connList = deps.getConnections()
      if (!connList.length || !cableList.length) return

      const cableIds = (luzEstado.cableIds || []).map(String)
      const cableObjetivo = luzEstado.cableId != null ? String(luzEstado.cableId) : null
      const hiloNum = Number(luzEstado.hiloNum) || null

      let elegido: { conn: OpticalConnection; cable: { id: string | number; nombre: string }; hiloNum: number } | null =
        null
      const paresCandidatos: Array<{ cableId: string; hiloNum: number }> = []

      if (Array.isArray(luzEstado.hilosIluminados) && luzEstado.hilosIluminados.length) {
        luzEstado.hilosIluminados.forEach((hi) => {
          if (hi && hi.cableId != null && hi.hiloNum != null) {
            paresCandidatos.push({ cableId: String(hi.cableId), hiloNum: Number(hi.hiloNum) })
          }
        })
      }
      if (cableObjetivo && hiloNum) {
        paresCandidatos.push({ cableId: cableObjetivo, hiloNum })
      }

      const litFibers = (luzEstado.litFibers || []).map(Number)
      const litPorts = (luzEstado.litPorts || []).map(Number)
      const connKeys = (luzEstado.connKeys || []).map(String)

      if (litFibers.length) {
        cableList.forEach((c) => {
          ;(c.fibras || []).forEach((f, idx) => {
            const fid = Number(f.fibra_id || f.id)
            if (fid && litFibers.includes(fid)) {
              const hNum = Number(f.global || f.hilo_global_no || idx + 1)
              if (!paresCandidatos.some((p) => p.cableId === String(c.id) && p.hiloNum === hNum)) {
                paresCandidatos.push({ cableId: String(c.id), hiloNum: hNum })
              }
            }
          })
        })
      }

      cableIds.forEach((cid) => {
        if (hiloNum && !paresCandidatos.some((p) => p.cableId === cid && p.hiloNum === hiloNum)) {
          paresCandidatos.push({ cableId: cid, hiloNum })
        }
      })

      for (const par of paresCandidatos) {
        const c = cableList.find((item) => String(item.id) === par.cableId)
        if (!c || !par.hiloNum) continue
        const ep = deps.hiloEp(c, par.hiloNum - 1)
        const conn = connList.find((cn) => cn.from.key === ep.key || cn.to.key === ep.key) || null
        if (conn) {
          elegido = { conn, cable: c, hiloNum: par.hiloNum }
          break
        }
      }

      const dirLuz: 'L' | 'R' = luzEstado.direccion === 'left' || luzEstado.dir === 'L' ? 'L' : 'R'
      deps.getTorch().dir = dirLuz

      if (!elegido && (connKeys.length || litPorts.length || litFibers.length)) {
        const sortedConns = [...connList].sort((a, b) => {
          const maxRankA = Math.max(deps.epRank(a.from), deps.epRank(a.to))
          const maxRankB = Math.max(deps.epRank(b.from), deps.epRank(b.to))
          return dirLuz === 'L' ? maxRankB - maxRankA : maxRankA - maxRankB
        })
        for (const cn of sortedConns) {
          const empKey = `emp_${cn.id}`
          if (connKeys.includes(empKey) || connKeys.includes(String(cn.id))) {
            elegido = { conn: cn, cable: cableList[0] || { id: 0, nombre: 'Empalme' }, hiloNum: 1 }
            break
          }
          const pA = Number(cn.from.extra.mapoltPortId || cn.from.extra.mapoltFibraId || 0)
          const pB = Number(cn.to.extra.mapoltPortId || cn.to.extra.mapoltFibraId || 0)
          if (pA && (litPorts.includes(pA) || litFibers.includes(pA))) {
            elegido = { conn: cn, cable: cableList[0] || { id: 0, nombre: 'Traza' }, hiloNum: 1 }
            break
          }
          if (pB && (litPorts.includes(pB) || litFibers.includes(pB))) {
            elegido = { conn: cn, cable: cableList[0] || { id: 0, nombre: 'Traza' }, hiloNum: 1 }
            break
          }
        }
      }

      if (!elegido) {
        if (lockActual && lockActual.__externo) {
          deps.setTorchLock(null)
          deps.updateUI()
        }
        return
      }

      if (
        lockActual &&
        lockActual.ids &&
        lockActual.ids.has(elegido.conn.id) &&
        lockActual.__hilo === `${String(elegido.cable.id)}:${elegido.hiloNum}`
      ) {
        return
      }

      try {
        torchSetLockWrapped({ cid: elegido.conn.id })
      } catch {
        // ignore
      }

      let L = deps.getTorchLock()
      if (!L || !L.ids || !L.ids.has(elegido.conn.id)) {
        const chain = buildLocalPhysicalChain(elegido.conn.id, connList)
        L = {
          label: `${elegido.cable.nombre} · Hilo ${elegido.hiloNum}`,
          origin: luzEstado.origen || 'Fibra óptica',
          seeds: [],
          dir: dirLuz,
          directConnId: elegido.conn.id,
          roots: new Set(),
          originCid: elegido.conn.id,
          ids: chain.ids,
          items: chain.items,
          eps: chain.eps,
          eqIds: chain.eqIds,
          cableIds: chain.cIds,
          cabIds: chain.cabIds,
          hilos: new Set(),
          fusionIds: new Set(),
          pasos: [],
          __externo: true,
        }
        deps.setTorchLock(L)
      }
      if (L) {
        L.__hilo = `${String(elegido.cable.id)}:${elegido.hiloNum}`
        L.__externo = true
      }
      document.body.classList.add('torchlock')
      deps.updateUI()
    } finally {
      deps.setLuzDesdePadre(false)
    }
  }

  return {
    torchSetLockWrapped,
    torchClearWrapped,
    toggleCommWrapped,
    torchSanitizeWrapped,
    sincronizarLuzDesdePadre,
    bindDynRowClick,
  }
}
