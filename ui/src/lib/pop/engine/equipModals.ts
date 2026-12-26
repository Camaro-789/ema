/**
 * equipModals.ts
 * Modales de creación y edición de equipos (OLT, ODF, Switch, Splitter),
 * plantillas de catálogo, etiquetas/tags y potencias TX por puerto
 * para el motor de Armario (POP v25).
 */
import { domEl, v25eOpcion } from '../engineDom'
import {
  ESTADOS,
  SPLIT_CLASS,
  SPLIT_LOSS,
  SPLIT_MODELS,
  portInfo,
  splitName,
  type OltSlotDef,
} from '../enginePure'
import type { OpticalConnection, OpticalEndpoint } from './opticalModel'
import type { RackCabinetLike, RackEquipmentLike } from './rackView'

export interface CatalogTipoItem {
  id: number | string
  nombre_id?: string
  propiedades?: {
    codigo?: string
    tamano?: number | string
    relacion_division?: string
    division?: string
    salidas?: number | string
    clase?: string
    cliente?: boolean
    puertos_pon?: number | string
    puertos_sfp?: number | string
    puertos_rj45_datos?: number | string
    puerto_mgmt?: boolean
    puerto_console?: boolean
    puertos?: number | string
    formato?: string
    slots?: number | string
    slots_detalle?: OltSlotDef[] | null
  }
}

export interface EquipModalsDeps {
  getById: (id: string) => HTMLElement | null
  getProjectId: () => number | string | null | undefined
  getCurrentArmarioId: () => string | number | null | undefined
  getStorageArmarioId: () => string | number | null | undefined
  getCatalogTypes: () => Record<string, CatalogTipoItem[]>
  setCatalogTypes: (map: Record<string, CatalogTipoItem[]>) => void
  getMapaColoresEtiquetas: () => Map<string, string> | undefined
  getSplitterInspector: () => {
    abrir?: (id: string | number, opts?: { elemId?: string | number; onUpdated?: () => void }) => void
  } | null
  invalidateCaches: (popId: string | number) => void
  setEdTabHook: (fn: (tab: string) => void) => void
  setRemoveModalTagHook: (fn: (idx: number) => void) => void
  getCabinets: () => RackCabinetLike[]
  getEquipmentData: () => RackEquipmentLike[]
  getConnections: () => OpticalConnection[]
  getCurrentView: () => string
  getCurrentCabId: () => string
  setCurrentCabId: (id: string) => void
  getMatrixCab: () => string
  cabById: (id: string) => RackCabinetLike | undefined
  cabUsed: (id: string) => number
  eqById: (id: string | number) => RackEquipmentLike | undefined
  mkEp: (
    eqId: string | number,
    type: string,
    port: string | number,
    face?: string | null,
    extra?: Record<string, unknown>
  ) => OpticalEndpoint
  connOf: (ep: OpticalEndpoint) => OpticalConnection | null
  getTx: (ep: OpticalEndpoint) => number
  setOriginTx: (key: string, val: number) => void
  splitLoss: (id: string | number) => number
  openDynModal: (node: Node) => HTMLElement
  closeDynModal: () => void
  renderDyn: () => void
  toast: (msg: string, kind?: string) => void
  updateUI: () => void
}

export interface EquipModalsController {
  openModal: () => void
  closeModal: () => void
  onCatalogoTipoChange: () => void
  cargarCatalogoParaTipo: (catKey: string) => Promise<CatalogTipoItem[]>
  syncAddModal: () => void
  handleSaveEquipment: (e: Event) => void
  powerPorts: (eq: RackEquipmentLike) => OpticalEndpoint[]
  openEditModal: (id: string | number) => void
}

