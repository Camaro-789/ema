/** Tipos del modal "Cálculo de Potencia Óptica PON" de Caja/Manga (motor ↔ isla React). */

export interface ResumenPotenciaStat {
  fondo: string
  borde: string
  colorLabel: string
  etiqueta: string
  colorValor: string
  valor: string
}

export interface ResumenPotenciaFila {
  equipo: string
  puerto: string
  potencia: string
  conSenal: boolean
  origen: string
}

export interface ResumenPotenciaModalPayload {
  stats: ResumenPotenciaStat[]
  filas: ResumenPotenciaFila[]
}

export interface ResumenPotenciaModalBridge {
  openResumenPotenciaModal?: (payload: ResumenPotenciaModalPayload) => void
  closeResumenPotenciaModal?: () => void
}
