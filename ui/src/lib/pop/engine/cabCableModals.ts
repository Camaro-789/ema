/**
 * cabCableModals.ts
 * Modales y operaciones CRUD de Gabinetes, Cables de entrada y Mover/Eliminar Equipos
 * para el motor de Armario (POP v25).
 */
import { domEl, v25eOpcion } from '../engineDom'
import { CAB_CATALOG, CABLE_SIZES } from '../enginePure'
import type { DynCableLike } from './dynView'
import type { OpticalConnection, OpticalEndpoint } from './opticalModel'
import type { RackCabinetLike, RackEquipmentLike } from './rackView'
import type { EditSessionRecord } from './traceSession'

export interface CabCableModalsDeps {
  getById: (id: string) => HTMLElement | null
  getCabinets: () => RackCabinetLike[]
  setCabinets: (next: RackCabinetLike[]) => void
  getCables: () => DynCableLike[]
  setCables: (next: DynCableLike[]) => void
  getEquipmentData: () => RackEquipmentLike[]
  setEquipmentData: (next: RackEquipmentLike[]) => void
  getConnections: () => OpticalConnection[]
  getSession: () => EditSessionRecord | null
  getCurrentView: () => string
  getCurrentCabId: () => string
  setCurrentCabId: (id: string) => void
  getCurrentCableId: () => string | number | null
  setCurrentCableId: (id: string | number | null) => void
  getMatrixCab: () => string
  setMatrixCab: (id: string) => void
  getDynCab: () => string
  setDynCab: (id: string) => void
  getMatrixOpenPanels: () => Set<string>
  deleteDynLayoutKey: (id: string) => void
  cabById: (id: string) => RackCabinetLike | undefined
  cabNameOf: (id: string) => string
  cabUsed: (id: string) => number
  eqsOf: (cabId: string) => RackEquipmentLike[]
  eqOf: (ep: OpticalEndpoint) => RackEquipmentLike | undefined
  cableById: (id: string | number) => DynCableLike | undefined
  cableUsedCount: (k: DynCableLike) => number
  openDynModal: (node: Node) => HTMLElement
  closeDynModal: () => void
  askConfirm: (
    title: string,
    msg: string | Node | Array<string | Node>,
    okLabel: string,
    onOk: () => void
  ) => void
  askSelect: (
    title: string,
    label: string,
    opts: Array<{ v: string | number; t: string }>,
    noteFn: (v: string) => string,
    okLabel: string,
    onOk: (v: string) => void
  ) => void
  removeConnection: (id: number) => void
  publicarLienzoSiCambio?: (delay?: number) => void
  triggerAutoSave?: () => void
  post?: (type: string, payload?: Record<string, unknown>) => void
  listaDeConexiones?: () => unknown[]
  toast: (msg: string, kind?: string) => void
  updateUI: () => void
}

export interface CabCableModalsController {
  openCabModal: (id?: string) => void
  deleteCabinet: (id: string) => void
  openCableModal: () => void
  moveCable: (id: string | number) => void
  deleteCable: (id: string | number) => void
  attachedCables: (eq: RackEquipmentLike) => DynCableLike[]
  cableOtherUsers: (k: DynCableLike, eq: RackEquipmentLike) => string[]
  moveEquipment: (id: string | number) => void
  deleteEquipment: (id: string | number) => void
}

