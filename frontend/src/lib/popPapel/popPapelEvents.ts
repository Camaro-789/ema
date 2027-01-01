/**
 * popPapelEvents.ts
 * Enlaces de eventos interactivos (controles V7, pan/zoom, arrastre de tarjetas
 * y waypoints, herramientas de corte/fusión/linterna y menús contextuales) del
 * papel dinámico de Caja/Manga.
 */
import { legacyContext } from '@/lib/legacy/registry'
import { FTTHMapa } from '@/lib/map/mapa'
import { currentProject } from '@/lib/project/currentProject'
import { applyCursor, getCursor, resolveDiagramToolCursor } from '@/lib/ui/cursors'
import { createUiIcon } from '@/lib/ui/icons'
import { showToast } from '@/lib/ui/toast'
import { apiUrl, popEl, type OzOverlayController } from './domHelpers'
import type { PopPapelState } from './domTypes'
import type { crearConexionesCaja } from './conexiones'
import type { crearPanelDerechoV7 } from './panelDerecho'
import { soltarAnclasAutoMapa } from './popPapelPure'
import type { EtiquetaCatalogoItem, LienzoServidorDto, Pos2D, TorchTraceState, UndoAction } from './types'

interface InspectorServiceApi {
  abrir?: (id: number | string, opts?: Record<string, unknown>) => Promise<void> | void
}

interface LuzGlobalApi {
  getEstado?: () => TorchTraceState | null | undefined
  activar?: (trace: TorchTraceState) => void
  apagar?: () => void
}

function getFibraInspector(): InspectorServiceApi | null {
  const s = legacyContext.services.fibraInspector
  return s && typeof s === 'object' ? (s as InspectorServiceApi) : null
}

function getLuzGlobal(): LuzGlobalApi | null {
  const m = legacyContext.modules.FTTHLuzGlobal
  return m && typeof m === 'object' ? (m as LuzGlobalApi) : null
}

function getConnKeysList(keys: Set<string> | string[] | undefined): string[] {
  if (!keys) return []
  return Array.isArray(keys) ? keys : Array.from(keys)
}

export interface PopPapelEventsDeps {
  state: PopPapelState
  overlays: OzOverlayController
  conexiones: ReturnType<typeof crearConexionesCaja>
  panelV7: ReturnType<typeof crearPanelDerechoV7>
  mostrarAviso: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void
  lienzoPapel: () => LienzoServidorDto | null
  guardarLienzo: (lienzo: LienzoServidorDto | null) => Promise<boolean>
  guardarEstadoCaja: () => void
  actualizarBotonesUndoRedo: () => void
  pushUndo: (action: UndoAction) => void
  setZoom: (value: number, anchorClientPoint?: { clientX?: number; clientY?: number }) => void
  cargarNodo: () => Promise<void>
  ejecutarUndo: () => Promise<void>
  ejecutarRedo: () => Promise<void>
  autoLayoutDiagram: () => void
  actualizarCable: (cableId: number, payload: Record<string, unknown>) => Promise<unknown>
  borrarCable: (cableId: number, cableSide?: string, cableKey?: string) => Promise<void>
  borrarDispositivo: (deviceId: number) => Promise<void>
  editarDispositivo: (deviceId: number | string) => Promise<void>
  mostrarSelectorSplitter: () => void
  mostrarSelectorCable: (lado: string) => Promise<void>
  mostrarSelectorEquipo: () => void
  render: () => void
  cerrar: () => void
}

