/**
 * engineInteractions.ts
 * Interacciones de puntero, teclado, drag-and-drop de nodos/waypoints,
 * trazado elástico de cables y menús contextuales del motor de Armario (POP v25).
 */
import { domEl, v25eSvgEl } from '../engineDom'
import { applyCursor } from '@/lib/ui/cursors'
import type { DynModalController } from '../engineModals'
import { portInfo, roundedPath, splitName } from '../enginePure'
import type { DynCableLike, DynState, DynViewController } from './dynView'
import type { EquipModalsController } from './equipModals'
import type { MapOltAdapterController } from './mapOltAdapter'
import type { MapOltLightSyncController } from './mapOltLightSync'
import type { MatrixViewController } from './matrixView'
import type {
  OpticalConnection,
  OpticalEndpoint,
  OpticalEnergyEntry,
  OpticalModel,
} from './opticalModel'
import type { RackEquipmentLike } from './rackView'
import type { TorchState, TorchTraceController } from './torchTrace'
import type { EditSessionRecord, LiveTraceRecord, TraceSessionController } from './traceSession'

export interface EngineInteractionsDeps {
  getById: (id: string) => HTMLElement | null
  EP: Map<string, OpticalEndpoint>
  dyn: DynState
  torch: TorchState
  connections: OpticalConnection[]
  energy: Map<number, OpticalEnergyEntry>
  traces: LiveTraceRecord[]
  equipmentData: RackEquipmentLike[]
  pop: Record<string, unknown>
  getCurrentView: () => string
  getSession: () => EditSessionRecord | null
  setCurrentCabId: (id: string) => void
  setCurrentCableId: (id: string | number | null) => void
  clearSelectedEndpoint: () => void
  clearForcedOrigin: () => void
  askConfirm: DynModalController['askConfirm']
  closeDynModal: DynModalController['closeDynModal']
  optical: OpticalModel
  dynViewCtrl: DynViewController
  matrixCtrl: MatrixViewController
  torchCtrl: TorchTraceController
  traceSession: TraceSessionController
  equipModals: EquipModalsController
  adapter: MapOltAdapterController
  lightSync: MapOltLightSyncController
  cableById: (id: string | number) => DynCableLike | undefined
  epLabel: (ep: OpticalEndpoint) => string
  showLineMenu: (id: number, x: number, y: number) => void
  hideLineMenu: () => void
  removeConnection: (id: number) => void
  cancelLink: () => void
  toast: (msg: string, kind?: string) => void
  updateUI: () => void
  redraw: () => void
}

