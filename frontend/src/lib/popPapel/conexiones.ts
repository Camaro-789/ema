/**
 * conexiones.ts
 * Conexiones SVG ortogonales, waypoints arrastrables, trazado de luz local y
 * remoto (`/api/traza-luz`), diálogo de propiedades de fusión y CRUD de empalmes.
 */
import { legacyContext } from '@/lib/legacy/registry'
import { apiUrl, popEl } from './domHelpers'
import type { ConnectionEndpoint, PopPapelHooks, PopPapelState } from './domTypes'
import {
  EIA598_BUFFERS,
  expandCajaRoute,
  numeroHiloEnCable,
  partirCadenaEnMitad,
  puntosAD,
} from './popPapelPure'
import type {
  HiloIluminadoLuz,
  OrthoRoute,
  PopEmpalmeDto,
  PopHiloDto,
  PopPuertoDto,
  Pos2D,
  TorchTraceState,
  Waypoint,
} from './types'

interface LuzGlobalApi {
  getEstado?: () => TorchTraceState | null | undefined
  activar?: (trace: TorchTraceState) => void
  apagar?: () => void
}

interface TrazaLuzApiResponse {
  fibras_ids?: number[]
  puertos_ids?: number[]
  empalmes_ids?: Array<number | string>
  cable_ids?: number[]
  nodos_ids?: Array<number | string>
  hilos_iluminados?: HiloIluminadoLuz[]
  pasos?: string[]
  inciertos?: unknown[]
}

const SVG_NS = 'http://www.w3.org/2000/svg'

function getLuzGlobal(): LuzGlobalApi | null {
  const mod = legacyContext.modules.FTTHLuzGlobal
  return mod && typeof mod === 'object' ? (mod as LuzGlobalApi) : null
}

function getConnKeysIterable(keys: Set<string> | string[] | undefined): string[] {
  if (!keys) return []
  return Array.isArray(keys) ? keys : Array.from(keys)
}

function getEmpalmeKey(emp: PopEmpalmeDto): string {
  return `emp_${String(emp.id || `${String(emp.fibra_a_id ?? '')}_${String(emp.puerto_id || emp.fibra_b_id || '')}`)}`
}

function getPuertoOrigenId(emp: PopEmpalmeDto): number | null {
  if (emp.puerto_origen_id != null && Number(emp.puerto_origen_id) > 0) {
    return Number(emp.puerto_origen_id)
  }
  const propOrig = emp.propiedades?.puerto_origen_id
  if (propOrig != null && Number(propOrig) > 0) return Number(propOrig)
  if (emp.fibra_a_id != null && Number(emp.fibra_a_id) < 0) return -Number(emp.fibra_a_id)
  return null
}

function getPuertoDestinoId(emp: PopEmpalmeDto): number | null {
  if (emp.puerto_id != null && Number(emp.puerto_id) > 0) return Number(emp.puerto_id)
  if (emp.puerto_destino_id != null && Number(emp.puerto_destino_id) > 0) {
    return Number(emp.puerto_destino_id)
  }
  const propDest = emp.propiedades?.puerto_destino_id
  if (propDest != null && Number(propDest) > 0) return Number(propDest)
  return null
}

