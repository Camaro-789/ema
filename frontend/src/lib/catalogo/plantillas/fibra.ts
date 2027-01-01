// Plantilla visual de cable migrada al bundle TS (sin registro global).
import { FTTHColores } from "@/lib/catalogo/colores"
import { appController } from "@/lib/app/appController"
import { createUiIcon } from "@/lib/ui/icons"

/**
 * plantillas-visuales/fibra.js
 * Plantilla visual de un cable de fibra óptica para el diagrama del nodo.
 *
 * UNA sola plantilla de fibra, PARAMETRIZADA por el tipo del cable: recibe el
 * número de hilos (y el envase: looses × fibras por loose) y dibuja esa cantidad
 * exacta. Dentro de este archivo NO hay ninguna cantidad de hilos escrita a mano:
 * el fan-out, los colores y los conectores se generan con bucles a partir de los
 * parámetros (ver repartirHilos + svgFibra).
 *
 *   con buffer → agrupa por buffer: número_de_looses contenedores de
 *                fibras_por_loose hilos (el último puede quedar parcial)
 *   drop       → SIN buffer: los hilos salen directos del jacket
 *
 * Los colores de buffers e hilos salen siempre de FTTHColores (la paleta
 * manda su propio ciclo: aquí no se repite el 12).
 * Se auto-registra en FTTHPlantillas con dos claves, que son solo el MODO:
 *   'fibra_cable'      → con buffer
 *   'fibra_cable_drop' → plano (drop)
 */
