/** Tipos del formulario "Mover <equipo>" del POP (motor ↔ isla React). */

export interface MoveEquipmentDestino {
  id: string
  label: string
}

export interface MoveEquipmentModalPayload {
  titulo: string
  rackLabel: string
  destinos: MoveEquipmentDestino[]
  puedeSubir: boolean
  puedeBajar: boolean
}

export interface MoveEquipmentModalBridge {
  openMoveEquipmentModal?: (payload: MoveEquipmentModalPayload) => void
  closeMoveEquipmentModal?: () => void
}
