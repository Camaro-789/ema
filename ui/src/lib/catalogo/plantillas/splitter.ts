// Plantilla visual de splitter migrada al bundle TS (sin registro global).
import { FTTHColores } from "@/lib/catalogo/colores"

/**

 * plantillas-visuales/splitter.js

 * Estructura visual de un splitter óptico, para el diagrama del nodo.

 *

 * Extraída de la referencia Splitter1x8.htm, pero sin NADA fijo:

 *   - nombre, subtítulo, relación de división, atenuación, potencias

 *     (teórica y OTDR), serie y número de puertos llegan en `datos`;

 *   - los colores de los puertos salen de FTTHColores (TIA-598-C),

 *     nunca de este archivo.

 *

 * Se registra sola en FTTHPlantillas con la clave que se guarda en

 * `ftth_tipos.propiedades.plantilla_visual` = 'splitter_1x8'.

 */

export const plantillaSplitter = (() => {



  const CLAVE = 'splitter_1x8';

  const ICONO = 'fa-solid fa-code-branch';



  type DomChild = Node | string | number | boolean | null | undefined | DomChild[];
  type DomProps = Record<string, string | number | boolean | null | undefined>;

  interface SalidaSplitterInput {
    id?: unknown;
    numero?: unknown;
    etiqueta?: unknown;
    estado?: unknown;
    conector?: unknown;
    teorica_dbm?: unknown;
    otdr_dbm?: unknown;
    color?: unknown;
    color_hex?: unknown;
    seleccionado?: boolean;
  }

  interface EntradaSplitterInput {
    id?: unknown;
    etiqueta?: unknown;
    potencia_dbm?: unknown;
    color_hex?: unknown;
    seleccionado?: boolean;
  }

  interface DatosSplitterInput {
    id?: unknown;
    dispositivo_id?: unknown;
    modelo?: unknown;
    nombre?: unknown;
    serie?: unknown;
    subtitulo?: unknown;
    relacion?: unknown;
    icono?: unknown;
    estado?: unknown;
    atenuacion_db?: unknown;
    salidasDeclaradas?: unknown;
    salidasLibres?: unknown;
    colorPorHilo?: boolean;
    entrada?: EntradaSplitterInput | null;
    salidas?: SalidaSplitterInput[] | null;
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

  /** Texto limpio: '' en vez de undefined/null/'null'. */

  function texto(v: unknown): string {

    const s = String(v == null ? '' : v).trim();

    return s === 'null' || s === 'undefined' ? '' : s;

  }



  function numero(v: unknown): number | null {

    if (v === null || v === undefined || v === '') return null;

    const n = Number(v);

    return Number.isFinite(n) ? n : null;

  }



  /** '— dBm' cuando no hay medida; si la hay, 2 decimales. */

  function fDbm(v: unknown): string {

    const n = numero(v);

    return n === null ? '— dBm' : `${n.toFixed(2)} dBm`;

  }



  /** '— dB' cuando no hay valor; si lo hay, 2 decimales. */

  function fDb(v: unknown): string {

    const n = numero(v);

    return n === null ? '— dB' : `${n.toFixed(2)} dB`;

  }



  /**

   * Color del puerto: manda el color que venga en los datos (el de la BD) y,

   * si no viene, la posición TIA-598 que le toca por índice (cicla cada 12).

   */

  function colorDeSalida(salida: SalidaSplitterInput | null | undefined, indice: number) {

    const col = FTTHColores;

    const s = salida || {};



    const hexDirecto = texto(s.color_hex);

    if (hexDirecto) {

      return { hex: hexDirecto, nombre: col ? col.nombrePorHex(hexDirecto) : '' };

    }

    const colorNombre = texto(s.color);
    const hexPorNombre = (col && colorNombre) ? col.hexPorNombre(colorNombre) : '';

    if (hexPorNombre) return { hex: hexPorNombre, nombre: colorNombre };



    if (!col) return { hex: '', nombre: '' };

    return { hex: col.hex(indice + 1), nombre: col.nombre(indice + 1) };

  }



  /** Una fila de puerto de salida (número · teórica · OTDR · color). */

  function filaSalida(salida: SalidaSplitterInput | null | undefined, indice: number) {
    const s = salida || {};
    const color = colorDeSalida(s, indice);
    const numParsed = numero(s.numero);
    const numeroPuerto = numParsed === null ? indice + 1 : numParsed;
    const detalles = [texto(s.etiqueta), texto(s.estado), texto(s.conector)].filter(Boolean);
    const id = numero(s.id);
    const lit = s.teorica_dbm !== null && s.teorica_dbm !== undefined;
    const clases = 'pv-splitter__fila' + (s.seleccionado ? ' pv-splitter__fila--sel' : '') + (lit ? ' is-lit-row' : '');
    const props: DomProps = { class: clases };
    if (detalles.length) props.title = detalles.join(' · ');
    if (id !== null) {
      props['data-puerto'] = id;
      props['data-puerto-no'] = numeroPuerto;
      props['data-color'] = color.nombre;
      props['data-hex'] = color.hex;
      props['data-dbm'] = fDbm(s.teorica_dbm);
      props['data-port-type'] = 'device';
      props['data-port-id'] = id;
    }
    const colorProps: DomProps = { class: 'pv-splitter__color' + (lit ? ' is-lit' : '') };
    if (color.hex) colorProps.style = `--pv-color:${color.hex}`;
    if (color.nombre) colorProps.title = color.nombre;
    return crear('div', props,
      crear('span', { class: 'pv-splitter__num', text: String(numeroPuerto) }),
      crear('span', { class: 'pv-splitter__val' + (lit ? ' is-lit-val' : ''), text: fDbm(s.teorica_dbm) }),
      crear('span', { class: 'pv-splitter__val', text: fDbm(s.otdr_dbm) }),
      crear('span', { class: 'pv-splitter__def' }, crear('span', colorProps))
    );
  }



  /**

   * Alterna la vista de colores de la tarjeta (norma TIA-598 ↔ neutro).

   * Se llama desde el propio botón de la tarjeta.

   */

  function alternarColores(boton: Element | null) {

    if (!boton || typeof boton.closest !== 'function') return;

    const tarjeta = boton.closest('.pv-splitter');

    if (!tarjeta || !tarjeta.classList) return;



    const pasaANeutro = !tarjeta.classList.contains('pv-neutro');

    tarjeta.classList.toggle('pv-neutro', pasaANeutro);

    tarjeta.classList.toggle('pv-coloreado', !pasaANeutro);



    const icono = typeof boton.querySelector === 'function' ? boton.querySelector('i') : null;

    if (icono) icono.className = pasaANeutro ? 'fa-solid fa-eye-slash' : 'fa-solid fa-palette';

    if (boton instanceof HTMLElement && boton.style) boton.style.opacity = pasaANeutro ? '0.5' : '1';

  }



  /**

   * Devuelve el HTML de la tarjeta del splitter.

   *

   * @param {Object} datos

   *   nombre, modelo, subtitulo, relacion, serie, estado, atenuacion_db,

   *   salidasDeclaradas, colorPorHilo,

   *   entrada: { etiqueta, potencia_dbm },

   *   salidas: [{ numero, etiqueta, estado, conector, teorica_dbm, otdr_dbm,

   *               color, color_hex }]

   */

  function render(datos?: DatosSplitterInput | null): HTMLElement {
    const d: DatosSplitterInput = datos || {};
    const modelo = texto(d.modelo) || texto(d.nombre) || 'Splitter';
    const serie = texto(d.serie);
    const subtitulo = serie ? `S/N ${serie}` : texto(d.subtitulo);
    const relacion = texto(d.relacion);
    const icono = texto(d.icono) || ICONO;
    const listaSalidas = Array.isArray(d.salidas) ? d.salidas : [];
    const totalSalidas = listaSalidas.length || (numero(d.salidasDeclaradas) || 0);
    const arrancaNeutro = d.colorPorHilo === false;
    const herramienta = [texto(d.serie), texto(d.estado)].filter(Boolean).join(' · ');
    const idDev = numero(d.dispositivo_id !== undefined ? d.dispositivo_id : d.id);
    const propsRaiz: DomProps = {
      class: `pv-splitter ${arrancaNeutro ? 'pv-neutro' : 'pv-coloreado'}`,
      'data-pv-plantilla': CLAVE,
    };
    if (herramienta) propsRaiz.title = herramienta;
    if (idDev !== null) propsRaiz['data-borrar'] = `dispositivo:${idDev}`;

    const cab = crear('div', { class: 'pv-splitter__cab' },
      crear('span', { class: 'pv-splitter__cab-izq' },
        crear('span', { class: 'pv-splitter__icono' }, crear('i', { class: icono })),
        crear('span', { class: 'pv-splitter__textos' },
          crear('span', { class: 'pv-splitter__titulo', text: modelo }),
          subtitulo ? crear('span', { class: 'pv-splitter__subtitulo', text: subtitulo }) : null
        )
      ),
      relacion ? crear('span', { class: 'pv-splitter__badge', text: relacion }) : null
    );

    const entrada: EntradaSplitterInput = d.entrada || {};
    const etiquetaIn = texto(entrada.etiqueta) || 'IN';
    const idIn = numero(entrada.id);
    const litIn = entrada.potencia_dbm !== null && entrada.potencia_dbm !== undefined;
    const propsIn: DomProps = {
      class: 'pv-splitter__entrada' + (entrada.seleccionado ? ' pv-splitter__entrada--sel' : '') + (litIn ? ' is-lit-row' : ''),
    };
    if (idIn !== null) {
      propsIn['data-puerto'] = idIn;
      propsIn['data-color'] = 'Entrada';
      propsIn['data-hex'] = '#1d1d1f';
      propsIn['data-dbm'] = fDbm(entrada.potencia_dbm);
      propsIn['data-port-type'] = 'device';
      propsIn['data-port-id'] = idIn;
    }
    const filas = listaSalidas.length
      ? listaSalidas.map(filaSalida)
      : crear('div', { class: 'pv-splitter__vacio', text: 'Este splitter no tiene puertos de salida.' });
    const cuerpo = crear('div', { class: 'pv-splitter__cuerpo' },
      crear('div', propsIn,
        crear('span', { class: 'pv-splitter__nodo' + (litIn ? ' is-lit' : '') }),
        crear('span', { class: 'pv-splitter__in-label', text: etiquetaIn }),
        crear('span', { class: 'pv-splitter__in-val' + (litIn ? ' is-lit-val' : ''), text: fDbm(entrada.potencia_dbm) })
      ),
      crear('div', { class: 'pv-splitter__salidas' },
        crear('div', { class: 'pv-splitter__thead' },
          crear('span', { class: 'pv-splitter__th', text: '#' }),
          crear('span', { class: 'pv-splitter__th' }, crear('i', { class: 'fa-solid fa-calculator' }), 'Teórica'),
          crear('span', { class: 'pv-splitter__th' }, crear('i', { class: 'fa-solid fa-wave-square' }), 'OTDR'),
          crear('span', { class: 'pv-splitter__th pv-splitter__th--accion' },
            crear('button', { type: 'button', class: 'pv-boton-paleta', 'data-pv-accion': 'colores', title: 'Alternar colores norma / neutro', 'data-splitter-toggle': '1', style: 'cursor:pointer;' },
              crear('i', { class: 'fa-solid fa-palette' })
            )
          )
        ),
        crear('div', { class: 'pv-splitter__filas' }, ...(Array.isArray(filas) ? filas : [filas]))
      )
    );

    const libres = numero(d.salidasLibres);
    const pie = crear('div', { class: 'pv-splitter__pie' },
      crear('span', { class: 'pv-splitter__pie-tag', text: modelo }),
      crear('span', { class: 'pv-splitter__pie-item' }, 'Atenuación ', crear('strong', { text: fDb(d.atenuacion_db) })),
      crear('span', { class: 'pv-splitter__pie-dot' }),
      crear('span', { class: 'pv-splitter__pie-item' }, crear('strong', { text: String(totalSalidas) }), ` puerto${totalSalidas === 1 ? '' : 's'}`),
      libres === null ? null : crear('span', { class: 'pv-splitter__pie-dot' }),
      libres === null ? null : crear('span', { class: 'pv-splitter__pie-item' }, crear('strong', { text: String(libres) }), ` libre${libres === 1 ? '' : 's'}`)
    );

    return crear('div', propsRaiz, cab, cuerpo, pie);
  }



  return { CLAVE, render, alternarColores };



})();






if (typeof document !== "undefined") {
  document.addEventListener("click", (event) => {
    const target = event.target as Element | null
    const btn = target?.closest?.("[data-splitter-toggle]")
    if (btn) plantillaSplitter.alternarColores(btn)
  })
}