export const plantillaFibra = (() => {

  const CLAVE = 'fibra_cable';

  // Si el total de hilos ≤ este umbral → es cable DROP (sin buffer).
  // OJO: es solo el criterio de respaldo para tipos ANTIGUOS que no declaran su
  // estructura. Lo que manda es `estructura` ('con_buffer' | 'drop') de la
  // plantilla: un drop de 6 u 8 hilos también va sin buffer.
  const UMBRAL_DROP = 4;

  // Clave de la estructura «drop» (misma que FTTHCableReglas / backend)
  const ESTRUCTURA_DROP = 'drop';
  const CLAVE_DROP = 'fibra_cable_drop';

  type DomChild = Node | string | number | boolean | null | undefined | DomChild[];
  type DomProps = Record<string, string | number | boolean | null | undefined>;

  interface HiloRealInput {
    id?: unknown;
    fibra_id?: unknown;
    cable_id?: unknown;
    color?: string | null;
    color_hex?: string | null;
    estado?: string | null;
    otdr_dbm?: unknown;
    dbm_medido?: unknown;
    teorica_dbm?: unknown;
    potencia_dbm?: unknown;
    dbm_teorico?: unknown;
  }

  interface RepartirHilosParams {
    hilos?: unknown;
    looses?: unknown;
    fibrasLoose?: unknown;
    estructura?: unknown;
  }

  interface SvgFibraParams extends RepartirHilosParams {
    hilosReales?: HiloRealInput[] | null;
    orientacion?: unknown;
    idCable?: number | string | null;
  }

  interface DatosFibraRenderInput {
    id?: unknown;
    cable_id?: unknown;
    modelo?: unknown;
    nombre?: unknown;
    fibras?: unknown;
    looses?: unknown;
    fibrasLoose?: unknown;
    estructura?: unknown;
    hilosReales?: HiloRealInput[] | null;
    orientacion?: unknown;
    etiquetas?: string | string[] | null;
    etiquetas_colores?: Record<string, string> | null;
    cable_tipo?: {
      etiquetas?: string | string[] | null;
      etiquetas_colores?: Record<string, string> | null;
    } | null;
    propiedades_tipo?: {
      etiquetas?: string | string[] | null;
    } | null;
  }

  function appendHijos(el: Element, hijos: DomChild[]) {
    for (const h of hijos) {
      if (h == null || h === false) continue;
      if (Array.isArray(h)) appendHijos(el, h);
      else el.append(h instanceof Node ? h : document.createTextNode(String(h)));
    }
  }
  function crear(tag: string, props: DomProps = {}, ...hijos: DomChild[]): HTMLElement {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'text') el.textContent = String(v);
      else if (k === 'style') el.style.cssText = String(v);
      else el.setAttribute(k, String(v));
    }
    appendHijos(el, hijos);
    return el;
  }
  function svgEl(tag: string, attrs: DomProps = {}, ...hijos: DomChild[]): SVGElement {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null && v !== false) el.setAttribute(k, String(v));
    }
    appendHijos(el, hijos);
    return el;
  }

  function texto(v: unknown): string {
    const s = String(v == null ? '' : v).trim();
    return s === 'null' || s === 'undefined' ? '' : s;
  }

  function numero(v: unknown): number | null {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /**
   * ¿Este cable es un drop (sin buffer)?
   * Manda la ESTRUCTURA declarada por la plantilla del tipo ('drop'). Si el tipo
   * es antiguo y no la declara, se cae al criterio de siempre (≤ 4 hilos).
   */
  function esDrop(totalFibras: unknown, estructura?: unknown): boolean {
    const est = String(estructura == null ? '' : estructura).trim().toLowerCase();
    if (est) return est === ESTRUCTURA_DROP;
    return (numero(totalFibras) || 0) <= UMBRAL_DROP;
  }

  /** Color TIA-598 de una posición. El ciclo lo manda la paleta (FTTHColores.TOTAL). */
  function colorDePosicion(n: unknown): { hex: string; nombre: string } {
    const col = FTTHColores;
    if (!col) return { hex: '#888888', nombre: '' };
    const total = col.TOTAL || 1;
    const idx = ((Math.max(1, Math.trunc(Number(n) || 1)) - 1) % total) + 1;
    return { hex: col.hex(idx), nombre: col.nombre(idx) };
  }

  /** ¿Este hex es «blanco»? (para que el trazo se vea sobre el fondo blanco) */
  function esBlanco(hex: unknown): boolean {
    const h = String(hex || '').toLowerCase();
    return h === '#ffffff' || h === '#f1f5f9';
  }

  /** '— dBm' cuando no hay valor; si lo hay, 2 decimales (misma regla que el splitter). */
  function fDbm(v: unknown): string {
    const n = numero(v);
    return n === null ? '— dBm' : `${n.toFixed(2)} dBm`;
  }

  /**
   * Potencia de un hilo con la regla ya definida: manda la MEDIDA (OTDR) y, solo
   * si no hay ninguna medida, se usa la TEÓRICA. Sin dato → '— dBm' (nunca se
   * inventa una potencia).
   * @returns {{valor: number|null, origen: 'medido'|'teorico'|''}}
   */
  function potenciaDeHilo(hilo?: HiloRealInput | null): { valor: number | null; origen: 'medido' | 'teorico' | '' } {
    const h: HiloRealInput = hilo || {};
    const medida = numero(h.otdr_dbm !== undefined ? h.otdr_dbm : h.dbm_medido);
    const teorica = numero(
      h.teorica_dbm !== undefined ? h.teorica_dbm
        : (h.potencia_dbm !== undefined ? h.potencia_dbm : h.dbm_teorico)
    );
    if (medida !== null) return { valor: medida, origen: 'medido' };
    if (teorica !== null) return { valor: teorica, origen: 'teorico' };
    return { valor: null, origen: '' };
  }

  /**
   * Reparte los hilos del TIPO en sus contenedores. ÚNICA fuente de la estructura.
   *
   *   con buffer → `looses` contenedores de `fibrasLoose` hilos cada uno.
   *                Si el total no llena el último, queda PARCIAL: no se inventan
   *                hilos que el tipo no declara.
   *   drop       → UN solo tramo SIN buffer: los hilos salen directos del jacket.
   *
   * Reglas de respaldo, para tipos viejos sin envase declarado (nunca un número
   * inventado): si falta `fibrasLoose` se reparte total ÷ looses; si tampoco hay
   * `looses`, un único contenedor con todos los hilos.
   *
   * @param {number} hilos        nº TOTAL de hilos del tipo (con o sin buffer)
   * @param {number} [looses]     nº de buffers del tipo (null/0 en un drop)
   * @param {number} [fibrasLoose] hilos por buffer del tipo (null/0 en un drop)
   * @param {string} [estructura] 'con_buffer' | 'drop'
   * @returns {Array<{bufferNo:number|null, esBuffer:boolean, hilos:number}>}
   */
  function repartirHilos({ hilos, looses, fibrasLoose, estructura }: RepartirHilosParams = {}) {
    const total = Math.max(0, Math.trunc(numero(hilos) || 0));
    if (total === 0) return [];                    // sin hilos declarados: nada que dibujar

    if (esDrop(total, estructura)) {
      return [{ bufferNo: null, esBuffer: false, hilos: total }];
    }

    const nLooses = Math.max(1, Math.trunc(numero(looses) || 1));
    const porBuffer = Math.max(1, Math.trunc(numero(fibrasLoose) || Math.ceil(total / nLooses)));

    const contenedores = [];
    let repartidos = 0;
    for (let i = 0; i < nLooses && repartidos < total; i++) {
      const enEste = Math.min(porBuffer, total - repartidos);
      contenedores.push({ bufferNo: i + 1, esBuffer: true, hilos: enEste });
      repartidos += enEste;
    }
    return contenedores;
  }

  /**
   * Compatibilidad: la lista de buffers (solo los contenedores «con buffer»).
   * Delega en repartirHilos, así que no hay dos maneras de calcular el envase.
   * Retorna: [{ bufferNo, colorHex, colorNombre, fibras }]
   */
  function calcularBuffers(totalFibras: unknown, fibrasLoose?: unknown, estructura?: unknown) {
    return repartirHilos({ hilos: totalFibras, fibrasLoose, estructura })
      .filter((c) => c.esBuffer)
      .map((c) => {
        const col = colorDePosicion(c.bufferNo);
        return { bufferNo: c.bufferNo, colorHex: col.hex, colorNombre: col.nombre, fibras: c.hilos };
      });
  }

  // ── Geometría del dibujo (posiciones del viewBox, NO cantidades de hilos) ──
  const HILO_SEP = 22;            // separación vertical entre hilos
  const VIEW_W = 380;
  const ALTO_MIN = 140;
  const X_CHAQUETA = 10;
  const ANCHO_CHAQUETA = 44;
  const X_BUFFER = 60;
  const ANCHO_BUFFER = 76;
  const X_NODO = X_BUFFER + ANCHO_BUFFER;   // nodo del borde derecho del buffer
  const X_QUIEBRE = X_NODO + 55;            // quiebre del abanico
  const X_TERMINAL = VIEW_W - 24;           // círculo terminal del hilo

  /**
   * LA plantilla de fibra: dibuja chaqueta → buffers → hilos.
   * Sirve para CUALQUIER cantidad de hilos (1, 2, 4, 6, 8, 12, 144…): el fan-out,
   * los colores y los conectores se generan con bucles a partir de los parámetros.
   * Aquí no hay ninguna cantidad de hilos escrita a mano.
   *
   * @param {Object} cable
   * @param {number} cable.hilos         nº TOTAL de hilos del tipo (parámetro clave)
   * @param {number} [cable.looses]      nº de buffers del tipo (solo «con buffer»)
   * @param {number} [cable.fibrasLoose] hilos por buffer del tipo (solo «con buffer»)
   * @param {string} [cable.estructura]  'con_buffer' | 'drop'
   * @param {Array}  [cable.hilosReales] hilos de la BD (color/estado reales, opcional)
   * @param {string} [cable.orientacion] 'in' (normal) | 'out' (SALIDA: reflejada y con
   *                                     los hilos en orden invertido, para que miren
   *                                     de frente a los de la entrada)
   * @returns {string} SVG listo para insertar ('' si el tipo no declara hilos)
   */
  function svgFibra({ hilos, looses, fibrasLoose, estructura, hilosReales, orientacion, idCable }: SvgFibraParams = {}): SVGElement | null {
    const contenedores = repartirHilos({ hilos, looses, fibrasLoose, estructura });
    const total = contenedores.reduce((n, c) => n + c.hilos, 0);
    if (!total) return null;
    const haciaFuera = String(orientacion || '').toLowerCase() === 'out';
    const MX = (x: number) => (haciaFuera ? VIEW_W - x : x);
    const MXR = (x: number, w: number) => (haciaFuera ? VIEW_W - (x + w) : x);
    const reales = Array.isArray(hilosReales) ? hilosReales : [];
    const viewH = Math.max(ALTO_MIN, total * HILO_SEP + 40);
    const centroY = viewH / 2;
    const yPrimero = centroY - ((total - 1) * HILO_SEP) / 2;
    const yDe = (n: number) => yPrimero + n * HILO_SEP;
    const svg = svgEl('svg', { viewBox: `0 0 ${VIEW_W} ${viewH}`, xmlns: 'http://www.w3.org/2000/svg', class: 'pv-fibra-svg', 'data-orientacion': haciaFuera ? 'out' : 'in', style: 'width:100%;height:auto;overflow:visible;display:block;' });

    const jacketH = Math.min(60, Math.max(40, total * HILO_SEP * 0.45));
    const jacket = svgEl('g', { class: 'fiber-jacket' });
    if (idCable) { jacket.setAttribute('data-inspector-cable', String(idCable)); jacket.setAttribute('style', 'cursor:pointer;'); }
    jacket.append(svgEl('title', {}, 'Ver propiedades del cable'), svgEl('rect', { x: MXR(X_CHAQUETA, ANCHO_CHAQUETA), y: centroY - jacketH / 2, width: ANCHO_CHAQUETA, height: jacketH, rx: 10, fill: '#1e293b' }));
    svg.appendChild(jacket);

    let nHilo = 0;
    contenedores.forEach((cont) => {
      const yIni = yDe(nHilo);
      const yFin = yDe(nHilo + cont.hilos - 1);
      const yMedio = (yIni + yFin) / 2;
      if (cont.esBuffer) {
        const colBuf = colorDePosicion(cont.bufferNo);
        const alto = Math.max(HILO_SEP + 20, cont.hilos * HILO_SEP - 6);
        const xBuffer = MXR(X_BUFFER, ANCHO_BUFFER);
        const xTexto = MX(X_BUFFER + ANCHO_BUFFER / 2);
        const gBuf = svgEl('g', { class: 'fiber-buffer-group' });
        if (idCable) { gBuf.setAttribute('data-inspector-cable', String(idCable)); gBuf.setAttribute('style', 'cursor:pointer;'); }
        gBuf.append(
          svgEl('title', {}, `Buffer ${colBuf.nombre} · Clic para propiedades`),
          svgEl('rect', { x: xBuffer, y: yMedio - alto / 2, width: ANCHO_BUFFER, height: alto, rx: 8, fill: colBuf.hex }),
          svgEl('text', { x: xTexto, y: yMedio - 4, 'text-anchor': 'middle', 'font-size': '8.5', 'font-weight': '800', fill: '#ffffff', 'letter-spacing': '0.5px', 'pointer-events': 'none' }, 'BUFFER'),
          svgEl('text', { x: xTexto, y: yMedio + 8, 'text-anchor': 'middle', 'font-size': '8.5', 'font-weight': '800', fill: '#ffffff', 'letter-spacing': '0.5px', 'pointer-events': 'none' }, String(colBuf.nombre).toUpperCase())
        );
        svg.append(
          gBuf,
          svgEl('path', { d: `M${MX(X_CHAQUETA + ANCHO_CHAQUETA)},${centroY} L${MX(X_BUFFER)},${yMedio}`, fill: 'none', stroke: '#94a3b8', 'stroke-width': '2', opacity: '0.5' }),
          svgEl('circle', { cx: MX(X_NODO), cy: yMedio, r: 7, fill: '#ffffff', stroke: colBuf.hex, 'stroke-width': '3' }),
          svgEl('circle', { cx: MX(X_NODO), cy: yMedio, r: 3, fill: colBuf.hex })
        );
      }
      for (let k = 0; k < cont.hilos; k++) {
        const y = yDe(nHilo);
        const real = reales[nHilo] || null;
        const colHilo = (real && real.color_hex) ? { hex: real.color_hex, nombre: real.color || '' } : colorDePosicion(k + 1);
        const trazo = esBlanco(colHilo.hex) ? '#cbd5e1' : colHilo.hex;
        const estado = (real && real.estado && real.estado !== 'libre') ? real.estado : '';
        const xOrigen = cont.esBuffer ? X_NODO : X_CHAQUETA + ANCHO_CHAQUETA;
        const yOrigen = cont.esBuffer ? yMedio : centroY;
        const d = `M ${MX(xOrigen)},${yOrigen} L ${MX(X_QUIEBRE)},${y} L ${MX(X_TERMINAL)},${y}`;
        const pot = potenciaDeHilo(real);
        const dbmTexto = fDbm(pot.valor);
        const hiloId = String(real ? (real.fibra_id || real.id || (nHilo + 1)) : (nHilo + 1));
        const extremoVal = haciaFuera ? 'salida' : 'entrada';
        const cableIdVal = String(idCable != null ? idCable : (real ? (real.cable_id || '') : ''));
        const endpointKey = `cable_${cableIdVal}:hilo_${hiloId}:${extremoVal}`;
        const g = svgEl('g', { class: 'strand', 'data-cable-id': cableIdVal, 'data-hilo-id': hiloId, 'data-extremo': extremoVal, 'data-endpoint-key': endpointKey, 'data-hilo-global': nHilo + 1, 'data-buffer': cont.bufferNo || 0, 'data-color': colHilo.nombre, 'data-hex': colHilo.hex, 'data-dbm': dbmTexto, 'data-dbm-origen': pot.origen, 'data-estado': estado });
        const xDbm = haciaFuera ? (MX(X_TERMINAL) + 11) : (X_TERMINAL - 11);
        g.append(
          svgEl('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': '16', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'stroke' }),
          svgEl('path', { class: 'strand-line', d, fill: 'none', stroke: trazo, 'stroke-width': '2.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
          svgEl('circle', { class: 'strand-dot', 'data-cable-id': cableIdVal, 'data-hilo-id': hiloId, 'data-extremo': extremoVal, 'data-endpoint-key': endpointKey, cx: MX(X_TERMINAL), cy: y, r: 6.5, fill: colHilo.hex, stroke: trazo, 'stroke-width': '1.4' }),
          svgEl('text', { class: 'strand-dbm', x: xDbm, y: y + 3.5, 'text-anchor': haciaFuera ? 'start' : 'end' }, dbmTexto)
        );
        svg.appendChild(g);
        nHilo++;
      }
    });
    return svg;
  }

  /**
   * HTML completo de la tarjeta de fibra.
   *
   * Los hilos son un PARÁMETRO (los del tipo): si el tipo no los declara, NO se
   * dibuja ningún diseño por defecto — se avisa en la propia tarjeta (decisión (b)).
   */
  function render(datos?: DatosFibraRenderInput | null): HTMLElement {
    const d: DatosFibraRenderInput = datos || {};
    const modelo = texto(d.modelo) || texto(d.nombre) || 'Fibra Óptica';
    const hilos = numero(d.fibras);
    const estructura = texto(d.estructura);
    const contenedores = repartirHilos({ hilos, looses: d.looses, fibrasLoose: d.fibrasLoose, estructura });
    const total = contenedores.reduce((n, c) => n + c.hilos, 0);
    const idCable = numero(d.cable_id != null ? d.cable_id : d.id);
    const propsRaiz: DomProps = {
      class: 'pv-fibra pv-fibra--pura fiber-card',
      'data-cable-id': idCable || '',
      'data-pv-plantilla': CLAVE,
      'data-estructura': estructura,
      style: 'background:transparent!important;border:none!important;box-shadow:none!important;display:flex;flex-direction:column;align-items:center;',
    };
    if (idCable !== null) propsRaiz['data-borrar'] = `cable:${idCable}`;
    const root = crear('div', propsRaiz);

    const esEntrada = d.orientacion === 'in';
    const tagLado = crear('span', {
      style: esEntrada
        ? 'background:#dbeafe;color:#1d4ed8;font-size:9.5px;font-weight:800;padding:1px 7px;border-radius:999px;text-transform:uppercase;'
        : 'background:#dcfce7;color:#15803d;font-size:9.5px;font-weight:800;padding:1px 7px;border-radius:999px;text-transform:uppercase;',
    }, esEntrada ? 'Entrada' : 'Salida');

    let tagsList = d.etiquetas || (d.cable_tipo && d.cable_tipo.etiquetas) || (d.propiedades_tipo && d.propiedades_tipo.etiquetas) || [];
    if (typeof tagsList === 'string') tagsList = tagsList.split(',').map((s: string) => s.trim()).filter(Boolean);
    if (!Array.isArray(tagsList)) tagsList = [];
    const tags = tagsList.map((t: string) => {
      let col = '#0284c7';
      if (d.etiquetas_colores && d.etiquetas_colores[t]) col = d.etiquetas_colores[t];
      else if (d.cable_tipo && d.cable_tipo.etiquetas_colores && d.cable_tipo.etiquetas_colores[t]) col = d.cable_tipo.etiquetas_colores[t];
      return crear('span', {
        class: 'eqtag',
        style: 'display:inline-flex;align-items:center;gap:4.5px;background:#ffffff;border:1px solid #cbd5e1;padding:2px 7px;border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,0.05);',
        title: `Etiqueta: ${t}`,
      },
        crear('span', { style: `width:7px;height:7px;border-radius:50%;background:${col};display:inline-block;flex-shrink:0;` }),
        crear('span', { style: 'color:#0f172a;font-size:9.5px;font-weight:700;', text: String(t) })
      );
    });
    const meta = crear('div', { class: 'fiber-meta', style: 'margin-bottom:6px;display:flex;align-items:center;gap:6px;background:#ffffff;border:1px solid #e2e8f0;padding:3px 10px;border-radius:20px;box-shadow:0 2px 6px rgba(0,0,0,0.04);flex-wrap:wrap;' },
      tagLado,
      crear('strong', { 'data-inspector-cable': idCable || 0, style: 'font-size:11px;color:#0f172a;cursor:pointer;', text: modelo }),
      crear('span', { style: 'font-size:11px;color:#64748b;font-weight:500;', text: `${total} Hilos` })
    );
    if (tags.length) {
      meta.appendChild(crear('div', { class: 'pv-cable-tags', style: 'display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;margin-left:4px;' }, ...tags));
    }
    const wrap = crear('div', { class: 'pv-fibra__svg-wrap fiber-canvas', style: 'background:transparent!important;overflow:visible;' });
    if (total) {
      const svg = svgFibra({ hilos, looses: d.looses, fibrasLoose: d.fibrasLoose, estructura, hilosReales: d.hilosReales, orientacion: d.orientacion, idCable });
      if (svg) wrap.appendChild(svg);
    } else {
      wrap.appendChild(crear('div', { class: 'pv-fibra__aviso', text: 'Este tipo no declara sus hilos: ponle «Número total de fibras» (con buffer) o «Número total de hilos» (drop) en Tipos de objetos.' }));
    }
    root.append(meta, wrap);
    return root;
  }

  /**
   * Tarjeta del cable DROP: la MISMA tarjeta pero forzada a la estructura plana
   * (sin buffers), porque el tipo declara plantilla_visual = 'fibra_cable_drop'.
   */
  function renderDrop(datos?: DatosFibraRenderInput | null): HTMLElement {
    return render(Object.assign({}, datos || {}, { estructura: ESTRUCTURA_DROP }));
  }

  // ── Tooltip y Menú Contextual de Fibra Óptica ─────────────────────────────

  function _ensureTooltipEl() {
    let tip = document.getElementById('fiberTooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'fiberTooltip';
      tip.className = 'fiber-tooltip';
      document.body.appendChild(tip);
    }
    return tip;
  }

  function showTip(e: MouseEvent, colorName: string, hex: string, dbm: string | number | null | undefined) {
    const tip = _ensureTooltipEl();
    const dotStyle = (hex === '#FFFFFF' || hex === '#ffffff' || hex === '#F1F5F9' || hex === '#f1f5f9')
      ? 'background:#fff;box-shadow:inset 0 0 0 1px #c7c7cc;'
      : 'background:' + hex + ';';
    const dbmVal = (dbm !== undefined && dbm !== null && dbm !== '') ? dbm : '';

    const dot = document.createElement('span');
    dot.className = 'tip-dot';
    dot.style.cssText = dotStyle;
    const name = document.createElement('span');
    name.className = 'tip-name';
    name.textContent = String(colorName ?? '');
    const dbmBox = document.createElement('span');
    dbmBox.className = 'tip-dbm';
    dbmBox.append('(');
    const dbmValue = document.createElement('span');
    dbmValue.className = 'dbm-value';
    dbmValue.textContent = String(dbmVal ?? '');
    dbmBox.append(dbmValue, ' dBm)');
    tip.replaceChildren(dot, name, dbmBox);

    tip.classList.add('visible');
    moveTip(e);
  }

  function moveTip(e: MouseEvent) {
    const tip = document.getElementById('fiberTooltip');
    if (!tip || !tip.classList.contains('visible')) return;
    const off = 16;
    let x = e.clientX + off;
    let y = e.clientY + off;
    const r = tip.getBoundingClientRect();
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - off;
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - off;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }

  function hideTip() {
    const tip = document.getElementById('fiberTooltip');
    if (tip) tip.classList.remove('visible');
  }

  function _ensureContextMenu() {
    let menu = document.getElementById('contextMenu');
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'contextMenu';
      menu.className = 'context-menu';
      const item = document.createElement('div');
      item.className = 'context-item';
      item.id = 'ctxProperties';
      const icon = createUiIcon('info', { size: 16 });
      item.append(icon, document.createTextNode(' Propiedades'));
      menu.appendChild(item);
      document.body.appendChild(menu);
      item.addEventListener('click', () => {
        hideContextMenu();
        const cableId = menu?.getAttribute('data-cable-id');
        if (cableId) appController.openFiberInspector(cableId);
      });
    }
    return menu;
  }

  function showContextMenu(x: number, y: number, cableId: string | number) {
    const menu = _ensureContextMenu();
    menu.setAttribute('data-cable-id', String(cableId || ''));
    menu.classList.add('visible');
    const r = menu.getBoundingClientRect();
    if (x + r.width > window.innerWidth - 8) x = window.innerWidth - r.width - 8;
    if (y + r.height > window.innerHeight - 8) y = window.innerHeight - r.height - 8;
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
  }

  function hideContextMenu() {
    const menu = document.getElementById('contextMenu');
    if (menu) menu.classList.remove('visible');
  }

  // Bindings globales de ratón para Tooltip y Menú Contextual
  document.addEventListener('mouseover', (e) => {
    const strand = (e.target as Element | null)?.closest?.('.strand');
    if (!strand) return;
    const color = strand.getAttribute('data-color') || 'Hilo';
    const hex = strand.getAttribute('data-hex') || '#888';
    const dbm = strand.getAttribute('data-dbm') || '';
    showTip(e, color, hex, dbm);
  });

  document.addEventListener('mousemove', (e) => {
    const strand = (e.target as Element | null)?.closest?.('.strand');
    if (strand) moveTip(e);
  });

  document.addEventListener('mouseout', (e) => {
    const strand = (e.target as Element | null)?.closest?.('.strand');
    if (strand) hideTip();
  });

  document.addEventListener('contextmenu', (e) => {
    const card = (e.target as Element | null)?.closest?.('.pv-fibra, .fiber-card');
    if (!card) return;
    e.preventDefault();
    const cableId = card.getAttribute('data-cable-id') || '';
    showContextMenu(e.clientX, e.clientY, cableId);
  });

  document.addEventListener('mousedown', (e) => {
    const menu = document.getElementById('contextMenu');
    if (menu && !menu.contains(e.target as Node)) hideContextMenu();
  });

  document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const trigger = target?.closest?.('[data-inspector-cable]');
    if (!trigger) return;
    const cableId = Number(trigger.getAttribute('data-inspector-cable'));
    if (Number.isFinite(cableId) && cableId > 0) appController.openFiberInspector(cableId);
  });

  window.addEventListener('blur', hideContextMenu);
  window.addEventListener('resize', hideContextMenu);

  return {
    CLAVE,
    CLAVE_DROP,
    render,
    renderDrop,
    // LA plantilla parametrizada y sus piezas puras (las usan las pruebas)
    svgFibra,
    repartirHilos,
    colorDePosicion,
    potenciaDeHilo,
    fDbm,
    calcularBuffers,
    esDrop,
  };

})();