export function createCabCableModalsController(
  deps: CabCableModalsDeps
): CabCableModalsController {
  const $ = deps.getById

  const openCabModal = (id?: string): void => {
    const ed = id ? deps.cabById(id) : null
    const cabinets = deps.getCabinets()
    deps.openDynModal(
      domEl(
        'div',
        { class: 'modal', style: 'width:450px' },
        domEl(
          'h2',
          null,
          domEl('span', { text: ed ? 'Editar gabinete' : 'Nuevo gabinete' }),
          domEl('span', {
            style: 'cursor:pointer',
            attrs: { 'data-v25e-click': 'close-dyn-modal' },
            text: '✕',
          })
        ),
        domEl(
          'div',
          { class: 'bd' },
          domEl(
            'div',
            null,
            domEl('label', { text: 'Nombre' }),
            domEl('input', { id: 'cbNombre', value: ed ? ed.nombre : `Gabinete ${cabinets.length + 1}` })
          ),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Tipo de gabinete' }),
            domEl(
              'select',
              { id: 'cbTipo' },
              ...CAB_CATALOG.map((t) => v25eOpcion(t.tipo, t.tipo, false)),
              v25eOpcion('__c', 'Personalizado…', false)
            ),
            domEl('input', {
              id: 'cbTipoC',
              placeholder: 'Nombre del tipo',
              style: 'display:none;margin-top:6px',
            })
          ),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Tamaño (U)' }),
            domEl('select', { id: 'cbU' }),
            domEl('input', {
              id: 'cbUC',
              type: 'number',
              attrs: { min: '1', max: '60' },
              placeholder: 'Número de U',
              style: 'display:none;margin-top:6px',
            })
          )
        ),
        domEl(
          'div',
          { class: 'ft' },
          domEl('button', { class: 'btn', id: 'cbNo', text: 'CANCELAR' }),
          domEl('button', { class: 'btn dark', id: 'cbOk', text: 'GUARDAR' })
        )
      )
    )

    const cbTipo = $('cbTipo')
    const cbTipoC = $('cbTipoC')
    const cbU = $('cbU')
    const cbUC = $('cbUC')

    const fill = () => {
      if (!(cbTipo instanceof HTMLSelectElement) || !(cbU instanceof HTMLSelectElement)) return
      const t = CAB_CATALOG.find((x) => x.tipo === cbTipo.value)
      const sizes = t ? t.sizes : [12]
      cbU.replaceChildren(...sizes.map((u) => v25eOpcion(u, `${u}U`, false)), v25eOpcion('__o', 'Otro tamaño…', false))
      if (cbTipoC) cbTipoC.style.display = cbTipo.value === '__c' ? '' : 'none'
      if (cbUC) cbUC.style.display = 'none'
    }

    if (cbTipo instanceof HTMLSelectElement) cbTipo.onchange = fill
    fill()
    if (cbU instanceof HTMLSelectElement) {
      cbU.onchange = () => {
        if (cbUC) cbUC.style.display = cbU.value === '__o' ? '' : 'none'
      }
    }

    if (ed && cbTipo instanceof HTMLSelectElement && cbU instanceof HTMLSelectElement) {
      const known = CAB_CATALOG.find((x) => x.tipo === ed.tipo)
      if (known) {
        cbTipo.value = ed.tipo
        fill()
      } else {
        cbTipo.value = '__c'
        fill()
        if (cbTipoC instanceof HTMLInputElement) cbTipoC.value = ed.tipo
      }
      if ([...cbU.options].some((o) => o.value === String(ed.u))) {
        cbU.value = String(ed.u)
      } else {
        cbU.value = '__o'
        if (cbUC instanceof HTMLInputElement) {
          cbUC.style.display = ''
          cbUC.value = String(ed.u)
        }
      }
    }

    const cbNo = $('cbNo')
    if (cbNo) cbNo.onclick = deps.closeDynModal
    const cbOk = $('cbOk')
    if (cbOk) {
      cbOk.onclick = () => {
        const nomEl = $('cbNombre')
        const nombre = (nomEl instanceof HTMLInputElement ? nomEl.value : '').trim()
        if (!nombre) {
          deps.toast('Escribe un nombre para el gabinete.', 'err')
          return
        }
        const tipo =
          cbTipo instanceof HTMLSelectElement && cbTipo.value === '__c'
            ? (cbTipoC instanceof HTMLInputElement ? cbTipoC.value.trim() : '') || 'Gabinete'
            : cbTipo instanceof HTMLSelectElement
              ? cbTipo.value
              : 'Gabinete'
        const u =
          cbU instanceof HTMLSelectElement && cbU.value === '__o'
            ? parseInt(cbUC instanceof HTMLInputElement ? cbUC.value : '0', 10)
            : parseInt(cbU instanceof HTMLSelectElement ? cbU.value : '12', 10)
        if (!(u >= 1 && u <= 60)) {
          deps.toast('Indica un tamaño válido en U (1–60).', 'err')
          return
        }
        if (ed) {
          const used = deps.cabUsed(ed.id)
          if (u < used) {
            deps.toast(`${ed.nombre} tiene ${used}U instaladas; no puedes reducirlo a ${u}U.`, 'err')
            return
          }
          ed.nombre = nombre
          ed.tipo = tipo
          ed.u = u
        } else {
          const nc: RackCabinetLike = { id: `g${Date.now()}`, nombre, tipo, u }
          deps.getCabinets().push(nc)
          deps.setCurrentCabId(nc.id)
        }
        deps.closeDynModal()
        deps.updateUI()
        deps.toast(ed ? 'Gabinete actualizado.' : `Gabinete "${nombre}" creado (${u}U).`)
      }
    }
  }

  const deleteCabinet = (id: string): void => {
    const cab = deps.cabById(id)
    if (!cab) return
    if (deps.getCabinets().length <= 1) {
      deps.toast('Debe existir al menos un gabinete.', 'err')
      return
    }
    const ne = deps.eqsOf(id).length
    const nc = deps.getCables().filter((k) => k.cabId === id).length
    if (ne || nc) {
      deps.toast(
        `No se puede eliminar ${cab.nombre}: tiene ${ne} equipo(s) y ${nc} cable(s). Muévelos primero (⇄).`,
        'err'
      )
      return
    }
    deps.askConfirm('Eliminar gabinete', ['¿Eliminar ', domEl('b', { text: cab.nombre }), '? Está vacío.'], 'ELIMINAR', () => {
      const next = deps.getCabinets().filter((c) => c.id !== id)
      deps.setCabinets(next)
      if (deps.getCurrentCabId() === id && next[0]) deps.setCurrentCabId(next[0].id)
      if (deps.getMatrixCab() === id) deps.setMatrixCab('all')
      if (deps.getDynCab() === id) deps.setDynCab('all')
      deps.updateUI()
      deps.toast('Gabinete eliminado.')
    })
  }

  const openCableModal = (): void => {
    const selCab =
      deps.getCurrentView() === 'tree' && deps.getMatrixCab() !== 'all'
        ? deps.getMatrixCab()
        : deps.getCurrentCabId()
    const cables = deps.getCables()
    const cabinets = deps.getCabinets()

    deps.openDynModal(
      domEl(
        'div',
        { class: 'modal', style: 'width:450px' },
        domEl(
          'h2',
          null,
          domEl('span', { text: 'Nuevo cable de entrada' }),
          domEl('span', {
            style: 'cursor:pointer',
            attrs: { 'data-v25e-click': 'close-dyn-modal' },
            text: '✕',
          })
        ),
        domEl(
          'div',
          { class: 'bd' },
          domEl('div', null, domEl('label', { text: 'Nombre' }), domEl('input', { id: 'kNombre', value: `Cable ${cables.length + 1}` })),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Número de hilos' }),
            domEl('select', { id: 'kHilos' }, ...CABLE_SIZES.map((n) => v25eOpcion(n, `${n} hilos`, n === 12)))
          ),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Gabinete al que llega' }),
            domEl('select', { id: 'kCab' }, ...cabinets.map((c) => v25eOpcion(c.id, c.nombre, c.id === selCab)))
          )
        ),
        domEl(
          'div',
          { class: 'ft' },
          domEl('button', { class: 'btn', id: 'kNo', text: 'CANCELAR' }),
          domEl('button', { class: 'btn dark', id: 'kOk', text: 'CREAR CABLE' })
        )
      )
    )

    const kNo = $('kNo')
    if (kNo) kNo.onclick = deps.closeDynModal
    const kOk = $('kOk')
    if (kOk) {
      kOk.onclick = () => {
        const nomEl = $('kNombre')
        const hilosEl = $('kHilos')
        const cabEl = $('kCab')
        const nombre = (nomEl instanceof HTMLInputElement ? nomEl.value : '').trim()
        if (!nombre) {
          deps.toast('Escribe un nombre para el cable.', 'err')
          return
        }
        if (deps.getCables().some((k) => k.nombre.toLowerCase() === nombre.toLowerCase())) {
          deps.toast('Ya existe un cable con ese nombre.', 'err')
          return
        }
        const k: DynCableLike = {
          id: `K${Date.now()}`,
          nombre,
          hilos: parseInt(hilosEl instanceof HTMLSelectElement ? hilosEl.value : '12', 10),
          cabId: cabEl instanceof HTMLSelectElement ? cabEl.value : selCab,
          sub: 'Entrada',
        }
        deps.getCables().push(k)
        deps.setCurrentCabId(k.cabId)
        deps.setCurrentCableId(k.id)
        deps.getMatrixOpenPanels().add(`cable-${String(k.id)}`)
        deps.closeDynModal()
        deps.updateUI()
        deps.toast(`Cable "${nombre}" creado (${k.hilos} hilos).`)
      }
    }
  }

  const moveCable = (id: string | number): void => {
    const k = deps.cableById(id)
    if (!k) return
    const dests = deps.getCabinets().filter((c) => c.id !== k.cabId)
    if (!dests.length) {
      deps.toast('Crea otro gabinete para poder mover el cable.', 'err')
      return
    }
    deps.askSelect(
      `Mover ${k.nombre}`,
      'Gabinete destino',
      dests.map((c) => ({ v: c.id, t: c.nombre })),
      () =>
        'Las conexiones del cable se mantienen; las que lleguen a equipos de otro gabinete se verán como enlaces entre gabinetes.',
      'MOVER',
      (v) => {
        k.cabId = v
        deps.setCurrentCabId(v)
        deps.setCurrentCableId(k.id)
        deps.updateUI()
        deps.toast(`${k.nombre} ahora entra a ${deps.cabNameOf(v)}.`)
      }
    )
  }

  const deleteCable = (id: string | number): void => {
    const k = deps.cableById(id)
    if (!k) return
    const n = deps.cableUsedCount(k)
    const confirmMsg =
      n > 0
        ? [
            '¿Eliminar ',
            domEl('b', { text: k.nombre }),
            ` (${k.hilos} hilos)?`,
            domEl('br'),
            domEl('span', {
              style: 'color:#d97706;font-size:11px;',
              text: `Se desconectará(n) automáticamente su(s) ${n} hilo(s) conectado(s).`,
            }),
          ]
        : ['¿Eliminar ', domEl('b', { text: k.nombre }), ` (${k.hilos} hilos)?`]

    deps.askConfirm('Eliminar cable', confirmMsg, 'ELIMINAR', () => {
      const toRemove = deps
        .getConnections()
        .filter(
          (c) =>
            (c.from.type === 'CABLE' && String(c.from.eqId) === String(k.id)) ||
            (c.to.type === 'CABLE' && String(c.to.eqId) === String(k.id))
        )
      toRemove.forEach((c) => deps.removeConnection(c.id))
      deps.setCables(deps.getCables().filter((x) => x.id !== id))
      deps.deleteDynLayoutKey(String(k.id))
      deps.updateUI()
      deps.triggerAutoSave?.()
      deps.toast('Cable eliminado.')
    })
  }

  const attachedCables = (eq: RackEquipmentLike): DynCableLike[] => {
    const out = new Map<string | number, DynCableLike>()
    deps.getConnections().forEach((c) => {
      const pairs: Array<[OpticalEndpoint, OpticalEndpoint]> = [
        [c.from, c.to],
        [c.to, c.from],
      ]
      pairs.forEach(([a, b]) => {
        if (String(a.eqId) === String(eq.id) && b.type === 'CABLE') {
          const k = deps.cableById(b.eqId)
          if (k) out.set(k.id, k)
        }
      })
    })
    return [...out.values()]
  }

  const cableOtherUsers = (k: DynCableLike, eq: RackEquipmentLike): string[] => {
    const names = new Set<string>()
    deps.getConnections().forEach((c) => {
      const pairs: Array<[OpticalEndpoint, OpticalEndpoint]> = [
        [c.from, c.to],
        [c.to, c.from],
      ]
      pairs.forEach(([a, b]) => {
        if (
          a.type === 'CABLE' &&
          String(a.eqId) === String(k.id) &&
          b.type !== 'CABLE' &&
          String(b.eqId) !== String(eq.id)
        ) {
          const e = deps.eqOf(b)
          if (e) names.add(e.nombre)
        }
      })
    })
    return [...names]
  }

  const moveEquipment = (id: string | number): void => {
    if (deps.getSession()) {
      deps.toast('Finaliza la trazabilidad en curso antes de mover equipos.', 'err')
      return
    }
    const equipmentData = deps.getEquipmentData()
    const eq = equipmentData.find((e) => String(e.id) === String(id))
    if (!eq) return

    const dests = deps.getCabinets().filter((c) => c.id !== eq.cabId)
    const cs = attachedCables(eq)
    const cabEqs = equipmentData.filter((e) => e.cabId === eq.cabId)
    const idxEnCab = cabEqs.indexOf(eq)

    const reorderNode = domEl(
      'div',
      { style: 'border-top:1px solid #ddd;padding-top:10px;margin-top:10px;' },
      domEl('label', null, domEl('b', { text: `Posición en el Rack 19" (${deps.cabNameOf(eq.cabId)})` })),
      domEl(
        'div',
        { style: 'display:flex;gap:8px;margin-top:6px;' },
        domEl('button', {
          type: 'button',
          class: 'btn sm',
          id: 'btnSubirRack',
          disabled: idxEnCab <= 0,
          style: idxEnCab <= 0 ? 'opacity:0.5' : '',
          text: '▲ Subir Posición',
        }),
        domEl('button', {
          type: 'button',
          class: 'btn sm',
          id: 'btnBajarRack',
          disabled: idxEnCab >= cabEqs.length - 1,
          style: idxEnCab >= cabEqs.length - 1 ? 'opacity:0.5' : '',
          text: '▼ Bajar Posición',
        })
      )
    )

    const destOptionsNode = dests.length
      ? domEl(
          'div',
          null,
          domEl('label', null, domEl('b', { text: 'Gabinete destino' })),
          domEl(
            'select',
            { id: 'dmSel', style: 'border:1px solid #000;padding:7px;width:100%;margin-top:4px;' },
            ...dests.map((c) => v25eOpcion(c.id, `${c.nombre} · ${deps.cabUsed(c.id)}/${c.u}U`, false))
          ),
          domEl('div', { id: 'dmNote', style: 'min-height:24px;font-size:10.5px;line-height:1.4;margin-top:4px;color:#555;' })
        )
      : domEl(
          'div',
          null,
          domEl('p', {
            style: 'font-size:11px;color:#666;line-height:1.5;',
            text: 'Actualmente hay un solo gabinete en este armario. Puedes reordenar este equipo en el rack o crear un nuevo gabinete.',
          }),
          domEl('button', {
            type: 'button',
            class: 'btn sm dark',
            id: 'btnCrearGabMover',
            style: 'margin-top:6px;',
            text: '+ Crear Gabinete y Mover',
          })
        )

    deps.openDynModal(
      domEl(
        'div',
        { class: 'modal', style: 'width:460px' },
        domEl('div', { class: 'sh', text: `Mover ${eq.nombre}` }),
        domEl('div', { style: 'padding:14px;font-size:11.5px;display:flex;flex-direction:column;gap:10px;' }, destOptionsNode, reorderNode),
        domEl(
          'div',
          { class: 'ft' },
          domEl('button', { class: 'btn', id: 'dmNo', text: 'CERRAR' }),
          dests.length ? domEl('button', { class: 'btn dark', id: 'dmOk', text: 'MOVER DE GABINETE' }) : null
        )
      )
    )

    const dmNo = $('dmNo')
    if (dmNo) dmNo.onclick = deps.closeDynModal

    const btnSubir = $('btnSubirRack')
    if (btnSubir) {
      btnSubir.onclick = () => {
        const globalIdx = equipmentData.indexOf(eq)
        const prevEq = cabEqs[idxEnCab - 1]
        if (!prevEq) return
        const prevGlobalIdx = equipmentData.indexOf(prevEq)
        equipmentData[globalIdx] = prevEq
        equipmentData[prevGlobalIdx] = eq
        deps.closeDynModal()
        deps.updateUI()
        deps.publicarLienzoSiCambio?.(300)
        deps.toast(`${eq.nombre} subió una posición en el rack.`)
      }
    }

    const btnBajar = $('btnBajarRack')
    if (btnBajar) {
      btnBajar.onclick = () => {
        const globalIdx = equipmentData.indexOf(eq)
        const nextEq = cabEqs[idxEnCab + 1]
        if (!nextEq) return
        const nextGlobalIdx = equipmentData.indexOf(nextEq)
        equipmentData[globalIdx] = nextEq
        equipmentData[nextGlobalIdx] = eq
        deps.closeDynModal()
        deps.updateUI()
        deps.publicarLienzoSiCambio?.(300)
        deps.toast(`${eq.nombre} bajó una posición en el rack.`)
      }
    }

    const btnCrearGab = $('btnCrearGabMover')
    if (btnCrearGab) {
      btnCrearGab.onclick = () => {
        deps.closeDynModal()
        openCabModal()
      }
    }

    const dmSel = $('dmSel')
    if (dests.length && dmSel instanceof HTMLSelectElement) {
      const upd = () => {
        const v = dmSel.value
        const d = deps.cabById(v)
        if (!d) return
        const free = d.u - deps.cabUsed(v)
        const ex = eq.tamano - free
        const moved = cs.filter((k) => k.cabId !== v && !cableOtherUsers(k, eq).length)
        const stay = cs.filter((k) => k.cabId !== v && cableOtherUsers(k, eq).length)
        const nota = $('dmNote')
        if (nota) {
          const nodos: Node[] = []
          if (ex > 0) {
            const sp = document.createElement('span')
            sp.style.color = '#b91c1c'
            const b = document.createElement('b')
            b.textContent = '⚠ Sin espacio suficiente:'
            sp.append(b, document.createTextNode(` quedará excedido por ${ex}U; se coloca igual.`))
            nodos.push(sp, document.createElement('br'))
          } else {
            nodos.push(document.createTextNode(`Espacio libre en destino: ${free}U.`), document.createElement('br'))
          }
          if (moved.length) {
            const b = document.createElement('b')
            b.textContent = moved.map((k) => k.nombre).join(', ')
            nodos.push(document.createTextNode('Se moverán también los cables: '), b, document.createTextNode('.'))
          } else {
            nodos.push(document.createTextNode('No hay cables que mover con este equipo.'))
          }
          if (stay.length) {
            nodos.push(document.createElement('br'))
            const sp = document.createElement('span')
            sp.style.color = '#92400e'
            const b = document.createElement('b')
            b.textContent = 'Cable compartido:'
            const det = stay
              .map((k) => `${k.nombre} (también conecta con ${cableOtherUsers(k, eq).join(', ')})`)
              .join('; ')
            sp.append(
              b,
              document.createTextNode(` ${det} se queda en su gabinete; esos hilos pasan a ser enlaces entre gabinetes.`)
            )
            nodos.push(sp)
          }
          nota.replaceChildren(...nodos)
        }
      }
      dmSel.onchange = upd
      upd()

      const dmOk = $('dmOk')
      if (dmOk) {
        dmOk.onclick = () => {
          const v = dmSel.value
          const d = deps.cabById(v)
          if (!d) return
          const moved = cs.filter((k) => k.cabId !== v && !cableOtherUsers(k, eq).length)
          eq.cabId = v
          moved.forEach((k) => {
            k.cabId = v
          })
          deps.setCurrentCabId(v)
          if (deps.getMatrixCab() !== 'all') deps.setMatrixCab(v)
          if (moved.length) deps.setCurrentCableId(moved[0].id)
          deps.closeDynModal()
          deps.updateUI()
          const used = deps.cabUsed(v)
          const over = used > d.u
          deps.toast(
            `${eq.nombre} movido a ${deps.cabNameOf(v)}${moved.length ? ` junto con ${moved.length} cable(s)` : ''}${over ? ` · ⚠ excede ${used - d.u}U` : ''}.`,
            over ? 'err' : 'ok'
          )
        }
      }
    }
  }

  const deleteEquipment = (id: string | number): void => {
    if (deps.getSession()) {
      deps.toast('Finaliza la trazabilidad en curso antes de eliminar equipos.', 'err')
      return
    }
    const eq = deps.getEquipmentData().find((e) => String(e.id) === String(id))
    if (!eq) return
    const n = deps
      .getConnections()
      .filter((c) => String(c.from.eqId) === String(eq.id) || String(c.to.eqId) === String(eq.id)).length
    const confirmMsg =
      n > 0
        ? [
            '¿Eliminar ',
            domEl('b', { text: eq.nombre }),
            '?',
            domEl('br'),
            domEl('span', {
              style: 'color:#d97706;font-size:11px;',
              text: `Se desconectará(n) automáticamente su(s) ${n} conexión(es) activa(s).`,
            }),
          ]
        : ['¿Eliminar ', domEl('b', { text: eq.nombre }), ` de ${deps.cabNameOf(eq.cabId)}?`]

    deps.askConfirm('Eliminar equipo', confirmMsg, 'ELIMINAR', () => {
      const toRemove = deps
        .getConnections()
        .filter((c) => String(c.from.eqId) === String(eq.id) || String(c.to.eqId) === String(eq.id))
      toRemove.forEach((c) => deps.removeConnection(c.id))
      deps.setEquipmentData(deps.getEquipmentData().filter((e) => String(e.id) !== String(eq.id)))
      deps.deleteDynLayoutKey(String(eq.id))
      deps.getMatrixOpenPanels().delete(String(eq.id))
      deps.updateUI()
      deps.triggerAutoSave?.()
      deps.post?.('equipment-delete', {
        dispositivo_id: Number(eq.id),
        conexiones: deps.listaDeConexiones ? deps.listaDeConexiones() : [],
      })
      deps.toast(`Equipo "${eq.nombre}" eliminado.`)
    })
  }

  return {
    openCabModal,
    deleteCabinet,
    openCableModal,
    moveCable,
    deleteCable,
    attachedCables,
    cableOtherUsers,
    moveEquipment,
    deleteEquipment,
  }
}
