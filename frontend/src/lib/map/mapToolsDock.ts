export type MapToolsDockPanel = 'herramientas' | 'objetos' | 'etiquetas'

export interface MapToolsDockItemDef {
  readonly key: MapToolsDockPanel
  readonly id: string
  readonly panelId: string
  readonly label: string
  readonly eyebrow: string
  readonly requiresWrite: boolean
}

/**
 * Definición única de los 3 módulos del dock vertical izquierdo fuera de
 * `#sidebar-navy` (Herramientas de red, Agregar objetos y Etiquetas).
 */
export const MAP_TOOLS_DOCK_ITEMS: readonly MapToolsDockItemDef[] = Object.freeze([
  {
    key: 'herramientas',
    id: 'btn-menu-herramientas',
    panelId: 'flyout-herramientas',
    label: 'Herramientas de red',
    eyebrow: 'Utilidades de mapa',
    requiresWrite: false,
  },
  {
    key: 'objetos',
    id: 'btn-menu-objetos',
    panelId: 'flyout-objetos',
    label: 'Agregar objetos al mapa',
    eyebrow: 'Colocación',
    requiresWrite: true,
  },
  {
    key: 'etiquetas',
    id: 'btn-menu-etiquetas',
    panelId: 'flyout-etiquetas',
    label: 'Etiquetas',
    eyebrow: 'Visibilidad en sesión',
    requiresWrite: false,
  },
])

export function getMapToolsDockItem(key: MapToolsDockPanel): MapToolsDockItemDef {
  return MAP_TOOLS_DOCK_ITEMS.find((item) => item.key === key) ?? MAP_TOOLS_DOCK_ITEMS[0]
}

export function toggleDockPanel(
  current: MapToolsDockPanel | null,
  target: MapToolsDockPanel,
  canWrite: boolean
): MapToolsDockPanel | null {
  const item = getMapToolsDockItem(target)
  if (item.requiresWrite && !canWrite) return current === target ? null : current
  return current === target ? null : target
}

export function closeDockPanel(): null {
  return null
}
