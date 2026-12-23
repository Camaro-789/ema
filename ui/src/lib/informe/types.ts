/**
 * types.ts — Contrato de las 15 pestañas del Informe FTTH.
 *
 * El orden y las etiquetas replican la ventana "Informe" de OZMap:
 * General · Cables · Cajas · POP · Gabinetes · Clientes · Prospecto ·
 * Inmuebles · Condominios · Postes · Cámaras de registro · Ductos · Equipos ·
 * Regiones · Pendientes.
 */
import type { InformeFeature } from "./geo"

export const INFORME_TABS = [
  { id: "general", label: "General" },
  { id: "cables", label: "Cables" },
  { id: "cajas", label: "Cajas" },
  { id: "pop", label: "POP" },
  { id: "gabinetes", label: "Gabinetes" },
  { id: "clientes", label: "Clientes" },
  { id: "prospecto", label: "Prospecto" },
  { id: "inmuebles", label: "Inmuebles" },
  { id: "condominios", label: "Condominios" },
  { id: "postes", label: "Postes" },
  { id: "camaras", label: "Cámaras de registro" },
  { id: "ductos", label: "Ductos" },
  { id: "equipos", label: "Equipos" },
  { id: "regiones", label: "Regiones" },
  { id: "pendientes", label: "Pendientes" },
] as const

export type InformeTabId = (typeof INFORME_TABS)[number]["id"]

/** Dataset agrupado por pestaña. Cada lista son features ya normalizadas. */
export type InformeDataset = Record<InformeTabId, InformeFeature[]>

/** Origen de una fila: elemento del mapa, cliente CRM o pendiente de caja. */
export type InformeOrigen = "elemento" | "cliente" | "pendiente"

/** Claves de `properties.informe` que precalcula `construirDatasetInforme`. */
export interface InformeValores {
  nombre: string
  tipo: string
  categoria: string
  colorFibra: { n: number; nombre: string; hex: string } | null
  colorTubo: { n: number; nombre: string; hex: string } | null
  nivel: string
  capacidad: string
  puertosTotales: number | null
  puertosLibres: number | null
  ocupados: number | null
  clientes: number | null
  reservados: number | null
  enProyecto: boolean
  implementado: boolean
  certificado: boolean
  iluminado: boolean
  compartida: boolean
  utilizable: boolean
  direccion: string
  etiqueta: string
  codigo: string
  estado: string
  estadoRed: string
  telefono: string
  cantidad: string | number
  pendientes: number
  comentarios: string
  proyecto: string
  creado: string
  longitudM: number | null
  pendienteTexto: string
  pendienteCompletado: boolean
  pendienteFecha: string
  elementoNombre: string
  elementoId: number | null
}

export function valoresInformeVacios(): InformeValores {
  return {
    nombre: "",
    tipo: "",
    categoria: "",
    colorFibra: null,
    colorTubo: null,
    nivel: "",
    capacidad: "",
    puertosTotales: null,
    puertosLibres: null,
    ocupados: null,
    clientes: null,
    reservados: null,
    enProyecto: false,
    implementado: false,
    certificado: false,
    iluminado: false,
    compartida: false,
    utilizable: false,
    direccion: "",
    etiqueta: "",
    codigo: "",
    estado: "",
    estadoRed: "",
    telefono: "",
    cantidad: "",
    pendientes: 0,
    comentarios: "",
    proyecto: "",
    creado: "",
    longitudM: null,
    pendienteTexto: "",
    pendienteCompletado: false,
    pendienteFecha: "",
    elementoNombre: "",
    elementoId: null,
  }
}

/** Dataset vacío con las 15 pestañas presentes. */
export function datasetInformeVacio(): InformeDataset {
  const vacio = {} as Record<InformeTabId, InformeFeature[]>
  for (const tab of INFORME_TABS) vacio[tab.id] = []
  return vacio
}

/** Etiqueta legible de una pestaña por id. */
export function etiquetaTab(id: InformeTabId): string {
  const tab = INFORME_TABS.find((t) => t.id === id)
  return tab ? tab.label : id
}
