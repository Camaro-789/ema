/** Tipos del modal "Inicio y Fin de Fibra" de Caja/Manga (motor ↔ isla React). */

export interface InicioFinFibraFila {
  cable: string
  lado: string
  capacidad: string
  inicio: string
  fin: string
}

export interface InicioFinFibraModalPayload {
  filas: InicioFinFibraFila[]
}

export interface InicioFinFibraModalBridge {
  openInicioFinFibraModal?: (payload: InicioFinFibraModalPayload) => void
  closeInicioFinFibraModal?: () => void
}
