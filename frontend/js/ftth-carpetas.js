/**
 * ftth-carpetas.js — puente delgado de compatibilidad.
 *
 * El panel derecho de capas/carpetas es la isla React `LayersIsland`
 * (ui/src/islands/LayersIsland.tsx): render, drag & drop, orden, filtro y
 * aplicación de filtros al mapa viven allí. Este archivo ya NO construye DOM ni
 * guarda un árbol paralelo: solo conserva el contrato global `window.FTTHCarpetas`
 * que consumen scripts legacy y pruebas.
 */
(() => {
  'use strict';

  const EMPTY = Object.freeze({ carpetas: [], sinAsignar: [] });
  const island = () => window.FTTHLayersIsland;

  function init() {
    // La isla React se monta y carga sus capas al iniciar; se conserva el hook.
    return island()?.loadCarpetas?.();
  }

  function loadCarpetas() {
    return island()?.loadCarpetas?.() ?? Promise.resolve(EMPTY);
  }

  function getPayload() {
    return island()?.getPayload?.() ?? EMPTY;
  }

  function updateMapFilter() {
    return island()?.applyMapFilter?.() ?? false;
  }

  function togglePanel() {
    const api = island();
    if (api?.toggle) api.toggle();
  }

  function open() {
    island()?.open?.();
  }

  function close() {
    island()?.close?.();
  }

  window.FTTHCarpetas = {
    init,
    loadCarpetas,
    getPayload,
    updateMapFilter,
    togglePanel,
    open,
    close,
  };
})();
