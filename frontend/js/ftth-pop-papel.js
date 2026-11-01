/**
 * Papel dinámico POP/nodo, basado visualmente en pop_gestor_v25.html.
 *
 * El lienzo usa el modelo visual de pop_gestor_v25.html, pero sus elementos
 * proceden del DTO real de Map OLT. Las conexiones se incorporan por fases.
 */
const FTTHPopPapel = (() => {
  let modal = null;
  let activeTab = 'rack';
  let zoom = 1;
  let lampOn = false;
  let torchDirection = null;
  let dragging = null;
  let current = null;
  let nodeData = null;
  let splitterTypes = [];
  let catalogTypes = {};
  let cablePositions = {};
  let devicePositions = {};
  let closedBuffers = new Set();
  let connectionWaypoints = {};
  let activeLineKey = null;

  function storageKeyCaja() {
    return current && current.id ? `mapolt_pop_caja_state_${current.id}` : null;
  }

  function guardarEstadoCaja() {
    const key = storageKeyCaja();
    if (!key) return;
    try {
      const world = modal && modal.querySelector('#pop-paper-world');
      const sc = world && world.parentElement;
      const state = {
        cablePositions,
        devicePositions,
        closedBuffers: Array.from(closedBuffers),
        connectionWaypoints,
        activeTab,
        zoom,
        scroll: sc ? { l: sc.scrollLeft, t: sc.scrollTop } : null
      };
      localStorage.setItem(key, JSON.stringify(state));
      programarGuardadoLienzoPapel();
    } catch (e) {
      console.warn('Error guardando estado de caja/manga:', e);
    }
  }

  function cargarEstadoCaja(id) {
    try {
      const raw = localStorage.getItem(`mapolt_pop_caja_state_${id}`);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  /* ── Persistencia del lienzo en el SERVIDOR ────────────────────────────────
     Lo guardado en el navegador se pierde al cambiar de equipo, de navegador o
     de origen (`localhost` ≠ `127.0.0.1`). Por eso el lienzo viaja también en
     `propiedades_instancia.diagrama_lienzo` del elemento, junto a sus datos. */
  let temporizadorLienzo = null;

  function lienzoPapel() {
    if (!current || !current.id) return null;
    return {
      vista: 'papel',
      devicePositions,
      cablePositions,
      connectionWaypoints,
      zoom,
      guardado: new Date().toISOString(),
    };
  }

  async function guardarLienzo(lienzo) {
    if (!current || !current.id || !lienzo) return false;
    try {
      const response = await fetch(apiUrl(`/api/elementos/${current.id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propiedades_instancia: { diagrama_lienzo: lienzo } }),
      });
      return response.ok;
    } catch (error) {
      console.warn('No se pudo guardar el lienzo en el servidor:', error);
      return false;
    }
  }

  /* El armario guarda su lienzo desde el puente del v25, no desde aquí. */
  function programarGuardadoLienzoPapel() {
    if (!current || !current.id) return;
    if (String(current.categoria || '').toLowerCase() === 'armario') return;
    clearTimeout(temporizadorLienzo);
    temporizadorLienzo = setTimeout(() => guardarLienzo(lienzoPapel()), 1200);
  }

  /* Si el navegador no tiene nada guardado, se adopta lo que dejó el servidor. */
  function adoptarLienzoServidor(datos) {
    const props = (datos && datos.nodo && datos.nodo.propiedades_instancia) || {};
    const lienzo = props.diagrama_lienzo;
    if (!lienzo || lienzo.vista !== 'papel') return false;
    const localVacio = !Object.keys(devicePositions || {}).length
      && !Object.keys(cablePositions || {}).length;
    if (!localVacio) return false;
    devicePositions = lienzo.devicePositions || {};
    cablePositions = lienzo.cablePositions || {};
    connectionWaypoints = lienzo.connectionWaypoints || {};
    depurarPuntos();
    const escala = Number(lienzo.zoom);
    if (escala) zoom = Math.min(2.5, Math.max(0.25, escala));
    return true;
  }

  /* Deja un solo punto cuando hay varios clavados en el mismo sitio (los que
     dejaba la versión anterior al pulsar sobre un codo). */
  function depurarPuntos() {
    Object.keys(connectionWaypoints).forEach(k => {
      const lista = connectionWaypoints[k];
      if (!Array.isArray(lista)) { delete connectionWaypoints[k]; return; }
      const limpia = [];
      lista.forEach(w => {
        const dup = limpia.findIndex(o => Math.abs(o.x - w.x) < 1 && Math.abs(o.y - w.y) < 1);
        if (dup < 0) { limpia.push(w); return; }
        if (limpia[dup].auto && !w.auto) limpia[dup] = w;   // manda el punto del usuario
      });
      if (limpia.length) connectionWaypoints[k] = limpia;
      else delete connectionWaypoints[k];
    });
  }

  /* Las anclas invisibles solo valen para la geometría con la que se crearon: al
     mover un aparato o un cable se sueltan y la línea se vuelve a trazar sola
     (los puntos de control del usuario se conservan). */
  function soltarAnclasAuto() {
    Object.keys(connectionWaypoints).forEach(k => {
      const lista = connectionWaypoints[k] || [];
      const utiles = lista.filter(w => !w.auto);
      if (utiles.length) connectionWaypoints[k] = utiles;
      else delete connectionWaypoints[k];
    });
  }
  let connectionSelection = null;
  let v25Frame = null;
  let v25MessageBound = false;

  const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'pop-papel-modal';
    modal.className = 'hidden';
    document.body.appendChild(modal);
    modal.addEventListener('click', event => {
      if (event.target === modal) cerrar();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && modal && !modal.classList.contains('hidden')) cerrar();
    });
    return modal;
  }

  function tituloCategoria(categoria) {
    const cat = String(categoria || '').toLowerCase();
    return cat === 'armario' ? 'POP / ARMARIO' : (cat === 'cajanap' ? 'CAJA NAP' : 'MANGA');
  }

  function render() {
    const root = ensureModal();
    const title = current ? (current.tipoNombre || tituloCategoria(current.categoria)) : 'PAPEL DINÁMICO';
    const category = current ? tituloCategoria(current.categoria) : 'NODO';
    const soloPanelDinamico = ['cajanap', 'manga'].includes(String(current && current.categoria || '').toLowerCase());
    const esArmario = String(current && current.categoria || '').toLowerCase() === 'armario';
    if (soloPanelDinamico) activeTab = 'dyn';
    if (esArmario) {
      root.innerHTML = `
        <div class="pop-paper-v25-host" role="dialog" aria-modal="true" aria-label="POP HTML v25">
          <button type="button" class="pop-paper-v25-save" id="pop-v25-host-save" style="position:absolute;top:10px;right:96px;z-index:100;height:30px;padding:0 14px;background:#16a34a;color:#fff;border:1px solid #15803d;font-weight:700;font-size:11px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;letter-spacing:0.04em;">💾 GUARDAR</button>
          <button type="button" class="pop-paper-v25-close" data-action="close">CERRAR</button>
          <iframe class="pop-paper-v25-frame" src="pop_gestor_v25.html?armario=${encodeURIComponent(current.id)}&_v=${Date.now()}" title="POP gestor v25"></iframe>
        </div>`;
      root.querySelector('#pop-v25-host-save')?.addEventListener('click', () => {
        const frame = root.querySelector('.pop-paper-v25-frame');
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage({ source: 'mapolt-pop-v25-parent', type: 'trigger-save' }, window.location.origin);
        }
      });
      root.querySelector('[data-action="close"]').addEventListener('click', cerrar);
      conectarV25(root.querySelector('.pop-paper-v25-frame'));
      return;
    }

    function conectarV25(frame) {
      v25Frame = frame;
      if (!v25MessageBound) {
        window.addEventListener('message', recibirMensajeV25);
        v25MessageBound = true;
      }
      const inyectarPuente = () => {
        const doc = frame.contentDocument;
        if (!doc || !doc.body) return;
        if (doc.getElementById('pop-v25-bridge-mapolt')) return;
        const script = doc.createElement('script');
        script.id = 'pop-v25-bridge-mapolt';
        // v202610281200: resuelve los IDs reales de Map OLT de cada extremo y
        // autoguarda también la trazabilidad (origen/quitar origen).
        script.src = 'js/pop-v25-mapolt-bridge.js?v=' + Date.now();
        doc.body.appendChild(script);
      };
      frame.addEventListener('load', inyectarPuente, { once: true });
      // Si el iframe ya estaba cargado (caché), el evento `load` no vuelve.
      if (frame.contentDocument && frame.contentDocument.readyState === 'complete') {
        inyectarPuente();
      }
    }

    async function prepararDatosV25() {
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/nodo`), { cache: 'no-store' });
      if (!response.ok) throw new Error('No se pudo cargar el armario para el HTML v25.');
      const nodo = await response.json();
      const catalogos = {};
      for (const categoria of ['olt', 'odf', 'switches', 'splitter']) {
        const tipos = window.FTTHTipos && window.FTTHTipos.getTipos
          ? await window.FTTHTipos.getTipos(categoria)
          : [];
        catalogTypes[categoria] = tipos;
        catalogos[categoria === 'switches' ? 'switch' : categoria] = tipos[0] || {};
      }
      return { ...nodo, armario_id: current.id, armario_nombre: current.tipoNombre || `Armario #${current.id}`, catalogos };
    }

    async function enviarDatosV25() {
      if (!v25Frame || !v25Frame.contentWindow) return;
      const datos = await prepararDatosV25();
      v25Frame.contentWindow.postMessage({ source: 'mapolt-pop-v25-parent', type: 'init', payload: datos }, window.location.origin);
    }

    /** Devuelve al HTML v25 el resultado REAL del guardado (ok / error). */
    function responderV25(requestId, payload) {
      if (!v25Frame || !v25Frame.contentWindow) return;
      v25Frame.contentWindow.postMessage({
        source: 'mapolt-pop-v25-parent',
        type: 'save-result',
        requestId: requestId || null,
        payload: payload || {},
      }, window.location.origin);
    }

    async function recibirMensajeV25(event) {
      if (!v25Frame || event.source !== v25Frame.contentWindow || event.origin !== window.location.origin) return;
      const message = event.data || {};
      if (message.source !== 'mapolt-pop-v25') return;
      try {
        if (message.type === 'ready') {
          await enviarDatosV25();
          return;
        }
        if (message.type === 'equipment-add') {
          await guardarEquipoV25(message.payload || {});
          await enviarDatosV25();
          return;
        }
        if (message.type === 'connection-add') {
          await guardarConexionV25(message.payload || {});
          await enviarDatosV25();
          return;
        }
        if (message.type === 'save-lienzo') {
          // Guardado silencioso del lienzo del armario (posiciones + puntos de control).
          const lienzo = (message.payload || {}).lienzo;
          if (lienzo) await guardarLienzo(lienzo);
          return;
        }
        if (message.type === 'equipment-delete') {
          // Borrado REAL del equipo en el backend (antes solo se borraba en pantalla).
          const payload = message.payload || {};
          const ok = await borrarDispositivoV25(payload.dispositivo_id);
          if (ok) {
            try { await sincronizarConexionesV25({ conexiones: payload.conexiones || [] }); }
            catch (error) { console.warn('Conexiones tras borrar el equipo:', error.message); }
          }
          await enviarDatosV25();
          return;
        }
        if (message.type === 'cable-delete') {
          // El cable se suelta de ESTE nodo; sigue existiendo en el mapa.
          const payload = message.payload || {};
          const ok = await desanclarCableV25(payload.cable_id);
          if (ok) {
            try { await sincronizarConexionesV25({ conexiones: payload.conexiones || [] }); }
            catch (error) { console.warn('Conexiones tras quitar el cable:', error.message); }
          }
          await enviarDatosV25();
          return;
        }
        if (message.type === 'sync-connections') {
          const payload = message.payload || {};
          try {
            // El lienzo (posiciones y puntos de control) se guarda en el servidor
            // ANTES de las conexiones: es lo que el usuario espera recuperar.
            const lienzoOk = payload.lienzo ? await guardarLienzo(payload.lienzo) : true;
            const data = await sincronizarConexionesV25(payload);
            responderV25(message.requestId, {
              ok: lienzoOk !== false,
              guardadas: Number(data.guardadas) || 0,
              total: (payload.conexiones || []).length,
              error: lienzoOk === false
                ? 'Las conexiones se guardaron, pero NO la disposición del lienzo (posiciones y puntos de control).'
                : undefined,
            });
          } catch (error) {
            responderV25(message.requestId, { ok: false, error: error.message });
            mostrarAviso(error.message, 'error');
          }
          return;
        }
      } catch (error) {
        mostrarAviso(error.message, 'error');
      }
    }

    async function guardarEquipoV25(payload) {
      const tipo = String(payload.tipo || '').toUpperCase();
      const categoria = tipo === 'SWITCH' ? 'switches' : tipo.toLowerCase();
      const tipos = catalogTypes[categoria] || [];
      const ratio = Number(payload.ratio) || 8;
      let plantilla = null;
      if (payload.tipo_id) {
        plantilla = tipos.find(item => Number(item.id) === Number(payload.tipo_id)) || null;
      }
      if (!plantilla) {
        plantilla = tipos.find(item => {
          const props = item.propiedades || {};
          const clase = String(props.clase || '').toUpperCase();
          const salidas = Number(props.salidas) || Number(String(props.relacion_division || '').split('x')[1]);
          return tipo !== 'SPLITTER' || (clase === String(payload.clase || '').toUpperCase() && salidas === ratio);
        }) || tipos[0];
      }
      const tipoId = payload.tipo_id ? Number(payload.tipo_id) : (plantilla ? Number(plantilla.id) : null);
      const propsPlantilla = (plantilla && plantilla.propiedades) || {};
      const puertosOut = tipo === 'SPLITTER'
        ? ratio
        : (propsPlantilla.puertos_pon ? Number(propsPlantilla.puertos_pon) : null)
          || Number(propsPlantilla.cantidad_puertos)
          || Number(propsPlantilla.puertos)
          || (tipo === 'OLT' ? 8 : 24);

      const body = {
        tipo: tipo === 'SWITCH' ? 'switch' : tipo.toLowerCase(),
        tipo_id: tipoId,
        division: tipo === 'SPLITTER' ? `1x${ratio}` : null,
        puertos_out: puertosOut,
        serie: payload.nombre || undefined,
        estado: payload.estado || 'Implementado',
      };
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/dispositivos`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'No se pudo guardar el equipo del HTML v25.');
      mostrarAviso('Equipo guardado en Map OLT.', 'success');
      return data;
    }

    async function borrarDispositivoV25(dispositivoId) {
      const id = Number(dispositivoId);
      if (!current || !current.id || !id) return false;
      const response = await fetch(apiUrl(`/api/contenedores/${current.id}/dispositivos/${id}`), {
        method: 'DELETE',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        mostrarAviso(data.detail || data.mensaje_es || 'No se pudo eliminar el equipo.', 'error');
        return false;
      }
      mostrarAviso('Equipo eliminado en el backend.', 'success');
      return true;
    }

    /* El "cable" del armario es un elemento del MAPA anclado por un extremo: se
       suelta SOLO el extremo que apunta a este nodo (el cable sigue en el mapa). */
    async function desanclarCableV25(cableId) {
      const id = Number(cableId);
      if (!current || !current.id || !id) return false;
      let extremos = [];
      try {
        const nodo = await (await fetch(apiUrl(`/api/elementos/${current.id}/nodo`), { cache: 'no-store' })).json();
        const vistos = new Set();
        (nodo.hilos || []).forEach((h) => {
          if (Number(h.cable_id) !== id || !h.cable_tipo || vistos.has(h.cable_id)) return;
          vistos.add(h.cable_id);
          if (Number(h.cable_tipo.extremo_A_id) === Number(current.id)) extremos.push('A');
          if (Number(h.cable_tipo.extremo_B_id) === Number(current.id)) extremos.push('B');
        });
      } catch (error) { /* si no se puede leer, se sueltan los dos extremos */ }
      if (!extremos.length) extremos = ['A', 'B'];
      const cuerpo = { propiedades_instancia: {} };
      extremos.forEach((lado) => {
        cuerpo[`extremo_${lado}_id`] = null;
        cuerpo.propiedades_instancia[`lado_${lado}`] = null;
      });
      const response = await fetch(apiUrl(`/api/elementos/${id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        mostrarAviso(data.detail || 'No se pudo quitar el cable del armario.', 'error');
        return false;
      }
      mostrarAviso('Cable quitado del armario (sigue existiendo en el mapa).', 'success');
      return true;
    }

    async function sincronizarConexionesV25(payload) {
      const total = (payload.conexiones || []).length;
      const response = await fetch(apiUrl(`/api/elementos/${current.id}/conexiones-sincronizar`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detalle = typeof data.detail === 'string' ? data.detail : '';
        throw new Error(detalle || 'No se pudieron sincronizar las conexiones.');
      }
      const guardadas = Number(data.guardadas) || 0;
      if (guardadas < total) {
        throw new Error(`Map OLT guardó ${guardadas} de ${total} conexión(es). `
          + 'Revisa que los puertos e hilos existan en el armario.');
      }
      console.log('[v25-bridge] Conexiones sincronizadas:', data);
      return data;
    }

    async function guardarConexionV25(payload) {
      const from = payload.from || {};
      const to = payload.to || {};
      const portA = from.mapoltPortId ? Number(from.mapoltPortId) : null;
      const portB = to.mapoltPortId ? Number(to.mapoltPortId) : null;
      const fiberA = from.mapoltFibraId ? Number(from.mapoltFibraId) : null;
      const fiberB = to.mapoltFibraId ? Number(to.mapoltFibraId) : null;

      let body;
      if (portA && portB) {
        body = {
          puerto_origen_id: portA,
          puerto_id: portB,
          tipo: 'jumper',
          propiedades: {
            origen: 'pop_gestor_v25',
            tipo_enlace: 'jumper',
            puerto_origen_id: portA,
            puerto_destino_id: portB,
          }
        };
      } else if ((fiberA && portB) || (fiberB && portA)) {
        const fid = fiberA || fiberB;
        const pid = portB || portA;
        const ext = fiberA ? (from.mapoltExtremo || 'A') : (to.mapoltExtremo || 'B');
        body = {
          fibra_a_id: fid,
          extremo_a: ext,
          puerto_id: pid,
          tipo: 'conector',
          propiedades: { origen: 'pop_gestor_v25', puerto_id: pid, fibra_id: fid }
        };
      } else if (fiberA && fiberB) {
        body = {
          fibra_a_id: fiberA,
          extremo_a: from.mapoltExtremo || 'A',
          fibra_b_id: fiberB,
          extremo_b: to.mapoltExtremo || 'B',
          tipo: 'paso',
          propiedades: { origen: 'pop_gestor_v25' }
        };
      } else {
        throw new Error('La conexión v25 no corresponde a puertos o fibras válidas de Map OLT.');
      }

      const response = await fetch(apiUrl(`/api/elementos/${current.id}/empalmes`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'No se pudo guardar la conexión del HTML v25.');
      mostrarAviso('✓ Conexión guardada en Map OLT.', 'success');
      return data;
    }
    root.innerHTML = `
      <div class="pop-paper-shell" role="dialog" aria-modal="true" aria-label="Papel dinámico">
        <header class="pop-paper-top">
          <div class="pop-paper-brand">
            <b>${esc(title)}</b>
            <small>${esc(category)} · DIAGRAMA VISUAL</small>
          </div>
          ${soloPanelDinamico ? '' : `
            <button type="button" class="pop-paper-tab ${activeTab === 'rack' ? 'is-active' : ''}" data-tab="rack">RACK 19"</button>
            <button type="button" class="pop-paper-tab ${activeTab === 'dyn' ? 'is-active' : ''}" data-tab="dyn">PANEL DINÁMICO</button>
            <button type="button" class="pop-paper-tab ${activeTab === 'matrix' ? 'is-active' : ''}" data-tab="matrix">MATRIZ</button>
          `}
          <div class="pop-paper-spacer"></div>
          <div class="pop-paper-top-actions">
            <button type="button" class="pop-paper-btn" data-action="lamp">VER COMUNICACIÓN</button>
            ${esArmario ? '<button type="button" class="pop-paper-btn is-dark" data-action="add-equipment">+ EQUIPO</button>' : ''}
            <button type="button" class="pop-paper-btn is-dark" data-action="close">CERRAR</button>
          </div>
        </header>
        <div class="pop-paper-body ${soloPanelDinamico ? 'is-dynamic-only' : ''}">
          ${soloPanelDinamico ? '' : `
            <aside class="pop-paper-side">
              <div class="pop-paper-side-head">${esArmario ? 'Cables · matriz' : 'Cables y elementos'}</div>
              <div class="pop-paper-side-list">${esArmario ? renderArmarioInventory() : '<div class="pop-paper-empty">Papel dinámico vacío.<br>Los cables, hilos, equipos y conexiones reales se cargarán en la siguiente fase.</div>'}</div>
              <div class="pop-paper-help">
                <b>Navegación:</b> cambia de vista, usa zoom y desplaza el panel dinámico.<br>
                <b>Linterna:</b> preparada para recorrer una trazabilidad real.
              </div>
            </aside>
          `}
          <main class="pop-paper-stage">
            ${renderTab(category)}
            ${esArmario ? '' : `<div class="pop-paper-bottom">
              <button type="button" class="pop-paper-btn pop-paper-lamp ${lampOn ? 'is-on' : ''}" data-action="lamp" title="Linterna">☼</button>
              <button type="button" class="pop-paper-btn pop-paper-tool ${torchDirection === 'left' ? 'is-active' : ''}" data-tool="torch-left" data-tooltip="Pasar luz hacia la izquierda" aria-label="Pasar luz hacia la izquierda">⇐</button>
              <button type="button" class="pop-paper-btn pop-paper-tool ${torchDirection === 'right' ? 'is-active' : ''}" data-tool="torch-right" data-tooltip="Pasar luz hacia la derecha" aria-label="Pasar luz hacia la derecha">⇒</button>
              <button type="button" class="pop-paper-btn" data-action="zoom-out" title="Alejar">−</button>
              <span class="pop-paper-btn" data-zoom-label>${Math.round(zoom * 100)}%</span>
              <button type="button" class="pop-paper-btn" data-action="zoom-in" title="Acercar">+</button>
              <span class="pop-paper-bottom-spacer"></span>
              <button type="button" class="pop-paper-btn pop-paper-tool" data-tool="cable-salida" data-tooltip="Agregar cable de salida" aria-label="Agregar cable de salida">⇤</button>
              <button type="button" class="pop-paper-btn pop-paper-tool" data-tool="cable-entrada" data-tooltip="Agregar cable de entrada" aria-label="Agregar cable de entrada">⇥</button>
              <span class="pop-paper-tool-divider"></span>
              <button type="button" class="pop-paper-btn pop-paper-tool" data-tool="splitter" data-tooltip="Agregar splitter" aria-label="Agregar splitter">◈</button>
              <button type="button" class="pop-paper-btn pop-paper-tool" data-tool="cortar" data-tooltip="Cortar elemento/splitter/fusión" aria-label="Cortar elemento, splitter o fusión">✂</button>
              <button type="button" class="pop-paper-btn pop-paper-tool" data-tool="fusion" data-tooltip="Agregar fusión" aria-label="Agregar fusión">⛓</button>
              <span class="pop-paper-tool-divider"></span>
              <button type="button" class="pop-paper-btn pop-paper-tool" data-tool="select" data-tooltip="Seleccionar" aria-label="Seleccionar">↖</button>
              <button type="button" class="pop-paper-btn pop-paper-tool is-danger" data-tool="delete" data-tooltip="Eliminar elemento" aria-label="Eliminar elemento">⌫</button>
              <span class="pop-paper-tool-divider"></span>
              <button type="button" class="pop-paper-btn pop-paper-tool" data-tool="undo" data-tooltip="Deshacer" aria-label="Deshacer">↶</button>
              <button type="button" class="pop-paper-btn pop-paper-tool" data-tool="redo" data-tooltip="Rehacer" aria-label="Rehacer">↷</button>
            </div>`}
          </main>
        </div>
      </div>`;
    bind();
    applyZoom();
    dibujarConexiones();
  }

  function renderTab(category) {
    if (activeTab === 'matrix') {
      return renderMatrix();
    }
    if (activeTab === 'dyn') {
      return `<section class="pop-paper-dyn" id="pop-paper-dyn">
        <div class="pop-paper-dyn-toolbar"><span>Arrastra para trazar · rueda = zoom · arrastra el fondo = mover la vista</span>
          <button type="button" class="pop-paper-btn" data-action="auto-layout">AUTO-ORDENAR</button></div>
        <div class="pop-paper-world" id="pop-paper-world">
          ${renderWorld(category)}
        </div>
      </section>`;
    }

    function renderWorld(category) {
      const devices = nodeData && Array.isArray(nodeData.dispositivos) ? nodeData.dispositivos : [];
      const cables = agruparCables();
      if (!devices.length && !cables.length) {
        return `<div class="pop-paper-world-note">${esc(category)}<br>Panel dinámico vacío preparado para conexiones reales.</div>`;
      }
      const deviceHtml = devices.map((device, index) => {
        const catalogType = splitterTypes.find(type => Number(type.id) === Number(device.tipo_id));
        const props = catalogType && catalogType.propiedades || {};
        const deviceType = String(device.tipo || '').toLowerCase();
        const visualType = deviceType === 'switch' ? 'SWITCH' : deviceType === 'olt' ? 'OLT' : deviceType === 'odf' ? 'ODF' : deviceType === 'splitter' ? 'SPLITTER' : String(device.tipo || 'EQUIPO').toUpperCase();
        const clase = String(props.clase || '').toUpperCase() === 'AC' || props.cliente === true ? 'AC' : 'AF';
        const division = device.division || props.relacion_division || 'sin división';
        const ports = (nodeData.puertos || []).filter(port => Number(port.dispositivo_id) === Number(device.id));
        const inputs = ports.filter(port => port.direccion === 'IN');
        const outputs = ports.filter(port => port.direccion === 'OUT');
        const rows = outputs.length || Number(device.puertos_out) || (visualType === 'OLT' ? 8 : visualType === 'SWITCH' ? 12 : visualType === 'ODF' ? 24 : 1);
        const input = inputs[0] || { direccion: 'IN', puerto_no: 1, estado: 'libre' };
        const savedDevPos = devicePositions[device.id];
        const position = savedDevPos || (nodeData.posiciones && nodeData.posiciones[device.id]
          ? nodeData.posiciones[device.id]
          : { x: 470 + (index % 2) * 290, y: 120 + Math.floor(index / 2) * 360 });
        const portRows = visualType === 'SPLITTER'
          ? Array.from({ length: rows }, (_, row) => `<div class="pop-paper-port-row">
              ${row === 0 ? `<span class="pop-paper-input-cell"><span>IN</span>${renderPort(input, 'left')}</span>` : '<span class="pop-paper-port-spacer"></span>'}
              <span class="pop-paper-port-label">OUT ${row + 1}</span>${renderPort(outputs[row] || { direccion: 'OUT', puerto_no: row + 1, estado: 'libre' }, 'right')}
            </div>`).join('')
          : Array.from({ length: rows }, (_, row) => `<div class="pop-paper-port-row">
              <span class="pop-paper-input-cell"><span>${visualType === 'OLT' ? (row < 8 ? 'PON' : 'UP') : visualType}</span></span>
              <span class="pop-paper-port-label">${visualType === 'OLT' ? (row < 8 ? `PON ${row + 1}` : `UP ${row - 7}`) : `P ${row + 1}`}</span>
              ${renderPort(outputs[row] || { direccion: 'OUT', puerto_no: row + 1, estado: 'libre' }, 'right')}
            </div>`).join('');
        return `<article class="pop-paper-device pop-paper-device--${visualType.toLowerCase()}" data-drag-item="device" data-item-id="${device.id}" style="left:${Number(position.x) || 0}px;top:${Number(position.y) || 0}px">
            <div class="pop-paper-device-head">
              <b>${esc(device.serie || `${visualType}${visualType === 'SPLITTER' ? ` 1x${rows}` : ''}`)}</b>
              <div class="pop-paper-device-actions">
                <button type="button" class="pop-paper-device-edit" data-edit-device="${device.id}" title="Editar etiqueta o anotación">✎</button>
                <button type="button" class="pop-paper-device-action" data-tool="cortar" title="Cortar">✂</button>
                <button type="button" class="pop-paper-device-action is-danger" data-tool="delete" title="Eliminar">×</button>
              </div>
              <small>${visualType}${visualType === 'SPLITTER' ? ` ${clase} 1:${rows}` : ''}<br>${device.atenuacion_db == null ? 'Sin pérdida' : `${device.atenuacion_db} dB`} · ${esc(division)}<br>Nodo #${esc(current.id)}<br>${device.estado === 'operativo' ? 'Implementado' : esc(device.estado || 'Implementado')}</small>
            </div>
            <div class="pop-paper-device-body">${portRows}</div>
          </article>`;
      }).join('');
      const cableHtml = cables.map((cable, index) => renderCable(cable, index)).join('');
      return `<svg class="pop-paper-connections" aria-hidden="true"></svg>${cableHtml}${deviceHtml}`;
    }

    function agruparCables() {
      const grupos = new Map();
      (nodeData && nodeData.hilos || []).forEach(hilo => {
        const id = Number(hilo.cable_id);
        if (!id) return;
        if (!grupos.has(id)) grupos.set(id, {
          id,
          nombre: hilo.cable || `Cable #${id}`,
          lado: hilo.lado === 'salida' ? 'salida' : 'entrada',
          fibras: [],
        });
        const grupo = grupos.get(id);
        grupo.fibras.push(hilo);
        if (hilo.lado === 'salida') grupo.lado = 'salida';
      });
      return Array.from(grupos.values());
    }

    function renderCable(cable, index) {
      const side = cable.lado === 'salida' ? 'salida' : 'entrada';
      const saved = cablePositions[cable.id];
      // Posición inicial centrada en el lienzo cuando no hay coordenadas guardadas
      const x = saved ? saved.x : (side === 'entrada' ? 220 : 680);
      const y = saved ? saved.y : 70 + index * 190;
      const fibers = cable.fibras || [];

      const EIA598_BUFFERS = [
        { num: 1, name: 'Azul', hex: '#2563eb' },
        { num: 2, name: 'Naranja', hex: '#ea580c' },
        { num: 3, name: 'Verde', hex: '#16a34a' },
        { num: 4, name: 'Marrón', hex: '#854d0e' },
        { num: 5, name: 'Gris', hex: '#64748b' },
        { num: 6, name: 'Blanco', hex: '#f8fafc', border: '#cbd5e1' },
        { num: 7, name: 'Rojo', hex: '#dc2626' },
        { num: 8, name: 'Negro', hex: '#09090b' },
        { num: 9, name: 'Amarillo', hex: '#eab308' },
        { num: 10, name: 'Violeta', hex: '#9333ea' },
        { num: 11, name: 'Rosa', hex: '#ec4899' },
        { num: 12, name: 'Aqua', hex: '#06b6d4' }
      ];

      let bodyContent = '';
      if (fibers.length >= 12 || (cable.cable_tipo && cable.cable_tipo.estructura === "con_buffer")) {
        const bufferSize = 12;
        const numBuffers = Math.ceil(fibers.length / bufferSize);
        for (let b = 0; b < numBuffers; b++) {
          const bufInfo = EIA598_BUFFERS[b % 12];
          const bNum = b + 1;
          const bFibers = fibers.slice(b * bufferSize, (b + 1) * bufferSize);
          const startHilo = b * bufferSize + 1;
          const endHilo = Math.min((b + 1) * bufferSize, fibers.length);
          const bKey = `${cable.id}-${bNum}`;
          // Por defecto todos los buffers vienen desplegados (a menos que el usuario los haya cerrado)
          const isCollapsed = closedBuffers.has(bKey);

          const rows = bFibers.map((fiber, idx) => {
            const color = fiber.color_hex || EIA598_BUFFERS[idx % 12].hex;
            const globalNum = startHilo + idx;
            const padB = String(bNum).padStart(2, '0');
            const padH = String(idx + 1).padStart(2, '0');
            const port = `${side === 'entrada' ? 'OUT' : 'IN'}-${globalNum}`;
            const label = `H${globalNum} (B${padB}-H${padH}) · ${esc(fiber.color || EIA598_BUFFERS[idx % 12].name)}`;
            return `<div class="pop-paper-cable-row">
              <span class="pop-paper-cable-color" style="background:${esc(color)}"></span>
              <span>${label}</span>
              <span class="pop-paper-cable-port" data-port-type="cable" data-cable-id="${cable.id}" data-fibra-id="${fiber.fibra_id}" title="Punto de conexión ${esc(port)}"></span>
            </div>`;
          }).join('');

          // Franja continua de 6px en el borde izquierdo de todo el bloque del buffer
          bodyContent += `
            <div class="pop-paper-buffer-block" data-cable-id="${cable.id}" data-buffer="${bNum}" style="border-left: 6px solid ${bufInfo.hex}; border-top: 1.5px solid #0f172a; border-bottom: 1.5px solid #0f172a; margin-bottom: -1.5px; background: #fff;">
              <div class="pop-paper-buffer-head ${isCollapsed ? 'collapsed' : ''}" style="border-bottom: ${isCollapsed ? 'none' : '1px solid #e2e8f0'};" onclick="FTTHPopPapel.toggleBufferUI(this)">
                <div class="pop-paper-buffer-title">
                  <span class="buffer-arrow">${isCollapsed ? '▶' : '▼'}</span>
                  <span>BUFFER ${bNum} · ${bufInfo.name.toUpperCase()}</span>
                </div>
                <span class="pop-paper-buffer-tag">H${startHilo}–H${endHilo}</span>
              </div>
              <div class="pop-paper-buffer-rows" style="${isCollapsed ? 'display:none;' : ''}">
                ${rows}
              </div>
            </div>
          `;
        }
      } else {
        const rows = fibers.map((fiber, row) => {
          const color = fiber.color_hex || '#94a3b8';
          const port = `${side === 'entrada' ? 'OUT' : 'IN'}-${fiber.global || row + 1}`;
          return `<div class="pop-paper-cable-row">
            <span class="pop-paper-cable-color" style="background:${esc(color)}"></span>
            <span>${esc((fiber.nombre || "").replace(/^T(\\d+)-H(\\d+)/, "B$1-H$2") || `Hilo ${fiber.global || row + 1}`)}</span>
            <span class="pop-paper-cable-port" data-port-type="cable" data-cable-id="${cable.id}" data-fibra-id="${fiber.fibra_id}" title="Punto de conexión ${esc(port)}"></span>
          </div>`;
        }).join('');
        bodyContent = rows || '<span class="pop-paper-cable-empty">Sin hilos declarados</span>';
      }

      return `<article class="pop-paper-cable pop-paper-cable--${side}" data-drag-item="cable" data-item-id="${cable.id}" style="left:${x}px;top:${y}px;width:260px">
        <div class="pop-paper-cable-head">
          <b>▰ ${esc(cable.nombre)}</b>
          <small>CABLE REAL · ${fibers.length} HILOS · ${side.toUpperCase()}</small>
        </div>
        <div class="pop-paper-cable-body" style="max-height:none; overflow:visible;">${bodyContent}</div>
      </article>`;
    }

    function renderPort(port, side) {
      const state = String(port.estado || 'libre').toLowerCase();
      return `<span class="pop-paper-port ${side || ''} ${state !== 'libre' ? 'is-used' : ''}"
        data-port-type="device" data-port-id="${port.id || ''}" data-device-id="${port.dispositivo_id || ''}"
        title="${esc(port.etiqueta || `${port.direccion}-${port.puerto_no}`)}"><i></i></span>`;
    }
    return renderRack(category);
  }

  function renderRack(category) {
    const devices = nodeData && nodeData.dispositivos || [];
    const rows = devices.map((device, index) => {
      const type = String(device.tipo || device.tipo_nombre || 'EQUIPO').toUpperCase();
      return `<div class="pop-paper-rack-unit" data-drag-item="device" data-item-id="${device.id}">
        <span class="pop-paper-rack-u">${index + 1}U</span>
        <b>${esc(device.serie || type)}</b><small>${esc(device.division || 'Puertos y conexiones')}</small>
        <button type="button" data-edit-device="${device.id}">✎</button>
      </div>`;
    }).join('');
    return `<section class="pop-paper-view pop-paper-v25-rack"><div class="pop-paper-rackwrap">
      <div class="pop-paper-rack">
        <div class="pop-paper-rack-head"><b>▣ ${esc(category)}</b><small>${devices.length} equipos · ${(nodeData && nodeData.empalmes || []).length} conexiones</small></div>
        <div class="pop-paper-rack-slots">${rows || '<div class="pop-paper-rack-empty">RACK 19" VACÍO<br>Agrega OLT, ODF o Switch Core desde la MATRIZ.</div>'}</div>
      </div>
    </div></section>`;
  }

  function renderMatrix() {
    const devices = nodeData && nodeData.dispositivos || [];
    const cables = agruparCables();
    const rows = devices.map(device => `<div class="pop-paper-matrix-row"><b>${esc(device.serie || device.tipo || 'Equipo')}</b><span>${esc(device.division || 'Puertos')}</span><span>${device.estado || 'Implementado'}</span></div>`).join('');
    const cableRows = cables.map(cable => `<div class="pop-paper-matrix-row is-cable"><b>▰ ${esc(cable.nombre)}</b><span>${cable.fibras.length} hilos</span><span>${cable.lado.toUpperCase()}</span></div>`).join('');
    return `<section class="pop-paper-matrix"><div class="pop-paper-matrix-card">
      <div class="pop-paper-matrix-title"><div><h2>MATRIZ · EQUIPOS Y CABLES</h2><p>Los elementos agregados aquí se representan en el papel dinámico del POP.</p></div>
      <button type="button" class="pop-paper-btn is-dark" data-action="add-equipment">+ AGREGAR ELEMENTO</button></div>
      <div class="pop-paper-matrix-actions"><button type="button" class="pop-paper-btn" data-matrix-cable="entrada">+ CABLE DE ENTRADA</button><button type="button" class="pop-paper-btn" data-matrix-cable="salida">+ CABLE DE SALIDA</button></div>
      <div class="pop-paper-matrix-head"><span>Elemento</span><span>Puertos / hilos</span><span>Estado / lado</span></div>
      ${rows || '<div class="pop-paper-empty">No hay equipos instalados.</div>'}${cableRows || ''}
    </div></section>`;
  }

  function renderArmarioInventory() {
    const cablesById = new Map();
    (nodeData && nodeData.hilos || []).forEach(hilo => {
      const id = Number(hilo.cable_id);
      if (!id) return;
      if (!cablesById.has(id)) cablesById.set(id, { id, nombre: hilo.cable || `Cable #${id}`, lado: hilo.lado === 'salida' ? 'salida' : 'entrada', fibras: [] });
      const cable = cablesById.get(id);
      cable.fibras.push(hilo);
      if (hilo.lado === 'salida') cable.lado = 'salida';
    });
    const cables = Array.from(cablesById.values());
    const devices = nodeData && nodeData.dispositivos || [];
    const cableRows = cables.map(cable => `<div class="pop-paper-inventory-item">
      <span class="pop-paper-inventory-icon">▰</span><div><b>${esc(cable.nombre)}</b><small>${cable.fibras.length} hilos · ${cable.lado}</small></div>
      <button type="button" data-matrix-cable="${cable.lado}">↗</button></div>`).join('');
    const deviceRows = devices.map(device => `<div class="pop-paper-inventory-item">
      <span class="pop-paper-inventory-icon">▣</span><div><b>${esc(device.serie || device.tipo || 'Equipo')}</b><small>${esc(device.division || 'Puertos')}</small></div>
      <button type="button" data-tab="dyn">↗</button></div>`).join('');
    return `<div class="pop-paper-inventory-actions"><button type="button" class="pop-paper-btn" data-matrix-cable="entrada">+ CABLE</button><button type="button" class="pop-paper-btn" data-action="add-equipment">+ EQUIPO</button></div>
      ${cableRows || '<div class="pop-paper-empty">No hay cables en el POP.</div>'}
      ${deviceRows}`;
  }

  function agruparCables() {
    const grupos = new Map();
    (nodeData && nodeData.hilos || []).forEach(hilo => {
      const id = Number(hilo.cable_id);
      if (!id) return;
      if (!grupos.has(id)) grupos.set(id, {
        id,
        nombre: hilo.cable || `Cable #${id}`,
        lado: hilo.lado === 'salida' ? 'salida' : 'entrada',
        fibras: [],
      });
      const grupo = grupos.get(id);
      grupo.fibras.push(hilo);
      if (hilo.lado === 'salida') grupo.lado = 'salida';
    });
    return Array.from(grupos.values());
  }

  function bind() {
    modal.querySelectorAll('[data-tab]').forEach(button => {
      button.addEventListener('click', () => {
        activeTab = button.dataset.tab;
        guardarEstadoCaja();
        render();
      });
    });
    modal.querySelectorAll('[data-action="close"]').forEach(button => button.addEventListener('click', cerrar));
    modal.querySelectorAll('[data-action="add-equipment"]').forEach(button => button.addEventListener('click', mostrarSelectorEquipo));
    modal.querySelectorAll('[data-matrix-cable]').forEach(button => button.addEventListener('click', () => mostrarSelectorCable(button.dataset.matrixCable)));
    modal.querySelectorAll('[data-edit-device]').forEach(button => button.addEventListener('click', () => editarDispositivo(button.dataset.editDevice)));
    modal.querySelectorAll('[data-port-type]').forEach(point => point.addEventListener('click', event => {
    event.stopPropagation();
    manejarPuntoConexion(point);
    }));
    modal.querySelectorAll('[data-action="lamp"]').forEach(button => button.addEventListener('click', () => {
      lampOn = !lampOn;
      button.classList.toggle('is-on', lampOn);
      dibujarConexiones();
      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast(lampOn ? 'Linterna visual activada; sin trazabilidad cargada.' : 'Linterna visual desactivada.', 'info');
      }
    }));
    modal.querySelectorAll('[data-action="zoom-in"]').forEach(button => button.addEventListener('click', () => setZoom(zoom + 0.1)));
    modal.querySelectorAll('[data-action="zoom-out"]').forEach(button => button.addEventListener('click', () => setZoom(zoom - 0.1)));
    modal.querySelectorAll('[data-action="empty-action"]').forEach(button => button.addEventListener('click', () => {
      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast('La acción visual queda preparada para la fase de conexiones reales.', 'info');
      }
    }));
    modal.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => {
      const tool = button.dataset.tool;
      const labels = {
        'cable-salida': 'Agregar cable de salida',
        'cable-entrada': 'Agregar cable de entrada',
        splitter: 'Agregar splitter',
        cortar: 'Cortar elemento, splitter o fusión',
        fusion: 'Agregar fusión',
        select: 'Seleccionar',
        delete: 'Eliminar elemento',
        undo: 'Deshacer',
        redo: 'Rehacer',
        'torch-left': 'Pasar luz hacia la izquierda',
        'torch-right': 'Pasar luz hacia la derecha',
      };
      if (tool === 'splitter') {
        mostrarSelectorSplitter();
        return;
      }
      if (tool === 'cable-entrada' || tool === 'cable-salida') {
        mostrarSelectorCable(tool === 'cable-salida' ? 'salida' : 'entrada');
        return;
      }
      if (tool === 'torch-left' || tool === 'torch-right') {
        torchDirection = torchDirection === tool.replace('torch-', '') ? null : tool.replace('torch-', '');
        modal.querySelectorAll('[data-tool="torch-left"], [data-tool="torch-right"]')
          .forEach(item => item.classList.toggle('is-active', item.dataset.tool === `torch-${torchDirection}`));
      }

      modal.querySelectorAll('[data-tool].is-active').forEach(item => item.classList.remove('is-active'));
      if (tool === 'cortar' || tool === 'delete') button.classList.add('is-active');
      if (tool === 'torch-left' || tool === 'torch-right') {
        modal.querySelectorAll(`[data-tool="torch-${torchDirection}"]`).forEach(item => item.classList.add('is-active'));
      }
      if (window.FTTHTipos && window.FTTHTipos.showToast) {
        window.FTTHTipos.showToast(`${labels[tool] || 'Herramienta'}: preparada para conexiones reales.`, 'info');
      }
    }));
    const world = modal.querySelector('#pop-paper-world');
    if (world) {
      world.addEventListener('wheel', event => {
        event.preventDefault();
        setZoom(zoom + (event.deltaY < 0 ? 0.1 : -0.1));
      }, { passive: false });
      world.addEventListener('pointerdown', event => {
        if (event.target.closest('[data-port-type]')) {
          event.stopPropagation();
          return;
        }
        const item = event.target.closest('[data-drag-item]');
        if (item && !event.target.closest('button, input, select, textarea, [data-port-type]')) {
          dragging = {
            kind: item.dataset.dragItem,
            id: Number(item.dataset.itemId),
            element: item,
            x: event.clientX,
            y: event.clientY,
            left: Number.parseFloat(item.style.left) || 0,
            top: Number.parseFloat(item.style.top) || 0,
          };
          item.classList.add('is-dragging');
          event.preventDefault();
          event.stopPropagation();
          world.setPointerCapture(event.pointerId);
          return;
        }
        dragging = { x: event.clientX, y: event.clientY, left: world.parentElement.scrollLeft, top: world.parentElement.scrollTop };
        world.setPointerCapture(event.pointerId);
      });
      world.addEventListener('pointermove', event => {
        if (!dragging) return;
        if (dragging.element) {
          const dx = (event.clientX - dragging.x) / zoom;
          const dy = (event.clientY - dragging.y) / zoom;
          const left = dragging.left + dx;
          const top = dragging.top + dy;
          dragging.element.style.left = `${left}px`;
          dragging.element.style.top = `${top}px`;
          if (dragging.kind === 'cable') {
            cablePositions[dragging.id] = { x: left, y: top };
          } else if (dragging.kind === 'device') {
            devicePositions[dragging.id] = { x: left, y: top };
          }
          dibujarConexiones();
          event.preventDefault();
          return;
        }
        world.parentElement.scrollLeft = dragging.left - (event.clientX - dragging.x);
        world.parentElement.scrollTop = dragging.top - (event.clientY - dragging.y);
      });
      world.addEventListener('pointerup', () => {
        if (dragging && dragging.element) {
          dragging.element.classList.remove('is-dragging');
          if (dragging.kind === 'cable') {
            cablePositions[dragging.id] = {
              x: Number.parseFloat(dragging.element.style.left) || 0,
              y: Number.parseFloat(dragging.element.style.top) || 0
            };
          } else if (dragging.kind === 'device') {
            devicePositions[dragging.id] = {
              x: Number.parseFloat(dragging.element.style.left) || 0,
              y: Number.parseFloat(dragging.element.style.top) || 0
            };
          }
          soltarAnclasAuto();
          dibujarConexiones();
          guardarEstadoCaja();
        } else if (dragging) {
          guardarEstadoCaja();
        }
        dragging = null;
      });
      world.addEventListener('pointercancel', () => {
        if (dragging && dragging.element) dragging.element.classList.remove('is-dragging');
        dragging = null;
      });
    }
  }

  function apiUrl(path) {
    return `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`;
  }

  function editarDispositivo(deviceId) {
    const device = (nodeData && nodeData.dispositivos || []).find(item => String(item.id) === String(deviceId));
    if (!device) return;
    const editor = document.createElement('div');
    editor.className = 'pop-paper-note-picker';
    editor.innerHTML = `<b>Etiqueta / anotación</b><textarea maxlength="180">${esc(device.serie || '')}</textarea>
      <div><button type="button" data-note-cancel>Cancelar</button><button type="button" class="is-dark" data-note-save>Guardar</button></div>`;
    modal.querySelector('.pop-paper-shell').appendChild(editor);
    editor.querySelector('[data-note-cancel]').onclick = () => editor.remove();
    editor.querySelector('[data-note-save]').onclick = () => {
      const nota = editor.querySelector('textarea').value.trim();
      fetch(apiUrl(`/api/elementos/${current.id}/dispositivos/${deviceId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serie: nota }),
      }).then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail || 'No se pudo guardar la anotación.');
        device.serie = data.serie;
        editor.remove();
        render();
        mostrarAviso('Etiqueta/anotación guardada.', 'success');
      }).catch(error => mostrarAviso(error.message, 'error'));
    };
  }

  function mostrarSelectorSplitter() {
    if (!window.FTTHTipos || !window.FTTHTipos.getTipos) {
      mostrarAviso('No está disponible el catálogo de tipos de splitter.', 'error');
      return;
    }

    window.FTTHTipos.getTipos('splitter').then(tipos => {
      const disponibles = Array.isArray(tipos) ? tipos : [];
      const af = disponibles.filter(tipo => !esTipoAC(tipo));
      const ac = disponibles.filter(esTipoAC);
      if (!af.length && !ac.length) {
        mostrarAviso('No hay tipos de splitter. Créelos en Tipos de Objetos.', 'error');
        return;
      }
      const picker = document.createElement('div');
      picker.className = 'pop-paper-splitter-picker';
      modal.querySelector('.pop-paper-shell').appendChild(picker);
      const opciones = (grupo, titulo) => `
        <optgroup label="${titulo}">
          ${grupo.length ? grupo.map(tipo => `<option value="${tipo.id}">${esc(tipo.nombre_id)}${divisionTipo(tipo) ? ` · ${esc(divisionTipo(tipo))}` : ''}</option>`).join('') : '<option disabled>(sin tipos configurados)</option>'}
        </optgroup>`;
      picker.innerHTML = `<b>Agregar splitter al diagrama</b>
        <label>Modelo AC o AF</label>
        <select data-splitter-type>${opciones(af, 'SPLITTER AF · PRIMARIO')}${opciones(ac, 'SPLITTER AC · CLIENTES')}</select>
        <div class="pop-paper-picker-actions"><button type="button" data-splitter-cancel>Cancelar</button><button type="button" class="is-dark" data-splitter-add>Añadir</button></div>`;
      picker.querySelector('[data-splitter-cancel]').onclick = () => picker.remove();
      picker.querySelector('[data-splitter-add]').onclick = async () => {
        const tipoId = Number(picker.querySelector('[data-splitter-type]').value);
        if (!tipoId) return;
        try {
          const response = await fetch(apiUrl(`/api/elementos/${current.id}/dispositivos`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tipo: 'splitter', tipo_id: tipoId }),
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.detail || 'No se pudo agregar el splitter.');
          picker.remove();
          await cargarNodo();
          mostrarAviso('Splitter agregado y guardado en la base de datos.', 'success');
        } catch (error) {
          mostrarAviso(error.message, 'error');
        }
      };
    }).catch(error => mostrarAviso(error.message || 'No se pudo cargar el catálogo de splitters.', 'error'));
  }

  function esTipoAC(tipo) {
    const props = tipo && tipo.propiedades || {};
    return String(props.clase || '').toUpperCase() === 'AC' || props.cliente === true;
  }

  async function actualizarCable(cableId, payload) {
    const response = await fetch(apiUrl(`/api/elementos/${cableId}`), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || 'No se pudo anclar el cable real.');
    return data;
  }

  async function dividirCable(cableId, item, lado) {
    const modo = window.confirm('El cable pasa por este nodo. ¿Desea sangrarlo en lugar de cortarlo?') ? 'sangrado' : 'corte';
    const response = await fetch(apiUrl(`/api/elementos/${current.id}/cables/${cableId}/dividir`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modo, fibras: modo === 'sangrado' ? (item.fibras || []).map(fiber => fiber.id) : [], lado }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || 'No se pudo incorporar el cable real.');
    return data;
  }

  function mostrarSelectorCable(lado) {
    const candidatos = (nodeData && nodeData.cables_divisibles || []).filter(item => item && item.accion);
    const selector = document.createElement('div');
    selector.className = 'pop-paper-splitter-picker pop-paper-cable-picker';
    selector.innerHTML = `<b>Agregar cable de ${lado.toUpperCase()}</b><label>Seleccione un cable real existente</label>
      <select data-cable-id>${candidatos.map(item => `<option value="${item.cable_id}">${esc(item.nombre || `Cable #${item.cable_id}`)}</option>`).join('') || '<option disabled>(sin cables disponibles)</option>'}</select>
      <div class="pop-paper-picker-actions"><button type="button" data-cable-cancel>Cancelar</button><button type="button" class="is-dark" data-cable-add>Añadir</button></div>`;
    modal.querySelector('.pop-paper-shell').appendChild(selector);
    selector.querySelector('[data-cable-cancel]').onclick = () => selector.remove();
    selector.querySelector('[data-cable-add]').onclick = async () => {
      const id = Number(selector.querySelector('[data-cable-id]').value);
      const item = candidatos.find(candidate => Number(candidate.cable_id) === id);
      if (!item) return;
      selector.remove();
      try {
        if (item.accion === 'asignar_extremo') {
          const extremo = String(item.extremo || '').toUpperCase();
          const props = {};
          props[`lado_${extremo}`] = lado;
          await actualizarCable(id, extremo === 'A'
            ? { extremo_A_id: current.id, propiedades_instancia: props }
            : { extremo_B_id: current.id, propiedades_instancia: props });
        } else await dividirCable(id, item, lado);
        await cargarNodo();
        mostrarAviso(`Cable real agregado como ${lado}.`, 'success');
      } catch (error) { mostrarAviso(error.message, 'error'); }
    };
  }

  function mostrarSelectorEquipo() {
    const catalogos = ['olt', 'odf', 'switches', 'splitter'];
    const selector = document.createElement('div');
    selector.className = 'pop-paper-splitter-picker pop-paper-equipment-picker';
    const opciones = catalogos.flatMap(categoria => (catalogTypes[categoria] || []).map(tipo =>
      `<option value="${tipo.id}" data-categoria="${categoria}">${esc(tipo.nombre_id || tipo.nombre || categoria.toUpperCase())}</option>`)).join('');
    selector.innerHTML = `<b>Agregar equipo al POP</b><label>Tipo de objeto</label>
      <select data-equipment-type>${opciones || '<option disabled>(cree primero tipos OLT, ODF o Switches)</option>'}</select>
      <div class="pop-paper-picker-actions"><button type="button" data-equipment-cancel>Cancelar</button><button type="button" class="is-dark" data-equipment-add>Añadir</button></div>`;
    modal.querySelector('.pop-paper-shell').appendChild(selector);
    selector.querySelector('[data-equipment-cancel]').onclick = () => selector.remove();
    selector.querySelector('[data-equipment-add]').onclick = async () => {
      const option = selector.querySelector('[data-equipment-type] option:checked');
      if (!option || option.disabled) return;
      try {
        const response = await fetch(apiUrl(`/api/elementos/${current.id}/dispositivos`), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tipo: option.dataset.categoria === 'switches' ? 'switch' : option.dataset.categoria,
            tipo_id: Number(option.value),
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail || 'No se pudo agregar el equipo.');
        selector.remove(); await cargarNodo(); mostrarAviso('Equipo agregado a la matriz y al rack.', 'success');
      } catch (error) { mostrarAviso(error.message, 'error'); }
    };
  }

  function divisionTipo(tipo) {
    const props = tipo && tipo.propiedades || {};
    return props.relacion_division || props.division || (props.entradas && props.salidas ? `${props.entradas}x${props.salidas}` : '');
  }

  function mostrarAviso(message, type) {
    if (window.FTTHTipos && window.FTTHTipos.showToast) window.FTTHTipos.showToast(message, type || 'info');
  }

  async function cargarNodo() {
    const [response, tipos, olt, odf, switches] = await Promise.all([
      fetch(apiUrl(`/api/elementos/${current.id}/nodo`), { cache: 'no-store' }),
      window.FTTHTipos && window.FTTHTipos.getTipos
        ? window.FTTHTipos.getTipos('splitter')
        : Promise.resolve([]),
      window.FTTHTipos && window.FTTHTipos.getTipos ? window.FTTHTipos.getTipos('olt') : Promise.resolve([]),
      window.FTTHTipos && window.FTTHTipos.getTipos ? window.FTTHTipos.getTipos('odf') : Promise.resolve([]),
      window.FTTHTipos && window.FTTHTipos.getTipos ? window.FTTHTipos.getTipos('switches') : Promise.resolve([]),
    ]);
    if (!response.ok) throw new Error('No se pudo cargar el diagrama del nodo.');
    nodeData = await response.json();
    adoptarLienzoServidor(nodeData);
    splitterTypes = Array.isArray(tipos) ? tipos : [];
    catalogTypes = {
      olt: Array.isArray(olt) ? olt : [],
      odf: Array.isArray(odf) ? odf : [],
      switches: Array.isArray(switches) ? switches : [],
      splitter: Array.isArray(tipos) ? tipos : [],
    };
    render();
    setTimeout(centrarLienzo, 120);
  }

  function setZoom(value) {
    zoom = Math.min(2.5, Math.max(0.25, value));
    applyZoom();
    dibujarConexiones();
    guardarEstadoCaja();
  }

  function dibujarConexiones() {
    const world = modal && modal.querySelector('#pop-paper-world');
    const svg = world && world.querySelector('.pop-paper-connections');
    if (!world || !svg) return;
    svg.innerHTML = '';
    const worldRect = world.getBoundingClientRect();
    const scale = zoom || 1;
    const punto = element => {
      const rect = element.getBoundingClientRect();
      return {
        x: (rect.left - worldRect.left + rect.width / 2) / scale,
        y: (rect.top - worldRect.top + rect.height / 2) / scale,
      };
    };
// ---------- LÓGICA DE LÍNEAS ORTOGONALES Y WAYPOINTS (Cajas y Mangas) ----------
    if (!svg.__routes) svg.__routes = {};
    const routesMap = svg.__routes;

    /* Une a→b con tramos a 90°. `oa`/`ob` = orientación con la que hay que salir
       de a / entrar en b ('h' horizontal · 'v' vertical). */
    const tramoOrtogonal = (a, oa, b, ob) => {
      const sale = oa || 'h', entra = ob || 'h';
      if (Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) return [{ x: b.x, y: b.y }];
      if (sale === 'h' && entra === 'v') return [{ x: b.x, y: a.y }, { x: b.x, y: b.y }];
      if (sale === 'v' && entra === 'h') return [{ x: a.x, y: b.y }, { x: b.x, y: b.y }];
      if (sale === 'h') {
        const mx = (a.x + b.x) / 2;
        return [{ x: mx, y: a.y }, { x: mx, y: b.y }, { x: b.x, y: b.y }];
      }
      const my = (a.y + b.y) / 2;
      return [{ x: a.x, y: my }, { x: b.x, y: my }, { x: b.x, y: b.y }];
    };

    /* Deja el trazo limpio: quita puntos repetidos, colineales y los «picos» de ida
       y vuelta que dejan las anclas cuando la geometría cambia. No altera la forma. */
    const limpiarTrazado = (pts, iv) => {
      const salida = [{ x: pts[0].x, y: pts[0].y }];
      const ivSalida = iv ? [] : null;
      for (let k = 1; k < pts.length; k++) {
        salida.push({ x: pts[k].x, y: pts[k].y });
        if (ivSalida) ivSalida.push(iv[k - 1]);
        while (salida.length >= 3) {
          const c = salida[salida.length - 1], b = salida[salida.length - 2], a = salida[salida.length - 3];
          const mismaRecta = (Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5)
                          || (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5);
          if (!mismaRecta) break;
          salida.splice(salida.length - 2, 1);
          if (ivSalida) ivSalida.splice(ivSalida.length - 2, 1);
        }
      }
      return iv ? { pts: salida, iv: ivSalida } : salida;
    };

    /* Arma la polilínea respetando la orientación de cada punto: el trazo pasa por
       donde estaba la línea y nunca «cae» en vertical sobre un aparato. `iv` dice,
       para cada tramo de `pts`, delante de qué punto interior se inserta uno nuevo. */
    const expandCajaRoute = (p1, interior, p2) => {
      const A = [{ x: p1.x, y: p1.y, o: 'h' }, ...interior, { x: p2.x, y: p2.y, o: 'h' }];
      const pts = [{ x: A[0].x, y: A[0].y }], iv = [];
      for (let k = 0; k < A.length - 1; k++) {
        const a = pts[pts.length - 1];
        const b = A[k + 1];
        tramoOrtogonal(a, A[k].o, b, b.o).forEach(punto => {
          pts.push({ x: punto.x, y: punto.y });
          iv.push(k);
        });
      }
      return limpiarTrazado(pts, iv);
    };

    /* Convierte cada codo del trazo en un punto interno (los del usuario se
       conservan). Así cualquier codo se puede agarrar sin descuadrar la forma. */
    const materializarCodos = (key) => {
      const r = routesMap[key];
      if (!r || !r.pts || r.pts.length < 3) return;
      const lista = connectionWaypoints[key] || [];
      const nueva = [];
      r.pts.slice(1, -1).forEach((p, i) => {
        const previo = lista.find(w => Math.abs(w.x - p.x) < 1 && Math.abs(w.y - p.y) < 1);
        nueva.push(previo ? { ...previo }
          : { x: p.x, y: p.y, o: Math.abs(p.y - r.pts[i + 2].y) < 0.5 ? 'h' : 'v', auto: true });
      });
      if (nueva.length) connectionWaypoints[key] = nueva;
    };

    const addCajaWaypointAt = (key, wx, wy) => {
      const r = routesMap[key];
      if (!r) return -1;
      materializarCodos(key);
      const pts = r.pts;
      let best = -1, bd = 1e9, bp = null;
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s], b = pts[s + 1], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
        if (L2 < 0.25) continue;
        const tt = Math.max(0, Math.min(1, ((wx - a.x) * dx + (wy - a.y) * dy) / L2));
        const px = a.x + tt * dx, py = a.y + tt * dy, d = Math.hypot(wx - px, wy - py);
        if (d < bd) { bd = d; best = s; bp = { x: px, y: py }; }
      }
      if (best < 0) return -1;
      const a = pts[best], b = pts[best + 1], o = Math.abs(a.y - b.y) < 0.5 ? 'h' : 'v';
      const clamp = (v, p, q) => Math.max(Math.min(p, q), Math.min(Math.max(p, q), v));
      const W = o === 'h'
        ? { x: clamp(Math.round(bp.x), Math.min(a.x, b.x), Math.max(a.x, b.x)), y: a.y, o }
        : { x: a.x, y: clamp(Math.round(bp.y), Math.min(a.y, b.y), Math.max(a.y, b.y)), o };
      let interior = connectionWaypoints[key];
      if (!interior || !interior.length) {
        // Los codos que ya tenía la línea se congelan como anclas invisibles: añadir
        // un punto de control NO cambia la forma del trazo.
        interior = pts.slice(1, -1).map((p, k) => {
          const n = pts[k + 2];
          return { x: p.x, y: p.y, o: Math.abs(p.y - n.y) < 0.5 ? 'h' : 'v', auto: true };
        });
        connectionWaypoints[key] = interior;
      }
      /* Si el clic cayó ENCIMA de un codo existente, se agarra ESE codo (y pasa a ser
         un punto del usuario): el codo se mueve y no se duplica nada. */
      const TOL = 10;
      let cerca = -1, distancia = TOL;
      interior.forEach((w, i) => {
        const d = Math.hypot(w.x - wx, w.y - wy);
        if (d <= distancia) { distancia = d; cerca = i; }
      });
      if (cerca >= 0) {
        if (interior[cerca].auto) interior[cerca] = { ...interior[cerca], auto: false };
        return cerca;
      }
      const indice = r.iv[best];
      interior.splice(indice, 0, W);
      return indice;
    };

    const crearLinea = (a, b, activa, key) => {
      if (!a || !b) return;
      const p1 = punto(a);
      const p2 = punto(b);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

      const wps = connectionWaypoints[key];
      let chain;
      if (wps && wps.length) {
        const r = expandCajaRoute(p1, wps, p2);
        routesMap[key] = r;
        chain = r.pts;
      } else {
        const mx = Math.round((p1.x + p2.x) / 2);
        chain = [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2];
        routesMap[key] = { pts: chain, iv: chain.slice(1).map((_, s) => s) };
      }

      let d = `M${chain[0].x},${chain[0].y}`;
      for (let i = 1; i < chain.length; i++) {
        d += ` L${chain[i].x},${chain[i].y}`;
      }
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('data-conn-key', key);
      if (activa) path.classList.add('is-lit');

      // Franja invisible: hace fácil agarrar la línea con el botón izquierdo.
      const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hit.setAttribute('d', d);
      hit.setAttribute('fill', 'none');
      hit.setAttribute('class', 'conn-hit');
      hit.setAttribute('data-conn-key', key);
      svg.appendChild(hit);

      svg.appendChild(path);

      // Los puntos de control son INTERNOS: no se dibujan. La línea se agarra
      // directamente con el botón izquierdo y se le da forma arrastrando.
    };

    if (!svg.__listenersAttached) {
      svg.__listenersAttached = true;
      svg.addEventListener('contextmenu', e => {
        const handleWrap = e.target.closest('.conn-handle-wrap');
        if (handleWrap) {
          e.preventDefault(); e.stopPropagation();
          const k = handleWrap.dataset.key;
          const idx = Number(handleWrap.dataset.idx);
          if (connectionWaypoints[k]) {
            connectionWaypoints[k].splice(idx, 1);
            // Si solo quedan anclas invisibles, la línea vuelve al trazo automático.
            if (!connectionWaypoints[k].some(w => !w.auto)) delete connectionWaypoints[k];
            guardarEstadoCaja();
            dibujarConexiones();
            mostrarAviso('Punto de control eliminado.', 'info');
          }
          return;
        }

        const pathEl = e.target.closest('path[data-conn-key]');
        if (pathEl) {
          // Sin puntos visibles, el clic derecho devuelve la línea al trazo automático.
          e.preventDefault(); e.stopPropagation();
          const k = pathEl.getAttribute('data-conn-key');
          if (connectionWaypoints[k]) {
            delete connectionWaypoints[k];
            guardarEstadoCaja();
            dibujarConexiones();
            mostrarAviso('Forma de la línea restablecida (trazo automático).', 'info');
          }
        }
      });

      let wpDrag = null;
      let puntoPendiente = null;   // clic izquierdo sobre la línea, aún sin arrastrar
      svg.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        const handleWrap = e.target.closest('.conn-handle-wrap');
        if (handleWrap) {
          e.preventDefault(); e.stopPropagation();
          const k = handleWrap.dataset.key;
          const idx = Number(handleWrap.dataset.idx);
          const wp = connectionWaypoints[k] && connectionWaypoints[k][idx];
          if (wp) {
            if (wp.auto) connectionWaypoints[k][idx] = { ...wp, auto: false };  // al moverlo pasa a ser tuyo
            wpDrag = { key: k, idx, sx: e.clientX, sy: e.clientY, ox: wp.x, oy: wp.y };
          }
          return;
        }
        /* ── Agarrar la línea con el botón IZQUIERDO ─────────────────────────
           Se guarda el punto de la pulsación; cuando el puntero se mueve, la
           línea «viene» con el ratón desde ahí y toma la forma que se le dé. */
        const pathEl = e.target.closest('path[data-conn-key]');
        if (pathEl) {
          e.preventDefault(); e.stopPropagation();
          const k = pathEl.getAttribute('data-conn-key');
          const wRect = world.getBoundingClientRect();
          const sc = zoom || 1;
          puntoPendiente = {
            key: k, sx: e.clientX, sy: e.clientY,
            wx: (e.clientX - wRect.left) / sc,
            wy: (e.clientY - wRect.top) / sc,
          };
        }
      });

      document.addEventListener('mousemove', e => {
        if (!svg.isConnected) return;          // trazo de un render viejo: no hacer nada
        if (puntoPendiente && !wpDrag) {
          if (Math.hypot(e.clientX - puntoPendiente.sx, e.clientY - puntoPendiente.sy) >= 3) {
            const pendiente = puntoPendiente;
            puntoPendiente = null;
            const idx = addCajaWaypointAt(pendiente.key, pendiente.wx, pendiente.wy);
            if (idx >= 0) {
              const wp = connectionWaypoints[pendiente.key][idx];
              activeLineKey = pendiente.key;
              wpDrag = { key: pendiente.key, idx, sx: pendiente.sx, sy: pendiente.sy,
                         ox: wp.x, oy: wp.y };
              dibujarConexiones();
            }
          }
        }
        if (wpDrag) {
          const wps = connectionWaypoints[wpDrag.key];
          const r = routesMap[wpDrag.key];
          if (wps && wps[wpDrag.idx] && r) {
            const sc = zoom || 1;
            let nx = wpDrag.ox + (e.clientX - wpDrag.sx) / sc;
            let ny = wpDrag.oy + (e.clientY - wpDrag.sy) / sc;
            const P = wpDrag.idx > 0 ? wps[wpDrag.idx - 1] : r.pts[0];
            const N = wpDrag.idx < wps.length - 1 ? wps[wpDrag.idx + 1] : r.pts[r.pts.length - 1];
            const S = 10;   // se pega a los vecinos para dejar el tramo recto y a plomo
            let sx = false, sy = false;
            [P, N].forEach(q => {
              if (!sx && Math.abs(nx - q.x) < S) { nx = q.x; sx = true; }
              if (!sy && Math.abs(ny - q.y) < S) { ny = q.y; sy = true; }
            });
            wps[wpDrag.idx] = { ...wps[wpDrag.idx], x: Math.round(nx), y: Math.round(ny) };
            dibujarConexiones();
          }
          return;
        }

        // Hover effect: show points of hovered line
        const pathEl = e.target.closest('path[data-conn-key]');
        const k = pathEl ? pathEl.getAttribute('data-conn-key') : null;
        if (k && activeLineKey !== k) {
          activeLineKey = k;
          dibujarConexiones();
        }
      });

      document.addEventListener('mouseup', () => {
        if (!svg.isConnected) return;
        puntoPendiente = null;                 // clic sin arrastre: la línea no se toca
        if (wpDrag) {
          const clave = wpDrag.key;
          wpDrag = null;
          dibujarConexiones();                 // trazo definitivo
          materializarCodos(clave);            // sus codos quedan agarrables
          guardarEstadoCaja();
          dibujarConexiones();
        }
      });

      // Clic fuera para ocultar los puntos
      document.addEventListener('click', e => {
        if (!svg.isConnected) return;
        if (!e.target.closest('path[data-conn-key], .conn-handle-wrap')) {
          if (activeLineKey !== null) {
            activeLineKey = null;
            dibujarConexiones();
          }
        }
      });
    }
    // -------------------------------------------
    (nodeData && nodeData.empalmes || []).forEach(empalme => {
      const fibra = world.querySelector(`[data-port-type="cable"][data-fibra-id="${empalme.fibra_a_id}"]`);
      const puerto = empalme.puerto_id
        ? world.querySelector(`[data-port-type="device"][data-port-id="${empalme.puerto_id}"]`)
        : world.querySelector(`[data-port-type="cable"][data-fibra-id="${empalme.fibra_b_id}"]`);
      const connKey = `emp_${empalme.id || (empalme.fibra_a_id + '_' + (empalme.puerto_id || empalme.fibra_b_id))}`;
      crearLinea(fibra, puerto, lampOn, connKey);
    });
    const label = modal && modal.querySelector('[data-zoom-label]');
    if (label) label.textContent = `${Math.round(zoom * 100)}%`;
  }

  function centrarLienzo() {
    const world = modal && modal.querySelector('#pop-paper-world');
    if (!world || !world.parentElement) return;
    const scrollContainer = world.parentElement;
    const saved = current && current.id ? cargarEstadoCaja(current.id) : null;
    if (saved && saved.scroll && (saved.scroll.l || saved.scroll.t)) {
      scrollContainer.scrollLeft = saved.scroll.l || 0;
      scrollContainer.scrollTop = saved.scroll.t || 0;
      return;
    }
    
    // Si no hay posiciones guardadas por el usuario, reubicamos los elementos en el centro
    const items = Array.from(world.querySelectorAll('.pop-paper-cable, .pop-paper-device'));
    if (!items.length) return;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    items.forEach(el => {
      const x = parseFloat(el.style.left) || 0;
      const y = parseFloat(el.style.top) || 0;
      const w = el.offsetWidth || 260;
      const h = el.offsetHeight || 200;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + w > maxX) maxX = x + w;
      if (y + h > maxY) maxY = y + h;
    });

    const contentCenterX = (minX + maxX) / 2;
    const contentCenterY = (minY + maxY) / 2;
    const viewW = scrollContainer.clientWidth || 1000;
    const viewH = scrollContainer.clientHeight || 700;

    scrollContainer.scrollLeft = Math.max(0, (contentCenterX * zoom) - (viewW / 2));
    scrollContainer.scrollTop = Math.max(0, (contentCenterY * zoom) - (viewH / 2));
  }

  function applyZoom() {
    const world = modal && modal.querySelector('#pop-paper-world');
    if (world) world.style.transform = `scale(${zoom})`;
  }

  function toggleBufferUI(headerEl) {
    const block = headerEl.closest('.pop-paper-buffer-block');
    if (!block) return;
    const cableId = block.dataset.cableId;
    const bNum = block.dataset.buffer;
    const bKey = `${cableId}-${bNum}`;
    const rows = block.querySelector('.pop-paper-buffer-rows');
    const arrow = block.querySelector('.buffer-arrow');
    if (!closedBuffers.has(bKey)) {
      closedBuffers.add(bKey);
      headerEl.classList.add('collapsed');
      if (rows) rows.style.display = 'none';
      if (arrow) arrow.textContent = '▶';
      headerEl.style.borderBottom = 'none';
    } else {
      closedBuffers.delete(bKey);
      headerEl.classList.remove('collapsed');
      if (rows) rows.style.display = '';
      if (arrow) arrow.textContent = '▼';
      headerEl.style.borderBottom = '1px solid #e2e8f0';
    }
    guardarEstadoCaja();
    dibujarConexiones();
  }

  function abrir(id, opciones = {}) {
    // Fase 1.4: con el interruptor apagado no se abre ningún diagrama.
    if (window.FTTH_FLAGS && window.FTTH_FLAGS.pop_v25_enabled === false) return;
    const esArmario = String(opciones.categoria || '').toLowerCase() === 'armario';
    current = { id, ...opciones };
    const saved = cargarEstadoCaja(id);
    nodeData = null;
    activeTab = (saved && saved.activeTab) ? saved.activeTab : 'rack';
    zoom = (saved && saved.zoom) ? saved.zoom : 1;
    torchDirection = null;
    cablePositions = (saved && saved.cablePositions) ? saved.cablePositions : {};
    devicePositions = (saved && saved.devicePositions) ? saved.devicePositions : {};
    closedBuffers = new Set((saved && saved.closedBuffers) ? saved.closedBuffers : []);
    connectionWaypoints = (saved && saved.connectionWaypoints) ? saved.connectionWaypoints : {};
    depurarPuntos();
    activeLineKey = null;
    connectionSelection = null;
    ensureModal().classList.remove('hidden');
    render();
    cargarNodo().catch(error => mostrarAviso(error.message, 'error'));
  }

  function cerrar() {
    if (modal) modal.classList.add('hidden');
    dragging = null;
  }

  return { abrir, cerrar, toggleBufferUI };
})();

window.FTTHPopPapel = FTTHPopPapel;
