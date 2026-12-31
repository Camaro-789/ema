/**
 * dataset.ts — Construye el dataset del Informe a partir de las respuestas
 * reales del backend (sin inventar rutas nuevas, sólo las existentes):
 *
 *   GET /api/elementos/todos?proyecto_id=&bbox=   → GeoJSON de la red
 *   GET /api/clientes?proyecto_id=&limite=&offset= → CRM (clientes/prospectos)
 *   GET /api/reportes/ocupacion?proyecto_id=       → puertos por CTO/contenedor
 *
 * Cada fila queda enriquecida con `properties.informe` (valores ya listos para
 * la tabla), `properties.__origen` y `properties.__refId` (id real para abrir
 * propiedades, centrar o eliminar desde el modal).
 */
import {
  cajaEnvolventePoligono,
  longitudLineaM,
  type InformeFeature,
  type InformePolygon,
} from "./geo"
import {
  datasetInformeVacio,
  valoresInformeVacios,
  type InformeDataset,
  type InformeOrigen,
  type InformeTabId,
  type InformeValores,
} from "./types"

import { FTTHColores } from "@/lib/catalogo/colores"
import { legacy } from "@/lib/legacy/contracts"
import { currentProject } from "@/lib/project/currentProject"

/** Paleta TIA-598-C ?nica (compartida con plantillas visuales y backend). */
export const PALETA_TIA598 = FTTHColores.TIA598

export interface ColorTia {
  n: number
  nombre: string
  hex: string
}

/** Posici?n 1..N ? color TIA-598 (cicla cada 12, igual que backend/frontend). */
export function colorTia598(numero: number): ColorTia {
  const color = FTTHColores.porNumero(numero)
  return { n: color.n, nombre: color.nombre, hex: color.hex }
}

