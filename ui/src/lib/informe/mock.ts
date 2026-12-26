/**
 * mock.ts — Dataset de ejemplo realista para probar el filtro del Informe sin
 * depender del proyecto activo (incluye el caso `GEN_1X8` / `CAJA 1X8 2DO` /
 * `NAP 2LVL` con `3 Verde` y `1 Azul`).
 *
 * Se usa desde `appController.openInformeDemo()` para validar el filtrado
 * por polígono de inmediato. En producción el dataset siempre viene de la API.
 */
import { datasetInformeVacio, valoresInformeVacios, type InformeDataset, type InformeTabId, type InformeValores } from "./types"
import { colorTia598 } from "./dataset"
import type { InformeFeature, InformePolygon } from "./geo"

/** Polígono de ejemplo (cuadrado de ~500 m sobre San Cristóbal, Táchira). */
export const MOCK_INFORME_POLIGONO: InformePolygon = {
  type: "Polygon",
  coordinates: [
    [
      [-72.2355, 7.772],
      [-72.231, 7.772],
      [-72.231, 7.7755],
      [-72.2355, 7.7755],
      [-72.2355, 7.772],
    ],
  ],
}

function punto(lon: number, lat: number) {
  return { type: "Point", coordinates: [lon, lat] }
}

function linea(a: [number, number], b: [number, number], medio?: [number, number]) {
  const coords = medio ? [a, medio, b] : [a, b]
  return { type: "LineString", coordinates: coords }
}

function rectangulo(lon: number, lat: number, ancho: number, alto: number) {
  return {
    type: "Polygon",
    coordinates: [
      [
        [lon, lat],
        [lon + ancho, lat],
        [lon + ancho, lat + alto],
        [lon, lat + alto],
        [lon, lat],
      ],
    ],
  }
}

type ValoresParciales = Partial<InformeValores>

function valores(base: ValoresParciales): InformeValores {
  return { ...valoresInformeVacios(), proyecto: "Proyecto Demostración", ...base }
}

function fila(
  dataset: InformeDataset,
  tab: InformeTabId,
  clave: string,
  refId: number | null,
  geometry: InformeFeature["geometry"],
  informe: InformeValores,
  origen: "elemento" | "cliente" | "pendiente" = "elemento"
): InformeFeature {
  const feature: InformeFeature = {
    type: "Feature",
    id: clave,
    geometry,
    properties: {
      informe,
      __clave: clave,
      __origen: origen,
      __refId: refId,
      __tab: tab,
      __props: null,
    },
  }
  dataset[tab].push(feature)
  return feature
}

