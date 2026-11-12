/**
 * vista-matriz.js — Matriz del POP (Fase 4 y Paridad Estética v25).
 * Réplica fiel de la vista de matriz de pop_gestor_v25.html:
 * Acordeones por equipo con cabeceras de color, badges por tipo,
 * puertos organizados por caras (Frontal/Posterior o IN/OUT),
 * buscador reactivo, filtros Con enlaces/Sin enlaces, y badges de estado.
 * Soporta efectos de trazabilidad óptica y resplandor ámbar (tlit / is-lit).
 */

const TYPE_COLOR = {
  OLT: '#1e40af',
  ODF: '#0f766e',
  SPLITTER: '#b45309',
  SWITCH: '#4338ca',
  CABLE: '#475569',
  MANGA: '#7c3aed',
  CAJA: '#0284c7',
};

const ABIERTOS = new Set();
let filtroBusqueda = '';
let filtroEstado = 'all'; // 'all' | 'connected' | 'free'

function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

export function renderMatriz(host, diagrama, opciones = {}) {
  const { alEditar, alEliminar, alMover, alNuevo, alDesconectar, luzGlobal, rutaActiva } = opciones;
  const contenedor = diagrama.contenedor || {};
  const dispositivos = diagrama.dispositivos || [];
  const puertos = diagrama.puertos || [];
  const conexiones = diagrama.conexiones || [];
  const cables = diagrama.cables || [];
  const relacionados = diagrama.relacionados || [];

  // Al cargar por primera vez, abrimos todos los equipos
  if (ABIERTOS.size === 0 && dispositivos.length > 0) {
    dispositivos.forEach((d) => ABIERTOS.add(d.id));
  }

  // Fibras y puertos iluminados en vivo
  const litFibers = new Set();
  const litPorts = new Set();
  if (rutaActiva && rutaActiva.cadena && Array.isArray(rutaActiva.cadena.puntos)) {
    rutaActiva.cadena.puntos.forEach((pt) => {
      if (pt.tipo === 'HILO') litFibers.add(Number(pt.id));
      if (pt.tipo === 'PUERTO') litPorts.add(Number(pt.id));
    });
  }
  if (luzGlobal) {
    (luzGlobal.litFibers || []).forEach((id) => litFibers.add(Number(id)));
    (luzGlobal.litPorts || []).forEach((id) => litPorts.add(Number(id)));
  }

  // Mapeos rápidos para nombres limpios (NUNCA null)
  const equipoPorId = new Map(dispositivos.map((d) => [d.id, d]));
  const puertoPorId = new Map(puertos.map((p) => [p.id, p]));

  const fibraMap = new Map();
  cables.forEach((cable) => {
    (cable.hilos && cable.hilos.items ? cable.hilos.items : []).forEach((hilo) => {
      fibraMap.set(Number(hilo.fibra_id), { cable, hilo });
    });
  });

  const nombreEquipo = (id) => {
    const eq = equipoPorId.get(Number(id));
    return eq ? (eq.nombre || eq.tipo.toUpperCase()) : `Equipo #${id}`;
  };

  const nombrePuerto = (id) => {
    const p = puertoPorId.get(Number(id));
    if (!p) return `Puerto #${id}`;
    const eqNom = nombreEquipo(p.dispositivo_id);
    const etiqueta = p.etiqueta || (p.numero ? `P${p.numero}` : `#${p.id}`);
    return `${eqNom} · ${etiqueta}`;
  };

  const etiquetaContenedor = (id) => {
    if (!id) return '—';
    if (Number(id) === Number(contenedor.id)) return String(contenedor.categoria || 'POP').toUpperCase();
    const otro = relacionados.find((r) => Number(r.id) === Number(id));
    return otro ? `${otro.nombre}${otro.numero ? ` ${otro.numero}` : ''}` : `#${id}`;
  };

  // Mapear cada conexión a los puertos de los equipos
  const conexionesPorPuerto = new Map();
  const fusiones = [];

  conexiones.forEach((c) => {
    if (c.puerto_id) {
      conexionesPorPuerto.set(Number(c.puerto_id), c);
    }
    if (c.puerto_origen_id) {
      conexionesPorPuerto.set(Number(c.puerto_origen_id), c);
    } else if (c.fibra_a_id && Number(c.fibra_a_id) < 0) {
      const pOrigenId = -Number(c.fibra_a_id);
      conexionesPorPuerto.set(pOrigenId, c);
    }
    // Fusiones hilo <-> hilo
    if (c.fibra_a_id && c.fibra_b_id && Number(c.fibra_a_id) > 0 && !c.puerto_id) {
      fusiones.push(c);
    }
  });

  function destinoDePuerto(p, conn) {
    if (!conn) return null;
    const pId = Number(p.id);
    // Si el puerto actual es el destino (puerto_id)
    if (Number(conn.puerto_id) === pId) {
      if (conn.puerto_origen_id) return nombrePuerto(conn.puerto_origen_id);
      if (conn.fibra_a_id && Number(conn.fibra_a_id) < 0) {
        return nombrePuerto(-Number(conn.fibra_a_id));
      }
      const fInfo = fibraMap.get(Number(conn.fibra_a_id));
      if (fInfo) {
        const otroCont = Number(fInfo.cable.extremo_a_id) === Number(contenedor.id)
          ? fInfo.cable.extremo_b_id : fInfo.cable.extremo_a_id;
        const contNom = etiquetaContenedor(otroCont);
        return `${fInfo.cable.nombre} · ${fInfo.hilo.nombre || `H${fInfo.hilo.numero || ''}`} (${contNom})`;
      }
      return `Extremo #${conn.fibra_a_id}`;
    }
    // Si el puerto actual es el origen
    const esOrigen = (conn.puerto_origen_id && Number(conn.puerto_origen_id) === pId)
      || (conn.fibra_a_id && Number(conn.fibra_a_id) === -pId);
    if (esOrigen) {
      if (conn.puerto_id) return nombrePuerto(conn.puerto_id);
      const fInfo = fibraMap.get(Number(conn.fibra_b_id));
      if (fInfo) return `${fInfo.cable.nombre} · ${fInfo.hilo.nombre || `H${fInfo.hilo.numero || ''}`}`;
      return `Extremo #${conn.fibra_b_id || '—'}`;
    }
    return 'Enlace conectado';
  }

  // Generación de tarjetas por equipo
  const tarjetasHtml = dispositivos.map((dispositivo) => {
    const eqId = Number(dispositivo.id);
    const tipo = (dispositivo.tipo || 'EQUIPO').toUpperCase();
    const colorTipo = TYPE_COLOR[tipo] || '#475569';

    const puertosEq = puertos.filter((p) => Number(p.dispositivo_id) === eqId);
    const totalPuertos = puertosEq.length;
    let conectados = 0;
    let tieneLuz = false;

    puertosEq.forEach((p) => {
      const pId = Number(p.id);
      const conn = conexionesPorPuerto.get(pId);
      if (conn) conectados++;
      if (litPorts.has(pId)) tieneLuz = true;
      if (conn) {
        const fa = Number(conn.fibra_a_id);
        const fb = Number(conn.fibra_b_id);
        if (fa > 0 && litFibers.has(fa)) tieneLuz = true;
        if (fb > 0 && litFibers.has(fb)) tieneLuz = true;
        if (fa < 0 && litPorts.has(-fa)) tieneLuz = true;
        if (conn.puerto_origen_id && litPorts.has(Number(conn.puerto_origen_id))) tieneLuz = true;
      }
    });

    // Si el equipo tiene luz activa, se abre automáticamente para que el técnico lo vea
    if (tieneLuz) ABIERTOS.add(eqId);
    const abierto = ABIERTOS.has(eqId);

    let subtitulo = `${tipo}${dispositivo.division ? ` · ${dispositivo.division}` : ''} · ${dispositivo.estado || 'Implementado'}`;
    if (tipo === 'OLT') {
      subtitulo = `${puertosEq.filter((p) => String(p.etiqueta).startsWith('PON')).length} PON · ${puertosEq.filter((p) => String(p.etiqueta).startsWith('SFP')).length} SFP+`;
    } else if (tipo === 'ODF') {
      subtitulo = `${totalPuertos} puertos · Cara Frontal (A) / Posterior (B)`;
    } else if (tipo === 'SPLITTER') {
      subtitulo = `Splitter 1:${Math.max(1, totalPuertos - 1)} · ${dispositivo.perdida_db != null ? dispositivo.perdida_db : '—'} dB`;
    }

    const renderFilaPuerto = (p) => {
      const pId = Number(p.id);
      const conn = conexionesPorPuerto.get(pId);
      const conectado = !!conn;
      const destino = conectado ? destinoDePuerto(p, conn) : 'Puerto libre';
      const etiqueta = p.etiqueta || (p.numero ? `P${p.numero}` : `#${p.id}`);

      let esIluminado = litPorts.has(pId);
      if (!esIluminado && conn) {
        const fa = Number(conn.fibra_a_id);
        const fb = Number(conn.fibra_b_id);
        if (fa > 0 && litFibers.has(fa)) esIluminado = true;
        if (fb > 0 && litFibers.has(fb)) esIluminado = true;
        if (fa < 0 && litPorts.has(-fa)) esIluminado = true;
        if (conn.puerto_origen_id && litPorts.has(Number(conn.puerto_origen_id))) esIluminado = true;
      }

      return `
        <div class="mx-port ${esIluminado ? 'is-lit tlit is-linked' : (conectado ? 'is-linked' : '')}" data-puerto="${p.id}" data-linked="${conectado}">
          <span class="pt ${esIluminado ? 'linked is-lit' : (conectado ? 'linked' : '')}" title="${esIluminado ? 'Luz Óptica Activa' : (conectado ? 'Conectado' : 'Libre')}"></span>
          <div class="mx-port-text">
            <b>${esc(etiqueta)}</b>
            <small>${conectado ? `Conectado a: ${esc(destino)}` : 'Puerto libre'}</small>
          </div>
          ${conectado ? `<button type="button" class="mx-port-x" data-desconectar="${conn.id}" title="Desconectar enlace">✕</button>` : ''}
          <span class="mx-status ${esIluminado ? 'is-lit' : (conectado ? '' : 'free')}" style="${esIluminado ? 'background:#f59e0b;color:#000;font-weight:800;' : ''}">${esIluminado ? '⚡ ILUMINADO' : (conectado ? 'CONECTADO' : 'LIBRE')}</span>
        </div>`;
    };

    let cuerpoPuertos = '';
    if (tipo === 'ODF') {
      // Dos caras: Cara A (Equipos) y Cara B (Cables)
      const mitad = Math.ceil(puertosEq.length / 2);
      const caraA = puertosEq.slice(0, mitad).map(renderFilaPuerto).join('');
      const caraB = puertosEq.slice(mitad).map(renderFilaPuerto).join('');
      cuerpoPuertos = `
        <div class="mx-device-ports two-faces">
          <div class="mx-face">
            <h4>CARA A · EQUIPOS (JUMPERS)</h4>
            ${caraA || '<div class="mx-port"><div class="mx-port-text"><small>Sin puertos</small></div></div>'}
          </div>
          <div class="mx-face">
            <h4>CARA B · CABLES (EXTERIOR)</h4>
            ${caraB || '<div class="mx-port"><div class="mx-port-text"><small>Sin puertos</small></div></div>'}
          </div>
        </div>`;
    } else {
      cuerpoPuertos = `
        <div class="mx-device-ports">
          ${puertosEq.map(renderFilaPuerto).join('') || '<div class="mx-port"><div class="mx-port-text"><small>Sin puertos configurados</small></div></div>'}
        </div>`;
    }

    return `
      <section class="mx-accordion ${tieneLuz ? 'has-lit' : ''}" id="mx-acc-${eqId}" data-eq="${eqId}" data-linked="${conectados > 0}">
        <div class="mx-accordion-head ${abierto ? 'open' : ''}" data-toggle-eq="${eqId}">
          <span class="mx-acc-type" style="background:${colorTipo}">${esc(tipo)}</span>
          <span class="mx-acc-title">
            <b>${esc(dispositivo.nombre || tipo)}</b>
            <small>${esc(subtitulo)}</small>
            ${tieneLuz ? '<span class="mx-acc-lit" style="background:#f59e0b;color:#000;font-weight:800;padding:2px 6px;border-radius:3px;font-size:10px;margin-left:6px;">⚡ LUZ ACTIVA</span>' : ''}
          </span>
          <span class="mx-acc-count">${conectados}/${totalPuertos} conectados</span>
          <span class="mx-acc-actions" onclick="event.stopPropagation()">
            <button type="button" data-editar="${eqId}" title="Editar equipo">✎</button>
            <button type="button" data-mover="${eqId}" title="Mover equipo">⇄</button>
            <button type="button" data-eliminar="${eqId}" title="Eliminar equipo">✕</button>
          </span>
          <span class="mx-acc-chevron">${abierto ? '−' : '+'}</span>
        </div>
        <div class="mx-accordion-body ${abierto ? '' : 'collapsed'}">
          ${cuerpoPuertos}
        </div>
      </section>`;
  }).join('');

  // Fusiones directas hilo <-> hilo (si existen)
  const fusionesHtml = fusiones.length ? `
    <section class="mx-accordion" id="mx-acc-fusiones">
      <div class="mx-accordion-head open" style="background:#7c3aed">
        <span class="mx-acc-type" style="background:#5b21b6">FUSIÓN</span>
        <span class="mx-acc-title">
          <b>Fusiones de Fibra Óptica</b>
          <small>${fusiones.length} empalmes directos</small>
        </span>
        <span class="mx-acc-count">${fusiones.length} activas</span>
      </div>
      <div class="mx-accordion-body">
        <div class="mx-device-ports">
          ${fusiones.map((f) => {
            const hA = fibraMap.get(Number(f.fibra_a_id));
            const hB = fibraMap.get(Number(f.fibra_b_id));
            const txtA = hA ? `${hA.cable.nombre} · ${hA.hilo.nombre || `H${hA.hilo.numero}`}` : `Hilo #${f.fibra_a_id}`;
            const txtB = hB ? `${hB.cable.nombre} · ${hB.hilo.nombre || `H${hB.hilo.numero}`}` : `Hilo #${f.fibra_b_id}`;
            const fIluminada = litFibers.has(Number(f.fibra_a_id)) || litFibers.has(Number(f.fibra_b_id));
            return `
              <div class="mx-port ${fIluminada ? 'is-lit tlit is-linked' : 'is-linked'}">
                <span class="pt linked" style="background:${fIluminada ? '#f59e0b' : '#a855f7'}"></span>
                <div class="mx-port-text">
                  <b>${esc(txtA)} ➔ ${esc(txtB)}</b>
                  <small>Empalme directo por fusión (0.1 dB)</small>
                </div>
                <button type="button" class="mx-port-x" data-desconectar="${f.id}" title="Desconectar fusión">✕</button>
                <span class="mx-status" style="${fIluminada ? 'background:#f59e0b;color:#000;font-weight:800;' : ''}">${fIluminada ? '⚡ ILUMINADO' : 'FUSIÓN'}</span>
              </div>`;
          }).join('')}
        </div>
      </div>
    </section>` : '';

  host.innerHTML = `
    <div class="pop-matriz-wrapper">
      <div class="matrix-tools">
        <div>
          <b>MATRIZ DE CONEXIONES</b>
          <small>Encuentra equipos rápido, abre paneles y gestiona puertos desde aquí.</small>
        </div>
        <div class="mx-actions">
          <button type="button" class="pop-btn sm pop-btn--oscuro" data-nuevo="1">+ EQUIPO</button>
        </div>
      </div>
      <div class="mx-toolbar">
        <label class="mx-search">
          <span>⌕</span>
          <input type="search" placeholder="Buscar cable, equipo o puerto…" value="${esc(filtroBusqueda)}" data-buscar>
          <button type="button" data-limpiar-busqueda title="Limpiar búsqueda">×</button>
        </label>
        <div class="mx-filter-group">
          <button type="button" class="${filtroEstado === 'all' ? 'active' : ''}" data-filtro="all">Todos</button>
          <button type="button" class="${filtroEstado === 'connected' ? 'active' : ''}" data-filtro="connected">Con enlaces</button>
          <button type="button" class="${filtroEstado === 'free' ? 'active' : ''}" data-filtro="free">Sin enlaces</button>
        </div>
        <div class="mx-bulk-actions">
          <button type="button" class="pop-btn sm" data-expandir-todos>Abrir todos</button>
          <button type="button" class="pop-btn sm" data-colapsar-todos>Cerrar todos</button>
        </div>
      </div>
      <main class="mx-workarea">
        <div class="mx-panels">
          ${tarjetasHtml || '<div class="pop-panel-vacio">No hay equipos en este gabinete. Pulsa <b>+ EQUIPO</b> para añadir uno.</div>'}
          ${fusionesHtml}
        </div>
      </main>
    </div>`;

  // --- Manejadores de Eventos ---
  host.querySelectorAll('[data-toggle-eq]').forEach((head) => {
    head.addEventListener('click', () => {
      const id = Number(head.dataset.toggleEq);
      if (ABIERTOS.has(id)) ABIERTOS.delete(id); else ABIERTOS.add(id);
      renderMatriz(host, diagrama, opciones);
    });
  });

  host.querySelectorAll('[data-expandir-todos]').forEach((b) => {
    b.addEventListener('click', () => {
      dispositivos.forEach((d) => ABIERTOS.add(d.id));
      renderMatriz(host, diagrama, opciones);
    });
  });

  host.querySelectorAll('[data-colapsar-todos]').forEach((b) => {
    b.addEventListener('click', () => {
      ABIERTOS.clear();
      renderMatriz(host, diagrama, opciones);
    });
  });

  host.querySelectorAll('[data-filtro]').forEach((b) => {
    b.addEventListener('click', () => {
      filtroEstado = b.dataset.filtro;
      aplicarFiltros(host);
    });
  });

  const inputBusqueda = host.querySelector('[data-buscar]');
  if (inputBusqueda) {
    inputBusqueda.addEventListener('input', (e) => {
      filtroBusqueda = e.target.value.toLowerCase().trim();
      aplicarFiltros(host);
    });
  }

  const btnLimpiar = host.querySelector('[data-limpiar-busqueda]');
  if (btnLimpiar) {
    btnLimpiar.addEventListener('click', () => {
      filtroBusqueda = '';
      if (inputBusqueda) inputBusqueda.value = '';
      aplicarFiltros(host);
    });
  }

  host.querySelectorAll('[data-editar]').forEach((b) => {
    b.addEventListener('click', () => alEditar && alEditar(Number(b.dataset.editar)));
  });
  host.querySelectorAll('[data-eliminar]').forEach((b) => {
    b.addEventListener('click', () => alEliminar && alEliminar(Number(b.dataset.eliminar)));
  });
  host.querySelectorAll('[data-mover]').forEach((b) => {
    b.addEventListener('click', () => alMover && alMover(Number(b.dataset.mover)));
  });
  host.querySelectorAll('[data-desconectar]').forEach((b) => {
    b.addEventListener('click', () => alDesconectar && alDesconectar(Number(b.dataset.desconectar)));
  });
  host.querySelectorAll('[data-nuevo]').forEach((b) => {
    b.addEventListener('click', () => alNuevo && alNuevo());
  });

  aplicarFiltros(host);
}

function aplicarFiltros(host) {
  const q = filtroBusqueda;
  host.querySelectorAll('.mx-filter-group button').forEach((b) => {
    b.classList.toggle('active', b.dataset.filtro === filtroEstado);
  });

  host.querySelectorAll('.mx-accordion').forEach((acc) => {
    const texto = acc.textContent.toLowerCase();
    const coincideTexto = !q || texto.includes(q);
    const estaConectado = acc.dataset.linked === 'true';

    const coincideEstado = filtroEstado === 'all'
      || (filtroEstado === 'connected' && estaConectado)
      || (filtroEstado === 'free' && !estaConectado);

    acc.style.display = coincideTexto && coincideEstado ? '' : 'none';
  });
}
