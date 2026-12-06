/**
 * ftth-splitter-inspector.js
 * Panel flotante de propiedades e inspección técnica de Splitters (Fiel al modelo de Caja NAP 41).
 * Funciona de manera idéntica e interoperable en Diagrama de Cajas (NAP) y Armarios / POPs.
 */
const FTTHSplitterInspector = (() => {

  let _deviceId = null;
  let _elemId = null;
  let _nodeData = null;
  let _device = null;
  let _puertosSplitter = [];
  let _catalogoSplitterTags = [];
  let _selectedSplitterTags = [];
  let _onUpdatedCallback = null;

  function apiUrl(path) {
    if (window.apiUrl && typeof window.apiUrl === 'function') return window.apiUrl(path);
    return `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`;
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function mostrarAviso(msg, tipo = 'info') {
    if (typeof window.mostrarAviso === 'function') {
      window.mostrarAviso(msg, tipo);
    } else if (window.parent && typeof window.parent.mostrarAviso === 'function') {
      window.parent.mostrarAviso(msg, tipo);
    } else {
      console.log(`[${tipo.toUpperCase()}] ${msg}`);
    }
  }

  async function _cargarCatalogoEtiquetas() {
    try {
      const pid = window.currentProjectId || (window.parent && window.parent.currentProjectId) || 1;
      const tRes = await fetch(apiUrl(`/api/etiquetas?grupo=splitters&proyecto_id=${pid}`));
      if (tRes.ok) _catalogoSplitterTags = await tRes.json();
    } catch (e) {
      console.warn('[FTTHSplitterInspector] Error cargando etiquetas de splitter:', e);
    }
  }

  function formatearFecha(f) {
    if (!f) return '—';
    try {
      const d = new Date(f);
      if (isNaN(d.getTime())) return String(f);
      const pad = n => String(n).padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    } catch (_) { return String(f); }
  }

  /**
   * Abre el Inspector de Splitter
   * @param {number|string} deviceId ID del dispositivo splitter
   * @param {Object} [opts] Opciones: { elemId, nodeData, onUpdated }
   */
  async function abrir(deviceId, opts = {}) {
    if (typeof window !== 'undefined' && window.ShadcnIslands && typeof window.ShadcnIslands.openSplitterInspector === 'function') {
      return window.ShadcnIslands.openSplitterInspector(deviceId, opts);
    }
    if (typeof window !== 'undefined' && window.parent && window.parent.ShadcnIslands && typeof window.parent.ShadcnIslands.openSplitterInspector === 'function') {
      return window.parent.ShadcnIslands.openSplitterInspector(deviceId, opts);
    }
    _deviceId = Number(deviceId);
    _elemId = opts.elemId || window.currentArmarioId || (window.FTTHDiagrama && typeof window.FTTHDiagrama.boxId === 'function' ? window.FTTHDiagrama.boxId() : null);
    _onUpdatedCallback = opts.onUpdated || null;

    // Obtener nodeData provisto o cargarlo desde el backend
    _nodeData = opts.nodeData || null;
    if (!_nodeData && _elemId) {
      try {
        const resp = await fetch(apiUrl(`/api/elementos/${_elemId}/nodo`));
        if (resp.ok) {
          _nodeData = await resp.json();
        }
      } catch (err) {
        console.warn('[FTTHSplitterInspector] No se pudo cargar nodo desde API:', err);
      }
    }

    // Si aún no hay _nodeData, buscar en contextos globales
    if (!_nodeData) {
      if (window.nodeData && window.nodeData.dispositivos) {
        _nodeData = window.nodeData;
      } else if (window.parent && window.parent.nodeData && window.parent.nodeData.dispositivos) {
        _nodeData = window.parent.nodeData;
      }
    }

    // Buscar el dispositivo en _nodeData
    if (_nodeData && Array.isArray(_nodeData.dispositivos)) {
      _device = _nodeData.dispositivos.find(item => Number(item.id) === _deviceId);
    }

    // Si no está en nodeData, intentar buscar en eqById (del motor de armario)
    if (!_device && typeof window.eqById === 'function') {
      const eq = window.eqById(_deviceId);
      if (eq) {
        _device = {
          id: eq.id,
          serie: eq.nombre,
          tipo_id: eq.tipo_id || null,
          tipo_nombre: eq.tipo_nombre || (eq.ratio ? `Splitter 1:${eq.ratio}` : 'Splitter'),
          clase: eq.clase || 'AF',
          division: eq.ratio ? `1:${eq.ratio}` : (eq.division || '1x16'),
          propiedades: { ...(eq.propiedades || {}), clase: eq.clase, ratio: eq.ratio, loss: eq.loss },
          cliente: eq.clase === 'AC',
          implantado: true,
          etiquetas: Array.isArray(eq.tags) ? [...eq.tags] : [],
          observaciones: eq.nota || ''
        };
      }
    }

    if (!_device) {
      console.error(`[FTTHSplitterInspector] Dispositivo #${deviceId} no encontrado.`);
      return;
    }

    // Detectar catálogo de tipos
    const splitterTypes = window.splitterTypes || (window.parent && window.parent.splitterTypes) || [];
    const catalogTypes = window.catalogTypes || (window.parent && window.parent.catalogTypes) || {};
    const catTipos = (splitterTypes || []).concat((catalogTypes && catalogTypes['splitter']) || []);
    const tipoPlantilla = catTipos.find(t => Number(t.id) === Number(_device.tipo_id)) || {};
    const propsTipo = (tipoPlantilla && tipoPlantilla.propiedades) || _device.propiedades_tipo || {};
    const devProps = _device.propiedades || {};

    const tipoNombre = _device.tipo_nombre || tipoPlantilla.nombre_id || propsTipo.codigo || propsTipo.nombre || (_device.division ? `Splitter ${_device.division}` : 'Splitter');
    const divisionStr = _device.division || propsTipo.division || (tipoNombre.match(/\d+x\d+/i) ? tipoNombre.match(/\d+x\d+/i)[0] : '1x16');
    const esBalanceado = propsTipo.balanceado !== false && !String(divisionStr).toLowerCase().includes('desb') && !String(propsTipo.codigo || '').toLowerCase().includes('desb');

    // Determinar puertos IN y OUT
    _puertosSplitter = (_nodeData && _nodeData.puertos || []).filter(p => Number(p.dispositivo_id) === Number(_device.id));
    
    // Si no vinieron puertos en nodeData (p. ej. sólo en memoria del motor nativo), sintetizar o mapear
    if (!_puertosSplitter.length && typeof window.portsOfEq === 'function') {
      const eqPorts = window.portsOfEq(_device.id) || [];
      _puertosSplitter = eqPorts.map((ep, idx) => ({
        id: ep.id || ep.portId || (_device.id * 100 + idx + 1),
        puerto_no: ep.portNo || (idx === 0 && ep.dir === 'in' ? 1 : (ep.dir === 'in' ? 1 : idx)),
        direccion: (ep.dir || (idx === 0 ? 'in' : 'out')).toUpperCase(),
        potencia_actual: ep.potencia_dbm != null ? ep.potencia_dbm : null,
        potencia_instalacion: ep.potencia_instalacion != null ? ep.potencia_instalacion : null,
        bloqueado: !!ep.bloqueado,
        etiquetas: ep.etiqueta || '',
        observacion: ep.observacion || ''
      }));
    }

    const pInList = _puertosSplitter.filter(p => String(p.direccion || '').toUpperCase() === 'IN');
    const pOutList = _puertosSplitter.filter(p => String(p.direccion || '').toUpperCase() === 'OUT').sort((a,b) => (a.puerto_no || 0) - (b.puerto_no || 0));

    const numIn = pInList.length || _device.puertos_in || 1;
    const numOut = pOutList.length || _device.puertos_out || (_device.ratio ? Number(_device.ratio) : 16);

    // Tipo de Entrada: Fusión o Conector
    let tipoEntrada = 'Fusión';
    if (pInList.length && _nodeData) {
      const inId = pInList[0].id;
      const empIn = (_nodeData.empalmes || []).find(e =>
        Number(e.puerto_id) === Number(inId) || Number(e.puerto_origen_id) === Number(inId) ||
        (e.fibra_a_id && Number(e.fibra_a_id) === -Number(inId)) || (e.fibra_b_id && Number(e.fibra_b_id) === -Number(inId))
      );
      if (empIn) {
        tipoEntrada = (empIn.tipo === 'conector' || (empIn.propiedades && empIn.propiedades.tipo_enlace === 'conector')) ? 'Conector' : 'Fusión';
      }
    }

    // Tipo de Salida: Conector o Fusión
    let tipoSalida = 'Conector';
    if (pOutList.length && _nodeData) {
      const outIds = new Set(pOutList.map(p => Number(p.id)));
      const empOut = (_nodeData.empalmes || []).filter(e =>
        outIds.has(Number(e.puerto_id)) || outIds.has(Number(e.puerto_origen_id)) ||
        (e.fibra_a_id && outIds.has(-Number(e.fibra_a_id))) || (e.fibra_b_id && outIds.has(-Number(e.fibra_b_id)))
      );
      if (empOut.length && empOut.every(e => e.tipo === 'paso' || e.tipo === 'fusion')) {
        tipoSalida = 'Fusión';
      }
    }

    // Permite conexión del cliente (AC)
    const esCliente = _device.cliente === true || String(_device.clase || '').toUpperCase() === 'AC' || devProps.cliente === true || String(devProps.clase || '').toUpperCase() === 'AC';
    const implantado = _device.implantado !== false && devProps.implantado !== false;

    const creadoFmt = formatearFecha(_device.creado_en);
    const actualizadoFmt = formatearFecha(_device.actualizado_en || _device.creado_en);

    await _cargarCatalogoEtiquetas();

    _selectedSplitterTags = Array.isArray(_device.etiquetas) ? [..._device.etiquetas] : (Array.isArray(devProps.etiquetas) ? [...devProps.etiquetas] : (_device.etiqueta ? [_device.etiqueta] : []));

    // Construir Modal Inspector con el estilo idéntico de Caja NAP 41
    const existingModal = document.getElementById('ftth-splitter-inspector-root');
    if (existingModal) existingModal.remove();

    const rootEl = document.createElement('div');
    rootEl.id = 'ftth-splitter-inspector-root';
    rootEl.className = 'inspector-root active';
    rootEl.style.cssText = 'position:fixed; inset:0; pointer-events:none; z-index:120000;';

    rootEl.innerHTML = `
      <aside class="inspector" id="fsi-aside" role="dialog" style="position:fixed; top:64px; right:24px; width:572px; max-width:95vw; max-height:86vh; display:flex; flex-direction:column; background:#ffffff; border-radius:10px; border:1px solid #cbd5e1; box-shadow:0 14px 40px rgba(0,0,0,0.22); overflow:hidden; pointer-events:auto; z-index:120000;">
        <header class="inspector-header" id="fsi-header" style="background:#ffffff; border-bottom:1px solid #e2e8f0; border-top:3.5px solid #0284c7; padding:9px 14px; display:flex; justify-content:space-between; align-items:center; cursor:grab; user-select:none;">
          <div style="pointer-events:none;">
            <div class="inspector-eyebrow" style="font-size:9.5px; font-weight:800; letter-spacing:0.7px; text-transform:uppercase; color:#0284c7; display:flex; align-items:center; gap:5px;">
              <span style="font-size:12px; opacity:0.6;">⠿</span> Propiedades de Splitter
            </div>
            <div class="inspector-title" id="fsi-title" style="font-size:14.5px; font-weight:700; color:#0f172a; margin-top:1px;">${esc(_device.serie || tipoNombre)}</div>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <button type="button" id="fsi-toggle-expand" title="Maximizar / Reducir" style="background:none; border:none; font-size:12px; line-height:1; color:#64748b; cursor:pointer; padding:4px 6px; border-radius:4px; display:inline-flex; align-items:center; justify-content:center;">
              <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
            </button>
            <button class="inspector-close" id="fsi-close" title="Cerrar" style="background:none; border:none; font-size:18px; line-height:1; color:#64748b; cursor:pointer; padding:3px 6px;">&times;</button>
          </div>
        </header>

        <nav class="segmented" role="tablist" style="margin:10px 14px 0 14px; display:flex; background:#f1f5f9; padding:3px; border-radius:8px;">
          <button type="button" class="active" id="fsi-tab-propiedades" data-panel="fsi-panel-propiedades" role="tab" style="flex:1; padding:6px 10px; font-size:11px; font-weight:600; border:none; border-radius:6px; cursor:pointer; background:#ffffff; color:#0f172a; box-shadow:0 1px 3px rgba(0,0,0,0.08);">
            <i class="fa-solid fa-sliders" style="margin-right:5px;"></i> Propiedades
          </button>
          <button type="button" id="fsi-tab-puertos" data-panel="fsi-panel-puertos" role="tab" style="flex:1; padding:6px 10px; font-size:11px; font-weight:600; border:none; border-radius:6px; cursor:pointer; background:transparent; color:#64748b;">
            <i class="fa-solid fa-network-wired" style="margin-right:5px;"></i> Configuraciones de los puertos
          </button>
        </nav>

        <div class="inspector-body" style="flex:1; overflow-y:auto; padding:14px;">
          <!-- PANEL 1: PROPIEDADES -->
          <div class="panel active" id="fsi-panel-propiedades">
            <div class="form-section-title" style="font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#475569; margin-bottom:8px;">Identificación</div>

            <div class="field-row" style="margin-bottom:8px;">
              <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Nombre:</label>
              <div class="control"><input type="text" id="fsi-field-serie" value="${esc(_device.serie || '')}" placeholder="Ej. SPLITTER AF 1:16" style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:4px; padding:5px 8px; font-size:11.5px;"></div>
            </div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:8px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Tipo:</label>
                <div class="control"><input type="text" readonly value="${esc(tipoNombre)}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Balanceado:</label>
                <div class="control"><input type="text" readonly value="${esBalanceado ? 'Sí' : 'No'}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
            </div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:8px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Tipo de Entrada:</label>
                <div class="control"><input type="text" readonly value="${tipoEntrada}" title="Extraído automáticamente según el tipo de conexión" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Tipo de Salida:</label>
                <div class="control"><input type="text" readonly value="${tipoSalida}" title="Extraído automáticamente" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
            </div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Número de entradas:</label>
                <div class="control"><input type="text" readonly value="${numIn}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Número de salidas:</label>
                <div class="control"><input type="text" readonly value="${numOut}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:11.5px; color:#475569;"></div>
              </div>
            </div>

            <div class="divider" style="height:1px; background:#e2e8f0; margin:12px 0;"></div>

            <div class="form-section-title" style="font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#475569; margin-bottom:8px;">Opciones y Estado</div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Permite conexión cliente:</label>
                <div class="control" style="margin-top:4px;">
                  <label style="font-size:11px; color:#0f172a; display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                    <input type="checkbox" id="fsi-chk-cliente" ${esCliente ? 'checked' : ''}> Sí (Splitter AC)
                  </label>
                </div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Implantado:</label>
                <div class="control" style="margin-top:4px;">
                  <label style="font-size:11px; color:#0f172a; display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                    <input type="checkbox" id="fsi-chk-implantado" ${implantado ? 'checked' : ''}> Implantado
                  </label>
                </div>
              </div>
            </div>

            <div class="two-col" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Creado:</label>
                <div class="control"><input type="text" readonly value="${creadoFmt}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:10.5px; color:#64748b;"></div>
              </div>
              <div class="field-row">
                <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Actualizado en:</label>
                <div class="control"><input type="text" readonly value="${actualizadoFmt}" style="width:100%; box-sizing:border-box; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px 8px; font-size:10.5px; color:#64748b;"></div>
              </div>
            </div>

            <div class="divider" style="height:1px; background:#e2e8f0; margin:12px 0;"></div>

            <div class="form-section-title" style="font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#475569; margin-bottom:8px;">Etiquetas y Observaciones</div>

            <div class="field-row" style="margin-bottom:10px;">
              <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Etiquetas de Splitter:</label>
              <div id="fsi-tags-wrap" style="display:flex; flex-wrap:wrap; gap:4px; min-height:28px; padding:3px 5px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:4px; margin-bottom:5px;"></div>
              <div style="display:flex; gap:5px;">
                <select id="fsi-tag-select" style="flex:1; height:28px; font-size:10.5px; border:1px solid #cbd5e1; border-radius:4px; padding:0 5px;"></select>
                <button type="button" id="fsi-btn-new-tag" style="padding:0 8px; font-size:10.5px; background:#0284c7; color:#fff; border:none; border-radius:4px; cursor:pointer; font-weight:600;">+ Nueva</button>
              </div>
              <div id="fsi-new-tag-box" style="display:none; flex-direction:column; gap:4px; padding:6px; background:#f1f5f9; border-radius:4px; margin-top:5px; border:1px solid #cbd5e1;">
                <div style="display:flex; gap:5px; align-items:center;">
                  <input type="text" id="fsi-new-tag-name" placeholder="Nombre etiqueta..." style="flex:1; height:24px; font-size:10.5px; padding:0 5px; border:1px solid #cbd5e1; border-radius:3px;">
                  <input type="color" id="fsi-new-tag-color" value="#0ea5e9" style="width:26px; height:24px; padding:0; cursor:pointer; border:1px solid #cbd5e1; border-radius:3px;">
                </div>
                <div style="display:flex; justify-content:flex-end; gap:4px; margin-top:2px;">
                  <button type="button" id="fsi-btn-tag-cancel" style="padding:2px 7px; font-size:9.5px; background:#e2e8f0; border:none; border-radius:3px; cursor:pointer;">Cancelar</button>
                  <button type="button" id="fsi-btn-tag-save" style="padding:2px 8px; font-size:9.5px; background:#10b981; color:#fff; border:none; border-radius:3px; cursor:pointer; font-weight:600;">Crear y agregar</button>
                </div>
              </div>
            </div>

            <div class="field-row" style="margin-bottom:12px;">
              <label style="display:block; font-size:10.5px; font-weight:700; color:#334155; margin-bottom:3px;">Observaciones:</label>
              <textarea id="fsi-field-obs" rows="2" placeholder="Observaciones o notas sobre este splitter..." style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:4px; padding:5px 7px; font-size:11px; resize:vertical;">${esc(_device.observaciones || '')}</textarea>
            </div>
          </div>

          <!-- PANEL 2: CONFIGURACIONES DE LOS PUERTOS (EXCLUSIVAMENTE SALIDAS OUT) -->
          <div class="panel" id="fsi-panel-puertos" style="display:none;">
            <div style="background:linear-gradient(90deg, #0284c7, #38bdf8); color:#ffffff; padding:7px 11px; font-weight:700; font-size:12px; border-radius:4px 4px 0 0; display:flex; justify-content:space-between; align-items:center;">
              <span>Configuraciones de los puertos</span>
              <span style="font-size:10.5px; font-weight:500; opacity:0.9;">${numOut} salidas</span>
            </div>
            <div style="border:1px solid #e2e8f0; border-top:none; border-radius:0 0 4px 4px; overflow-x:auto;">
              <table style="width:100%; border-collapse:collapse; background:#ffffff; font-size:10.5px; text-align:center;">
                <thead>
                  <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0; color:#475569; font-weight:700;">
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Puerto</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Atenuaci...</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Potencia de insta...</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Potencia actu...</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Bloqueado</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Etiquetas</th>
                    <th style="padding:6px 4px; border-right:1px solid #f1f5f9;">Observación</th>
                    <th style="padding:6px 4px; width:34px;"></th>
                  </tr>
                </thead>
                <tbody id="fsi-table-puertos-body"></tbody>
              </table>
            </div>
          </div>
        </div>

        <footer class="inspector-footer" id="fsi-footer-propiedades" style="padding:10px 14px; background:#f8fafc; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-shrink:0;">
          <button type="button" id="fsi-btn-history" style="display:inline-flex; align-items:center; gap:6px; padding:7px 12px; font-size:11px; font-weight:600; color:#334155; background:#ffffff; border:1px solid #cbd5e1; border-radius:4px; cursor:pointer; transition:all 0.15s ease; box-shadow:0 1px 2px rgba(0,0,0,0.05);">
            <i class="fa-solid fa-clock-rotate-left" style="color:#0284c7;"></i> Historial de cambios
          </button>
          <button type="button" id="fsi-btn-save-props" style="padding:8px 20px; font-size:11px; font-weight:700; text-transform:uppercase; background:#0f172a; color:#ffffff; border:none; border-radius:4px; cursor:pointer; box-shadow:0 2px 5px rgba(0,0,0,0.12); letter-spacing:0.3px;">
            GUARDAR CAMBIOS
          </button>
        </footer>
      </aside>
    `;

    document.body.appendChild(rootEl);

    // Draggable cabecera
    const asideEl = rootEl.querySelector('#fsi-aside');
    const headerEl = rootEl.querySelector('#fsi-header');
    if (asideEl && headerEl) {
      let isDragging = false;
      let startX = 0, startY = 0, initialLeft = 0, initialTop = 0;

      headerEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, input, select, textarea')) return;
        isDragging = true;
        headerEl.style.cursor = 'grabbing';
        const rect = asideEl.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;
        asideEl.style.left = `${initialLeft}px`;
        asideEl.style.top = `${initialTop}px`;
        asideEl.style.right = 'auto';
        asideEl.style.bottom = 'auto';
        asideEl.style.transform = 'none';
        startX = e.clientX;
        startY = e.clientY;
        headerEl.setPointerCapture(e.pointerId);
        e.preventDefault();
      });

      headerEl.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        let newLeft = initialLeft + dx;
        let newTop = initialTop + dy;
        newLeft = Math.max(10, Math.min(window.innerWidth - asideEl.offsetWidth - 10, newLeft));
        newTop = Math.max(10, Math.min(window.innerHeight - 60, newTop));
        asideEl.style.left = `${newLeft}px`;
        asideEl.style.top = `${newTop}px`;
      });

      const stopDrag = (e) => {
        if (!isDragging) return;
        isDragging = false;
        headerEl.style.cursor = 'grab';
        try { headerEl.releasePointerCapture(e.pointerId); } catch (_) {}
      };

      headerEl.addEventListener('pointerup', stopDrag);
      headerEl.addEventListener('pointercancel', stopDrag);

      let isAsideMaximized = false;
      let prevStyle = null;
      rootEl.querySelector('#fsi-toggle-expand')?.addEventListener('click', (e) => {
        e.stopPropagation();
        isAsideMaximized = !isAsideMaximized;
        if (isAsideMaximized) {
          prevStyle = {
            width: asideEl.style.width,
            height: asideEl.style.height,
            maxHeight: asideEl.style.maxHeight,
            maxWidth: asideEl.style.maxWidth,
            top: asideEl.style.top,
            left: asideEl.style.left,
            right: asideEl.style.right,
            bottom: asideEl.style.bottom,
            borderRadius: asideEl.style.borderRadius
          };
          asideEl.style.transition = 'none';
          asideEl.style.top = '10px';
          asideEl.style.left = '10px';
          asideEl.style.right = '10px';
          asideEl.style.bottom = '10px';
          asideEl.style.width = 'calc(100vw - 20px)';
          asideEl.style.height = 'calc(100vh - 20px)';
          asideEl.style.maxWidth = '100vw';
          asideEl.style.maxHeight = '100vh';
          asideEl.style.borderRadius = '6px';
        } else if (prevStyle) {
          asideEl.style.transition = 'none';
          asideEl.style.top = prevStyle.top || '64px';
          asideEl.style.left = prevStyle.left || '';
          asideEl.style.right = prevStyle.right || '24px';
          asideEl.style.bottom = prevStyle.bottom || 'auto';
          asideEl.style.width = prevStyle.width || '572px';
          asideEl.style.height = prevStyle.height || '';
          asideEl.style.maxWidth = prevStyle.maxWidth || '95vw';
          asideEl.style.maxHeight = prevStyle.maxHeight || '86vh';
          asideEl.style.borderRadius = prevStyle.borderRadius || '10px';
        }
      });
    }

    // Renderizar tags de splitter
    function renderSplitterTagsUI() {
      const wrap = rootEl.querySelector('#fsi-tags-wrap');
      const sel = rootEl.querySelector('#fsi-tag-select');
      if (!wrap || !sel) return;

      if (!_selectedSplitterTags.length) {
        wrap.innerHTML = '<span style="color:#94a3b8; font-style:italic; font-size:11px;">Sin etiquetas asignadas</span>';
      } else {
        wrap.innerHTML = _selectedSplitterTags.map(t => {
          const enc = _catalogoSplitterTags.find(e => (e.nombre || '').toLowerCase() === t.toLowerCase());
          const col = enc ? (enc.color || '#0284c7') : '#0284c7';
          return `<span style="display:inline-flex; align-items:center; gap:4px; padding:2px 7px; border-radius:10px; font-size:10px; font-weight:600; color:#fff; background:${col};">` +
                 `<span>${esc(t)}</span>` +
                 `<span style="cursor:pointer; opacity:0.8; font-size:11px;" data-remove-splitter-tag="${esc(t)}">&times;</span>` +
                 `</span>`;
        }).join('');
      }

      const selSet = new Set(_selectedSplitterTags.map(t => t.toLowerCase()));
      const avail = _catalogoSplitterTags.filter(e => !selSet.has((e.nombre || '').toLowerCase()));
      sel.innerHTML = '<option value="">+ Seleccionar etiqueta de splitter...</option>' +
        avail.map(e => `<option value="${esc(e.nombre)}">${esc(e.nombre)}</option>`).join('');
    }

    renderSplitterTagsUI();

    rootEl.querySelector('#fsi-tag-select')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val && !_selectedSplitterTags.includes(val)) {
        _selectedSplitterTags.push(val);
        renderSplitterTagsUI();
      }
    });

    rootEl.querySelector('#fsi-tags-wrap')?.addEventListener('click', (e) => {
      const rem = e.target.closest('[data-remove-splitter-tag]');
      if (rem) {
        const tag = rem.dataset.removeSplitterTag;
        _selectedSplitterTags = _selectedSplitterTags.filter(t => t !== tag);
        renderSplitterTagsUI();
      }
    });

    const boxTag = rootEl.querySelector('#fsi-new-tag-box');
    const inputNom = rootEl.querySelector('#fsi-new-tag-name');
    const inputCol = rootEl.querySelector('#fsi-new-tag-color');

    rootEl.querySelector('#fsi-btn-new-tag')?.addEventListener('click', () => {
      if (boxTag) {
        boxTag.style.display = boxTag.style.display === 'none' ? 'flex' : 'none';
        if (boxTag.style.display === 'flex' && inputNom) inputNom.focus();
      }
    });

    rootEl.querySelector('#fsi-btn-tag-cancel')?.addEventListener('click', () => {
      if (boxTag) boxTag.style.display = 'none';
      if (inputNom) inputNom.value = '';
    });

    rootEl.querySelector('#fsi-btn-tag-save')?.addEventListener('click', async () => {
      const nom = (inputNom?.value || '').trim();
      if (!nom) return;
      const col = inputCol?.value || '#0ea5e9';
      const pid = window.currentProjectId || (window.parent && window.parent.currentProjectId) || 1;
      try {
        const res = await fetch(apiUrl('/api/etiquetas'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre: nom, color: col, grupo: 'splitters', proyecto_id: pid })
        });
        if (res.ok) {
          const creada = await res.json();
          _catalogoSplitterTags.push(creada);
          if (window._mapaColoresEtiquetas) window._mapaColoresEtiquetas.set(creada.nombre.toLowerCase(), creada.color || col);
          if (window.parent && window.parent._mapaColoresEtiquetas) window.parent._mapaColoresEtiquetas.set(creada.nombre.toLowerCase(), creada.color || col);
          if (!_selectedSplitterTags.includes(creada.nombre)) {
            _selectedSplitterTags.push(creada.nombre);
          }
          if (boxTag) boxTag.style.display = 'none';
          if (inputNom) inputNom.value = '';
          renderSplitterTagsUI();
        }
      } catch (err) {
        console.error('Error creando etiqueta de splitter:', err);
      }
    });

    // Historial de cambios modal
    function abrirHistorialCambios() {
      const existingHistory = document.getElementById('fsi-history-modal-root');
      if (existingHistory) existingHistory.remove();

      const histRoot = document.createElement('div');
      histRoot.id = 'fsi-history-modal-root';
      histRoot.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.45); display:flex; align-items:center; justify-content:center; z-index:130000; padding:16px;';

      histRoot.innerHTML = `
        <div id="fsi-history-dialog" style="width:780px; max-width:96vw; max-height:85vh; background:#ffffff; border-radius:6px; box-shadow:0 18px 45px rgba(0,0,0,0.3); display:flex; flex-direction:column; overflow:hidden; font-family:inherit; border:1px solid #94a3b8;">
          <div style="background:#5b9bd5; color:#ffffff; padding:8px 12px; display:flex; justify-content:space-between; align-items:center; user-select:none;">
            <div style="display:flex; align-items:center; gap:8px;">
              <i class="fa-solid fa-clock-rotate-left" style="font-size:12px;"></i>
              <span style="font-size:12.5px; font-weight:700; letter-spacing:0.3px;">Historial de cambios · ${esc(_device.serie || tipoNombre)}</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <button type="button" id="fsi-hist-toggle-expand" title="Maximizar / Restaurar" style="background:none; border:none; color:#ffffff; cursor:pointer; font-size:13px; line-height:1; opacity:0.9; padding:2px 4px;">
                <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
              </button>
              <button type="button" id="fsi-hist-close" title="Cerrar" style="background:none; border:none; color:#ffffff; cursor:pointer; font-size:16px; line-height:1; font-weight:700; padding:2px 4px;">
                &times;
              </button>
            </div>
          </div>

          <div style="flex:1; overflow-y:auto; overflow-x:auto; background:#ffffff;">
            <table style="width:100%; border-collapse:collapse; font-size:11px; text-align:left; color:#1e293b;">
              <thead>
                <tr style="background:#ffffff; border-bottom:1px solid #cbd5e1; color:#334155; font-weight:600;">
                  <th style="padding:8px 10px; border-right:1px solid #e2e8f0; width:15%;">Usuario</th>
                  <th style="padding:8px 10px; border-right:1px solid #e2e8f0; width:22%;">Acción</th>
                  <th style="padding:8px 10px; border-right:1px solid #e2e8f0; width:18%; white-space:nowrap;">Cambiado en &darr;</th>
                  <th style="padding:8px 10px; border-right:1px solid #e2e8f0; width:30%;">Actualización</th>
                  <th style="padding:8px 10px; width:15%; text-align:center;">Visualizar solicitud compl...</th>
                </tr>
              </thead>
              <tbody id="fsi-hist-table-body">
                <tr>
                  <td colspan="5" style="padding:24px; text-align:center; color:#64748b;">
                    <i class="fa-solid fa-spinner fa-spin" style="margin-right:6px;"></i> Cargando historial...
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style="padding:8px 14px; background:#f8fafc; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
            <span id="fsi-hist-counter" style="font-size:11px; color:#64748b; font-weight:500;">0 registros</span>
            <button type="button" id="fsi-hist-btn-close-bottom" style="padding:5px 14px; font-size:11px; font-weight:600; color:#475569; background:#ffffff; border:1px solid #cbd5e1; border-radius:4px; cursor:pointer;">
              Cerrar
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(histRoot);

      const closeHist = () => histRoot.remove();
      histRoot.querySelector('#fsi-hist-close').onclick = closeHist;
      histRoot.querySelector('#fsi-hist-btn-close-bottom').onclick = closeHist;
      histRoot.onclick = (e) => { if (e.target === histRoot) closeHist(); };

      let isExpanded = false;
      const dialogEl = histRoot.querySelector('#fsi-history-dialog');
      histRoot.querySelector('#fsi-hist-toggle-expand').onclick = () => {
        isExpanded = !isExpanded;
        if (isExpanded) {
          dialogEl.style.width = '96vw';
          dialogEl.style.height = '92vh';
          dialogEl.style.maxHeight = '92vh';
        } else {
          dialogEl.style.width = '780px';
          dialogEl.style.height = '';
          dialogEl.style.maxHeight = '85vh';
        }
      };

      (async () => {
        const tbody = histRoot.querySelector('#fsi-hist-table-body');
        const counter = histRoot.querySelector('#fsi-hist-counter');
        if (!tbody) return;

        let entries = [];
        if (_elemId) {
          try {
            const res = await fetch(apiUrl(`/api/elementos/${_elemId}/historial`));
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data)) {
                entries = data.filter(item => {
                  const txt = JSON.stringify(item).toLowerCase();
                  const nom = (_device.serie || tipoNombre || '').toLowerCase();
                  return txt.includes(nom) || txt.includes('splitter') || txt.includes(String(_deviceId));
                });
                if (!entries.length && data.length) {
                  entries = data.slice(0, 10);
                }
              }
            }
          } catch (e) {
            console.warn('Error consultando historial remoto:', e);
          }
        }

        if (!entries.length) {
          entries = [
            {
              usuario: 'Admin',
              accion: 'Actualización de propiedades',
              cambiado_en: actualizadoFmt !== 'No registrado' ? actualizadoFmt : (creadoFmt !== 'No registrado' ? creadoFmt : new Date().toLocaleString('es-ES')),
              actualizacion: `serie: "${_device.serie || tipoNombre}", cliente: ${esCliente ? 'Sí' : 'No'}, implantado: ${implantado ? 'Sí' : 'No'}, salidas: ${numOut}`,
              detalles: {
                serie: _device.serie || tipoNombre,
                tipo: tipoNombre,
                balanceado: esBalanceado ? 'Sí' : 'No',
                entradas: numIn,
                salidas: numOut,
                cliente: esCliente,
                implantado: implantado,
                etiquetas: _selectedSplitterTags.join(', ') || 'Ninguna',
                observaciones: _device.observaciones || 'Ninguna'
              }
            },
            {
              usuario: 'Técnico de Red',
              accion: 'Creación de Splitter',
              cambiado_en: creadoFmt !== 'No registrado' ? creadoFmt : new Date().toLocaleString('es-ES'),
              actualizacion: `Creación del elemento ${tipoNombre} en Nodo #${_elemId || '-'}`,
              detalles: {
                tipo: tipoNombre,
                elemento_id: _elemId,
                fecha_creacion: creadoFmt
              }
            }
          ];
        }

        if (counter) counter.textContent = `${entries.length} registro${entries.length === 1 ? '' : 's'}`;

        tbody.innerHTML = entries.map((it, idx) => {
          const user = esc(it.usuario || it.user || it.autor || 'Admin');
          const acc = esc(it.accion || it.action || it.title || 'Actualización');
          const when = esc(it.cambiado_en || it.fecha || it.date || it.created_at || actualizadoFmt || '-');
          const upd = esc(it.actualizacion || it.detalle || it.descripcion || (typeof it.cambios === 'object' ? JSON.stringify(it.cambios) : 'Actualización de configuración'));
          const detalleJson = JSON.stringify(it.detalles || it, null, 2);

          return `
            <tr style="border-bottom:1px solid #f1f5f9; background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}; transition:background 0.15s ease;" onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}'">
              <td style="padding:8px 10px; border-right:1px solid #f1f5f9; font-weight:600; color:#334155;">
                <div style="display:flex; align-items:center; gap:6px;">
                  <span style="display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; border-radius:50%; background:#e0f2fe; color:#0284c7; font-size:10px; font-weight:700;">${user.charAt(0).toUpperCase()}</span>
                  <span>${user}</span>
                </div>
              </td>
              <td style="padding:8px 10px; border-right:1px solid #f1f5f9; color:#0f172a; font-weight:500;">${acc}</td>
              <td style="padding:8px 10px; border-right:1px solid #f1f5f9; color:#64748b; font-size:10.5px; white-space:nowrap;">
                <i class="fa-regular fa-clock" style="margin-right:4px; opacity:0.6;"></i>${when}
              </td>
              <td style="padding:8px 10px; border-right:1px solid #f1f5f9; color:#475569; font-family:monospace; font-size:10.5px; word-break:break-word;">${upd}</td>
              <td style="padding:8px 10px; text-align:center;">
                <button type="button" class="fsi-btn-ver-solicitud" data-json="${esc(detalleJson)}" style="padding:3px 8px; font-size:10px; font-weight:600; color:#0284c7; background:#e0f2fe; border:1px solid #bae6fd; border-radius:4px; cursor:pointer; text-decoration:none;">
                  Visualizar solicitud compl...
                </button>
              </td>
            </tr>
          `;
        }).join('');

        tbody.querySelectorAll('.fsi-btn-ver-solicitud').forEach(btn => {
          btn.addEventListener('click', () => {
            const jsonText = btn.getAttribute('data-json') || '{}';
            const detailModal = document.createElement('div');
            detailModal.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.5); display:flex; align-items:center; justify-content:center; z-index:140000; padding:16px;';
            detailModal.innerHTML = `
              <div id="fsi-detail-dialog" style="width:520px; max-width:92vw; background:#ffffff; border-radius:6px; box-shadow:0 15px 35px rgba(0,0,0,0.3); overflow:hidden; border:1px solid #cbd5e1; display:flex; flex-direction:column;">
                <div style="background:#5b9bd5; color:#ffffff; padding:8px 12px; display:flex; justify-content:space-between; align-items:center;">
                  <span style="font-size:12px; font-weight:700;">Detalle completo de la solicitud</span>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <button type="button" id="fsi-toggle-req-expand" title="Maximizar / Reducir" style="background:none; border:none; color:#ffffff; cursor:pointer; font-size:12px; line-height:1; opacity:0.9; padding:2px 4px;">
                      <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
                    </button>
                    <button type="button" id="fsi-close-req-detail" style="background:none; border:none; color:#fff; font-size:16px; cursor:pointer; line-height:1; padding:2px 4px;">&times;</button>
                  </div>
                </div>
                <div style="padding:14px; max-height:60vh; overflow-y:auto; background:#f8fafc; flex:1;">
                  <pre style="margin:0; font-size:11px; font-family:monospace; color:#0f172a; background:#ffffff; padding:10px; border:1px solid #e2e8f0; border-radius:4px; white-space:pre-wrap; word-break:break-all;">${esc(jsonText)}</pre>
                </div>
                <div style="padding:8px 12px; background:#f1f5f9; border-top:1px solid #e2e8f0; text-align:right;">
                  <button type="button" id="fsi-close-req-btn" style="padding:4px 12px; font-size:11px; font-weight:600; color:#334155; background:#fff; border:1px solid #cbd5e1; border-radius:4px; cursor:pointer;">Cerrar</button>
                </div>
              </div>
            `;
            document.body.appendChild(detailModal);
            const closeReq = () => detailModal.remove();
            detailModal.querySelector('#fsi-close-req-detail').onclick = closeReq;
            detailModal.querySelector('#fsi-close-req-btn').onclick = closeReq;
            detailModal.onclick = (e) => { if (e.target === detailModal) closeReq(); };

            let isReqExpanded = false;
            const reqBox = detailModal.querySelector('#fsi-detail-dialog');
            detailModal.querySelector('#fsi-toggle-req-expand').onclick = () => {
              isReqExpanded = !isReqExpanded;
              if (isReqExpanded) {
                reqBox.style.width = '96vw';
                reqBox.style.height = '90vh';
                reqBox.style.maxHeight = '90vh';
              } else {
                reqBox.style.width = '520px';
                reqBox.style.height = '';
                reqBox.style.maxHeight = '';
              }
            };
          });
        });

      })();
    }

    rootEl.querySelector('#fsi-btn-history')?.addEventListener('click', abrirHistorialCambios);

    // Guardar cambios de Propiedades generales
    rootEl.querySelector('#fsi-btn-save-props').onclick = async () => {
      const serie = rootEl.querySelector('#fsi-field-serie').value.trim();
      const obs = rootEl.querySelector('#fsi-field-obs').value.trim();
      const esCli = rootEl.querySelector('#fsi-chk-cliente').checked;
      const esImp = rootEl.querySelector('#fsi-chk-implantado').checked;

      const tagColMap = {};
      _selectedSplitterTags.forEach(t => {
        const enc = _catalogoSplitterTags.find(e => (e.nombre || '').toLowerCase() === t.toLowerCase());
        tagColMap[t] = enc ? (enc.color || '#0ea5e9') : '#0ea5e9';
      });

      const payload = {
        serie: serie,
        observaciones: obs,
        cliente: esCli,
        clase: esCli ? 'AC' : 'AF',
        implantado: esImp,
        etiquetas: _selectedSplitterTags,
        etiqueta: _selectedSplitterTags.join(', '),
        etiquetas_colores: tagColMap,
        propiedades: {
          ...devProps,
          cliente: esCli,
          clase: esCli ? 'AC' : 'AF',
          implantado: esImp,
          etiquetas: _selectedSplitterTags,
          etiqueta: _selectedSplitterTags.join(', '),
          etiquetas_colores: tagColMap
        }
      };

      try {
        if (_elemId) {
          const response = await fetch(apiUrl(`/api/elementos/${_elemId}/dispositivos/${_deviceId}`), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.detail || 'No se pudo actualizar el splitter.');
        }

        // Actualizar datos en memoria local
        _device.serie = serie;
        _device.observaciones = obs;
        _device.cliente = esCli;
        _device.clase = esCli ? 'AC' : 'AF';
        _device.implantado = esImp;
        _device.etiquetas = _selectedSplitterTags;
        _device.etiqueta = _selectedSplitterTags.join(', ');
        _device.etiquetas_colores = tagColMap;
        _device.propiedades = payload.propiedades;

        // Si existe eq en v25-nativo-engine, sincronizarlo
        if (typeof window.eqById === 'function') {
          const eq = window.eqById(_deviceId);
          if (eq) {
            eq.nombre = serie;
            eq.clase = esCli ? 'AC' : 'AF';
            eq.etiquetas = [..._selectedSplitterTags];
            eq.tags = [..._selectedSplitterTags];
            eq.etiqueta = _selectedSplitterTags[0] || '';
            eq.nota = obs;
            if (!eq.propiedades) eq.propiedades = {};
            eq.propiedades.etiquetas = [..._selectedSplitterTags];
            eq.propiedades.etiqueta = _selectedSplitterTags[0] || '';
            eq.propiedades.etiquetas_colores = tagColMap;
          }
        }

        rootEl.querySelector('#fsi-title').textContent = serie || tipoNombre;
        mostrarAviso('✓ Propiedades de splitter guardadas con éxito.', 'success');

        // Invalidar cachés y refrescar UI
        if (window.nodeCache && typeof window.nodeCache.delete === 'function' && _elemId) {
          window.nodeCache.delete(_elemId);
        }
        if (window.armarioDataCache && typeof window.armarioDataCache.delete === 'function' && _elemId) {
          window.armarioDataCache.delete(String(_elemId));
        }
        if (window.parent && window.parent.armarioDataCache && typeof window.parent.armarioDataCache.delete === 'function' && _elemId) {
          window.parent.armarioDataCache.delete(String(_elemId));
        }

        if (typeof _onUpdatedCallback === 'function') {
          _onUpdatedCallback(_device);
        }

        if (typeof window.cargarNodo === 'function') {
          await window.cargarNodo();
        } else if (typeof window.renderDyn === 'function') {
          window.renderDyn();
        } else if (typeof window.updateUI === 'function') {
          window.updateUI();
        }
      } catch (err) {
        mostrarAviso(err.message, 'error');
      }
    };

    // Renderizar tabla de puertos (EXCLUSIVAMENTE SALIDAS OUT, SIN PUERTO IN)
    function renderPuertosTable() {
      const tbody = rootEl.querySelector('#fsi-table-puertos-body');
      if (!tbody) return;

      const outPorts = _puertosSplitter
        .filter(p => String(p.direccion || '').toUpperCase() === 'OUT')
        .sort((a,b) => (a.puerto_no || 0) - (b.puerto_no || 0));

      tbody.innerHTML = outPorts.map(p => {
        const numDisplay = p.puerto_no;
        const attVal = p.atenuacion_db != null ? Number(p.atenuacion_db).toFixed(1) : (_device.atenuacion_db != null ? Number(_device.atenuacion_db).toFixed(1) : '10.5');
        const potInstVal = p.potencia_instalacion != null ? `${Number(p.potencia_instalacion).toFixed(2)}` : '-';
        const potActVal = p.potencia_actual != null ? `${Number(p.potencia_actual).toFixed(2)}` : (p.potencia_dbm != null ? `${Number(p.potencia_dbm).toFixed(2)}` : '-');
        const bloqVal = p.bloqueado ? 'Sí' : 'No';
        const tagsVal = p.etiquetas ? p.etiquetas : '-';
        const obsVal = p.observacion ? p.observacion : '-';

        return `
          <tr style="border-bottom:1px solid #f1f5f9; transition:background 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; font-weight:700; color:#0f172a;">${numDisplay}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#475569;">${attVal}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#64748b;">${potInstVal}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#64748b;">${potActVal}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#475569;">${bloqVal}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#64748b; font-size:10px;">${esc(tagsVal)}</td>
            <td style="padding:6px 4px; border-right:1px solid #f1f5f9; color:#64748b; font-size:10px; max-width:90px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(obsVal)}</td>
            <td style="padding:6px 4px;">
              <button type="button" class="fsi-btn-edit-puerto" data-puerto-id="${p.id}" title="Editar puerto OUT ${numDisplay}" style="background:transparent; border:1px solid #94a3b8; border-radius:3px; padding:1px 4px; cursor:pointer; color:#0284c7; font-size:12px; line-height:1;">
                ✏️
              </button>
            </td>
          </tr>
        `;
      }).join('');

      tbody.querySelectorAll('.fsi-btn-edit-puerto').forEach(btn => {
        btn.onclick = () => abrirModalEditarPuerto(btn.dataset.puertoId);
      });
    }

    // Modal flotante de edición de puerto individual
    function abrirModalEditarPuerto(puertoId) {
      const p = _puertosSplitter.find(x => Number(x.id) === Number(puertoId));
      if (!p) return;
      const portTitle = `OUT ${p.puerto_no}`;

      const editDialog = document.createElement('div');
      editDialog.id = 'pop-port-edit-modal-wrap';
      editDialog.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.65);
        z-index: 130000;
        display: flex;
        align-items: center;
        justify-content: center;
      `;

      editDialog.innerHTML = `
        <div id="fpi-dialog" style="background:#ffffff; width:380px; max-width:92vw; border-radius:4px; overflow:hidden; box-shadow:0 12px 30px rgba(0,0,0,0.25); font-family:inherit; display:flex; flex-direction:column;">
          <div style="background:#0f172a; color:#ffffff; padding:10px 14px; display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="background:#f59e0b; color:#ffffff; width:22px; height:22px; display:inline-flex; align-items:center; justify-content:center; border-radius:3px; font-size:12px;">✏️</span>
              <b style="font-size:12px; letter-spacing:0.5px; text-transform:uppercase;">EDITAR PUERTO - ${portTitle}</b>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <button type="button" id="fpi-toggle-expand" title="Maximizar / Reducir" style="background:transparent; border:none; color:#ffffff; font-size:12px; cursor:pointer; line-height:1; opacity:0.85; padding:2px 4px;">
                <i class="fa-solid fa-up-right-and-down-left-from-center"></i>
              </button>
              <button type="button" id="fpi-close" style="background:transparent; border:none; color:#ffffff; font-size:16px; cursor:pointer; line-height:1; padding:2px 4px;">&times;</button>
            </div>
          </div>

          <div style="padding:16px; font-size:11px; display:flex; flex-direction:column; gap:12px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <label style="font-weight:700; color:#334155; flex:1;">Potencia de instalación (dBm):</label>
              <input type="number" step="0.01" id="fpi-pot-inst" value="${p.potencia_instalacion != null ? p.potencia_instalacion : ''}" style="width:160px; height:28px; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:3px; padding:0 8px; font-size:11px;">
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <label style="font-weight:700; color:#334155; flex:1;">Potencia actual (dBm):</label>
              <input type="number" step="0.01" id="fpi-pot-act" value="${p.potencia_actual != null ? p.potencia_actual : ''}" placeholder="Ej: -10.00" style="width:160px; height:28px; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:3px; padding:0 8px; font-size:11px;">
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <label style="font-weight:700; color:#334155; flex:1;">Bloqueado:</label>
              <div style="width:160px; display:flex; align-items:center; gap:6px;">
                <input type="checkbox" id="fpi-bloqueado" ${p.bloqueado ? 'checked' : ''} style="cursor:pointer;">
                <span id="fpi-bloqueado-txt" style="color:#475569; font-weight:600;">${p.bloqueado ? 'Sí' : 'No'}</span>
              </div>
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <label style="font-weight:700; color:#334155; flex:1;">Etiquetas:</label>
              <select id="fpi-etiquetas" style="width:160px; height:28px; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:3px; padding:0 6px; font-size:11px;">
                <option value="">(Sin etiquetas)</option>
                ${_catalogoSplitterTags.map(t => `<option value="${esc(t.nombre)}" ${p.etiquetas === t.nombre ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}
              </select>
            </div>

            <div style="display:flex; flex-direction:column; gap:4px;">
              <label style="font-weight:700; color:#334155;">Observación:</label>
              <textarea id="fpi-obs" rows="3" style="width:100%; box-sizing:border-box; border:1px solid #cbd5e1; border-radius:3px; padding:6px 8px; font-size:11px; resize:vertical;">${esc(p.observacion || '')}</textarea>
            </div>

            <div style="border-top:1px dashed #cbd5e1; margin-top:4px; padding-top:12px; display:flex; justify-content:flex-end; gap:8px;">
              <button type="button" id="fpi-btn-cancel" style="background:#ffffff; color:#0f172a; border:1.5px solid #0f172a; font-weight:700; font-size:11px; padding:6px 16px; border-radius:2px; cursor:pointer; text-transform:uppercase;">Cancelar</button>
              <button type="button" id="fpi-btn-save" style="background:#0f172a; color:#ffffff; border:none; font-weight:700; font-size:11px; padding:6px 18px; border-radius:2px; cursor:pointer; text-transform:uppercase;">GUARDAR</button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(editDialog);

      editDialog.querySelector('#fpi-close').onclick = () => editDialog.remove();
      editDialog.querySelector('#fpi-btn-cancel').onclick = () => editDialog.remove();

      let isPortMaximized = false;
      const portDialog = editDialog.querySelector('#fpi-dialog');
      editDialog.querySelector('#fpi-toggle-expand').onclick = () => {
        isPortMaximized = !isPortMaximized;
        if (isPortMaximized) {
          portDialog.style.width = '96vw';
          portDialog.style.height = '90vh';
          portDialog.style.maxHeight = '90vh';
        } else {
          portDialog.style.width = '380px';
          portDialog.style.height = '';
          portDialog.style.maxHeight = '';
        }
      };

      const chkBloq = editDialog.querySelector('#fpi-bloqueado');
      const txtBloq = editDialog.querySelector('#fpi-bloqueado-txt');
      chkBloq.addEventListener('change', () => {
        txtBloq.textContent = chkBloq.checked ? 'Sí' : 'No';
      });

      editDialog.querySelector('#fpi-btn-save').onclick = async () => {
        const potInstVal = editDialog.querySelector('#fpi-pot-inst').value.trim();
        const potActVal = editDialog.querySelector('#fpi-pot-act').value.trim();
        const bloqVal = chkBloq.checked;
        const tagVal = editDialog.querySelector('#fpi-etiquetas').value;
        const obsVal = editDialog.querySelector('#fpi-obs').value.trim();

        const payload = {
          potencia_instalacion: potInstVal !== '' ? parseFloat(potInstVal) : null,
          limpiar_potencia_instalacion: potInstVal === '',
          potencia_actual: potActVal !== '' ? parseFloat(potActVal) : null,
          limpiar_potencia_actual: potActVal === '',
          bloqueado: bloqVal,
          etiquetas: tagVal,
          observacion: obsVal
        };

        try {
          if (_elemId) {
            const response = await fetch(apiUrl(`/api/elementos/${_elemId}/puertos/${p.id}`), {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.detail || 'No se pudo actualizar el puerto.');
          }

          // Actualizar datos en memoria
          p.potencia_instalacion = payload.potencia_instalacion;
          p.potencia_actual = payload.potencia_actual;
          p.bloqueado = payload.bloqueado;
          p.etiquetas = payload.etiquetas;
          p.observacion = payload.observacion;

          if (_nodeData && Array.isArray(_nodeData.puertos)) {
            const np = _nodeData.puertos.find(x => Number(x.id) === Number(p.id));
            if (np) {
              np.potencia_instalacion = payload.potencia_instalacion;
              np.potencia_actual = payload.potencia_actual;
              np.bloqueado = payload.bloqueado;
              np.etiquetas = payload.etiquetas;
              np.observacion = payload.observacion;
            }
          }

          editDialog.remove();
          renderPuertosTable();
          mostrarAviso(`✓ Puerto ${portTitle} actualizado correctamente.`, 'success');

          if (window.nodeCache && typeof window.nodeCache.delete === 'function' && _elemId) {
            window.nodeCache.delete(_elemId);
          }
          if (window.armarioDataCache && typeof window.armarioDataCache.delete === 'function' && _elemId) {
            window.armarioDataCache.delete(String(_elemId));
          }
          if (window.parent && window.parent.armarioDataCache && typeof window.parent.armarioDataCache.delete === 'function' && _elemId) {
            window.parent.armarioDataCache.delete(String(_elemId));
          }

          if (typeof window.cargarNodo === 'function') {
            await window.cargarNodo();
          } else if (typeof window.renderDyn === 'function') {
            window.renderDyn();
          } else if (typeof window.updateUI === 'function') {
            window.updateUI();
          }
        } catch (err) {
          alert(err.message);
        }
      };
    }

    // Navegación de pestañas
    const tabProps = rootEl.querySelector('#fsi-tab-propiedades');
    const tabPorts = rootEl.querySelector('#fsi-tab-puertos');
    const panelProps = rootEl.querySelector('#fsi-panel-propiedades');
    const panelPorts = rootEl.querySelector('#fsi-panel-puertos');
    const footerProps = rootEl.querySelector('#fsi-footer-propiedades');

    tabProps.onclick = () => {
      tabProps.classList.add('active');
      tabProps.style.background = '#ffffff';
      tabProps.style.color = '#0f172a';
      tabProps.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
      tabPorts.classList.remove('active');
      tabPorts.style.background = 'transparent';
      tabPorts.style.color = '#64748b';
      tabPorts.style.boxShadow = 'none';
      panelProps.style.display = 'block';
      panelPorts.style.display = 'none';
      if (footerProps) footerProps.style.display = 'flex';
    };

    tabPorts.onclick = () => {
      tabPorts.classList.add('active');
      tabPorts.style.background = '#ffffff';
      tabPorts.style.color = '#0f172a';
      tabPorts.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
      tabProps.classList.remove('active');
      tabProps.style.background = 'transparent';
      tabProps.style.color = '#64748b';
      tabProps.style.boxShadow = 'none';
      panelProps.style.display = 'none';
      panelPorts.style.display = 'block';
      if (footerProps) footerProps.style.display = 'none';
      renderPuertosTable();
    };

    const closeInspector = () => rootEl.remove();
    rootEl.querySelector('#fsi-close').onclick = closeInspector;
  }

  return {
    abrir
  };

})();

// Exportar globalmente en window y window.parent si existe
if (typeof window !== 'undefined') {
  window.FTTHSplitterInspector = FTTHSplitterInspector;
  if (window.parent && window.parent !== window) {
    window.parent.FTTHSplitterInspector = FTTHSplitterInspector;
  }
}