export function installEngineInteractions(deps: EngineInteractionsDeps): void {
  const {
    getById: $,
    EP,
    dyn,
    torch,
    connections,
    energy,
    traces,
    equipmentData,
    pop,
    askConfirm,
    closeDynModal,
    optical,
    dynViewCtrl,
    matrixCtrl,
    torchCtrl,
    traceSession,
    equipModals,
    adapter,
    lightSync,
    cableById,
    epLabel,
    showLineMenu,
    hideLineMenu,
    removeConnection,
    cancelLink,
    toast,
    updateUI,
    redraw,
  } = deps

  // ---- Eventos de interacción en dynWrap / dynWorld / document ----
  const handleEndpointClick = (ep: OpticalEndpoint, isRight: boolean, ev: MouseEvent) => {
    const session = deps.getSession()
    if (isRight) {
      traceSession.rightClickEndpoint(ep)
      return
    }
    if (session) {
      traceSession.sessionClick(ep, ev)
      return
    }
    const c = optical.connOf(ep)
    if (c) {
      showLineMenu(c.id, ev.clientX, ev.clientY)
      return
    }
    traceSession.rightClickEndpoint(ep)
  }

  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null
    if (!target) return
    matrixCtrl.hideCableConnMenu()

    const xt = target.closest<HTMLElement>('.xtag')
    if (xt) {
      if (xt.dataset.cab) deps.setCurrentCabId(xt.dataset.cab)
      if (xt.dataset.cable) {
        const k = cableById(xt.dataset.cable)
        if (k) {
          deps.setCurrentCabId(k.cabId)
          deps.setCurrentCableId(k.id)
        }
      }
      updateUI()
      return
    }

    if (torch.dir) {
      const connEl = target.closest('.conn')
      if (connEl) {
        const cid = Number(connEl.getAttribute('data-id'))
        if (cid) {
          lightSync.torchSetLockWrapped({ cid })
          return
        }
      }
      const epEl = target.closest<HTMLElement>('[data-ep]')
      if (epEl?.dataset.ep) {
        const ep = EP.get(epEl.dataset.ep)
        if (ep) {
          lightSync.torchSetLockWrapped({ ep })
          return
        }
      }
      const traceCard = target.closest('.mx-trace-event')
      if (traceCard) {
        const tStep = traceCard.querySelector('.mx-trace-step span')
        const tid = tStep ? Number(tStep.textContent) : null
        const t = traces.find((x) => x.id === tid)
        if (t && t.connIds.length) {
          lightSync.torchSetLockWrapped({ cid: t.connIds[0] })
          return
        }
      }
    }

    if (!target.closest('#ozDynNodeMenu')) dynViewCtrl.hideOzDynNodeMenu()

    if (dyn.cutMode && target.closest('#dynWrap') && !target.closest('.dbar,button')) {
      const gCut = target.closest('.conn,.conn-chip')
      if (gCut) {
        const cid = Number(gCut.getAttribute('data-id'))
        if (cid) {
          const c = connections.find((x) => x.id === cid)
          const hasSignal = energy.has(cid)
          const doCut = () => {
            removeConnection(cid)
            toast('✂ Conexión cortada. Puedes pulsar Deshacer (Ctrl+Z) para recuperarla.')
            updateUI()
            dynViewCtrl.toggleDynCutMode()
          }
          if (hasSignal && c) {
            askConfirm(
              'Cortar conexión activa',
              [
                'Esta línea entre ',
                domEl('b', { text: epLabel(c.from) }),
                ' y ',
                domEl('b', { text: epLabel(c.to) }),
                ' transporta señal activa hacia elementos dependientes.',
                domEl('br'),
                '¿Confirmas desconectarla?',
              ],
              'CORTAR',
              doCut
            )
          } else {
            doCut()
          }
        }
        return
      }
      const nCut = target.closest<HTMLElement>('.dnode')
      if (nCut?.dataset.node) {
        const nid = nCut.dataset.node
        const k = cableById(nid)
        const eq = !k ? equipmentData.find((x) => String(x.id) === String(nid)) : null
        if (k) {
          adapter.deleteCableBackend(nid)
          dynViewCtrl.toggleDynCutMode()
        } else if (eq) {
          adapter.deleteEquipmentBackend(nid)
          dynViewCtrl.toggleDynCutMode()
        }
        return
      }
      dynViewCtrl.toggleDynCutMode()
      return
    }

    const g = target.closest('.conn,.conn-chip')
    if (g && (deps.getCurrentView() === 'rack' || torch.dir)) return
    if (g) {
      if (dyn._ignorarMenuLinea) {
        dyn._ignorarMenuLinea = false
        return
      }
      showLineMenu(Number(g.getAttribute('data-id')), e.clientX, e.clientY)
      return
    }

    if (target.closest('#lineMenu') || target.closest('.dport')) return
    hideLineMenu()

    const el = target.closest<HTMLElement>('[data-ctx="rack"][data-ep]')
    if (el?.dataset.ep && !el.closest('#viewRack,#leftPanel')) {
      const ep = EP.get(el.dataset.ep)
      if (ep) handleEndpointClick(ep, false, e)
    }
  })

  document.addEventListener('contextmenu', (e) => {
    const target = e.target instanceof Element ? e.target : null
    if (!target) return
    const el = target.closest<HTMLElement>('[data-ep]')
    if (el && el.closest('#viewRack,#leftPanel')) {
      e.preventDefault()
      return
    }
    if (el?.dataset.ep) {
      const ep = EP.get(el.dataset.ep)
      if (ep) {
        e.preventDefault()
        if (el.closest('#treeViewList') && optical.connOf(ep)) {
          matrixCtrl.showCableConnMenu(ep, e.clientX, e.clientY)
          return
        }
        traceSession.rightClickEndpoint(ep)
        return
      }
    }
    if (deps.getCurrentView() === 'dyn') {
      const wpWrap = target.closest<HTMLElement>('.conn-handle-wrap')
      if (wpWrap?.dataset.wk) {
        e.preventDefault()
        e.stopPropagation()
        const wk = wpWrap.dataset.wk
        const idx = Number(wpWrap.dataset.idx)
        if (dyn.waypoints[wk]) {
          dyn.waypoints[wk].splice(idx, 1)
          if (!dyn.waypoints[wk].some((w) => !w.auto)) delete dyn.waypoints[wk]
          dynViewCtrl.saveWaypoints()
          dynViewCtrl.drawDyn()
          toast('Punto de control eliminado.')
        }
        return
      }
      const g = target.closest('.conn,.conn-chip')
      if (g) {
        e.preventDefault()
        e.stopPropagation()
        showLineMenu(Number(g.getAttribute('data-id')), e.clientX, e.clientY)
        return
      }
      const dn = target.closest<HTMLElement>('.dnode')
      if (dn?.dataset.node) {
        e.preventDefault()
        e.stopPropagation()
        dynViewCtrl.showOzDynNodeMenu(dn.dataset.node, e.clientX, e.clientY)
      }
    }
  })

  document.addEventListener('keydown', (e) => {
    // Mientras un diálogo React (confirmación, select, OTDR) tiene el foco, el
    // motor no interpreta Escape/Enter/Ctrl+Z: los gestiona el propio diálogo.
    if (e.target instanceof Element && e.target.closest('#shadcn-portal-root [role="dialog"]')) {
      return
    }
    const session = deps.getSession()
    const tag = e.target instanceof Element ? e.target.tagName : ''
    const typing = /INPUT|TEXTAREA|SELECT|BUTTON/.test(tag)
    if (e.key === 'Escape') {
      if ($('cableConnMenu')) { matrixCtrl.hideCableConnMenu(); return }
      if (torch.dir) { torchCtrl.setTorch(torch.dir); return }
      if ($('dynModal')) { closeDynModal(); return }
      if ($('sigModal')) { traceSession.closeSignal(); return }
      if (session) {
        if (!session.steps.length) traceSession.cancelSession()
        else toast('Hay tramos sin guardar: pulsa TERMINAR para conservarlos o CANCELAR para descartarlos.', 'err')
        return
      }
      deps.clearSelectedEndpoint()
      deps.clearForcedOrigin()
      hideLineMenu()
      cancelLink()
      updateUI()
    } else if (session && e.key === 'Enter' && !typing && !$('sigModal')) {
      traceSession.finishSession()
    } else if (session && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault()
      traceSession.undoStep()
    }
  })

  const dynWrap = $('dynWrap')
  if (dynWrap) {
    dynWrap.addEventListener('mousemove', (e) => {
      const session = deps.getSession()
      const target = e.target instanceof Element ? e.target : null
      if (session?.cursor && target) {
        const ptEl = target.closest<HTMLElement>('[data-ep]')
        const curHover = document.querySelector<HTMLElement>('.tgt-hover-target')
        if (curHover && curHover !== ptEl) {
          curHover.classList.remove('tgt-hover-target')
          applyCursor(curHover, null)
          if (curHover.dataset.t0 !== undefined) curHover.title = curHover.dataset.t0
        }
        if (ptEl?.dataset.ep) {
          const ep = EP.get(ptEl.dataset.ep)
          if (ep && ep.key !== session.cursor.key) {
            const first = session.newOrigin && !session.steps.length
            const r = optical.validateStep(session.cursor, ep, { asOrigin: first, signal: session.signal })
            if (r.ok) {
              ptEl.classList.add('tgt-hover-target')
              applyCursor(ptEl, 'conectar')
            } else {
              applyCursor(ptEl, 'prohibido')
              if (r.msg) ptEl.title = r.msg
            }
          }
        }
      }

      torchCtrl.hov.x = e.clientX
      torchCtrl.hov.y = e.clientY

      if (deps.getCurrentView() === 'dyn' && !dyn.waypointDrag && target) {
        const connEl = target.closest('.conn')
        if (connEl) {
          const k = dynViewCtrl.keyOfId(Number(connEl.getAttribute('data-id')))
          if (k && dyn.activeKey !== k) {
            dyn.activeKey = k
            dynViewCtrl.drawWaypoints($('dynSvg'))
          }
        }
      }

      if (dyn.link || dyn.nodeDrag || deps.getCurrentView() !== 'dyn' || !target) {
        torchCtrl.hideHoverTrace()
        return
      }
      if (torch.dir) {
        torchCtrl.hideHoverTrace()
        return
      }

      const g = target.closest('.conn')
      const pt = target.closest<HTMLElement>('.dport')
      const pEp = pt?.dataset.ep ? EP.get(pt.dataset.ep) : undefined
      let cid: number | null = g ? Number(g.getAttribute('data-id')) : null
      if (cid == null && pEp) {
        const c = optical.connOf(pEp)
        if (c) cid = c.id
      }
      if (cid == null) {
        torchCtrl.hideHoverTrace()
        return
      }
      if (torchCtrl.hov.key !== `t${cid}`) {
        torchCtrl.hov.key = `t${cid}`
        torchCtrl.showHoverTrace(cid, e.clientX, e.clientY)
      } else {
        torchCtrl.placeHover(e.clientX, e.clientY)
      }
    })

    dynWrap.addEventListener('mouseleave', () => torchCtrl.hideHoverTrace())
    dynWrap.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null
      if (deps.getCurrentView() === 'dyn' && (!target || !target.closest('.conn,.conn-handle-wrap'))) {
        if (dyn.activeKey !== null) {
          dyn.activeKey = null
          dynViewCtrl.drawWaypoints($('dynSvg'))
        }
      }
      if (!torch.dir || dyn.link || dyn.nodeDrag || !target) return
      const g = target.closest('.conn')
      const pt = target.closest<HTMLElement>('.dport')
      const pEp = pt?.dataset.ep ? EP.get(pt.dataset.ep) : undefined
      if (g) lightSync.torchSetLockWrapped({ cid: Number(g.getAttribute('data-id')) })
      else if (pEp) lightSync.torchSetLockWrapped({ ep: pEp })
    })
  }

  interface PendingPoint { key: string; sx: number; sy: number; wx: number; wy: number }
  interface WaypointDrag { key: string; idx: number; sx: number; sy: number; ox: number; oy: number }
  interface LinkDrag { ep: OpticalEndpoint; from: { x: number; y: number }; asOrigin: boolean }
  interface NodeDrag { id: string; n: HTMLElement; sx: number; sy: number; ox: number; oy: number }

  const dynWorld = $('dynWorld')
  if (dynWorld) {
    dynWorld.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return
      const target = e.target instanceof Element ? e.target : null
      if (!target) return

      const wpWrap = target.closest<HTMLElement>('.conn-handle-wrap')
      if (wpWrap?.dataset.wk) {
        e.preventDefault()
        e.stopPropagation()
        const key = wpWrap.dataset.wk
        const idx = Number(wpWrap.dataset.idx)
        const wp = dyn.waypoints[key]?.[idx]
        if (wp) {
          if (wp.auto) dyn.waypoints[key][idx] = { ...wp, auto: false }
          const drag: WaypointDrag = { key, idx, sx: e.clientX, sy: e.clientY, ox: wp.x, oy: wp.y }
          dyn.waypointDrag = drag
          document.body.style.cursor = 'grabbing'
        }
        return
      }

      const linea = target.closest('.conn')
      if (linea && !torch.dir) {
        const key = dynViewCtrl.keyOfId(Number(linea.getAttribute('data-id')))
        if (key) {
          const w = dynWorld.getBoundingClientRect()
          dyn._ignorarMenuLinea = false
          const pp: PendingPoint = {
            key,
            sx: e.clientX,
            sy: e.clientY,
            wx: (e.clientX - w.left) / dyn.scale,
            wy: (e.clientY - w.top) / dyn.scale,
          }
          dyn.puntoPendiente = pp
          e.preventDefault()
        }
        return
      }

      if (torch.dir && !target.closest('.dhead')) return

      const p = target.closest<HTMLElement>('.dport')
      if (p?.dataset.ep) {
        e.preventDefault()
        const ep = EP.get(p.dataset.ep)
        if (!ep) return
        const c = optical.connOf(ep)
        if (c) {
          showLineMenu(c.id, e.clientX, e.clientY)
          return
        }
        const link: LinkDrag = {
          ep,
          from: dynViewCtrl.portCenter(p),
          asOrigin: traceSession.startsAsOrigin(ep),
        }
        dyn.link = link
        document.body.classList.add('linking')
        applyCursor(document.body, 'conectar')
      const session = deps.getSession()
      document.querySelectorAll<HTMLElement>('.dport').forEach((o) => {
          if (o !== p && o.dataset.ep) {
            const oEp = EP.get(o.dataset.ep)
            if (oEp) {
              const ok = optical.validateStep(ep, oEp, {
                asOrigin: link.asOrigin,
                signal: session?.signal ?? null,
              }).ok
              o.classList.add(ok ? 'ok' : 'dim')
            }
          }
        })
        $('dynSvg')?.appendChild(
          v25eSvgEl('path', {
            id: 'liveLine',
            fill: 'none',
            stroke: '#000',
            'stroke-width': 2,
            'stroke-dasharray': '6 5',
            'stroke-linejoin': 'round',
          })
        )
        return
      }

      const n = target.closest<HTMLElement>('.dnode')
      if (n && !target.closest('.dacts,.dport,.conn,button,input,select')) {
        const id = n.dataset.node
        const selectFn = pop.v25SelectElement
        if (id && typeof selectFn === 'function') {
          const k = cableById(id)
          const eq = !k ? equipmentData.find((x) => String(x.id) === String(id)) : null
          ;(selectFn as (item: unknown) => void)(k || eq)
        }
        if (id && dyn.layout[id]) {
          const nd: NodeDrag = {
            id,
            n,
            sx: e.clientX,
            sy: e.clientY,
            ox: dyn.layout[id].x,
            oy: dyn.layout[id].y,
          }
          dyn.nodeDrag = nd
          applyCursor(document.body, 'mover')
          applyCursor(n, 'mover')
        }
      }
    })
  }

  document.addEventListener('mousemove', (e) => {
    const pp = dyn.puntoPendiente as PendingPoint | null
    if (pp && !dyn.waypointDrag) {
      if (Math.hypot(e.clientX - pp.sx, e.clientY - pp.sy) >= 3) {
        const idx = dynViewCtrl.addWaypointAt(pp.key, pp.wx, pp.wy)
        dyn.puntoPendiente = null
        if (idx >= 0) {
          const wp = dyn.waypoints[pp.key]?.[idx]
          if (wp) {
            dyn.activeKey = pp.key
            const drag: WaypointDrag = { key: pp.key, idx, sx: pp.sx, sy: pp.sy, ox: wp.x, oy: wp.y }
            dyn.waypointDrag = drag
            document.body.style.cursor = 'grabbing'
            dynViewCtrl.drawDyn()
          }
        }
      }
    }

    const wd = dyn.waypointDrag as WaypointDrag | null
    if (wd) {
      const wps = dyn.waypoints[wd.key]
      const r = dyn.routes[wd.key]
      if (wps && wps[wd.idx] && r) {
        let nx = wd.ox + (e.clientX - wd.sx) / dyn.scale
        let ny = wd.oy + (e.clientY - wd.sy) / dyn.scale
        const P = wd.idx > 0 ? wps[wd.idx - 1] : r.p1
        const N = wd.idx < wps.length - 1 ? wps[wd.idx + 1] : r.p2
        const S = 10
        let sx = false
        let sy = false
        ;[P, N].forEach((q) => {
          if (q) {
            if (!sx && Math.abs(nx - q.x) < S) { nx = q.x; sx = true }
            if (!sy && Math.abs(ny - q.y) < S) { ny = q.y; sy = true }
          }
        })
        wps[wd.idx] = { ...wps[wd.idx], x: Math.round(nx), y: Math.round(ny) }
        if (!dyn.raf) {
          dyn.raf = requestAnimationFrame(() => {
            dyn.raf = 0
            dynViewCtrl.drawDyn()
          })
        }
      }
      return
    }

    const link = dyn.link as LinkDrag | null
    if (link) {
      const w = $('dynWorld')?.getBoundingClientRect()
      if (w) {
        const x = (e.clientX - w.left) / dyn.scale
        const y = (e.clientY - w.top) / dyn.scale
        const f = link.from
        const mx = (f.x + x) / 2
        $('liveLine')?.setAttribute('d', roundedPath([f, { x: mx, y: f.y }, { x: mx, y }, { x, y }]))
      }
      return
    }

    const nd = dyn.nodeDrag as NodeDrag | null
    if (nd) {
      const nx = Math.max(0, nd.ox + (e.clientX - nd.sx) / dyn.scale)
      const ny = Math.max(0, nd.oy + (e.clientY - nd.sy) / dyn.scale)
      dyn.layout[nd.id] = { x: nx, y: ny }
      nd.n.style.left = `${nx}px`
      nd.n.style.top = `${ny}px`
      if (!dyn.raf) {
        dyn.raf = requestAnimationFrame(() => {
          dyn.raf = 0
          dynViewCtrl.drawDyn()
        })
      }
    }
  })

  document.addEventListener('mouseup', (e) => {
    const session = deps.getSession()
    dyn.puntoPendiente = null
    const wd = dyn.waypointDrag as WaypointDrag | null
    if (wd) {
      const clave = wd.key
      dyn.waypointDrag = null
      document.body.style.cursor = ''
      dynViewCtrl.drawDyn()
      dynViewCtrl.materializarCodos(clave)
      dynViewCtrl.saveWaypoints()
      dynViewCtrl.drawDyn()
      dyn._ignorarMenuLinea = true
      return
    }

    const link = dyn.link as LinkDrag | null
    if (link) {
      const ep = link.ep
      const t = document.elementFromPoint(e.clientX, e.clientY)
      const tp = t instanceof Element ? t.closest<HTMLElement>('.dport') : null
      cancelLink()
      if (tp?.dataset.ep && tp.dataset.ep !== ep.key) {
        const tgt = EP.get(tp.dataset.ep)
        if (tgt) {
          if (session) {
            if (!(session.cursor && session.cursor.key === ep.key)) {
              if (traceSession.openEnds().some((x) => x.key === ep.key)) session.cursor = ep
              else {
                toast('En edición solo puedes continuar desde un punto libre de la cadena (azul).', 'err')
                updateUI()
                return
              }
            }
            traceSession.sessionStep(tgt)
            return
          }
          const pi = portInfo(ep)
          if (optical.connOf(ep)) {
            toast('Ese puerto ya está conectado. Desconéctalo primero.', 'err')
          } else {
            traceSession.beginSession(ep, pi.needsSignal ? 'ACCESO' : null)
            traceSession.sessionStep(tgt)
            return
          }
        }
      } else if (tp?.dataset.ep === ep.key) {
        handleEndpointClick(ep, false, e)
        return
      }
      updateUI()
    }

    const nd = dyn.nodeDrag as NodeDrag | null
    if (nd) {
      const id = nd.id
      dyn.nodeDrag = null
      applyCursor(document.body, null)
      applyCursor(nd.n, null)
      dynViewCtrl.soltarAnclasAutoDe(id)
      dynViewCtrl.saveDynLayout()
      if (cableById(id)) dynViewCtrl.renderDyn()
      else {
        dynViewCtrl.applyZoom()
        dynViewCtrl.drawDyn()
      }
    }
  })

  window.addEventListener('resize', () => redraw())

  ;(['eqTipo', 'eqClase', 'eqRatio'] as const).forEach((id) => {
    $(id)?.addEventListener('change', () => {
      const eqTipo = $('eqTipo')
      const eqClase = $('eqClase')
      const eqRatio = $('eqRatio')
      const eqNombre = $('eqNombre')
      if (
        id !== 'eqTipo' &&
        eqTipo instanceof HTMLSelectElement &&
        eqTipo.value === 'SPLITTER' &&
        eqNombre instanceof HTMLInputElement
      ) {
        eqNombre.value = splitName(
          eqClase instanceof HTMLSelectElement ? eqClase.value : 'AF',
          eqRatio instanceof HTMLSelectElement ? Number(eqRatio.value) || 8 : 8
        )
      }
      equipModals.syncAddModal()
    })
  })
}
