/**
 * diagrama.ts
 * Diagrama lógico de un nodo (caja NAP / manga / ODF / armario / OLT).
 * Migrado desde `frontend/js/diagrama/ftth-diagrama.js` a TypeScript estricto.
 */
import { FTTHPlantillas } from '@/lib/catalogo/plantillas'
import { legacyContext } from '@/lib/legacy/registry'
import { FTTHMapa } from '@/lib/map/mapa'
import { dialogs } from '@/lib/ui/dialogs'
import { showToast } from '@/lib/ui/toast'
import {
  AREA_ALTO_MIN,
  AREA_ANCHO_MIN,
  AREA_MARGEN,
  CATEGORIAS_APARATO,
  NODO_ALTO,
  NODO_ANCHO,
  VISTA_PASO,
  avisoUtil,
  calcularCajaCentrada,
  calcularSitiosGrid,
  esNodo,
  etiquetaAparato,
  ladoDeHilo,
  limitarK,
  limitarPosicion,
  limitarTamanoPanel,
  sufijoTipo,
  type Caja2D,
  type DispositivoLayoutInput,
  type HiloLadoInput,
  type Medida2D,
  type Pos2D,
  type TipoAparatoInput,
  type VistaEstado,
} from './diagramaPure'
import { FTTHFusiones } from './fusiones'
import type { FusionRecord } from './fusionesPure'

interface NodoInfo {
  box_id?: number | string
  nombre?: string
  codigo?: string
  tipo_nombre?: string
  categoria?: string
  estado?: string
  conmuta_hilos?: boolean
}

interface HiloDto extends HiloLadoInput {
  fibra_id?: number | string
  cable_id?: number | string
  cable?: string
  cable_tipo?: Record<string, unknown> | null
  nombre?: string
  tubo_no?: number | string
  hilo_global_no?: number | string
  holgura_m?: number | string
  estado?: string
  perfil?: string
}

interface DispositivoDto extends DispositivoLayoutInput {
  tipo?: string
  division?: string
  serie?: string
  atenuacion_db?: number | string | null
}

interface PuertoDto {
  id?: number | string
  dispositivo_id?: number | string
  etiqueta?: string
  direccion?: string
  estado?: string
  tipo_conector?: string
}

interface EmpalmeDto {
  id?: number | string
  fibra_a_id: number | string
  extremo_a?: string
  puerto_id?: number | string | null
  fibra_b_id?: number | string | null
  extremo_b?: string
  waypoints?: Array<{ x: number; y: number }>
}

interface FibraDivisibleDto {
  id: number | string
  nombre?: string
  color_hex?: string
}

interface CableDivisibleDto {
  cable_id: number | string
  nombre?: string
  accion?: string
  extremo?: string
  fibras?: FibraDivisibleDto[]
}

interface NodoDiagramaDto {
  nodo?: NodoInfo
  hilos?: HiloDto[]
  hilos_que_terminan?: HiloDto[]
  dispositivos?: DispositivoDto[]
  puertos?: PuertoDto[]
  empalmes?: EmpalmeDto[]
  advertencias?: unknown[]
  cables_divisibles?: CableDivisibleDto[]
  cables_proyecto_total?: number
}

interface TipoCatalogoDto extends TipoAparatoInput {
  id: number | string
  nombre_id?: string
}

interface TiposServiceApi {
  getTipos?: (categoria: string) => Promise<TipoCatalogoDto[]>
  openModal?: (categoria: string) => void
}

interface IconosApi {
  url?: (categoria: string) => string
}

interface AbrirOpciones {
  tipoNombre?: string
  categoria?: string
}

interface SeleccionEstado {
  tipo: 'hilo' | 'puerto'
  id: number
}

interface MuebleDrag {
  id: number
  el: HTMLElement
  x0: number
  y0: number
  px: number
  py: number
  movido: boolean
  vx0: number
  vy0: number
}

interface ArrastreLienzo {
  x: number
  y: number
  movido: boolean
}

interface ResizeEstado {
  x0: number
  y0: number
  w: number
  h: number
}

type ElProps = Record<string, string | number | boolean | null | undefined>
type ElChild = Node | string | number | boolean | null | undefined

function getTiposService(): TiposServiceApi | null {
  const s = legacyContext.services.tipos
  return s && typeof s === 'object' ? (s as TiposServiceApi) : null
}

function getIconosApi(): IconosApi | null {
  const m = legacyContext.modules.FTTHIconos
  return m && typeof m === 'object' ? (m as IconosApi) : null
}

function crearEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElProps = {},
  ...hijos: ElChild[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = String(v)
    else if (k === 'text') el.textContent = String(v)
    else if (k === 'style') el.style.cssText = String(v)
    else if (k === 'checked' && el instanceof HTMLInputElement) el.checked = Boolean(v)
    else if (k === 'selected' && el instanceof HTMLOptionElement) el.selected = Boolean(v)
    else if (k === 'value' && (el instanceof HTMLInputElement || el instanceof HTMLOptionElement || el instanceof HTMLSelectElement)) {
      el.value = String(v)
    } else el.setAttribute(k, String(v))
  }
  for (const h of hijos) {
    if (h == null || h === false) continue
    el.append(h instanceof Node ? h : document.createTextNode(String(h)))
  }
  return el
}

