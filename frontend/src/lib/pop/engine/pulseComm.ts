/**
 * pulseComm.ts
 * Animación de pulso de luz ("VER COMUNICACIÓN"), leyenda de comunicación
 * y configuración de slots OLT (`editOltSlot`) para el motor de Armario (POP v25).
 */
import { domEl } from '../engineDom'
import { frameLight, type PulseItem } from '../enginePulse'
import { getOltSlots } from '../enginePure'
import type { OpticalConnection, OpticalEndpoint, OpticalEnergyEntry } from './opticalModel'
import type { RackEquipmentLike } from './rackView'

export interface PulseCommUiBridgeLike {
  setCommData?: (datos: {
    commOn: boolean
    rows: Array<{ kind: string; txt: string; origin: string; end: string }>
  }) => void
  openSlotConfig?: (opts: {
    eqId: string | number
    slotIdx: number
    sNum: number
    tarjeta: string
    puertos: number
    potencia: number
    onSave: (data: { tarjeta: string; puertos: number; potencia: number }) => Promise<void>
  }) => void
}

export interface PulseCommDeps {
  getById: (id: string) => HTMLElement | null
  getUiBridge: () => PulseCommUiBridgeLike | null
  getConnections: () => OpticalConnection[]
  getEnergy: () => Map<number, OpticalEnergyEntry>
  getEpByKey: (key: string) => OpticalEndpoint | undefined
  getEquipmentData: () => RackEquipmentLike[]
  getStorageArmarioId: () => string | number | null | undefined
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: Record<string, unknown>
  ) => OpticalEndpoint
  oppFace: (ep: OpticalEndpoint) => OpticalEndpoint
  connOf: (ep: OpticalEndpoint) => OpticalConnection | null
  chainDirection: (
    rootCid: number
  ) => { kind: 'PON' | 'Datos'; dir: string; txt: string; origin: string; end: string } | null
  redraw: () => void
  updateUI: () => void
  toast: (msg: string, kind?: string) => void
  onCommChange?: (commOn: boolean) => void
}

export interface PulseCommController {
  isCommOn: () => boolean
  pulseItems: () => PulseItem[]
  lightTick: (t: number) => void
  lightEnsure: () => void
  buildPulse: () => void
  renderCommLegend: () => void
  toggleComm: () => void
  editOltSlot: (eqId: string | number, slotIdx: number) => void
}

