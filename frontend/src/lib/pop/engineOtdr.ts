/**
 * engineOtdr.ts
 * Diálogo localizador OTDR para el Armario / POP (panel dinámico).
 * Migrado desde `frontend/js/pop/v25-nativo-engine.js` a TypeScript estricto.
 */
import { FTTHMapa } from '@/lib/map/mapa'
import { domEl, v25eOpcion, v25eSvgEl } from './engineDom'

export interface OtdrCableResumen {
  id: number
  nombre: string
  hilos: number
  tipo_nombre: string
}

export interface OtdrConnectionEndpointLike {
  type?: string
  eqId?: number | string
}

export interface OtdrConnectionLike {
  id?: number | string
  from?: OtdrConnectionEndpointLike | null
  to?: OtdrConnectionEndpointLike | null
}

export interface OtdrArmarioContext {
  armarioId: number | string
  cables: Array<{
    id?: number | string
    nombre?: string
    hilos?: number
    tipo_nombre?: string
  }>
  connections: OtdrConnectionLike[]
  currentCableId?: number | string | null
  toast?: (msg: string, kind?: string) => void
  cerrarArmarioNativo?: () => void
}

export function triggerOtdrArmario(
  dir: string | null | undefined,
  connId?: number | string | null,
  cableId?: number | string | null,
  ctxOtdr?: OtdrArmarioContext
): void {
  const aid = ctxOtdr?.armarioId ?? 130
  const isLeft = dir === 'L' || dir === 'left'
  const dirNorm = isLeft ? 'left' : 'right'
  const cables = ctxOtdr?.cables || []
  const connections = ctxOtdr?.connections || []

  let listaCables: OtdrCableResumen[] = []
  if (Array.isArray(cables) && cables.length) {
    listaCables = cables.map((c) => ({
      id: Number(c.id),
      nombre: c.nombre || `Cable #${String(c.id ?? '')}`,
      hilos: c.hilos || 0,
      tipo_nombre: c.tipo_nombre || 'Cable',
    }))
  }
  if (typeof FTTHMapa.obtenerCablesDeNodo === 'function') {
    const mapaCabs = FTTHMapa.obtenerCablesDeNodo(aid)
    mapaCabs.forEach((mc) => {
      if (!listaCables.some((c) => c.id === Number(mc.id))) {
        listaCables.push({
          id: Number(mc.id),
          nombre: mc.nombre || `Cable #${String(mc.id)}`,
          hilos: 0,
          tipo_nombre: 'Cable',
        })
      }
    })
  }

  let preId: number | null = cableId ? Number(cableId) : null
  if (!preId && connId) {
    const conn = connections.find((x) => x.id === connId) || null
    if (conn) {
      const epCab = [conn.from, conn.to].find((ep) => ep && ep.type === 'CABLE')
      if (epCab && epCab.eqId) preId = Number(epCab.eqId)
    }
  }
  if (!preId && ctxOtdr?.currentCableId) {
    const parsedCur = Number(ctxOtdr.currentCableId)
    if (Number.isFinite(parsedCur) && parsedCur > 0) preId = parsedCur
  }
  if (!preId && listaCables.length) {
    preId = listaCables[0].id
  }

  if (!listaCables.length) {
    ctxOtdr?.toast?.('No hay cables de fibra registrados o conectados a este armario/POP.')
    return
  }

  const prevModal = document.getElementById('oz-pop-otdr-dialog')
  if (prevModal) prevModal.remove()

  const dlg = document.createElement('div')
  dlg.id = 'oz-pop-otdr-dialog'
  dlg.style.cssText =
    'position:fixed; inset:0; z-index:100050; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.65); backdrop-filter:blur(2px);'

  const svgOt = v25eSvgEl(
    'svg',
    {
      viewBox: '0 0 28 24',
      width: '18',
      height: '15',
      fill: 'none',
      stroke: '#38bdf8',
      'stroke-width': '1.8',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    v25eSvgEl('rect', { x: '1.5', y: '2', width: '25', height: '20', 'stroke-width': '1.8' }),
    v25eSvgEl('polyline', {
      points: '5,5 5,18 23,18',
      'stroke-width': '1.1',
      opacity: '0.5',
    }),
    v25eSvgEl('path', {
      d: isLeft
        ? 'M13 6H7M7 6L9.5 4M7 6L9.5 8'
        : 'M7 6h6M13 6l-2.5-2M13 6l-2.5 2',
      'stroke-width': '1.6',
    })
  )

  const selOt = domEl(
    'select',
    {
      id: 'oz-pop-otdr-sel',
      style:
        'width:100%; padding:7px 10px; font-size:12px; border:1px solid #cbd5e1; border-radius:0; background:#ffffff; font-weight:600; color:#0f172a;',
    },
    ...listaCables.map((c) =>
      v25eOpcion(c.id, `${c.nombre} (${c.hilos} hilos)`, Boolean(preId && c.id === preId))
    )
  )

  dlg.appendChild(
    domEl(
      'div',
      {
        style:
          'background:#ffffff; border:1px solid #cbd5e1; box-shadow:0 20px 25px -5px rgba(0,0,0,0.3); width:90%; max-width:540px; border-radius:0; overflow:hidden; font-family:Inter,system-ui,sans-serif;',
      },
      domEl(
        'div',
        {
          style:
            'background:#09192d; color:#ffffff; padding:10px 14px; display:flex; align-items:center; justify-content:space-between; border-bottom:2px solid #0085c8;',
        },
        domEl(
          'div',
          {
            style:
              'font-weight:800; font-size:12px; display:flex; align-items:center; gap:8px; text-transform:uppercase; letter-spacing:0.5px;',
          },
          svgOt,
          domEl('span', {
            text: `OTDR — ${isLeft ? 'Sentido Izquierda (Hacia Origen/OLT)' : 'Sentido Derecha (Hacia Clientes/Red)'}`,
          })
        ),
        domEl('button', {
          type: 'button',
          id: 'oz-pop-otdr-close',
          style:
            'background:none; border:none; color:#94a3b8; font-size:16px; cursor:pointer; line-height:1; font-weight:700;',
          text: '✕',
        })
      ),
      domEl(
        'div',
        { style: 'padding:14px;' },
        domEl(
          'div',
          {
            style:
              'background:#fef2f2; border:1px solid #fecaca; padding:10px 12px; margin-bottom:12px; border-radius:0;',
          },
          domEl('div', {
            style: 'font-size:11.5px; color:#991b1b; font-weight:700; margin-bottom:3px;',
            text: 'Localizador Geográfico de Fallas en Red Óptica (OTDR)',
          }),
          domEl('div', {
            style: 'font-size:11px; color:#7f1d1d;',
            text: 'Ingresa los metros de distancia medidos desde el puerto/hilo para proyectar con precisión el punto sobre el cable en el mapa exterior.',
          })
        ),
        domEl(
          'div',
          { style: 'margin-bottom:12px;' },
          domEl('label', {
            style: 'display:block; font-size:11px; font-weight:700; color:#334155; margin-bottom:4px;',
            text: '1. Selecciona el Cable:',
          }),
          selOt
        ),
        domEl(
          'div',
          { style: 'margin-bottom:12px;' },
          domEl('label', {
            style: 'display:block; font-size:11px; font-weight:700; color:#334155; margin-bottom:4px;',
            text: '2. Distancia OTDR (metros):',
          }),
          domEl('input', {
            type: 'number',
            id: 'oz-pop-otdr-dist',
            placeholder: 'Ej: 420',
            min: '0',
            step: '1',
            style:
              'width:100%; padding:7px 10px; font-size:13px; border:1px solid #cbd5e1; border-radius:0; background:#ffffff; font-weight:800; color:#0f172a; box-sizing:border-box;',
          })
        ),
        domEl('div', {
          id: 'oz-pop-otdr-prev',
          style:
            'background:#f0f9ff; border:1px solid #bae6fd; padding:8px 10px; font-size:11px; color:#0369a1; border-radius:0; margin-bottom:14px;',
          text: '💡 Ingresa la distancia en metros para calcular el vano y poste más cercano.',
        }),
        domEl(
          'div',
          { style: 'display:flex; justify-content:flex-end; gap:8px;' },
          domEl('button', {
            type: 'button',
            id: 'oz-pop-otdr-cancel',
            style:
              'padding:6px 14px; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:11px; font-weight:700; cursor:pointer; border-radius:0; text-transform:uppercase;',
            text: 'Cancelar',
          }),
          domEl('button', {
            type: 'button',
            id: 'oz-pop-otdr-submit',
            style:
              'padding:6px 16px; background:#dc2626; color:#ffffff; border:none; font-size:11px; font-weight:800; cursor:pointer; border-radius:0; text-transform:uppercase; display:inline-flex; align-items:center; gap:6px; box-shadow:0 1px 3px rgba(0,0,0,0.2);',
            text: '🎯 Localizar en Mapa',
          })
        )
      )
    )
  )

  document.body.appendChild(dlg)

  const sel = dlg.querySelector<HTMLSelectElement>('#oz-pop-otdr-sel')
  const inp = dlg.querySelector<HTMLInputElement>('#oz-pop-otdr-dist')
  const prev = dlg.querySelector<HTMLElement>('#oz-pop-otdr-prev')
  const btnClose = dlg.querySelector<HTMLButtonElement>('#oz-pop-otdr-close')
  const btnCancel = dlg.querySelector<HTMLButtonElement>('#oz-pop-otdr-cancel')
  const btnSubmit = dlg.querySelector<HTMLButtonElement>('#oz-pop-otdr-submit')

  const closeDlg = () => dlg.remove()
  if (btnClose) btnClose.onclick = closeDlg
  if (btnCancel) btnCancel.onclick = closeDlg

  const updatePreview = () => {
    if (!prev) return
    const cId = parseInt(sel?.value || '', 10)
    const d = parseFloat(inp?.value || '')
    if (!cId || Number.isNaN(d) || d <= 0) {
      prev.textContent =
        '💡 Ingresa la distancia en metros para calcular el vano y poste más cercano.'
      return
    }
    if (typeof FTTHMapa.calcularEventoOTDR === 'function') {
      const calc = FTTHMapa.calcularEventoOTDR(cId, d, aid, dirNorm)
      if (calc) {
        const vano = calc.postePrev
          ? `Cerca de Poste #${String(calc.postePrev.numero ?? '')}`
          : 'Sobre el tendido del cable'
        const negrita = document.createElement('b')
        negrita.textContent = `Punto a ${d.toFixed(1)} m`
        prev.replaceChildren(
          '📍 ',
          negrita,
          ` (Total cable: ${calc.totalM.toFixed(1)} m) · ${vano} · Pérdida est.: -${calc.atenuacionEstimadaDb} dB`
        )
      }
    }
  }

  inp?.addEventListener('input', updatePreview)
  sel?.addEventListener('change', updatePreview)

  if (btnSubmit) {
    btnSubmit.onclick = () => {
      const cId = parseInt(sel?.value || '', 10)
      const dist = parseFloat(inp?.value || '')
      if (!cId || Number.isNaN(dist) || dist <= 0) {
        ctxOtdr?.toast?.('Ingresa una distancia válida en metros.')
        return
      }
      closeDlg()
      ctxOtdr?.cerrarArmarioNativo?.()
      if (typeof FTTHMapa.localizarEventoOTDR === 'function') {
        FTTHMapa.localizarEventoOTDR(cId, dist, aid, dirNorm)
      }
    }
  }

  inp?.focus()
}
