/**
 * entrada.js — Punto de entrada para el POP Nativo.
 * Redirige la apertura de armarios hacia el motor nativo v25 (v25-nativo.js).
 */
import { abrirArmarioNativo, cerrarArmarioNativo } from './v25-nativo.js?v=202611272055';

let contenedorId = null;

export function aviso(mensaje, tipo = 'error') {
  console.warn('[pop]', mensaje);
}

export async function abrir(contenedor, opciones = {}) {
  contenedorId = Number(contenedor);
  const cat = String(opciones.categoria || '').toLowerCase();
  if (cat === 'armario' || !opciones.categoria) {
    abrirArmarioNativo(contenedorId, opciones);
    return { contenedorId, revision: 1 };
  }
  if (window.FTTHPopPapel && typeof window.FTTHPopPapel.abrir === 'function') {
    return window.FTTHPopPapel.abrir(contenedorId, opciones);
  }
  return { contenedorId, revision: 1 };
}

export function cerrar() {
  cerrarArmarioNativo();
}

window.POPNativo = { abrir, cerrar, aviso };
window.abrirPopNativo = abrir;

function hookPopPapel() {
  if (window.FTTHPopPapel && typeof window.FTTHPopPapel.abrir === 'function' && !window.FTTHPopPapel.__nativoHooked) {
    const origAbrir = window.FTTHPopPapel.abrir;
    window.FTTHPopPapel.abrir = function (id, opciones) {
      const cat = String((opciones && opciones.categoria) || '').toLowerCase();
      if (window.FTTH_FLAGS && window.FTTH_FLAGS.pop_nativo_en_armario && cat === 'armario') {
        return abrir(id, opciones);
      }
      return origAbrir.apply(this, arguments);
    };
    window.FTTHPopPapel.__nativoHooked = true;
  }
}

hookPopPapel();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', hookPopPapel);
} else {
  setTimeout(hookPopPapel, 100);
}
