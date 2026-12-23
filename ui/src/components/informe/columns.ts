/**
 * columns.ts — Columnas de la grilla del Informe por pestaña.
 * Los ids coinciden con las claves de `properties.informe` (ver
 * `ui/src/lib/informe/dataset.ts`), salvo las columnas especiales
 * `colorFibra`, `colorTubo`, `acciones` y las banderas booleanas que renderiza
 * `celdas.tsx`.
 */
import type { InformeTabId } from "@/lib/informe/types"

export interface InformeColumn {
  id: string
  label: string
  width: number
  align?: "left" | "right" | "center"
}

const ACCIONES: InformeColumn = { id: "acciones", label: "Acciones", width: 74, align: "center" }

const COLA_COMENTARIOS: InformeColumn[] = [
  { id: "etiqueta", label: "Etiqueta", width: 118 },
  { id: "comentarios", label: "Comentarios", width: 180 },
  { id: "proyecto", label: "Proyecto", width: 130 },
  { id: "creado", label: "Creado", width: 126 },
  ACCIONES,
]

const COLS_CABLES: InformeColumn[] = [
  { id: "nombre", label: "Nombre", width: 150 },
  { id: "tipo", label: "Tipo", width: 140 },
  { id: "colorFibra", label: "Color fibra/buffer", width: 132 },
  { id: "colorTubo", label: "Color tubo/hilo", width: 120 },
  { id: "nivel", label: "Nivel", width: 108 },
  { id: "longitudM", label: "Longitud", width: 92, align: "right" },
  { id: "enProyecto", label: "En proyecto", width: 80, align: "center" },
  { id: "implementado", label: "Implementado", width: 92, align: "center" },
  { id: "certificado", label: "Certificado", width: 84, align: "center" },
  { id: "iluminado", label: "Iluminado", width: 76, align: "center" },
  ...COLA_COMENTARIOS,
]

const COLS_CAJAS: InformeColumn[] = [
  { id: "nombre", label: "Nombre", width: 150 },
  { id: "tipo", label: "Tipo", width: 130 },
  { id: "colorFibra", label: "Color fibra/buffer", width: 132 },
  { id: "colorTubo", label: "Color tubo/hilo", width: 120 },
  { id: "nivel", label: "Nivel", width: 108 },
  { id: "capacidad", label: "Capacidad", width: 92 },
  { id: "puertosTotales", label: "Puertos totales", width: 98, align: "right" },
  { id: "puertosLibres", label: "Puertos libres", width: 96, align: "right" },
  { id: "enProyecto", label: "En proyecto", width: 80, align: "center" },
  { id: "implementado", label: "Implementado", width: 92, align: "center" },
  { id: "certificado", label: "Certificado", width: 84, align: "center" },
  { id: "iluminado", label: "Iluminado", width: 76, align: "center" },
  { id: "clientes", label: "Clientes", width: 70, align: "right" },
  { id: "reservados", label: "Reservados", width: 80, align: "right" },
  { id: "compartida", label: "Compartida", width: 86, align: "center" },
  { id: "direccion", label: "Dirección", width: 190 },
  { id: "cantidad", label: "Cantidad", width: 72, align: "right" },
  { id: "pendientes", label: "Pendientes", width: 82, align: "center" },
  ...COLA_COMENTARIOS,
]

const COLS_CONTENEDOR: InformeColumn[] = [
  { id: "nombre", label: "Nombre", width: 150 },
  { id: "tipo", label: "Tipo", width: 130 },
  { id: "nivel", label: "Nivel", width: 108 },
  { id: "capacidad", label: "Capacidad", width: 92 },
  { id: "puertosTotales", label: "Puertos totales", width: 98, align: "right" },
  { id: "puertosLibres", label: "Puertos libres", width: 96, align: "right" },
  { id: "enProyecto", label: "En proyecto", width: 80, align: "center" },
  { id: "implementado", label: "Implementado", width: 92, align: "center" },
  { id: "certificado", label: "Certificado", width: 84, align: "center" },
  { id: "iluminado", label: "Iluminado", width: 76, align: "center" },
  { id: "clientes", label: "Clientes", width: 70, align: "right" },
  { id: "reservados", label: "Reservados", width: 80, align: "right" },
  { id: "compartida", label: "Compartida", width: 86, align: "center" },
  { id: "direccion", label: "Dirección", width: 190 },
  ...COLA_COMENTARIOS,
]

