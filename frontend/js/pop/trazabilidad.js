/**
 * trazabilidad.js — Recorridos del POP (Fase 4).
 *
 * Construye las "cadenas" a partir de las conexiones que devuelve el servidor:
 * hilo ↔ hilo (paso) e hilo ↔ puerto (conector). Cada cadena es una lista de
 * puntos (para la linterna) y las conexiones que la forman (para iluminarlas).
 */
function claveHilo(fibraId) {
  return `H:${fibraId}`;
}

function clavePuerto(puertoId) {
  return `P:${puertoId}`;
}

/** Devuelve [{ id, puntos: [...], conexiones: [...] }] a partir de las conexiones. */
export function cadenas(diagrama) {
  const conexiones = diagrama.conexiones || [];
  const cables = diagrama.cables || [];
  const puertos = diagrama.puertos || [];
  const dispositivos = diagrama.dispositivos || [];

  const nombreHilo = (id) => {
    for (const cable of cables) {
      const hilo = (cable.hilos && cable.hilos.items ? cable.hilos.items : []).find((h) => Number(h.fibra_id) === Number(id));
      if (hilo) return { cable: cable.nombre, hilo: hilo.nombre || `H${hilo.numero || ''}`, cable_id: cable.id };
    }
    return { cable: `Cable #${id}`, hilo: `Hilo #${id}`, cable_id: null };
  };
  const nombrePuerto = (id) => {
    const puerto = puertos.find((p) => Number(p.id) === Number(id));
    if (!puerto) return { equipo: 'Equipo', puerto: `#${id}`, dispositivo_id: null };
    const equipo = dispositivos.find((d) => Number(d.id) === Number(puerto.dispositivo_id));
    const eqNom = equipo ? (equipo.nombre || equipo.tipo.toUpperCase()) : 'Equipo';
    const pEtiqueta = puerto.etiqueta || (puerto.numero ? `P${puerto.numero}` : `#${id}`);
    return {
      equipo: eqNom,
      puerto: pEtiqueta,
      dispositivo_id: puerto.dispositivo_id,
    };
  };

  const adyacencia = new Map();
  const unir = (a, b) => {
    if (!adyacencia.has(a)) adyacencia.set(a, []);
    if (!adyacencia.has(b)) adyacencia.set(b, []);
    adyacencia.get(a).push(b);
    adyacencia.get(b).push(a);
  };
  conexiones.forEach((conexion) => {
    let a = null;
    if (conexion.puerto_origen_id) {
      a = clavePuerto(conexion.puerto_origen_id);
    } else if (conexion.fibra_a_id && Number(conexion.fibra_a_id) < 0) {
      a = clavePuerto(-Number(conexion.fibra_a_id));
    } else if (conexion.fibra_a_id) {
      a = claveHilo(conexion.fibra_a_id);
    }

    let b = null;
    if (conexion.puerto_id) {
      b = clavePuerto(conexion.puerto_id);
    } else if (conexion.fibra_b_id && Number(conexion.fibra_b_id) < 0) {
      b = clavePuerto(-Number(conexion.fibra_b_id));
    } else if (conexion.fibra_b_id) {
      b = claveHilo(conexion.fibra_b_id);
    }

    if (a && b) unir(a, b);
  });

  const visitados = new Set();
  const resultado = [];
  let numero = 0;
  const nodos = [...adyacencia.keys()];
  nodos.forEach((inicio) => {
    if (visitados.has(inicio)) return;
    const cola = [inicio];
    const cadena = [];
    visitados.add(inicio);
    while (cola.length) {
      const actual = cola.shift();
      cadena.push(actual);
      (adyacencia.get(actual) || []).forEach((vecino) => {
        if (!visitados.has(vecino)) {
          visitados.add(vecino);
          cola.push(vecino);
        }
      });
    }
    const puntos = cadena.map((clave, indice) => {
      if (clave.startsWith('H:')) {
        const datos = nombreHilo(Number(clave.slice(2)));
        return { clave, tipo: 'HILO', id: Number(clave.slice(2)), etiqueta: `${datos.cable} · ${datos.hilo}`, x: 120, y: 120 + indice * 30 };
      }
      const datos = nombrePuerto(Number(clave.slice(2)));
      return { clave, tipo: 'PUERTO', id: Number(clave.slice(2)), etiqueta: `${datos.equipo} · ${datos.puerto}`, x: 420, y: 120 + indice * 30 };
    });
    numero += 1;
    resultado.push({
      id: `cadena-${numero}`,
      etiqueta: puntos.map((p) => p.etiqueta).slice(0, 3).join(' → '),
      puntos,
      nodos: cadena,
    });
  });
  return resultado;
}

/** Resumen legible de una cadena (para el aviso de la linterna). */
export function resumen(cadena) {
  if (!cadena || !cadena.puntos.length) return 'Sin trazabilidad';
  return `${cadena.puntos.length} puntos · ${cadena.etiqueta}`;
}