/** Dataset de ejemplo: todo lo que caería dentro del polígono de prueba. */
export function construirDatasetDemo(): InformeDataset {
  const dataset = datasetInformeVacio()

  // ── Cajas (incluye el caso pedido: GEN_1X8 · CAJA 1X8 2DO · NAP 2LVL) ────
  fila(dataset, "cajas", "demo-caja-1", 901, punto(-72.2335, 7.7742), valores({
    nombre: "GEN_1X8",
    tipo: "CAJA 1X8 2DO",
    categoria: "cajanap",
    colorFibra: colorTia598(3),
    colorTubo: colorTia598(1),
    nivel: "NAP 2LVL",
    capacidad: "8 Puertos",
    puertosTotales: 8,
    puertosLibres: 5,
    ocupados: 3,
    clientes: 2,
    reservados: 1,
    enProyecto: false,
    implementado: true,
    certificado: true,
    iluminado: true,
    compartida: false,
    direccion: "Av. Ferrero con Calle 4, San Cristóbal",
    etiqueta: "Manga Troncal",
    cantidad: 3,
    pendientes: 2,
    comentarios: "Caja certificada en campo",
    creado: "2026-11-02T14:05:00",
    elementoId: 901,
  }))
  fila(dataset, "cajas", "demo-caja-2", 902, punto(-72.2324, 7.7729), valores({
    nombre: "NAP_02",
    tipo: "CAJA 1X16 1ER",
    categoria: "cajanap",
    colorFibra: colorTia598(4),
    colorTubo: colorTia598(2),
    nivel: "NAP 1LVL",
    capacidad: "16 Puertos",
    puertosTotales: 16,
    puertosLibres: 9,
    ocupados: 7,
    clientes: 6,
    reservados: 1,
    implementado: true,
    certificado: false,
    iluminado: false,
    direccion: "Carrera 12, Barrio Obrero",
    etiqueta: "Distribución",
    cantidad: 7,
    pendientes: 0,
    comentarios: "",
    creado: "2026-10-18T09:20:00",
    elementoId: 902,
  }))
  // Fuera del polígono (no debe aparecer en el Informe)
  fila(dataset, "cajas", "demo-caja-3", 903, punto(-72.2395, 7.7695), valores({
    nombre: "NAP_99",
    tipo: "CAJA 1X8 2DO",
    categoria: "cajanap",
    colorFibra: colorTia598(3),
    colorTubo: colorTia598(1),
    nivel: "NAP 2LVL",
    capacidad: "8 Puertos",
    puertosTotales: 8,
    puertosLibres: 8,
    ocupados: 0,
    clientes: 0,
    reservados: 0,
    implementado: true,
    etiqueta: "Fuera de área",
    elementoId: 903,
  }))

  // ── Cables ───────────────────────────────────────────────────────────────
  fila(dataset, "cables", "demo-cable-1", 911, linea([-72.2351, 7.7735], [-72.2314, 7.7745], [-72.2333, 7.774]), valores({
    nombre: "Cable #911",
    tipo: "ADSS 12 H 1 BUFER",
    categoria: "cables",
    colorFibra: colorTia598(12),
    colorTubo: colorTia598(1),
    nivel: "Distribución",
    longitudM: 430,
    implementado: true,
    certificado: true,
    iluminado: true,
    etiqueta: "Troncal",
    comentarios: "Cable con buffer 1x12",
    elementoId: 911,
  }))
  // Cruza el área sin extremos dentro: debe entrar por intersección.
  fila(dataset, "cables", "demo-cable-2", 912, linea([-72.2335, 7.77], [-72.2335, 7.776]), valores({
    nombre: "Cable #912",
    tipo: "DROP 2 HILOS",
    categoria: "cables",
    colorFibra: colorTia598(2),
    colorTubo: colorTia598(1),
    nivel: "Derivaciones",
    longitudM: 690,
    implementado: false,
    enProyecto: true,
    etiqueta: "",
    comentarios: "Cruce de norte a sur por el área",
    elementoId: 912,
  }))
  fila(dataset, "cables", "demo-cable-3", 913, linea([-72.243, 7.768], [-72.240, 7.769]), valores({
    nombre: "Cable #913",
    tipo: "ADSS 24 H 2 BUFER",
    categoria: "cables",
    colorFibra: colorTia598(12),
    colorTubo: colorTia598(2),
    nivel: "Troncal",
    longitudM: 520,
    implementado: true,
    etiqueta: "Fuera de área",
    elementoId: 913,
  }))

  // ── Ductos ───────────────────────────────────────────────────────────────
  fila(dataset, "ductos", "demo-ducto-1", 921, linea([-72.235, 7.775], [-72.2315, 7.775]), valores({
    nombre: "Ducto HDPE 110mm #921",
    tipo: "Ducto HDPE 110mm",
    categoria: "ducto",
    nivel: "Subterráneo",
    longitudM: 380,
    implementado: true,
    etiqueta: "Banco de ductos",
    elementoId: 921,
  }))

  // ── Postes ───────────────────────────────────────────────────────────────
  const postes: Array<[number, number, number]> = [
    [931, -72.2346, 7.7748],
    [932, -72.2332, 7.773],
    [933, -72.2318, 7.7746],
  ]
  for (const [id, lon, lat] of postes) {
    fila(dataset, "postes", `demo-poste-${id}`, id, punto(lon, lat), valores({
      nombre: `Poste #${id}`,
      tipo: "Poste Estándar 9m",
      categoria: "poste",
      nivel: "Concreto 9m",
      utilizable: true,
      implementado: true,
      certificado: id === 931,
      etiqueta: "Red aérea",
      elementoId: id,
    }))
  }
  fila(dataset, "postes", "demo-poste-934", 934, punto(-72.2405, 7.7688), valores({
    nombre: "Poste #934",
    tipo: "Poste Estándar 9m",
    categoria: "poste",
    utilizable: false,
    implementado: false,
    etiqueta: "Fuera de área",
    elementoId: 934,
  }))

  // ── Equipos (splitter / ODF) ─────────────────────────────────────────────
  fila(dataset, "equipos", "demo-eq-1", 941, punto(-72.2335, 7.7742), valores({
    nombre: "SPL-1X8-AC",
    tipo: "Splitter 1x8",
    categoria: "splitter",
    nivel: "NAP 2LVL",
    capacidad: "8 salidas",
    puertosTotales: 8,
    puertosLibres: 5,
    ocupados: 3,
    implementado: true,
    certificado: true,
    etiqueta: "Splitter interno",
    elementoId: 941,
  }))
  fila(dataset, "equipos", "demo-eq-2", 942, punto(-72.2324, 7.7729), valores({
    nombre: "ODF-16P",
    tipo: "ODF 1 (Patch 16P)",
    categoria: "odf",
    capacidad: "16 puertos",
    puertosTotales: 16,
    puertosLibres: 11,
    ocupados: 5,
    implementado: true,
    etiqueta: "Cabecera",
    elementoId: 942,
  }))

  // ── POP y Gabinetes ──────────────────────────────────────────────────────
  fila(dataset, "pop", "demo-pop-1", 951, punto(-72.2314, 7.7752), valores({
    nombre: "Armario OLT HUB",
    tipo: "POP",
    categoria: "armario",
    nivel: "olt_hub",
    capacidad: "4 slots",
    puertosTotales: 64,
    puertosLibres: 40,
    ocupados: 24,
    clientes: 18,
    reservados: 4,
    implementado: true,
    certificado: true,
    compartida: true,
    direccion: "Sede principal, Av. Universidad",
    etiqueta: "POP principal",
    elementoId: 951,
  }))
  fila(dataset, "gabinetes", "demo-gab-1", 952, punto(-72.235, 7.7725), valores({
    nombre: "Gabinete de calle 02",
    tipo: "Gabinete 12U",
    categoria: "gabinete",
    capacidad: "12U",
    puertosTotales: 24,
    puertosLibres: 18,
    ocupados: 6,
    implementado: true,
    direccion: "Calle 5 con Carrera 9",
    etiqueta: "Gabinete",
    elementoId: 952,
  }))

  // ── Clientes / Prospecto ─────────────────────────────────────────────────
  fila(dataset, "clientes", "demo-cli-1", 11, punto(-72.2338, 7.7747), valores({
    nombre: "María Alejandra Pérez",
    tipo: "Cliente",
    categoria: "cliente",
    codigo: "CL-00011",
    estado: "activo",
    estadoRed: "Certificado",
    direccion: "Calle 4 #12-55, San Cristóbal",
    telefono: "+58 276 555 1122",
    implementado: true,
    certificado: true,
    creado: "2026-09-12T10:10:00",
    elementoId: 11,
  }), "cliente")
  fila(dataset, "clientes", "demo-cli-2", 12, punto(-72.2321, 7.7736), valores({
    nombre: "Comercial La Frontera C.A.",
    tipo: "Cliente",
    categoria: "cliente",
    codigo: "CL-00012",
    estado: "activo",
    estadoRed: "Implantado",
    direccion: "Av. Ferrero, Local 3",
    telefono: "+58 276 555 3344",
    implementado: true,
    certificado: false,
    creado: "2026-10-01T16:45:00",
    elementoId: 12,
  }), "cliente")
  fila(dataset, "prospecto", "demo-pro-1", 21, punto(-72.2349, 7.7732), valores({
    nombre: "José Gregorio Rondón",
    tipo: "Cliente",
    categoria: "cliente",
    codigo: "CL-00021",
    estado: "prospecto",
    estadoRed: "No implantado",
    direccion: "Calle 6 #8-40",
    telefono: "+58 276 555 8899",
    implementado: false,
    certificado: false,
    creado: "2026-12-01T08:00:00",
    elementoId: 21,
  }), "cliente")
  fila(dataset, "clientes", "demo-cli-3", 13, punto(-72.2412, 7.7678), valores({
    nombre: "Cliente fuera de área",
    tipo: "Cliente",
    categoria: "cliente",
    codigo: "CL-00013",
    estado: "activo",
    estadoRed: "Implantado",
    implementado: true,
    elementoId: 13,
  }), "cliente")

  // ── Inmuebles / Cámaras / Condominios / Regiones ─────────────────────────
  fila(dataset, "inmuebles", "demo-inm-1", 961, punto(-72.233, 7.774), valores({
    nombre: "Edificio Torre Sur",
    tipo: "Inmueble",
    categoria: "inmueble",
    direccion: "Carrera 9 con Calle 4",
    etiqueta: "Inmueble",
    elementoId: 961,
  }))
  fila(dataset, "camaras", "demo-cam-1", 971, punto(-72.2339, 7.7734), valores({
    nombre: "Cámara de registro #1",
    tipo: "Cámara 60x60",
    categoria: "camara",
    nivel: "Subterránea",
    elementoId: 971,
  }))
  fila(dataset, "condominios", "demo-cond-1", 981, rectangulo(-72.2342, 7.7735, 0.0006, 0.0004), valores({
    nombre: "Condominio Los Cedros",
    tipo: "Condominio",
    categoria: "condominio",
    elementoId: 981,
  }))
  fila(dataset, "regiones", "demo-reg-1", 991, rectangulo(-72.2348, 7.7725, 0.002, 0.002), valores({
    nombre: "Región Norte",
    tipo: "Región",
    categoria: "region",
    etiqueta: "Zona comercial",
    elementoId: 991,
  }))

  // ── Pendientes (hijos de las cajas, heredan su geometría) ────────────────
  fila(dataset, "pendientes", "demo-pend-1", 901, punto(-72.2335, 7.7742), valores({
    nombre: "GEN_1X8",
    elementoNombre: "GEN_1X8",
    elementoId: 901,
    tipo: "CAJA 1X8 2DO",
    categoria: "cajanap",
    pendienteTexto: "Instalar etiqueta de identificación en puerta",
    pendienteCompletado: false,
    pendienteFecha: "2026-12-20 09:15",
  }), "pendiente")
  fila(dataset, "pendientes", "demo-pend-2", 901, punto(-72.2335, 7.7742), valores({
    nombre: "GEN_1X8",
    elementoNombre: "GEN_1X8",
    elementoId: 901,
    tipo: "CAJA 1X8 2DO",
    categoria: "cajanap",
    pendienteTexto: "Certificar hilos 7 y 8",
    pendienteCompletado: true,
    pendienteFecha: "2026-12-18 11:40",
  }), "pendiente")

  return dataset
}
