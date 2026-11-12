/**
 * panel-izquierdo.js — Panel de CABLES del POP (Fase 4 y Paridad Estética v25).
 * Réplica exacta del inventario lateral de pop_gestor_v25.html:
 * Cabecera #e6edf5, lista de cables con hilos ordenados por código de colores,
 * swatch de fibra y estado de conexión claro. Soporta efectos de iluminación óptica.
 */
export function renderPanelIzquierdo(host, diagrama, opciones = {}) {
  const { alAnclar, alPedirCables, alNuevoEquipo, luzGlobal, rutaActiva } = opciones;
  const cables = diagrama.cables || [];
  const equipos = (diagrama.dispositivos || []).length;
  const conexiones = diagrama.conexiones || [];
  const vacio = cables.length === 0 && equipos === 0;

  // Set de fibras conectadas
  const fibrasConectadas = new Set();
  conexiones.forEach((c) => {
    if (c.fibra_a_id && Number(c.fibra_a_id) > 0) fibrasConectadas.add(Number(c.fibra_a_id));
    if (c.fibra_b_id && Number(c.fibra_b_id) > 0) fibrasConectadas.add(Number(c.fibra_b_id));
  });

  // Set de fibras iluminadas por la traza
  const litFibers = new Set();
  if (rutaActiva && rutaActiva.cadena && Array.isArray(rutaActiva.cadena.puntos)) {
    rutaActiva.cadena.puntos.forEach((pt) => {
      if (pt.tipo === 'HILO') litFibers.add(Number(pt.id));
    });
  }
  if (luzGlobal && Array.isArray(luzGlobal.litFibers)) {
    luzGlobal.litFibers.forEach((id) => litFibers.add(Number(id)));
  }

  const filas = cables.map((cable) => {
    const items = (cable.hilos && cable.hilos.items) || [];
    const filasHilo = items.map((hilo) => {
      const estaConectado = fibrasConectadas.has(Number(hilo.fibra_id));
      const estaIluminado = litFibers.has(Number(hilo.fibra_id));
      const color = hilo.color_hex || '#94a3b8';
      return `
        <li class="pop-cable-hilo ${estaIluminado ? 'is-lit is-conectado' : (estaConectado ? 'is-conectado' : '')}" data-fibra="${hilo.fibra_id}">
          <i style="background:${estaIluminado ? '#f59e0b' : color}" title="Color ${hilo.color || ''}"></i>
          <span>${hilo.nombre || `Hilo ${hilo.numero || ''}`}</span>
          <span class="hilo-estado" style="${estaIluminado ? 'background:#f59e0b;color:#000;font-weight:800;' : ''}">${estaIluminado ? '⚡ ILUMINADO' : (estaConectado ? 'CONECTADO' : 'LIBRE')}</span>
        </li>`;
    }).join('');

    return `
      <article class="pop-panel-cable" data-cable="${cable.id}">
        <header>
          <b>${cable.nombre}</b>
          <span>${cable.hilos_total || items.length} hilos</span>
        </header>
        <ul>${filasHilo || '<li class="pop-cable-hilo"><small style="color:#94a3b8">Sin hilos declarados</small></li>'}</ul>
      </article>`;
  }).join('');

  host.innerHTML = `
    <div class="pop-panel-cabecera">
      <div>
        <b>CABLES</b>
        <small style="display:block;margin-top:2px">${cables.length} en este POP</small>
      </div>
      <div style="display:flex;gap:4px">
        <button type="button" class="pop-btn sm" data-accion="nuevo-cable">+ CABLE</button>
        <button type="button" class="pop-btn sm pop-btn--oscuro" data-accion="nuevo-equipo">+ EQUIPO</button>
      </div>
    </div>
    <div class="pop-panel-cuerpo">
      ${vacio
        ? `<p class="pop-panel-vacio">Este POP está vacío.<br>
             Ancla un cable existente con <b>+ CABLE</b> o agrega equipos con
             <b>+ EQUIPO</b>.</p>`
        : (filas || '<p class="pop-panel-vacio">Sin cables anclados todavía.</p>')}
    </div>
    <div class="pop-panel-selector" hidden>
      <label>Cable del proyecto a anclar</label>
      <select data-selector-cable></select>
      <div class="pop-panel-selector-acciones">
        <button type="button" class="pop-btn sm" data-accion="cancelar-cable">CANCELAR</button>
        <button type="button" class="pop-btn sm pop-btn--oscuro" data-accion="anclar-cable">ANCLAR</button>
      </div>
    </div>`;

  const selector = host.querySelector('.pop-panel-selector');
  const combo = host.querySelector('[data-selector-cable]');

  host.querySelector('[data-accion="nuevo-equipo"]').addEventListener('click',
    () => { if (alNuevoEquipo) alNuevoEquipo(); });

  host.querySelector('[data-accion="nuevo-cable"]').addEventListener('click', async () => {
    try {
      const datos = await alPedirCables();
      const disponibles = (datos.cables || []).filter((cable) => cable.anclable);
      combo.innerHTML = disponibles.length
        ? disponibles.map((cable) => `<option value="${cable.id}">
            #${cable.id} · ${cable.nombre} · ${cable.hilos} hilos ·
            ${cable.libre_a ? 'extremo A libre' : `A=#${cable.extremo_a_id}`}
          </option>`).join('')
        : '<option disabled>(no hay cables con extremo libre)</option>';
      selector.hidden = false;
    } catch (error) {
      host.dispatchEvent(new CustomEvent('pop-error', { bubbles: true, detail: error }));
    }
  });

  host.querySelector('[data-accion="cancelar-cable"]').addEventListener('click', () => {
    selector.hidden = true;
  });

  host.querySelector('[data-accion="anclar-cable"]').addEventListener('click', async () => {
    const valor = combo.value;
    if (!valor) return;
    selector.hidden = true;
    if (alAnclar) await alAnclar(Number(valor));
  });
}
