/**
 * diagramaCablesModals.ts
 * Operaciones de cables (dividir, sangrar, anclar, cambiar lado) y modales
 * de alta de cables y aparatos (splitters/equipos) del diagrama lógico.
 */
import { legacyContext } from '@/lib/legacy/registry'
import { CATEGORIAS_APARATO, etiquetaAparato, sufijoTipo } from './diagramaPure'
import {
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
    const totalCablesProyecto = Number(deps.getDatos()?.cables_proyecto_total || 0)
    const mensajeVacio =
      totalCablesProyecto === 0
        ? 'El proyecto no tiene ningún cable todavía. Créalo primero en el mapa con la herramienta de cable y luego vuelve a este diagrama.'
        : 'Hay cables en el proyecto, pero ninguno pasa por el poste de esta caja. Colócala sobre un poste por el que pase o termine un cable.'
    const ui = legacyContext.services.ui as {
      openDiagramaCablePicker?: (
        payload: import('./cablePickerTypes').DiagramaCablePickerPayload
      ) => void
    }
    if (typeof ui.openDiagramaCablePicker !== 'function') return
    ui.openDiagramaCablePicker({
      ladoTxt,
      mensajeVacio,
      candidatos: cand.map((x) => ({
        cableId: Number(x.cable_id),
        nombre: x.nombre || `Cable #${x.cable_id}`,
        extremo: x.extremo ? String(x.extremo).toUpperCase() : '',
        accion: x.accion === 'dividir' ? 'dividir' : 'asignar',
        fibras: (x.fibras || []).map((f) => ({
          id: f.id,
          nombre: f.nombre || '',
          colorHex: f.color_hex || '#888',
        })),
      })),
      onAsignar: (cableId, extremo) => {
        void anclarExtremoAqui(Number(cableId), extremo, lado)
      },
      onSangrar: (cableId) => {
        void sangrarCableAqui(Number(cableId))
      },
      onDividir: (cableId, modo, fibras) => {
        if (modo === 'sangrado' && !fibras.length) {
          aviso('Marca al menos una fibra para sangrar (o elige CORTE)', 'error')
          return false
        }
        void dividirCableAqui(Number(cableId), { modo, fibras, lado })
        return true
      },
    })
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

      const ui = legacyContext.services.ui as {
        openDiagramaSplitterPicker?: (
          payload: import('./splitterPickerTypes').DiagramaSplitterPickerPayload
        ) => void
      }
      if (typeof ui.openDiagramaSplitterPicker !== 'function') return
      ui.openDiagramaSplitterPicker({
        categoria: cat,
        etiqueta,
        categorias: CATEGORIAS_APARATO.map((c) => ({ value: c, label: etiquetaAparato(c) })),
        tipos: tipos.map((t) => ({
          id: t.id,
          label: `${t.nombre_id || ''}${sufijoTipo(cat, t)}`,
        })),
        onCategoriaChange: (nueva) => {
          void mostrarModalAgregarSplitter(nueva)
        },
        onSubmit: (tipoId) => {
          void (async () => {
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
          })()
        },
      })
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
