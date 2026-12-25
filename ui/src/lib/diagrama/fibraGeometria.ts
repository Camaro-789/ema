/**
 * fibraGeometria.ts
 * Helpers puros de geometría y recorrido de fibra óptica: distancia Haversine,
 * normalización de trazado, selección de geometría lineal y reconciliación de
 * postes_intermedios / trazado_ruta / poste_ref_id.
 *
 * Migrado desde `frontend/js/diagrama/ftth-fibra-geometria.js`.
 * Sin DOM ni red: apto para pruebas unitarias fuera del navegador (Node 24).
 */

export interface FibraObjetoProps {
  id?: number | string
  numero?: number | string
  categoria?: string
  tipo_nombre?: string
  poste_ref_id?: number | string | null
  pendiente?: boolean
  propiedades_instancia?: string | Record<string, unknown> | null
  [key: string]: unknown
}

export interface FibraGeometry {
  type?: string
  coordinates?: unknown
}

export interface FibraFeature {
  id?: number | string
  geometry?: FibraGeometry | null
  properties?: FibraObjetoProps | null
}

export interface RutaTrazoPaso {
  poste?: number | string | null
  punto?: readonly number[]
}

export interface NodoEnPunto {
  id: number | string | undefined
  categoria: string
  nombre: string
  tipo_nombre: string
  distancia_m: number
}

export interface PuntoRecorrido {
  orden: number
  coords: [number, number]
  acumulada_m: number
  objetos: NodoEnPunto[]
  poste: NodoEnPunto | null
}

export interface PosteRecorrido {
  id: number | string | undefined
  categoria: string
  nombre: string
  tipo_nombre: string
  distancia_m?: number
  orden: number
  orden_trazado?: number
  acumulada_m: number | null
  paso_m: number | null
  otros: NodoEnPunto[]
  origen_ruta?: 'trazado'
}

export interface RecorridoFibra {
  trazado: [number, number][]
  total_m: number
  puntos: PuntoRecorrido[]
  postes: PosteRecorrido[]
  postes_trazado: PosteRecorrido[]
  ruta_trazado: boolean
  punta_a: NodoEnPunto | PosteRecorrido | null
  punta_b: NodoEnPunto | PosteRecorrido | null
  tiene_postes: boolean
  distancia_postes_m: number
}

/** Tolerancia (m) para dar por hecho que un punto del trazado cae sobre un objeto */
export const TOL_PUNTO_M = 2.0
/** Separación mínima (m) entre puntos consecutivos: los repetidos se funden en uno */
export const TOL_REPETIDO_M = 0.05

/** Categorías que pueden estar «colgadas» o atravesadas por una fibra */
export const CATS_RUTA = Object.freeze([
  'poste',
  'cajanap',
  'manga',
  'splitter',
  'fusion',
  'odf',
  'olt',
  'armario',
  'switches',
  'luminaria',
  'reserva',
])

function parseJSON(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
      return {}
    } catch {
      return {}
    }
  }
  return {}
}

