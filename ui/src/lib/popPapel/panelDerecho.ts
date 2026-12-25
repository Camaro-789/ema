/**
 * panelDerecho.ts
 * Panel lateral V7 de Caja/Manga: propiedades, historial, etiquetas, imágenes,
 * pendientes, selector de switch, modal de información, OTDR, navegación a
 * vecino, resumen de potencia PON, inicio/fin de fibra y exportación PNG/PDF.
 */
import { legacyContext } from '@/lib/legacy/registry'
import { FTTHMapa } from '@/lib/map/mapa'
import { currentProject } from '@/lib/project/currentProject'
import { apiUrl, popEl, popOpt } from './domHelpers'
import { agruparCablesDeNodo, tituloCategoria } from './popPapelPure'
import type {
  CatalogoTipoItem,
  EtiquetaCatalogoItem,
  ImagenCajaItem,
  PendienteCajaItem,
} from './types'
import type { PopPapelHooks, PopPapelState } from './domTypes'

interface HistorialItem {
  usuario?: string
  user?: string
  accion?: string
  action?: string
  tipo?: string
  fecha?: string
  created_at?: string
  cambiado_en?: string
  detalle?: unknown
  actualizacion?: unknown
  descripcion?: unknown
}

interface TiposServiceApi {
  getTipos?: (categoria: string) => Promise<CatalogoTipoItem[]>
}

function getTiposService(): TiposServiceApi | null {
  const s = legacyContext.services.tipos
  return s && typeof s === 'object' ? (s as TiposServiceApi) : null
}

