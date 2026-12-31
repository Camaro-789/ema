/** Tipos del modal "Reflectometría OTDR" de Caja/Manga (motor ↔ isla React). */

export interface OtdrCajaCableOption {
  value: string
  label: string
  selected: boolean
}

export interface OtdrCajaFibraFila {
  cableHilo: string
  color: string
  atenuacion: string
  nivelRx: string
  conSenal: boolean
  trazabilidad: string
}

export type OtdrCajaPreview =
  | { tipo: "inicial" }
  | { tipo: "punto"; punto: string; detalle: string }

export interface OtdrCajaModalPayload {
  titulo: string
  eyebrow: string
  direccionTexto: string
  opcionesCable: OtdrCajaCableOption[]
  empalmesCount: number
  puertosCount: number
  filas: OtdrCajaFibraFila[]
  textoVacio: string
  notaFinal: string
  previewInicial: string
  onPreview: (cableValue: string, distanciaValue: string) => OtdrCajaPreview | null
  onLocalizar: (cableValue: string, distanciaValue: string) => boolean
}

export interface OtdrCajaModalBridge {
  openOtdrCajaModal?: (payload: OtdrCajaModalPayload) => void
  closeOtdrCajaModal?: () => void
}
