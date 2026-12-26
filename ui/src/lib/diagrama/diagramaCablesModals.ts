/**
 * diagramaCablesModals.ts
 * Operaciones de cables (dividir, sangrar, anclar, cambiar lado) y modales
 * de alta de cables y aparatos (splitters/equipos) del diagrama lógico.
 */
import { CATEGORIAS_APARATO, etiquetaAparato, sufijoTipo } from './diagramaPure'
import {
  crearEl,
  getTiposService,
  type CableDivisibleDto,
  type NodoDiagramaDto,
  type SeleccionEstado,
  type TipoCatalogoDto,
} from './diagramaTypes'

export interface DiagramaModalsDeps {
  getBoxId: () => number | string | null
  getDatos: () => NodoDiagramaDto | null
  setSel: (sel: SeleccionEstado | null) => void
  apiUrl: (path: string) => string
  aviso: (msg: string, tipo?: 'info' | 'success' | 'warning' | 'error' | 'aviso') => void
  confirmar: (
    message: string,
    opts?: { title?: string; confirmLabel?: string; danger?: boolean }
  ) => Promise<boolean>
  cargar: () => Promise<void>
  encuadrar: () => void
  marcarCambio: (motivo?: string) => void
}

export function createDiagramaCablesModals(deps: DiagramaModalsDeps) {
  const { apiUrl, aviso, confirmar, cargar, encuadrar, marcarCambio } = deps

  async function dividirCableAqui(
    cableId: number,
    opts?: { modo?: string; fibras?: Array<number | string>; lado?: string }
  ): Promise<void> {
    if (!cableId || !deps.getBoxId()) return
    const o = opts || {}
    const modo = String(o.modo || 'corte').toLowerCase() === 'sangrado' ? 'sangrado' : 'corte'
    const lado = String(o.lado || 'entrada').toLowerCase() === 'salida' ? 'salida' : 'entrada'
    const fibras = Array.isArray(o.fibras) ? o.fibras : []
    const que =
      modo === 'sangrado'
        ? 'Se SANGRA el cable: las fibras elegidas se pican (quedan abiertas) y las demás siguen de paso.'
        : 'Se CORTA el cable: se parte en DOS y se empalman de paso TODAS las fibras.'
    if (
      !(await confirmar(
        `${que}\n\nEl cable original desaparecerá y cada cable nuevo conservará sus hilos.\n¿Continuar?`,
        { title: modo === 'sangrado' ? 'Sangrar cable' : 'Cortar cable', danger: true }
      ))
    ) {
      return
    }
    aviso(modo === 'sangrado' ? 'Sangrando el cable...' : 'Cortando el cable...', 'info')
    try {
      const res = await fetch(apiUrl(`/api/elementos/${deps.getBoxId()}/cables/${cableId}/dividir`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo, fibras, lado }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        detail?: string
        cables?: unknown[]
        empalmes?: unknown[]
      }
      if (!res.ok) {
        aviso(data.detail || 'No se pudo aplicar el corte/sangrado', 'error')
        return
      }
      const n = (data.cables || []).length
      const k = (data.empalmes || []).length
      aviso(`✓ ${modo === 'sangrado' ? 'Sangrado' : 'Corte'}: ${n} cable(s) · ${k} empalme(s)`, 'success')
      deps.setSel(null)
      await cargar()
      encuadrar()
      marcarCambio()
    } catch (e) {
      console.error('Error en el corte/sangrado del cable:', e)
      aviso('Error de red al aplicar el corte/sangrado', 'error')
    }
  }

  async function sangrarCableAqui(cableId: number): Promise<void> {
    if (!cableId || !deps.getBoxId()) return
    if (
      !(await confirmar(
        'Se sangrará este cable en la caja (conservando el cable continuo y creando empalmes de paso por defecto).\n¿Continuar?',
        { title: 'Sangrar cable' }
      ))
    ) {
      return
    }
    aviso('Sangrando el cable...', 'info')
    try {
      const res = await fetch(apiUrl(`/api/elementos/${deps.getBoxId()}/cables/${cableId}/sangrar`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = (await res.json().catch(() => ({}))) as { detail?: string }
      if (!res.ok) {
        aviso(data.detail || 'No se pudo sangrar el cable', 'error')
        return
      }
      aviso('✓ Cable sangrado con éxito: empalmes de paso creados', 'success')
      deps.setSel(null)
      await cargar()
      encuadrar()
      marcarCambio()
    } catch (e) {
      console.error('Error sangrando el cable:', e)
      aviso('Error de red al sangrar el cable', 'error')
    }
  }

  async function anclarExtremoAqui(
    cableId: number,
    extremo: string | undefined,
    lado: string
  ): Promise<void> {
    if (!cableId || !deps.getBoxId() || !extremo) return
    const et = String(extremo).toUpperCase()
    const ladoTxt = String(lado).toLowerCase() === 'salida' ? 'salida' : 'entrada'
    if (
      !(await confirmar(
        `Se anclará el extremo ${et} de este cable a esta caja como ${ladoTxt.toUpperCase()}.\n¿Continuar?`,
        { title: 'Anclar extremo' }
      ))
    ) {
      return
    }
    const props: Record<string, string> = { ['lado_' + et]: ladoTxt }
    const cuerpoReq =
      et === 'A'
        ? { extremo_A_id: deps.getBoxId(), propiedades_instancia: props }
        : { extremo_B_id: deps.getBoxId(), propiedades_instancia: props }
    try {
      const res = await fetch(apiUrl(`/api/elementos/${cableId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpoReq),
      })
      const data = (await res.json().catch(() => ({}))) as { detail?: string }
      if (!res.ok) {
        aviso(data.detail || 'No se pudo anclar el extremo', 'error')
        return
      }
      aviso(`✓ Extremo ${et} anclado a esta caja`, 'success')
      await cargar()
      encuadrar()
      marcarCambio()
    } catch (e) {
      console.error('Error anclando el extremo:', e)
      aviso('Error de red al anclar el extremo', 'error')
    }
  }

  async function cambiarLadoCable(
    cableId: number,
    extremo: string | undefined,
    lado: string | undefined
  ): Promise<void> {
    if (!cableId || !extremo) return
    const et = String(extremo).toUpperCase()
    const ladoTxt = String(lado).toLowerCase() === 'salida' ? 'salida' : 'entrada'
    const props: Record<string, string> = { ['lado_' + et]: ladoTxt }
    try {
      const res = await fetch(apiUrl(`/api/elementos/${cableId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propiedades_instancia: props }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        aviso(err.detail || 'No se pudo cambiar el lado del cable', 'error')
        return
      }
      aviso(`✓ Punta ${et} marcada como ${ladoTxt.toUpperCase()}`, 'success')
      await cargar()
      marcarCambio()
    } catch (e) {
      console.error('Error cambiando el lado del cable:', e)
      aviso('Error de red al cambiar el lado del cable', 'error')
    }
  }

  function candidatosDeLado(): CableDivisibleDto[] {
    const divs = deps.getDatos()?.cables_divisibles || []
    return divs.filter((x) => x && x.accion)
  }

  const ESTILO_CAND =
    'width:100%;display:flex;flex-direction:column;gap:2px;margin-bottom:8px;' +
    'padding:9px 12px;background:#f5f5f7;border:1px solid #d1d1d6;border-radius:8px;' +
    'text-align:left;font:inherit;'

  function leerModo(cableId: number | string): string {
    const marcado = document.querySelector<HTMLInputElement>(`input[name="modo-${cableId}"]:checked`)
    if (marcado && marcado.value) return marcado.value
    const sel = document.getElementById(`modo-${cableId}`) as HTMLSelectElement | HTMLInputElement | null
    return sel && sel.value ? sel.value : 'corte'
  }

  function mostrarModalAgregarCable(lado: string): void {
    const esEntrada = String(lado).toLowerCase() !== 'salida'
    const ladoTxt = esEntrada ? 'ENTRADA' : 'SALIDA'
    const cand = candidatosDeLado()

    let picker = document.getElementById('diag-cable-picker')
    if (!picker) {
      picker = document.createElement('div')
      picker.id = 'diag-cable-picker'
      picker.style.cssText =
        'position:fixed; top:50%; left:50%; transform:translate(-50%, -50%);' +
        ' background:white; padding:18px; box-shadow:0 10px 30px rgba(0,0,0,0.5); z-index:120000;' +
        ' border-radius:10px; width:340px; max-height:70vh; overflow:auto;' +
        ' font-family: Inter, -apple-system, sans-serif;'
      picker.addEventListener('click', (e) => e.stopPropagation())
      picker.addEventListener('mousedown', (e) => e.stopPropagation())
      document.body.appendChild(picker)
    }

    const buildCard = (x: CableDivisibleDto): HTMLElement => {
      const et = x.extremo ? String(x.extremo).toUpperCase() : ''
      const id = `diag-cable-cand-${x.cable_id}`
      const cab = crearEl(
        'span',
        { style: 'font-size:12.5px;font-weight:600;color:#1d1d1f;' },
        '🔌 ',
        x.nombre || `Cable #${x.cable_id}`
      )
      if (x.accion !== 'dividir') {
        return crearEl(
          'button',
          {
            type: 'button',
            class: 'btn-cable-cand',
            id,
            'data-cable-id': x.cable_id,
            'data-accion': 'asignar',
            'data-extremo': et,
            style: `${ESTILO_CAND}cursor:pointer;`,
          },
          cab,
          crearEl('span', {
            style: 'font-size:11px;color:#86868b;',
            text: `termina aquí${et ? ' · extremo ' + et : ''} · entra como ${ladoTxt.toLowerCase()}`,
          })
        )
      }
      const fibras = (x.fibras || []).map((f) =>
        crearEl(
          'label',
          { style: 'display:flex;align-items:center;gap:6px;font-size:11px;color:#1d1d1f;margin-bottom:3px;' },
          crearEl('input', {
            type: 'checkbox',
            id: `chk-${f.id}`,
            'data-cable-id': x.cable_id,
            'data-fibra-id': f.id,
            value: f.id,
          }),
          crearEl('span', {
            style: `width:10px;height:10px;border-radius:2px;background:${f.color_hex || '#888'};border:1px solid #d1d1d6;`,
          }),
          f.nombre
        )
      )
      const radio = (valor: string, texto: string, marcado: boolean) =>
        crearEl(
          'label',
          {},
          crearEl('input', { type: 'radio', name: `modo-${x.cable_id}`, value: valor, checked: marcado }),
          ` ${texto}`
        )
      return crearEl(
        'div',
        {
          class: 'diag-cable-corte',
          id,
          'data-cable-id': x.cable_id,
          'data-accion': 'dividir',
          style: `${ESTILO_CAND}cursor:default;`,
        },
        cab,
        crearEl('span', { style: 'font-size:11px;color:#86868b;', text: 'pasa por aquí · corte o sangrado' }),
        crearEl(
          'div',
          { style: 'display:flex;gap:12px;margin-top:6px;font-size:12px;color:#1d1d1f;' },
          radio('corte', 'Corte', true),
          radio('sangrado', 'Sangrado', false)
        ),
        crearEl(
          'div',
          {
            id: `fibras-${x.cable_id}`,
            style: 'display:none;margin-top:6px;max-height:130px;overflow:auto;border-top:1px dashed #d1d1d6;padding-top:6px;',
          },
          crearEl('div', {
            style: 'font-size:10.5px;color:#86868b;margin-bottom:4px;',
            text: 'Fibras que se PICAN (las demás siguen de paso)',
          }),
          ...(fibras.length
            ? fibras
            : [crearEl('div', { style: 'font-size:11px;color:#86868b;', text: '(el cable no declara hilos)' })])
        ),
        crearEl(
          'div',
          { style: 'display:flex;gap:6px;margin-top:8px;' },
          crearEl('button', {
            type: 'button',
            class: 'btn-cable-sangrar-continuo',
            id: `sangrar-${x.cable_id}`,
            'data-cable-id': x.cable_id,
            style: 'padding:6px 10px;background:#10b981;color:white;border:none;border-radius:6px;cursor:pointer;font-size:11.5px;flex:1;',
            text: 'Sangrar cable',
          }),
          crearEl('button', {
            type: 'button',
            class: 'btn-cable-aplicar',
            id: `aplicar-${x.cable_id}`,
            'data-cable-id': x.cable_id,
            style: 'padding:6px 10px;background:#1d68bd;color:white;border:none;border-radius:6px;cursor:pointer;font-size:11.5px;flex:1;',
            text: 'Dividir cable',
          })
        )
      )
    }

    const totalCablesProyecto = Number(deps.getDatos()?.cables_proyecto_total || 0)
    const mensajeVacio =
      totalCablesProyecto === 0
        ? 'El proyecto no tiene ningún cable todavía. Créalo primero en el mapa con la herramienta de cable y luego vuelve a este diagrama.'
        : 'Hay cables en el proyecto, pero ninguno pasa por el poste de esta caja. Colócala sobre un poste por el que pase o termine un cable.'
    const listaNodos = cand.length
      ? cand.map(buildCard)
      : [crearEl('div', { style: 'font-size:12.5px;color:#86868b;', text: mensajeVacio })]

    picker.replaceChildren(
      crearEl('h4', { style: 'margin:0 0 12px;color:#1e293b;font-size:14px;', text: `Agregar cable de ${ladoTxt}` }),
      ...listaNodos,
      crearEl(
        'div',
        { style: 'display:flex;justify-content:flex-end;margin-top:6px;' },
        crearEl('button', {
          type: 'button',
          id: 'diag-cable-cancel',
          style: 'padding:6px 12px;border:1px solid #ccc;background:white;border-radius:6px;cursor:pointer;',
          text: 'Cerrar',
        })
      )
    )
    picker.style.display = 'block'

    const pickerRef = picker
    cand.forEach((x) => {
      const nodo = document.getElementById(`diag-cable-cand-${x.cable_id}`)
      if (!nodo) return
      if (x.accion !== 'dividir') {
        nodo.onclick = async () => {
          pickerRef.style.display = 'none'
          await anclarExtremoAqui(Number(x.cable_id), x.extremo, lado)
        }
        return
      }
      const btnSangrar = document.getElementById(`sangrar-${x.cable_id}`)
      if (btnSangrar) {
        btnSangrar.onclick = async () => {
          pickerRef.style.display = 'none'
          await sangrarCableAqui(Number(x.cable_id))
        }
      }
      const btn = document.getElementById(`aplicar-${x.cable_id}`)
      if (btn) {
        btn.onclick = async () => {
          const modo = String(leerModo(x.cable_id)).toLowerCase() === 'sangrado' ? 'sangrado' : 'corte'
          const ids: Array<number | string> = []
          ;(x.fibras || []).forEach((f) => {
            const cb = document.getElementById(`chk-${f.id}`) as HTMLInputElement | null
            if (cb && cb.checked) ids.push(f.id)
          })
          if (modo === 'sangrado' && !ids.length) {
            aviso('Marca al menos una fibra para sangrar (o elige CORTE)', 'error')
            return
          }
          pickerRef.style.display = 'none'
          await dividirCableAqui(Number(x.cable_id), { modo, fibras: ids, lado })
        }
      }
    })
    const cancel = document.getElementById('diag-cable-cancel')
    if (cancel) {
      cancel.onclick = () => {
        pickerRef.style.display = 'none'
      }
    }
  }


  async function tiposDeAparato(categoria: string): Promise<TipoCatalogoDto[]> {
    const srv = getTiposService()
    if (!srv || typeof srv.getTipos !== 'function') return []
    try {
      const tipos = await srv.getTipos(categoria)
      return Array.isArray(tipos) ? tipos : []
    } catch (e) {
      console.warn('No se pudieron leer los tipos de', categoria, e)
      return []
    }
  }

  async function mostrarModalAgregarSplitter(categoria = 'splitter'): Promise<void> {
    const srv = getTiposService()
    if (!srv) return
    try {
      const cat = CATEGORIAS_APARATO.includes(categoria) ? categoria : 'splitter'
      const etiqueta = etiquetaAparato(cat)
      const tipos = await tiposDeAparato(cat)
      if (!tipos.length) {
        aviso(`No hay plantillas de ${etiqueta}. Crea una en el panel primero.`, 'error')
        if (typeof srv.openModal === 'function') srv.openModal(cat)
        return
      }

      const selCategoria = crearEl(
        'select',
        {
          id: 'diag-select-categoria',
          title: 'Tipo de aparato',
          style: 'width:100%; padding: 8px; margin-bottom: 8px; border-radius: 4px; border: 1px solid #ccc;',
        },
        ...CATEGORIAS_APARATO.map((c) =>
          crearEl('option', { value: c, selected: c === cat, text: etiquetaAparato(c) })
        )
      )
      const selPlantilla = crearEl(
        'select',
        {
          id: 'diag-select-splitter',
          style: 'width:100%; padding: 8px; margin-bottom: 10px; border-radius: 4px; border: 1px solid #ccc;',
        },
        ...tipos.map((t) =>
          crearEl('option', { value: t.id, text: `${t.nombre_id || ''}${sufijoTipo(cat, t)}` })
        )
      )

      let picker = document.getElementById('diag-splitter-picker')
      if (!picker) {
        picker = document.createElement('div')
        picker.id = 'diag-splitter-picker'
        picker.style.cssText =
          'position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:white; padding:20px; box-shadow:0 10px 30px rgba(0,0,0,0.5); z-index:120000; border-radius:8px; width:300px; font-family: Inter, sans-serif;'
        picker.addEventListener('click', (e) => e.stopPropagation())
        picker.addEventListener('mousedown', (e) => e.stopPropagation())
        document.body.appendChild(picker)
      }

      picker.replaceChildren(
        crearEl('h4', { style: 'margin-top:0; margin-bottom:15px; color:#1e293b;', text: `Añadir ${etiqueta} al Nodo` }),
        selCategoria,
        selPlantilla,
        crearEl(
          'div',
          { style: 'display:flex; gap:10px; justify-content:flex-end; margin-top:15px;' },
          crearEl('button', {
            type: 'button',
            class: 'btn-secondary',
            'data-diag-picker-close': '1',
            style: 'padding: 6px 12px; border: 1px solid #ccc; background: white; border-radius: 4px; cursor: pointer;',
            text: 'Cancelar',
          }),
          crearEl('button', {
            type: 'button',
            class: 'btn-primary',
            id: 'btn-diag-confirm-splitter',
            style: 'padding: 6px 12px; background: #1d68bd; color: white; border: none; border-radius: 4px; cursor: pointer;',
            text: 'Añadir',
          })
        )
      )
      picker.style.display = 'block'

      const pickerRef = picker
      const selCat = document.getElementById('diag-select-categoria') as HTMLSelectElement | null
      if (selCat) {
        selCat.onchange = () => {
          const nueva = selCat.value
          pickerRef.style.display = 'none'
          void mostrarModalAgregarSplitter(nueva)
        }
      }

      const confirmBtn = document.getElementById('btn-diag-confirm-splitter')
      if (confirmBtn) {
        confirmBtn.onclick = async () => {
          const sel = document.getElementById('diag-select-splitter') as HTMLSelectElement | null
          const tipoId = sel?.value || ''
          pickerRef.style.display = 'none'
          if (!tipoId) {
            aviso(`Elige el tipo de ${etiqueta.toLowerCase()} para poder añadirlo`, 'error')
            return
          }
          try {
            const res = await fetch(apiUrl(`/api/elementos/${deps.getBoxId()}/dispositivos`), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tipo: cat, tipo_id: Number(tipoId) }),
            })
            if (!res.ok) {
              const err = (await res.json().catch(() => ({}))) as { detail?: string }
              aviso(err.detail || `Error al añadir el ${etiqueta.toLowerCase()}`, 'error')
              return
            }
            await cargar()
            encuadrar()
            marcarCambio()
            aviso(`${etiqueta} añadido correctamente`, 'success')
          } catch {
            aviso('Error de red al añadir el aparato', 'error')
          }
        }
      }
    } catch (e) {
      console.warn('Error cargando tipos de splitter', e)
    }
  }

  /* ---- HERRAMIENTA OTDR DEL DIAGRAMA LOGICO ---- */

  return {
    dividirCableAqui,
    sangrarCableAqui,
    anclarExtremoAqui,
    cambiarLadoCable,
    candidatosDeLado,
    leerModo,
    mostrarModalAgregarCable,
    tiposDeAparato,
    mostrarModalAgregarSplitter,
  }
}
