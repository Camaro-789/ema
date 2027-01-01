import { useMemo, useSyncExternalStore } from 'react'
import {
  ETIQUETA_TIPOS,
  labelVisibility,
  shouldShowLabelForType,
  type EtiquetaTipoKey,
  type LabelVisibilityState,
} from './labelVisibility'

export interface UseLabelVisibilityResult {
  visibility: LabelVisibilityState
  visibleCount: number
  totalCount: number
  isVisible: (tipo: string | null | undefined) => boolean
  toggle: (key: EtiquetaTipoKey) => boolean
  setVisible: (key: EtiquetaTipoKey, visible: boolean) => void
  setAll: (visible: boolean) => void
}

export function useLabelVisibility(): UseLabelVisibilityResult {
  const visibility = useSyncExternalStore(
    labelVisibility.subscribe,
    labelVisibility.getSnapshot,
    labelVisibility.getSnapshot
  )

  return useMemo(() => {
    const visibleCount = ETIQUETA_TIPOS.reduce(
      (acc, item) => acc + (visibility[item.key] ? 1 : 0),
      0
    )
    return {
      visibility,
      visibleCount,
      totalCount: ETIQUETA_TIPOS.length,
      isVisible: (tipo) => shouldShowLabelForType(tipo, visibility),
      toggle: labelVisibility.toggle,
      setVisible: labelVisibility.setVisible,
      setAll: labelVisibility.setAll,
    }
  }, [visibility])
}