export function createPopPapelEvents(deps: PopPapelEventsDeps): {
  bindV7Controls: () => void
  bind: () => void
} {
  const {
    state,
    overlays,
    conexiones,
    panelV7,
    mostrarAviso,
    lienzoPapel,
    guardarLienzo,
    guardarEstadoCaja,
    actualizarBotonesUndoRedo,
    pushUndo,
    setZoom,
    cargarNodo,
    ejecutarUndo,
    ejecutarRedo,
    autoLayoutDiagram,
    actualizarCable,
    borrarCable,
    borrarDispositivo,
    editarDispositivo,
    mostrarSelectorSplitter,
    mostrarSelectorCable,
    mostrarSelectorEquipo,
    render,
    cerrar,
  } = deps

  const sincronizarCursorPapel = (): void => {
    const m = state.modal
    if (!m) return
    const world = m.querySelector<HTMLElement>('#pop-paper-world')
    if (state.torchDirection) {
      applyCursor(world, null)
      m.style.removeProperty('--ftth-cursor-active-tool')
      return
    }
    const cursorTool = state.dragging?.element
      ? 'mover'
      : state.connectionSelection
        ? 'conectar'
        : resolveDiagramToolCursor(state.activeTool)
    if (cursorTool) {
      m.style.setProperty('--ftth-cursor-active-tool', getCursor(cursorTool))
    } else {
      m.style.removeProperty('--ftth-cursor-active-tool')
    }
    applyCursor(world, cursorTool)
  }

  function bindV7Controls(): void {
    const m = state.modal
    if (!m) return
    const winEl = m.querySelector<HTMLElement>('#oz-v7-main-win')

    m.querySelectorAll('[data-action="v7-toggle-max"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!winEl) return
        const rect = winEl.getBoundingClientRect()
        const isCurrentlyLarge =
          state.isWinMaximized ||
          (rect.width >= window.innerWidth * 0.85 && rect.height >= window.innerHeight * 0.8)
        if (isCurrentlyLarge) {
          state.isWinMaximized = false
          winEl.classList.remove('is-maximized')
          const targetW =
            state.savedWinRect && state.savedWinRect.w < window.innerWidth * 0.85
              ? state.savedWinRect.w
              : Math.max(240, Math.round(window.innerWidth * 0.55))
          const targetH =
            state.savedWinRect && state.savedWinRect.h < window.innerHeight * 0.8
              ? state.savedWinRect.h
              : Math.max(180, Math.round(window.innerHeight * 0.55))
          state.savedWinRect = { w: targetW, h: targetH }
          winEl.style.width = `${targetW}px`
          winEl.style.height = `${targetH}px`
        } else {
          state.savedWinRect = { w: Math.round(rect.width), h: Math.round(rect.height) }
          state.isWinMaximized = true
          winEl.classList.add('is-maximized')
          winEl.style.width = ''
          winEl.style.height = ''
          winEl.style.transform = ''
        }
        requestAnimationFrame(() => conexiones.dibujarConexiones())
      })
    })

    const headerBar = m.querySelector<HTMLElement>('.oz-v7-header')
    if (headerBar && winEl) {
      let winDrag: { sx: number; sy: number; tx: number; ty: number } | null = null
      headerBar.addEventListener('pointerdown', (e) => {
        const target = e.target as Element | null
        if (target?.closest('button, input, select, textarea') || state.isWinMaximized) return
        e.preventDefault()
        winDrag = {
          sx: e.clientX,
          sy: e.clientY,
          tx: Number(winEl.dataset.tx || 0),
          ty: Number(winEl.dataset.ty || 0),
        }
        try {
          headerBar.setPointerCapture(e.pointerId)
        } catch {
          // ignore
        }
        const onWinMove = (ev: PointerEvent) => {
          if (!winDrag) return
          const nx = winDrag.tx + (ev.clientX - winDrag.sx)
          const ny = winDrag.ty + (ev.clientY - winDrag.sy)
          winEl.dataset.tx = String(nx)
          winEl.dataset.ty = String(ny)
          winEl.style.transform = `translate(${nx}px, ${ny}px)`
        }
        const onWinUp = (ev: PointerEvent) => {
          winDrag = null
          window.removeEventListener('pointermove', onWinMove)
          window.removeEventListener('pointerup', onWinUp)
          try {
            headerBar.releasePointerCapture(ev.pointerId)
          } catch {
            // ignore
          }
        }
        window.addEventListener('pointermove', onWinMove)
        window.addEventListener('pointerup', onWinUp)
      })
    }

    m.querySelectorAll<HTMLElement>('[data-v7-resize]').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        if (!winEl) return
        e.preventDefault()
        e.stopPropagation()
        const startRect = winEl.getBoundingClientRect()
        if (state.isWinMaximized) {
          state.isWinMaximized = false
          winEl.classList.remove('is-maximized')
        }
        winEl.style.width = `${Math.round(startRect.width)}px`
        winEl.style.height = `${Math.round(startRect.height)}px`
        const dir = handle.dataset.v7Resize || ''
        const startX = e.clientX
        const startY = e.clientY
        try {
          handle.setPointerCapture(e.pointerId)
        } catch {
          // ignore
        }
        const onMove = (ev: PointerEvent) => {
          const dx = ev.clientX - startX
          const dy = ev.clientY - startY
          let newW = startRect.width
          let newH = startRect.height
          if (dir.includes('e')) newW = startRect.width + dx * 2
          if (dir.includes('w')) newW = startRect.width - dx * 2
          if (dir.includes('s')) newH = startRect.height + dy * 2
          if (dir.includes('n')) newH = startRect.height - dy * 2
          const minW = Math.max(180, Math.round(window.innerWidth * 0.18))
          const minH = Math.max(120, Math.round(window.innerHeight * 0.18))
          newW = Math.max(minW, Math.min(window.innerWidth - 8, Math.round(newW)))
          newH = Math.max(minH, Math.min(window.innerHeight - 8, Math.round(newH)))
          winEl.style.width = `${newW}px`
          winEl.style.height = `${newH}px`
          state.savedWinRect = { w: newW, h: newH }
          conexiones.dibujarConexiones()
        }
        const onUp = (ev: PointerEvent) => {
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', onUp)
          try {
            handle.releasePointerCapture(ev.pointerId)
          } catch {
            // ignore
          }
          conexiones.dibujarConexiones()
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
      })
    })

    m.querySelectorAll<HTMLElement>('[data-right-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        if (btn.dataset.rightTab) panelV7.abrirPestanaDerechaV7(btn.dataset.rightTab)
      })
    })
    m.querySelectorAll('[data-action="v7-close-drawer"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        panelV7.cerrarPanelDerechoV7()
      })
    })
    m.querySelectorAll('[data-action="v7-open-props-modal"], #oz-v7-btn-open-full-props').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (state.current?.id) void FTTHMapa.showPropertiesModalById(state.current.id)
      })
    })
    m.querySelector('#oz-v7-btn-save-props')?.addEventListener('click', async (e) => {
      e.preventDefault()
      e.stopPropagation()
      await panelV7.guardarPropiedadesCajaV7(false)
    })

    ;['#oz-v7-prop-nombre', '#oz-v7-prop-estado', '#oz-v7-prop-certificada', '#oz-v7-prop-obs'].forEach(
      (sel) => {
        const el = m.querySelector(sel)
        if (el) {
          el.addEventListener('change', () => panelV7.leerInputsPropiedadesCajaV7())
          el.addEventListener('input', () => panelV7.leerInputsPropiedadesCajaV7())
        }
      }
    )

    const tagSelect = m.querySelector<HTMLSelectElement>('#oz-v7-prop-tag-select')
    tagSelect?.addEventListener('change', () => {
      const val = tagSelect.value
      if (val && state.boxPropsData) {
        if (!state.boxPropsData.etiquetas.includes(val)) state.boxPropsData.etiquetas.push(val)
        panelV7.renderizarEtiquetasCajaV7()
      }
    })
    m.querySelector('#oz-v7-prop-tags-wrap')?.addEventListener('click', (e) => {
      const rem = (e.target as Element | null)?.closest<HTMLElement>('[data-v7-rem-tag]')
      if (rem && state.boxPropsData) {
        const tName = rem.dataset.v7RemTag
        state.boxPropsData.etiquetas = state.boxPropsData.etiquetas.filter((t) => t !== tName)
        panelV7.renderizarEtiquetasCajaV7()
      }
    })

    const btnNewTag = m.querySelector('#oz-v7-btn-new-tag')
    const newTagBox = m.querySelector<HTMLElement>('#oz-v7-new-tag-box')
    const inpNewTagName = m.querySelector<HTMLInputElement>('#oz-v7-new-tag-name')
    const inpNewTagColor = m.querySelector<HTMLInputElement>('#oz-v7-new-tag-color')
    if (btnNewTag && newTagBox) {
      btnNewTag.addEventListener('click', () => {
        newTagBox.style.display = newTagBox.style.display === 'none' ? 'flex' : 'none'
        if (newTagBox.style.display === 'flex' && inpNewTagName) inpNewTagName.focus()
      })
    }
    m.querySelector('#oz-v7-btn-tag-cancel')?.addEventListener('click', () => {
      if (newTagBox) newTagBox.style.display = 'none'
      if (inpNewTagName) inpNewTagName.value = ''
    })
    m.querySelector('#oz-v7-btn-tag-create')?.addEventListener('click', async () => {
      const nom = (inpNewTagName?.value || '').trim()
      if (!nom) return
      const col = inpNewTagColor?.value || '#0284c7'
      const pid = currentProject.getId() || state.nodeData?.nodo?.proyecto_id || 1
      try {
        const res = await fetch(apiUrl('/api/etiquetas'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre: nom, color: col, grupo: 'cajas', proyecto_id: pid }),
        })
        if (res.ok) {
          const creada = (await res.json()) as EtiquetaCatalogoItem & { nombre: string }
          state.boxCatalogoTags.push(creada)
          if (!state.boxPropsData) await panelV7.cargarDatosPanelDerechoV7()
          if (state.boxPropsData && !state.boxPropsData.etiquetas.includes(creada.nombre)) {
            state.boxPropsData.etiquetas.push(creada.nombre)
            state.boxPropsData.etiquetas_colores[creada.nombre] = creada.color || col
          }
          if (newTagBox) newTagBox.style.display = 'none'
          if (inpNewTagName) inpNewTagName.value = ''
          panelV7.renderizarEtiquetasCajaV7()
          await panelV7.guardarPropiedadesCajaV7(true)
          mostrarAviso(`Etiqueta "${creada.nombre}" creada y asignada.`, 'success')
        }
      } catch {
        mostrarAviso('No se pudo crear la etiqueta.', 'error')
      }
    })

    const inpImg = m.querySelector<HTMLInputElement>('#oz-v7-input-image')
    inpImg?.addEventListener('change', () => {
      const file = inpImg.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = async (ev) => {
        if (!state.boxPropsData) await panelV7.cargarDatosPanelDerechoV7()
        if (!state.boxPropsData) return
        state.boxPropsData.imagenes.unshift({
          id: `img_${Date.now()}`,
          nombre: file.name,
          fecha: new Date().toLocaleString(),
          dataUrl: typeof ev.target?.result === 'string' ? ev.target.result : '',
        })
        panelV7.renderizarImagenesCajaV7()
        await panelV7.guardarPropiedadesCajaV7(true)
        mostrarAviso(`Imagen "${file.name}" guardada en la caja.`, 'success')
        inpImg.value = ''
      }
      reader.readAsDataURL(file)
    })
    m.querySelector('#oz-v7-images-list')?.addEventListener('click', async (e) => {
      const delBtn = (e.target as Element | null)?.closest<HTMLElement>('[data-v7-del-img]')
      if (delBtn && state.boxPropsData) {
        const imgId = delBtn.dataset.v7DelImg
        state.boxPropsData.imagenes = state.boxPropsData.imagenes.filter((i) => String(i.id) !== String(imgId))
        panelV7.renderizarImagenesCajaV7()
        await panelV7.guardarPropiedadesCajaV7(true)
        mostrarAviso('Imagen eliminada.', 'info')
      }
    })

    const btnAddPend = m.querySelector('#oz-v7-btn-add-pending')
    const inpPend = m.querySelector<HTMLTextAreaElement>('#oz-v7-input-pending')
    btnAddPend?.addEventListener('click', async () => {
      const texto = (inpPend?.value || '').trim()
      if (!texto) {
        mostrarAviso('Escribe una descripción para el pendiente.', 'warning')
        return
      }
      if (!state.boxPropsData) await panelV7.cargarDatosPanelDerechoV7()
      if (!state.boxPropsData || !inpPend) return
      state.boxPropsData.pendientes.unshift({
        id: `pend_${Date.now()}`,
        texto,
        completado: false,
        fecha: new Date().toLocaleString(),
      })
      inpPend.value = ''
      panelV7.renderizarPendientesCajaV7()
      await panelV7.guardarPropiedadesCajaV7(true)
      mostrarAviso('Pendiente agregado y guardado.', 'success')
    })
    m.querySelector('#oz-v7-pending-list')?.addEventListener('click', async (e) => {
      const target = e.target as Element | null
      const tog = target?.closest<HTMLInputElement>('[data-v7-toggle-pend]')
      if (tog && state.boxPropsData) {
        const item = state.boxPropsData.pendientes.find((p) => String(p.id) === String(tog.dataset.v7TogglePend))
        if (item) {
          item.completado = Boolean(tog.checked)
          panelV7.renderizarPendientesCajaV7()
          await panelV7.guardarPropiedadesCajaV7(true)
        }
        return
      }
      const del = target?.closest<HTMLElement>('[data-v7-del-pend]')
      if (del && state.boxPropsData) {
        const pid = del.dataset.v7DelPend
        state.boxPropsData.pendientes = state.boxPropsData.pendientes.filter((p) => String(p.id) !== String(pid))
        panelV7.renderizarPendientesCajaV7()
        await panelV7.guardarPropiedadesCajaV7(true)
        mostrarAviso('Pendiente eliminado.', 'info')
      }
    })

    m.querySelectorAll('[data-action="v7-otdr-left"]').forEach((b) =>
      b.addEventListener('click', () => panelV7.mostrarModalOtdrV7('left'))
    )
    m.querySelectorAll('[data-action="v7-otdr-right"]').forEach((b) =>
      b.addEventListener('click', () => panelV7.mostrarModalOtdrV7('right'))
    )
    m.querySelectorAll('[data-action="v7-diag-left"]').forEach((b) =>
      b.addEventListener('click', () => {
        void panelV7.navegarDiagramaVecinoV7('left')
      })
    )
    m.querySelectorAll('[data-action="v7-diag-right"]').forEach((b) =>
      b.addEventListener('click', () => {
        void panelV7.navegarDiagramaVecinoV7('right')
      })
    )
    m.querySelectorAll('[data-action="v7-calc-power"]').forEach((b) =>
      b.addEventListener('click', () => {
        void panelV7.mostrarResumenPotenciaV7()
      })
    )
    m.querySelectorAll('[data-action="v7-fiber-ends"]').forEach((b) =>
      b.addEventListener('click', () => panelV7.mostrarInicioFinFibraV7())
    )
    m.querySelectorAll('[data-action="v7-import-menu"]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        m.querySelector('#oz-v7-import-dropdown')?.classList.toggle('hidden')
      })
    })
    m.querySelectorAll<HTMLElement>('[data-export-fmt]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        if (b.dataset.exportFmt) panelV7.exportarDiagramaCajaV7(b.dataset.exportFmt)
      })
    })

    m.querySelectorAll('[data-action="v7-qr"]').forEach((b) => {
      b.addEventListener('click', () => {
        mostrarAviso(
          `Código QR de la Caja #${state.current ? String(state.current.id) : ''} preparado para próxima fase.`,
          'info'
        )
      })
    })
    m.querySelectorAll('[data-action="v7-apply"]').forEach((b) => {
      b.addEventListener('click', async () => {
        guardarEstadoCaja()
        await guardarLienzo(lienzoPapel())
        await panelV7.guardarPropiedadesCajaV7(false)
      })
    })
    m.querySelectorAll('[data-action="v7-save-close"]').forEach((b) => {
      b.addEventListener('click', async () => {
        guardarEstadoCaja()
        await guardarLienzo(lienzoPapel())
        await panelV7.guardarPropiedadesCajaV7(false)
        cerrar()
      })
    })

    if (state.activeRightTab) void panelV7.cargarDatosPanelDerechoV7()
  }

  function bind(): void {
    const m = state.modal
    if (!m) return

    m.querySelectorAll<HTMLElement>('[data-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.tab) state.activeTab = button.dataset.tab
        guardarEstadoCaja()
        render()
      })
    })
    m.querySelectorAll('[data-action="close"]').forEach((button) => button.addEventListener('click', cerrar))
    m.querySelectorAll('[data-action="add-equipment"]').forEach((button) =>
      button.addEventListener('click', mostrarSelectorEquipo)
    )
    m.querySelectorAll<HTMLElement>('[data-matrix-cable]').forEach((button) =>
      button.addEventListener('click', () => {
        if (button.dataset.matrixCable) void mostrarSelectorCable(button.dataset.matrixCable)
      })
    )
    m.querySelectorAll<HTMLElement>('[data-edit-device]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        event.preventDefault()
        if (button.dataset.editDevice) void editarDispositivo(button.dataset.editDevice)
      })
    )
    m.querySelectorAll<HTMLElement>('[data-delete-device]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        void borrarDispositivo(Number(button.dataset.deleteDevice))
      })
    )
    m.querySelectorAll<HTMLElement>('[data-edit-cable]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        event.preventDefault()
        const cid = Number(button.dataset.editCable)
        if (cid) void getFibraInspector()?.abrir?.(cid)
      })
    )
    m.querySelectorAll<HTMLElement>('[data-delete-cable]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        void borrarCable(
          Number(button.dataset.deleteCable),
          button.dataset.cableSide,
          button.dataset.cableKey
        )
      })
    )
    m.querySelectorAll<HTMLElement>('[data-port-type]').forEach((point) =>
      point.addEventListener('click', (event) => {
        event.stopPropagation()
        if (state.torchDirection) {
          const trace = conexiones.trazarRutaOptica(point, state.torchDirection)
          if (trace) {
            state.activeTorchTrace = trace
            state.activeTorchKeys = new Set(getConnKeysList(trace.connKeys))
            getLuzGlobal()?.activar?.(trace)
            conexiones.dibujarConexiones()
            conexiones.consultarContinuidadExterna(trace)
            return
          }
        }
        void conexiones.manejarPuntoConexion(point)
      })
    )
    m.querySelectorAll('[data-action="lamp"]').forEach((button) =>
      button.addEventListener('click', () => {
        if (state.torchDirection) {
          state.torchDirection = null
          state.lampOn = false
          state.activeTorchKeys = new Set()
          state.activeTorchTrace = null
          getLuzGlobal()?.apagar?.()
        } else {
          state.torchDirection = 'right'
          state.lampOn = true
        }
        button.classList.toggle('is-on', state.lampOn)
        m.querySelectorAll<HTMLElement>('[data-tool="torch-left"], [data-tool="torch-right"]').forEach((item) =>
          item.classList.toggle('is-active', item.dataset.tool === `torch-${String(state.torchDirection)}`)
        )
        m.classList.remove('torching-left')
        m.classList.toggle('torching-right', state.torchDirection === 'right')
        sincronizarCursorPapel()
        conexiones.dibujarConexiones()
        mostrarAviso(
          state.torchDirection
            ? 'Linterna activa (hacia la derecha). Haz clic en un conector, puerto o fusión para proyectar la luz.'
            : 'Linterna apagada.',
          'info'
        )
      })
    )
    m.querySelectorAll('[data-action="zoom-in"]').forEach((button) =>
      button.addEventListener('click', () => setZoom(state.zoom + 0.1))
    )
    m.querySelectorAll('[data-action="zoom-out"]').forEach((button) =>
      button.addEventListener('click', () => setZoom(state.zoom - 0.1))
    )
    m.querySelectorAll('[data-action="empty-action"]').forEach((button) =>
      button.addEventListener('click', () => {
        showToast('La acción visual queda preparada para la fase de conexiones reales.', 'info')
      })
    )
    m.querySelectorAll('[data-action="auto-layout"]').forEach((button) =>
      button.addEventListener('click', autoLayoutDiagram)
    )

    m.querySelectorAll<HTMLElement>('[data-tool]').forEach((button) =>
      button.addEventListener('click', () => {
        const tool = button.dataset.tool || ''
        const labels: Record<string, string> = {
          'cable-salida': 'Agregar cable de salida',
          'cable-entrada': 'Agregar cable de entrada',
          splitter: 'Agregar splitter',
          cortar: 'Cortar conexión o elemento',
          fusion: 'Fusión / Conexión',
          select: 'Seleccionar',
          delete: 'Eliminar elemento',
          undo: 'Deshacer',
          redo: 'Rehacer',
          'torch-left': 'Pasar luz hacia la izquierda (Armario)',
          'torch-right': 'Pasar luz hacia la derecha (Clientes)',
        }
        if (tool === 'splitter') return mostrarSelectorSplitter()
        if (tool === 'switch') return panelV7.mostrarSelectorSwitch()
        if (tool === 'cable-entrada' || tool === 'cable-salida') {
          void mostrarSelectorCable(tool === 'cable-salida' ? 'salida' : 'entrada')
          return
        }
        if (tool === 'cortar' || tool === 'delete' || tool === 'fusion' || tool === 'select') {
          if (state.activeTool === tool) {
            state.activeTool = null
            button.classList.remove('is-active')
            m.classList.remove('modo-cortar-activo')
            sincronizarCursorPapel()
            mostrarAviso(`Herramienta ${tool} desactivada.`, 'info')
          } else {
            state.activeTool = tool
            m.querySelectorAll('[data-tool]').forEach((item) => item.classList.remove('is-active'))
            button.classList.add('is-active')
            m.classList.toggle('modo-cortar-activo', tool === 'cortar' || tool === 'delete')
            sincronizarCursorPapel()
            mostrarAviso(
              `${labels[tool] || tool} activa: haga clic en la conexión o elemento para operar.`,
              'info'
            )
          }
          return
        }
        if (tool === 'torch-left' || tool === 'torch-right') {
          const dir: 'left' | 'right' = tool === 'torch-left' ? 'left' : 'right'
          state.torchDirection = state.torchDirection === dir ? null : dir
          m.querySelectorAll<HTMLElement>('[data-tool="torch-left"], [data-tool="torch-right"]').forEach((item) =>
            item.classList.toggle('is-active', item.dataset.tool === `torch-${String(state.torchDirection)}`)
          )
          m.classList.toggle('torching-left', state.torchDirection === 'left')
          m.classList.toggle('torching-right', state.torchDirection === 'right')
          sincronizarCursorPapel()
          if (!state.torchDirection) {
            state.activeTorchKeys = new Set()
            state.activeTorchTrace = null
            getLuzGlobal()?.apagar?.()
          }
          conexiones.dibujarConexiones()
          mostrarAviso(
            state.torchDirection
              ? `Linterna ${state.torchDirection === 'left' ? 'izquierda (hacia origen)' : 'derecha (hacia clientes)'} activa. Haz clic en un hilo o puerto para fijar trazabilidad.`
              : 'Linterna apagada.',
            'info'
          )
          return
        }
        if (tool === 'undo') return void ejecutarUndo()
        if (tool === 'redo') return void ejecutarRedo()
        mostrarAviso(`${labels[tool] || tool}: lista.`, 'info')
      })
    )

    const world = m.querySelector<HTMLElement>('#pop-paper-world')
    const scrollContainer = m.querySelector<HTMLElement>('#pop-paper-dyn')
    scrollContainer?.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15
        setZoom(state.zoom * factor, { clientX: event.clientX, clientY: event.clientY })
      },
      { passive: false }
    )

    if (world) {
      sincronizarCursorPapel()
      world.addEventListener('pointerover', (event) => {
        if (!state.connectionSelection) return
        const portEl = (event.target as Element | null)?.closest<HTMLElement>('[data-port-type]')
        if (!portEl) return
        const prohibido =
          portEl === state.connectionSelection.element ||
          (portEl.dataset.portType === 'device' && portEl.classList.contains('is-occupied'))
        applyCursor(portEl, prohibido ? 'prohibido' : 'conectar')
      })
      world.addEventListener('pointerout', (event) => {
        const portEl = (event.target as Element | null)?.closest<HTMLElement>('[data-port-type]')
        if (portEl) applyCursor(portEl, null)
      })
      world.addEventListener('pointerdown', (event) => {
        const target = event.target as Element | null
        if (target?.closest('button, input, select, textarea')) return
        if (state.torchDirection) {
          const portOrRow = target?.closest(
            '[data-port-type], .pop-paper-cable-row, .pop-paper-cable-port, .pop-paper-port, path[data-conn-key], .conn-hit, .conn-handle-wrap'
          )
          if (portOrRow) {
            event.preventDefault()
            event.stopPropagation()
            const trace = conexiones.trazarRutaOptica(portOrRow, state.torchDirection)
            if (trace) {
              state.activeTorchTrace = trace
              state.activeTorchKeys = new Set(getConnKeysList(trace.connKeys))
              getLuzGlobal()?.activar?.(trace)
              conexiones.dibujarConexiones()
              conexiones.consultarContinuidadExterna(trace)
            }
            return
          }
        }
        if (target?.closest('[data-port-type]')) return
        const item = target?.closest<HTMLElement>('[data-drag-item]')
        if (item && !target?.closest('button, input, select, textarea, [data-port-type]')) {
          if (state.activeTool === 'delete') {
            event.preventDefault()
            event.stopPropagation()
            const kind = item.dataset.dragItem
            const itemId = Number(item.dataset.itemId)
            if (kind === 'cable') void borrarCable(itemId)
            else if (kind === 'device') void borrarDispositivo(itemId)
            return
          }
          state.dragging = {
            kind: item.dataset.dragItem === 'device' ? 'device' : 'cable',
            id: item.dataset.dragItem === 'device' ? Number(item.dataset.itemId) : item.dataset.itemId,
            cableId: item.dataset.cableId ? Number(item.dataset.cableId) : null,
            element: item,
            x: event.clientX,
            y: event.clientY,
            left: Number.parseFloat(item.style.left) || 0,
            top: Number.parseFloat(item.style.top) || 0,
          }
          item.classList.add('is-dragging')
          applyCursor(item, 'mover')
          applyCursor(world, 'mover')
          event.preventDefault()
          event.stopPropagation()
          world.setPointerCapture(event.pointerId)
          return
        }
        try {
          window.getSelection?.()?.removeAllRanges()
        } catch {
          // ignore
        }
        event.preventDefault()
        const parent = world.parentElement
        state.dragging = {
          x: event.clientX,
          y: event.clientY,
          left: parent ? parent.scrollLeft : 0,
          top: parent ? parent.scrollTop : 0,
        }
        world.setPointerCapture(event.pointerId)
      })

      world.addEventListener('selectstart', (event) => {
        if (!(event.target as Element | null)?.closest('input, textarea')) event.preventDefault()
      })

      world.addEventListener('pointermove', (event) => {
        const d = state.dragging
        if (!d) return
        event.preventDefault()
        try {
          window.getSelection?.()?.removeAllRanges()
        } catch {
          // ignore
        }
        if (d.element) {
          const dx = (event.clientX - d.x) / state.zoom
          const dy = (event.clientY - d.y) / state.zoom
          const left = d.left + dx
          const top = d.top + dy
          d.element.style.left = `${left}px`
          d.element.style.top = `${top}px`
          if (d.kind === 'cable' && d.id != null) {
            state.cablePositions[String(d.id)] = { x: left, y: top }
            if (d.cableId) state.cablePositions[String(d.cableId)] = { x: left, y: top }
          } else if (d.kind === 'device' && d.id != null) {
            state.devicePositions[String(d.id)] = { x: left, y: top }
          }
          conexiones.dibujarConexiones()
          return
        }
        if (world.parentElement) {
          world.parentElement.scrollLeft = d.left - (event.clientX - d.x)
          world.parentElement.scrollTop = d.top - (event.clientY - d.y)
        }
      })

      world.addEventListener('pointerup', (event) => {
        const d = state.dragging
        if (d && !d.element) {
          const moved = Math.hypot((event.clientX || 0) - d.x, (event.clientY || 0) - d.y)
          const touched = (event.target as Element | null)?.closest(
            '[data-drag-item], [data-port-type], path[data-conn-key], .conn-hit, .conn-handle-wrap, .oz-v6-fus-badge, .pop-paper-cable, .pop-paper-device'
          )
          if (moved < 5 && !touched) {
            if (state.activeRightTab) panelV7.cerrarPanelDerechoV7()
            m.querySelector('#oz-v7-import-dropdown')?.classList.add('hidden')
          }
        }
        if (d?.element) {
          d.element.classList.remove('is-dragging')
          applyCursor(d.element, null)
          const posFinal: Pos2D = {
            x: Number.parseFloat(d.element.style.left) || 0,
            y: Number.parseFloat(d.element.style.top) || 0,
          }
          if (d.kind === 'cable' && d.id != null) {
            state.cablePositions[String(d.id)] = posFinal
            if (d.cableId) state.cablePositions[String(d.cableId)] = posFinal
          } else if (d.kind === 'device' && d.id != null) {
            state.devicePositions[String(d.id)] = posFinal
          }
          if (
            d.kind &&
            d.id != null &&
            (Math.abs(posFinal.x - d.left) > 1 || Math.abs(posFinal.y - d.top) > 1)
          ) {
            pushUndo({
              type: 'mover',
              kind: d.kind,
              id: d.id,
              cableId: d.cableId,
              oldPos: { x: d.left, y: d.top },
              newPos: { ...posFinal },
            })
          }
          soltarAnclasAutoMapa(state.connectionWaypoints)
          conexiones.dibujarConexiones()
          guardarEstadoCaja()
        } else if (d) {
          guardarEstadoCaja()
        }
        state.dragging = null
        sincronizarCursorPapel()
      })

      world.addEventListener('pointercancel', () => {
        if (state.dragging?.element) {
          state.dragging.element.classList.remove('is-dragging')
          applyCursor(state.dragging.element, null)
        }
        state.dragging = null
        sincronizarCursorPapel()
      })

      world.querySelectorAll<HTMLElement>('[data-toggle-buf]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation()
          const bKey = btn.dataset.toggleBuf
          if (!bKey) return
          if (state.closedBuffers.has(bKey)) state.closedBuffers.delete(bKey)
          else state.closedBuffers.add(bKey)
          guardarEstadoCaja()
          render()
        })
      })

      world.addEventListener('mouseover', (ev) => {
        const tipTarget = (ev.target as Element | null)?.closest<HTMLElement>('[data-oz-tip]')
        if (tipTarget) overlays.showOzTip(ev, tipTarget.dataset.ozTip)
      })
      world.addEventListener('mousemove', (ev) => {
        const tipTarget = (ev.target as Element | null)?.closest<HTMLElement>('[data-oz-tip]')
        if (tipTarget) overlays.showOzTip(ev, tipTarget.dataset.ozTip)
        else overlays.hideOzTip()
      })
      world.addEventListener('mouseleave', () => overlays.hideOzTip())

      world.addEventListener('contextmenu', (ev) => {
        const target = ev.target as Element | null
        const fusEl = target?.closest('.oz-v6-fus-badge, path[data-conn-key]')
        if (fusEl) {
          ev.preventDefault()
          ev.stopPropagation()
          overlays.hideOzTip()
          const k = fusEl.getAttribute('data-conn-key') || ''
          const empId = k.startsWith('emp_') ? Number(k.replace('emp_', '')) : null
          const emp = (state.nodeData?.empalmes || []).find(
            (item) => Number(item.id) === empId || `emp_${String(item.id ?? '')}` === k
          )
          if (emp) conexiones.mostrarPropiedadesFusion(emp, k)
          return
        }

        const splEl = target?.closest<HTMLElement>('.oz-v6-splitter')
        if (splEl) {
          ev.preventDefault()
          ev.stopPropagation()
          overlays.hideOzTip()
          const devId = Number(splEl.dataset.itemId)
          const dev = (state.nodeData?.dispositivos || []).find((d) => Number(d.id) === devId)
          if (!dev) return
          const menu = overlays.ensureOzCtx()
          menu.replaceChildren(
            popEl(
              'div',
              { class: 'oz-ctx-head' },
              popEl('span', { text: dev.serie || 'Splitter' }),
              popEl('span', { text: dev.division || '' })
            ),
            popEl(
              'div',
              { class: 'oz-ctx-item', attrs: { 'data-ctx': 'edit' } },
              createUiIcon('settings', { size: 16 }),
              ' Propiedades, Etiquetas y Potencia'
            ),
            popEl(
              'div',
              { class: 'oz-ctx-item', attrs: { 'data-ctx': 'light-l' } },
              createUiIcon('linterna-izq', { size: 16 }),
              ' Pasar luz hacia OLT (Izq)'
            ),
            popEl(
              'div',
              { class: 'oz-ctx-item', attrs: { 'data-ctx': 'light-r' } },
              createUiIcon('linterna-der', { size: 16 }),
              ' Pasar luz hacia Clientes (Der)'
            ),
            popEl(
              'div',
              { class: 'oz-ctx-item is-danger', attrs: { 'data-ctx': 'del' } },
              createUiIcon('trash', { size: 16 }),
              ' Eliminar Splitter'
            )
          )
          menu.style.left = `${Math.min(ev.clientX, window.innerWidth - 220)}px`
          menu.style.top = `${Math.min(ev.clientY, window.innerHeight - 190)}px`
          menu.classList.add('visible')
          const editBtn = menu.querySelector<HTMLElement>('[data-ctx="edit"]')
          if (editBtn) editBtn.onclick = () => { overlays.closeOzCtx(); void editarDispositivo(devId) }
          const lightL = menu.querySelector<HTMLElement>('[data-ctx="light-l"]')
          if (lightL) {
            lightL.onclick = () => {
              overlays.closeOzCtx()
              const pInEl = splEl.querySelector('.oz-v6-spl-in')
              if (pInEl) {
                const tr = conexiones.trazarRutaOptica(pInEl, 'left')
                if (tr) {
                  state.activeTorchTrace = tr
                  state.activeTorchKeys = new Set(getConnKeysList(tr.connKeys))
                  getLuzGlobal()?.activar?.(tr)
                  conexiones.dibujarConexiones()
                  conexiones.consultarContinuidadExterna(tr)
                }
              }
            }
          }
          const lightR = menu.querySelector<HTMLElement>('[data-ctx="light-r"]')
          if (lightR) {
            lightR.onclick = () => {
              overlays.closeOzCtx()
              const pInEl = splEl.querySelector('.oz-v6-spl-in')
              if (pInEl) {
                const tr = conexiones.trazarRutaOptica(pInEl, 'right')
                if (tr) {
                  state.activeTorchTrace = tr
                  state.activeTorchKeys = new Set(getConnKeysList(tr.connKeys))
                  getLuzGlobal()?.activar?.(tr)
                  conexiones.dibujarConexiones()
                  conexiones.consultarContinuidadExterna(tr)
                }
              }
            }
          }
          const delBtn = menu.querySelector<HTMLElement>('[data-ctx="del"]')
          if (delBtn) delBtn.onclick = () => { overlays.closeOzCtx(); void borrarDispositivo(devId) }
          return
        }

        const cabEl = target?.closest<HTMLElement>('.oz-v6-cable')
        if (cabEl) {
          ev.preventDefault()
          ev.stopPropagation()
          overlays.hideOzTip()
          const cId = Number(cabEl.dataset.cableId)
          const cSide = cabEl.dataset.cableSide || 'entrada'
          const cKey = cabEl.dataset.itemId
          const sampleHilo = (state.nodeData?.hilos || []).find(
            (h) => Number(h.cable_id) === cId && h.lado === cSide
          )
          const extremo = sampleHilo?.extremo ? String(sampleHilo.extremo).toUpperCase() : null
          const menu = overlays.ensureOzCtx()
          const nodosMenu: Node[] = [
            popEl(
              'div',
              { class: 'oz-ctx-head' },
              popEl('span', {
                text: (sampleHilo && typeof sampleHilo.cable === 'string' ? sampleHilo.cable : null) || `Cable #${cId}`,
              }),
              popEl('span', { text: cSide === 'entrada' ? 'Entrada (L)' : 'Salida (R)' })
            ),
            popEl(
              'div',
              { class: 'oz-ctx-item', attrs: { 'data-ctx': 'otdr-l' } },
              createUiIcon('otdr-left', { size: 16 }),
              ' OTDR hacia Izquierda (OLT)'
            ),
            popEl(
              'div',
              { class: 'oz-ctx-item', attrs: { 'data-ctx': 'otdr-r' } },
              createUiIcon('otdr-right', { size: 16 }),
              ' OTDR hacia Derecha (Clientes)'
            ),
            popEl(
              'div',
              { class: 'oz-ctx-item', attrs: { 'data-ctx': 'props' } },
              createUiIcon('settings', { size: 16 }),
              ' Propiedades de Fibra y Etiquetas'
            ),
          ]
          if (extremo) {
            nodosMenu.push(
              popEl('div', {
                class: 'oz-ctx-item',
                attrs: { 'data-ctx': 'flip' },
                text: `⇄ Cambiar a ${cSide === 'entrada' ? 'Salida (R)' : 'Entrada (L)'}`,
              })
            )
          }
          nodosMenu.push(
            popEl(
              'div',
              { class: 'oz-ctx-item is-danger', attrs: { 'data-ctx': 'del' } },
              createUiIcon('trash', { size: 16 }),
              ' Quitar cable de esta caja'
            )
          )
          menu.replaceChildren(...nodosMenu)
          menu.style.left = `${Math.min(ev.clientX, window.innerWidth - 220)}px`
          menu.style.top = `${Math.min(ev.clientY, window.innerHeight - 170)}px`
          menu.classList.add('visible')
          const otdrL = menu.querySelector<HTMLElement>('[data-ctx="otdr-l"]')
          if (otdrL) otdrL.onclick = () => { overlays.closeOzCtx(); panelV7.mostrarModalOtdrV7('left', cId) }
          const otdrR = menu.querySelector<HTMLElement>('[data-ctx="otdr-r"]')
          if (otdrR) otdrR.onclick = () => { overlays.closeOzCtx(); panelV7.mostrarModalOtdrV7('right', cId) }
          const propsBtn = menu.querySelector<HTMLElement>('[data-ctx="props"]')
          if (propsBtn) {
            propsBtn.onclick = () => {
              overlays.closeOzCtx()
              const fib = getFibraInspector()
              if (fib?.abrir) void fib.abrir(cId)
              else void FTTHMapa.showPropertiesModalById(cId)
            }
          }
          const flipBtn = menu.querySelector<HTMLElement>('[data-ctx="flip"]')
          if (flipBtn && extremo) {
            flipBtn.onclick = async () => {
              overlays.closeOzCtx()
              const nuevoLado = cSide === 'entrada' ? 'salida' : 'entrada'
              try {
                await actualizarCable(cId, { propiedades_instancia: { [`lado_${extremo}`]: nuevoLado } })
                await cargarNodo()
                mostrarAviso(`Cable cambiado a ${nuevoLado.toUpperCase()}.`, 'success')
              } catch (err) {
                mostrarAviso(
                  err instanceof Error ? err.message : 'No se pudo cambiar el lado del cable.',
                  'error'
                )
              }
            }
          }
          const delBtn = menu.querySelector<HTMLElement>('[data-ctx="del"]')
          if (delBtn) delBtn.onclick = () => { overlays.closeOzCtx(); void borrarCable(cId, cSide, cKey) }
        }
      })
    }

    bindV7Controls()
    actualizarBotonesUndoRedo()
  }

  return { bindV7Controls, bind }
}
