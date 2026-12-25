/**
 * ftth-categorias.js
 * Fuente UNICA de familias de categorias del mapa FTTH.
 *
 * Cargado antes de ftth-mapa.js y ftth-carpetas.js. Cualquier capa, filtro de
 * Carpetas, tooltip o render que necesite agrupar categorias debe consumir
 * `window.FTTHCategoriasMapa` en vez de duplicar listas.
 */
(function (global) {
  'use strict';

  const POSTE = Object.freeze(['poste', 'postes', 'post', 'pole', 'poles']);
  const CAJA_MANGA = Object.freeze([
    'cajanap', 'caja', 'cajas', 'nap', 'caja-nap', 'caja_nap', 'cto',
    'manga', 'mangas',
  ]);
  const OTROS_NODOS = Object.freeze([
    'odf', 'olt', 'armario', 'splitter', 'fusion', 'reserva', 'luminaria', 'switches',
  ]);

  function normalizar(categoria) {
    return String(categoria || '').trim().toLowerCase();
  }

  function esPoste(categoria) {
    return POSTE.includes(normalizar(categoria));
  }

  function esCajaManga(categoria) {
    return CAJA_MANGA.includes(normalizar(categoria));
  }

  /** Expresion MapLibre: categoria (sin distinguir mayusculas) dentro del grupo. */
  function filtroEn(categorias) {
    return ['in', ['downcase', ['get', 'categoria']], ['literal', Array.from(categorias)]];
  }

  /** Expresion MapLibre: categoria fuera del grupo. */
  function filtroFuera(categorias) {
    return ['!', ['in', ['downcase', ['get', 'categoria']], ['literal', Array.from(categorias)]]];
  }

  global.FTTHCategoriasMapa = Object.freeze({
    poste: POSTE,
    cajaManga: CAJA_MANGA,
    otrosNodos: OTROS_NODOS,
    normalizar: normalizar,
    esPoste: esPoste,
    esCajaManga: esCajaManga,
    filtroEn: filtroEn,
    filtroFuera: filtroFuera,
  });
})(ctx.modules);