function normalizarTexto(valor: unknown): string {
  return String(valor == null ? "" : valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
}

/** Acepta 3 · "3" · "3 Verde" · "Verde" → color TIA-598. */
export function colorDesdeValor(valor: unknown, porDefecto = 1): ColorTia {
  if (typeof valor === "number" && Number.isFinite(valor)) return colorTia598(valor)
  const texto = String(valor == null ? "" : valor).trim()
  if (!texto) return colorTia598(porDefecto)
  const conNumero = texto.match(/^(\d{1,2})/)
  if (conNumero) return colorTia598(Number(conNumero[1]))
  const buscado = normalizarTexto(texto)
  const hallado = PALETA_TIA598.find((c) => normalizarTexto(c.nombre) === buscado)
  return hallado ? { n: hallado.n, nombre: hallado.nombre, hex: hallado.hex } : colorTia598(porDefecto)
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return Boolean(valor) && typeof valor === "object" && !Array.isArray(valor)
}

function objeto(valor: unknown): Record<string, unknown> {
  return esObjeto(valor) ? valor : {}
}

function texto(valor: unknown): string {
  if (valor == null) return ""
  return String(valor).trim()
}

function numeroO(valor: unknown, porDefecto = 1): number {
  const n = Number(valor)
  return Number.isFinite(n) && n > 0 ? n : porDefecto
}

function booleano(valor: unknown): boolean {
  if (typeof valor === "boolean") return valor
  if (typeof valor === "number") return valor !== 0
  const t = normalizarTexto(valor)
  return ["true", "1", "yes", "si", "implantado", "certificado", "en_proyecto"].includes(t)
}

/** Categoría del backend → pestaña del Informe. */
export function categoriaATab(categoria: unknown): InformeTabId | null {
  const cat = normalizarTexto(categoria)
  if (!cat) return null
  if (["cables", "cable"].includes(cat)) return "cables"
  if (["cajanap", "caja", "cajas", "nap", "cto", "caja-nap", "caja_nap", "manga", "mangas"].includes(cat)) {
    return "cajas"
  }
  if (["armario", "armarios", "pop"].includes(cat)) return "pop"
  if (["gabinete", "gabinetes", "rack", "racks"].includes(cat)) return "gabinetes"
  if (["cliente", "clientes", "abonado", "abonados"].includes(cat)) return "clientes"
  if (["inmueble", "inmuebles", "edificio", "edificios"].includes(cat)) return "inmuebles"
  if (["condominio", "condominios"].includes(cat)) return "condominios"
  if (["poste", "postes", "post", "poles", "pole"].includes(cat)) return "postes"
  if (["camara", "camaras", "camara_registro", "camara-registro", "camara de registro"].includes(cat)) {
    return "camaras"
  }
  if (["ducto", "ductos"].includes(cat)) return "ductos"
  if (["splitter", "splitters", "switches", "switch", "odf", "olt", "fusion", "fisiones", "luminaria", "luminarias", "reserva"].includes(cat)) {
    return "equipos"
  }
  if (["region", "regiones", "zona", "zonas"].includes(cat)) return "regiones"
  return null
}

function numeroNullable(valor: unknown): number | null {
  if (valor == null || valor === "") return null
  const n = Number(valor)
  return Number.isFinite(n) ? n : null
}

/** Luz activa del cable (linterna global). Se consulta sin romper si no existe. */
function cableIluminado(id: number): boolean {
  if (!Number.isFinite(id)) return false
  try {
    const luz = legacy.FTTHLuzGlobal
    if (luz && typeof luz.isCableIluminado === "function") {
      return Boolean(luz.isCableIluminado(id))
    }
  } catch {
    /* motor de luz aún no cargado */
  }
  return false
}

interface ColoresCable {
  colorFibra: ColorTia | null
  colorTubo: ColorTia | null
}

/**
 * Valores de tabla para un elemento del mapa. `coloresHeredados` lo usan las
 * cajas/POP: heredan el color de fibra/tubo del primer cable que llega a ellas.
 */
interface ElementoGeoInput {
  id?: number | string | null
  geometry?: { type: string; coordinates?: unknown; geometries?: unknown[] } | null
  properties?: Record<string, unknown> | null
}

interface OcupacionInput {
  id?: number | string | null
  total?: unknown
  libres?: unknown
  ocupados?: unknown
  clientes?: unknown
  reservados?: unknown
}

interface ClienteInput {
  id?: number | string | null
  nombre?: unknown
  codigo?: unknown
  estado?: unknown
  estado_red_label?: unknown
  certificado?: unknown
  implantado?: unknown
  direccion?: unknown
  telefono?: unknown
  notas?: unknown
  creado_en?: unknown
  lat?: unknown
  lon?: unknown
  [key: string]: unknown
}

export function valoresDeElemento(
  feature: ElementoGeoInput | null | undefined,
  tab: InformeTabId,
  proyectoNombre: string,
  ocupacion: OcupacionInput | undefined,
  coloresHeredados?: ColoresCable
): InformeValores {
  const props = objeto(feature?.properties)
  const inst = objeto(props.propiedades_instancia)
  const tipo = objeto(props.propiedades_tipo)
  const cat = normalizarTexto(props.categoria)
  const id = Number(props.id ?? feature?.id)
  const v = valoresInformeVacios()
  const tipoNombre = texto(props.tipo_nombre) || texto(tipo.nombre_id) || cat
  const numero = texto(props.numero ?? props.id)
  v.nombre = texto(inst.nombre) || texto(inst.name) || `${tipoNombre} #${numero}`
  v.tipo = tipoNombre
  v.categoria = cat
  v.nivel = texto(inst.nivel) || texto(tipo.nivel)
  v.capacidad =
    texto(tipo.capacidad_puertos) ||
    texto(inst.capacidad_puertos) ||
    texto(tipo.capacidad) ||
    (tipo.puertos != null ? texto(tipo.puertos) : "")

  if (tab === "cables") {
    const porDefectoTubo = numeroO(inst.looses ?? tipo.looses, 1)
    const porDefectoHilo = numeroO(
      inst.fibrasLoose ?? tipo.fibrasLoose ?? inst.fibras ?? tipo.fibras,
      1
    )
    v.colorTubo = colorDesdeValor(inst.color_tubo ?? tipo.color_tubo, porDefectoTubo)
    v.colorFibra = colorDesdeValor(inst.color_fibra ?? tipo.color_fibra, porDefectoHilo)
    v.longitudM = longitudLineaM(feature?.geometry?.coordinates as Array<[number, number]> | undefined)
  } else if (coloresHeredados) {
    v.colorFibra = coloresHeredados.colorFibra
    v.colorTubo = coloresHeredados.colorTubo
  } else {
    const cf = inst.color_fibra ?? tipo.color_fibra
    const ct = inst.color_tubo ?? tipo.color_tubo
    v.colorFibra = cf != null && cf !== "" ? colorDesdeValor(cf) : null
    v.colorTubo = ct != null && ct !== "" ? colorDesdeValor(ct) : null
  }

  if (ocupacion) {
    v.puertosTotales = numeroNullable(ocupacion.total)
    v.puertosLibres = numeroNullable(ocupacion.libres)
    v.ocupados = numeroNullable(ocupacion.ocupados)
    v.clientes = numeroNullable(ocupacion.clientes)
    v.reservados = numeroNullable(ocupacion.reservados)
  }

  v.enProyecto = booleano(props.en_proyecto ?? inst.en_proyecto)
  v.implementado = booleano(props.implantado ?? inst.implantado)
  v.certificado = booleano(props.certificado ?? inst.certificado)
  v.compartida = booleano(inst.compartida ?? tipo.compartida)
  v.utilizable = booleano(props.usable ?? inst.usable ?? inst.utilizable)
  v.iluminado = booleano(inst.iluminado ?? props.iluminado) || cableIluminado(id)
  v.direccion = texto(inst.direccion) || texto(inst.address)
  v.etiqueta =
    texto(props.etiqueta) ||
    (Array.isArray(props.etiquetas) ? props.etiquetas.filter(Boolean).join(", ") : "")
  v.pendientes = Array.isArray(inst.pendientes) ? inst.pendientes.length : 0
  v.cantidad =
    texto(inst.cantidad ?? tipo.cantidad) ||
    (v.ocupados != null ? String(v.ocupados) : "")
  v.comentarios =
    texto(inst.observaciones) || texto(inst.notes) || texto(props.observaciones)
  v.proyecto = proyectoNombre
  v.creado = texto(props.creado_en) || texto(inst.creado_en)
  v.elementoId = Number.isFinite(id) && id > 0 ? id : null
  return v
}

/** Fila del CRM (clientes / prospectos) como feature puntual. */
export function valoresDeCliente(cliente: ClienteInput | null | undefined, proyectoNombre: string): InformeValores {
  const v = valoresInformeVacios()
  const estado = texto(cliente?.estado) || "activo"
  v.nombre = texto(cliente?.nombre) || `Cliente #${texto(cliente?.id)}`
  v.tipo = "Cliente"
  v.categoria = "cliente"
  v.codigo = texto(cliente?.codigo)
  v.estado = estado
  v.estadoRed =
    texto(cliente?.estado_red_label) ||
    (cliente?.certificado ? "Certificado" : cliente?.implantado === false ? "No implantado" : "Implantado")
  v.direccion = texto(cliente?.direccion)
  v.telefono = texto(cliente?.telefono)
  v.comentarios = texto(cliente?.notas)
  v.proyecto = proyectoNombre
  v.creado = texto(cliente?.creado_en)
  v.implementado = cliente?.implantado !== false
  v.certificado = Boolean(cliente?.certificado)
  v.elementoId = Number.isFinite(Number(cliente?.id)) ? Number(cliente?.id) : null
  return v
}

export interface EntradaDatasetInforme {
  elementos?: ElementoGeoInput[]
  clientes?: ClienteInput[]
  ocupacion?: OcupacionInput[]
  proyecto?: { id?: number | null; nombre?: string }
}

/**
 * Construye el dataset de las 15 pestañas a partir de datos reales.
 * No filtra por polígono: eso lo hace `filterFeaturesByPolygon` (pura).
 */
export function construirDatasetInforme(entrada: EntradaDatasetInforme): InformeDataset {
  const dataset = datasetInformeVacio()
  const proyectoNombre =
    texto(entrada.proyecto?.nombre) ||
    (entrada.proyecto?.id != null ? `Proyecto #${entrada.proyecto.id}` : "Proyecto")
  let secuencia = 0

  const crearFila = (
    tab: InformeTabId,
    origen: InformeOrigen,
    refId: number | null,
    feature: ElementoGeoInput | null | undefined,
    valores: InformeValores,
    propsOriginales: Record<string, unknown> | null
  ) => {
    secuencia += 1
    const clave = `${tab}:${origen}:${refId ?? "s"}:${secuencia}`
    const fila: InformeFeature = {
      type: "Feature",
      id: clave,
      geometry: (feature?.geometry as InformeFeature["geometry"]) ?? null,
      properties: {
        informe: valores,
        __clave: clave,
        __origen: origen,
        __refId: refId,
        __tab: tab,
        __props: propsOriginales,
      },
    }
    dataset[tab].push(fila)
  }

  const ocupacionPorElemento = new Map<number, OcupacionInput>()
  for (const fila of entrada.ocupacion || []) {
    const id = Number(fila?.id)
    if (Number.isFinite(id)) ocupacionPorElemento.set(id, fila)
  }

  const elementos = (entrada.elementos || []).filter((f) => f && f.geometry)
  const coloresHeredados = new Map<number, ColoresCable>()
  const restantes: Array<{ feature: ElementoGeoInput; tab: InformeTabId; id: number }> = []

  // 1ª pasada: cables (alimentan los colores que heredan cajas/POP conectados).
  for (const feature of elementos) {
    const props = objeto(feature.properties)
    const tab = categoriaATab(props.categoria)
    if (!tab) continue
    const id = Number(props.id ?? feature.id)
    if (tab !== "cables") {
      restantes.push({ feature, tab, id })
      continue
    }
    const valores = valoresDeElemento(feature, "cables", proyectoNombre, ocupacionPorElemento.get(id))
    crearFila("cables", "elemento", Number.isFinite(id) ? id : null, feature, valores, props)
    const colores: ColoresCable = { colorFibra: valores.colorFibra, colorTubo: valores.colorTubo }
    const instCable = objeto(props.propiedades_instancia)
    for (const extremo of [
      props.extremo_A_id ?? instCable.extremo_A_id,
      props.extremo_B_id ?? instCable.extremo_B_id,
    ]) {
      const eid = Number(extremo)
      if (Number.isFinite(eid) && eid > 0 && !coloresHeredados.has(eid)) {
        coloresHeredados.set(eid, colores)
      }
    }
  }

  // 2ª pasada: resto de elementos + pendientes de cada contenedor.
  for (const { feature, tab, id } of restantes) {
    const props = objeto(feature.properties)
    const ocupacion = ocupacionPorElemento.get(id)
    const valores = valoresDeElemento(feature, tab, proyectoNombre, ocupacion, coloresHeredados.get(id))
    crearFila(tab, "elemento", Number.isFinite(id) ? id : null, feature, valores, props)

    const inst = objeto(props.propiedades_instancia)
    if (Array.isArray(inst.pendientes) && inst.pendientes.length) {
      for (const pendiente of inst.pendientes) {
        const pObj = objeto(pendiente)
        const pv = valoresInformeVacios()
        pv.nombre = valores.nombre
        pv.elementoNombre = valores.nombre
        pv.elementoId = valores.elementoId
        pv.tipo = valores.tipo
        pv.categoria = valores.categoria
        pv.pendienteTexto =
          texto(pObj.texto ?? pObj.descripcion) ||
          "Pendiente sin descripción"
        pv.pendienteCompletado = Boolean(pObj.completado)
        pv.pendienteFecha = texto(pObj.fecha)
        pv.etiqueta = valores.etiqueta
        pv.comentarios = valores.comentarios
        pv.proyecto = proyectoNombre
        pv.creado = valores.creado
        crearFila("pendientes", "pendiente", valores.elementoId, feature, pv, props)
      }
    }
  }

  // Clientes y prospectos del CRM (sólo los que tienen coordenadas).
  for (const cliente of entrada.clientes || []) {
    const lat = Number(cliente?.lat)
    const lon = Number(cliente?.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const tab: InformeTabId = normalizarTexto(cliente?.estado) === "prospecto" ? "prospecto" : "clientes"
    const valores = valoresDeCliente(cliente, proyectoNombre)
    const feature = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties: cliente || {},
    }
    crearFila(tab, "cliente", valores.elementoId, feature, valores, null)
  }

  return dataset
}

export interface ProyectoInforme {
  id: number | null
  nombre: string
}

/** Proyecto activo desde el store compartido. */
export function leerProyectoActivo(): ProyectoInforme {
  const id = currentProject.getId()
  const nombre = currentProject.getName().trim() || (id ? `Proyecto #${id}` : "")
  return { id, nombre }
}

async function jsonSeguro(url: string): Promise<unknown> {
  const res = await fetch(url, { cache: "no-store" })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** Clientes del proyecto paginando el endpoint existente (límite máx. 500). */
async function cargarClientesProyecto(proyectoId: number, marca: number): Promise<ClienteInput[]> {
  const todos: ClienteInput[] = []
  const limite = 500
  for (let pagina = 0; pagina < 10; pagina += 1) {
    const offset = pagina * limite
    const fila = await jsonSeguro(
      `/api/clientes?proyecto_id=${proyectoId}&limite=${limite}&offset=${offset}&_t=${marca}`
    )
    const lista = Array.isArray(fila) ? (fila as ClienteInput[]) : []
    todos.push(...lista)
    if (lista.length < limite) break
  }
  return todos
}

/**
 * Consulta espacial real contra el proyecto activo:
 *  - elementos: `bbox` de la caja envolvente del polígono (filtro en servidor)
 *  - ocupación: puertos por CTO/contenedor (se cruza luego por id)
 *  - clientes: CRM paginado (se filtra luego por polígono)
 */
export async function cargarDatasetProyecto(
  proyectoId: number,
  poligono: InformePolygon,
  proyectoNombre?: string
): Promise<InformeDataset> {
  const bbox = cajaEnvolventePoligono(poligono)
  const bboxTexto = bbox ? bbox.map((n) => n.toFixed(6)).join(",") : ""
  const marca = Date.now()
  const urlElementos = `/api/elementos/todos?proyecto_id=${proyectoId}${
    bboxTexto ? `&bbox=${encodeURIComponent(bboxTexto)}` : ""
  }&_t=${marca}`
  const [geojson, ocupacion, clientes] = await Promise.all([
    jsonSeguro(urlElementos).catch(() => ({ features: [] })),
    jsonSeguro(`/api/reportes/ocupacion?proyecto_id=${proyectoId}&_t=${marca}`).catch(() => []),
    cargarClientesProyecto(proyectoId, marca).catch(() => []),
  ])
  const geoObj = objeto(geojson)
  return construirDatasetInforme({
    elementos: Array.isArray(geoObj.features) ? (geoObj.features as ElementoGeoInput[]) : [],
    clientes,
    ocupacion: Array.isArray(ocupacion) ? (ocupacion as OcupacionInput[]) : [],
    proyecto: { id: proyectoId, nombre: proyectoNombre },
  })
}

/** Nombre de archivo seguro para exportar el informe. */
export function nombreArchivoInforme(tab: string, extension: string): string {
  const fecha = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")
  return `informe_${tab}_${fecha}.${extension}`
}
