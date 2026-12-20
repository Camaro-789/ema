/**
 * host-legacy.js
 * Puente mínimo del host clásico:
 *  - panel técnico de objetos (abrir/cerrar, modo ilimitado, GUARDAR y badge);
 *  - chrome del fallback DOM de propiedades y utilidades de resize de ventanas.
 *
 * El resto de responsabilidades ya viven en islas React/tokens:
 * sidebar unificada (ui-sidebar.js), personalización de colores/etiquetas
 * (PersonalizacionIsland), dashboard/CRM (DashboardIsland) y el inspector de
 * propiedades/fibra (islas shadcn).
 */
(() => {
  'use strict';

  // -- Panel tecnico de objetos: barra recogida, modo ilimitado y GUARDAR ----
  let _panelAbierto = false;    // la barra arranca recogida: solo se ve el boton (+)
  let _ilimitado = null;        // null = ninguno seleccionado; true = ∞ Varios; false = uno solo
  let _pendientesPanel = 0;     // ultima cuenta de pendientes que anuncio el mapa

  function techHint(msg) {
    const el = document.getElementById('techHint');
    if (el) el.textContent = msg;
  }

  // Limpia el modo de colocacion: ni (+) ni (∞) quedan marcados como activos
  function resetModoPanel() {
    _ilimitado = null;
    const celda = document.getElementById('techIlimitado');
    if (celda) celda.classList.remove('active');
    // Por defecto: UNA colocación. Ilimitado solo si el usuario lo elige.
    if (window.FTTHMapa && FTTHMapa.setModoSimple) FTTHMapa.setModoSimple(true);
  }

  // (+) recoge / despliega la barra horizontal con todos los elementos
  function togglePanelObjetos() {
    const panel = document.getElementById('techPanel');
    if (!panel) return;
    _panelAbierto = !_panelAbierto;
    panel.classList.toggle('min', !_panelAbierto);
    if (_panelAbierto) {
      techHint(_ilimitado === true
        ? 'Ilimitados: elige un tipo y sigue haciendo clic en el mapa'
        : _ilimitado === false
          ? 'Uno solo: elige un tipo y se coloca un objeto'
          : 'Elige modo: ∞ Varios o una sola colocación');
    } else {
      // Al cerrar el panel sin guardar: resetear el modo
      resetModoPanel();
      techHint('Pulsa + para agregar objetos');
    }
  }

  // Elegir tipo: el resaltado negro de la celda lo hace FTTHMapa.seleccionarObjeto
  function elegirObjetoPanel(categoria) {
    if (window.FTTHMapa && FTTHMapa.seleccionarObjeto) FTTHMapa.seleccionarObjeto(categoria);
  }

  // (infinito): encendido = ilimitados · apagado = se coloca uno y se suelta el tipo
  function aplicarIlimitado() {
    if (_ilimitado === null) return;  // sin modo seleccionado: no tocar nada
    if (window.FTTHMapa && FTTHMapa.setModoSimple) FTTHMapa.setModoSimple(!_ilimitado);
    const celda = document.getElementById('techIlimitado');
    if (celda) celda.classList.toggle('active', _ilimitado);
  }

  function toggleIlimitado() {
    _ilimitado = (_ilimitado !== true);  // null/false → true; true → false
    aplicarIlimitado();
    techHint(_ilimitado
      ? 'Ilimitados: sigue colocando el mismo tipo hasta que lo sueltes'
      : 'Uno solo: se coloca un objeto y se suelta el tipo');
  }

  // GUARDAR: manda al servidor TODO lo que quedo pendiente en esta sesion
  async function guardarObjetosDock() {
    if (window.FTTHMapa && FTTHMapa.guardarObjetos) {
      await FTTHMapa.guardarObjetos();
    }
    // Tras guardar: cerrar la barra y resetear modo
    const panel = document.getElementById('techPanel');
    if (panel) panel.classList.add('min');
    _panelAbierto = false;
    resetModoPanel();
    techHint('Pulsa + para agregar objetos');
  }

  // El mapa avisa cuantos objetos estan pendientes: badge y boton encendido
  document.addEventListener('ftth-pendientes', (ev) => {
    _pendientesPanel = Number(ev.detail && ev.detail.n) || 0;
    const boton = document.getElementById('techGuardar');
    const badge = document.getElementById('techBadge');
    const badgeMin = document.getElementById('techBadgeMin');
    if (badge) {
      badge.textContent = String(_pendientesPanel);
      badge.style.display = _pendientesPanel > 0 ? 'flex' : 'none';
    }
    if (badgeMin) {
      badgeMin.textContent = String(_pendientesPanel);
      badgeMin.classList.toggle('mostrar', _pendientesPanel > 0);
    }
    if (boton) {
      boton.classList.toggle('ready', _pendientesPanel > 0);
      boton.classList.toggle('disabled', _pendientesPanel === 0);
    }
    if (_pendientesPanel > 0) {
      techHint(`${_pendientesPanel} objeto(s) sin guardar · pulsa + y luego GUARDAR`);
    }
  });

  // El modo arranca sin seleccionar: el usuario elige en cada apertura del panel

  // Contratos globales vivos que consume ui-acciones.js (delegación data-action)
  window.togglePanelObjetos = togglePanelObjetos;
  window.elegirObjetoPanel = elegirObjetoPanel;
  window.toggleIlimitado = toggleIlimitado;
  window.guardarObjetosDock = guardarObjetosDock;


  document.addEventListener('DOMContentLoaded', () => {
    FTTHTipos.init();
    FTTHCarpetas.init();
    if (window.FTTHPersonalizacion && typeof FTTHPersonalizacion.init === 'function') FTTHPersonalizacion.init();

    const tryInitMapa = () => {
      if (window.map && typeof window.map.isStyleLoaded === 'function' && window.map.isStyleLoaded()) {
        FTTHMapa.init();
      } else {
        setTimeout(tryInitMapa, 200);
      }
    };
    tryInitMapa();

    document.getElementById('btn-close-properties')?.addEventListener('click', () => {
      document.getElementById('element-properties-modal').classList.add('hidden');
    });

    // Conexiones del nuevo modal de propiedades avanzado
    const propSaveBtn = document.getElementById('prop-btn-save');
    if (propSaveBtn) propSaveBtn.addEventListener('click', () => FTTHMapa.guardarPropiedadesElemento());
    const propCloseBtn = document.getElementById('prop-btn-close');
    if (propCloseBtn) propCloseBtn.addEventListener('click', () => document.getElementById('element-properties-modal').classList.add('hidden'));

    let isPropCardMaximized = false;
    let prevPropCardStyle = null;
    const propCardEl = document.getElementById('prop-modal-container');
    document.getElementById('prop-btn-expand')?.addEventListener('click', () => {
      if (!propCardEl) return;
      isPropCardMaximized = !isPropCardMaximized;
      if (isPropCardMaximized) {
        prevPropCardStyle = {
          width: propCardEl.style.width,
          height: propCardEl.style.height,
          maxWidth: propCardEl.style.maxWidth,
          maxHeight: propCardEl.style.maxHeight,
          borderRadius: propCardEl.style.borderRadius
        };
        propCardEl.style.transition = 'none';
        propCardEl.style.width = 'calc(100vw - 20px)';
        propCardEl.style.height = 'calc(100vh - 20px)';
        propCardEl.style.maxWidth = '100vw';
        propCardEl.style.maxHeight = '100vh';
        propCardEl.style.borderRadius = '8px';
      } else if (prevPropCardStyle) {
        propCardEl.style.transition = 'none';
        propCardEl.style.width = prevPropCardStyle.width || '';
        propCardEl.style.height = prevPropCardStyle.height || '';
        propCardEl.style.maxWidth = prevPropCardStyle.maxWidth || '';
        propCardEl.style.maxHeight = prevPropCardStyle.maxHeight || '';
        propCardEl.style.borderRadius = prevPropCardStyle.borderRadius || '';
      }
      if (window.FTTHMapa && typeof window.FTTHMapa.placePropIndicator === 'function') {
        window.FTTHMapa.placePropIndicator();
      }
    });

    // Pesta�as del modal de propiedades
    document.querySelectorAll('.prop-tab-button').forEach(btn => {
      btn.addEventListener('click', () => FTTHMapa.switchPropTab(btn.dataset.propTab));
    });

    // Sin desenfoque de mapa y redimensionamiento hasta -80% (20% mínimo) para todas las ventanas emergentes
    (function initGlobalPopupResize80() {
      const styleEl = document.createElement('style');
      styleEl.id = 'global-no-blur-resize80-style';
      styleEl.textContent = `
        *, *::before, *::after {
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        #pop-papel-modal,
        #element-properties-modal,
        #armario-props-modal,
        #tipos-modal,
        #personalizacion-modal,
        #etiquetas-modal,
        #colores-modal,
        #dashboard-modal {
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        #oz-v7-main-win,
        #prop-modal-container,
        #fsi-aside,
        #ffi-aside,
        #armario-props-card,
        .tipos-modal-content,
        .pers-modal-content {
          min-width: 180px !important;
          min-height: 120px !important;
        }
        .agy-uni-resizer { position: absolute; z-index: 99999; touch-action: none; }
        .agy-uni-resizer-n  { top: -6px; left: 10px; right: 10px; height: 11px; cursor: ns-resize; }
        .agy-uni-resizer-s  { bottom: -6px; left: 10px; right: 10px; height: 11px; cursor: ns-resize; }
        .agy-uni-resizer-e  { top: 10px; bottom: 10px; right: -6px; width: 11px; cursor: ew-resize; }
        .agy-uni-resizer-w  { top: 10px; bottom: 10px; left: -6px; width: 11px; cursor: ew-resize; }
        .agy-uni-resizer-ne { top: -7px; right: -7px; width: 14px; height: 14px; cursor: nesw-resize; }
        .agy-uni-resizer-nw { top: -7px; left: -7px; width: 14px; height: 14px; cursor: nwse-resize; }
        .agy-uni-resizer-se { bottom: -7px; right: -7px; width: 14px; height: 14px; cursor: nwse-resize; }
        .agy-uni-resizer-sw { bottom: -7px; left: -7px; width: 14px; height: 14px; cursor: nesw-resize; }
      `;
      document.head.appendChild(styleEl);

      function attachResizersToPopup(winEl) {
        if (!winEl || winEl.__agyResize80Attached || winEl.id === 'oz-v7-main-win') return;
        winEl.__agyResize80Attached = true;
        const pos = getComputedStyle(winEl).position;
        if (pos === 'static') winEl.style.position = 'relative';
        ['n','s','e','w','ne','nw','se','sw'].forEach(dir => {
          const h = document.createElement('div');
          h.className = `agy-uni-resizer agy-uni-resizer-${dir}`;
          h.dataset.uniResize = dir;
          winEl.appendChild(h);
          h.addEventListener('pointerdown', e => {
            e.preventDefault();
            e.stopPropagation();
            const startRect = winEl.getBoundingClientRect();
            const startX = e.clientX;
            const startY = e.clientY;
            const minW = Math.max(180, Math.round(window.innerWidth * 0.18));
            const minH = Math.max(120, Math.round(window.innerHeight * 0.18));
            try { h.setPointerCapture(e.pointerId); } catch (_) {}
            const onMove = ev => {
              const dx = ev.clientX - startX;
              const dy = ev.clientY - startY;
              let newW = startRect.width;
              let newH = startRect.height;
              if (dir.includes('e')) newW = startRect.width + dx;
              if (dir.includes('w')) newW = startRect.width - dx;
              if (dir.includes('s')) newH = startRect.height + dy;
              if (dir.includes('n')) newH = startRect.height - dy;
              newW = Math.max(minW, Math.min(window.innerWidth - 10, Math.round(newW)));
              newH = Math.max(minH, Math.min(window.innerHeight - 10, Math.round(newH)));
              winEl.style.width = `${newW}px`;
              winEl.style.height = `${newH}px`;
              winEl.style.maxWidth = '100vw';
              winEl.style.maxHeight = '100vh';
            };
            const onUp = ev => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              try { h.releasePointerCapture(ev.pointerId); } catch (_) {}
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          });
        });
      }

      const selectors = '#prop-modal-container, #fsi-aside, #ffi-aside, #armario-props-card, .tipos-modal-content, .pers-modal-content';
      const scanPopups = () => document.querySelectorAll(selectors).forEach(attachResizersToPopup);
      scanPopups();
      new MutationObserver(scanPopups).observe(document.body, { childList: true, subtree: true });
    })();
  });
})();
