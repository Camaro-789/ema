/**
 * domTypes.ts
 * Tipos de estado y hooks de Caja/Manga que referencian tipos DOM del navegador.
 * Separados de `types.ts` para que los módulos puros puedan testearse en Node 24.
 */
import type {
  BoxPropsData,
  CatalogoTipoItem,
  CatalogosCaja,
  CurrentCajaRef,
  EtiquetaCatalogoItem,
  LienzoServidorDto,
  PopNodoDto,
  Pos2D,
  TorchTraceState,
  UndoAction,
  Waypoint,
} from './types'

export interface ConnectionEndpoint {
  element: HTMLElement
  type?: string
  fibraId: number | null
  portId: number | null
}

export interface DraggingState {
  kind?: 'cable' | 'device'
  id?: string | number
  cableId?: number | null
  element?: HTMLElement
  x: number
  y: number
  left: number
  top: number
}

export interface PopPapelState {
  modal: HTMLDivElement | null
  activeTab: string
  zoom: number
  lampOn: boolean
  torchDirection: 'left' | 'right' | null
  dragging: DraggingState | null
  current: CurrentCajaRef | null
  nodeData: PopNodoDto | null
  splitterTypes: CatalogoTipoItem[]
  catalogTypes: Partial<CatalogosCaja>
  cablePositions: Record<string, Pos2D>
  devicePositions: Record<string, Pos2D>
  closedBuffers: Set<string>
  connectionWaypoints: Record<string, Waypoint[]>
  activeLineKey: string | null
  activeTool: string | null
  activeTorchKeys: Set<string>
  activeTorchTrace: TorchTraceState | null
  currentTorchSeq: number
  commOn: boolean
  showPowerBadges: boolean
  activeRightTab: string | null
  isWinMaximized: boolean
  savedWinRect: { w: number; h: number } | null
  boxPropsData: BoxPropsData | null
  boxCatalogoTags: EtiquetaCatalogoItem[]
  nodeCache: Map<number | string, PopNodoDto>
  undoStack: UndoAction[]
  redoStack: UndoAction[]
  connectionSelection: ConnectionEndpoint | null
}

export interface PopPapelHooks {
  render: () => void
  dibujarConexiones: () => void
  cargarNodo: () => Promise<void>
  guardarEstadoCaja: () => void
  lienzoPapel: () => LienzoServidorDto | null
  pushUndo: (action: UndoAction) => void
  actualizarBotonesUndoRedo: () => void
  abrir: (id: number | string, opciones?: Record<string, unknown>) => void
  cerrar: () => void
  mostrarAviso: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void
  confirmarAccion: (
    message: string,
    opts?: { title?: string; confirmLabel?: string; danger?: boolean }
  ) => Promise<boolean>
  renderTab: (category: string) => Node
}