export function createEquipModalsController(deps: EquipModalsDeps): EquipModalsController {
  const $ = deps.getById

  const cargarCatalogoParaTipo = async (catKey: string): Promise<CatalogTipoItem[]> => {
    const pid = deps.getProjectId() || 1
    const cacheKey = `${catKey}_${String(pid)}`
    const cached = deps.getCatalogTypes()
    if (cached[cacheKey] && cached[cacheKey].length) return cached[cacheKey]
    try {
      const res = await fetch(`/api/tipos/${catKey}?proyecto_id=${String(pid)}`)
      if (res.ok) {
        const data = (await res.json()) as CatalogTipoItem[]
        const next = { ...deps.getCatalogTypes(), [cacheKey]: data }
        deps.setCatalogTypes(next)
        return data
      }
    } catch {
      // ignore
    }
    return deps.getCatalogTypes()[cacheKey] || []
  }

  const syncAddModal = (): void => {
    const tipoEl = $('eqTipo')
    if (!(tipoEl instanceof HTMLSelectElement)) return
    const t = tipoEl.value
    const sp = t === 'SPLITTER'
    const eqSplit = $('eqSplit')
    if (eqSplit) eqSplit.style.display = sp ? 'flex' : 'none'

    const eqRatio = $('eqRatio')
    if (eqRatio instanceof HTMLSelectElement && !eqRatio.options.length) {
      eqRatio.replaceChildren(
        ...SPLIT_MODELS.map((n) => v25eOpcion(n, `1:${n} · ${SPLIT_LOSS[n].toFixed(1)} dB`, n === 8))
      )
    }

    const eqEstado = $('eqEstado')
    if (eqEstado instanceof HTMLSelectElement && !eqEstado.options.length) {
      eqEstado.replaceChildren(...ESTADOS.map((x) => v25eOpcion(x, x, false)))
    }

    const eqNombre = $('eqNombre')
    const eqClase = $('eqClase')
    if (
      sp &&
      eqNombre instanceof HTMLInputElement &&
      (!eqNombre.value || /^Splitter (AF|AC) 1:\d+$/.test(eqNombre.value))
    ) {
      const claseVal = eqClase instanceof HTMLSelectElement ? eqClase.value : 'AF'
      const ratioVal = eqRatio instanceof HTMLSelectElement ? Number(eqRatio.value) || 8 : 8
      eqNombre.value = splitName(claseVal, ratioVal)
    }

    const catKey = t === 'SWITCH' ? 'switches' : t.toLowerCase()
    void cargarCatalogoParaTipo(catKey).then((list) => {
      const sel = $('eqCatalogoTipo')
      if (!(sel instanceof HTMLSelectElement)) return
      const grp = $('eqCatalogoGroup')
      if (list && list.length) {
        if (t === 'SPLITTER') {
          const salidas = (item: CatalogTipoItem): number => {
            const p = item.propiedades || {}
            if (p.salidas) return Number(p.salidas)
            const rel = String(p.relacion_division || p.division || item.nombre_id || '')
            const m = rel.match(/(\d+)\s*[xX:]\s*(\d+)/)
            return m ? Number(m[2]) : 999
          }
          const isAC = (item: CatalogTipoItem): boolean => {
            const p = item.propiedades || {}
            const n = String(item.nombre_id || '').toUpperCase()
            if (n.endsWith('AF')) return false
            if (n.endsWith('AC')) return true
            return String(p.clase || '').toUpperCase() === 'AC' || p.cliente === true
          }
          const afList = list
            .filter((x) => !isAC(x))
            .sort((a, b) => salidas(a) - salidas(b) || String(a.nombre_id).localeCompare(String(b.nombre_id)))
          const acList = list
            .filter(isAC)
            .sort((a, b) => salidas(a) - salidas(b) || String(a.nombre_id).localeCompare(String(b.nombre_id)))
          const optGroup = (label: string, grupo: CatalogTipoItem[]): HTMLOptGroupElement => {
            const og = document.createElement('optgroup')
            og.label = label
            grupo.forEach((item) => {
              const p = item.propiedades || {}
              const det = ` (${p.relacion_division || p.division || '1x8'})`
              og.appendChild(
                v25eOpcion(item.id, `${item.nombre_id || p.codigo || `Tipo #${String(item.id)}`}${det}`, false)
              )
            })
            return og
          }
          const nodos: Node[] = [v25eOpcion('', `-- Seleccionar plantilla de SPLITTER (${list.length}) --`, false)]
          if (afList.length) nodos.push(optGroup('SPLITTER AF · PRIMARIO', afList))
          if (acList.length) nodos.push(optGroup('SPLITTER AC · CLIENTES', acList))
          sel.replaceChildren(...nodos)
        } else {
          const nodos: Node[] = [v25eOpcion('', `-- Seleccionar plantilla de ${t} (${list.length}) --`, false)]
          list.forEach((item) => {
            const p = item.propiedades || {}
            let det = ''
            if (t === 'OLT') {
              det = ` (${p.puertos_pon || 8} PON, ${p.puertos_sfp || 2} SFP · ${p.tamano || 1}U)`
            } else if (t === 'SWITCH' || t === 'ODF') {
              det = ` (${p.puertos || 24}P · ${p.tamano || 1}U)`
            }
            nodos.push(
              v25eOpcion(item.id, `${item.nombre_id || p.codigo || `Tipo #${String(item.id)}`}${det}`, false)
            )
          })
          sel.replaceChildren(...nodos)
        }
        if (grp) grp.style.display = 'block'
      } else {
        sel.replaceChildren(v25eOpcion('', `(No hay plantillas de ${t} en Tipos de Objetos)`, false))
        if (grp) grp.style.display = 'block'
      }
    })
  }

  const openModal = (): void => {
    syncAddModal()
    const eqCabSel = $('eqCab')
    if (eqCabSel) {
      const selCab =
        deps.getCurrentView() === 'tree' && deps.getMatrixCab() !== 'all'
          ? deps.getMatrixCab()
          : deps.getCurrentCabId()
      eqCabSel.replaceChildren(
        ...deps
          .getCabinets()
          .map((c) => v25eOpcion(c.id, `${c.nombre} · ${deps.cabUsed(c.id)}/${c.u}U`, c.id === selCab))
      )
    }
    $('equipmentModal')?.classList.remove('hidden')
  }

  const closeModal = (): void => {
    $('equipmentModal')?.classList.add('hidden')
  }

  const onCatalogoTipoChange = (): void => {
    const sel = $('eqCatalogoTipo')
    if (!(sel instanceof HTMLSelectElement) || !sel.value) return
    const tipoEl = $('eqTipo')
    const t = tipoEl instanceof HTMLSelectElement ? tipoEl.value : 'OLT'
    const catKey = t === 'SWITCH' ? 'switches' : t.toLowerCase()
    const pid = deps.getProjectId() || 1
    const cacheKey = `${catKey}_${String(pid)}`
    const cats = deps.getCatalogTypes()
    const list = cats[cacheKey] || cats[catKey] || []
    const el = list.find((x) => String(x.id) === String(sel.value))
    if (!el) return
    const p = el.propiedades || {}
    const eqNombre = $('eqNombre')
    if (eqNombre instanceof HTMLInputElement) eqNombre.value = el.nombre_id || p.codigo || `${t} 1`
    const eqTamano = $('eqTamano')
    if (p.tamano && eqTamano instanceof HTMLInputElement) eqTamano.value = String(p.tamano)
    if (t === 'SPLITTER') {
      const div = p.relacion_division || p.division || '1x8'
      const r = parseInt(div.split('x')[1], 10) || 8
      const eqRatio = $('eqRatio')
      if (eqRatio instanceof HTMLSelectElement) eqRatio.value = String(r)
      const eqClase = $('eqClase')
      if (p.clase && eqClase instanceof HTMLSelectElement) eqClase.value = p.clase
    }
  }

  const handleSaveEquipment = (e: Event): void => {
    e.preventDefault()
    const cabEl = $('eqCab')
    const sizeEl = $('eqTamano')
    const tipoEl = $('eqTipo')
    const nomEl = $('eqNombre')
    const etqEl = $('eqEtiqueta')
    const estEl = $('eqEstado')
    const catEl = $('eqCatalogoTipo')

    const cabId = cabEl instanceof HTMLSelectElement ? cabEl.value : deps.getCurrentCabId()
    const cab = deps.cabById(cabId)
    const size = parseInt(sizeEl instanceof HTMLInputElement ? sizeEl.value : '1', 10)
    if (cab && deps.cabUsed(cabId) + size > cab.u) {
      deps.toast(
        `${cab.nombre} no tiene espacio: ${cab.u - deps.cabUsed(cabId)}U libres y el equipo necesita ${size}U. Elige otro gabinete.`,
        'err'
      )
      return
    }
    const catTipoId = catEl instanceof HTMLSelectElement && catEl.value ? Number(catEl.value) : null
    const tipo = tipoEl instanceof HTMLSelectElement ? tipoEl.value : 'OLT'
    const ne: RackEquipmentLike = {
      id: Date.now(),
      cabId,
      tipo,
      tipo_id: catTipoId,
      nombre: nomEl instanceof HTMLInputElement ? nomEl.value : tipo,
      tamano: size,
      faceBExpanded: false,
      etiqueta: (etqEl instanceof HTMLInputElement ? etqEl.value : '').trim(),
      estado: estEl instanceof HTMLSelectElement ? estEl.value : 'Implementado',
    }
    if (tipo === 'SPLITTER') {
      const claseEl = $('eqClase')
      const ratioEl = $('eqRatio')
      ne.clase = claseEl instanceof HTMLSelectElement ? claseEl.value : 'AF'
      ne.ratio = parseInt(ratioEl instanceof HTMLSelectElement ? ratioEl.value : '8', 10)
      ne.loss = null
      ne.nota = ''
    }
    deps.getEquipmentData().push(ne)
    deps.setCurrentCabId(cabId)
    deps.updateUI()
    closeModal()
    const form = $('equipmentForm')
    if (form instanceof HTMLFormElement) form.reset()
  }

  const powerPorts = (eq: RackEquipmentLike): OpticalEndpoint[] => {
    const o: OpticalEndpoint[] = []
    if (eq.tipo === 'OLT') {
      const nPon = Math.max(1, Number(eq.pon) || 8)
      const nSfp = Number.isFinite(Number(eq.sfp)) ? Number(eq.sfp) : 2
      for (let i = 1; i <= nPon; i++) o.push(deps.mkEp(eq.id, 'OLT', `PON ${i}`))
      for (let i = 1; i <= nSfp; i++) o.push(deps.mkEp(eq.id, 'OLT', `SFP+ ${i}`))
    } else if (eq.tipo === 'SWITCH') {
      for (let i = 1; i <= 4; i++) o.push(deps.mkEp(eq.id, 'SWITCH', `SFP+ ${i}`))
    }
    return o
  }

  const openEditModal = (id: string | number): void => {
    const eq = deps.eqById(id)
    if (!eq) return

    if (eq.tipo === 'SPLITTER') {
      const inspector = deps.getSplitterInspector()
      if (inspector && typeof inspector.abrir === 'function') {
        const aid = deps.getCurrentArmarioId() || deps.getStorageArmarioId() || undefined
        inspector.abrir(eq.id, {
          elemId: aid,
          onUpdated: () => deps.renderDyn(),
        })
        return
      }
    }

    const ports = powerPorts(eq)
    const sp = eq.tipo === 'SPLITTER'
    const isOlt = eq.tipo === 'OLT'

    const splitNode = sp
      ? domEl(
          'div',
          { class: 'ed-sec' },
          domEl('b', { text: 'Splitter' }),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Clase' }),
            domEl(
              'select',
              { id: 'edClase' },
              ...Object.entries(SPLIT_CLASS).map(([k, v]) => v25eOpcion(k, v, eq.clase === k))
            )
          ),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Modelo (balanceado)' }),
            domEl(
              'select',
              { id: 'edRatio' },
              ...SPLIT_MODELS.map((n) =>
                v25eOpcion(n, `1:${n} · ${SPLIT_LOSS[n].toFixed(1)} dB predefinidos`, eq.ratio === n)
              )
            )
          ),
          domEl(
            'div',
            null,
            domEl('label', null, 'Atenuación / pérdida (dB) ', domEl('small', { id: 'edLossHint' })),
            domEl(
              'div',
              { style: 'display:flex;gap:6px' },
              domEl('input', {
                id: 'edLoss',
                type: 'number',
                attrs: { step: '0.1', min: '0', max: '40' },
                value: String(deps.splitLoss(eq.id)),
                style: 'flex:1',
              }),
              domEl('button', { type: 'button', class: 'btn sm', id: 'edLossReset', text: 'RESTAURAR' })
            )
          ),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Nota / observaciones' }),
            domEl('textarea', {
              id: 'edNota',
              rows: 2,
              style: 'border:1px solid #000;padding:6px;font:inherit',
              value: String(eq.nota || ''),
            })
          )
        )
      : null

    const oltNode = isOlt
      ? domEl(
          'div',
          { class: 'ed-sec' },
          domEl('b', { text: 'Plantilla / Tipo de OLT' }),
          domEl(
            'div',
            null,
            domEl('label', { text: 'Tipo de OLT (Tipos de Objetos)' }),
            domEl(
              'select',
              { id: 'edOltTipo', style: 'width:100%;border:1px solid #000;padding:6px;font-size:11px;' },
              v25eOpcion('', '(Cargando tipos de OLT...)', false)
            )
          )
        )
      : null

    const hasPortsTab = ports.length > 0
    const tabsNavNode = hasPortsTab
      ? domEl(
          'div',
          { class: 'ed-tabs', style: 'display:flex;background:#f8fafc;border-bottom:1px solid #e2e8f0;padding:0 12px;gap:6px;' },
          domEl('button', {
            type: 'button',
            id: 'edTabGenBtn',
            attrs: { 'data-v25e-click': 'set-ed-tab', 'data-v25e-arg': 'gen' },
            style:
              'padding:9px 14px;border:none;background:transparent;border-bottom:3px solid #0284c7;color:#0284c7;font-weight:700;font-size:12px;cursor:pointer;',
            text: '⚙️ Propiedades Generales',
          }),
          domEl('button', {
            type: 'button',
            id: 'edTabPortsBtn',
            attrs: { 'data-v25e-click': 'set-ed-tab', 'data-v25e-arg': 'ports' },
            style:
              'padding:9px 14px;border:none;background:transparent;border-bottom:3px solid transparent;color:#64748b;font-weight:600;font-size:12px;cursor:pointer;',
            text: `🔌 Puertos y Potencias (${ports.length})`,
          })
        )
      : null

    const pwNode = ports.length
      ? domEl(
          'div',
          { class: 'ed-sec', style: 'border-top:none;padding-top:0' },
          domEl('b', { style: 'font-size:12px;', text: 'Potencia de salida (dBm)' }),
          domEl('small', {
            style: 'color:#64748b;font-size:10.5px;',
            text: 'TX con la que cada puerto inicia una trazabilidad (−40 a +10 dBm).',
          }),
          domEl(
            'div',
            { style: 'display:flex;flex-direction:column;gap:6px;margin-top:6px;' },
            ...ports.map((ep) =>
              domEl(
                'label',
                {
                  class: 'pwr-row',
                  style:
                    'display:flex;align-items:center;justify-content:space-between;padding:4px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;',
                },
                domEl('b', { text: String(ep.port) }),
                domEl('span', {
                  style: 'font-size:11px;color:#64748b;',
                  text: portInfo(ep).kind === 'PON' ? 'PON · acceso' : 'SFP · enlace',
                }),
                domEl(
                  'div',
                  { style: 'display:flex;align-items:center;gap:4px;' },
                  domEl('input', {
                    type: 'number',
                    attrs: { step: '0.1', min: '-40', max: '10', 'data-k': ep.key },
                    value: String(deps.getTx(ep)),
                    style:
                      'width:65px;padding:3px 5px;font-size:11px;text-align:right;border:1px solid #cbd5e1;border-radius:3px;',
                  }),
                  domEl('i', { style: 'font-size:10px;color:#64748b;', text: 'dBm' })
                )
              )
            )
          )
        )
      : null

    deps.openDynModal(
      domEl(
        'div',
        {
          class: 'modal',
          style:
            'width:480px;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 12px 28px rgba(0,0,0,0.25);border-radius:8px;overflow:hidden;background:#fff;',
        },
        domEl(
          'h2',
          {
            style:
              'margin:0;padding:12px 16px;background:#1e293b;color:#fff;display:flex;justify-content:space-between;align-items:center;font-size:13.5px;',
          },
          domEl('span', { text: `✎ Editar · ${eq.nombre}` }),
          domEl('span', {
            style: 'cursor:pointer;font-size:16px;line-height:1;opacity:0.8;',
            title: 'Cerrar',
            attrs: { 'data-v25e-click': 'close-dyn-modal' },
            text: '✕',
          })
        ),
        tabsNavNode,
        domEl(
          'div',
          {
            class: 'bd',
            style: 'flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:12px;max-height:55vh;',
          },
          domEl(
            'div',
            { id: 'edPaneGen', style: 'display:flex;flex-direction:column;gap:10px;' },
            domEl(
              'div',
              null,
              domEl('label', { style: 'display:block;font-weight:600;font-size:11.5px;margin-bottom:3px;', text: 'Nombre' }),
              domEl('input', {
                id: 'edNombre',
                value: eq.nombre,
                style: 'width:100%;box-sizing:border-box;padding:6px;border:1px solid #cbd5e1;border-radius:4px;font-size:12px;',
              })
            ),
            domEl(
              'div',
              null,
              domEl(
                'label',
                {
                  style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;font-weight:600;font-size:11.5px;',
                },
                domEl('span', { text: 'Etiquetas / Tags' }),
                domEl('button', {
                  type: 'button',
                  class: 'btn sm',
                  id: 'edTagToggleNew',
                  style: 'padding:2px 8px;font-size:10px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:4px;cursor:pointer;',
                  text: '+ Nueva',
                })
              ),
              domEl('div', {
                id: 'edTagBadges',
                style: 'display:flex;flex-wrap:wrap;gap:4px;min-height:22px;margin-bottom:6px;align-items:center;',
              }),
              domEl(
                'div',
                { style: 'display:flex;gap:6px;align-items:center;' },
                domEl(
                  'select',
                  {
                    id: 'edTagSelect',
                    style: 'flex:1;padding:5px 8px;font-size:11px;border:1px solid #cbd5e1;border-radius:4px;background:#fff;',
                  },
                  v25eOpcion('', '-- Seleccionar etiqueta existente --', false)
                ),
                domEl('button', {
                  type: 'button',
                  class: 'btn sm',
                  id: 'edTagAddBtn',
                  style:
                    'padding:5px 10px;font-size:11px;background:#0284c7;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;',
                  text: 'Añadir',
                })
              ),
              domEl(
                'div',
                {
                  id: 'edTagNewBox',
                  style: 'display:none;margin-top:6px;padding:8px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:6px;',
                },
                domEl(
                  'div',
                  { style: 'display:flex;gap:6px;align-items:center;' },
                  domEl('input', {
                    id: 'edTagNewName',
                    placeholder: 'Nombre de etiqueta',
                    style: 'flex:1;padding:5px 8px;font-size:11px;border:1px solid #cbd5e1;border-radius:4px;',
                  }),
                  domEl('input', {
                    id: 'edTagNewColor',
                    type: 'color',
                    value: '#0ea5e9',
                    style: 'width:32px;height:26px;border:none;cursor:pointer;background:none;',
                  }),
                  domEl('button', {
                    type: 'button',
                    class: 'btn sm dark',
                    id: 'edTagCreateBtn',
                    style: 'padding:5px 10px;font-size:11px;background:#1e293b;color:#fff;border:none;border-radius:4px;cursor:pointer;',
                    text: 'Crear',
                  })
                )
              )
            ),
            domEl(
              'div',
              null,
              domEl('label', { style: 'display:block;font-weight:600;font-size:11.5px;margin-bottom:3px;', text: 'Estado' }),
              domEl(
                'select',
                {
                  id: 'edEstado',
                  style: 'width:100%;box-sizing:border-box;padding:6px;border:1px solid #cbd5e1;border-radius:4px;font-size:12px;',
                },
                ...ESTADOS.map((x) => v25eOpcion(x, x, eq.estado === x))
              )
            ),
            oltNode,
            splitNode
          ),
          hasPortsTab ? domEl('div', { id: 'edPanePorts', style: 'display:none;flex-direction:column;gap:10px;' }, pwNode) : null
        ),
        domEl(
          'div',
          {
            class: 'ft',
            style:
              'margin:0;padding:10px 16px;background:#f8fafc;border-top:1px solid #cbd5e1;display:flex;justify-content:flex-end;gap:8px;align-items:center;',
          },
          domEl('button', {
            class: 'btn',
            id: 'edNo',
            style: 'padding:6px 14px;border:1px solid #cbd5e1;background:#fff;border-radius:4px;cursor:pointer;',
            text: 'CANCELAR',
          }),
          domEl('button', {
            class: 'btn dark',
            id: 'edOk',
            style: 'padding:6px 16px;background:#0284c7;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:700;',
            text: 'GUARDAR',
          })
        )
      )
    )

    deps.setEdTabHook((tab: string) => {
      const pGen = $('edPaneGen')
      const pPorts = $('edPanePorts')
      const bGen = $('edTabGenBtn')
      const bPorts = $('edTabPortsBtn')
      if (!pGen || !pPorts) return
      if (tab === 'ports') {
        pGen.style.display = 'none'
        pPorts.style.display = 'flex'
        if (bGen) {
          bGen.style.borderBottomColor = 'transparent'
          bGen.style.color = '#64748b'
          bGen.style.fontWeight = '600'
        }
        if (bPorts) {
          bPorts.style.borderBottomColor = '#0284c7'
          bPorts.style.color = '#0284c7'
          bPorts.style.fontWeight = '700'
        }
      } else {
        pGen.style.display = 'flex'
        pPorts.style.display = 'none'
        if (bGen) {
          bGen.style.borderBottomColor = '#0284c7'
          bGen.style.color = '#0284c7'
          bGen.style.fontWeight = '700'
        }
        if (bPorts) {
          bPorts.style.borderBottomColor = 'transparent'
          bPorts.style.color = '#64748b'
          bPorts.style.fontWeight = '600'
        }
      }
    })

    if (isOlt) {
      void cargarCatalogoParaTipo('olt').then((list) => {
        const sel = $('edOltTipo')
        if (!(sel instanceof HTMLSelectElement)) return
        const curTipoId = eq.tipo_id || eq.mapoltTipoId
        if (list && list.length) {
          sel.replaceChildren(
            ...list.map((item) => {
              const p = item.propiedades || {}
              const det = ` (${p.puertos_pon || 8} PON, ${p.puertos_sfp !== undefined ? p.puertos_sfp : 2} SFP · ${p.tamano || 1}U)`
              return v25eOpcion(
                item.id,
                `${item.nombre_id || p.codigo || `Tipo #${String(item.id)}`}${det}`,
                String(item.id) === String(curTipoId)
              )
            })
          )
        } else {
          sel.replaceChildren(v25eOpcion('', '(No hay plantillas de OLT en catálogo)', false))
        }
      })
    }

    if (sp) {
      const edRatio = $('edRatio')
      const edLoss = $('edLoss')
      const edLossHint = $('edLossHint')
      const edLossReset = $('edLossReset')
      const hint = () => {
        if (edRatio instanceof HTMLSelectElement && edLossHint) {
          const rVal = Number(edRatio.value)
          edLossHint.textContent = `(predefinido 1:${rVal} = ${(SPLIT_LOSS[rVal] ?? 10.7).toFixed(1)} dB)`
        }
      }
      hint()
      if (edRatio instanceof HTMLSelectElement) {
        edRatio.onchange = () => {
          if (edLoss instanceof HTMLInputElement) {
            edLoss.value = String(SPLIT_LOSS[Number(edRatio.value)] ?? 10.7)
          }
          hint()
        }
      }
      if (edLossReset) {
        edLossReset.onclick = () => {
          if (edRatio instanceof HTMLSelectElement && edLoss instanceof HTMLInputElement) {
            edLoss.value = String(SPLIT_LOSS[Number(edRatio.value)] ?? 10.7)
          }
        }
      }
    }

    const eqProps = (eq.propiedades && typeof eq.propiedades === 'object' ? eq.propiedades : null) as Record<
      string,
      unknown
    > | null
    const currentModalTags: string[] = Array.isArray(eq.etiquetas)
      ? [...(eq.etiquetas as string[])]
      : eq.etiqueta
        ? [String(eq.etiqueta)]
        : eqProps && Array.isArray(eqProps.etiquetas)
          ? [...(eqProps.etiquetas as string[])]
          : eqProps && eqProps.etiqueta
            ? [String(eqProps.etiqueta)]
            : []

    const eqGrupoTags =
      eq.tipo === 'OLT' ? 'olts' : eq.tipo === 'ODF' ? 'odfs' : eq.tipo === 'SWITCH' ? 'switches' : 'splitters'
    let availableTagsList: Array<{ nombre: string; color?: string }> = []

    const getEffectiveProjectId = () => deps.getProjectId() || (deps.getCurrentArmarioId() ? 5 : 1)

    const renderModalTagBadges = () => {
      const cont = $('edTagBadges')
      if (!cont) return
      if (!currentModalTags.length) {
        const vacio = document.createElement('span')
        vacio.style.cssText = 'font-size:11px;color:#94a3b8;font-style:italic;'
        vacio.textContent = '(Sin etiquetas)'
        cont.replaceChildren(vacio)
        return
      }
      cont.replaceChildren()
      currentModalTags.forEach((tagStr, idx) => {
        const match = availableTagsList.find((t) => t.nombre.toLowerCase() === tagStr.toLowerCase())
        const col = match?.color || '#0284c7'
        const badge = document.createElement('span')
        badge.style.cssText = `display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:12px;background:${col}22;color:${col};border:1px solid ${col}55;font-size:10.5px;font-weight:600;`
        const txt = document.createElement('span')
        txt.textContent = tagStr
        const x = document.createElement('span')
        x.style.cssText = 'cursor:pointer;font-weight:bold;margin-left:2px;'
        x.setAttribute('data-v25e-click', 'remove-modal-tag')
        x.setAttribute('data-v25e-arg', String(idx))
        x.textContent = '×'
        badge.append(txt, x)
        cont.appendChild(badge)
      })
    }

    deps.setRemoveModalTagHook((idx: number) => {
      currentModalTags.splice(idx, 1)
      renderModalTagBadges()
    })

    const pid = getEffectiveProjectId()
    fetch(`/api/etiquetas?grupo=${eqGrupoTags}&proyecto_id=${String(pid)}`)
      .then((r) => r.json())
      .then((data) => {
        availableTagsList = Array.isArray(data) ? (data as Array<{ nombre: string; color?: string }>) : []
        const sel = $('edTagSelect')
        if (sel instanceof HTMLSelectElement) {
          const opciones: HTMLOptionElement[] = [v25eOpcion('', '-- Seleccionar etiqueta existente --', false)]
          availableTagsList.forEach((t) => {
            const op = v25eOpcion(t.nombre, t.nombre, false)
            op.setAttribute('data-color', t.color || '')
            opciones.push(op)
          })
          sel.replaceChildren(...opciones)
        }
        renderModalTagBadges()
      })
      .catch(() => {
        renderModalTagBadges()
      })

    const btnToggleNew = $('edTagToggleNew')
    const boxNew = $('edTagNewBox')
    if (btnToggleNew && boxNew) {
      btnToggleNew.onclick = (e) => {
        e.preventDefault()
        e.stopPropagation()
        boxNew.style.display = boxNew.style.display === 'none' ? 'block' : 'none'
        if (boxNew.style.display === 'block') {
          const inp = $('edTagNewName')
          if (inp) inp.focus()
        }
      }
    }

    const btnAdd = $('edTagAddBtn')
    if (btnAdd) {
      btnAdd.onclick = (e) => {
        e.preventDefault()
        e.stopPropagation()
        const sel = $('edTagSelect')
        if (!(sel instanceof HTMLSelectElement)) return
        const val = sel.value.trim()
        if (val && !currentModalTags.some((t) => t.toLowerCase() === val.toLowerCase())) {
          currentModalTags.push(val)
          renderModalTagBadges()
        }
      }
    }

    const btnCreate = $('edTagCreateBtn')
    if (btnCreate) {
      btnCreate.onclick = async (e) => {
        e.preventDefault()
        e.stopPropagation()
        const nameInp = $('edTagNewName')
        const colorInp = $('edTagNewColor')
        if (!(nameInp instanceof HTMLInputElement)) return
        const val = nameInp.value.trim()
        if (!val) return
        const color = colorInp instanceof HTMLInputElement ? colorInp.value : '#0ea5e9'
        try {
          await fetch('/api/etiquetas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nombre: val,
              color,
              grupo: eqGrupoTags,
              proyecto_id: getEffectiveProjectId(),
            }),
          })
          availableTagsList.push({ nombre: val, color })
          deps.getMapaColoresEtiquetas()?.set(val.toLowerCase(), color)
          const sel = $('edTagSelect')
          if (sel instanceof HTMLSelectElement) {
            const op = v25eOpcion(val, val, true)
            op.setAttribute('data-color', color)
            sel.appendChild(op)
          }
          if (!currentModalTags.some((t) => t.toLowerCase() === val.toLowerCase())) {
            currentModalTags.push(val)
          }
          nameInp.value = ''
          if (boxNew) boxNew.style.display = 'none'
          renderModalTagBadges()
        } catch (err) {
          console.warn('Error al crear etiqueta:', err)
        }
      }
    }

    const edNo = $('edNo')
    if (edNo) edNo.onclick = deps.closeDynModal

    const edOk = $('edOk')
    if (edOk) {
      edOk.onclick = async () => {
        const nomEl = $('edNombre')
        const nombre = (nomEl instanceof HTMLInputElement ? nomEl.value : '').trim()
        if (!nombre) {
          deps.toast('El nombre no puede estar vacío.', 'err')
          return
        }
        if (sp) {
          const ratioEl = $('edRatio')
          const claseEl = $('edClase')
          const lossEl = $('edLoss')
          const notaEl = $('edNota')
          const ratio = parseInt(ratioEl instanceof HTMLSelectElement ? ratioEl.value : '8', 10)
          const clase = claseEl instanceof HTMLSelectElement ? claseEl.value : 'AF'
          const loss = parseFloat(lossEl instanceof HTMLInputElement ? lossEl.value : '10.7')
          if (Number.isNaN(loss) || loss < 0 || loss > 40) {
            deps.toast('La atenuación debe estar entre 0 y 40 dB.', 'err')
            return
          }
          const maxOut = Math.max(
            0,
            ...deps
              .getConnections()
              .flatMap((c) => [c.from, c.to])
              .filter((e) => e.type === 'SPLITTER' && String(e.eqId) === String(eq.id) && /^OUT/.test(String(e.port)))
              .map((e) => Number(String(e.port).replace(/\D/g, '')))
          )
          if (ratio < maxOut) {
            deps.toast(`No puedes bajar a 1:${ratio}: la salida OUT ${maxOut} está conectada.`, 'err')
            return
          }
          const inC = deps.connOf(deps.mkEp(eq.id, 'SPLITTER', 'IN'))
          if (clase === 'AC' && inC) {
            const o = inC.from.key === `${String(eq.id)}|SPLITTER|-|IN` ? inC.to : inC.from
            if (portInfo(o).kind === 'PON') {
              deps.toast(
                'Un splitter con una PON conectada directo debe ser AF; desconecta la PON para cambiarlo a AC.',
                'err'
              )
              return
            }
          }
          eq.ratio = ratio
          eq.clase = clase
          eq.loss = Math.abs(loss - (SPLIT_LOSS[ratio] ?? 10.7)) < 1e-9 ? null : loss
          eq.nota = (notaEl instanceof HTMLTextAreaElement ? notaEl.value : '').trim()
        }

        document.querySelectorAll<HTMLInputElement>('#dynModal input[data-k]').forEach((i) => {
          const v = parseFloat(i.value)
          const k = i.dataset.k
          if (k && !Number.isNaN(v) && v >= -40 && v <= 10) deps.setOriginTx(k, v)
        })

        eq.nombre = nombre
        eq.etiqueta = currentModalTags.length ? currentModalTags[0] : ''
        eq.etiquetas = [...currentModalTags]
        const estEl = $('edEstado')
        if (estEl instanceof HTMLSelectElement) eq.estado = estEl.value

        const edOltTipo = $('edOltTipo')
        if (isOlt && edOltTipo instanceof HTMLSelectElement && edOltTipo.value) {
          const elegido = Number(edOltTipo.value)
          if (elegido && elegido !== Number(eq.tipo_id || eq.mapoltTipoId)) {
            const popId = deps.getStorageArmarioId() || deps.getCurrentArmarioId() || 130
            if (popId) {
              try {
                const r = await fetch(`/api/contenedores/${String(popId)}/dispositivos/${String(eq.id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ tipo_id: elegido }),
                })
                if (!r.ok) {
                  const d = (await r.json().catch(() => ({}))) as { mensaje_es?: string; detail?: string }
                  deps.toast(d.mensaje_es || d.detail || 'No se pudo cambiar el tipo de OLT.', 'err')
                  return
                }
              } catch (err) {
                deps.toast(
                  `No se pudo cambiar el tipo de OLT: ${err instanceof Error ? err.message : String(err)}`,
                  'err'
                )
                return
              }
            }
            eq.tipo_id = elegido
            eq.mapoltTipoId = elegido
            const list = deps.getCatalogTypes()['olt'] || []
            const tObj = list.find((x) => Number(x.id) === elegido)
            if (tObj) {
              const p = tObj.propiedades || {}
              eq.tamano = Number(p.tamano || 1)
              eq.formato = p.formato || (eq.tamano > 1 ? 'modular' : 'compacto')
              eq.slots_detalle = p.slots_detalle || null
              eq.slots = Number(p.slots) || (Array.isArray(p.slots_detalle) ? p.slots_detalle.length : 1)
              eq.pon =
                Number(p.puertos_pon) ||
                (eq.slots_detalle ? eq.slots_detalle.reduce((a, b) => a + (Number(b.puertos) || 0), 0) : 8)
              eq.sfp = p.puertos_sfp !== undefined ? Number(p.puertos_sfp) : 2
              eq.rj45 = p.puertos_rj45_datos !== undefined ? Number(p.puertos_rj45_datos) : 0
              eq.mgmt = p.puerto_mgmt !== undefined ? Boolean(p.puerto_mgmt) : true
              eq.console = p.puerto_console !== undefined ? Boolean(p.puerto_console) : true
            }
          }
        }

        const popId = deps.getCurrentArmarioId() || deps.getStorageArmarioId() || 130
        if (popId && eq.id) {
          try {
            await fetch(`/api/contenedores/${String(popId)}/dispositivos/${String(eq.id)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                nombre: eq.nombre,
                etiqueta: eq.etiqueta,
                etiquetas: eq.etiquetas,
                estado: eq.estado,
              }),
            })
            deps.invalidateCaches(popId)
          } catch (err) {
            console.warn('Error al persistir cambios del equipo:', err)
          }
        }

        deps.closeDynModal()
        deps.updateUI()
        deps.toast(`${nombre} actualizado.`)
      }
    }
  }

  return {
    openModal,
    closeModal,
    onCatalogoTipoChange,
    cargarCatalogoParaTipo,
    syncAddModal,
    handleSaveEquipment,
    powerPorts,
    openEditModal,
  }
}
