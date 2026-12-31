/**
 * resumen.ts — Consolidado de la pestaña "General".
 * Se calcula SIEMPRE sobre el subconjunto ya filtrado por el polígono.
 */
import {
  areaPoligonoM2,
  formatearArea,
  formatearDistancia,
  longitudTotalM,
  perimetroAnilloM,
  anilloCerrado,
  type InformeFeature,
  type InformePolygon,
} from "./geo"
import { INFORME_TABS, type InformeDataset, type InformeTabId, type InformeValores } from "./types"

export interface ResumenTipo {
  id: InformeTabId
  etiqueta: string
  cantidad: number
  detalle: string
}

export interface ResumenInforme {
  totalElementos: number
  porTipo: ResumenTipo[]
  cables: { cantidad: number; metros: number; texto: string }
  ductos: { cantidad: number; metros: number; texto: string }
  puertos: { total: number; libres: number; ocupados: number; reservados: number; clientes: number }
  estados: { enProyecto: number; implementado: number; certificado: number; iluminado: number }
  pendientes: number
  area: { m2: number; texto: string; perimetroM: number; textoPerimetro: string }
}

function sumaPuertos(filas: InformeFeature[], campo: keyof InformeValores): number {
  let total = 0
  for (const feature of filas) {
    const valor = feature?.properties?.informe?.[campo]
    if (typeof valor === "number" && Number.isFinite(valor)) total += valor
  }
  return total
}

function cuentaBandera(filas: InformeFeature[], campo: keyof InformeValores): number {
  return filas.filter((f) => Boolean(f?.properties?.informe?.[campo])).length
}

/** Consolidado de las 15 pestañas sobre el dataset YA filtrado. */
export function resumenDelFiltro(
  filtrado: InformeDataset,
  polygon: InformePolygon | null | undefined
): ResumenInforme {
  const cablesMetros = longitudTotalM(filtrado.cables || [])
  const ductosMetros = longitudTotalM(filtrado.ductos || [])
  const contenedores = [
    ...(filtrado.cajas || []),
    ...(filtrado.pop || []),
    ...(filtrado.gabinetes || []),
    ...(filtrado.equipos || []),
  ]
  const estadosFuente = [
    ...(filtrado.cables || []),
    ...(filtrado.cajas || []),
    ...(filtrado.pop || []),
    ...(filtrado.gabinetes || []),
    ...(filtrado.postes || []),
    ...(filtrado.ductos || []),
    ...(filtrado.equipos || []),
    ...(filtrado.clientes || []),
    ...(filtrado.prospecto || []),
  ]

  const porTipo: ResumenTipo[] = []
  let totalElementos = 0
  for (const tab of INFORME_TABS) {
    if (tab.id === "general") continue
    const filas = filtrado[tab.id] || []
    totalElementos += filas.length
    let detalle = ""
    if (tab.id === "cables") detalle = formatearDistancia(cablesMetros)
    else if (tab.id === "ductos") detalle = formatearDistancia(ductosMetros)
    else if (["cajas", "pop", "gabinetes", "equipos"].includes(tab.id)) {
      const libres = sumaPuertos(filas, "puertosLibres")
      const total = sumaPuertos(filas, "puertosTotales")
      if (total > 0) detalle = `${libres} puertos libres de ${total}`
    } else if (tab.id === "pendientes") {
      const abiertos = filas.filter((f) => !f?.properties?.informe?.pendienteCompletado).length
      detalle = `${abiertos} abiertos`
    }
    porTipo.push({ id: tab.id, etiqueta: tab.label, cantidad: filas.length, detalle })
  }

  const anillo = polygon?.coordinates?.length ? anilloCerrado(polygon.coordinates[0]) : []
  const perimetro = anillo.length >= 4 ? perimetroAnilloM(anillo) : 0

  return {
    totalElementos,
    porTipo,
    cables: {
      cantidad: (filtrado.cables || []).length,
      metros: cablesMetros,
      texto: formatearDistancia(cablesMetros),
    },
    ductos: {
      cantidad: (filtrado.ductos || []).length,
      metros: ductosMetros,
      texto: formatearDistancia(ductosMetros),
    },
    puertos: {
      total: sumaPuertos(contenedores, "puertosTotales"),
      libres: sumaPuertos(contenedores, "puertosLibres"),
      ocupados: sumaPuertos(contenedores, "ocupados"),
      reservados: sumaPuertos(contenedores, "reservados"),
      clientes: sumaPuertos(contenedores, "clientes"),
    },
    estados: {
      enProyecto: cuentaBandera(estadosFuente, "enProyecto"),
      implementado: cuentaBandera(estadosFuente, "implementado"),
      certificado: cuentaBandera(estadosFuente, "certificado"),
      iluminado: cuentaBandera(estadosFuente, "iluminado"),
    },
    pendientes: (filtrado.pendientes || []).length,
    area: {
      m2: areaPoligonoM2(polygon),
      texto: formatearArea(areaPoligonoM2(polygon)),
      perimetroM: perimetro,
      textoPerimetro: formatearDistancia(perimetro),
    },
  }
}
