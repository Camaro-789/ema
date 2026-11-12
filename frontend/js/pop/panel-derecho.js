/**
 * panel-derecho.js — Panel de TRAZABILIDAD del POP (Fase 4 y Paridad Estética v25).
 * Réplica exacta del panel HISTORIAL Y TRAZABILIDAD de pop_gestor_v25.html:
 * Cabecera oscura #172f4d con punto verde parpadeante en vivo,
 * leyenda visual, lista de trazas con niveles de potencia en dBm y linterna activa.
 */
const ICONO = `<svg width="24" height="20" viewBox="0 0 26 24" fill="none"
  stroke="#000" stroke-width="1.7" xmlns="http://www.w3.org/2000/svg">
  <rect x="2" y="9" width="9" height="6" fill="#f59e0b"/>
  <path d="M11 8 L15 6 V18 L11 16Z" fill="#f59e0b"/>
  <path d="M18 8 L23 5 M19 12 H25 M18 16 L23 19"/></svg>`;

export function renderPanelDerecho(host, rutas, opciones) {
  const {
    alEncender, alDetener, activa, energia = null, sentido = 'R',
    alOrigen = null, alTx = null, alSentido = null,
  } = opciones;

  const lista = (rutas || []).map((ruta, indice) => {
    const dbm = ruta.dbm === null || ruta.dbm === undefined ? null : Number(ruta.dbm);
    const estaActiva = activa && activa.id === ruta.id;
    return `
    <li class="pop-ruta ${estaActiva ? 'is-on' : ''}">
      <span class="pop-ruta-n">${indice + 1}</span>
      <span class="pop-ruta-txt">${ruta.etiqueta}</span>
      ${dbm === null ? '' : `<span class="pop-ruta-dbm is-${ruta.estado || 'ok'}"
        title="Potencia teórica al final">${dbm.toFixed(1)} dBm</span>`}
      <button type="button" class="pop-btn sm ${estaActiva ? 'pop-btn--oscuro' : ''}" data-ruta="${ruta.id}">
        ${estaActiva ? 'DETENER' : 'ENCENDER'}
      </button>
    </li>`;
  }).join('');

  const candidatos = (energia && energia.candidatos) || [];
  const elegido = energia && energia.origen;
  const tx = energia && energia.tx !== null && energia.tx !== undefined ? energia.tx : 0;
  const selector = `
    <div class="pop-origen">
      <div class="pop-origen-h"><b>ORIGEN · TX</b><small>potencia teórica</small></div>
      ${candidatos.length
        ? `<select data-origen>${candidatos.map((c) => `<option value="${c.id}"
            ${elegido && elegido.id === c.id ? 'selected' : ''}>${c.etiqueta}</option>`).join('')}
           </select>`
        : '<p class="pop-panel-vacio" style="padding:6px;font-size:9.5px">Conecta un origen (PON, SFP, hilo) para calcular potencia.</p>'}
      <label class="pop-tx">TX
        <input type="number" step="0.1" data-tx value="${Number(tx).toFixed(1)}"> dBm
      </label>
    </div>`;

  host.innerHTML = `
    <div class="pop-panel-derecho">
      <div class="pop-trace-header">
        <div class="pop-trace-title">
          <span class="pop-trace-live-dot"></span>
          <div>
            <b>HISTORIAL Y TRAZABILIDAD</b>
            <small>Se actualiza con cada conexión</small>
          </div>
        </div>
        <span class="pop-trace-total">${(rutas || []).length}</span>
      </div>
      <div class="pop-trace-legend">
        <span><i class="pop-legend-origin"></i>Desde</span>
        <span><i class="pop-legend-dest"></i>Hacia</span>
        <span><i style="background:#d97706"></i>Calle</span>
      </div>
      ${selector}
      <div class="pop-panel-cuerpo" style="padding:4px">
        ${lista
          ? `<ul class="pop-rutas">${lista}</ul>`
          : '<p class="pop-panel-vacio">Sin rutas activas. Conecta dos extremos para trazar la señal óptica.</p>'}
      </div>
      <div class="pop-torch ${activa ? '' : 'is-oculto'}" id="popTorchWin">
        <div class="tw-h">
          <span class="tw-ic ${sentido === 'L' ? 'is-izq' : ''}">${ICONO}</span>
          <b>PASANDO LUZ · ORIGEN → FINAL</b>
          <button type="button" data-accion="detener" title="Apagar la luz">DETENER</button>
        </div>
        <div class="tw-b">
          <div class="tw-dir">
            <small>Sentido</small>
            <button type="button" data-sentido="L" class="${sentido === 'L' ? 'is-on' : ''}"
              title="Pulso del final al origen">◀</button>
            <button type="button" data-sentido="R" class="${sentido === 'R' ? 'is-on' : ''}"
              title="Pulso del origen al final">▶</button>
          </div>
          <small>Elemento seleccionado</small><b>${activa ? activa.etiqueta : ''}</b>
          <small>Sale desde el origen</small><b>${activa ? activa.origen : ''}</b>
          <small>TX de partida</small><b>${energia && energia.tx !== null ? `${Number(energia.tx).toFixed(1)} dBm` : '—'}</b>
          ${activa && activa.cadena ? `<small>Tramos</small><em>${activa.tramos} tramo(s) · ${activa.equipos} punto(s)</em>` : ''}
        </div>
      </div>
    </div>`;

  const sel = host.querySelector('[data-origen]');
  if (sel) sel.addEventListener('change', () => alOrigen && alOrigen(sel.value));

  const inputTx = host.querySelector('[data-tx]');
  if (inputTx) inputTx.addEventListener('change', () => alTx && alTx(Number(inputTx.value)));

  const btnDetener = host.querySelector('[data-accion="detener"]');
  if (btnDetener) btnDetener.addEventListener('click', () => alDetener && alDetener());

  host.querySelectorAll('[data-sentido]').forEach((b) => {
    b.addEventListener('click', () => alSentido && alSentido(b.dataset.sentido));
  });

  host.querySelectorAll('[data-ruta]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.ruta);
      const ruta = (rutas || []).find((r) => r.id === id);
      if (!ruta) return;
      if (activa && activa.id === id) {
        if (alDetener) alDetener();
      } else {
        if (alEncender) alEncender(ruta);
      }
    });
  });
}
