import type { PlantillaBloque, PlantillaConfigJson, TipoDocumentoPlantilla } from './types.ts'

export const TIPOS_BLOQUE_PLANTILLA = [
  'resumen_ejecutivo',
  'tabla_bom_costos',
  'tabla_materiales_tecnico_sin_precios',
  'desglose_elementos',
  'croquis_mapa_o_diagrama',
  'matriz_puertos_fusiones',
  'checklist_campo',
  'notas_terminos',
  'firmas',
] as const

export function normalizarPlantillaConfig(
  raw: Partial<PlantillaConfigJson> | null | undefined,
  tipoDocumento: TipoDocumentoPlantilla
): PlantillaConfigJson {
  const tituloDefault = tipoDocumento.replace(/_/g, ' ').toUpperCase()
  const bloquesBase: PlantillaBloque[] = Array.isArray(raw?.bloques)
    ? raw.bloques.map((b, idx) => ({
        id: String(b.id || `b-${idx + 1}`),
        tipo: String(b.tipo || 'resumen_ejecutivo'),
        titulo: String(b.titulo || b.tipo || `Bloque ${idx + 1}`),
        visible: b.visible !== false,
        orden: Number.isFinite(Number(b.orden)) ? Number(b.orden) : idx + 1,
        mostrarPrecios: b.mostrarPrecios,
      }))
    : [
        { id: 'b1', tipo: 'resumen_ejecutivo', titulo: 'Resumen ejecutivo', visible: true, orden: 1 },
        {
          id: 'b2',
          tipo: tipoDocumento === 'cotizacion' ? 'tabla_bom_costos' : 'tabla_materiales_tecnico_sin_precios',
          titulo: tipoDocumento === 'cotizacion' ? 'Presupuesto desglosado (BOM)' : 'Lista técnica sin precios',
          visible: true,
          orden: 2,
          mostrarPrecios: tipoDocumento === 'cotizacion',
        },
        { id: 'b3', tipo: 'firmas', titulo: 'Firmas y conformidad', visible: true, orden: 3 },
      ]

  const ordenados = [...bloquesBase]
    .sort((a, b) => a.orden - b.orden)
    .map((b, idx) => ({ ...b, orden: idx + 1 }))

  return {
    encabezado: {
      mostrarLogo: raw?.encabezado?.mostrarLogo !== false,
      mostrarDatosFiscales: raw?.encabezado?.mostrarDatosFiscales !== false,
      mostrarFolio: raw?.encabezado?.mostrarFolio !== false,
      mostrarFecha: raw?.encabezado?.mostrarFecha !== false,
      tituloDocumento: String(raw?.encabezado?.tituloDocumento || tituloDefault),
    },
    metadatos: {
      proyecto: raw?.metadatos?.proyecto !== false,
      cliente: Boolean(raw?.metadatos?.cliente),
      areaPerimetro: raw?.metadatos?.areaPerimetro !== false,
      gps: Boolean(raw?.metadatos?.gps ?? tipoDocumento.startsWith('ficha_')),
      tecnico: Boolean(raw?.metadatos?.tecnico ?? tipoDocumento.startsWith('ficha_')),
      vigencia: Boolean(raw?.metadatos?.vigencia ?? tipoDocumento === 'cotizacion'),
    },
    bloques: ordenados,
    firmas: {
      habilitado: raw?.firmas?.habilitado !== false,
      izquierda: String(raw?.firmas?.izquierda || 'Elaborado por'),
      derecha: String(raw?.firmas?.derecha || 'Aprobado por'),
    },
    qr: {
      habilitado: raw?.qr?.habilitado !== false,
      etiqueta: String(raw?.qr?.etiqueta || 'Verificación de documento'),
    },
    piePagina: String(raw?.piePagina ?? 'Documento generado por MapOLT / FiberMap.'),
    notas: String(raw?.notas ?? ''),
    checklist: Array.isArray(raw?.checklist)
      ? raw.checklist.map((item) => String(item)).filter(Boolean)
      : [],
  }
}

export function moverBloque(
  bloques: PlantillaBloque[],
  index: number,
  direccion: -1 | 1
): PlantillaBloque[] {
  const destino = index + direccion
  if (index < 0 || index >= bloques.length || destino < 0 || destino >= bloques.length) {
    return bloques
  }
  const copia = [...bloques]
  const tmp = copia[index]
  copia[index] = copia[destino]
  copia[destino] = tmp
  return copia.map((b, idx) => ({ ...b, orden: idx + 1 }))
}

export function alternarBloque(bloques: PlantillaBloque[], bloqueId: string): PlantillaBloque[] {
  return bloques.map((b) => (b.id === bloqueId ? { ...b, visible: !b.visible } : b))
}

/**
 * Genera una matriz visual determinista tipo código de verificación 21×21
 * (sin dependencias externas ni `<svg>` inline) para renderizar en `<canvas>`.
 */
export function generarMatrizQrDeterminista(payload: string, size = 21): boolean[][] {
  const matrix: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  )

  const pintarFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const borde = r === 0 || r === 6 || c === 0 || c === 6
        const centro = r >= 2 && r <= 4 && c >= 2 && c <= 4
        if (r0 + r < size && c0 + c < size) {
          matrix[r0 + r][c0 + c] = borde || centro
        }
      }
    }
  }

  pintarFinder(0, 0)
  pintarFinder(0, size - 7)
  pintarFinder(size - 7, 0)

  let hash = 2166136261
  const texto = String(payload || 'MAPOLT')
  for (let i = 0; i < texto.length; i += 1) {
    hash ^= texto.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const enEsquina =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8)
      if (enEsquina) continue
      hash ^= (r * 31 + c * 17) & 0xff
      hash = Math.imul(hash, 16777619)
      matrix[r][c] = (hash >>> 0) % 2 === 0
    }
  }
  return matrix
}