function crearFTTHDiagrama() {
  const PANEL_CLAVE = 'ftth.diagrama.panel'
  const otdrBound = new WeakSet<Element>()

  let _datos: NodoDiagramaDto | null = null
  let _boxId: number | string | null = null
  let _sel: SeleccionEstado | null = null
  let _cargando = false
  let _uiLista = false
  let _pos: Record<number, Pos2D> = {}
  let _medidas: Record<number, Medida2D> = {}
  let _posSucias = false
  let _redimensionando: ResizeEstado | null = null
  let _vista: VistaEstado = { x: 0, y: 0, k: 1 }
  let _vistaTocada = false
  let _lienzoListo = false
  let _arrastre: ArrastreLienzo | null = null
  let _nitidezTimer: ReturnType<typeof setTimeout> | null = null
  let _modoEliminar = false
  let _mueble: MuebleDrag | null = null
  let _aparatosListos = false

  // ── Utilidades ────────────────────────────────────────────────────────────
  function apiUrl(path: string): string {
    if (path.startsWith('http://') || path.startsWith('https://')) return path
    const origin = window.location.origin
    if (origin && origin !== 'null' && !origin.includes('file://')) {
      return origin + (path.startsWith('/') ? path : '/' + path)
    }
    return 'http://127.0.0.1:8000' + (path.startsWith('/') ? path : '/' + path)
  }

  function aviso(msg: string, tipo?: 'info' | 'success' | 'warning' | 'error' | 'aviso'): void {
    const nivel = tipo === 'aviso' ? 'warning' : (tipo || 'info')
    showToast(msg, nivel)
  }

  async function confirmar(
    message: string,
    opts?: { title?: string; confirmLabel?: string; danger?: boolean }
  ): Promise<boolean> {
    return dialogs.confirm({ title: 'Confirmar acción', message, ...opts })
  }

  // ── Referencias del modal ─────────────────────────────────────────────────
  function modal(): HTMLElement | null {
    return document.getElementById('ftth-diagrama-modal')
  }
  function cuerpo(): HTMLElement | null {
    return document.getElementById('diag-body')
  }
  function pie(): HTMLElement | null {
    return document.getElementById('diag-pie')
  }
  function titulo(): HTMLElement | null {
    return document.getElementById('diag-title')
  }
  function badge(): HTMLElement | null {
    return document.getElementById('diag-badge')
  }
  function marca(): HTMLElement | null {
    return document.getElementById('diag-mark')
  }
  function sub(): HTMLElement | null {
    return document.getElementById('diag-sub')
  }
  function viewport(): HTMLElement | null {
    return document.getElementById('diag-viewport')
  }
  function areaAparatos(): HTMLElement | null {
    return document.getElementById('diag-area-dispositivos')
  }
  function tarjeta(): HTMLElement | null {
    return document.querySelector<HTMLElement>('#ftth-diagrama-modal .app-card')
  }

  function cerrar(): void {
    const m = modal()
    if (m) m.classList.add('hidden')
    _sel = null
  }

  function abrir(boxId: number | string, opciones?: AbrirOpciones): void {
    const m = modal()
    if (!m) {
      aviso('No se encontró el modal del diagrama (revisa index.html).', 'error')
      return
    }
    const opts = opciones || {}
    _boxId = boxId
    _sel = null
    _datos = null
    _pos = {}
    _medidas = {}
    _posSucias = false
    _mueble = null
    marcarPendiente(false)
    reiniciarVista()
    restaurarPanel()

    m.classList.remove('hidden')
    bindChrome()
    const t = titulo()
    if (t) t.textContent = opts.tipoNombre ? `${opts.tipoNombre} #${boxId}` : `Nodo #${boxId}`
    const b = badge()
    if (b) {
      b.textContent = 'Cargando…'
      b.classList.remove('diag-status--off')
    }
    ponerIcono(opts.categoria, 18)
    sub()?.replaceChildren()
    ponerMensajeCuerpo('diag-vacio', 'Cargando el diagrama lógico…')
    pie()?.replaceChildren()

    void cargar()
  }

  async function cargar(): Promise<void> {
    if (!_boxId || _cargando) return
    _cargando = true
    try {
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/nodo`), { cache: 'no-store' })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: unknown }
        mostrarError(err.detail || `No se pudo leer el nodo (error ${res.status}).`)
        return
      }
      _datos = (await res.json()) as NodoDiagramaDto
      pintar()
      const fusionesDto: FusionRecord[] = []
      ;(_datos.empalmes || []).forEach((e) => {
        fusionesDto.push({
          id: e.id,
          strandId: e.fibra_a_id,
          extremo: e.extremo_a || 'entrada',
          portId: e.puerto_id ?? undefined,
          strandBId: e.fibra_b_id ?? undefined,
          extremoB: e.extremo_b || 'salida',
          waypoints: e.waypoints || [],
        })
      })
      FTTHFusiones.cargarFusiones(fusionesDto)
    } catch (e) {
      console.error('[diagrama] error de red:', e)
      mostrarError('No se pudo contactar al servidor.')
    } finally {
      _cargando = false
    }
  }

  function mostrarError(texto: unknown): void {
    let msg: unknown = texto
    if (Array.isArray(texto)) {
      msg = texto
        .map((item) => {
          if (typeof item === 'object' && item !== null && 'msg' in item) {
            return String((item as { msg?: unknown }).msg)
          }
          return JSON.stringify(item)
        })
        .join(' | ')
    } else if (typeof texto === 'object' && texto !== null) {
      const obj = texto as { msg?: unknown; detail?: unknown; message?: unknown }
      msg = obj.msg || obj.detail || obj.message || JSON.stringify(texto)
    }
    ponerMensajeCuerpo('diag-error', String(msg || 'Error al cargar el diagrama'))
    const b = badge()
    if (b) b.textContent = 'Error'
  }

  function ponerIcono(categoria: string | undefined, tam: number): void {
    const cont = marca()
    if (!cont) return
    cont.replaceChildren()
    const iconos = getIconosApi()
    if (!categoria || !iconos || typeof iconos.url !== 'function') return
    const img = document.createElement('img')
    img.src = iconos.url(categoria)
    img.alt = String(categoria)
    img.className = 'ftth-icono'
    img.width = tam
    img.height = tam
    img.style.cssText = `width:${tam}px;height:${tam}px;object-fit:contain;vertical-align:middle;`
    cont.appendChild(img)
  }

  function ponerMensajeCuerpo(clase: string, texto: string): void {
    const cont = cuerpo()
    if (!cont) return
    const div = document.createElement('div')
    div.className = clase
    div.textContent = String(texto ?? '')
    cont.replaceChildren(div)
  }

  function pintar(): void {
    const d = _datos
    const c = cuerpo()
    if (!d || !c) return
    const nodo = d.nodo || {}

    const t = titulo()
    if (t) t.textContent = `${nodo.tipo_nombre || 'Nodo'} #${String(nodo.box_id ?? '')}`
    const b = badge()
    if (b) {
      b.textContent = nodo.estado || 'Activo'
      b.classList.toggle('diag-status--off', nodo.conmuta_hilos === false)
    }
    ponerIcono(nodo.categoria, 18)

    const identName = document.getElementById('diag-identity-name')
    const identCode = document.getElementById('diag-identity-code')
    if (identName) identName.textContent = nodo.nombre || nodo.tipo_nombre || `Nodo #${String(nodo.box_id ?? '')}`
    if (identCode) identCode.textContent = String(nodo.codigo || nodo.box_id || '—')

    sub()?.replaceChildren()

    const sitios = calcularSitiosGrid(d.dispositivos || [], _pos, _medidas)
    _pos = sitios

    const celdas: Node[] = []
    for (const lado of ['entrada', 'salida'] as const) {
      const col = crearEl('div', { class: 'diag-col' })
      const contenido = colHilos(d, lado)
      if (contenido.childNodes.length) col.appendChild(contenido)
      celdas.push(col)
    }
    const colDisp = colDispositivos(d, sitios)
    if (colDisp) celdas.push(colDisp)
    c.replaceChildren(...celdas)

    pintarPie()
    bindClicks()
    acomodar()
    FTTHFusiones.attachDiagramElements()

    if (!_vistaTocada) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(centrarAlAbrir)
      else centrarAlAbrir()
    }
  }

  function colHilos(d: NodoDiagramaDto, lado: 'entrada' | 'salida'): DocumentFragment {
    const esEntrada = lado === 'entrada'
    const hilos = (d.hilos_que_terminan || d.hilos || []).filter((x) => ladoDeHilo(x) === lado)
    const frag = document.createDocumentFragment()
    if (!hilos.length) return frag
    frag.appendChild(
      crearEl(
        'div',
        { class: 'diag-col-title' },
        `${esEntrada ? 'Entrada' : 'Salida'} `,
        crearEl('span', { text: `(${hilos.length})` })
      )
    )
    const porCable = new Map<
      number | string,
      { cable_id: number | string; nombre: string; tipo: Record<string, unknown> | null; items: HiloDto[] }
    >()
    hilos.forEach((x) => {
      const cid = x.cable_id ?? ''
      if (!porCable.has(cid)) {
        porCable.set(cid, {
          cable_id: cid,
          nombre: String(x.cable || `Cable #${String(cid)}`),
          tipo: x.cable_tipo || null,
          items: [],
        })
      }
      porCable.get(cid)?.items.push(x)
    })
    porCable.forEach((g) => {
      const propsTipo = g.tipo || {}
      const clave = FTTHPlantillas.resolverTipo({ categoria: 'cables', propiedades: propsTipo })
      const extremoA = propsTipo.extremo_A_id ? `A→Nodo #${String(propsTipo.extremo_A_id)}` : 'A→—'
      const extremoB = propsTipo.extremo_B_id ? `B→Nodo #${String(propsTipo.extremo_B_id)}` : 'B→—'
      const reservaA = propsTipo.reserva_A_m ? ` ${String(propsTipo.reserva_A_m)}m` : ''
      const reservaB = propsTipo.reserva_B_m ? ` ${String(propsTipo.reserva_B_m)}m` : ''
      const grupo = crearEl('div', {
        class: 'diag-grupo diag-grupo--fibra-pura',
        style: 'margin-bottom:12px; background:transparent; border:none; box-shadow:none;',
      })
      if (typeof FTTHPlantillas.render === 'function' && clave) {
        const datosVisuales = FTTHPlantillas.datosFibra(
          { id: g.cable_id, tipo: 'cables', nombre: g.nombre, propiedades_tipo: propsTipo },
          [],
          g.nombre
        )
        const card = FTTHPlantillas.render(clave, {
          ...datosVisuales,
          hilosReales: g.items,
          orientacion: esEntrada ? 'in' : 'out',
        })
        if (card instanceof Node) {
          grupo.appendChild(card)
          frag.appendChild(grupo)
          return
        }
      }
      const cab = crearEl(
        'div',
        { class: 'diag-grupo-cab', style: 'background:transparent;border:none;' },
        '🔌 ',
        crearEl('strong', {
          'data-diag-cable-id': String(g.cable_id),
          style: 'cursor:pointer;text-decoration:underline;',
          text: g.nombre,
        }),
        crearEl('span', { class: 'diag-grupo-info', text: `${g.items.length} hilo(s)` }),
        crearEl('span', {
          style: 'font-size:10px;color:#64748b;margin-left:8px;font-family:monospace;',
          text: `${extremoA}${reservaA} · ${extremoB}${reservaB}`,
        })
      )
      grupo.appendChild(cab)
      frag.appendChild(grupo)
    })
    return frag
  }

  function colDispositivos(d: NodoDiagramaDto, sitios: Record<number, Pos2D>): HTMLElement | null {
    const dispositivos = d.dispositivos || []
    if (!dispositivos.length) return null
    const puertos = d.puertos || []
    const mapaSitios = sitios || _pos || {}
    const col = crearEl('div', { class: 'diag-col diag-col--libre' })
    col.appendChild(
      crearEl(
        'div',
        { class: 'diag-col-title' },
        'Dispositivos ',
        crearEl('span', { text: `(${dispositivos.length})` }),
        crearEl('span', { class: 'diag-col-nota', text: ' · arrástralos y pulsa el disquete para guardar el orden' })
      )
    )
    const area = crearEl('div', {
      class: 'diag-area-dispositivos',
      id: 'diag-area-dispositivos',
      style: `width:${AREA_ANCHO_MIN}px; height:${AREA_ALTO_MIN}px;`,
    })
    dispositivos.forEach((dev) => {
      const mios = puertos.filter((p) => p.dispositivo_id === dev.id)
      const libres = mios.filter((p) => p.estado === 'libre').length
      const extra =
        (dev.atenuacion_db != null ? ` · ${String(dev.atenuacion_db)} dB` : '') +
        (dev.serie ? ` · ${dev.serie}` : '')
      const id = Number(dev.id)
      const sitio = mapaSitios[id] || { x: AREA_MARGEN, y: AREA_MARGEN }
      const nombre = `${dev.tipo || ''}${dev.division ? ' ' + dev.division : ''}`
      const nodo = crearEl('div', {
        class: 'diag-nodo-dispositivo',
        'data-dispositivo': id,
        style: `left:${Math.round(sitio.x)}px; top:${Math.round(sitio.y)}px;`,
      })
      nodo.appendChild(
        crearEl(
          'div',
          {
            class: 'diag-nodo-agarre',
            'data-mover': id,
            title: 'Arrastra para mover este aparato dentro del diagrama',
          },
          crearEl('i', { class: 'fa-solid fa-grip-lines' }),
          crearEl('span', { class: 'diag-nodo-agarre-nombre', text: nombre }),
          crearEl('span', {
            class: 'diag-nodo-agarre-info',
            text: `${mios.length} puerto(s) · ${libres} libre(s)`,
          })
        )
      )
      if (typeof FTTHPlantillas.paraDispositivo === 'function') {
        const puertoSel = _sel && _sel.tipo === 'puerto' ? _sel.id : null
        const vistaSel = FTTHPlantillas.paraDispositivo(dev, mios, { puertoSeleccionado: puertoSel })
        if (vistaSel instanceof Node) {
          nodo.appendChild(crearEl('div', { class: 'diag-dispositivo-vista' }, vistaSel))
          area.appendChild(nodo)
          return
        }
      }
      const tarjetaEl = crearEl('div', { class: 'diag-dispositivo', 'data-borrar': `dispositivo:${String(dev.id ?? '')}` })
      tarjetaEl.appendChild(
        crearEl(
          'div',
          { class: 'diag-dispositivo-cab' },
          `${dev.tipo === 'splitter' ? '◇' : '▪'} `,
          crearEl('strong', { text: nombre }),
          crearEl('span', {
            class: 'diag-dispositivo-info',
            text: `${mios.length} puerto(s) · ${libres} libre(s)${extra}`,
          })
        )
      )
      const contPorts = crearEl('div', { class: 'diag-dispositivo-puertos' })
      mios.forEach((p) => {
        const sel = _sel && _sel.tipo === 'puerto' && _sel.id === p.id ? ' sel' : ''
        let clase = `diag-puerto--${String(p.direccion || '').toLowerCase()}`
        if (p.estado === 'ocupado') clase += ' diag-puerto--ocupado'
        if (p.estado === 'reservado') clase += ' diag-puerto--reservado'
        const tituloPort = `${String(p.etiqueta ?? '')} · ${String(p.estado ?? '')}${p.tipo_conector ? ' · ' + p.tipo_conector : ''}`
        const btn = crearEl(
          'button',
          { type: 'button', class: `diag-puerto ${clase}${sel}`, 'data-puerto': p.id, title: tituloPort },
          crearEl('strong', { text: String(p.etiqueta ?? '') }),
          p.tipo_conector ? crearEl('span', { class: 'diag-hilo-ext', text: p.tipo_conector }) : null
        )
        contPorts.appendChild(btn)
      })
      tarjetaEl.appendChild(contPorts)
      nodo.appendChild(tarjetaEl)
      area.appendChild(nodo)
    })
    col.appendChild(area)
    return col
  }

  function crearDetalle(): HTMLElement | null {
    if (!_sel || !_datos) return null
    const div = document.createElement('div')
    div.className = 'diag-detalle'
    const negrita = (texto: unknown) => {
      const b = document.createElement('b')
      b.textContent = String(texto ?? '')
      return b
    }
    if (_sel.tipo === 'hilo') {
      const x = (_datos.hilos_que_terminan || []).find((t) => Number(t.fibra_id) === _sel?.id)
      if (!x) return null
      div.append(
        'Hilo ',
        negrita(x.nombre),
        ` de «${String(x.cable ?? '')}» · tubo ${String(x.tubo_no ?? '')}`,
        ` · posición global ${String(x.hilo_global_no ?? '')} · extremo `,
        negrita(x.extremo),
        x.holgura_m ? ` · holgura ${String(x.holgura_m)} m` : '',
        ` · estado ${String(x.estado ?? '')}`,
        x.perfil ? ` · perfil ${x.perfil}` : ''
      )
      return div
    }
    const p = (_datos.puertos || []).find((t) => Number(t.id) === _sel?.id)
    if (!p) return null
    const dev = (_datos.dispositivos || []).find((x) => x.id === p.dispositivo_id)
    const nombreDev = dev
      ? `${dev.tipo || ''}${dev.division ? ' ' + dev.division : ''}${dev.serie ? ' (' + dev.serie + ')' : ''}`
      : 'dispositivo'
    div.append(
      'Puerto ',
      negrita(p.etiqueta),
      ` del ${nombreDev} · ${String(p.estado ?? '')}`,
      p.tipo_conector ? ` · ${p.tipo_conector}` : ''
    )
    return div
  }

  function pintarPie(): void {
    const p = pie()
    if (!p) return
    const nodos: Node[] = []
    const detalle = crearDetalle()
    if (detalle) nodos.push(detalle)
    const avisos = (_datos?.advertencias || []).filter(avisoUtil)
    avisos.forEach((a) => {
      const avisoEl = document.createElement('div')
      avisoEl.className = 'diag-aviso'
      avisoEl.textContent = String(a ?? '')
      nodos.push(avisoEl)
    })
    p.replaceChildren(...nodos)
  }

  function bindClicks(): void {
    const c = cuerpo()
    if (!c || _modoEliminar) return
    c.querySelectorAll<HTMLElement>('[data-hilo]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.dataset.hilo)
        _sel = _sel && _sel.tipo === 'hilo' && _sel.id === id ? null : { tipo: 'hilo', id }
        pintar()
      })
    })
    c.querySelectorAll<HTMLElement>('[data-puerto]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.dataset.puerto)
        _sel = _sel && _sel.tipo === 'puerto' && _sel.id === id ? null : { tipo: 'puerto', id }
        pintar()
      })
    })
    c.querySelectorAll<HTMLElement>('.btn-lado').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        void cambiarLadoCable(Number(b.dataset.cableId), b.dataset.extremo, b.dataset.lado)
      })
    })
  }

  async function dividirCableAqui(
    cableId: number,
    opts?: { modo?: string; fibras?: Array<number | string>; lado?: string }
  ): Promise<void> {
    if (!cableId || !_boxId) return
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
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/cables/${cableId}/dividir`), {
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
      _sel = null
      await cargar()
      encuadrar()
      marcarCambio()
    } catch (e) {
      console.error('Error en el corte/sangrado del cable:', e)
      aviso('Error de red al aplicar el corte/sangrado', 'error')
    }
  }

  async function sangrarCableAqui(cableId: number): Promise<void> {
    if (!cableId || !_boxId) return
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
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/cables/${cableId}/sangrar`), {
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
      _sel = null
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
    if (!cableId || !_boxId || !extremo) return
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
        ? { extremo_A_id: _boxId, propiedades_instancia: props }
        : { extremo_B_id: _boxId, propiedades_instancia: props }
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
    const divs = _datos?.cables_divisibles || []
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

    const totalCablesProyecto = Number(_datos?.cables_proyecto_total || 0)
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

  // ── Lienzo navegable (zoom + arrastre) ────────────────────────────────────
  function aplicarVista(): void {
    const c = cuerpo()
    if (c && c.style) {
      c.style.transform = `translate(${_vista.x}px, ${_vista.y}px) scale(${_vista.k})`
    }
    planificarNitidez()
  }

  function planificarNitidez(): void {
    if (_nitidezTimer) clearTimeout(_nitidezTimer)
    _nitidezTimer = setTimeout(() => {
      _nitidezTimer = null
      const c = cuerpo()
      if (!c || !c.style) return
      const t = c.style.transform
      c.style.transform = 'none'
      void c.offsetWidth
      c.style.transform = t
    }, 140)
  }

  function vista(): VistaEstado {
    return { x: _vista.x, y: _vista.y, k: _vista.k }
  }

  function zoom(factor: number, px?: number, py?: number): number {
    const nueva = limitarK(_vista.k * factor)
    if (nueva === _vista.k) return _vista.k
    const vp = viewport()
    if (px != null && py != null && vp && typeof vp.getBoundingClientRect === 'function') {
      const caja = vp.getBoundingClientRect()
      const ox = px - caja.left
      const oy = py - caja.top
      _vista.x = ox - (ox - _vista.x) * (nueva / _vista.k)
      _vista.y = oy - (oy - _vista.y) * (nueva / _vista.k)
    }
    _vista.k = nueva
    _vistaTocada = true
    aplicarVista()
    return _vista.k
  }

  function mover(dx: number, dy: number): void {
    _vista.x += dx
    _vista.y += dy
    _vistaTocada = true
    aplicarVista()
  }

  function centrarEnCaja(caja: Caja2D | null, margen = 0, pegarAlOrigen = false): boolean {
    const vp = viewport()
    if (!vp || !caja) return false
    const nueva = calcularCajaCentrada(caja, vp.clientWidth || 0, vp.clientHeight || 0, margen, pegarAlOrigen)
    if (!nueva) return false
    _vista = nueva
    _vistaTocada = false
    aplicarVista()
    return true
  }

  function medidaDe(el: HTMLElement | null, id: number): Medida2D {
    const w = el && el.offsetWidth ? el.offsetWidth : 0
    const h = el && el.offsetHeight ? el.offsetHeight : 0
    if (w && h) _medidas[id] = { w, h }
    return _medidas[id] || { w: NODO_ANCHO, h: NODO_ALTO }
  }

  function cajaDeAparatos(): Caja2D | null {
    const area = areaAparatos()
    if (!area) return null
    const ax = area.offsetLeft || 0
    const ay = area.offsetTop || 0
    let x0 = 0
    let y0 = 0
    let x1 = 0
    let y1 = 0
    let hay = false
    area.querySelectorAll<HTMLElement>('[data-dispositivo]').forEach((t) => {
      const id = Number(t.dataset.dispositivo || 0)
      const p = _pos[id]
      if (!p) return
      const m = medidaDe(t, id)
      const x = ax + p.x
      const y = ay + p.y
      if (!hay) {
        x0 = x
        y0 = y
        x1 = x + m.w
        y1 = y + m.h
        hay = true
        return
      }
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x + m.w)
      y1 = Math.max(y1, y + m.h)
    })
    return hay ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
  }

  function centrarEnAparatos(): boolean {
    return centrarEnCaja(cajaDeAparatos(), 56)
  }

  function centrarAlAbrir(): void {
    if (_vistaTocada) return
    if (centrarEnAparatos()) return
    encuadrar()
  }

  function cajaDeContenido(): Caja2D | null {
    const c = cuerpo()
    if (!c) return null
    let x0 = 0
    let y0 = 0
    let x1 = 0
    let y1 = 0
    let hay = false
    const sumar = (x: number, y: number, w: number, h: number) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !(w > 0) || !(h > 0)) return
      if (!hay) {
        x0 = x
        y0 = y
        x1 = x + w
        y1 = y + h
        hay = true
        return
      }
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x + w)
      y1 = Math.max(y1, y + h)
    }

    sumar(0, 0, c.offsetWidth || c.scrollWidth || 0, c.offsetHeight || c.scrollHeight || 0)

    const area = areaAparatos()
    if (area) {
      const ax = area.offsetLeft || 0
      const ay = area.offsetTop || 0
      area.querySelectorAll<HTMLElement>('[data-dispositivo]').forEach((t) => {
        const id = Number(t.dataset.dispositivo || 0)
        const p = _pos[id]
        if (!p) return
        const m = medidaDe(t, id)
        sumar(ax + p.x, ay + p.y, m.w, m.h)
      })
    }
    return hay ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
  }

  function encuadrar(): void {
    centrarEnCaja(cajaDeContenido(), 0, true)
  }

  function reiniciarVista(): void {
    _vista = { x: 0, y: 0, k: 1 }
    _vistaTocada = false
    _arrastre = null
    aplicarVista()
  }

  // ── Modo eliminar ─────────────────────────────────────────────────────────
  function enModoEliminar(): boolean {
    return _modoEliminar
  }

  function modoEliminar(activar: boolean): void {
    _modoEliminar = Boolean(activar)
    const vp = viewport()
    if (vp) vp.classList.toggle('modo-eliminar', _modoEliminar)
    const etiqueta = document.getElementById('diag-modo')
    if (etiqueta) etiqueta.style.display = _modoEliminar ? 'flex' : 'none'
    if (_modoEliminar) {
      _sel = null
      aviso('Modo eliminar: haz clic en el objeto que quieras borrar', 'warning')
    }
  }

  const BAJAS: Record<string, { ruta: (elem: number | string | null, id: number) => string; que: string; hecho: string }> = {
    dispositivo: {
      ruta: (elem, id) => `/api/elementos/${String(elem ?? '')}/dispositivos/${id}`,
      que: 'el dispositivo',
      hecho: 'Dispositivo eliminado',
    },
    bandeja: {
      ruta: (elem, id) => `/api/elementos/${String(elem ?? '')}/bandejas/${id}`,
      que: 'la bandeja',
      hecho: 'Bandeja eliminada',
    },
    cable: {
      ruta: (elem, id) => `/api/elementos/${String(elem ?? '')}/cables/${id}`,
      que: 'la fibra',
      hecho: 'Fibra quitada del nodo',
    },
  }

  async function borrarObjeto(clave: string | null): Promise<void> {
    const partes = String(clave || '').split(':')
    const tipo = (partes[0] || '').toLowerCase()
    const id = parseInt(partes[1], 10)
    const baja = BAJAS[tipo]
    if (!baja || !id) {
      aviso('Ese objeto todavia no se puede eliminar desde el diagrama', 'info')
      return
    }
    if (
      !(await confirmar(`¿Eliminar ${baja.que} #${id} de este nodo?`, {
        title: 'Eliminar objeto',
        confirmLabel: 'Eliminar',
        danger: true,
      }))
    ) {
      return
    }
    try {
      const res = await fetch(apiUrl(baja.ruta(_boxId, id)), { method: 'DELETE' })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        aviso(err.detail || `No se pudo eliminar ${baja.que}`, 'error')
        return
      }
      modoEliminar(false)
      await cargar()
      encuadrar()
      marcarCambio()
      aviso(baja.hecho || 'Objeto eliminado', 'success')
    } catch (e) {
      console.error('[diagrama] error al eliminar:', e)
      aviso('Error de red al eliminar', 'error')
    }
  }

  function alClicEliminar(e: Event): void {
    if (!_modoEliminar) return
    const target = e.target as Element | null
    const objetivo = target && typeof target.closest === 'function' ? target.closest('[data-borrar]') : null
    if (!objetivo) return
    e.stopPropagation()
    e.preventDefault()
    void borrarObjeto(objetivo.getAttribute('data-borrar'))
  }

  function tragarClic(e: Event): void {
    e.stopPropagation()
    e.preventDefault()
  }

  // ── Sitio de los aparatos ─────────────────────────────────────────────────
  function colocarTarjeta(el: HTMLElement | null, x: number, y: number): void {
    if (!el || !el.style) return
    el.style.position = 'absolute'
    el.style.left = `${Math.round(x)}px`
    el.style.top = `${Math.round(y)}px`
  }

  function acomodar(): void {
    const area = areaAparatos()
    if (!area) return
    const tarjetas = area.querySelectorAll<HTMLElement>('[data-dispositivo]')
    let maxX = AREA_ANCHO_MIN - AREA_MARGEN
    let maxY = AREA_ALTO_MIN - AREA_MARGEN
    tarjetas.forEach((t) => {
      const id = Number(t.dataset.dispositivo || 0)
      const p = _pos[id] || { x: AREA_MARGEN, y: AREA_MARGEN }
      const m = medidaDe(t, id)
      colocarTarjeta(t, p.x, p.y)
      maxX = Math.max(maxX, p.x + m.w)
      maxY = Math.max(maxY, p.y + m.h)
    })
    area.style.width = `${Math.round(maxX + AREA_MARGEN)}px`
    area.style.height = `${Math.round(maxY + AREA_MARGEN)}px`
    FTTHFusiones.renderFusions()
  }

  function marcarPendiente(activo: boolean): void {
    const b = document.getElementById('diag-btn-save')
    if (b) {
      b.classList.toggle('diag-identity-btn--pendiente', Boolean(activo))
      b.setAttribute(
        'data-tooltip',
        activo ? 'Hay cambios sin guardar: pulsa para guardar el diagrama' : 'Guardar diagrama'
      )
    }
    const nota = document.getElementById('diag-pendiente')
    if (nota) nota.style.display = activo ? 'inline' : 'none'
  }

  function marcarCambio(motivo?: string): void {
    const primera = !_posSucias
    _posSucias = true
    marcarPendiente(true)
    if (motivo && primera) aviso(`${motivo}: pulsa el disquete para guardar el diagrama`, 'info')
  }

  function moverAparato(id: number | string, x: number, y: number): void {
    const idNum = Number(id)
    if (!idNum) return
    _pos[idNum] = { x: limitarPosicion(x), y: limitarPosicion(y) }
    acomodar()
    marcarCambio('Aparato movido')
  }

  function alPresionarAparato(e: MouseEvent): void {
    if (e.button !== 0 && e.button !== 1) return
    const target = e.target as Element | null
    const objetivo =
      target && typeof target.closest === 'function' ? target.closest<HTMLElement>('[data-dispositivo]') : null
    if (!objetivo) return
    const agarre = target && typeof target.closest === 'function' ? target.closest('[data-mover]') : null
    const id = Number(objetivo.dataset.dispositivo || (agarre ? agarre.getAttribute('data-mover') : NaN))
    if (!id) return
    const p = _pos[id] || { x: AREA_MARGEN, y: AREA_MARGEN }
    _mueble = {
      id,
      el: objetivo,
      x0: e.clientX,
      y0: e.clientY,
      px: p.x,
      py: p.y,
      movido: false,
      vx0: _vista.x,
      vy0: _vista.y,
    }
    e.stopPropagation()
    e.preventDefault()
    objetivo.classList.add('diag-nodo-dispositivo--moviendo')
    cuerpo()?.classList.add('diag-body--arrastrando')
  }

  function alMoverPuntero(e: MouseEvent): void {
    if (!_mueble) return
    const k = _vista.k || 1
    const dx = (e.clientX - _mueble.x0 + (_mueble.vx0 - _vista.x)) / k
    const dy = (e.clientY - _mueble.y0 + (_mueble.vy0 - _vista.y)) / k
    if (!_mueble.movido && Math.abs(dx) + Math.abs(dy) < 2) return
    _mueble.movido = true
    moverAparato(_mueble.id, _mueble.px + dx, _mueble.py + dy)
  }

  function alSoltarPuntero(): void {
    if (!_mueble) return
    const el = _mueble.el
    const movido = _mueble.movido
    _mueble = null
    el.classList.remove('diag-nodo-dispositivo--moviendo')
    cuerpo()?.classList.remove('diag-body--arrastrando')
    if (movido) document.addEventListener('click', tragarClic, { capture: true, once: true })
  }

  function posiciones(): Record<string, Pos2D> {
    const copia: Record<string, Pos2D> = {}
    Object.keys(_pos).forEach((id) => {
      const k = Number(id)
      copia[id] = { x: _pos[k].x, y: _pos[k].y }
    })
    return copia
  }

  async function guardar(): Promise<boolean> {
    if (!_boxId) return false
    const carga = {
      posiciones: Object.keys(_pos).map((id) => {
        const k = Number(id)
        return {
          dispositivo_id: k,
          x: Math.round(_pos[k].x),
          y: Math.round(_pos[k].y),
        }
      }),
    }
    try {
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/diagrama/posiciones`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(carga),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        aviso(err.detail || 'No se pudo guardar el diagrama', 'error')
        return false
      }
      const fus = FTTHFusiones.obtenerFusiones()
      await fetch(apiUrl(`/api/elementos/${_boxId}/empalmes/fusiones`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fusiones: fus }),
      }).catch((e: unknown) => console.warn('[diagrama] no se pudieron guardar las fusiones:', e))
      _posSucias = false
      marcarPendiente(false)
      aviso('Diagrama guardado correctamente', 'success')
      return true
    } catch (e) {
      console.error('[diagrama] error al guardar:', e)
      aviso('Error de red al guardar el diagrama', 'error')
      return false
    }
  }

  async function restablecer(): Promise<boolean> {
    if (!_boxId) return false
    try {
      const res = await fetch(apiUrl(`/api/elementos/${_boxId}/diagrama/posiciones`), { method: 'DELETE' })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        aviso(err.detail || 'No se pudo restablecer el orden', 'error')
        return false
      }
      _pos = {}
      _posSucias = false
      marcarPendiente(false)
      await cargar()
      aviso('Orden del diagrama restablecido', 'success')
      return true
    } catch (e) {
      console.error('[diagrama] error al restablecer:', e)
      aviso('Error de red al restablecer el orden', 'error')
      return false
    }
  }

  function engancharLienzo(): void {
    if (_lienzoListo) return
    const vp = viewport()
    if (!vp) return

    vp.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        zoom(e.deltaY < 0 ? VISTA_PASO : 1 / VISTA_PASO, e.clientX, e.clientY)
      },
      { passive: false }
    )

    vp.addEventListener('mousedown', (e) => {
      if (e.button !== 0 && e.button !== 1) return
      _arrastre = { x: e.clientX, y: e.clientY, movido: false }
    })

    document.addEventListener('mousemove', (e) => {
      if (!_arrastre) return
      const dx = e.clientX - _arrastre.x
      const dy = e.clientY - _arrastre.y
      if (!_arrastre.movido && Math.abs(dx) + Math.abs(dy) < 4) return
      _arrastre.movido = true
      _arrastre.x = e.clientX
      _arrastre.y = e.clientY
      mover(dx, dy)
    })

    document.addEventListener('mouseup', () => {
      if (_arrastre && _arrastre.movido) {
        document.addEventListener('click', tragarClic, { capture: true, once: true })
      }
      _arrastre = null
    })

    vp.addEventListener('dblclick', (e) => {
      const objetivo = e.target as HTMLElement | null
      if (objetivo === vp || objetivo?.id === 'diag-body') encuadrar()
    })

    document.getElementById('diag-zoom-in')?.addEventListener('click', () => zoom(VISTA_PASO))
    document.getElementById('diag-zoom-out')?.addEventListener('click', () => zoom(1 / VISTA_PASO))
    document.getElementById('diag-zoom-fit')?.addEventListener('click', encuadrar)

    _lienzoListo = true
  }

  function engancharAparatos(): void {
    if (_aparatosListos) return
    const c = cuerpo()
    if (!c) return
    c.addEventListener('mousedown', alPresionarAparato)
    document.addEventListener('mousemove', alMoverPuntero)
    document.addEventListener('mouseup', alSoltarPuntero)
    _aparatosListos = true
  }

  // ── Ventana del diagrama: maximizar y redimensionar ───────────────────────
  function pantallaCompleta(activar?: boolean): boolean {
    const card = tarjeta()
    if (!card) return false
    const on = activar === undefined ? !card.classList.contains('app-card--max') : Boolean(activar)
    card.classList.toggle('app-card--max', on)
    if (on) {
      card.style.width = ''
      card.style.height = ''
      card.style.maxWidth = ''
      card.style.maxHeight = ''
    }
    const btn = document.getElementById('diag-btn-full')
    if (btn) {
      btn.setAttribute('data-tooltip', on ? 'Restaurar tamaño' : 'Pantalla completa')
      const icono = btn.querySelector('i')
      if (icono) {
        icono.classList.toggle('fa-expand', !on)
        icono.classList.toggle('fa-compress', on)
      }
    }
    guardarPanel()
    enfocarSiLibre()
    return on
  }

  function tamanoPanel(ancho: number, alto: number): boolean {
    const card = tarjeta()
    if (!card) return false
    const { w, h } = limitarTamanoPanel(ancho, alto, window.innerWidth, window.innerHeight)
    card.classList.remove('app-card--max')
    card.style.width = `${w}px`
    card.style.height = `${h}px`
    card.style.maxWidth = 'none'
    card.style.maxHeight = 'none'
    guardarPanel()
    return true
  }

  function guardarPanel(): void {
    const card = tarjeta()
    if (!card) return
    try {
      if (!window.localStorage) return
      const datos = {
        max: card.classList.contains('app-card--max'),
        w: card.style.width ? parseInt(card.style.width, 10) : 0,
        h: card.style.height ? parseInt(card.style.height, 10) : 0,
      }
      window.localStorage.setItem(PANEL_CLAVE, JSON.stringify(datos))
    } catch {
      // sin almacenamiento disponible
    }
  }

  function restaurarPanel(): void {
    let datos: { max?: boolean; w?: number; h?: number } | null = null
    try {
      if (window.localStorage) {
        datos = JSON.parse(window.localStorage.getItem(PANEL_CLAVE) || 'null') as {
          max?: boolean
          w?: number
          h?: number
        } | null
      }
    } catch {
      datos = null
    }
    if (!datos) return
    if (datos.max) pantallaCompleta(true)
    else if (datos.w && datos.h) tamanoPanel(datos.w, datos.h)
  }

  function enfocarSiLibre(): void {
    acomodar()
    if (!_vistaTocada) centrarAlAbrir()
  }

  function alPresionarEsquina(e: MouseEvent): void {
    const card = tarjeta()
    if (!card) return
    const r = card.getBoundingClientRect()
    _redimensionando = { x0: e.clientX, y0: e.clientY, w: r.width, h: r.height }
    e.stopPropagation()
    e.preventDefault()
  }

  function alMoverEsquina(e: MouseEvent): void {
    if (!_redimensionando) return
    tamanoPanel(
      _redimensionando.w + (e.clientX - _redimensionando.x0),
      _redimensionando.h + (e.clientY - _redimensionando.y0)
    )
  }

  function alSoltarEsquina(): void {
    if (!_redimensionando) return
    _redimensionando = null
    enfocarSiLibre()
  }

  function engancharPanel(): void {
    document.getElementById('diag-btn-full')?.addEventListener('click', () => pantallaCompleta())
    const esquina = document.getElementById('diag-resize')
    if (esquina) {
      esquina.addEventListener('mousedown', alPresionarEsquina)
      document.addEventListener('mousemove', alMoverEsquina)
      document.addEventListener('mouseup', alSoltarEsquina)
    }
  }

  document.addEventListener('click', (e) => {
    const objetivo = e.target as Element | null
    if (!objetivo || typeof objetivo.closest !== 'function') return
    const cable = objetivo.closest('[data-diag-cable-id]')
    if (cable) {
      e.preventDefault()
      const cableId = Number(cable.getAttribute('data-diag-cable-id'))
      if (Number.isFinite(cableId)) {
        void FTTHMapa.showPropertiesModalById(cableId)
      }
      return
    }
    if (objetivo.closest('[data-diag-picker-close]')) {
      const picker = document.getElementById('diag-splitter-picker')
      if (picker) picker.style.display = 'none'
    }
  })

  function bindChrome(): void {
    if (_uiLista) return
    const m = modal()
    if (!m) return
    document.getElementById('diag-btn-close')?.addEventListener('click', cerrar)
    document.getElementById('diag-btn-reload')?.addEventListener('click', () => {
      void cargar()
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !m.classList.contains('hidden')) cerrar()
    })

    const buttons = document.querySelectorAll('.sidebar-btn')
    const drawer = document.getElementById('sidebarDrawer')
    const panels = document.querySelectorAll('.drawer-content')
    let activePanelId: string | null = null

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetPanel = btn.getAttribute('data-panel')
        if (!targetPanel || !drawer) return
        if (activePanelId === targetPanel) {
          drawer.classList.remove('open')
          btn.classList.remove('active')
          activePanelId = null
          return
        }
        buttons.forEach((b) => b.classList.remove('active'))
        panels.forEach((p) => p.classList.remove('active'))
        btn.classList.add('active')
        document.getElementById(targetPanel)?.classList.add('active')
        drawer.classList.add('open')
        activePanelId = targetPanel
      })
    })

    const modeBtn = document.getElementById('modeBtn')
    const modeDropdown = document.getElementById('modeDropdown')
    const modeLabel = document.getElementById('modeLabel')

    if (modeBtn && modeDropdown && modeLabel) {
      modeBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        modeDropdown.classList.toggle('open')
        modeBtn.classList.toggle('open')
      })

      document.querySelectorAll('.mode-option').forEach((opt) => {
        opt.addEventListener('click', () => {
          document.querySelectorAll('.mode-option').forEach((o) => o.classList.remove('selected'))
          opt.classList.add('selected')
          modeLabel.textContent = opt.getAttribute('data-mode')
          modeDropdown.classList.remove('open')
          modeBtn.classList.remove('open')
        })
      })

      document.addEventListener('click', () => {
        modeDropdown.classList.remove('open')
        modeBtn.classList.remove('open')
      })
    }

    const btnOtdrLeft = document.getElementById('otdrLeft')
    if (btnOtdrLeft && !otdrBound.has(btnOtdrLeft)) {
      otdrBound.add(btnOtdrLeft)
      btnOtdrLeft.onclick = () => triggerOtdrDiagrama('left')
    }
    const btnOtdrRight = document.getElementById('otdrRight')
    if (btnOtdrRight && !otdrBound.has(btnOtdrRight)) {
      otdrBound.add(btnOtdrRight)
      btnOtdrRight.onclick = () => triggerOtdrDiagrama('right')
    }

    const workspace = document.getElementById('diagramWorkspace')
    ;['illuminateLeft', 'illuminateRight'].forEach((id) => {
      const btn = document.getElementById(id)
      if (btn && workspace) {
        btn.addEventListener('click', () => {
          const isActive = btn.classList.contains('active')
          const left = document.getElementById('illuminateLeft')
          const right = document.getElementById('illuminateRight')
          left?.classList.remove('active', 'illuminate')
          right?.classList.remove('active', 'illuminate')
          left?.classList.add('illuminate')
          right?.classList.add('illuminate')
          if (!isActive) {
            btn.classList.add('active')
            workspace.classList.add('illuminating')
          } else {
            workspace.classList.remove('illuminating')
          }
        })
      }
    })

    document.querySelector('.bottom-toolbar button[data-tooltip="Agregar splitter"]')?.addEventListener('click', () => {
      void mostrarModalAgregarSplitter()
    })
    document.querySelector('.bottom-toolbar button[data-tooltip="Agregar switch"]')?.addEventListener('click', () => {
      void mostrarModalAgregarSplitter('switch')
    })
    document.querySelector('.bottom-toolbar button[data-tooltip="Agregar fusión"]')?.addEventListener('click', () => {
      aviso(
        'Modo Fusión: Arrastra desde el círculo terminal de cualquier hilo hacia otro hilo o puerto de splitter para crear una fusión',
        'info'
      )
    })
    document.querySelector('.bottom-toolbar button[data-tooltip="Agregar ODF"]')?.addEventListener('click', () => {
      void mostrarModalAgregarSplitter('odf')
    })
    document
      .querySelector('.bottom-toolbar button[data-tooltip="Agregar cable de entrada"]')
      ?.addEventListener('click', () => mostrarModalAgregarCable('entrada'))
    document
      .querySelector('.bottom-toolbar button[data-tooltip="Agregar cable de salida"]')
      ?.addEventListener('click', () => mostrarModalAgregarCable('salida'))

    const btnDelete = document.querySelector('.bottom-toolbar button[data-tooltip="Eliminar elemento"]')
    if (btnDelete) {
      btnDelete.addEventListener('click', () => {
        modoEliminar(!_modoEliminar)
        btnDelete.classList.toggle('active', _modoEliminar)
      })
    }

    const btnCut = document.querySelector('.bottom-toolbar button[data-tooltip="Cortar elemento/spliter/fusion"]')
    if (btnCut) {
      btnCut.addEventListener('click', () => {
        const activo = FTTHFusiones.toggleModoCortar()
        btnCut.classList.toggle('active', activo)
        if (activo) {
          aviso('Modo cortar activo: haz clic sobre cualquier línea de fusión para cortarla', 'warning')
        } else {
          aviso('Modo cortar desactivado', 'info')
        }
      })
    }

    const ws = document.getElementById('diagramWorkspace')
    if (ws) {
      ws.addEventListener('click', (e) => {
        const t = e.target as HTMLElement | null
        if (
          t === ws ||
          t?.classList.contains('diag-body-container') ||
          t?.id === 'diag-viewport' ||
          t?.id === 'diag-body' ||
          t?.id === 'diag-sub' ||
          t?.id === 'diag-pie'
        ) {
          const dr = document.getElementById('sidebarDrawer')
          if (dr && dr.classList.contains('open')) {
            dr.classList.remove('open')
            document.querySelectorAll('.sidebar-btn').forEach((b) => b.classList.remove('active'))
          }
        }
      })
    }

    document.getElementById('diag-btn-back')?.addEventListener('click', cerrar)
    document.getElementById('diag-btn-save')?.addEventListener('click', () => {
      void guardar()
    })

    engancharLienzo()
    engancharAparatos()
    engancharPanel()

    cuerpo()?.addEventListener('click', alClicEliminar, true)
    document.getElementById('diag-modo-salir')?.addEventListener('click', () => modoEliminar(false))

    _uiLista = true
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
            const res = await fetch(apiUrl(`/api/elementos/${_boxId}/dispositivos`), {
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
  function triggerOtdrDiagrama(dir: string, cableId?: number | string): void {
    const nodoId = _boxId
    if (!nodoId) {
      aviso('No hay ningún nodo abierto para ejecutar el análisis OTDR.', 'aviso')
      return
    }
    const isLeft = dir === 'left' || dir === 'L'
    const dirNorm = isLeft ? 'left' : 'right'

    const listaCables: Array<{ id: number | string; nombre: string; lado: string }> = []
    if (_datos && Array.isArray(_datos.hilos)) {
      const mapC = new Map<number | string, { id: number | string; nombre: string; lado: string }>()
      _datos.hilos.forEach((h) => {
        const cid = h.cable_id
        if (cid != null && !mapC.has(cid)) {
          mapC.set(cid, {
            id: cid,
            nombre: h.cable || `Cable #${cid}`,
            lado: h.lado || 'entrada',
          })
        }
      })
      listaCables.push(...mapC.values())
    }
    const mc = FTTHMapa.obtenerCablesDeNodo(nodoId)
    mc.forEach((c) => {
      if (!listaCables.some((x) => x.id === c.id)) {
        listaCables.push({
          id: c.id,
          nombre: c.nombre || `Cable #${c.id}`,
          lado: c.lado || 'entrada',
        })
      }
    })

    if (!listaCables.length) {
      aviso('Este nodo no tiene cables de fibra conectados.', 'aviso')
      return
    }

    let preId: number | string | null = cableId ? Number(cableId) : null
    if (!preId && listaCables.length) {
      const ladoPref = isLeft ? 'entrada' : 'salida'
      const cableLado = listaCables.find((c) => String(c.lado).toLowerCase() === ladoPref)
      preId = cableLado ? cableLado.id : listaCables[0].id
    }

    document.getElementById('oz-diag-otdr-dialog')?.remove()

    const dlg = document.createElement('div')
    dlg.id = 'oz-diag-otdr-dialog'
    dlg.style.cssText =
      'position:fixed; inset:0; z-index:100050; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.65); backdrop-filter:blur(2px);'
    const svgIco = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svgIco.setAttribute('viewBox', '0 0 28 24')
    svgIco.setAttribute('width', '18')
    svgIco.setAttribute('height', '15')
    svgIco.setAttribute('fill', 'none')
    svgIco.setAttribute('stroke', '#38bdf8')
    svgIco.setAttribute('stroke-width', '1.8')
    svgIco.setAttribute('stroke-linecap', 'round')
    svgIco.setAttribute('stroke-linejoin', 'round')
    const svgAttr = (tag: string, attrs: Record<string, string>) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
      return el
    }
    svgIco.append(
      svgAttr('rect', { x: '1.5', y: '2', width: '25', height: '20', 'stroke-width': '1.8' }),
      svgAttr('polyline', { points: '5,5 5,18 23,18', 'stroke-width': '1.1', opacity: '0.5' }),
      svgAttr('path', {
        d: isLeft ? 'M13 6H7M7 6L9.5 4M7 6L9.5 8' : 'M7 6h6M13 6l-2.5-2M13 6l-2.5 2',
        'stroke-width': '1.6',
      })
    )
    const selOtdr = crearEl(
      'select',
      {
        id: 'oz-diag-otdr-sel',
        style:
          'width:100%; padding:7px 10px; font-size:12px; border:1px solid #cbd5e1; border-radius:0; background:#ffffff; font-weight:600; color:#0f172a;',
      },
      ...listaCables.map((c) => {
        const op = crearEl('option', { value: c.id, text: `${c.nombre} [Lado ${c.lado || 'entrada'}]` })
        if (preId && c.id === preId) op.selected = true
        return op
      })
    )
    dlg.replaceChildren(
      crearEl(
        'div',
        {
          style:
            'background:#ffffff; border:1px solid #cbd5e1; box-shadow:0 20px 25px -5px rgba(0,0,0,0.3); width:90%; max-width:540px; border-radius:0; overflow:hidden; font-family:Inter,system-ui,sans-serif;',
        },
        crearEl(
          'div',
          {
            style:
              'background:#09192d; color:#ffffff; padding:10px 14px; display:flex; align-items:center; justify-content:space-between; border-bottom:2px solid #0085c8;',
          },
          crearEl(
            'div',
            {
              style:
                'font-weight:800; font-size:12px; display:flex; align-items:center; gap:8px; text-transform:uppercase; letter-spacing:0.5px;',
            },
            svgIco,
            crearEl('span', {
              text: `OTDR — ${isLeft ? 'Sentido Izquierda (Hacia Origen/OLT)' : 'Sentido Derecha (Hacia Clientes/Red)'}`,
            })
          ),
          crearEl('button', {
            type: 'button',
            id: 'oz-diag-otdr-close',
            style: 'background:none; border:none; color:#94a3b8; font-size:16px; cursor:pointer; line-height:1; font-weight:700;',
            text: '✕',
          })
        ),
        crearEl(
          'div',
          { style: 'padding:14px;' },
          crearEl(
            'div',
            { style: 'background:#fef2f2; border:1px solid #fecaca; padding:10px 12px; margin-bottom:12px; border-radius:0;' },
            crearEl('div', {
              style: 'font-size:11.5px; color:#991b1b; font-weight:700; margin-bottom:3px;',
              text: 'Localizador Geográfico de Fallas en Red Óptica (OTDR)',
            }),
            crearEl('div', {
              style: 'font-size:11px; color:#7f1d1d;',
              text: 'Ingresa los metros de distancia medidos desde el nodo para proyectar con precisión el punto sobre el cable en el mapa exterior.',
            })
          ),
          crearEl(
            'div',
            { style: 'margin-bottom:12px;' },
            crearEl('label', {
              style: 'display:block; font-size:11px; font-weight:700; color:#334155; margin-bottom:4px;',
              text: '1. Selecciona el Cable:',
            }),
            selOtdr
          ),
          crearEl(
            'div',
            { style: 'margin-bottom:12px;' },
            crearEl('label', {
              style: 'display:block; font-size:11px; font-weight:700; color:#334155; margin-bottom:4px;',
              text: '2. Distancia OTDR (metros):',
            }),
            crearEl('input', {
              type: 'number',
              id: 'oz-diag-otdr-dist',
              placeholder: 'Ej: 350',
              min: '0',
              step: '1',
              style:
                'width:100%; padding:7px 10px; font-size:13px; border:1px solid #cbd5e1; border-radius:0; background:#ffffff; font-weight:800; color:#0f172a; box-sizing:border-box;',
            })
          ),
          crearEl('div', {
            id: 'oz-diag-otdr-prev',
            style:
              'background:#f0f9ff; border:1px solid #bae6fd; padding:8px 10px; font-size:11px; color:#0369a1; border-radius:0; margin-bottom:14px;',
            text: '💡 Ingresa la distancia en metros para calcular el vano y poste más cercano.',
          }),
          crearEl(
            'div',
            { style: 'display:flex; justify-content:flex-end; gap:8px;' },
            crearEl('button', {
              type: 'button',
              id: 'oz-diag-otdr-cancel',
              style:
                'padding:6px 14px; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:11px; font-weight:700; cursor:pointer; border-radius:0; text-transform:uppercase;',
              text: 'Cancelar',
            }),
            crearEl('button', {
              type: 'button',
              id: 'oz-diag-otdr-submit',
              style:
                'padding:6px 16px; background:#dc2626; color:#ffffff; border:none; font-size:11px; font-weight:800; cursor:pointer; border-radius:0; text-transform:uppercase; display:inline-flex; align-items:center; gap:6px; box-shadow:0 1px 3px rgba(0,0,0,0.2);',
              text: '🎯 Localizar en Mapa',
            })
          )
        )
      )
    )

    document.body.appendChild(dlg)

    const sel = dlg.querySelector<HTMLSelectElement>('#oz-diag-otdr-sel')
    const inp = dlg.querySelector<HTMLInputElement>('#oz-diag-otdr-dist')
    const prev = dlg.querySelector<HTMLElement>('#oz-diag-otdr-prev')
    const btnClose = dlg.querySelector<HTMLButtonElement>('#oz-diag-otdr-close')
    const btnCancel = dlg.querySelector<HTMLButtonElement>('#oz-diag-otdr-cancel')
    const btnSubmit = dlg.querySelector<HTMLButtonElement>('#oz-diag-otdr-submit')

    const closeDlg = () => dlg.remove()
    if (btnClose) btnClose.onclick = closeDlg
    if (btnCancel) btnCancel.onclick = closeDlg

    const updatePreview = () => {
      if (!prev) return
      const cId = parseInt(sel?.value || '', 10)
      const d = parseFloat(inp?.value || '')
      if (!cId || Number.isNaN(d) || d <= 0) {
        prev.textContent = '💡 Ingresa la distancia en metros para calcular el vano y poste más cercano.'
        return
      }
      const calc = FTTHMapa.calcularEventoOTDR(cId, d, nodoId, dirNorm)
      if (calc) {
        const vano = calc.postePrev ? `Cerca de Poste #${String(calc.postePrev.numero)}` : 'Sobre el tendido del cable'
        const negrita = document.createElement('b')
        negrita.textContent = `Punto a ${d.toFixed(1)} m`
        prev.replaceChildren(
          '📍 ',
          negrita,
          ` (Total cable: ${calc.totalM.toFixed(1)} m) · ${vano} · Pérdida est.: -${calc.atenuacionEstimadaDb} dB`
        )
      }
    }

    inp?.addEventListener('input', updatePreview)
    sel?.addEventListener('change', updatePreview)

    if (btnSubmit) {
      btnSubmit.onclick = () => {
        const cId = parseInt(sel?.value || '', 10)
        const dist = parseFloat(inp?.value || '')
        if (!cId || Number.isNaN(dist) || dist <= 0) {
          aviso('Ingresa una distancia válida en metros.', 'error')
          return
        }
        closeDlg()
        cerrar()
        FTTHMapa.localizarEventoOTDR(cId, dist, nodoId, dirNorm)
      }
    }

    inp?.focus()
  }

  return {
    abrir,
    cerrar,
    esNodo,
    mostrarModalAgregarSplitter,
    mostrarModalAgregarCable,
    candidatosDeLado,
    CATEGORIAS_APARATO,
    etiquetaAparato,
    zoom,
    encuadrar,
    vista,
    mover,
    modoEliminar,
    enModoEliminar,
    borrarObjeto,
    posiciones,
    moverAparato,
    guardar,
    restablecer,
    acomodar,
    centrarAparatos: centrarEnAparatos,
    pantallaCompleta,
    tamanoPanel,
    boxId: () => _boxId,
    sangrarCableAqui,
    triggerOtdr: triggerOtdrDiagrama,
    marcarCambio,
  }
}

export const FTTHDiagrama = crearFTTHDiagrama()
