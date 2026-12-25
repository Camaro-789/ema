/**
 * ftth-seleccion-elemento.js
 * Selección de elementos en el mapa: popup de propiedades, menú contextual,
 * apertura de diagramas y resaltado con pulso azul.
 *
 * Se carga antes de ftth-mapa.js y se instancia con `crear(deps)`; todas las
 * dependencias del host (features, parser, islas, acciones) se inyectan para
 * mantener `window.FTTHMapa` como contrato público.
 */
(function (global) {
  'use strict';

  function crear(deps) {
    const d = deps || {};
    const getFeatures = () => (d.getFeatures ? d.getFeatures() : []);

    function anchoPanelDerechoMapa() {
      const panel = document.querySelector('[data-shell="panel"]')
        || document.querySelector('.inspector-root.active .inspector');
      if (!panel || !panel.getBoundingClientRect) return 0;
      try {
        const rect = panel.getBoundingClientRect();
        const w = Number(rect.width) || 0;
        if (w <= 0 || rect.right < window.innerWidth - 40) return 0;
        return Math.min(Math.round(w) + 16, Math.round(window.innerWidth * 0.55));
      } catch (_) {
        return 0;
      }
    }

    /** Centra el mapa en un elemento, compensa panel derecho y lanza pulso azul doble. */
    async function resaltarElemento(id) {
      const map = d.getMap();
      if (!map || id == null) return;
      const numId = Number(id);
      if (!Number.isFinite(numId)) return;

      let feat = getFeatures().find(
        f => f && (Number(f.id) === numId || (f.properties && Number(f.properties.id) === numId))
      );
      if (!feat) {
        try {
          const res = await fetch(d.apiUrl(`/api/elementos/${numId}`));
          if (res.ok) feat = await res.json();
        } catch (e) {
          console.warn('[FTTHMapa] No se pudo cargar elemento para resaltar:', e);
        }
      }
      if (!feat || !feat.geometry) return;

      let center = null;
      if (feat.geometry.type === 'Point' && Array.isArray(feat.geometry.coordinates)) {
        center = feat.geometry.coordinates;
      } else if (feat.geometry.type === 'LineString' && Array.isArray(feat.geometry.coordinates)) {
        const pts = feat.geometry.coordinates;
        center = pts[Math.floor(pts.length / 2)];
      }
      if (!center || center.length < 2) return;
      const coord = [Number(center[0]), Number(center[1])];
      if (!Number.isFinite(coord[0]) || !Number.isFinite(coord[1])) return;

      const padRight = anchoPanelDerechoMapa();
      map.easeTo({
        center: coord,
        duration: 650,
        padding: { top: 40, bottom: 40, left: 40, right: padRight },
        essential: true,
      });
      d.lanzarPulso(`ruta:${numId}`, coord, 1500);
    }

    function textoPuntosRuta(postesIntermedios) {
      if (!Array.isArray(postesIntermedios) || !postesIntermedios.length) return '';
      return postesIntermedios
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n))
        .join(', ');
    }

    function diagramaHabilitado() {
      return !(window.FTTH_FLAGS && window.FTTH_FLAGS.pop_v25_enabled === false);
    }

    const CATEGORIAS_CON_DIAGRAMA = ['cajanap', 'manga', 'odf', 'armario', 'olt', 'splitter', 'fusion'];

    function tieneDiagrama(categoria) {
      if (!diagramaHabilitado()) return false;
      return CATEGORIAS_CON_DIAGRAMA.includes(String(categoria || '').toLowerCase());
    }

    function showPropertiesPopup(feature, lngLat) {
      const props = (feature && feature.properties) || {};
      const cat = props.categoria || 'elemento';
      const id = props.id;
      const numero = props.numero != null ? props.numero : id;
      const instProps = d.parseInstProps(props.propiedades_instancia);
      const tipoProps = d.parseInstProps(props.propiedades_tipo);
      const nombre = instProps.nombre || instProps.name || props.tipo_nombre || cat;

      let latNum = lngLat && lngLat.lat != null ? Number(lngLat.lat) : null;
      let lngNum = lngLat && lngLat.lng != null ? Number(lngLat.lng) : null;
      if (feature && feature.geometry && feature.geometry.type === 'Point' && Array.isArray(feature.geometry.coordinates)) {
        lngNum = Number(feature.geometry.coordinates[0]);
        latNum = Number(feature.geometry.coordinates[1]);
      }
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return;

      const estadoTexto = props.estado_label || props.estado_implantacion || 'Implantado';
      const estadoColor = props.estado_color || props.color || '#10b981';

      const tipoHub = instProps.tipo_hub || instProps.nivel || tipoProps.nivel || '';
      const tipoHubTexto = (tipoHub && typeof tipoHub === 'string')
        ? tipoHub.replace(/_/g, ' ').toUpperCase()
        : '';

      let tags = [];
      if (Array.isArray(instProps.etiquetas)) tags = [...instProps.etiquetas];
      else if (typeof instProps.etiquetas === 'string' && instProps.etiquetas.trim()) tags = instProps.etiquetas.split(',').map(s => s.trim()).filter(Boolean);
      else if (typeof instProps.etiqueta === 'string' && instProps.etiqueta.trim()) tags = instProps.etiqueta.split(',').map(s => s.trim()).filter(Boolean);

      const obs = (instProps.observaciones || instProps.notes || '').trim();
      const tieneObs = obs && obs.toLowerCase() !== 'sin descripción' && obs.toLowerCase() !== 'sin descripcion';
      const tagCols = (props && props.etiquetas_colores) || (instProps && instProps.etiquetas_colores) || {};

      const islands = d.getIslands();
      if (!islands || typeof islands.openMapPropertiesPopup !== 'function') return;
      islands.openMapPropertiesPopup({
        id,
        cat,
        nombre,
        numero,
        estadoTexto,
        estadoColor,
        tipoHubTexto,
        coordsLabel: `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`,
        tags: tags.map(t => ({
          label: t,
          color: tagCols[t] || (d.getColorEtiquetaModal && d.getColorEtiquetaModal(t)) || '#0284c7',
        })),
        obs: tieneObs ? obs : '',
        hasDiagram: tieneDiagrama(cat),
        tipoNombre: props.tipo_nombre || cat,
        lng: lngNum,
        lat: latNum,
      });
    }

    function abrirDiagramaGlobal(id, categoria, tipoNombre) {
      if (!diagramaHabilitado()) return;
      const catLower = String(categoria || '').toLowerCase();
      if (catLower === 'armario' && window.POPNativo && typeof window.POPNativo.abrir === 'function') {
        window.POPNativo.abrir(id, { categoria, tipoNombre });
        return;
      }
      if (['cajanap', 'manga', 'armario'].includes(catLower)) {
        if (window.FTTHPopPapel && window.FTTHPopPapel.abrir) {
          window.FTTHPopPapel.abrir(id, { categoria, tipoNombre });
        } else {
          const msg = 'El visor de diagramas no se cargó. Recarga con Ctrl+Shift+R y revisa la consola.';
          if (window.FTTHTipos && window.FTTHTipos.showToast) window.FTTHTipos.showToast(msg, 'error');
          else console.error('[diagrama]', msg);
        }
        return;
      }
      if (window.FTTHDiagrama && window.FTTHDiagrama.abrir) {
        window.FTTHDiagrama.abrir(id, { categoria, tipoNombre });
      }
    }

    async function abrirDiagramaDelElemento(props, geometry) {
      if (!props || !tieneDiagrama(props.categoria)) return false;

      const esProvisional = (typeof props.id === 'string' && props.id.startsWith('tmp-')) || props.pendiente;
      let targetId = props.id;
      const pendientes = d.getPendientes ? (d.getPendientes() || []) : [];
      if (esProvisional || pendientes.length > 0) {
        if (window.FTTHTipos) window.FTTHTipos.showToast('Guardando elementos para abrir el diagrama...', 'info');
        await d.guardarObjetos();
        const featActual = getFeatures().find(f => f && f.properties && (
          f.properties.id === targetId ||
          (f.properties.categoria === props.categoria && f.properties.poste_ref_id === props.poste_ref_id)
        ));
        if (featActual && featActual.properties && typeof featActual.properties.id === 'number') {
          targetId = featActual.properties.id;
          props = featActual.properties;
        }
      }

      const catLower = String(props.categoria || '').toLowerCase();
      if (catLower === 'armario' && window.POPNativo && typeof window.POPNativo.abrir === 'function') {
        window.POPNativo.abrir(targetId, {
          categoria: props.categoria,
          tipoNombre: props.tipo_nombre,
        });
        return true;
      }
      if (window.FTTHDiagrama && window.FTTHDiagrama.abrir) {
        if (['cajanap', 'manga', 'armario'].includes(catLower)
            && window.FTTHPopPapel && window.FTTHPopPapel.abrir) {
          window.FTTHPopPapel.abrir(targetId, {
            categoria: props.categoria,
            tipoNombre: props.tipo_nombre,
          });
          return true;
        }
        window.FTTHDiagrama.abrir(targetId, {
          categoria: props.categoria,
          tipoNombre: props.tipo_nombre,
        });
        return true;
      }
      d.showPropertiesModal(props, geometry);
      return false;
    }

    function showContextMenu(clientPt, lngLat) {
      const ctxFeature = d.getCtxFeature ? d.getCtxFeature() : null;
      if (!ctxFeature || !ctxFeature.properties) return;
      const props = ctxFeature.properties || {};
      const cat = String(props.categoria || 'elemento').toLowerCase();
      const islands = d.getIslands();
      if (islands && typeof islands.openMapContextMenu === 'function') {
        islands.openMapContextMenu({
          x: clientPt.x,
          y: clientPt.y,
          lngLat,
          feature: ctxFeature,
          relatedFeature: null,
          hasDiagram: tieneDiagrama(cat),
        });
      }
    }

    /** Ejecuta una acción elegida en MapContextMenuIsland. */
    function ejecutarAccionContextMenu(action, id, extra) {
      const ctxFeature = d.getCtxFeature ? d.getCtxFeature() : null;
      const feature = getFeatures().find(f => f && f.properties && String(f.properties.id) === String(id))
        || (ctxFeature && ctxFeature.properties && String(ctxFeature.properties.id) === String(id) ? ctxFeature : null)
        || ctxFeature;
      const props = (feature && feature.properties) || {};
      const cat = String(props.categoria || 'elemento').toLowerCase();
      const instProps = d.parseInstProps(props.propiedades_instancia);
      const numero = props.numero || props.id || id;
      const geometria = (d.geometriaCompleta && d.geometriaCompleta(id)) || (feature && feature.geometry);

      if (action === 'delete') {
        d.eliminarElemento(id, props.tipo_nombre || cat, numero);
      } else if (action === 'diagrama') {
        abrirDiagramaDelElemento(props, geometria);
      } else if (action === 'properties') {
        d.showPropertiesModal(props, geometria);
      } else if (action === 'move') {
        if (feature) d.iniciarModoMover(feature);
      } else if (action === 'add-caja') {
        d.agregarObjetoAlPoste('cajanap', id, feature && feature.geometry);
      } else if (action === 'add-manga') {
        d.agregarObjetoAlPoste('manga', id, feature && feature.geometry);
      } else if (action === 'add-reserva') {
        d.agregarObjetoAlPoste('reserva', id, feature && feature.geometry, extra && extra.reserva_m);
      } else if (action === 'cable-extremos') {
        d.abrirModalExtremosCable(props, instProps);
      } else if (action === 'cable-otdr') {
        d.abrirModalOtdrCable(props, instProps);
      }
    }

    return {
      resaltarElemento,
      textoPuntosRuta,
      showPropertiesPopup,
      diagramaHabilitado,
      tieneDiagrama,
      abrirDiagramaGlobal,
      abrirDiagramaDelElemento,
      showContextMenu,
      ejecutarAccionContextMenu,
      anchoPanelDerechoMapa,
    };
  }

  global.FTTHSeleccionMapa = Object.freeze({ crear });
})(window);