export function crearConexionesCaja(state: PopPapelState, hooks: PopPapelHooks) {
  const routesBySvg = new WeakMap<SVGElement, Record<string, OrthoRoute>>()
  const listenersBoundSvgs = new WeakSet<SVGElement>()

  function getRoutesMap(svg: SVGElement): Record<string, OrthoRoute> {
    let map = routesBySvg.get(svg)
    if (!map) {
      map = {}
      routesBySvg.set(svg, map)
    }
    return map
  }

  function mostrarPropiedadesFusion(empalme: PopEmpalmeDto, connKey: string): void {
    if (!empalme || !state.modal) return
    const hilos = state.nodeData?.hilos || []
    const puertos = state.nodeData?.puertos || []
    const dispositivos = state.nodeData?.dispositivos || []

    let extremoATexto = 'Sin asignar'
    let puertoA: PopPuertoDto | undefined
    let fibraA: PopHiloDto | undefined
    const fAId = Number(empalme.fibra_a_id || 0)
    if (fAId > 0) {
      fibraA = hilos.find((h) => Number(h.fibra_id) === fAId)
      extremoATexto = fibraA
        ? `Cable #${String(fibraA.cable_id ?? '')} · Hilo ${String(fibraA.nombre || fibraA.hilo_global_no || '')} (${fibraA.color || ''})`
        : `Fibra #${fAId}`
    } else {
      const pOrigId = getPuertoOrigenId(empalme)
      if (pOrigId) {
        puertoA = puertos.find((p) => Number(p.id) === pOrigId)
        const devA = puertoA
          ? dispositivos.find((d) => Number(d.id) === Number(puertoA?.dispositivo_id))
          : undefined
        extremoATexto = `${devA ? devA.serie || devA.tipo || 'Splitter' : 'Equipo'} · ${puertoA ? puertoA.etiqueta || `Puerto #${String(puertoA.puerto_no ?? '')}` : `Puerto #${pOrigId}`}`
      }
    }

    let extremoBTexto = 'Sin asignar'
    let puertoB: PopPuertoDto | undefined
    const pBId = Number(empalme.puerto_id || 0)
    const fBId = Number(empalme.fibra_b_id || 0)
    if (pBId > 0) {
      puertoB = puertos.find((p) => Number(p.id) === pBId)
      const devB = puertoB
        ? dispositivos.find((d) => Number(d.id) === Number(puertoB?.dispositivo_id))
        : undefined
      extremoBTexto = `${devB ? devB.serie || devB.tipo || 'Equipo' : 'Dispositivo'} · ${puertoB ? puertoB.etiqueta || `Puerto #${String(puertoB.puerto_no ?? '')}` : `Puerto #${pBId}`}`
    } else if (fBId > 0) {
      const fibraB = hilos.find((h) => Number(h.fibra_id) === fBId)
      extremoBTexto = fibraB
        ? `Cable #${String(fibraB.cable_id ?? '')} · Hilo ${String(fibraB.nombre || fibraB.hilo_global_no || '')} (${fibraB.color || ''})`
        : `Fibra #${fBId}`
    }

    const traza = puertoB?.trazabilidad || puertoA?.trazabilidad || fibraA?.trazabilidad || null
    const potencia =
      puertoB?.potencia_dbm ?? puertoA?.potencia_dbm ?? fibraA?.potencia_dbm ?? null
    const origen =
      traza?.origen_resumen || puertoB?.origen || puertoA?.origen || fibraA?.origen || 'No detectado'
    const senal = traza?.senal || fibraA?.senal || 'PON'
    const ruta =
      traza && Array.isArray(traza.ruta)
        ? traza.ruta
        : origen !== 'No detectado'
          ? [`${origen} ➔ Nodo #${String(state.current?.id ?? '')}`]
          : ['Sin ruta de luz detectada']

    const shell = state.modal.querySelector('.pop-paper-shell')
    if (!shell) return
    state.modal.querySelector('#pop-fusion-modal')?.remove()

    const dialog = document.createElement('div')
    dialog.id = 'pop-fusion-modal'
    dialog.className = 'pop-fusion-dialog'
    dialog.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 420px;
      max-width: 90vw;
      background: #ffffff;
      border: 1px solid #e5e5ea;
      border-radius: 10px;
      box-shadow: 0 12px 34px rgba(0,0,0,0.16), 0 2px 6px rgba(0,0,0,0.06);
      overflow: hidden;
      z-index: 500;
      font-family: inherit;
    `
    const nodosRuta = ruta.map((r) =>
      popEl('div', {
        style: 'padding:4px 0; border-bottom:1px dashed #e2e8f0; font-size:10px; color:#334155;',
        text: `➔ ${r}`,
      })
    )
    dialog.replaceChildren(
      popEl(
        'div',
        {
          style:
            'background:#ffffff; color:#1d1d1f; padding:11px 14px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #f0f0f2;',
        },
        popEl('b', { style: 'font-size:12px; font-weight:700;', text: 'Propiedades de Fusión · Trazabilidad' }),
        popEl('button', {
          type: 'button',
          attrs: { 'data-close-fusion': '' },
          style: 'background:transparent; border:none; color:#6e6e73; font-size:16px; cursor:pointer; line-height:1;',
          text: '×',
        })
      ),
      popEl(
        'div',
        { style: 'padding:14px; font-size:11px; display:flex; flex-direction:column; gap:10px;' },
        popEl(
          'div',
          { style: 'display:grid; grid-template-columns:120px 1fr; gap:6px; align-items:center;' },
          popEl('b', { style: 'color:#64748b;', text: 'Extremo A:' }),
          popEl('span', { style: 'color:#0f172a; font-weight:600;', text: extremoATexto }),
          popEl('b', { style: 'color:#64748b;', text: 'Extremo B:' }),
          popEl('span', { style: 'color:#0f172a; font-weight:600;', text: extremoBTexto }),
          popEl('b', { style: 'color:#64748b;', text: 'Tipo de Unión:' }),
          popEl('span', {
            style: 'color:#0f172a;',
            text: `${empalme.tipo || 'Fusión óptica'} (Pérdida típica: 0.10 dB)`,
          }),
          popEl('b', { style: 'color:#64748b;', text: 'Potencia Óptica:' }),
          popEl('span', {
            style: 'color:#15803d; font-weight:700; font-size:12px;',
            text:
              potencia != null
                ? `${Number(potencia) > 0 ? '+' : ''}${Number(potencia).toFixed(2)} dBm (${senal})`
                : '— dBm (Sin luz)',
          }),
          popEl('b', { style: 'color:#64748b;', text: 'Origen de la Señal:' }),
          popEl('span', { style: 'color:#0f172a;', text: origen })
        ),
        popEl(
          'div',
          { style: 'margin-top:4px;' },
          popEl('b', {
            style: 'color:#64748b; font-size:10px; text-transform:uppercase;',
            text: 'Ruta de Trazabilidad Óptica:',
          }),
          popEl(
            'div',
            {
              style:
                'background:#f8fafc; border:1px solid #cbd5e1; border-radius:4px; padding:8px 10px; margin-top:4px; max-height:130px; overflow-y:auto;',
            },
            ...nodosRuta
          )
        ),
        popEl(
          'div',
          {
            style:
              'display:flex; justify-content:space-between; align-items:center; margin-top:10px; padding-top:10px; border-top:1px solid #e2e8f0;',
          },
          popEl('button', {
            type: 'button',
            attrs: { 'data-cut-fusion': '' },
            class: 'pop-paper-btn',
            style:
              'background:#fee2e2; color:#b91c1c; border-color:#ef4444; font-weight:700; padding:6px 12px; cursor:pointer;',
            text: '✂ CORTAR FUSIÓN',
          }),
          popEl('button', {
            type: 'button',
            attrs: { 'data-close-fusion': '' },
            class: 'pop-paper-btn',
            style: 'background:#f1f5f9; color:#0f172a; padding:6px 14px; cursor:pointer;',
            text: 'Cerrar',
          })
        )
      )
    )
    shell.appendChild(dialog)
    dialog.querySelectorAll<HTMLButtonElement>('[data-close-fusion]').forEach((btn) => {
      btn.onclick = () => dialog.remove()
    })
    const cutBtn = dialog.querySelector<HTMLButtonElement>('[data-cut-fusion]')
    if (cutBtn) {
      cutBtn.onclick = async () => {
        dialog.remove()
        await cortarConexionPorClave(connKey, empalme.id)
      }
    }
  }

  async function cortarConexionPorClave(key: string, empId?: number | string | null): Promise<void> {
    if (!state.current || !state.current.id) return
    let id: number | string | null | undefined = empId
    if (!id && key && key.startsWith('emp_')) {
      const parts = key.replace('emp_', '').split('_')
      if (parts.length === 1 && !Number.isNaN(Number(parts[0]))) id = Number(parts[0])
    }
    if (!id) {
      hooks.mostrarAviso('No se pudo identificar el empalme para cortar.', 'error')
      return
    }
    if (
      !(await hooks.confirmarAccion('¿Desea cortar esta conexión / fusión?', {
        title: 'Cortar conexión',
        confirmLabel: 'Cortar',
        danger: true,
      }))
    ) {
      return
    }
    const empalmePrev = (state.nodeData?.empalmes || []).find((e) => Number(e.id) === Number(id))
    let payloadPrev: Record<string, unknown> | null = null
    if (empalmePrev) {
      if (empalmePrev.fibra_a_id && empalmePrev.puerto_id) {
        payloadPrev = { fibra_a_id: empalmePrev.fibra_a_id, puerto_id: empalmePrev.puerto_id, tipo: 'fusion' }
      } else if (empalmePrev.fibra_a_id && empalmePrev.fibra_b_id) {
        payloadPrev = { fibra_a_id: empalmePrev.fibra_a_id, fibra_b_id: empalmePrev.fibra_b_id, tipo: 'fusion' }
      } else if (empalmePrev.puerto_origen_id && empalmePrev.puerto_id) {
        payloadPrev = {
          puerto_origen_id: empalmePrev.puerto_origen_id,
          puerto_id: empalmePrev.puerto_id,
          tipo: 'jumper',
        }
      }
    }
    try {
      const response = await fetch(apiUrl(`/api/elementos/${state.current.id}/empalmes/${id}`), {
        method: 'DELETE',
      })
      const data = (await response.json().catch(() => ({}))) as { detail?: string }
      if (!response.ok) throw new Error(data.detail || 'No se pudo cortar el empalme.')
      if (payloadPrev) {
        hooks.pushUndo({ type: 'borrar_conexion', empalmeId: id, payload: payloadPrev })
      }
      if (state.connectionWaypoints[key]) {
        delete state.connectionWaypoints[key]
        hooks.guardarEstadoCaja()
      }
      hooks.mostrarAviso('Conexión / fusión cortada con éxito.', 'success')
      await hooks.cargarNodo()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      hooks.mostrarAviso(msg, 'error')
    }
  }

  async function crearConexionCaja(p1: ConnectionEndpoint, p2: ConnectionEndpoint): Promise<void> {
    if (!state.current || !state.current.id) return
    let payload: Record<string, unknown> | null = null
    if (p1.fibraId && p2.portId) {
      payload = { fibra_a_id: p1.fibraId, puerto_id: p2.portId, tipo: 'fusion' }
    } else if (p2.fibraId && p1.portId) {
      payload = { fibra_a_id: p2.fibraId, puerto_id: p1.portId, tipo: 'fusion' }
    } else if (p1.fibraId && p2.fibraId) {
      if (p1.fibraId === p2.fibraId) {
        hooks.mostrarAviso('No se puede conectar un hilo consigo mismo.', 'warning')
        return
      }
      payload = { fibra_a_id: p1.fibraId, fibra_b_id: p2.fibraId, tipo: 'fusion' }
    } else if (p1.portId && p2.portId) {
      if (p1.portId === p2.portId) {
        hooks.mostrarAviso('No se puede conectar un puerto consigo mismo.', 'warning')
        return
      }
      payload = { puerto_origen_id: p1.portId, puerto_id: p2.portId, tipo: 'jumper' }
    } else {
      hooks.mostrarAviso('Puntos de conexión incompatibles.', 'warning')
      return
    }
    try {
      const response = await fetch(apiUrl(`/api/elementos/${state.current.id}/empalmes`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await response.json().catch(() => ({}))) as { id?: number | string; detail?: string }
      if (!response.ok) throw new Error(data.detail || 'No se pudo crear la conexión.')
      hooks.pushUndo({ type: 'crear_conexion', empalmeId: data.id, payload })
      hooks.mostrarAviso('Conexión / fusión realizada con éxito.', 'success')
      await hooks.cargarNodo()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      hooks.mostrarAviso(msg, 'error')
    }
  }

  async function manejarPuntoConexion(point: HTMLElement): Promise<void> {
    if (!point) return
    const type = point.dataset.portType
    const fibraId = point.dataset.fibraId ? Number(point.dataset.fibraId) : null
    const portId = point.dataset.portId ? Number(point.dataset.portId) : null
    if (state.activeTool === 'cortar' || state.activeTool === 'delete') {
      const empalmes = state.nodeData?.empalmes || []
      const emp = empalmes.find(
        (e) =>
          (fibraId != null && (Number(e.fibra_a_id) === fibraId || Number(e.fibra_b_id) === fibraId)) ||
          (portId != null &&
            (Number(e.puerto_id) === portId ||
              Number(e.puerto_origen_id) === portId ||
              Number(e.fibra_a_id) === -portId))
      )
      if (emp) await cortarConexionPorClave(`emp_${String(emp.id ?? '')}`, emp.id)
      else hooks.mostrarAviso('Este punto no tiene ninguna conexión para cortar.', 'info')
      return
    }
    if (!state.connectionSelection) {
      point.classList.add('is-selected')
      state.connectionSelection = { element: point, type, fibraId, portId }
      const label = fibraId ? `Hilo #${fibraId}` : `Puerto #${String(portId ?? '')}`
      hooks.mostrarAviso(
        `Seleccionado ${label}. Haga clic en el segundo extremo para completar la fusión o conexión.`,
        'info'
      )
      return
    }
    if (state.connectionSelection.element === point) {
      point.classList.remove('is-selected')
      state.connectionSelection = null
      hooks.mostrarAviso('Selección de conexión cancelada.', 'info')
      return
    }
    const p1 = state.connectionSelection
    const p2: ConnectionEndpoint = { element: point, type, fibraId, portId }
    p1.element.classList.remove('is-selected')
    state.connectionSelection = null
    await crearConexionCaja(p1, p2)
  }

  function trazarRutaOptica(
    targetEl: Element | null,
    dir: 'left' | 'right' | 'L' | 'R',
    explicitFid: number | null = null,
    explicitPid: number | null = null
  ): TorchTraceState | null {
    if (!state.nodeData) return null
    if (!targetEl && !explicitFid && !explicitPid) return null

    const hilos = state.nodeData.hilos || []
    const puertos = state.nodeData.puertos || []
    const cables = state.nodeData.cables || []
    const dispositivos = state.nodeData.dispositivos || []
    const empalmes = state.nodeData.empalmes || []

    const hiloMap = new Map(hilos.map((h) => [Number(h.fibra_id || h.id), h]))
    const puertoMap = new Map(puertos.map((p) => [Number(p.id), p]))
    const cableMap = new Map(cables.map((c) => [Number(c.id), c]))
    const devMap = new Map(dispositivos.map((d) => [Number(d.id), d]))

    let startFid = explicitFid ? Number(explicitFid) : null
    let startPid = explicitPid ? Number(explicitPid) : null
    let startConnKey: string | null = null

    if (targetEl) {
      const pathEl =
        targetEl.closest('path[data-conn-key]') ||
        (targetEl.getAttribute('data-conn-key') ? targetEl : null)
      if (pathEl) startConnKey = pathEl.getAttribute('data-conn-key')

      if (!startFid && !startPid && !startConnKey) {
        const hWrap = targetEl.closest<HTMLElement>('.conn-handle-wrap')
        if (hWrap?.dataset.key) startConnKey = hWrap.dataset.key
      }

      if (!startFid && !startPid) {
        const portEl = (
          targetEl.matches('[data-port-type]')
            ? targetEl
            : targetEl.querySelector('[data-port-type]') ||
              targetEl.closest('[data-port-type]') ||
              targetEl.parentElement?.querySelector('[data-port-type]')
        ) as HTMLElement | null
        if (portEl?.dataset) {
          if (portEl.dataset.portType === 'cable' && portEl.dataset.fibraId) {
            startFid = Number(portEl.dataset.fibraId)
          } else if (portEl.dataset.portType === 'device' && portEl.dataset.portId) {
            startPid = Number(portEl.dataset.portId)
          }
        }
      }

      if (!startFid && !startPid) {
        const row = targetEl.closest('.pop-paper-cable-row, .pop-paper-row')
        if (row) {
          const pCable = row.querySelector<HTMLElement>('[data-port-type="cable"]')
          if (pCable?.dataset.fibraId) startFid = Number(pCable.dataset.fibraId)
          const pDev = row.querySelector<HTMLElement>('[data-port-type="device"]')
          if (pDev?.dataset.portId) startPid = Number(pDev.dataset.portId)
        }
      }
    }

    if (!startFid && !startPid && !startConnKey) return null

    const cableIds = new Set<number>()
    const connKeys = new Set<string>()
    const litFibers = new Set<number>()
    const litPorts = new Set<number>()
    const steps: string[] = []
    let color = '#22c55e'
    let potencia: number | string | null = null
    let originLabel = ''

    const visitedFids = new Set<number>()
    const visitedPids = new Set<number>()
    const queue: Array<{ kind: 'fiber' | 'port'; id: number; dir: 'left' | 'right'; isStart?: boolean }> = []
    const isLeft = dir === 'left' || dir === 'L'

    if (startConnKey) {
      connKeys.add(startConnKey)
      const empId = startConnKey.startsWith('emp_') ? Number(startConnKey.replace('emp_', '')) : null
      const emp = empalmes.find((e) => Number(e.id) === empId || `emp_${String(e.id ?? '')}` === startConnKey)
      if (emp) {
        const fA = Number(emp.fibra_a_id || 0)
        const fB = Number(emp.fibra_b_id || 0)
        const pO = getPuertoOrigenId(emp)
        const pD = getPuertoDestinoId(emp)
        if (fA > 0) litFibers.add(fA)
        if (fB > 0) litFibers.add(fB)
        if (pD) litPorts.add(pD)
        if (pO) litPorts.add(pO)
        originLabel =
          (emp.tipo === 'jumper' ? 'Jumper óptico' : 'Fusión óptica') +
          (isLeft ? ' (hacia origen)' : ' (hacia clientes)')
        if (isLeft) {
          if (fA > 0) {
            visitedFids.add(fA)
            queue.push({ kind: 'fiber', id: fA, dir: 'left' })
          } else if (pO) {
            visitedPids.add(pO)
            queue.push({ kind: 'port', id: pO, dir: 'left' })
          }
        } else if (fB > 0) {
          visitedFids.add(fB)
          queue.push({ kind: 'fiber', id: fB, dir: 'right' })
        } else if (pD) {
          visitedPids.add(pD)
          queue.push({ kind: 'port', id: pD, dir: 'right' })
        }
      }
    }

    if (startFid && !visitedFids.has(startFid)) {
      litFibers.add(startFid)
      visitedFids.add(startFid)
      queue.push({ kind: 'fiber', id: startFid, isStart: true, dir: isLeft ? 'left' : 'right' })
    }
    if (startPid && !visitedPids.has(startPid)) {
      litPorts.add(startPid)
      visitedPids.add(startPid)
      queue.push({ kind: 'port', id: startPid, isStart: true, dir: isLeft ? 'left' : 'right' })
    }

    while (queue.length > 0) {
      const cur = queue.shift()
      if (!cur) break
      if (cur.kind === 'fiber') {
        litFibers.add(cur.id)
        const h = hiloMap.get(cur.id)
        if (!h) continue
        const cId = Number(
          h.cable_id || (typeof h.cable === 'object' && h.cable ? h.cable.id : 0)
        )
        if (cId) cableIds.add(cId)
        if (h.trazabilidad && Array.isArray(h.trazabilidad.cable_ids)) {
          h.trazabilidad.cable_ids.forEach((cid) => {
            if (Number(cid)) cableIds.add(Number(cid))
          })
        }
        const c = cableMap.get(cId)
        const cNom = c?.nombre || (typeof h.cable === 'string' ? h.cable : `Cable #${cId}`)
        if (h.potencia_dbm != null && potencia == null) potencia = h.potencia_dbm
        if (h.color_hex) color = h.color_hex
        const hNum = h.hilo_global_no || h.fibra_id || cur.id
        const stepDesc = `${cNom} · Hilo ${String(hNum)}${h.color ? ` (${h.color})` : ''}`
        if (!originLabel) originLabel = stepDesc
        steps.push(stepDesc)

        const hLado = String(h.lado || c?.lado || 'entrada').toLowerCase()
        const isEntrada = hLado !== 'salida'

        if (cur.dir === 'left') {
          if (cur.isStart && isEntrada) {
            steps.push(`${cNom} · Hilo ${String(hNum)} ➔ Hacia Armario HUB (Origen)`)
          } else {
            empalmes.forEach((emp) => {
              const k = getEmpalmeKey(emp)
              const fA = Number(emp.fibra_a_id || 0) > 0 ? Number(emp.fibra_a_id) : null
              const fB = Number(emp.fibra_b_id || 0) > 0 ? Number(emp.fibra_b_id) : null
              const pOrig = getPuertoOrigenId(emp)
              const pDest = getPuertoDestinoId(emp)
              if (fB === cur.id) {
                connKeys.add(k)
                if (fA && !visitedFids.has(fA)) {
                  visitedFids.add(fA)
                  queue.push({ kind: 'fiber', id: fA, dir: 'left' })
                } else if (pOrig && !visitedPids.has(pOrig)) {
                  visitedPids.add(pOrig)
                  queue.push({ kind: 'port', id: pOrig, dir: 'left' })
                }
              } else if (fA === cur.id && !isEntrada) {
                connKeys.add(k)
                if (fB && !visitedFids.has(fB)) {
                  visitedFids.add(fB)
                  queue.push({ kind: 'fiber', id: fB, dir: 'left' })
                } else if (pDest && !visitedPids.has(pDest)) {
                  visitedPids.add(pDest)
                  queue.push({ kind: 'port', id: pDest, dir: 'left' })
                }
              }
            })
          }
        } else if (cur.isStart && !isEntrada) {
          steps.push(`${cNom} · Hilo ${String(hNum)} ➔ Hacia Clientes (Distribución)`)
        } else {
          empalmes.forEach((emp) => {
            const k = getEmpalmeKey(emp)
            const fA = Number(emp.fibra_a_id || 0) > 0 ? Number(emp.fibra_a_id) : null
            const fB = Number(emp.fibra_b_id || 0) > 0 ? Number(emp.fibra_b_id) : null
            const pOrig = getPuertoOrigenId(emp)
            const pDest = getPuertoDestinoId(emp)
            if (fA === cur.id) {
              connKeys.add(k)
              if (pDest && !visitedPids.has(pDest)) {
                visitedPids.add(pDest)
                queue.push({ kind: 'port', id: pDest, dir: 'right' })
              } else if (fB && !visitedFids.has(fB)) {
                visitedFids.add(fB)
                queue.push({ kind: 'fiber', id: fB, dir: 'right' })
              }
            } else if (fB === cur.id && isEntrada) {
              connKeys.add(k)
              if (pOrig && !visitedPids.has(pOrig)) {
                visitedPids.add(pOrig)
                queue.push({ kind: 'port', id: pOrig, dir: 'right' })
              } else if (fA && !visitedFids.has(fA)) {
                visitedFids.add(fA)
                queue.push({ kind: 'fiber', id: fA, dir: 'right' })
              }
            }
          })
        }
      } else {
        litPorts.add(cur.id)
        const p = puertoMap.get(cur.id)
        if (!p) continue
        if (p.trazabilidad && Array.isArray(p.trazabilidad.cable_ids)) {
          p.trazabilidad.cable_ids.forEach((cid) => {
            if (Number(cid)) cableIds.add(Number(cid))
          })
        }
        const d = devMap.get(Number(p.dispositivo_id))
        const dNom = d ? d.serie || d.nombre || d.tipo_nombre || `Equipo #${String(d.id ?? '')}` : 'Equipo'
        const pEtq = p.etiqueta || `${p.direccion || ''}-${String(p.puerto_no ?? '')}`
        const stepDesc = `${dNom} · Puerto ${pEtq}`
        if (!originLabel) originLabel = stepDesc
        steps.push(stepDesc)
        if (p.potencia_dbm != null && potencia == null) potencia = p.potencia_dbm

        const pDir = String(p.direccion || '').toUpperCase()
        const dTipo = String(d ? d.tipo || d.tipo_nombre : '').toLowerCase()
        const esDivisor = dTipo.includes('splitter') || dTipo.includes('1x') || dTipo.includes('2x')

        if (cur.dir === 'left') {
          if (esDivisor && pDir === 'OUT') {
            const inP = puertos.find(
              (inp) =>
                inp.dispositivo_id === p.dispositivo_id &&
                String(inp.direccion || '').toUpperCase() === 'IN'
            )
            if (inP && inP.id != null) {
              const inId = Number(inP.id)
              litPorts.add(inId)
              if (!visitedPids.has(inId)) {
                visitedPids.add(inId)
                queue.push({ kind: 'port', id: inId, dir: 'left' })
              }
            }
          } else {
            empalmes.forEach((emp) => {
              const k = getEmpalmeKey(emp)
              const fA = Number(emp.fibra_a_id || 0) > 0 ? Number(emp.fibra_a_id) : null
              const fB = Number(emp.fibra_b_id || 0) > 0 ? Number(emp.fibra_b_id) : null
              const pOrig = getPuertoOrigenId(emp)
              const pDest = getPuertoDestinoId(emp)
              if (pDest === cur.id) {
                connKeys.add(k)
                if (fA && !visitedFids.has(fA)) {
                  visitedFids.add(fA)
                  queue.push({ kind: 'fiber', id: fA, dir: 'left' })
                } else if (pOrig && !visitedPids.has(pOrig)) {
                  visitedPids.add(pOrig)
                  queue.push({ kind: 'port', id: pOrig, dir: 'left' })
                }
              } else if (pOrig === cur.id) {
                connKeys.add(k)
                if (fB && !visitedFids.has(fB)) {
                  visitedFids.add(fB)
                  queue.push({ kind: 'fiber', id: fB, dir: 'left' })
                } else if (pDest && !visitedPids.has(pDest)) {
                  visitedPids.add(pDest)
                  queue.push({ kind: 'port', id: pDest, dir: 'left' })
                }
              }
            })
          }
        } else if (esDivisor && pDir === 'IN') {
          puertos.forEach((outP) => {
            if (
              outP.dispositivo_id === p.dispositivo_id &&
              String(outP.direccion || '').toUpperCase() === 'OUT' &&
              outP.id != null
            ) {
              const outId = Number(outP.id)
              litPorts.add(outId)
              if (!visitedPids.has(outId)) {
                visitedPids.add(outId)
                queue.push({ kind: 'port', id: outId, dir: 'right' })
              }
            }
          })
        } else {
          empalmes.forEach((emp) => {
            const k = getEmpalmeKey(emp)
            const fA = Number(emp.fibra_a_id || 0) > 0 ? Number(emp.fibra_a_id) : null
            const fB = Number(emp.fibra_b_id || 0) > 0 ? Number(emp.fibra_b_id) : null
            const pOrig = getPuertoOrigenId(emp)
            const pDest = getPuertoDestinoId(emp)
            if (pOrig === cur.id) {
              connKeys.add(k)
              if (pDest && !visitedPids.has(pDest)) {
                visitedPids.add(pDest)
                queue.push({ kind: 'port', id: pDest, dir: 'right' })
              } else if (fB && !visitedFids.has(fB)) {
                visitedFids.add(fB)
                queue.push({ kind: 'fiber', id: fB, dir: 'right' })
              }
            } else if (pDest === cur.id) {
              connKeys.add(k)
              if (pOrig && !visitedPids.has(pOrig)) {
                visitedPids.add(pOrig)
                queue.push({ kind: 'port', id: pOrig, dir: 'right' })
              } else if (fA && !visitedFids.has(fA)) {
                visitedFids.add(fA)
                queue.push({ kind: 'fiber', id: fA, dir: 'right' })
              }
            }
          })
        }
      }
    }

    const hIni = startFid ? hiloMap.get(Number(startFid)) : undefined
    const cableIni = hIni
      ? Number(hIni.cable_id || (typeof hIni.cable === 'object' && hIni.cable ? hIni.cable.id : 0))
      : null
    const hiloNumIni = hIni ? numeroHiloEnCable(hIni, hilos) : null
    if (hIni) {
      const tia = EIA598_BUFFERS[((hiloNumIni || 1) - 1) % 12]
      color = hIni.color_hex || tia?.hex || color
    }
    const startEmpId =
      startConnKey && startConnKey.startsWith('emp_') ? Number(startConnKey.replace('emp_', '')) : null

    return {
      direccion: dir,
      origen: originLabel || (startConnKey ? 'Fusión óptica' : 'Hilo óptico'),
      color,
      potencia,
      cableIds: Array.from(cableIds),
      connKeys,
      litFibers: Array.from(litFibers),
      litPorts: Array.from(litPorts),
      items: steps,
      fibraId: startFid ? Number(startFid) : null,
      puertoId: startPid ? Number(startPid) : null,
      empalmeId: startEmpId != null && Number.isFinite(startEmpId) && startEmpId > 0 ? startEmpId : null,
      cableId: cableIni,
      hiloNum: hiloNumIni,
      fuente: 'caja',
    }
  }

  function consultarContinuidadExterna(trace: TorchTraceState | null | undefined): void {
    if (!trace) return
    const emp = trace.empalmeId
    if (!trace.fibraId && !trace.puertoId && !emp) return
    const seq = ++state.currentTorchSeq
    const q = new URLSearchParams({ direccion: trace.direccion === 'L' ? 'left' : String(trace.direccion || 'right') })
    if (emp) q.set('empalme_id', String(emp))
    else if (trace.fibraId) q.set('fibra_id', String(trace.fibraId))
    else if (trace.puertoId) q.set('puerto_id', String(trace.puertoId))

    fetch(apiUrl(`/api/traza-luz?${q.toString()}`))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TrazaLuzApiResponse | null) => {
        if (!data || seq !== state.currentTorchSeq) return
        const luzGlobal = getLuzGlobal()
        const stActual = luzGlobal?.getEstado?.()
        if (!stActual || !stActual.activa) return

        trace.litFibers = data.fibras_ids || []
        trace.litPorts = data.puertos_ids || []
        trace.connKeys = new Set((data.empalmes_ids || []).map((id) => `emp_${String(id)}`))
        trace.cableIds = data.cable_ids || []
        trace.nodosIds = data.nodos_ids || []
        trace.hilosIluminados = data.hilos_iluminados || []
        if (data.pasos?.length) trace.items = data.pasos
        if (!trace.fibraId && data.fibras_ids?.length) trace.fibraId = data.fibras_ids[0]
        if (trace.cableId == null && data.hilos_iluminados?.length) {
          const primerHilo = data.hilos_iluminados[0]
          trace.cableId = Number(primerHilo.cable_id ?? primerHilo.cableId ?? 0) || null
          trace.hiloNum = Number(primerHilo.hilo_num ?? primerHilo.hiloNum ?? 0) || null
        }
        if (data.inciertos?.length) {
          hooks.mostrarAviso(
            `Sentido incierto en ${data.inciertos.length} conexión(es): marca el cable como entrada/salida para fijar la dirección de la luz.`,
            'info'
          )
        }
        state.activeTorchKeys = trace.connKeys
        luzGlobal?.activar?.(trace)
        dibujarConexiones()
      })
      .catch(() => {
        // se mantiene la traza local
      })
  }

  function sincronizarLuzGlobal(): void {
    if (!state.nodeData) return
    const luz = getLuzGlobal()?.getEstado?.()
    if (!luz || !luz.activa) {
      state.lampOn = false
      state.torchDirection = null
      state.activeTorchKeys = new Set()
      state.activeTorchTrace = null
      if (state.modal) {
        state.modal.classList.remove('torchlock', 'torching-left', 'torching-right')
        state.modal.querySelectorAll('[data-action="lamp"]').forEach((b) => b.classList.remove('is-on'))
        state.modal
          .querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]')
          .forEach((b) => b.classList.remove('is-active'))
      }
      dibujarConexiones()
      return
    }

    const dirNorm: 'left' | 'right' = luz.direccion === 'left' || luz.direccion === 'L' ? 'left' : 'right'
    state.torchDirection = dirNorm
    state.lampOn = true

    const cableIdsLuz = new Set((luz.cableIds || []).map(Number).filter(Number.isFinite))
    const hilos = state.nodeData.hilos || []
    const empalmes = state.nodeData.empalmes || []

    state.activeTorchKeys = new Set(getConnKeysIterable(luz.connKeys))
    const litFibersSet = new Set((luz.litFibers || []).map(Number))
    const litPortsSet = new Set((luz.litPorts || []).map(Number))
    if (luz.fibraId) litFibersSet.add(Number(luz.fibraId))
    if (luz.puertoId) litPortsSet.add(Number(luz.puertoId))

    let hiloSeleccionado: PopHiloDto | null = null
    if (luz.fibraId && hilos.some((h) => Number(h.fibra_id || h.id) === Number(luz.fibraId))) {
      hiloSeleccionado = hilos.find((h) => Number(h.fibra_id || h.id) === Number(luz.fibraId)) || null
    }
    if (!hiloSeleccionado && litFibersSet.size > 0) {
      hiloSeleccionado = hilos.find((h) => litFibersSet.has(Number(h.fibra_id || h.id))) || null
    }
    if (!hiloSeleccionado && Array.isArray(luz.hilosIluminados) && luz.hilosIluminados.length) {
      for (const hi of luz.hilosIluminados) {
        const found = hilos.find(
          (h) =>
            Number(h.cable_id) === Number(hi.cableId ?? hi.cable_id) &&
            numeroHiloEnCable(h, hilos) === Number(hi.hiloNum ?? hi.hilo_num)
        )
        if (found) {
          hiloSeleccionado = found
          break
        }
      }
    }
    if (!hiloSeleccionado && luz.cableId && luz.hiloNum) {
      hiloSeleccionado =
        hilos.find(
          (h) =>
            Number(h.cable_id) === Number(luz.cableId) &&
            numeroHiloEnCable(h, hilos) === Number(luz.hiloNum)
        ) || null
    }
    if (!hiloSeleccionado) {
      const m = /\bhilo\s+(\d+)\b/i.exec(String(luz.origen || ''))
      if (m) {
        const n = Number(m[1])
        const cands = hilos.filter(
          (h) => cableIdsLuz.has(Number(h.cable_id)) && numeroHiloEnCable(h, hilos) === n
        )
        if (cands.length === 1) hiloSeleccionado = cands[0]
      }
    }

    const todosHilosCoincidentes = new Set<PopHiloDto>()
    if (hiloSeleccionado) todosHilosCoincidentes.add(hiloSeleccionado)
    hilos.forEach((h) => {
      const fid = Number(h.fibra_id || h.id)
      if (litFibersSet.has(fid)) todosHilosCoincidentes.add(h)
      if (Array.isArray(luz.hilosIluminados)) {
        if (
          luz.hilosIluminados.some(
            (hi) =>
              Number(hi.cableId ?? hi.cable_id) === Number(h.cable_id) &&
              Number(hi.hiloNum ?? hi.hilo_num) === numeroHiloEnCable(h, hilos)
          )
        ) {
          todosHilosCoincidentes.add(h)
        }
      }
    })

    todosHilosCoincidentes.forEach((h) => {
      const selFid = Number(h.fibra_id || h.id)
      litFibersSet.add(selFid)
      const localTrace = trazarRutaOptica(null, dirNorm, selFid)
      if (localTrace) {
        (localTrace.litFibers || []).forEach((f) => litFibersSet.add(Number(f)))
        ;(localTrace.litPorts || []).forEach((p) => litPortsSet.add(Number(p)))
        getConnKeysIterable(localTrace.connKeys).forEach((k) => state.activeTorchKeys.add(k))
      }
    })

    const luzConnKeys = getConnKeysIterable(luz.connKeys)
    empalmes.forEach((emp) => {
      const k = getEmpalmeKey(emp)
      const fA = Number(emp.fibra_a_id || 0) > 0 ? Number(emp.fibra_a_id) : null
      const fB = Number(emp.fibra_b_id || 0) > 0 ? Number(emp.fibra_b_id) : null
      const pOrig = getPuertoOrigenId(emp)
      const pDest = getPuertoDestinoId(emp)
      const aLit = (fA != null && litFibersSet.has(fA)) || (pOrig != null && litPortsSet.has(pOrig))
      const bLit = (fB != null && litFibersSet.has(fB)) || (pDest != null && litPortsSet.has(pDest))
      if (aLit || bLit || luzConnKeys.includes(k) || luzConnKeys.includes(`emp_${String(emp.id ?? '')}`)) {
        state.activeTorchKeys.add(k)
        if (fA) litFibersSet.add(fA)
        if (fB) litFibersSet.add(fB)
        if (pOrig) litPortsSet.add(pOrig)
        if (pDest) litPortsSet.add(pDest)
      }
    })

    state.activeTorchTrace = {
      direccion: dirNorm,
      litFibers: Array.from(litFibersSet),
      litPorts: Array.from(litPortsSet),
      connKeys: state.activeTorchKeys,
      cableIds: Array.from(
        new Set([...(luz.cableIds || []), ...(state.nodeData.cables || []).map((c) => Number(c.id))])
      ),
      nodosIds: luz.nodosIds || [],
      items: luz.items || [],
      origen:
        luz.origen ||
        (hiloSeleccionado
          ? `${typeof hiloSeleccionado.cable === 'string' ? hiloSeleccionado.cable : 'Cable'} · Hilo ${String(numeroHiloEnCable(hiloSeleccionado, hilos) ?? '')}`
          : 'Traza óptica'),
      potencia: luz.potencia,
    }

    if (state.modal) {
      state.modal.classList.add('torchlock')
      state.modal.classList.toggle('torching-left', dirNorm === 'left')
      state.modal.classList.toggle('torching-right', dirNorm === 'right')
      state.modal.querySelectorAll('[data-action="lamp"]').forEach((b) => b.classList.add('is-on'))
      state.modal
        .querySelectorAll<HTMLElement>('[data-tool="torch-left"], [data-tool="torch-right"]')
        .forEach((b) => {
          b.classList.toggle('is-active', b.dataset.tool === `torch-${dirNorm}`)
        })
    }

    dibujarConexiones()
  }

  function dibujarConexiones(): void {
    const world = state.modal?.querySelector<HTMLElement>('#pop-paper-world')
    const svg = world?.querySelector<SVGElement>('.pop-paper-connections')
    if (!world || !svg) return
    svg.replaceChildren()
    const worldRect = world.getBoundingClientRect()
    const scale = state.zoom || 1
    const punto = (element: Element): Pos2D => {
      const rect = element.getBoundingClientRect()
      return {
        x: (rect.left - worldRect.left + rect.width / 2) / scale,
        y: (rect.top - worldRect.top + rect.height / 2) / scale,
      }
    }

    const routesMap = getRoutesMap(svg)

    const materializarCodos = (key: string): void => {
      const r = routesMap[key]
      if (!r || !r.pts || r.pts.length < 3) return
      const lista = state.connectionWaypoints[key] || []
      const nueva: Waypoint[] = []
      r.pts.slice(1, -1).forEach((p, i) => {
        const previo = lista.find((w) => Math.abs(w.x - p.x) < 1 && Math.abs(w.y - p.y) < 1)
        nueva.push(
          previo
            ? { ...previo }
            : { x: p.x, y: p.y, o: Math.abs(p.y - r.pts[i + 2].y) < 0.5 ? 'h' : 'v', auto: true }
        )
      })
      if (nueva.length) state.connectionWaypoints[key] = nueva
    }

    const addCajaWaypointAt = (key: string, wx: number, wy: number): number => {
      const r = routesMap[key]
      if (!r) return -1
      materializarCodos(key)
      const pts = r.pts
      let best = -1
      let bd = 1e9
      let bp: Pos2D | null = null
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s]
        const b = pts[s + 1]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const L2 = dx * dx + dy * dy
        if (L2 < 0.25) continue
        const tt = Math.max(0, Math.min(1, ((wx - a.x) * dx + (wy - a.y) * dy) / L2))
        const px = a.x + tt * dx
        const py = a.y + tt * dy
        const d = Math.hypot(wx - px, wy - py)
        if (d < bd) {
          bd = d
          best = s
          bp = { x: px, y: py }
        }
      }
      if (best < 0 || !bp) return -1
      const a = pts[best]
      const b = pts[best + 1]
      const o: 'h' | 'v' = Math.abs(a.y - b.y) < 0.5 ? 'h' : 'v'
      const clamp = (v: number, p: number, q: number) =>
        Math.max(Math.min(p, q), Math.min(Math.max(p, q), v))
      const W: Waypoint =
        o === 'h'
          ? { x: clamp(Math.round(bp.x), Math.min(a.x, b.x), Math.max(a.x, b.x)), y: a.y, o }
          : { x: a.x, y: clamp(Math.round(bp.y), Math.min(a.y, b.y), Math.max(a.y, b.y)), o }
      let interior = state.connectionWaypoints[key]
      if (!interior || !interior.length) {
        interior = pts.slice(1, -1).map((p, k) => {
          const n = pts[k + 2]
          return { x: p.x, y: p.y, o: Math.abs(p.y - n.y) < 0.5 ? 'h' : 'v', auto: true }
        })
        state.connectionWaypoints[key] = interior
      }
      let cerca = -1
      let distancia = 10
      interior.forEach((w, i) => {
        const d = Math.hypot(w.x - wx, w.y - wy)
        if (d <= distancia) {
          distancia = d
          cerca = i
        }
      })
      if (cerca >= 0) {
        if (interior[cerca].auto) interior[cerca] = { ...interior[cerca], auto: false }
        return cerca
      }
      const indice = r.iv[best]
      interior.splice(indice, 0, W)
      return indice
    }

    const colorDeExtremo = (
      el: HTMLElement | null,
      fibraId: number | null,
      puertoId: number | null
    ): string | null => {
      if (!el && !fibraId && !puertoId) return null
      if (el?.dataset.color) return el.dataset.color
      const fId = Number(el?.dataset.fibraId || fibraId || 0)
      if (fId > 0 && state.nodeData?.hilos) {
        const hilo = state.nodeData.hilos.find((h) => Number(h.fibra_id || h.id) === fId)
        if (hilo) {
          if (hilo.color_hex) return hilo.color_hex
          if (hilo.color) {
            const found = EIA598_BUFFERS.find(
              (b) => b.name.toLowerCase() === String(hilo.color).toLowerCase()
            )
            if (found) return found.hex
          }
          const num = Number(hilo.global || hilo.hilo_no || hilo.hilo_global_no || 1)
          return EIA598_BUFFERS[(num - 1) % 12].hex
        }
      }
      const pId = Number(el?.dataset.portId || puertoId || 0)
      if (pId > 0 && state.nodeData?.puertos) {
        const puerto = state.nodeData.puertos.find((p) => Number(p.id) === pId)
        if (puerto) {
          const dev = (state.nodeData.dispositivos || []).find(
            (d) => Number(d.id) === Number(puerto.dispositivo_id)
          )
          const tipo = String(dev?.tipo || dev?.tipo_nombre || '').toLowerCase()
          if (tipo === 'splitter') {
            if (String(puerto.direccion || '').toUpperCase() === 'IN') return '#475569'
            const num = Number(
              puerto.puerto_no || String(puerto.etiqueta || '').replace(/\D+/g, '') || 1
            )
            return EIA598_BUFFERS[(num - 1) % 12].hex
          }
        }
      }
      if (el) {
        const row = el.closest('.pop-paper-cable-row')
        const swatch = row?.querySelector<HTMLElement>('.pop-paper-cable-color')
        if (swatch?.style.background) return swatch.style.background
      }
      return null
    }

    const getPortSide = (el: Element | null): 'left' | 'right' => {
      if (!el) return 'right'
      if (el.classList.contains('left')) return 'left'
      if (el.classList.contains('right')) return 'right'
      const card = el.closest('.pop-paper-cable, .pop-paper-device')
      if (card) {
        const cRect = card.getBoundingClientRect()
        const pRect = el.getBoundingClientRect()
        return pRect.left + pRect.width / 2 < cRect.left + cRect.width / 2 ? 'left' : 'right'
      }
      return 'right'
    }

    const luzGlobal = getLuzGlobal()?.getEstado?.()
    const luzGlobalActiva = Boolean(luzGlobal && luzGlobal.activa)
    const globalCableIds = new Set((luzGlobalActiva ? luzGlobal?.cableIds || [] : []).map(Number))
    const torchActiva =
      state.lampOn ||
      state.activeTorchKeys.size > 0 ||
      (luzGlobalActiva && (globalCableIds.size > 0 || Boolean(luzGlobal?.litFibers?.length)))
    state.modal?.classList.toggle('torchlock', torchActiva)

    const allLitFibers = new Set<number>()
    const allLitPorts = new Set<number>()
    if (state.activeTorchTrace) {
      state.activeTorchTrace.litFibers?.forEach((f) => allLitFibers.add(Number(f)))
      state.activeTorchTrace.litPorts?.forEach((p) => allLitPorts.add(Number(p)))
      if (state.activeTorchTrace.fibraId) allLitFibers.add(Number(state.activeTorchTrace.fibraId))
    }
    if (luzGlobal?.fibraId) allLitFibers.add(Number(luzGlobal.fibraId))
    luzGlobal?.litFibers?.forEach((f) => allLitFibers.add(Number(f)))
    luzGlobal?.litPorts?.forEach((p) => allLitPorts.add(Number(p)))

    if (torchActiva) {
      (state.nodeData?.empalmes || []).forEach((emp) => {
        const k = getEmpalmeKey(emp)
        if (state.activeTorchKeys.has(k)) {
          if (Number(emp.fibra_a_id || 0) > 0) allLitFibers.add(Number(emp.fibra_a_id))
          if (Number(emp.fibra_b_id || 0) > 0) allLitFibers.add(Number(emp.fibra_b_id))
          if (emp.puerto_id) allLitPorts.add(Number(emp.puerto_id))
          const pOrig = getPuertoOrigenId(emp)
          if (pOrig) allLitPorts.add(pOrig)
        }
      })
    }

    const crearLinea = (
      a: HTMLElement,
      b: HTMLElement,
      activa: boolean,
      key: string,
      empalme: PopEmpalmeDto
    ): void => {
      const p1 = punto(a)
      const p2 = punto(b)
      const wps = state.connectionWaypoints[key]
      let chain: Pos2D[]
      if (wps && wps.length) {
        const r = expandCajaRoute(p1, wps, p2)
        routesMap[key] = r
        chain = r.pts
      } else {
        const s1 = getPortSide(a)
        const s2 = getPortSide(b)
        const stub = 30
        const hash = Math.abs(String(key).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0))
        const shift = (hash % 4) * 7

        if (s1 === 'right' && s2 === 'right') {
          const X = Math.max(p1.x, p2.x) + (125 + (hash % 5) * 10)
          chain = [p1, { x: X, y: p1.y }, { x: X, y: p2.y }, p2]
        } else if (s1 === 'left' && s2 === 'left') {
          const X = Math.min(p1.x, p2.x) - (125 + (hash % 5) * 10)
          chain = [p1, { x: X, y: p1.y }, { x: X, y: p2.y }, p2]
        } else if (s1 === 'right' && s2 === 'left') {
          if (p1.x < p2.x) {
            const mx = Math.round((p1.x + p2.x) / 2)
            chain = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2]
          } else {
            const e1x = p1.x + stub + shift
            const e2x = p2.x - stub - shift
            const ym = Math.round((p1.y + p2.y) / 2)
            chain = [p1, { x: e1x, y: p1.y }, { x: e1x, y: ym }, { x: e2x, y: ym }, { x: e2x, y: p2.y }, p2]
          }
        } else if (s1 === 'left' && s2 === 'right') {
          if (p1.x > p2.x) {
            const mx = Math.round((p1.x + p2.x) / 2)
            chain = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2]
          } else {
            const e1x = p1.x - stub - shift
            const e2x = p2.x + stub + shift
            const ym = Math.round((p1.y + p2.y) / 2)
            chain = [p1, { x: e1x, y: p1.y }, { x: e1x, y: ym }, { x: e2x, y: ym }, { x: e2x, y: p2.y }, p2]
          }
        } else {
          const mx = Math.round((p1.x + p2.x) / 2)
          chain = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2]
        }
        routesMap[key] = { pts: chain, iv: chain.slice(1).map((_, s) => s) }
      }

      const fullD = puntosAD(chain)
      const pOrigId = getPuertoOrigenId(empalme)
      const fIdA = Number(empalme.fibra_a_id || 0) > 0 ? Number(empalme.fibra_a_id) : null
      const fIdB = Number(empalme.fibra_b_id || 0) > 0 ? Number(empalme.fibra_b_id) : null
      const pIdB = empalme.puerto_id ? Number(empalme.puerto_id) : null

      const colorA = colorDeExtremo(a, fIdA, pOrigId) || '#64748b'
      const colorB = colorDeExtremo(b, fIdB, pIdB) || '#64748b'

      const fDataA = fIdA ? (state.nodeData?.hilos || []).find((h) => Number(h.fibra_id) === fIdA) : undefined
      const pDataA = pOrigId ? (state.nodeData?.puertos || []).find((p) => Number(p.id) === pOrigId) : undefined
      const pDataB = pIdB ? (state.nodeData?.puertos || []).find((p) => Number(p.id) === pIdB) : undefined
      const potVal = pDataB?.potencia_dbm ?? pDataA?.potencia_dbm ?? fDataA?.potencia_dbm ?? null
      const orig = pDataB?.origen || pDataA?.origen || fDataA?.origen || ''
      const senal = fDataA?.senal || pDataA?.senal || pDataB?.senal || 'PON'

      const tooltipText =
        potVal != null
          ? `Fusión activa · Potencia: ${Number(potVal) > 0 ? '+' : ''}${Number(potVal).toFixed(2)} dBm (${senal})${orig ? ` · Origen: ${orig}` : ''}\n(Clic derecho para ver trazabilidad o cortar)`
          : 'Fusión / Conexión óptica\n(Clic derecho para ver trazabilidad o cortar)'

      const hit = document.createElementNS(SVG_NS, 'path')
      hit.setAttribute('d', fullD)
      hit.setAttribute('fill', 'none')
      hit.setAttribute('class', 'conn-hit')
      hit.setAttribute('data-conn-key', key)
      const tNodeHit = document.createElementNS(SVG_NS, 'title')
      tNodeHit.textContent = tooltipText
      hit.appendChild(tNodeHit)
      svg.appendChild(hit)

      const mismoColor = colorA.toLowerCase() === colorB.toLowerCase()
      const isPulse =
        state.activeTorchKeys.has(key) ||
        (torchActiva &&
          ((fIdA != null && allLitFibers.has(fIdA)) ||
            (pOrigId != null && allLitPorts.has(pOrigId)) ||
            (fIdB != null && allLitFibers.has(fIdB)) ||
            (pIdB != null && allLitPorts.has(pIdB)))) ||
        (state.commOn && activa)

      const crearTramoVisible = (dStr: string, col: string, claseExtra: string): SVGPathElement => {
        const p = document.createElementNS(SVG_NS, 'path')
        p.setAttribute('d', dStr)
        p.setAttribute('fill', 'none')
        p.setAttribute('stroke', col)
        p.style.stroke = col
        p.style.strokeWidth = isPulse ? '3.5px' : '2.2px'
        if (!isPulse) p.style.strokeDasharray = '5 3.5'
        p.style.strokeLinecap = 'round'
        p.style.strokeLinejoin = 'round'
        p.setAttribute('data-conn-key', key)
        p.setAttribute('vector-effect', 'non-scaling-stroke')
        claseExtra.split(' ').filter(Boolean).forEach((c) => p.classList.add(c))
        if (activa) p.classList.add('is-lit')
        if (isPulse) p.classList.add('is-pulse')
        const tNode = document.createElementNS(SVG_NS, 'title')
        tNode.textContent = tooltipText
        p.appendChild(tNode)
        return p
      }

      const colLuzA = isPulse ? '#f59e0b' : colorA
      const colLuzB = isPulse ? '#f59e0b' : colorB
      const { chain1, chain2 } = partirCadenaEnMitad(chain)
      if (mismoColor || isPulse) {
        svg.appendChild(crearTramoVisible(fullD, colLuzA, 'conn-line-single'))
      } else {
        svg.appendChild(crearTramoVisible(puntosAD(chain1), colLuzA, 'conn-line-halfA'))
        svg.appendChild(crearTramoVisible(puntosAD(chain2), colLuzB, 'conn-line-halfB'))
      }

      const midPt = chain1[chain1.length - 1] || { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }
      const gFus = document.createElementNS(SVG_NS, 'g')
      gFus.setAttribute('class', 'oz-v6-fus-badge')
      gFus.setAttribute('data-conn-key', key)
      gFus.setAttribute('data-oz-tip', `FUS · ${tooltipText.replace(/\n/g, ' · ')}`)
      const rectFus = document.createElementNS(SVG_NS, 'rect')
      rectFus.setAttribute('x', String(midPt.x - 14))
      rectFus.setAttribute('y', String(midPt.y - 5.5))
      rectFus.setAttribute('width', '28')
      rectFus.setAttribute('height', '11')
      rectFus.setAttribute('rx', '5.5')
      rectFus.setAttribute('fill', '#ffffff')
      rectFus.setAttribute('stroke', isPulse ? '#f59e0b' : '#475569')
      rectFus.setAttribute('stroke-width', '1.2')
      const txtFus = document.createElementNS(SVG_NS, 'text')
      txtFus.setAttribute('x', String(midPt.x))
      txtFus.setAttribute('y', String(midPt.y + 2.8))
      txtFus.setAttribute('text-anchor', 'middle')
      txtFus.setAttribute('font-size', '7.5')
      txtFus.setAttribute('font-weight', '800')
      txtFus.setAttribute('fill', '#1d1d1f')
      txtFus.textContent = 'FUS'
      gFus.appendChild(rectFus)
      gFus.appendChild(txtFus)
      svg.appendChild(gFus)
    }

    if (!listenersBoundSvgs.has(svg)) {
      listenersBoundSvgs.add(svg)
      svg.addEventListener('contextmenu', async (e) => {
        const target = e.target as Element | null
        const handleWrap = target?.closest<HTMLElement>('.conn-handle-wrap')
        if (handleWrap) {
          e.preventDefault()
          e.stopPropagation()
          const k = handleWrap.dataset.key || ''
          const idx = Number(handleWrap.dataset.idx)
          if (state.connectionWaypoints[k]) {
            state.connectionWaypoints[k].splice(idx, 1)
            if (!state.connectionWaypoints[k].some((w) => !w.auto)) delete state.connectionWaypoints[k]
            hooks.guardarEstadoCaja()
            dibujarConexiones()
            hooks.mostrarAviso('Punto de control eliminado.', 'info')
          }
          return
        }
        const pathEl = target?.closest('path[data-conn-key], .oz-v6-fus-badge')
        if (pathEl) {
          e.preventDefault()
          e.stopPropagation()
          const k = pathEl.getAttribute('data-conn-key') || ''
          const empId = k.startsWith('emp_') ? Number(k.replace('emp_', '')) : null
          const emp = (state.nodeData?.empalmes || []).find(
            (item) => Number(item.id) === empId || `emp_${String(item.id ?? '')}` === k
          )
          if (emp) {
            mostrarPropiedadesFusion(emp, k)
          } else if (
            await hooks.confirmarAccion('¿Desea cortar esta conexión o fusión?', {
              title: 'Cortar conexión',
              confirmLabel: 'Cortar',
              danger: true,
            })
          ) {
            await cortarConexionPorClave(k, empId)
          }
        }
      })

      let wpDrag: { key: string; idx: number; sx: number; sy: number; ox: number; oy: number } | null = null
      let puntoPendiente: { key: string; sx: number; sy: number; wx: number; wy: number } | null = null

      svg.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return
        const target = e.target as Element | null
        const handleWrap = target?.closest<HTMLElement>('.conn-handle-wrap')
        if (handleWrap) {
          e.preventDefault()
          e.stopPropagation()
          const k = handleWrap.dataset.key || ''
          const idx = Number(handleWrap.dataset.idx)
          const wp = state.connectionWaypoints[k]?.[idx]
          if (wp) {
            if (wp.auto) state.connectionWaypoints[k][idx] = { ...wp, auto: false }
            wpDrag = { key: k, idx, sx: e.clientX, sy: e.clientY, ox: wp.x, oy: wp.y }
          }
          return
        }
        const pathEl = target?.closest('path[data-conn-key], .oz-v6-fus-badge')
        if (pathEl) {
          e.preventDefault()
          e.stopPropagation()
          const k = pathEl.getAttribute('data-conn-key') || ''
          if (state.torchDirection) {
            const trace = trazarRutaOptica(pathEl, state.torchDirection)
            if (trace) {
              state.activeTorchTrace = trace
              state.activeTorchKeys = new Set(getConnKeysIterable(trace.connKeys))
              getLuzGlobal()?.activar?.(trace)
              dibujarConexiones()
              consultarContinuidadExterna(trace)
            }
            return
          }
          if (state.activeTool === 'cortar' || state.activeTool === 'delete') {
            void cortarConexionPorClave(k)
            return
          }
          const wRect = world.getBoundingClientRect()
          const sc = state.zoom || 1
          puntoPendiente = {
            key: k,
            sx: e.clientX,
            sy: e.clientY,
            wx: (e.clientX - wRect.left) / sc,
            wy: (e.clientY - wRect.top) / sc,
          }
        }
      })

      document.addEventListener('mousemove', (e) => {
        if (!svg.isConnected) return
        if (puntoPendiente && !wpDrag) {
          if (Math.hypot(e.clientX - puntoPendiente.sx, e.clientY - puntoPendiente.sy) >= 3) {
            const pendiente = puntoPendiente
            puntoPendiente = null
            const idx = addCajaWaypointAt(pendiente.key, pendiente.wx, pendiente.wy)
            if (idx >= 0) {
              const wp = state.connectionWaypoints[pendiente.key][idx]
              state.activeLineKey = pendiente.key
              wpDrag = { key: pendiente.key, idx, sx: pendiente.sx, sy: pendiente.sy, ox: wp.x, oy: wp.y }
              dibujarConexiones()
            }
          }
        }
        if (wpDrag) {
          const wps = state.connectionWaypoints[wpDrag.key]
          const r = routesMap[wpDrag.key]
          if (wps && wps[wpDrag.idx] && r) {
            const sc = state.zoom || 1
            let nx = wpDrag.ox + (e.clientX - wpDrag.sx) / sc
            let ny = wpDrag.oy + (e.clientY - wpDrag.sy) / sc
            const P = wpDrag.idx > 0 ? wps[wpDrag.idx - 1] : r.pts[0]
            const N = wpDrag.idx < wps.length - 1 ? wps[wpDrag.idx + 1] : r.pts[r.pts.length - 1]
            let sx = false
            let sy = false
            for (const q of [P, N]) {
              if (!sx && Math.abs(nx - q.x) < 10) {
                nx = q.x
                sx = true
              }
              if (!sy && Math.abs(ny - q.y) < 10) {
                ny = q.y
                sy = true
              }
            }
            wps[wpDrag.idx] = { ...wps[wpDrag.idx], x: Math.round(nx), y: Math.round(ny) }
            dibujarConexiones()
          }
          return
        }
        const target = e.target as Element | null
        const pathEl = target?.closest('path[data-conn-key], .oz-v6-fus-badge')
        const k = pathEl ? pathEl.getAttribute('data-conn-key') : null
        if (k && state.activeLineKey !== k) {
          state.activeLineKey = k
          dibujarConexiones()
        }
      })

      document.addEventListener('mouseup', () => {
        if (!svg.isConnected) return
        puntoPendiente = null
        if (wpDrag) {
          const clave = wpDrag.key
          wpDrag = null
          dibujarConexiones()
          materializarCodos(clave)
          hooks.guardarEstadoCaja()
          dibujarConexiones()
        }
      })

      document.addEventListener('click', (e) => {
        if (!svg.isConnected) return
        const target = e.target as Element | null
        if (!target?.closest('path[data-conn-key], .conn-handle-wrap')) {
          if (state.activeLineKey !== null) {
            state.activeLineKey = null
            dibujarConexiones()
          }
        }
      })
    }

    ;(state.nodeData?.empalmes || []).forEach((empalme) => {
      let aEl: HTMLElement | null = null
      const fA = Number(empalme.fibra_a_id || 0)
      if (fA > 0) {
        if (empalme.extremo_a) {
          aEl = world.querySelector<HTMLElement>(
            `[data-port-type="cable"][data-fibra-id="${fA}"][data-lado="${empalme.extremo_a}"]`
          )
        }
        if (!aEl) {
          aEl = world.querySelector<HTMLElement>(`[data-port-type="cable"][data-fibra-id="${fA}"]`)
        }
      } else {
        const pOrigId = getPuertoOrigenId(empalme)
        if (pOrigId) {
          aEl = world.querySelector<HTMLElement>(`[data-port-type="device"][data-port-id="${pOrigId}"]`)
        }
      }

      let bEl: HTMLElement | null = null
      const pDestId = getPuertoDestinoId(empalme)
      const fB = Number(empalme.fibra_b_id || 0)
      if (pDestId) {
        bEl = world.querySelector<HTMLElement>(`[data-port-type="device"][data-port-id="${pDestId}"]`)
      } else if (fB > 0) {
        if (empalme.extremo_b) {
          bEl = world.querySelector<HTMLElement>(
            `[data-port-type="cable"][data-fibra-id="${fB}"][data-lado="${empalme.extremo_b}"]`
          )
        }
        if (!bEl) {
          bEl = world.querySelector<HTMLElement>(`[data-port-type="cable"][data-fibra-id="${fB}"]`)
        }
      }
      if (!aEl || !bEl) return

      const pOrig = getPuertoOrigenId(empalme)
      const aIsLit = (fA > 0 && allLitFibers.has(fA)) || (pOrig != null && allLitPorts.has(pOrig))
      const bIsLit = (fB > 0 && allLitFibers.has(fB)) || (pDestId != null && allLitPorts.has(pDestId))
      const fDataA = (state.nodeData?.hilos || []).find((h) => Number(h.fibra_id) === fA)
      const fDataB = (state.nodeData?.hilos || []).find((h) => Number(h.fibra_id) === fB)
      const connKey = getEmpalmeKey(empalme)
      const tieneLuz =
        state.lampOn ||
        state.activeTorchKeys.has(connKey) ||
        (torchActiva && (aIsLit || bIsLit)) ||
        Boolean(fDataA && (fDataA.potencia_dbm != null || fDataA.estado_luz === 'iluminado')) ||
        Boolean(fDataB && (fDataB.potencia_dbm != null || fDataB.estado_luz === 'iluminado'))
      crearLinea(aEl, bEl, tieneLuz, connKey, empalme)
    })

    world.querySelectorAll<HTMLElement>('.pop-paper-cable').forEach((cEl) => {
      const cId = Number(cEl.dataset.cableId || cEl.dataset.itemId)
      const cableHilos = (state.nodeData?.hilos || []).filter((h) => Number(h.cable_id) === cId)
      const hasTorchConn = cableHilos.some((h) => allLitFibers.has(Number(h.fibra_id || h.id)))
      const isGlobalCable = globalCableIds.has(cId)
      cEl.classList.toggle('has-torch-signal', !torchActiva || isGlobalCable || hasTorchConn)
      cEl.classList.toggle('tlit', torchActiva && (isGlobalCable || hasTorchConn))
    })

    world.querySelectorAll<HTMLElement>('.pop-paper-device, .pop-paper-cable--splitter').forEach((dEl) => {
      const dId = Number(dEl.dataset.itemId)
      const devPorts = (state.nodeData?.puertos || []).filter((p) => Number(p.dispositivo_id) === dId)
      const hasTorchConn = devPorts.some((p) => allLitPorts.has(Number(p.id)))
      dEl.classList.toggle('has-torch-signal', !torchActiva || hasTorchConn)
      dEl.classList.toggle('tlit', torchActiva && hasTorchConn)
    })

    world.querySelectorAll<HTMLElement>('.pop-paper-cable-row').forEach((row) => {
      const pCable = row.querySelector<HTMLElement>('[data-port-type="cable"]')
      const pDev = row.querySelector<HTMLElement>('[data-port-type="device"]')
      let isRowLit = false
      if (pCable?.dataset.fibraId) {
        const fid = Number(pCable.dataset.fibraId)
        const lit = torchActiva && allLitFibers.has(fid)
        pCable.classList.toggle('is-torched-port', lit)
        if (lit) isRowLit = true
      }
      if (pDev?.dataset.portId) {
        const pid = Number(pDev.dataset.portId)
        const lit = torchActiva && allLitPorts.has(pid)
        pDev.classList.toggle('is-torched-port', lit)
        if (lit) isRowLit = true
      }
      row.classList.toggle('is-torched-row', torchActiva && isRowLit)
    })

    world.querySelectorAll<HTMLElement>('.pop-paper-cable-port.left[data-port-type="device"]').forEach((pIn) => {
      pIn.classList.toggle('is-torched-port', torchActiva && allLitPorts.has(Number(pIn.dataset.portId)))
    })
    world.querySelectorAll<HTMLElement>('.pop-paper-port[data-port-type="device"]').forEach((pPort) => {
      pPort.classList.toggle('is-torched-port', torchActiva && allLitPorts.has(Number(pPort.dataset.portId)))
    })

    const label = state.modal?.querySelector('[data-zoom-label]')
    if (label) label.textContent = `${Math.round(state.zoom * 100)}%`
  }

  return {
    dibujarConexiones,
    trazarRutaOptica,
    consultarContinuidadExterna,
    sincronizarLuzGlobal,
    mostrarPropiedadesFusion,
    cortarConexionPorClave,
    manejarPuntoConexion,
    crearConexionCaja,
  }
}