/** Distancia entre dos puntos en coordenadas [lon, lat] usando la fórmula de Haversine (en metros) */
export function calcularDistanciaGeo(
  p1: readonly number[] | null | undefined,
  p2: readonly number[] | null | undefined
): number {
  if (!p1 || !p2 || p1.length < 2 || p2.length < 2) return 0
  const R = 6371000
  const rad = Math.PI / 180
  const dLat = (p2[1] - p1[1]) * rad
  const dLon = (p2[0] - p1[0]) * rad
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

/** Etiqueta legible de un objeto (nombre propio si lo tiene; si no, tipo #número visible) */
export function nombreObjeto(props: FibraObjetoProps | null | undefined): string {
  const p = props || {}
  const inst = parseJSON(p.propiedades_instancia)
  const tipo = String(p.tipo_nombre || p.categoria || 'Objeto')
  const numero = p.numero ?? inst.numero ?? p.id
  const custom = inst.nombre ?? inst.name
  if (typeof custom === 'string' && custom.trim().length > 0) return custom
  return `${tipo} #${String(numero ?? '')}`
}

export function esPoste(props: { categoria?: unknown } | null | undefined): boolean {
  const cat = String((props && props.categoria) || '').toLowerCase()
  return cat === 'poste' || cat === 'postes' || cat === 'post'
}

/**
 * Limpia el trazado: descarta coordenadas inválidas y funde los puntos
 * consecutivos repetidos (el trazado del mapa suele duplicar la coordenada
 * exacta de un poste cada vez que se marca como punto de paso).
 */
export function normalizarTrazado(coords: unknown): [number, number][] {
  const salida: [number, number][] = []
  if (!Array.isArray(coords)) return salida
  for (const c of coords) {
    if (!Array.isArray(c) || c.length < 2) continue
    const lon = Number(c[0])
    const lat = Number(c[1])
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue
    const punto: [number, number] = [lon, lat]
    const previo = salida[salida.length - 1]
    if (previo && calcularDistanciaGeo(previo, punto) <= TOL_REPETIDO_M) continue
    salida.push(punto)
  }
  return salida
}

/** Longitud total del trazado en metros */
export function longitudTrazado(coords: unknown): number {
  const limpio = normalizarTrazado(coords)
  let total = 0
  for (let i = 1; i < limpio.length; i++) total += calcularDistanciaGeo(limpio[i - 1], limpio[i])
  return total
}

/**
 * ¿La geometría es un trazado lineal? (LineString o MultiLineString)
 */
export function esTrazadoLineal(geom: FibraGeometry | null | undefined): boolean {
  return (
    Boolean(geom) &&
    (geom?.type === 'LineString' || geom?.type === 'MultiLineString') &&
    Array.isArray(geom?.coordinates)
  )
}

/**
 * Coordenadas de un trazado, aceptando LineString y MultiLineString.
 * De un MultiLineString se toma la parte más larga.
 */
export function coordsDeTrazado(geom: FibraGeometry | null | undefined): unknown[] {
  if (!geom || !esTrazadoLineal(geom)) return []
  const coords = geom.coordinates as unknown[]
  if (geom.type === 'LineString') return coords
  let mejor: unknown[] = []
  let mejorLargo = -1
  for (const parte of coords) {
    if (!Array.isArray(parte)) continue
    const largo = longitudTrazado(parte)
    if (largo > mejorLargo) {
      mejorLargo = largo
      mejor = parte
    }
  }
  return mejor
}

/** Objetos puntuales que pueden estar sobre el trazado (postes, cajas, mangas…) */
export function objetosSobreTrazado(features: readonly FibraFeature[] | null | undefined): FibraFeature[] {
  return (features || []).filter((f) => {
    if (!f || !f.geometry || f.geometry.type !== 'Point') return false
    if (!Array.isArray(f.geometry.coordinates) || f.geometry.coordinates.length < 2) return false
    const p = f.properties || {}
    const cat = String(p.categoria || '').toLowerCase()
    if (cat === 'cables' || cat === 'ducto' || p.pendiente) return false
    return (CATS_RUTA as readonly string[]).includes(cat)
  })
}

/**
 * Recorre el trazado de una fibra y devuelve su recorrido completo.
 * Función pura (sin DOM ni red).
 */
export function resolverRecorridoFibra(
  coords: unknown,
  features?: readonly FibraFeature[] | null,
  postesIntermedios?: readonly (number | string)[] | null,
  trazadoRuta?: readonly RutaTrazoPaso[] | null
): RecorridoFibra {
  const trazado = normalizarTrazado(coords)
  const objetos = objetosSobreTrazado(features)

  // Índice de objetos montados lógicamente sobre un poste mediante poste_ref_id
  const objetosPorPosteRef = new Map<number, NodoEnPunto[]>()
  for (const o of objetos) {
    const p = o.properties || {}
    const refId = Number(p.poste_ref_id)
    if (Number.isFinite(refId) && refId > 0) {
      const lista = objetosPorPosteRef.get(refId) || []
      lista.push({
        id: p.id,
        categoria: String(p.categoria || '').toLowerCase(),
        nombre: nombreObjeto(p),
        tipo_nombre: String(p.tipo_nombre || ''),
        distancia_m: 0,
      })
      objetosPorPosteRef.set(refId, lista)
    }
  }

  function _ancladosEnPoste(
    posteId: number | string | undefined,
    existentes: readonly NodoEnPunto[]
  ): NodoEnPunto[] {
    const lista = Array.isArray(existentes) ? existentes.slice() : []
    const porRef = objetosPorPosteRef.get(Number(posteId)) || []
    for (const item of porRef) {
      if (item.id !== posteId && !lista.some((x) => x.id === item.id)) {
        lista.push(item)
      }
    }
    return lista
  }

  // Distancia acumulada en cada punto del trazado
  const acumuladas: number[] = []
  let total = 0
  trazado.forEach((pt, i) => {
    if (i > 0) total += calcularDistanciaGeo(trazado[i - 1], pt)
    acumuladas.push(total)
  })

  // Objetos que caen encima de cada punto (armarios y postes mandan)
  const puntos: PuntoRecorrido[] = trazado.map((pt, i) => {
    const encima: NodoEnPunto[] = objetos
      .map((o) => {
        const oCoords = Array.isArray(o.geometry?.coordinates)
          ? (o.geometry.coordinates as readonly number[])
          : null
        return { objeto: o, distancia_m: calcularDistanciaGeo(pt, oCoords) }
      })
      .filter((m) => m.distancia_m <= TOL_PUNTO_M)
      .sort((a, b) => {
        const catA = String(a.objeto.properties?.categoria || '').toLowerCase()
        const catB = String(b.objeto.properties?.categoria || '').toLowerCase()
        const rank = (c: string) => (c === 'armario' ? 0 : esPoste({ categoria: c }) ? 1 : 2)
        const diff = rank(catA) - rank(catB)
        if (diff !== 0) return diff
        return a.distancia_m - b.distancia_m
      })
      .map((m) => {
        const p = m.objeto.properties || {}
        return {
          id: p.id,
          categoria: String(p.categoria || '').toLowerCase(),
          nombre: nombreObjeto(p),
          tipo_nombre: String(p.tipo_nombre || ''),
          distancia_m: m.distancia_m,
        }
      })
    const nodoPrincipal =
      encima.find((o) => o.categoria === 'armario' || o.categoria === 'poste' || esPoste(o)) ||
      encima[0] ||
      null
    return {
      orden: i + 1,
      coords: pt,
      acumulada_m: acumuladas[i],
      objetos: encima,
      poste: nodoPrincipal,
    }
  })

  // Agrupar puntos pegados al mismo poste
  const crudos: Array<{ punto: PuntoRecorrido; poste: NodoEnPunto; otros: NodoEnPunto[] }> = []
  for (const p of puntos) {
    if (!p.poste) continue
    crudos.push({
      punto: p,
      poste: p.poste,
      otros: _ancladosEnPoste(
        p.poste.id,
        p.objetos.filter((o) => o !== p.poste)
      ),
    })
  }

  const agrupados: Array<{ punto: PuntoRecorrido; poste: NodoEnPunto; otros: NodoEnPunto[] }> = []
  for (const c of crudos) {
    const previo = agrupados[agrupados.length - 1]
    if (previo && previo.poste.id === c.poste.id) {
      if (c.poste.distancia_m < previo.poste.distancia_m) {
        previo.poste = c.poste
        previo.punto = c.punto
      }
      for (const o of c.otros) {
        if (!previo.otros.some((x) => x.id === o.id)) previo.otros.push(o)
      }
      continue
    }
    agrupados.push({ punto: c.punto, poste: c.poste, otros: c.otros.slice() })
  }

  const postes: PosteRecorrido[] = agrupados.map((g, i) => {
    const acumulada = g.punto.acumulada_m
    const previo = agrupados[i - 1]
    return {
      ...g.poste,
      orden: i + 1,
      orden_trazado: g.punto.orden,
      acumulada_m: acumulada,
      paso_m: previo ? acumulada - previo.punto.acumulada_m : 0,
      otros: g.otros,
    }
  })

  const conObjeto = puntos.filter((p) => p.objetos.length > 0)
  const primero = conObjeto.length ? conObjeto[0] : null
  const ultimo = conObjeto.length ? conObjeto[conObjeto.length - 1] : null

  // Ruta física del trazado (postes_intermedios reconciliada con trazado_ruta y extremos)
  const intermediosRaw = Array.isArray(postesIntermedios)
    ? postesIntermedios.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
    : []
  const intermedios: number[] = []
  for (const id of intermediosRaw) {
    if (intermedios[intermedios.length - 1] !== id) intermedios.push(id)
  }

  if (intermedios.length > 0) {
    if (
      postes.length > 0 &&
      postes[0].orden_trazado === 1 &&
      !intermedios.includes(Number(postes[0].id))
    ) {
      intermedios.unshift(Number(postes[0].id))
    }
    let idFinRuta: number | null = null
    if (Array.isArray(trazadoRuta) && trazadoRuta.length > 0) {
      for (let idx = trazadoRuta.length - 1; idx >= 0; idx--) {
        const pid = Number(trazadoRuta[idx]?.poste)
        if (Number.isFinite(pid) && pid > 0) {
          idFinRuta = pid
          break
        }
      }
    }
    if (!idFinRuta && postes.length > 0 && postes[postes.length - 1].orden_trazado === trazado.length) {
      idFinRuta = Number(postes[postes.length - 1].id)
    }
    if (idFinRuta && !intermedios.includes(idFinRuta)) {
      intermedios.push(idFinRuta)
    }
  }

  const geometriaPorId = new Map<number, PosteRecorrido>()
  for (const p of postes) {
    const key = Number(p.id)
    if (!geometriaPorId.has(key)) geometriaPorId.set(key, p)
  }

  const postesTrazadoSinPaso: PosteRecorrido[] = intermedios.map((id, i) => {
    const geo = geometriaPorId.get(id)
    if (geo) {
      return {
        ...geo,
        otros: _ancladosEnPoste(id, geo.otros),
        orden: i + 1,
        origen_ruta: 'trazado',
      }
    }
    const feat = objetos.find((o) => Number(o.properties?.id) === id)
    const propsFeat = feat?.properties || {}
    const catReal = propsFeat.categoria ? String(propsFeat.categoria).toLowerCase() : 'poste'

    let acumEstimada: number | null = null
    const featCoords = Array.isArray(feat?.geometry?.coordinates)
      ? (feat.geometry.coordinates as readonly number[])
      : null
    if (featCoords && trazado.length > 0) {
      let mejorIdx = 0
      let mejorDist = Infinity
      trazado.forEach((pt, idx) => {
        const d = calcularDistanciaGeo(pt, featCoords)
        if (d < mejorDist) {
          mejorDist = d
          mejorIdx = idx
        }
      })
      acumEstimada = acumuladas[mejorIdx]
    }

    return {
      id,
      categoria: catReal,
      nombre: feat ? nombreObjeto(propsFeat) : `Poste #${id}`,
      tipo_nombre: String(propsFeat.tipo_nombre || ''),
      paso_m: null,
      acumulada_m: acumEstimada,
      orden: i + 1,
      otros: _ancladosEnPoste(id, []),
      origen_ruta: 'trazado',
    }
  })

  const postesTrazado: PosteRecorrido[] = postesTrazadoSinPaso.map((item, i) => {
    if (i === 0) {
      return {
        ...item,
        acumulada_m: item.acumulada_m !== null && Number.isFinite(item.acumulada_m) ? item.acumulada_m : 0,
        paso_m: 0,
      }
    }
    const prev = postesTrazadoSinPaso[i - 1]
    const acumActual = item.acumulada_m
    const acumPrev =
      prev.acumulada_m !== null && Number.isFinite(prev.acumulada_m)
        ? prev.acumulada_m
        : i === 1
          ? 0
          : null
    const pasoCalc =
      acumActual !== null &&
      Number.isFinite(acumActual) &&
      acumPrev !== null &&
      Number.isFinite(acumPrev)
        ? Math.max(0, acumActual - acumPrev)
        : item.paso_m
    return {
      ...item,
      paso_m: pasoCalc,
    }
  })

  const listaActiva = postesTrazado.length > 0 ? postesTrazado : postes
  const primeroActivo = listaActiva[0]?.acumulada_m
  const ultimoActivo = listaActiva[listaActiva.length - 1]?.acumulada_m
  const distPostes =
    listaActiva.length >= 2 &&
    primeroActivo !== null &&
    primeroActivo !== undefined &&
    Number.isFinite(primeroActivo) &&
    ultimoActivo !== null &&
    ultimoActivo !== undefined &&
    Number.isFinite(ultimoActivo)
      ? Math.max(0, ultimoActivo - primeroActivo)
      : postes.length >= 2 &&
          postes[postes.length - 1].acumulada_m !== null &&
          postes[0].acumulada_m !== null
        ? (postes[postes.length - 1].acumulada_m as number) - (postes[0].acumulada_m as number)
        : total

  return {
    trazado,
    total_m: total,
    puntos,
    postes,
    postes_trazado: postesTrazado,
    ruta_trazado: postesTrazado.length > 0,
    punta_a: (primero && primero.objetos[0]) || (listaActiva.length ? listaActiva[0] : null),
    punta_b: (ultimo && ultimo.objetos[0]) || (listaActiva.length ? listaActiva[listaActiva.length - 1] : null),
    tiene_postes: listaActiva.length > 0,
    distancia_postes_m: distPostes,
  }
}

export const FTTHFibraGeometria = Object.freeze({
  calcularDistanciaGeo,
  normalizarTrazado,
  longitudTrazado,
  esTrazadoLineal,
  coordsDeTrazado,
  resolverRecorridoFibra,
  nombreObjeto,
  esPoste,
  objetosSobreTrazado,
})