export function crearPanelDerechoV7(state: PopPapelState, hooks: PopPapelHooks) {
  function cerrarPanelDerechoV7(): void {
    state.activeRightTab = null
    if (!state.modal) return
    state.modal.querySelector('#oz-v7-right-drawer')?.classList.add('is-closed')
    state.modal.querySelectorAll('[data-right-tab]').forEach((b) => b.classList.remove('is-active'))
  }

  function abrirPestanaDerechaV7(tabName: string): void {
    if (!state.modal) return
    const drawer = state.modal.querySelector('#oz-v7-right-drawer')
    if (state.activeRightTab === tabName && drawer && !drawer.classList.contains('is-closed')) {
      cerrarPanelDerechoV7()
      return
    }
    state.activeRightTab = tabName
    drawer?.classList.remove('is-closed')
    state.modal.querySelectorAll<HTMLElement>('[data-right-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.rightTab === tabName)
    })
    const titles: Record<string, string> = {
      props: '⠿ PROPIEDADES DE CAJA',
      history: '⠿ HISTORIAL DE MODIFICACIONES',
      images: '⠿ CARGAR IMÁGENES',
      pending: '⠿ PENDIENTES DE CAJA',
    }
    const eyebrow = state.modal.querySelector('#oz-v7-drawer-eyebrow')
    if (eyebrow) eyebrow.textContent = titles[tabName] || '⠿ PANEL DE CAJA'
    for (const k of ['props', 'history', 'images', 'pending']) {
      state.modal.querySelector(`#oz-v7-pane-${k}`)?.classList.toggle('hidden', k !== tabName)
    }
    void cargarDatosPanelDerechoV7()
  }

  async function cargarDatosPanelDerechoV7(forceFetch = false): Promise<void> {
    if (!state.current || !state.current.id || !state.modal) return
    const pid = currentProject.getId() || state.nodeData?.nodo?.proyecto_id || 1
    if (!state.boxPropsData || state.boxPropsData._elemId !== state.current.id || forceFetch) {
      let elemProps: Record<string, unknown> = state.nodeData?.nodo?.propiedades_instancia || {}
      let tipoNom = state.current.tipoNombre || tituloCategoria(state.current.categoria)
      let tipoIdActual: number | string | null = state.nodeData?.nodo?.tipo_id ?? null
      try {
        const [eRes, tRes] = await Promise.all([
          fetch(apiUrl(`/api/elementos/${state.current.id}`)),
          fetch(apiUrl(`/api/etiquetas?grupo=cajas&proyecto_id=${String(pid)}`)),
        ])
        if (eRes.ok) {
          const feat = (await eRes.json()) as {
            properties?: {
              propiedades_instancia?: Record<string, unknown>
              tipo_nombre?: string
              tipo_id?: number | string | null
            }
          }
          const fp = feat.properties || {}
          elemProps = fp.propiedades_instancia || elemProps
          tipoNom = fp.tipo_nombre || tipoNom
          tipoIdActual = fp.tipo_id ?? tipoIdActual
        }
        if (tRes.ok) {
          const tagsArr = (await tRes.json()) as unknown
          if (Array.isArray(tagsArr)) state.boxCatalogoTags = tagsArr as EtiquetaCatalogoItem[]
        }
      } catch (e) {
        console.warn('Error cargando propiedades de caja v7:', e)
      }
      const rawTags = Array.isArray(elemProps.etiquetas)
        ? elemProps.etiquetas.map((t) => String(t))
        : elemProps.etiqueta
          ? [String(elemProps.etiqueta)]
          : []
      state.boxPropsData = {
        _elemId: state.current.id,
        tipo_id: tipoIdActual,
        nombre: String(
          elemProps.nombre ||
            elemProps.name ||
            state.nodeData?.nodo?.nombre ||
            tipoNom ||
            `Caja #${state.current.id}`
        ),
        tipo: String(tipoNom),
        instalacion: String(elemProps.instalacion || 'Aérea / Poste'),
        estado: String(elemProps.estado_implantacion || elemProps.estado || 'Implantado'),
        certificada: elemProps.certificada !== false,
        etiquetas: rawTags,
        etiquetas_colores: (elemProps.etiquetas_colores as Record<string, string>) || {},
        observaciones: String(elemProps.observaciones || ''),
        imagenes: Array.isArray(elemProps.imagenes) ? ([...elemProps.imagenes] as ImagenCajaItem[]) : [],
        pendientes: Array.isArray(elemProps.pendientes) ? ([...elemProps.pendientes] as PendienteCajaItem[]) : [],
      }
    }

    const inpNombre = state.modal.querySelector<HTMLInputElement>('#oz-v7-prop-nombre')
    const inpTipo = state.modal.querySelector<HTMLSelectElement>('#oz-v7-prop-tipo')
    const inpInst = state.modal.querySelector<HTMLInputElement>('#oz-v7-prop-instalacion')
    const selEstado = state.modal.querySelector<HTMLSelectElement>('#oz-v7-prop-estado')
    const chkCert = state.modal.querySelector<HTMLInputElement>('#oz-v7-prop-certificada')
    const txtObs = state.modal.querySelector<HTMLTextAreaElement>('#oz-v7-prop-obs')
    const drawerTitle = state.modal.querySelector('#oz-v7-drawer-title')
    const headerTitle = state.modal.querySelector('#oz-v7-header-title')

    const box = state.boxPropsData
    if (inpNombre) inpNombre.value = box.nombre || ''
    if (inpTipo) {
      const cat = state.current.categoria || 'cajanap'
      const urlTipos = apiUrl(`/api/tipos/${cat}?proyecto_id=${String(pid)}`)
      fetch(urlTipos)
        .then((r) => (r.ok ? r.json() : []))
        .then((tipos: unknown) => {
          const list = Array.isArray(tipos) ? (tipos as CatalogoTipoItem[]) : []
          inpTipo.replaceChildren(
            ...list.map((t) => popOpt(t.id, t.nombre_id || t.nombre || `Tipo #${t.id}`, false))
          )
          if (box.tipo_id) {
            inpTipo.value = String(box.tipo_id)
          } else {
            const match = list.find(
              (t) => String(t.nombre_id || '').toLowerCase() === box.tipo.toLowerCase()
            )
            if (match) inpTipo.value = String(match.id)
          }
        })
        .catch((err: unknown) => console.warn('Error cargando catálogo de tipos:', err))
    }
    if (inpInst) inpInst.value = box.instalacion || 'Aérea / Poste'
    if (selEstado) selEstado.value = box.estado || 'Implantado'
    if (chkCert) chkCert.checked = Boolean(box.certificada)
    if (txtObs) txtObs.value = box.observaciones || ''
    if (drawerTitle && box.nombre) drawerTitle.textContent = box.nombre
    if (headerTitle && box.nombre) headerTitle.textContent = box.nombre

    renderizarEtiquetasCajaV7()
    renderizarImagenesCajaV7()
    renderizarPendientesCajaV7()
    void renderizarHistorialCajaV7()
  }

  async function renderizarHistorialCajaV7(): Promise<void> {
    if (!state.modal || !state.current || !state.current.id) return
    const listEl = state.modal.querySelector('#oz-v7-history-list')
    if (!listEl) return
    let entries: HistorialItem[] = []
    try {
      const res = await fetch(apiUrl(`/api/elementos/${state.current.id}/historial`))
      if (res.ok) {
        const data = (await res.json()) as unknown
        if (Array.isArray(data)) entries = data as HistorialItem[]
      }
    } catch {
      // fallback vacío
    }

    if (!entries.length) {
      entries = [
        {
          usuario: 'admin',
          accion: 'Actualización de Caja / Diagrama',
          fecha: new Date().toLocaleString(),
          detalle: `${state.boxPropsData?.nombre || `Caja #${state.current.id}`} · Estado: ${state.boxPropsData?.estado || 'Implantado'}`,
        },
      ]
    }

    const fragHist = document.createDocumentFragment()
    entries.slice(0, 15).forEach((item) => {
      const user = item.usuario || item.user || 'admin'
      const acc = item.accion || item.action || item.tipo || 'Modificación'
      const fec = item.fecha || item.created_at || item.cambiado_en || ''
      const det = item.detalle || item.actualizacion || item.descripcion || ''
      const card = popEl(
        'div',
        {
          style:
            'padding:8px 10px; background:#f8fafc; border:1px solid #cbd5e1; border-left:3px solid #0284c7; margin-bottom:6px;',
        },
        popEl(
          'div',
          { style: 'display:flex; justify-content:space-between; align-items:center; gap:6px;' },
          popEl('span', { style: 'font-size:11px; font-weight:800; color:#0f172a;', text: acc }),
          popEl('span', {
            style: 'font-size:9.5px; font-weight:700; color:#0284c7; background:#e0f2fe; padding:1px 6px;',
            text: user,
          })
        )
      )
      if (det) {
        card.append(
          popEl('div', {
            style: 'font-size:10.5px; color:#334155; margin-top:3px;',
            text: typeof det === 'object' ? JSON.stringify(det) : String(det),
          })
        )
      }
      if (fec) {
        card.append(
          popEl('div', { style: 'font-size:9.5px; color:#64748b; margin-top:3px;', text: `🕒 ${fec}` })
        )
      }
      fragHist.appendChild(card)
    })
    listEl.replaceChildren(fragHist)
  }

  function renderizarEtiquetasCajaV7(): void {
    if (!state.modal || !state.boxPropsData) return
    const wrap = state.modal.querySelector('#oz-v7-prop-tags-wrap')
    const sel = state.modal.querySelector('#oz-v7-prop-tag-select')
    if (!wrap || !sel) return

    const tags = state.boxPropsData.etiquetas || []
    if (!tags.length) {
      wrap.replaceChildren(
        popEl('span', {
          style: 'color:#94a3b8; font-style:italic; font-size:11px;',
          text: 'Sin etiquetas asignadas',
        })
      )
    } else {
      wrap.replaceChildren(
        ...tags.map((t) => {
          const found = state.boxCatalogoTags.find(
            (e) => String(e.nombre || '').toLowerCase() === String(t).toLowerCase()
          )
          const col = found?.color || state.boxPropsData?.etiquetas_colores?.[t] || '#0284c7'
          return popEl(
            'span',
            {
              style: `display:inline-flex; align-items:center; gap:5px; padding:2px 7px; font-size:10.5px; font-weight:700; color:#fff; background:${col};`,
            },
            popEl('span', { text: t }),
            popEl('span', {
              attrs: { 'data-v7-rem-tag': String(t) },
              style: 'cursor:pointer; font-weight:800; opacity:0.9;',
              text: '×',
            })
          )
        })
      )
    }

    const used = new Set(tags.map((t) => String(t).toLowerCase()))
    const avail = state.boxCatalogoTags.filter(
      (e) => e?.nombre && !used.has(e.nombre.toLowerCase())
    )
    sel.replaceChildren(
      popOpt('', '+ Seleccionar etiqueta...', false),
      ...avail.map((e) => popOpt(e.nombre || '', e.nombre || '', false))
    )
  }

  function renderizarImagenesCajaV7(): void {
    if (!state.modal || !state.boxPropsData) return
    const listEl = state.modal.querySelector('#oz-v7-images-list')
    if (!listEl) return
    const imgs = state.boxPropsData.imagenes || []
    if (!imgs.length) {
      listEl.replaceChildren(
        popEl('div', {
          style:
            'padding:12px; text-align:center; color:#94a3b8; font-size:11px; background:#f8fafc; border:1px solid #e2e8f0;',
          text: 'No hay imágenes cargadas en esta caja.',
        })
      )
      return
    }
    listEl.replaceChildren(
      ...imgs.map((img) =>
        popEl(
          'div',
          {
            style:
              'display:flex; align-items:center; gap:8px; padding:6px 8px; background:#f8fafc; border:1px solid #cbd5e1; margin-bottom:6px;',
          },
          popEl('img', {
            src: img.dataUrl || '',
            alt: img.nombre || '',
            style: 'width:42px; height:42px; object-fit:cover; border:1px solid #94a3b8; flex-shrink:0; background:#fff;',
          }),
          popEl(
            'div',
            { style: 'flex:1; min-width:0;' },
            popEl('div', {
              style:
                'font-size:11px; font-weight:700; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;',
              text: img.nombre || 'Imagen',
            }),
            popEl('div', { style: 'font-size:9.5px; color:#64748b;', text: img.fecha || '' })
          ),
          popEl('button', {
            type: 'button',
            attrs: { 'data-v7-del-img': String(img.id ?? '') },
            title: 'Eliminar imagen',
            style: 'background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; width:24px; height:24px; font-weight:800; cursor:pointer;',
            text: '×',
          })
        )
      )
    )
  }

  function renderizarPendientesCajaV7(): void {
    if (!state.modal || !state.boxPropsData) return
    const listEl = state.modal.querySelector('#oz-v7-pending-list')
    if (!listEl) return
    const pends = state.boxPropsData.pendientes || []
    if (!pends.length) {
      listEl.replaceChildren(
        popEl('div', {
          style:
            'padding:12px; text-align:center; color:#94a3b8; font-size:11px; background:#f8fafc; border:1px solid #e2e8f0;',
          text: 'Sin pendientes registrados.',
        })
      )
      return
    }
    listEl.replaceChildren(
      ...pends.map((p) =>
        popEl(
          'div',
          {
            style: `display:flex; align-items:flex-start; gap:8px; padding:7px 8px; background:${p.completado ? '#f0fdf4' : '#f8fafc'}; border:1px solid ${p.completado ? '#86efac' : '#cbd5e1'}; margin-bottom:6px;`,
          },
          popEl('input', {
            type: 'checkbox',
            attrs: { 'data-v7-toggle-pend': String(p.id ?? '') },
            checked: Boolean(p.completado),
            style: 'margin-top:2px; cursor:pointer;',
          }),
          popEl(
            'div',
            { style: 'flex:1; min-width:0;' },
            popEl('div', {
              style: `font-size:11.5px; font-weight:600; color:${p.completado ? '#15803d' : '#0f172a'}; ${p.completado ? 'text-decoration:line-through;' : ''}`,
              text: p.texto || '',
            }),
            popEl('div', { style: 'font-size:9.5px; color:#64748b; margin-top:2px;', text: p.fecha || '' })
          ),
          popEl('button', {
            type: 'button',
            attrs: { 'data-v7-del-pend': String(p.id ?? '') },
            title: 'Eliminar pendiente',
            style:
              'background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; width:22px; height:22px; font-weight:800; cursor:pointer; line-height:1;',
            text: '×',
          })
        )
      )
    )
  }

  function leerInputsPropiedadesCajaV7(): void {
    if (!state.modal || !state.boxPropsData) return
    const inpNombre = state.modal.querySelector<HTMLInputElement>('#oz-v7-prop-nombre')
    const selEstado = state.modal.querySelector<HTMLSelectElement>('#oz-v7-prop-estado')
    const chkCert = state.modal.querySelector<HTMLInputElement>('#oz-v7-prop-certificada')
    const txtObs = state.modal.querySelector<HTMLTextAreaElement>('#oz-v7-prop-obs')
    if (inpNombre && inpNombre.value.trim()) state.boxPropsData.nombre = inpNombre.value.trim()
    if (selEstado) state.boxPropsData.estado = selEstado.value
    if (chkCert) state.boxPropsData.certificada = chkCert.checked
    if (txtObs) state.boxPropsData.observaciones = txtObs.value
  }

  async function guardarPropiedadesCajaV7(silent = false): Promise<boolean> {
    if (!state.current || !state.current.id) return false
    if (!state.boxPropsData) await cargarDatosPanelDerechoV7()
    leerInputsPropiedadesCajaV7()
    const box = state.boxPropsData
    if (!box) return false

    const coloresMap: Record<string, string> = { ...(box.etiquetas_colores || {}) }
    box.etiquetas.forEach((t) => {
      const found = state.boxCatalogoTags.find(
        (e) => String(e.nombre || '').toLowerCase() === String(t).toLowerCase()
      )
      if (found?.color) coloresMap[t] = found.color
    })

    const selTipoElem = state.modal?.querySelector<HTMLSelectElement>('#oz-v7-prop-tipo')
    const nuevoTipoId = selTipoElem && selTipoElem.value ? Number(selTipoElem.value) : null
    const payload = {
      tipo_id: nuevoTipoId || undefined,
      propiedades_instancia: {
        nombre: box.nombre,
        name: box.nombre,
        estado_implantacion: box.estado,
        certificada: box.certificada,
        etiquetas: box.etiquetas,
        etiquetas_colores: coloresMap,
        observaciones: box.observaciones,
        imagenes: box.imagenes,
        pendientes: box.pendientes,
        diagrama_lienzo: hooks.lienzoPapel(),
      },
    }

    try {
      const res = await fetch(apiUrl(`/api/elementos/${state.current.id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('No se pudieron guardar las propiedades de la caja.')
      state.current.tipoNombre = box.nombre
      const headerTitle = state.modal?.querySelector('#oz-v7-header-title')
      const drawerTitle = state.modal?.querySelector('#oz-v7-drawer-title')
      if (headerTitle) headerTitle.textContent = box.nombre
      if (drawerTitle) drawerTitle.textContent = box.nombre
      if (!silent) hooks.mostrarAviso('✓ Propiedades y diagrama de la caja guardados en el servidor.', 'success')
      return true
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!silent) hooks.mostrarAviso(msg || 'Error guardando propiedades.', 'error')
      return false
    }
  }

  function mostrarSelectorSwitch(): void {
    const srv = getTiposService()
    const getSwitches =
      srv && typeof srv.getTipos === 'function'
        ? srv.getTipos('switches')
        : Promise.resolve(state.catalogTypes.switches || [])
    getSwitches
      .then((tipos) => {
        const shell = state.modal?.querySelector('.pop-paper-shell')
        if (!shell) return
        const disponibles = Array.isArray(tipos) ? tipos : []
        shell.querySelector('.pop-paper-switch-picker')?.remove()
        const picker = document.createElement('div')
        picker.className = 'pop-paper-splitter-picker pop-paper-switch-picker'
        shell.appendChild(picker)
        const opcionesSwitch = disponibles.length
          ? disponibles.map((t) => popOpt(t.id, t.nombre_id || t.nombre || `Switch #${t.id}`, false))
          : [popOpt('0', 'Switch Óptico / Ethernet 8 Puertos (Estándar)', false)]
        picker.replaceChildren(
          popEl('b', { text: 'Agregar Switch al diagrama' }),
          popEl('label', { text: 'Modelo de Switch' }),
          popEl('select', { attrs: { 'data-switch-type': '' } }, ...opcionesSwitch),
          popEl(
            'div',
            { class: 'pop-paper-picker-actions' },
            popEl('button', { type: 'button', attrs: { 'data-switch-cancel': '' }, text: 'Cancelar' }),
            popEl('button', { type: 'button', class: 'is-dark', attrs: { 'data-switch-add': '' }, text: 'Añadir' })
          )
        )
        const btnCancel = picker.querySelector<HTMLButtonElement>('[data-switch-cancel]')
        const btnAdd = picker.querySelector<HTMLButtonElement>('[data-switch-add]')
        if (btnCancel) btnCancel.onclick = () => picker.remove()
        if (btnAdd) {
          btnAdd.onclick = async () => {
            if (!state.current) return
            const sel = picker.querySelector<HTMLSelectElement>('[data-switch-type]')
            const tipoId = Number(sel?.value || 0)
            try {
              const body =
                tipoId > 0
                  ? { tipo: 'switch', tipo_id: tipoId }
                  : { tipo: 'switch', puertos_in: 1, puertos_out: 8 }
              const response = await fetch(apiUrl(`/api/elementos/${state.current.id}/dispositivos`), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              })
              const data = (await response.json().catch(() => ({}))) as { detail?: string }
              if (!response.ok) throw new Error(data.detail || 'No se pudo agregar el switch.')
              picker.remove()
              await hooks.cargarNodo()
              hooks.mostrarAviso('Switch agregado y guardado en la base de datos.', 'success')
            } catch (error) {
              const msg = error instanceof Error ? error.message : String(error)
              hooks.mostrarAviso(msg, 'error')
            }
          }
        }
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err)
        hooks.mostrarAviso(msg || 'No se pudo cargar catálogo de switches.', 'error')
      })
  }

  function mostrarModalInformacionV7(titulo: string, subtitulo: string, contenido: Node): void {
    const shell = state.modal?.querySelector('.pop-paper-shell')
    if (!shell) return
    shell.querySelector('#oz-v7-info-dialog')?.remove()
    const dlg = document.createElement('div')
    dlg.id = 'oz-v7-info-dialog'
    dlg.style.cssText =
      'position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:540px; max-width:92%; max-height:80%; background:#ffffff; border:2px solid #0f172a; box-shadow:0 20px 50px rgba(0,0,0,0.35); z-index:260000; display:flex; flex-direction:column; font-family:inherit;'
    dlg.replaceChildren(
      popEl(
        'div',
        {
          style:
            'background:linear-gradient(135deg,#0284c7,#0f172a); color:#fff; padding:9px 14px; display:flex; justify-content:space-between; align-items:center;',
        },
        popEl(
          'div',
          null,
          popEl('div', {
            style: 'font-size:9.5px; font-weight:800; text-transform:uppercase; color:#bae6fd; letter-spacing:0.6px;',
            text: subtitulo,
          }),
          popEl('div', { style: 'font-size:13px; font-weight:800;', text: titulo })
        ),
        popEl('button', {
          type: 'button',
          attrs: { 'data-v7-dlg-close': '' },
          style: 'background:none; border:none; color:#fff; font-size:18px; font-weight:800; cursor:pointer; line-height:1;',
          text: '×',
        })
      ),
      popEl('div', { style: 'padding:14px; overflow-y:auto; font-size:11.5px; color:#1e293b; flex:1;' }, contenido),
      popEl(
        'div',
        {
          style:
            'padding:8px 14px; background:#f8fafc; border-top:1px solid #cbd5e1; display:flex; justify-content:flex-end;',
        },
        popEl('button', {
          type: 'button',
          attrs: { 'data-v7-dlg-close': '' },
          style:
            'padding:5px 14px; background:#0f172a; color:#fff; border:none; font-size:11px; font-weight:800; cursor:pointer; text-transform:uppercase;',
          text: 'Cerrar',
        })
      )
    )
    shell.appendChild(dlg)
    dlg.querySelectorAll<HTMLButtonElement>('[data-v7-dlg-close]').forEach((b) => {
      b.onclick = () => dlg.remove()
    })
  }

  function mostrarModalOtdrV7(dir: 'left' | 'right', preselectedCableId?: number | string): void {
    if (!state.modal || !state.current) return
    const isLeft = dir === 'left'
    state.torchDirection = dir
    state.lampOn = true
    state.modal.querySelectorAll('[data-action="lamp"]').forEach((b) => b.classList.add('is-on'))
    state.modal
      .querySelectorAll<HTMLElement>('[data-tool="torch-left"], [data-tool="torch-right"]')
      .forEach((item) => item.classList.toggle('is-active', item.dataset.tool === `torch-${dir}`))
    state.modal.classList.toggle('torching-left', isLeft)
    state.modal.classList.toggle('torching-right', !isLeft)
    hooks.dibujarConexiones()

    const hilos = state.nodeData?.hilos || []
    const puertos = state.nodeData?.puertos || []
    const empalmes = state.nodeData?.empalmes || []
    const ladoFiltro = isLeft ? 'entrada' : 'salida'
    const hilosLado = hilos.filter((h) => String(h.lado || 'entrada').toLowerCase() === ladoFiltro)
    const conLuz = hilosLado.filter((h) => h.potencia_dbm != null || h.trazabilidad?.origen_resumen)
    const muestra = conLuz.length ? conLuz : hilosLado.slice(0, 6)

    const cablesDiagrama = agruparCablesDeNodo(hilos)
    const cablesMapa = FTTHMapa.obtenerCablesDeNodo(state.current.id)

    const cablesMap = new Map<number, { id: number; nombre: string; lado: string; hilosCount: number }>()
    cablesDiagrama.forEach((c) => {
      cablesMap.set(Number(c.id), {
        id: Number(c.id),
        nombre: c.nombreVisible || c.nombre || `Cable #${c.id}`,
        lado: c.lado || 'entrada',
        hilosCount: c.fibras.length,
      })
    })
    cablesMapa.forEach((c) => {
      const cid = Number(c.id)
      if (!cablesMap.has(cid)) {
        cablesMap.set(cid, {
          id: cid,
          nombre: c.nombre || `Cable #${c.id}`,
          lado: c.lado || 'entrada',
          hilosCount: 0,
        })
      }
    })

    const todosCables = Array.from(cablesMap.values())
    const cablesLado = todosCables.filter((c) => String(c.lado).toLowerCase() === ladoFiltro)
    const cablesPrioritarios = cablesLado.length ? cablesLado : todosCables

    const opcionesCable = todosCables.length
      ? todosCables.map((c) => {
          const isSel = preselectedCableId
            ? String(c.id) === String(preselectedCableId)
            : Boolean(cablesPrioritarios[0] && cablesPrioritarios[0].id === c.id)
          const ladoBadge = c.lado === 'salida' ? 'Lado Salida / Clientes' : 'Lado Entrada / OLT'
          return popOpt(c.id, `${c.nombre} [${ladoBadge}]`, isSel)
        })
      : [popOpt('0', 'No hay cables conectados a este nodo', true)]

    const filas = muestra.length
      ? muestra.map((h, i) => {
          const pot =
            h.potencia_dbm != null
              ? `${Number(h.potencia_dbm) > 0 ? '+' : ''}${Number(h.potencia_dbm).toFixed(2)} dBm`
              : '— dBm'
          const orig =
            h.trazabilidad?.origen_resumen ||
            h.origen ||
            (isLeft ? 'Hacia Armario / OLT' : 'Hacia Distribución / Clientes')
          const loss =
            h.potencia_dbm != null
              ? `${(3.0 - Number(h.potencia_dbm)).toFixed(2)} dB`
              : `${(0.25 + i * 0.12).toFixed(2)} dB`
          return popEl(
            'tr',
            { style: 'border-bottom:1px solid #e2e8f0;' },
            popEl('td', {
              style: 'padding:6px; font-weight:700;',
              text: `${h.cable || `Cable #${String(h.cable_id ?? '')}`} · Hilo ${String(h.hilo_global_no || h.nombre || i + 1)}`,
            }),
            popEl('td', { style: 'padding:6px;', text: h.color || 'Estándar' }),
            popEl('td', { style: 'padding:6px; font-weight:700; color:#0284c7;', text: loss }),
            popEl('td', {
              style: `padding:6px; font-weight:800; color:${h.potencia_dbm != null ? '#15803d' : '#64748b'};`,
              text: pot,
            }),
            popEl('td', { style: 'padding:6px; font-size:10.5px;', text: orig })
          )
        })
      : [
          popEl(
            'tr',
            null,
            popEl('td', {
              colspan: '5',
              style: 'padding:12px; text-align:center; color:#64748b;',
              text: `No hay fibras registradas en el sentido ${isLeft ? 'Izquierdo (Entrada)' : 'Derecho (Salida)'}.`,
            })
          ),
        ]

    const contenido = document.createDocumentFragment()
    contenido.append(
      popEl(
        'div',
        { style: 'background:#fef2f2; border:1px solid #fecaca; padding:10px 12px; margin-bottom:12px;' },
        popEl(
          'div',
          {
            style:
              'font-weight:800; font-size:12px; color:#991b1b; margin-bottom:4px; display:flex; align-items:center; gap:6px;',
          },
          popEl('span', { text: '🎯' }),
          ' Localizador Geográfico de Falla / Corte (OTDR)'
        ),
        popEl('div', {
          style: 'font-size:11px; color:#7f1d1d; margin-bottom:8px;',
          text: 'Ingresa la distancia en metros reportada por tu reflectómetro óptico para proyectar el punto exacto sobre la ruta del cable en el mapa exterior.',
        }),
        popEl(
          'div',
          { style: 'display:grid; grid-template-columns: 1.4fr 1fr auto; gap:8px; align-items:flex-end;' },
          popEl(
            'div',
            null,
            popEl('label', {
              style: 'display:block; font-size:10.5px; font-weight:700; color:#1e293b; margin-bottom:3px;',
              text: '1. Selecciona el Cable de Fibra:',
            }),
            popEl(
              'select',
              {
                id: 'v7-otdr-cable-sel',
                style: 'width:100%; padding:6px 8px; font-size:11.5px; border:1px solid #cbd5e1; background:#fff; font-weight:600;',
              },
              ...opcionesCable
            )
          ),
          popEl(
            'div',
            null,
            popEl('label', {
              style: 'display:block; font-size:10.5px; font-weight:700; color:#1e293b; margin-bottom:3px;',
              text: '2. Distancia OTDR (metros):',
            }),
            popEl('input', {
              type: 'number',
              id: 'v7-otdr-distancia',
              placeholder: 'Ej: 350',
              min: '0',
              step: '1',
              style:
                'width:100%; padding:6px 8px; font-size:12px; border:1px solid #cbd5e1; background:#fff; font-weight:800; color:#0f172a;',
            })
          ),
          popEl(
            'div',
            null,
            popEl('button', {
              type: 'button',
              id: 'v7-otdr-btn-localizar',
              style:
                'padding:7px 16px; background:#dc2626; color:#fff; border:none; font-size:11px; font-weight:800; cursor:pointer; text-transform:uppercase; display:inline-flex; align-items:center; gap:5px; height:32px; box-shadow:0 1px 3px rgba(0,0,0,0.2);',
              text: '🎯 Localizar en Mapa',
            })
          )
        ),
        popEl('div', {
          id: 'v7-otdr-preview-box',
          style:
            'margin-top:8px; font-size:10.5px; color:#0369a1; background:#f0f9ff; border:1px solid #bae6fd; padding:5px 8px;',
          text: '💡 Selecciona el cable e ingresa la distancia para previsualizar el vano y atenuación.',
        })
      ),
      popEl(
        'div',
        {
          style:
            'display:flex; justify-content:space-between; align-items:center; background:#f8fafc; border:1px solid #cbd5e1; padding:8px 10px; margin-bottom:10px;',
        },
        popEl(
          'div',
          null,
          popEl('b', { text: 'Dirección OTDR:' }),
          ` ${isLeft ? '⇐ Izquierda (Hacia OLT / Armario)' : '⇒ Derecha (Hacia Clientes / Red)'}`
        ),
        popEl(
          'div',
          null,
          popEl('b', { text: 'λ:' }),
          ' 1490 / 1550 nm · ',
          popEl('b', { text: 'Empalmes activos:' }),
          ` ${empalmes.length} · `,
          popEl('b', { text: 'Puertos:' }),
          ` ${puertos.length}`
        )
      ),
      popEl(
        'table',
        { style: 'width:100%; border-collapse:collapse; font-size:11px; border:1px solid #cbd5e1;' },
        popEl(
          'thead',
          null,
          popEl(
            'tr',
            { style: 'background:#f1f5f9; border-bottom:1px solid #cbd5e1; text-align:left;' },
            popEl('th', { style: 'padding:6px;', text: 'Cable / Hilo' }),
            popEl('th', { style: 'padding:6px;', text: 'Color' }),
            popEl('th', { style: 'padding:6px;', text: 'Atenuación' }),
            popEl('th', { style: 'padding:6px;', text: 'Nivel Rx' }),
            popEl('th', { style: 'padding:6px;', text: 'Trazabilidad / Destino' })
          )
        ),
        popEl('tbody', null, ...filas)
      ),
      popEl('div', {
        style: 'margin-top:8px; font-size:10.5px; color:#475569;',
        text: `💡 También puedes hacer clic directamente sobre cualquier hilo o puerto del diagrama para proyectar el pulso óptico en dirección ${isLeft ? 'izquierda' : 'derecha'}.`,
      })
    )
    mostrarModalInformacionV7(
      `Reflectometría OTDR (${isLeft ? 'Izquierda' : 'Derecha'})`,
      'DIAGNÓSTICO ÓPTICO OTDR',
      contenido
    )

    const dlg = state.modal.querySelector('#oz-v7-info-dialog')
    if (dlg) {
      const inpDist = dlg.querySelector<HTMLInputElement>('#v7-otdr-distancia')
      const selCab = dlg.querySelector<HTMLSelectElement>('#v7-otdr-cable-sel')
      const prevBox = dlg.querySelector('#v7-otdr-preview-box')
      const nodoActualId = state.current.id

      const updateBox = () => {
        if (!prevBox) return
        const cId = parseInt(selCab?.value || '', 10)
        const d = parseFloat(inpDist?.value || '')
        if (!cId || Number.isNaN(d) || d <= 0) {
          prevBox.textContent =
            '💡 Selecciona el cable e ingresa la distancia para previsualizar el vano y atenuación.'
          return
        }
        const calc = FTTHMapa.calcularEventoOTDR(cId, d, nodoActualId, dir)
        if (calc) {
          const vano = calc.postePrev ? `Cerca de Poste #${String(calc.postePrev.numero)}` : 'Sobre el cable'
          prevBox.replaceChildren(
            '📍 ',
            popEl('b', { text: `Punto a ${d.toFixed(1)} m` }),
            ` (Total cable: ${calc.totalM.toFixed(1)} m) · ${vano} · Pérdida est.: -${calc.atenuacionEstimadaDb} dB`
          )
        }
      }

      inpDist?.addEventListener('input', updateBox)
      selCab?.addEventListener('change', updateBox)

      const btnLoc = dlg.querySelector<HTMLButtonElement>('#v7-otdr-btn-localizar')
      if (btnLoc) {
        btnLoc.onclick = () => {
          const cId = parseInt(selCab?.value || '', 10)
          const dist = parseFloat(inpDist?.value || '')
          if (!cId || Number.isNaN(dist) || dist <= 0) {
            hooks.mostrarAviso('Selecciona un cable e ingresa una distancia válida en metros.', 'error')
            return
          }
          dlg.remove()
          hooks.cerrar()
          FTTHMapa.localizarEventoOTDR(cId, dist, nodoActualId, dir)
        }
      }
    }
  }

  async function navegarDiagramaVecinoV7(dir: 'left' | 'right'): Promise<void> {
    if (!state.nodeData || !state.current) return
    const isLeft = dir === 'left'
    const ladoBuscado = isLeft ? 'entrada' : 'salida'
    const cablesLado = agruparCablesDeNodo(state.nodeData.hilos).filter(
      (c) => String(c.lado || 'entrada').toLowerCase() === ladoBuscado
    )
    if (!cablesLado.length) {
      hooks.mostrarAviso(
        `No hay cables de ${ladoBuscado.toUpperCase()} conectados en el lado ${isLeft ? 'izquierdo' : 'derecho'}.`,
        'info'
      )
      return
    }

    const vecinos: Array<{ nodoId: number; cableNombre: string; categoria: string; nombre: string }> = []
    for (const c of cablesLado) {
      try {
        const res = await fetch(apiUrl(`/api/elementos/${c.id}`))
        if (!res.ok) continue
        const feat = (await res.json()) as {
          properties?: Record<string, unknown> & { propiedades_instancia?: Record<string, unknown> }
        }
        const fp = feat.properties || {}
        const pi = fp.propiedades_instancia || {}
        const extA = Number(fp.extremo_A_id || pi.extremo_A_id || 0)
        const extB = Number(fp.extremo_B_id || pi.extremo_B_id || 0)
        const otroId =
          extA && extA !== Number(state.current.id)
            ? extA
            : extB && extB !== Number(state.current.id)
              ? extB
              : null
        if (otroId && !vecinos.some((v) => v.nodoId === otroId)) {
          const nRes = await fetch(apiUrl(`/api/elementos/${otroId}`))
          if (nRes.ok) {
            const nFeat = (await nRes.json()) as {
              properties?: Record<string, unknown> & { propiedades_instancia?: Record<string, unknown> }
            }
            const np = nFeat.properties || {}
            const npi = np.propiedades_instancia || {}
            vecinos.push({
              nodoId: otroId,
              cableNombre: c.nombreVisible || c.nombre || `Cable #${c.id}`,
              categoria: String(np.categoria || 'cajanap'),
              nombre: String(npi.nombre || npi.name || np.tipo_nombre || `Nodo #${otroId}`),
            })
          }
        }
      } catch (e) {
        console.warn('Error consultando vecino:', e)
      }
    }

    if (!vecinos.length) {
      hooks.mostrarAviso(
        `Los cables del lado ${isLeft ? 'izquierdo' : 'derecho'} aún no tienen un nodo vecino asignado en su otro extremo.`,
        'info'
      )
      return
    }
    if (vecinos.length === 1) {
      const v = vecinos[0]
      hooks.mostrarAviso(
        `Abriendo diagrama ${isLeft ? 'izquierdo' : 'derecho'}: ${v.nombre} (${v.cableNombre})`,
        'info'
      )
      hooks.abrir(v.nodoId, { categoria: v.categoria, tipoNombre: v.nombre })
      return
    }

    const botones = vecinos.map((v) => {
      const btn = popEl(
        'button',
        {
          type: 'button',
          attrs: {
            'data-open-neighbor': String(v.nodoId),
            'data-neighbor-cat': v.categoria,
            'data-neighbor-name': v.nombre,
          },
          style:
            'width:100%; text-align:left; padding:9px 12px; margin-bottom:6px; background:#f8fafc; border:1px solid #cbd5e1; cursor:pointer; display:flex; justify-content:space-between; align-items:center; font-weight:700; color:#0f172a;',
        },
        popEl(
          'span',
          null,
          `${v.nombre} `,
          popEl('small', { style: 'color:#64748b; font-weight:600;', text: `(${v.categoria.toUpperCase()})` })
        ),
        popEl('span', { style: 'font-size:10.5px; color:#0284c7;', text: `vía ${v.cableNombre} ➔` })
      )
      btn.addEventListener('click', () => {
        state.modal?.querySelector('#oz-v7-info-dialog')?.remove()
        const nid = Number(btn.dataset.openNeighbor)
        const ncat = btn.dataset.neighborCat || 'cajanap'
        const nname = btn.dataset.neighborName || `Nodo #${nid}`
        hooks.abrir(nid, { categoria: ncat, tipoNombre: nname })
      })
      return btn
    })
    const contenidoNav = document.createDocumentFragment()
    contenidoNav.append(...botones)
    mostrarModalInformacionV7(
      `Seleccionar Diagrama ${isLeft ? 'Izquierdo' : 'Derecho'}`,
      'NAVEGACIÓN ENTRE NODOS',
      contenidoNav
    )
  }

  async function mostrarResumenPotenciaV7(): Promise<void> {
    state.showPowerBadges = !state.showPowerBadges
    state.modal
      ?.querySelectorAll('[data-action="v7-calc-power"]')
      .forEach((b) => b.classList.toggle('is-active', state.showPowerBadges))
    try {
      await hooks.cargarNodo()
    } catch {
      // mostrar con datos en memoria
    }

    const puertos = state.nodeData?.puertos || []
    const dispositivos = state.nodeData?.dispositivos || []
    const hilos = state.nodeData?.hilos || []
    const devMap = new Map(dispositivos.map((d) => [Number(d.id), d]))

    const puertosConLuz = puertos.filter((p) => p.potencia_dbm != null)
    const hilosConLuz = hilos.filter((h) => h.potencia_dbm != null)

    const rowsPuertos = puertos.length
      ? puertos.map((p) => {
          const dev = devMap.get(Number(p.dispositivo_id))
          const devNom = dev
            ? String(dev.serie || dev.tipo_nombre || `Splitter #${String(dev.id ?? '')}`)
            : 'Equipo'
          const pot =
            p.potencia_dbm != null
              ? `${Number(p.potencia_dbm) > 0 ? '+' : ''}${Number(p.potencia_dbm).toFixed(2)} dBm`
              : 'Sin señal (— dBm)'
          const orig = p.origen || p.trazabilidad?.origen_resumen || '—'
          return popEl(
            'tr',
            { style: 'border-bottom:1px solid #e2e8f0;' },
            popEl('td', { style: 'padding:5px 6px; font-weight:700;', text: devNom }),
            popEl('td', {
              style: 'padding:5px 6px;',
              text: String(p.etiqueta || `${String(p.direccion ?? '')} ${String(p.puerto_no ?? '')}`),
            }),
            popEl('td', {
              style: `padding:5px 6px; font-weight:800; color:${p.potencia_dbm != null ? '#15803d' : '#94a3b8'};`,
              text: pot,
            }),
            popEl('td', { style: 'padding:5px 6px; font-size:10.5px;', text: orig })
          )
        })
      : [
          popEl(
            'tr',
            null,
            popEl('td', {
              colspan: '4',
              style: 'padding:10px; text-align:center; color:#64748b;',
              text: 'No hay puertos de splitter o equipo en esta caja.',
            })
          ),
        ]

    const statCard = (
      bg: string,
      borde: string,
      colorLabel: string,
      label: string,
      colorVal: string,
      valor: string
    ) =>
      popEl(
        'div',
        { style: `background:${bg}; border:1px solid ${borde}; padding:8px; text-align:center;` },
        popEl('div', {
          style: `font-size:10px; color:${colorLabel}; font-weight:800; text-transform:uppercase;`,
          text: label,
        }),
        popEl('div', { style: `font-size:16px; font-weight:800; color:${colorVal};`, text: valor })
      )

    const contenidoPotencia = document.createDocumentFragment()
    contenidoPotencia.append(
      popEl(
        'div',
        { style: 'display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; margin-bottom:10px;' },
        statCard('#f0fdf4', '#86efac', '#166534', 'Hilos Iluminados', '#15803d', `${hilosConLuz.length} / ${hilos.length}`),
        statCard('#e0f2fe', '#7dd3fc', '#0369a1', 'Puertos con Potencia', '#0284c7', `${puertosConLuz.length} / ${puertos.length}`),
        statCard('#f8fafc', '#cbd5e1', '#475569', 'Equipos / Splitters', '#0f172a', String(dispositivos.length))
      ),
      popEl(
        'div',
        { style: 'max-height:240px; overflow-y:auto; border:1px solid #cbd5e1;' },
        popEl(
          'table',
          { style: 'width:100%; border-collapse:collapse; font-size:11px;' },
          popEl(
            'thead',
            null,
            popEl(
              'tr',
              { style: 'background:#f1f5f9; border-bottom:1px solid #cbd5e1; text-align:left;' },
              popEl('th', { style: 'padding:6px;', text: 'Equipo / Splitter' }),
              popEl('th', { style: 'padding:6px;', text: 'Puerto' }),
              popEl('th', { style: 'padding:6px;', text: 'Potencia Calculada' }),
              popEl('th', { style: 'padding:6px;', text: 'Origen PON' })
            )
          ),
          popEl('tbody', null, ...rowsPuertos)
        )
      )
    )
    mostrarModalInformacionV7('Cálculo de Potencia Óptica PON', 'PRESUPUESTO DE POTENCIA (dBm)', contenidoPotencia)
  }

  function mostrarInicioFinFibraV7(): void {
    const cables = agruparCablesDeNodo(state.nodeData?.hilos)
    const currId = state.current?.id ?? ''
    const rows = cables.length
      ? cables.map((c) => {
          const f0 = c.fibras[0] || {}
          const orig =
            f0.trazabilidad?.origen_resumen ||
            f0.origen ||
            (c.lado === 'entrada' ? 'Armario / Nodo Anterior' : `Esta Caja (#${currId})`)
          const dest = c.lado === 'entrada' ? `Esta Caja (#${currId})` : 'Red de Distribución / Clientes'
          return popEl(
            'tr',
            { style: 'border-bottom:1px solid #e2e8f0;' },
            popEl('td', { style: 'padding:6px; font-weight:700;', text: c.nombreVisible || c.nombre }),
            popEl(
              'td',
              { style: 'padding:6px;' },
              popEl('span', {
                style: `padding:2px 6px; font-size:10px; font-weight:800; background:${c.lado === 'entrada' ? '#e0f2fe' : '#dcfce7'}; color:${c.lado === 'entrada' ? '#0284c7' : '#15803d'};`,
                text: c.lado.toUpperCase(),
              })
            ),
            popEl('td', { style: 'padding:6px;', text: `${c.fibras.length} hilos` }),
            popEl('td', { style: 'padding:6px;', text: orig }),
            popEl('td', { style: 'padding:6px;', text: dest })
          )
        })
      : [
          popEl(
            'tr',
            null,
            popEl('td', {
              colspan: '5',
              style: 'padding:12px; text-align:center; color:#64748b;',
              text: 'No hay cables asociados a esta caja.',
            })
          ),
        ]

    const tabla = popEl(
      'table',
      { style: 'width:100%; border-collapse:collapse; font-size:11px; border:1px solid #cbd5e1;' },
      popEl(
        'thead',
        null,
        popEl(
          'tr',
          { style: 'background:#f1f5f9; border-bottom:1px solid #cbd5e1; text-align:left;' },
          popEl('th', { style: 'padding:6px;', text: 'Cable' }),
          popEl('th', { style: 'padding:6px;', text: 'Lado' }),
          popEl('th', { style: 'padding:6px;', text: 'Capacidad' }),
          popEl('th', { style: 'padding:6px;', text: 'Inicio de Fibra (Extremo A)' }),
          popEl('th', { style: 'padding:6px;', text: 'Fin de Fibra (Extremo B)' })
        )
      ),
      popEl('tbody', null, ...rows)
    )
    mostrarModalInformacionV7('Inicio y Fin de Fibra', 'CONTINUIDAD DE CABLES Y FIBRAS', tabla)
  }

  function exportarDiagramaCajaV7(fmt: string): void {
    state.modal?.querySelector('#oz-v7-import-dropdown')?.classList.add('hidden')
    const nombreCaja =
      state.boxPropsData?.nombre || state.current?.tipoNombre || `Caja_${state.current ? state.current.id : 'NAP'}`
    if (fmt === 'PDF') {
      hooks.mostrarAviso(`Preparando documento PDF de "${nombreCaja}"...`, 'info')
      setTimeout(() => window.print(), 250)
      return
    }
    try {
      const world = state.modal?.querySelector('#pop-paper-world')
      const svgConn = world?.querySelector('svg.pop-paper-connections')
      const canvas = document.createElement('canvas')
      canvas.width = 1400
      canvas.height = 900
      const ctx2d = canvas.getContext('2d')
      if (!ctx2d) throw new Error('No se pudo inicializar el lienzo de exportación.')
      ctx2d.fillStyle = '#e5e5ea'
      ctx2d.fillRect(0, 0, canvas.width, canvas.height)
      ctx2d.fillStyle = '#0f172a'
      ctx2d.font = 'bold 20px Segoe UI, sans-serif'
      ctx2d.fillText(`${nombreCaja} - Diagrama de Caja (${new Date().toLocaleDateString()})`, 32, 42)

      const finishDownload = () => {
        const a = document.createElement('a')
        a.download = `${nombreCaja.replace(/[^a-z0-9_-]/gi, '_')}.png`
        a.href = canvas.toDataURL('image/png')
        a.click()
        hooks.mostrarAviso(`✓ Diagrama exportado en formato PNG (${a.download}).`, 'success')
      }

      if (svgConn) {
        const xml = new XMLSerializer().serializeToString(svgConn)
        const img = new Image()
        img.onload = () => {
          ctx2d.drawImage(img, 0, 60, 1400, 820)
          finishDownload()
        }
        img.onerror = finishDownload
        img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(xml)))
      } else {
        finishDownload()
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      hooks.mostrarAviso(`Error exportando PNG: ${msg}`, 'error')
    }
  }

  return {
    cerrarPanelDerechoV7,
    abrirPestanaDerechaV7,
    cargarDatosPanelDerechoV7,
    renderizarHistorialCajaV7,
    renderizarEtiquetasCajaV7,
    renderizarImagenesCajaV7,
    renderizarPendientesCajaV7,
    leerInputsPropiedadesCajaV7,
    guardarPropiedadesCajaV7,
    mostrarSelectorSwitch,
    mostrarModalInformacionV7,
    mostrarModalOtdrV7,
    navegarDiagramaVecinoV7,
    mostrarResumenPotenciaV7,
    mostrarInicioFinFibraV7,
    exportarDiagramaCajaV7,
  }
}