const COLS_CLIENTES: InformeColumn[] = [
  { id: "nombre", label: "Nombre", width: 180 },
  { id: "codigo", label: "Código", width: 96 },
  { id: "estado", label: "Estado", width: 92 },
  { id: "estadoRed", label: "Estado de red", width: 110 },
  { id: "direccion", label: "Dirección", width: 200 },
  { id: "telefono", label: "Teléfono", width: 120 },
  ...COLA_COMENTARIOS,
]

const COLS_GENERICO: InformeColumn[] = [
  { id: "nombre", label: "Nombre", width: 160 },
  { id: "tipo", label: "Tipo", width: 140 },
  { id: "nivel", label: "Nivel", width: 108 },
  { id: "direccion", label: "Dirección", width: 190 },
  ...COLA_COMENTARIOS,
]

const COLS_POSTES: InformeColumn[] = [
  { id: "nombre", label: "Nombre", width: 150 },
  { id: "tipo", label: "Tipo", width: 140 },
  { id: "nivel", label: "Nivel", width: 108 },
  { id: "utilizable", label: "Utilizable", width: 84, align: "center" },
  { id: "enProyecto", label: "En proyecto", width: 80, align: "center" },
  { id: "implementado", label: "Implementado", width: 92, align: "center" },
  { id: "certificado", label: "Certificado", width: 84, align: "center" },
  ...COLA_COMENTARIOS,
]

const COLS_DUCTOS: InformeColumn[] = [
  { id: "nombre", label: "Nombre", width: 150 },
  { id: "tipo", label: "Tipo", width: 140 },
  { id: "longitudM", label: "Longitud", width: 92, align: "right" },
  { id: "nivel", label: "Nivel", width: 108 },
  { id: "enProyecto", label: "En proyecto", width: 80, align: "center" },
  { id: "implementado", label: "Implementado", width: 92, align: "center" },
  { id: "certificado", label: "Certificado", width: 84, align: "center" },
  ...COLA_COMENTARIOS,
]

const COLS_EQUIPOS: InformeColumn[] = [
  { id: "nombre", label: "Nombre", width: 150 },
  { id: "tipo", label: "Tipo", width: 140 },
  { id: "categoria", label: "Categoría", width: 96 },
  { id: "nivel", label: "Nivel", width: 108 },
  { id: "capacidad", label: "Capacidad", width: 92 },
  { id: "puertosTotales", label: "Puertos totales", width: 98, align: "right" },
  { id: "puertosLibres", label: "Puertos libres", width: 96, align: "right" },
  { id: "enProyecto", label: "En proyecto", width: 80, align: "center" },
  { id: "implementado", label: "Implementado", width: 92, align: "center" },
  { id: "certificado", label: "Certificado", width: 84, align: "center" },
  ...COLA_COMENTARIOS,
]

const COLS_PENDIENTES: InformeColumn[] = [
  { id: "elementoNombre", label: "Elemento", width: 160 },
  { id: "tipo", label: "Tipo", width: 140 },
  { id: "pendienteTexto", label: "Pendiente", width: 280 },
  { id: "pendienteCompletado", label: "Completado", width: 90, align: "center" },
  { id: "pendienteFecha", label: "Fecha", width: 140 },
  ...COLA_COMENTARIOS,
]

/** Columnas de la tabla resumen de la pestaña "General". */
export const COLUMNS_GENERAL: InformeColumn[] = [
  { id: "etiqueta", label: "Tipo de elemento", width: 220 },
  { id: "cantidad", label: "Cantidad", width: 100, align: "right" },
  { id: "detalle", label: "Detalle", width: 320 },
]

export const INFORM_COLUMNS: Record<InformeTabId, InformeColumn[]> = {
  general: COLUMNS_GENERAL,
  cables: COLS_CABLES,
  cajas: COLS_CAJAS,
  pop: COLS_CONTENEDOR,
  gabinetes: COLS_CONTENEDOR,
  clientes: COLS_CLIENTES,
  prospecto: COLS_CLIENTES,
  inmuebles: COLS_GENERICO,
  condominios: COLS_GENERICO,
  postes: COLS_POSTES,
  camaras: COLS_GENERICO,
  ductos: COLS_DUCTOS,
  equipos: COLS_EQUIPOS,
  regiones: COLS_GENERICO,
  pendientes: COLS_PENDIENTES,
}

/** Columnas booleanas (se pintan como ✓ / — en la grilla). */
export const COLUMNAS_BOOLEANAS = new Set([
  "enProyecto",
  "implementado",
  "certificado",
  "iluminado",
  "compartida",
  "utilizable",
  "pendienteCompletado",
])
