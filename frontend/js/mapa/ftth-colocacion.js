/**
 * ftth-colocacion.js
 * Flujo de colocación, trazado de cables/ductos, modo mover y clic en el mapa.
 * Extraído de ftth-mapa.js; el estado compartido (_modoActivo, _pendingLine,
 * _postesIntermedios, _rutaTrazo, _contextMenuHandled) se inyecta en `estado`
 * para que trazado/selección y el host sigan usando los mismos objetos.
 */
(function (global) {
  'use strict';

  function crear(deps) {
    const d = deps || {};
    const estado = d.estado || {};
    const getMap = () => d.getMap();
    const apiUrl = (path) => d.apiUrl(path);
    const cargarTodosElementos = () => d.cargarTodosElementos();
    const normalizarCategoriaMapa = (cat) => d.normalizarCategoriaMapa(cat);
    const esCategoriaPoste = (cat) => d.esCategoriaPoste(cat);
    const esCategoriaCajaManga = (cat) => d.esCategoriaCajaManga(cat);
    const _esCaja = (cat) => esCategoriaCajaManga(cat);
    const _recordarPaso = (paso) => d.recordarPaso(paso);
    const _recordarPoste = (posteId) => d.recordarPoste(posteId);
    const _pulsarElemento = (id, coord) => d.pulsarElemento(id, coord);
    const _detenerPulsosTrazado = () => d.detenerPulsosTrazado();
    const _featureProvisional = (...args) => d.featureProvisional(...args);
    const _addFeatureToMap = (feat) => d.addFeatureToMap(feat);
    const _encolarPendiente = (...args) => d.encolarPendiente(...args);
    const showReservaPrompt = (...args) => d.showReservaPrompt(...args);

    let modoSimple = true;        // Por defecto: UN solo objeto; ilimitado solo si se elige.
    let maplibreClickHandled = false;
    let modoMover = null;         // { id, categoria, nombre, numero }
    let hoveredNodeId = null;
    let loteColocado = [];        // tempIds colocados en el lote/sesión actual

    function _getPendientes() {
      try {
        if (typeof d.getPendientes === 'function') return d.getPendientes() || [];
        return window.FTTHMapa?.getPendientes?.() || [];
      } catch (_) {
        return [];
      }
    }

    function _detalleLote(tempIds) {
      const pendientes = _getPendientes();
      const porId = new Map(pendientes.map(item => [String(item.tempId), item]));
      const items = (tempIds || []).map(tempId => {
        const item = porId.get(String(tempId));
        if (!item) return null;
        return {
          tempId: item.tempId,
          etiqueta: item.etiqueta || '',
          categoria: (item.body && item.body.categoria) || null,
        };
      }).filter(Boolean);
      return { items, totalPendientes: pendientes.length };
    }

    function _avisarResumenColocacion(fase, sigueActiva, tempIds = loteColocado) {
      const { items, totalPendientes } = _detalleLote(tempIds);
      if (!items.length) return;
      window.dispatchEvent(new CustomEvent('ftth:colocacion-resumen', {
        detail: {
          fase,
          modalidad: modoSimple ? 'simple' : 'ilimitado',
          cantidad: items.length,
          tempIds: items.map(item => item.tempId),
          items,
          totalPendientes,
          sigueActiva: Boolean(sigueActiva),
        },
      }));
    }

    function _cerrarLoteColocacion() {
      if (!loteColocado.length) return;
      const lote = loteColocado;
      loteColocado = [];
      const pendientes = _getPendientes();
      const vigentes = new Set(pendientes.map(item => String(item.tempId)));
      const idsVigentes = lote.filter(tempId => vigentes.has(String(tempId)));
      if (idsVigentes.length) _avisarResumenColocacion('final', false, idsVigentes);
    }

    function finishCableTraceAtPoint(coords, targetNodeId = null, pasoFinal = null,
                                     targetNodeCategoria = null) {
      if (!estado.modoActivo || estado.modoActivo.categoria !== 'cables' || estado.pendingLine.length === 0) return;
      if (coords && Array.isArray(coords)) {
        estado.pendingLine.push(coords);
        _recordarPaso(pasoFinal || { punto: coords });
      }
      const { tipoId, tipoNombre, color, nodoInicioId, nodoInicioCategoria } = estado.modoActivo;
      // Extremos del cable: NO se anclan solos a una CAJA (ver CATS_CAJA_TRAZO), así
      // el cable no «se mete solo» al diagrama de la caja donde termina/empieza.
      const extA = _esCaja(nodoInicioCategoria) ? null : nodoInicioId;
      const extB = _esCaja(targetNodeCategoria) ? null : targetNodeId;
      const lineToSave = [...estado.pendingLine];
      // La ruta física va EN ORDEN de clic: es lo que necesita el motor de fallas
      const postesRuta = [...estado.postesIntermedios];
      // La ruta paso por paso (postes + puntos libres): con esto el backend rehace
      // la geometría del cable cuando un poste se mueve.
      const rutaTrazo = estado.rutaTrazo.length >= 2 ? [...estado.rutaTrazo] : [];

      _removeDuctPreview();
      estado.pendingLine = [];
      estado.postesIntermedios = [];
      estado.rutaTrazo = [];
      desactivarModoColocacion();

      showReservaPrompt((reservaVal) => {
        if (window.FTTHTipos) window.FTTHTipos.showToast('Finalizando y guardando cable de fibra...', 'info');
        colocarDucto(tipoId, tipoNombre, lineToSave, color, 'cables', extB,
                     extA, reservaVal, postesRuta, rutaTrazo,
                     extA, extB,   // extremo_A_id, extremo_B_id (null si el nodo es caja)
                     0, 0);        // reserva_A_m, reserva_B_m (defaults, se editan luego)
      });
    }

    // ── Modo Colocación ───────────────────────────────────────────────────────
    function activarModoColocacion(categoria, tipoId, tipoNombre, color = '#1d68bd') {
      // Si venía un lote ilimitado abierto, se cierra y su resumen queda visible.
      if (loteColocado.length) _cerrarLoteColocacion();
      estado.modoActivo = { categoria, tipoId, tipoNombre, color };
      estado.pendingLine = [];
      estado.postesIntermedios = [];      // ruta nueva: se arranca sin postes
      estado.rutaTrazo = [];
      window.dispatchEvent(new CustomEvent('ftth:objeto-seleccionado', {
        detail: { categoria },
      }));

      console.log('Modo colocación activado:', estado.modoActivo);

      const map = getMap();
      if (map) map.getCanvas().style.cursor = 'crosshair';

      const modoTxt = modoSimple ? '1 objeto' : 'varios objetos';
      showPlacementHint(
        categoria === 'ducto'
          ? `Ducto (${modoTxt}): clic para marcar puntos, doble clic para terminar`
          : `${tipoNombre} (${modoTxt}): haz clic en el mapa`,
        categoria
      );

      if (window.FTTHTipos) {
        window.FTTHTipos.showToast(`Modo activo: ${tipoNombre}. Haz clic en el mapa.`, 'success', categoria);
      }
    }


    function desactivarModoColocacion() {
      estado.modoActivo = null;
      estado.pendingLine = [];
      estado.postesIntermedios = [];
      estado.rutaTrazo = [];
      _detenerPulsosTrazado();
      const map = getMap();
      if (map) map.getCanvas().style.cursor = '';
      hidePlacementHint();
      window.dispatchEvent(new CustomEvent('ftth:objeto-seleccionado', {
        detail: { categoria: null },
      }));
      _cerrarLoteColocacion();
    }

    function showPlacementHint(msg, iconCat) {
      d.showPlacementHint(msg, iconCat);
    }

    function hidePlacementHint() {
      d.hidePlacementHint();
    }

    // ── Modo Mover Objeto ─────────────────────────────────────────────────────
    function iniciarModoMoverElemento(feature) {
      if (!feature || !feature.properties) return;
      const props = feature.properties;
      const numero = props.numero || props.id;
      modoMover = {
        id: props.id,
        numero,
        categoria: props.categoria,
        nombre: props.tipo_nombre || props.categoria
      };

      const map = getMap();
      if (map) map.getCanvas().style.cursor = 'crosshair';

      showPlacementHint(`Moviendo ${props.tipo_nombre || props.categoria} #${numero}: Haz clic en la nueva ubicación del mapa`, props.categoria);

      if (window.FTTHTipos) {
        window.FTTHTipos.showToast(`Modo Mover activo para #${numero}. Haz clic en la nueva ubicación.`, 'info', props.categoria);
      }
    }

    // ── Clic en el Mapa ───────────────────────────────────────────────────────
    async function handleMapClick(e) {
      const { lng, lat } = e.lngLat;

      // ANTI-DOBLE-DISPARO: un clic en varias capas debe procesarse UNA vez.
      // Antes solo se filtraba el clic global; por eso cada layer creaba un poste.
      if (estado.modoActivo && maplibreClickHandled) {
        return;
      }

      // Caso 1: Modo Mover Objeto Activo
      if (modoMover) {
        const elemId = modoMover.id;
        const nombre = modoMover.nombre;
        const etiqueta = modoMover.numero || elemId;
        modoMover = null;

        const map = getMap();
        if (map) map.getCanvas().style.cursor = '';
        hidePlacementHint();

        try {
          console.log(`Moviendo elemento #${elemId} a:`, { lat, lon: lng });
          if (window.FTTHTipos) window.FTTHTipos.showToast(`Guardando nueva ubicación...`, 'info');

          const res = await fetch(apiUrl(`/api/elementos/${elemId}`), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat: Number(lat), lon: Number(lng) })
          });

          if (!res.ok) throw new Error(`Error ${res.status}`);
          // El backend rehace los cables que pasan por este poste (si es un poste):
          // vuelve con la lista de cables recalculados.
          const data = await res.json().catch(() => ({}));
          const seguidos = (data && data.cables_recalculados) || [];
          const puntosSeguidos = (data && data.elementos_recalculados) || [];
          console.log('[geometria] al mover el objeto #' + etiqueta + ' el servidor recalculó:',
            seguidos, puntosSeguidos);

          // 1) El objeto movido, con su coordenada nueva
          let featuresNuevas = d.getFeatures().map(f => {
            if (f.properties && f.properties.id === elemId) {
              return {
                ...f,
                geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] }
              };
            }
            return f;
          });

          // 1b) Cajas/mangas que el servidor recolocó (p. ej. las montadas en un
          //     poste movido): se parchean ya en el mapa, sin esperar al refresco.
          if (Array.isArray(puntosSeguidos) && puntosSeguidos.length) {
            const porId = new Map();
            puntosSeguidos.forEach(p => {
              const id = Number(p && (p.elemento_id != null ? p.elemento_id : p.id));
              const lon = Number(p && p.lon);
              const lat = Number(p && p.lat);
              if (id && Number.isFinite(lon) && Number.isFinite(lat)) porId.set(id, [lon, lat]);
            });
            if (porId.size) {
              featuresNuevas = featuresNuevas.map(f => {
                const id = Number(f.properties && f.properties.id);
                const coord = porId.get(id);
                if (!coord) return f;
                return {
                  ...f,
                  geometry: { type: 'Point', coordinates: coord },
                  properties: { ...f.properties, lon: coord[0], lat: coord[1] }
                };
              });
            }
          }

          // 2) Los cables que el servidor recalculó se parchean YA con la geometría
          //    que viene en ESTA respuesta (campo `coords`): la línea se repinta sin
          //    depender de otra petición ni del estado del estilo del mapa.
          const nuevasCoords = new Map();
          seguidos.forEach(c => {
            const id = Number(c && c.cable_id);
            if (id && Array.isArray(c.coords) && c.coords.length >= 2) nuevasCoords.set(id, c.coords);
          });
          if (nuevasCoords.size) {
            featuresNuevas = featuresNuevas.map(f => {
              const coords = f.properties && nuevasCoords.get(Number(f.properties.id));
              if (!coords) return f;
              return { ...f, geometry: { type: 'LineString', coordinates: coords } };
            });
            console.log('[geometria] líneas repintadas en el mapa desde la respuesta:',
              [...nuevasCoords.keys()]);
          }
          d.setFeatures(featuresNuevas);
          const src = getMap()?.getSource('ftth-elementos');
          if (src) src.setData({ type: 'FeatureCollection', features: d.getFeatures() });

          // 3) Y además se refresca todo desde el servidor (por si hubo más cambios:
          //    numeración, postes_intermedios, etc.). Es un respaldo: si falla, la
          //    línea ya quedó bien pintada en el paso 2.
          if (seguidos.length || puntosSeguidos.length) {
            try {
              await cargarTodosElementos();
            } catch (e) {
              console.warn('[geometria] el refresco completo falló (la línea ya está pintada):', e);
            }
          }

          if (window.FTTHCarpetas && window.FTTHCarpetas.loadCarpetas) {
            window.FTTHCarpetas.loadCarpetas();
          }

          if (window.FTTHTipos) {
            window.FTTHTipos.showToast(
              `✓ Objeto ${nombre} #${etiqueta} movido` +
              (seguidos.length ? ` · ${seguidos.length} cable(s) siguieron al elemento` : '') +
              (puntosSeguidos.length ? ` · ${puntosSeguidos.length} elemento(s) anclado(s) reubicado(s)` : ''),
              'success');
          }
        } catch (err) {
          console.error('Error al mover elemento:', err);
          if (window.FTTHTipos) window.FTTHTipos.showToast('Error al mover: ' + err.message, 'error');
        }
        return;
      }

      // Caso 2: Modo Colocación Activo
      if (!estado.modoActivo) {
        // No hay nada pendiente: ni colocación ni "mover". Es un clic suelto en el mapa
        // (p. ej. el segundo clic de un doble clic, que MapLibre entrega como dos
        // 'click'). NO se resetea ningún modo aquí: el arrastre/movimiento ya terminó.
        console.log('Clic en el mapa sin modo activo: no hay nada que colocar ni mover');
        return;
      }
    
      // Marcar que MapLibre procesó este click
      maplibreClickHandled = true;
      setTimeout(() => { maplibreClickHandled = false; }, 100);

      const { categoria, tipoId, tipoNombre, color } = estado.modoActivo;
      console.log('Clic en mapa capturado (MapLibre):', { categoria, tipoId, tipoNombre, lng, lat });

      if (categoria === 'ducto' || categoria === 'cables') {
        let ptLng = lng;
        let ptLat = lat;
        let elemClicked = null;
        let pasoVertice = null;   // {poste:id} si el vértice es un poste, si no null

        if (categoria === 'cables') {
          const map = getMap();
          if (map) {
            let feat = e._layerFeature || null;
            if (!feat) {
              const bbox = [
                [e.point.x - 16, e.point.y - 16],
                [e.point.x + 16, e.point.y + 16]
              ];
              // El círculo o poste cuadrado está EXACTAMENTE en el punto del poste;
              // el ícono se dibuja por encima, así que se consultan las tres capas.
              const capasVecinas = [
                'ftth-puntos-layer',
                'ftth-cajas-mangas-layer',
                'ftth-postes-layer',
                'ftth-labels-layer',
                'ftth-cajas-mangas-labels-layer',
              ];
              if (map.getLayer('ftth-tiles-points-layer')) capasVecinas.push('ftth-tiles-points-layer');
              const nearby = map.queryRenderedFeatures(bbox, { layers: capasVecinas });
              // Si hay varias, se prefiere un poste o armario (es lo que ata el trazado)
              feat = nearby.find((f) => esCategoriaPoste((f.properties || {}).categoria)
                  || String((f.properties || {}).categoria).toLowerCase() === 'armario')
                  || nearby[0] || null;
            }

            if (feat && feat.properties) {
              const catClic = normalizarCategoriaMapa(feat.properties.categoria);
              const esPosteClic = esCategoriaPoste(catClic);
              if (esPosteClic || esCategoriaCajaManga(catClic) || ['odf', 'olt', 'armario'].includes(catClic)) {
                if (feat.geometry && feat.geometry.type === 'Point') {
                  ptLng = feat.geometry.coordinates[0];
                  ptLat = feat.geometry.coordinates[1];
                }
                if (estado.pendingLine.length === 0) {
                  // Primer clic: este objeto es el ORIGEN del cable
                  estado.modoActivo.nodoInicioId = feat.properties.id;
                  // Su categoría decide si el cable se ancla solo (poste/ODF/armario) o queda
                  // pendiente (caja): ver CATS_CAJA_TRAZO.
                  estado.modoActivo.nodoInicioCategoria = catClic;
                } else if (esPosteClic || catClic === 'armario') {
                  // El trazado YA venía andando: este objeto es un punto de paso
                  _recordarPoste(feat.properties.id);
                }
                // Confirmación visual: el objeto «recibe» el trazado
                _pulsarElemento(feat.properties.id);
                // El vértice es el elemento (poste o armario)
                if (esPosteClic || catClic === 'armario') pasoVertice = { poste: feat.properties.id };
              }
            }
          }
        }

        estado.pendingLine.push([ptLng, ptLat]);
        _recordarPaso(pasoVertice || { punto: [ptLng, ptLat] });
      
        if (estado.pendingLine.length === 1) {
          if (categoria === 'ducto') {
            showPlacementHint('Ducto: Clic para añadir puntos, doble clic para finalizar', 'ducto');
          } else {
            showPlacementHint('Cable: Clic en postes para trazar. Clic derecho en un poste → anclar/paso. Clic derecho en caja/manga → finalizar', 'cables');
          }
        }
        _updateDuctPreview();
        return;
      }

      // Colocar elemento puntual (se pinta al instante y se confirma con el servidor)
      colocarElemento(categoria, tipoId, tipoNombre, { lat, lon: lng }, color);
    }

    function handleMapDblClick(e) {
      if (!estado.modoActivo) return;
      e.preventDefault();
      if (estado.pendingLine.length < 2) {
        if (window.FTTHTipos) window.FTTHTipos.showToast('Se necesitan al menos 2 puntos para trazar', 'error');
        return;
      }
      const { categoria, tipoId, tipoNombre, color } = estado.modoActivo;

      if (categoria === 'cables') {
        finishCableTraceAtPoint([e.lngLat.lng, e.lngLat.lat]);
      } else {
        _removeDuctPreview();
        colocarDucto(tipoId, tipoNombre, [...estado.pendingLine], color);
        estado.pendingLine = [];
        desactivarModoColocacion();
      }
    }

    function handleMapMouseMove(e) {
      const map = getMap();
      if (!map) return;

      // A) Live line preview following cursor while tracing
      if (estado.modoActivo && (estado.modoActivo.categoria === 'ducto' || estado.modoActivo.categoria === 'cables') && estado.pendingLine.length > 0) {
        _updateDuctPreview([e.lngLat.lng, e.lngLat.lat]);
      }

      // B) Visual effect: scale up node icon 40% when cursor is over a box/manga/poste during cable tracing
      if (estado.modoActivo && estado.modoActivo.categoria === 'cables' && estado.pendingLine.length > 0) {
        const bbox = [
          [e.point.x - 14, e.point.y - 14],
          [e.point.x + 14, e.point.y + 14]
        ];
        const capasHover = [
          'ftth-labels-layer',
          'ftth-cajas-mangas-labels-layer',
          'ftth-cajas-mangas-layer',
          'ftth-postes-layer',
          'ftth-puntos-layer',
        ];
        if (map.getLayer('ftth-tiles-points-layer')) capasHover.push('ftth-tiles-points-layer');
        const nearby = map.queryRenderedFeatures(bbox, { layers: capasHover });
        const feat = nearby.length ? nearby[0] : null;

        if (feat && feat.properties) {
          const cat = normalizarCategoriaMapa(feat.properties.categoria);
          if (esCategoriaCajaManga(cat) || esCategoriaPoste(cat) || ['odf', 'olt', 'armario'].includes(cat)) {
            const fid = feat.id || feat.properties.id;
            if (hoveredNodeId !== fid) {
              if (hoveredNodeId !== null) {
                try { map.setFeatureState({ source: 'ftth-elementos', id: hoveredNodeId }, { hover: false }); } catch(err){}
              }
              hoveredNodeId = fid;
              try { map.setFeatureState({ source: 'ftth-elementos', id: hoveredNodeId }, { hover: true }); } catch(err){}
            }
            return;
          }
        }
      }

      if (hoveredNodeId !== null) {
        try { map.setFeatureState({ source: 'ftth-elementos', id: hoveredNodeId }, { hover: false }); } catch(err){}
        hoveredNodeId = null;
      }
    }

    function handleMapContextMenu(e) {
      if (!estado.modoActivo || estado.modoActivo.categoria !== 'cables' || estado.pendingLine.length === 0) return;
      if (estado.contextMenuHandled) {
        estado.contextMenuHandled = false;
        return;
      }
      finishCableTraceAtPoint([e.lngLat.lng, e.lngLat.lat]);
    }

    function _updateDuctPreview(mouseCoords) {
      d.updateDuctPreview(mouseCoords);
    }

    function _removeDuctPreview() {
      d.removeDuctPreview();
    }

    function _toast(msg, tipo, cat) {
      const t = window.FTTHTipos;
      if (t && t.showToast) t.showToast(msg, tipo, cat);
    }

    // ── Guardado en Base de Datos de Elementos ────────────────────────────────
    async function colocarElemento(categoria, tipoId, tipoNombre, { lat, lon }, color, posteRefId = null, extraInstProps = {}) {
      if (!window.currentProjectId) {
        _toast('Selecciona un proyecto primero.', 'warning');
        return;
      }

      // Sin plantilla (tipo) no se puede insertar: el backend exige tipo_id válido.
      if (!tipoId) {
        _toast('Elige una plantilla de tipo antes de colocar el objeto', 'error');
        desactivarModoColocacion();
        return;
      }

      const instProps = { ...extraInstProps };

      const body = {
        proyecto_id: Number(window.currentProjectId),
        tipo_id: tipoId,
        categoria: categoria,
        lat: Number(lat),
        lon: Number(lon),
        poste_ref_id: posteRefId ? Number(posteRefId) : null,
        propiedades_instancia: instProps,
      };

      // 1) PINTADO INMEDIATO (optimista): el objeto se ve en el mismo clic,
      //    sin esperar la ida y vuelta al servidor ni re-renderizar la capa.
      const provisional = _featureProvisional(categoria, tipoId, tipoNombre, color,
        { type: 'Point', coordinates: [Number(lon), Number(lat)] });
      provisional.properties.poste_ref_id = posteRefId ? Number(posteRefId) : null;
      provisional.properties.propiedades_instancia = instProps;
      const tempId = provisional.properties.id;
      _addFeatureToMap(provisional);

      // 2) QUEDA PENDIENTE: se pinta como provisional y el POST real lo hace el
      //    boton GUARDAR, con TODOS los objetos de esta sesion.
      _encolarPendiente(tempId, body, tipoNombre, null, null, color);
      loteColocado.push(tempId);
      const ancladoMsg = posteRefId ? ` (anclado al poste #${posteRefId})` : '';
      if (window.FTTHTipos) {
        window.FTTHTipos.showToast(`✓ ${tipoNombre} colocado${ancladoMsg} · pendiente de guardar`, 'success');
      }

      // Modo "UNO": se suelta el tipo y se muestra el resumen del lote.
      // Modo ilimitado: el resumen se actualiza en vivo y sigue la colocación.
      if (modoSimple) desactivarModoColocacion();
      else _avisarResumenColocacion('progreso', true);
    }

    async function colocarDucto(tipoId, tipoNombre, coords, color, cat_override = 'ducto',
                                nodoFinId = null, nodoInicioId = null, reserva_m = null,
                                postesIntermedios = [], rutaTrazo = [],
                                extremo_A_id = null, extremo_B_id = null,
                                reserva_A_m = 0, reserva_B_m = 0) {
      if (!window.currentProjectId) return;
      if (!tipoId) {
        if (window.FTTHTipos) window.FTTHTipos.showToast(`Elige una plantilla de tipo antes de dibujar el ${cat_override}`, 'error');
        return;
      }
      const propsInst = {};
      if (reserva_m !== null && reserva_m !== undefined && reserva_m !== '') {
        propsInst.reserva_m = reserva_m;
      }
      // Cable OZmap: extremos lógicos y reservas por extremo
      if (cat_override === 'cables') {
        if (extremo_A_id != null) propsInst.extremo_A_id = Number(extremo_A_id);
        if (extremo_B_id != null) propsInst.extremo_B_id = Number(extremo_B_id);
        if (reserva_A_m !== null && reserva_A_m !== undefined && reserva_A_m !== '') propsInst.reserva_A_m = Number(reserva_A_m);
        if (reserva_B_m !== null && reserva_B_m !== undefined && reserva_B_m !== '') propsInst.reserva_B_m = Number(reserva_B_m);
      }
      // Ruta física del cable, poste por poste y EN ORDEN de trazado (no se reordena
      // ni por id ni por posición): la usa el motor de fallas para saber por dónde va.
      if (Array.isArray(postesIntermedios) && postesIntermedios.length) {
        propsInst.postes_intermedios = postesIntermedios.map((n) => Number(n))
          .filter((n) => Number.isFinite(n));
      }
      // Ruta paso por paso (postes en vivo + puntos libres). Solo se guarda cuando el
      // trazado pasó por postes de verdad: así un trazado libre conserva sus
      // coordenadas tal cual y la geometría solo se recalcula donde hay poste.
      if (Array.isArray(postesIntermedios) && postesIntermedios.length
          && Array.isArray(rutaTrazo) && rutaTrazo.length >= 2) {
        propsInst.trazado_ruta = rutaTrazo;
      }
    
      // Log de navegador: deja ver, en vivo, qué se capturó en el trazado.
      console.log('[linea] guardando', cat_override, '→',
        'postes_intermedios=', propsInst.postes_intermedios || [],
        '| trazado_ruta=', propsInst.trazado_ruta || [],
        '| vertices=', (coords || []).length);

      const body = {
        proyecto_id: Number(window.currentProjectId),
        tipo_id: tipoId,
        categoria: cat_override,
        coords_json: coords,
        propiedades_instancia: propsInst,
      };

      // Pintado inmediato del trazo (sin esperar al servidor)
      const provisional = _featureProvisional(cat_override, tipoId, tipoNombre, color,
        { type: 'LineString', coordinates: coords });
      const tempId = provisional.properties.id;
      _addFeatureToMap(provisional);

      // Metadatos serializables: el borrador se puede reconstruir tras recargar.
      const meta = cat_override === 'cables'
        ? { cat: cat_override, nodoInicioId, nodoFinId }
        : null;

      _encolarPendiente(tempId, body,
        `${cat_override === 'cables' ? 'Cable' : 'Ducto'} "${tipoNombre}"`,
        cat_override === 'cables' ? _crearAlGuardarCable(meta) : null,
        meta,
        color);
      loteColocado.push(tempId);
      if (window.FTTHTipos) {
        window.FTTHTipos.showToast(`✓ ${cat_override === 'cables' ? 'Cable' : 'Ducto'} "${tipoNombre}" colocado · pendiente de guardar`, 'success');
      }

      // Modo "UNO": se suelta el tipo y se muestra el resumen del lote.
      // Modo ilimitado: el resumen se actualiza en vivo y sigue la colocación.
      if (modoSimple) desactivarModoColocacion();
      else _avisarResumenColocacion('progreso', true);
    }

    async function agregarObjetoAlPoste(categoriaTarget, posteId, geometry, reservaM) {
      let lat = null, lon = null;
      if (geometry && geometry.coordinates) {
        lon = Number(geometry.coordinates[0]);
        lat = Number(geometry.coordinates[1]);
      }
      if (!lat || !lon) {
        _toast('No se pudieron obtener las coordenadas del poste', 'error');
        return;
      }

      let tipos = [];
      if (window.FTTHTipos && window.FTTHTipos.getTipos) {
        tipos = await window.FTTHTipos.getTipos(categoriaTarget);
      }

      if (!tipos || !tipos.length) {
        if (window.FTTHTipos) {
          window.FTTHTipos.showToast(`Crea una plantilla de tipo para "${categoriaTarget}" primero.`, 'warning');
          window.FTTHTipos.openModal(categoriaTarget);
        }
        return;
      }

      const t = tipos[0];
      const color = t.color_mapa || (categoriaTarget === 'cajanap' ? '#0071e3' : (categoriaTarget === 'manga' ? '#9333ea' : '#f59e0b'));

      let extraProps = {};
      if (categoriaTarget === 'reserva') {
        let m = reservaM;
        if (m == null || !Number.isFinite(Number(m))) {
          const ui = window.ShadcnIslands;
          const resMStr = ui && typeof ui.prompt === 'function'
            ? await ui.prompt({
                title: 'Reserva de cable',
                label: 'Cantidad de metros de reserva en este poste (m):',
                initialValue: '10',
              })
            : null;
          if (resMStr === null) return;
          m = parseFloat(resMStr) || 10;
        }
        extraProps.reserva_m = Number(m);
      }

      await colocarElemento(categoriaTarget, t.id, t.nombre || t.nombre_id || categoriaTarget, { lat, lon }, color, posteId, extraProps);
    }

    function setModoSimple(soloUno) {
      modoSimple = !!soloUno;
    }

  // ── Cancelación de trazado (Escape) ──────────────────────────────────────
  function cancelarTrazadoCable() {
    if (!estado.modoActivo || estado.modoActivo.categoria !== 'cables') return;
    if (estado.pendingLine.length === 0) return;
    _removeDuctPreview();
    estado.pendingLine = [];
    estado.postesIntermedios = [];
    estado.rutaTrazo = [];
    desactivarModoColocacion();
    _toast('Trazado de cable cancelado', 'info');
  }

  // Escape en colocación: suelta el modo activo y cierra el lote actual.
  function cancelarColocacionPorEscape() {
    if (!estado.modoActivo) return false;
    desactivarModoColocacion();
    return true;
  }

  function estaMoviendo() {
    return Boolean(modoMover);
  }

  return {
    activarModoColocacion,
    desactivarModoColocacion,
    iniciarModoMoverElemento,
    handleMapClick,
    handleMapDblClick,
    handleMapMouseMove,
    handleMapContextMenu,
    finishCableTraceAtPoint,
    colocarElemento,
    colocarDucto,
    agregarObjetoAlPoste,
    setModoSimple,
    cancelarTrazadoCable,
    cancelarColocacionPorEscape,
    estaMoviendo,
  };
  }

  global.FTTHColocacionMapa = Object.freeze({ crear });
})(window);