export function createPulseCommController(deps: PulseCommDeps): PulseCommController {
  const $ = deps.getById
  let commOn = false
  let rafId = 0
  let cachedEnergy: Map<number, OpticalEnergyEntry> | null = null
  let cachedItems: PulseItem[] | null = null

  const partnerOfEp = (ep: OpticalEndpoint | undefined): OpticalEndpoint | null => {
    if (!ep) return null
    if (ep.type === 'ODF') return deps.oppFace(ep)
    if (ep.type === 'SPLITTER' && /^OUT/.test(String(ep.port))) {
      return deps.mkEp(ep.eqId, 'SPLITTER', 'IN')
    }
    return null
  }

  const pulseItems = (): PulseItem[] => {
    const energy = deps.getEnergy()
    if (cachedEnergy === energy && cachedItems) return cachedItems
    const items: PulseItem[] = []
    const by = new Map<number, PulseItem>()
    energy.forEach((en, cid) => {
      const it: PulseItem = { cid, src: en.start.key, dst: en.end.key, parent: null, root: cid, off: 0, len: 0 }
      by.set(cid, it)
      items.push(it)
    })
    const conns = deps.getConnections()
    items.forEach((it) => {
      const c = conns.find((x) => x.id === it.cid)
      if (c && !c.origin) {
        const pr = partnerOfEp(deps.getEpByKey(it.src))
        const pc = pr ? deps.connOf(pr) : null
        if (pc && by.has(pc.id)) it.parent = pc.id
      }
    })
    items.forEach((it) => {
      let r = it
      let g = 0
      while (r.parent != null && by.has(r.parent) && g++ < 200) {
        const next = by.get(r.parent)
        if (!next) break
        r = next
      }
      it.root = r.cid
    })
    cachedEnergy = energy
    cachedItems = items
    return items
  }

  const lightTick = (t: number): void => {
    if (!commOn) {
      rafId = 0
      return
    }
    frameLight(t, pulseItems(), 'path.sw')
    rafId = requestAnimationFrame(lightTick)
  }

  const lightEnsure = (): void => {
    if (commOn && !rafId) rafId = requestAnimationFrame(lightTick)
  }

  const buildPulse = (): void => {
    // compatibilidad
  }

  const renderCommLegend = (): void => {
    const islands = deps.getUiBridge()
    let w = $('commLegend')
    if (!commOn) {
      if (islands && typeof islands.setCommData === 'function') {
        islands.setCommData({ commOn: false, rows: [] })
      }
      if (w) w.classList.add('hidden')
      return
    }

    const roots = [...new Set(pulseItems().map((i) => i.root))]
    const rows = roots
      .map((r) => deps.chainDirection(r))
      .filter(
        (d): d is { kind: 'PON' | 'Datos'; dir: string; txt: string; origin: string; end: string } =>
          Boolean(d)
      )

    if (islands && typeof islands.setCommData === 'function') {
      islands.setCommData({
        commOn: true,
        rows: rows.map((d) => ({
          kind: d.kind,
          txt: d.txt,
          origin: d.origin,
          end: d.end,
        })),
      })
      if (w) w.classList.add('hidden')
      return
    }

    if (!w) {
      w = document.createElement('div')
      w.id = 'commLegend'
      document.body.appendChild(w)
    }
    w.classList.remove('hidden')

    const clH = document.createElement('div')
    clH.className = 'cl-h'
    clH.style.cssText = 'display:flex;align-items:center;justify-content:space-between;'
    const clTitle = document.createElement('span')
    clTitle.textContent = 'COMUNICACIÓN · sentido de cada trazabilidad'
    const clClose = document.createElement('button')
    clClose.type = 'button'
    clClose.setAttribute('data-v25e-click', 'toggle-comm')
    clClose.title = 'Cerrar leyenda'
    clClose.style.cssText =
      'background:none;border:none;color:#fff;cursor:pointer;font-weight:800;font-size:11px;padding:0 4px;'
    clClose.textContent = '✕'
    clH.append(clTitle, clClose)

    const nodos: HTMLElement[] = [clH]
    if (rows.length) {
      rows.forEach((d) => {
        const r = document.createElement('div')
        r.className = 'cl-r'
        const badge = document.createElement('span')
        badge.className = `dirbadge ${d.kind === 'PON' ? 'pon' : 'dat'}`
        badge.textContent = d.txt
        const t = document.createElement('span')
        t.className = 'cl-t'
        t.textContent = `${d.origin} → ${d.end}`
        r.append(badge, t)
        nodos.push(r)
      })
    } else {
      const r = document.createElement('div')
      r.className = 'cl-r'
      const t = document.createElement('span')
      t.className = 'cl-t'
      t.textContent = 'Sin trazabilidades con señal.'
      r.appendChild(t)
      nodos.push(r)
    }
    w.replaceChildren(...nodos)
  }

  const toggleComm = (): void => {
    commOn = !commOn
    deps.onCommChange?.(commOn)
    const b = $('animToggle')
    if (b) {
      b.textContent = commOn ? 'VER COMUNICACIÓN ✓' : 'VER COMUNICACIÓN'
      b.classList.toggle('dark', commOn)
    }
    renderCommLegend()
    deps.redraw()
    lightEnsure()
  }

  const editOltSlot = (eqId: string | number, slotIdx: number): void => {
    const eq = deps.getEquipmentData().find((e) => Number(e.id) === Number(eqId))
    if (!eq) return
    const slots = getOltSlots(eq)
    const s = slots[slotIdx] || { slot: slotIdx + 1, tarjeta: 'Tarjeta GPON', puertos: 16, indice: 1 }
    const sNum = s.slot !== undefined ? s.slot : slotIdx + 1
    const sRecord = s as typeof s & { potencia?: number }
    const islands = deps.getUiBridge()

    const saveSlot = async (data: { tarjeta: string; puertos: number; potencia: number }) => {
      sRecord.tarjeta = data.tarjeta
      sRecord.puertos = data.puertos
      sRecord.potencia = data.potencia
      slots[slotIdx] = sRecord
      eq.slots_detalle = slots

      let suma = 0
      slots.forEach((x) => {
        suma += Number(x.puertos) || 0
      })
      eq.pon = suma

      if (typeof fetch === 'function') {
        const popId = deps.getStorageArmarioId()
        if (popId && eq.id) {
          try {
            await fetch(`/api/contenedores/${String(popId)}/dispositivos/${String(eq.id)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ slots_detalle: slots }),
            })
          } catch (err) {
            console.warn('No se pudo sincronizar el slot con el backend:', err)
          }
        }
      }
      deps.updateUI()
      deps.toast(`Slot ${sNum} actualizado: ${sRecord.tarjeta} (${sRecord.puertos} PON)`)
    }

    if (islands && typeof islands.openSlotConfig === 'function') {
      islands.openSlotConfig({
        eqId,
        slotIdx,
        sNum,
        tarjeta: sRecord.tarjeta || 'GTGH 16P',
        puertos: sRecord.puertos !== undefined ? sRecord.puertos : 16,
        potencia: sRecord.potencia !== undefined ? sRecord.potencia : 6,
        onSave: saveSlot,
      })
      return
    }

    const prevModal = $('editSlotModal')
    if (prevModal) prevModal.remove()

    const m = document.createElement('div')
    m.id = 'editSlotModal'
    m.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:510000 !important;display:flex;align-items:center;justify-content:center;'

    const styleLabel = 'display:block;font-size:10px;font-weight:700;color:#555;margin-bottom:3px;'
    const styleInput = 'width:100%;border:1px solid #000;padding:5px 7px;font-size:11px;'
    m.appendChild(
      domEl(
        'div',
        {
          style:
            'background:#fff;border:2px solid #000;box-shadow:8px 8px 0 rgba(0,0,0,0.4);width:320px;padding:16px;',
        },
        domEl('h3', {
          style: 'font-size:13px;font-weight:700;margin-bottom:12px;border-bottom:1px solid #ddd;padding-bottom:6px;',
          text: `Editar Propiedades Slot ${sNum}`,
        }),
        domEl(
          'div',
          { style: 'margin-bottom:10px;' },
          domEl('label', { style: styleLabel, text: 'Tarjeta / Modelo:' }),
          domEl('input', { type: 'text', id: 'slotTarjetaInput', value: sRecord.tarjeta || 'GTGH 16P', style: styleInput })
        ),
        domEl(
          'div',
          { style: 'margin-bottom:10px;' },
          domEl('label', { style: styleLabel, text: 'Puertos PON del Slot:' }),
          domEl('input', {
            type: 'number',
            id: 'slotPuertosInput',
            value: String(sRecord.puertos !== undefined ? sRecord.puertos : 16),
            attrs: { min: '0', max: '64' },
            style: styleInput,
          })
        ),
        domEl(
          'div',
          { style: 'margin-bottom:14px;' },
          domEl('label', { style: styleLabel, text: 'Potencia TX estándar (dBm):' }),
          domEl('input', {
            type: 'number',
            id: 'slotPotenciaInput',
            step: '0.1',
            value: String(sRecord.potencia !== undefined ? sRecord.potencia : 6),
            style: styleInput,
          })
        ),
        domEl(
          'div',
          { style: 'display:flex;gap:8px;justify-content:flex-end;' },
          domEl('button', { class: 'btn sm', attrs: { 'data-v25e-click': 'remove-edit-slot-modal' }, text: 'Cancelar' }),
          domEl('button', { class: 'btn sm dark', id: 'btnGuardarSlot', text: 'Guardar Slot' })
        )
      )
    )

    const parentContainer = document.getElementById('popModalV25Native') || document.body
    parentContainer.appendChild(m)

    const btnSave = $('btnGuardarSlot')
    if (btnSave) {
      btnSave.onclick = async () => {
        const tEl = $('slotTarjetaInput')
        const pEl = $('slotPuertosInput')
        const potEl = $('slotPotenciaInput')
        const nuevaTarjeta = (tEl instanceof HTMLInputElement ? tEl.value : '').trim() || 'Vacío'
        const nuevosPuertos = Math.max(0, parseInt(pEl instanceof HTMLInputElement ? pEl.value : '0', 10) || 0)
        const nuevaPotencia = parseFloat(potEl instanceof HTMLInputElement ? potEl.value : '6') || 6
        $('editSlotModal')?.remove()
        await saveSlot({ tarjeta: nuevaTarjeta, puertos: nuevosPuertos, potencia: nuevaPotencia })
      }
    }
  }

  return {
    isCommOn: () => commOn,
    pulseItems,
    lightTick,
    lightEnsure,
    buildPulse,
    renderCommLegend,
    toggleComm,
    editOltSlot,
  }
}
