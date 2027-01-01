/**
 * vistas.ts
 * Renderizado del lienzo dinámico (cables, buffers, hilos, splitters, equipos),
 * vista Rack y vista Matriz para Caja/Manga.
 */
import { createUiIcon } from '@/lib/ui/icons'
import { popEl, renderEtiquetasPills, shellSvg } from './domHelpers'
import type { PopPapelState } from './domTypes'
import {
  EIA598_BUFFERS,
  agruparCablesDeNodo,
  esTipoAC,
  strokeForFiberColor,
  textOnFiberColor,
} from './popPapelPure'
import type { CableAgrupado, PopHiloDto, PopPuertoDto } from './types'

export function crearVistasCaja(state: PopPapelState) {
  function renderPort(port: PopPuertoDto, side: string): HTMLElement {
    const portState = String(port.estado || 'libre').toLowerCase()
    const lit = port.potencia_dbm != null || port.estado_luz === 'iluminado'
    const potVal = lit && port.potencia_dbm != null ? Number(port.potencia_dbm).toFixed(2) : null
    const extraTitle =
      potVal != null ? ` · Potencia: +${potVal} dBm (${port.origen || 'Señal activa'})` : ''
    const portStyle = lit
      ? 'box-shadow:0 0 6px #22c55e, 0 0 10px #22c55e; background:#22c55e !important;'
      : ''
    return popEl(
      'span',
      {
        class: `pop-paper-port ${side || ''} ${portState !== 'libre' ? 'is-used' : ''}${lit ? ' is-lit' : ''}`,
        attrs: {
          'data-port-type': 'device',
          'data-port-id': String(port.id || ''),
          'data-device-id': String(port.dispositivo_id || ''),
        },
        style: portStyle,
        title: `${String(port.etiqueta || `${String(port.direccion ?? '')}-${String(port.puerto_no ?? '')}`)}${extraTitle}`,
      },
      popEl('i', null)
    )
  }

  function renderCable(cable: CableAgrupado, index: number): HTMLElement {
    const side = cable.lado === 'salida' ? 'salida' : 'entrada'
    const cKey = cable.key || `${cable.id}_${side}`
    const saved = state.cablePositions[cKey] || state.cablePositions[String(cable.id)]
    const x = saved ? saved.x : side === 'entrada' ? 1520 : 2140
    const y = saved ? saved.y : 1260 + index * 200
    const fibers = cable.fibras || []

    const isLeft = side === 'entrada'
    const sideLetter = isLeft ? 'L' : 'R'
    const tubosMapOz = new Map<number, PopHiloDto[]>()
    fibers.forEach((f) => {
      const tNum = Number(f.tubo_no) || 1
      const arr = tubosMapOz.get(tNum) || []
      arr.push(f)
      tubosMapOz.set(tNum, arr)
    })
    const sortedTubosOz = Array.from(tubosMapOz.keys()).sort((a, b) => a - b)
    const empalmesNodo = state.nodeData?.empalmes || []
    const isFiberEmpalmada = (fid: number | string | undefined) =>
      empalmesNodo.some(
        (e) => Number(e.fibra_a_id) === Number(fid) || Number(e.fibra_b_id) === Number(fid)
      )

    let tabsNode: HTMLElement | null = null
    if (sortedTubosOz.length > 1) {
      tabsNode = popEl(
        'div',
        {
          class: 'oz-v6-buf-tabs',
          style: `display:flex; gap:3px; flex-wrap:wrap; margin-bottom:4px; justify-content:${isLeft ? 'flex-start' : 'flex-end'};`,
        },
        ...sortedTubosOz.map((bNum) => {
          const bInfo = EIA598_BUFFERS[(bNum - 1) % 12]
          const bKey = `${cKey}-${bNum}`
          const isCol = state.closedBuffers.has(bKey)
          const tCol = textOnFiberColor(bInfo.hex)
          return popEl('button', {
            type: 'button',
            class: `oz-v6-buf-tab ${isCol ? 'is-closed' : ''}`,
            attrs: { 'data-toggle-buf': bKey },
            style: `background:${isCol ? 'rgba(255,255,255,0.75)' : bInfo.hex}; color:${isCol ? '#1e293b' : tCol}; border:1px solid #111; border-radius:3px; font-size:7px; font-weight:800; padding:1px 4px; cursor:pointer;`,
            text: `B${bNum}`,
          })
        })
      )
    }

    const blocksNodes = sortedTubosOz.map((bNum) => {
      const bFibers = tubosMapOz.get(bNum) || []
      const bufInfo = EIA598_BUFFERS[(bNum - 1) % 12] || { name: 'Azul', hex: '#009fe3' }
      const bKey = `${cKey}-${bNum}`
      const isCollapsed = state.closedBuffers.has(bKey) && sortedTubosOz.length > 1
      const subCode = `${bFibers.length}-${cable.nombre} ${bNum}`
      const cableTip = `${cable.nombreVisible || cable.nombre} · ${fibers.length} Hilos · ${isLeft ? 'Entrada (L)' : 'Salida (R)'} · Arrastra para mover · Clic der. = Opciones`
      const tagsNode = renderEtiquetasPills(cable.etiquetas, cable.etiquetas_colores, cable)
      const sheath = popEl(
        'div',
        { class: `oz-v6-sheath ${isLeft ? 'is-left' : 'is-right'}`, attrs: { 'data-oz-tip': cableTip } },
        popEl(
          'div',
          { class: 'oz-v6-sheath-text', attrs: { 'data-edit-cable': String(cable.id) } },
          popEl('b', { text: cable.nombreVisible || cable.nombre }),
          popEl('small', { text: subCode }),
          ...(tagsNode ? [tagsNode] : [])
        )
      )
      const bufferBar = popEl('div', {
        class: 'oz-v6-buffer-bar',
        attrs: { 'data-oz-tip': cableTip },
        style: `background:${bufInfo.hex};`,
      })

      const rowSlots = bFibers.map((fiber, idx) => {
        const globalNum = fiber.hilo_global_no || fiber.global || idx + 1
        const fColor =
          fiber.color_hex ||
          EIA598_BUFFERS[((fiber.hilo_no_en_tubo || idx + 1) - 1) % 12].hex
        const strokeCol = strokeForFiberColor(fColor)
        const used = isFiberEmpalmada(fiber.fibra_id)
        const lit = fiber.potencia_dbm != null || fiber.estado_luz === 'iluminado'
        const potVal =
          fiber.potencia_dbm != null
            ? `${Number(fiber.potencia_dbm) > 0 ? '+' : ''}${Number(fiber.potencia_dbm).toFixed(2)} dBm`
            : ''
        const tip = `${sideLetter}${String(globalNum)} (${cable.nombre})${potVal ? ` · ${potVal}` : ''}${fiber.origen ? ` · ${fiber.origen}` : ''}`
        const circle = popEl(
          'span',
          {
            class: `pop-paper-cable-port ${side === 'salida' ? 'left' : 'right'} oz-v6-strand-port ${lit ? 'is-lit' : ''}`,
            attrs: {
              'data-port-type': 'cable',
              'data-cable-id': String(cable.id),
              'data-fibra-id': String(fiber.fibra_id ?? ''),
              'data-lado': side,
              'data-color': String(fColor ?? ''),
              'data-oz-tip': tip,
            },
            style: `background:${used ? fColor : '#f8fafc'}; border:1.2px solid ${strokeCol}; color:${used ? textOnFiberColor(fColor) : '#111111'};`,
          },
          String(globalNum),
          used ? popEl('span', { class: `oz-v6-strand-arrow ${isLeft ? 'is-left' : 'is-right'}` }) : null
        )
        const dotted = popEl('span', {
          class: 'oz-v6-dotted',
          style: `border-top-color:${strokeCol};`,
        })
        return popEl(
          'div',
          {
            class: `pop-paper-cable-row oz-v6-strand-row ${isLeft ? 'is-left' : 'is-right'}`,
            attrs: { 'data-oz-tip': tip },
          },
          ...(isLeft ? [dotted, circle] : [circle, dotted])
        )
      })

      const strandsCol = popEl(
        'div',
        { class: `oz-v6-strands-col ${isCollapsed ? 'is-collapsed' : ''}` },
        ...rowSlots
      )
      return popEl(
        'div',
        {
          class: `oz-v6-cable-unit ${isLeft ? 'is-left' : 'is-right'} ${isCollapsed ? 'is-collapsed' : ''}`,
          attrs: { 'data-cable-id': String(cable.id), 'data-buffer': String(bNum) },
        },
        ...(isLeft ? [sheath, bufferBar, strandsCol] : [strandsCol, bufferBar, sheath])
      )
    })

    return popEl(
      'article',
      {
        class: `pop-paper-cable pop-paper-cable--${side} oz-v6-cable`,
        attrs: {
          'data-drag-item': 'cable',
          'data-item-id': cKey,
          'data-cable-id': String(cable.id),
          'data-cable-side': side,
        },
        style: `left:${x}px;top:${y}px;`,
      },
      ...(tabsNode ? [tabsNode] : []),
      ...blocksNodes
    )
  }

  function renderWorld(category: string): Node[] {
    const devices = Array.isArray(state.nodeData?.dispositivos) ? state.nodeData.dispositivos : []
    const cables = agruparCablesDeNodo(state.nodeData?.hilos)
    if (!devices.length && !cables.length) {
      return [
        popEl(
          'div',
          { class: 'pop-paper-world-note' },
          category,
          popEl('br'),
          'Panel dinámico vacío preparado para conexiones reales.'
        ),
      ]
    }

    const deviceNodes = devices.map((device, index) => {
      const catalogType = state.splitterTypes.find((type) => Number(type.id) === Number(device.tipo_id))
      const props = catalogType?.propiedades || {}
      const deviceType = String(device.tipo || '').toLowerCase()
      const visualType =
        deviceType === 'switch'
          ? 'SWITCH'
          : deviceType === 'olt'
            ? 'OLT'
            : deviceType === 'odf'
              ? 'ODF'
              : deviceType === 'splitter'
                ? 'SPLITTER'
                : String(device.tipo || 'EQUIPO').toUpperCase()
      const division = device.division || String(props.relacion_division || 'sin división')
      const ports = (state.nodeData?.puertos || []).filter(
        (port) => Number(port.dispositivo_id) === Number(device.id)
      )
      const inputs = ports.filter((port) => port.direccion === 'IN')
      const outputs = ports.filter((port) => port.direccion === 'OUT')
      const rows =
        outputs.length ||
        Number(device.puertos_out) ||
        (visualType === 'OLT' ? 8 : visualType === 'SWITCH' ? 12 : visualType === 'ODF' ? 24 : 1)
      const devIdStr = String(device.id ?? '')
      const savedDevPos = state.devicePositions[devIdStr]
      const position =
        savedDevPos ||
        state.nodeData?.posiciones?.[devIdStr] || {
          x: 1820 + (index % 2) * 220,
          y: 1280 + Math.floor(index / 2) * 240,
        }

      if (visualType === 'SPLITTER') {
        let claseSplitter = 'AF'
        if (device.tipo_id) {
          const catalogTipo = state.splitterTypes.find((t) => t.id === device.tipo_id)
          if (catalogTipo && esTipoAC(catalogTipo)) claseSplitter = 'AC'
        }
        if (device.propiedades && String(device.propiedades.clase || '').toUpperCase() === 'AC') {
          claseSplitter = 'AC'
        }
        const pIn: PopPuertoDto = inputs[0] ||
          ports.find((p) => String(p.direccion || '').toUpperCase() === 'IN') || {
            id: '',
            etiqueta: 'IN 1',
            direccion: 'IN',
            puerto_no: 1,
          }
        const pInLit = pIn.potencia_dbm != null
        const outList = outputs.length
          ? outputs
          : ports.filter((p) => String(p.direccion || '').toUpperCase() !== 'IN')
        const divisionStr = device.division || (outList.length ? `1:${outList.length}` : '1:8')
        const titulo = device.serie || `SPLITTER ${claseSplitter} ${divisionStr}`
        const devProps = device.propiedades || {}
        const devTagsList =
          Array.isArray(device.etiquetas) && device.etiquetas.length
            ? device.etiquetas
            : Array.isArray(devProps.etiquetas) && devProps.etiquetas.length
              ? devProps.etiquetas
              : device.etiqueta
                ? [device.etiqueta]
                : devProps.etiqueta
                  ? [String(devProps.etiqueta)]
                  : []
        const devColores =
          device.etiquetas_colores || (devProps.etiquetas_colores as Record<string, string>) || {}
        const ozTagsNode = renderEtiquetasPills(devTagsList, devColores, device)

        const SPL_W = 38
        const outCount = Math.max(2, outList.length || 8)
        const STEP_OUT = 10.5
        const SPL_H = Math.max(78, Math.round((outCount - 1) * STEP_OUT + 14))
        const inY = Math.round(SPL_H / 2)
        const inPotStr =
          pInLit && pIn.potencia_dbm != null
            ? `${Number(pIn.potencia_dbm) > 0 ? '+' : ''}${Number(pIn.potencia_dbm).toFixed(2)} dBm`
            : '— dBm'
        const inTip = `${titulo} · IN · Potencia: ${inPotStr}`

        const outPorts = outList.map((outPort, idx) => {
          const oy = Math.round(7 + idx * STEP_OUT)
          const pOutLit = outPort.potencia_dbm != null
          const pOutPotStr =
            pOutLit && outPort.potencia_dbm != null
              ? `${Number(outPort.potencia_dbm) > 0 ? '+' : ''}${Number(outPort.potencia_dbm).toFixed(2)} dBm`
              : '— dBm'
          const usedOut = (state.nodeData?.empalmes || []).some(
            (e) =>
              Number(e.puerto_id) === Number(outPort.id) ||
              Number(e.puerto_origen_id) === Number(outPort.id) ||
              Number(e.fibra_a_id) === -Number(outPort.id) ||
              Number(e.fibra_b_id) === -Number(outPort.id)
          )
          const tipOut = `${titulo} · OUT ${idx + 1} · ${usedOut ? 'Conectado' : 'Libre'} · Potencia: ${pOutPotStr}`
          return popEl('span', {
            class: 'pop-paper-cable-port right oz-v6-spl-out',
            attrs: {
              'data-port-type': 'device',
              'data-port-id': String(outPort.id || ''),
              'data-device-id': devIdStr,
              'data-color': '#000000',
              'data-oz-tip': tipOut,
            },
            style: `position:absolute; left:${SPL_W - 4}px; top:${oy - 4}px; width:8px; height:8px; border-radius:50%; background:#ffffff; border:1.5px solid #000000; z-index:16;`,
          })
        })

        const divNorm = String(divisionStr).replace(':', 'x')
        const splTip = `${titulo} (${divNorm} ${claseSplitter}) · Atenuación: -${String(device.atenuacion_db != null ? device.atenuacion_db : '10.5')} dB · Arrastra para mover · Clic der. = Opciones`
        const svg = shellSvg('svg', {
          width: SPL_W,
          height: SPL_H,
          viewBox: `0 0 ${SPL_W} ${SPL_H}`,
          style: 'overflow:visible; display:block;',
        })
        const poly = shellSvg('polygon', {
          points: `0,${inY} ${SPL_W},0 ${SPL_W},${SPL_H}`,
          class: 'oz-v6-spl-poly',
        })
        svg.appendChild(poly)

        const stage = popEl(
          'div',
          {
            class: 'oz-v6-spl-stage',
            attrs: { 'data-oz-tip': splTip },
            style: `position:relative; width:${SPL_W}px; height:${SPL_H}px;`,
          },
          svg,
          popEl('span', {
            class: `pop-paper-cable-port left oz-v6-spl-in ${pInLit ? 'is-lit' : ''}`,
            attrs: {
              'data-port-type': 'device',
              'data-port-id': String(pIn.id || ''),
              'data-device-id': devIdStr,
              'data-color': '#475569',
              'data-oz-tip': inTip,
            },
            style: `position:absolute; left:-4.5px; top:${inY - 4.5}px; width:9px; height:9px; border-radius:50%; background:#ffffff; border:1.6px solid #000000; z-index:16;`,
          }),
          ...outPorts
        )
        const caption = popEl(
          'div',
          {
            class: 'oz-v6-spl-caption',
            attrs: { 'data-edit-device': devIdStr },
            title: 'Clic para editar propiedades y etiquetas · Clic derecho para opciones',
          },
          popEl('b', { text: titulo }),
          popEl('small', { text: `(${divNorm} ${claseSplitter})` }),
          ...(ozTagsNode ? [ozTagsNode] : [])
        )
        return popEl(
          'article',
          {
            class: 'pop-paper-cable pop-paper-cable--splitter oz-v6-splitter',
            attrs: { 'data-drag-item': 'device', 'data-item-id': devIdStr },
            style: `left:${Number(position.x) || 0}px;top:${Number(position.y) || 0}px; position:absolute;`,
          },
          stage,
          caption
        )
      }

      const portRows = Array.from({ length: rows }, (_, row) =>
        popEl(
          'div',
          { class: 'pop-paper-port-row' },
          popEl(
            'span',
            { class: 'pop-paper-input-cell' },
            popEl('span', { text: visualType === 'OLT' ? (row < 8 ? 'PON' : 'UP') : visualType })
          ),
          popEl('span', {
            class: 'pop-paper-port-label',
            text: visualType === 'OLT' ? (row < 8 ? `PON ${row + 1}` : `UP ${row - 7}`) : `P ${row + 1}`,
          }),
          renderPort(outputs[row] || { direccion: 'OUT', puerto_no: row + 1, estado: 'libre' }, 'right')
        )
      )
      const devPropsGen = device.propiedades || {}
      const devGenTags =
        Array.isArray(device.etiquetas) && device.etiquetas.length
          ? device.etiquetas
          : Array.isArray(devPropsGen.etiquetas) && devPropsGen.etiquetas.length
            ? devPropsGen.etiquetas
            : device.etiqueta
              ? [device.etiqueta]
              : devPropsGen.etiqueta
                ? [String(devPropsGen.etiqueta)]
                : []
      const devGenCols =
        device.etiquetas_colores || (devPropsGen.etiquetas_colores as Record<string, string>) || {}
      const devGenTagsNode = renderEtiquetasPills(devGenTags, devGenCols, device)

      return popEl(
        'article',
        {
          class: `pop-paper-device pop-paper-device--${visualType.toLowerCase()}`,
          attrs: { 'data-drag-item': 'device', 'data-item-id': devIdStr },
          style: `left:${Number(position.x) || 0}px;top:${Number(position.y) || 0}px`,
        },
        popEl(
          'div',
          { class: 'pop-paper-device-head' },
          popEl('b', { text: device.serie || `${visualType} 1x${rows}` }),
          popEl(
            'div',
            { class: 'pop-paper-device-actions' },
            popEl(
              'button',
              {
                type: 'button',
                class: 'pop-paper-device-edit',
                attrs: { 'data-edit-device': devIdStr },
                title: 'Editar etiqueta o anotación',
              },
              createUiIcon('edit', { size: 16 })
            ),
            popEl('button', {
              type: 'button',
              class: 'pop-paper-device-action is-danger',
              attrs: { 'data-delete-device': devIdStr },
              title: 'Eliminar',
              text: '×',
            })
          ),
          popEl(
            'small',
            null,
            `${visualType} 1:${rows}`,
            popEl('br'),
            `${device.atenuacion_db == null ? 'Sin pérdida' : `${String(device.atenuacion_db)} dB`} · ${division}`,
            popEl('br'),
            `Nodo #${String(state.current?.id ?? '')}`,
            popEl('br'),
            device.estado === 'operativo' ? 'Implementado' : device.estado || 'Implementado'
          ),
          ...(devGenTagsNode ? [devGenTagsNode] : [])
        ),
        popEl('div', { class: 'pop-paper-device-body' }, ...portRows)
      )
    })

    let entradaCount = 0
    let salidaCount = 0
    const cableNodes = cables.map((cable) => {
      const idx = cable.lado === 'salida' ? salidaCount++ : entradaCount++
      return renderCable(cable, idx)
    })
    const svgConexiones = shellSvg('svg', { class: 'pop-paper-connections', 'aria-hidden': 'true' }, [])
    return [svgConexiones, ...cableNodes, ...deviceNodes]
  }

  function renderRack(category: string): HTMLElement {
    const devices = state.nodeData?.dispositivos || []
    const rows = devices.map((device, index) => {
      const type = String(device.tipo || device.tipo_nombre || 'EQUIPO').toUpperCase()
      return popEl(
        'div',
        { class: 'pop-paper-rack-unit', attrs: { 'data-drag-item': 'device', 'data-item-id': String(device.id ?? '') } },
        popEl('span', { class: 'pop-paper-rack-u', text: `${index + 1}U` }),
        popEl('b', { text: device.serie || type }),
        popEl('small', { text: device.division || 'Puertos y conexiones' }),
        popEl('button', { type: 'button', attrs: { 'data-edit-device': String(device.id ?? '') }, text: '✎' })
      )
    })
    return popEl(
      'section',
      { class: 'pop-paper-view pop-paper-v25-rack' },
      popEl(
        'div',
        { class: 'pop-paper-rackwrap' },
        popEl(
          'div',
          { class: 'pop-paper-rack' },
          popEl(
            'div',
            { class: 'pop-paper-rack-head' },
            popEl('b', { text: `▣ ${category}` }),
            popEl('small', {
              text: `${devices.length} equipos · ${(state.nodeData?.empalmes || []).length} conexiones`,
            })
          ),
          popEl(
            'div',
            { class: 'pop-paper-rack-slots' },
            ...(rows.length
              ? rows
              : [
                  popEl('div', {
                    class: 'pop-paper-rack-empty',
                    text: 'RACK 19" VACÍO Agrega OLT, ODF o Switch Core desde la MATRIZ.',
                  }),
                ])
          )
        )
      )
    )
  }

  function renderMatrix(): HTMLElement {
    const devices = state.nodeData?.dispositivos || []
    const cables = agruparCablesDeNodo(state.nodeData?.hilos)
    const rows = devices.map((device) =>
      popEl(
        'div',
        { class: 'pop-paper-matrix-row' },
        popEl('b', { text: device.serie || device.tipo || 'Equipo' }),
        popEl('span', { text: device.division || 'Puertos' }),
        popEl('span', { text: device.estado || 'Implementado' })
      )
    )
    const cableRows = cables.map((cable) =>
      popEl(
        'div',
        { class: 'pop-paper-matrix-row is-cable' },
        popEl('b', { text: `▰ ${cable.nombre}` }),
        popEl('span', { text: `${cable.fibras.length} hilos` }),
        popEl('span', { text: cable.lado.toUpperCase() })
      )
    )
    return popEl(
      'section',
      { class: 'pop-paper-matrix' },
      popEl(
        'div',
        { class: 'pop-paper-matrix-card' },
        popEl(
          'div',
          { class: 'pop-paper-matrix-title' },
          popEl(
            'div',
            null,
            popEl('h2', { text: 'MATRIZ · EQUIPOS Y CABLES' }),
            popEl('p', {
              text: 'Los elementos agregados aquí se representan en el papel dinámico del POP.',
            })
          ),
          popEl('button', {
            type: 'button',
            class: 'pop-paper-btn is-dark',
            attrs: { 'data-action': 'add-equipment' },
            text: '+ AGREGAR ELEMENTO',
          })
        ),
        popEl(
          'div',
          { class: 'pop-paper-matrix-actions' },
          popEl('button', {
            type: 'button',
            class: 'pop-paper-btn',
            attrs: { 'data-matrix-cable': 'entrada' },
            text: '+ CABLE DE ENTRADA',
          }),
          popEl('button', {
            type: 'button',
            class: 'pop-paper-btn',
            attrs: { 'data-matrix-cable': 'salida' },
            text: '+ CABLE DE SALIDA',
          })
        ),
        popEl(
          'div',
          { class: 'pop-paper-matrix-head' },
          popEl('span', { text: 'Elemento' }),
          popEl('span', { text: 'Puertos / hilos' }),
          popEl('span', { text: 'Estado / lado' })
        ),
        ...(rows.length
          ? rows
          : [popEl('div', { class: 'pop-paper-empty', text: 'No hay equipos instalados.' })]),
        ...cableRows
      )
    )
  }

  function renderTab(category: string): HTMLElement {
    if (state.activeTab === 'matrix') return renderMatrix()
    if (state.activeTab === 'dyn') {
      return popEl(
        'section',
        { class: 'pop-paper-dyn', attrs: { id: 'pop-paper-dyn' } },
        popEl(
          'div',
          { class: 'pop-paper-world', attrs: { id: 'pop-paper-world' } },
          ...renderWorld(category)
        )
      )
    }
    return renderRack(category)
  }

  return { renderTab, renderWorld, renderCable, renderPort, renderRack, renderMatrix }
}
