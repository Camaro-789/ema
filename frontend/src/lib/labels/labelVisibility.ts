export type EtiquetaTipoKey =
  | 'poste'
  | 'cajanap'
  | 'manga'
  | 'ducto'
  | 'splitter'
  | 'switches'
  | 'odf'
  | 'fusion'
  | 'luminaria'
  | 'armario'
  | 'olt'
  | 'cables'
  | 'cliente'

export interface EtiquetaTipoDef {
  readonly key: EtiquetaTipoKey
  readonly label: string
  readonly iconKey: EtiquetaTipoKey
}

/**
 * Catálogo completo de tipos provenientes de "Agregar objetos", en el mismo orden
 * canónico del dock, usados para mostrar u ocultar únicamente sus habladores/nombres.
 */
export const ETIQUETA_TIPOS: readonly EtiquetaTipoDef[] = Object.freeze([
  { key: 'poste', label: 'Poste', iconKey: 'poste' },
  { key: 'cajanap', label: 'Caja NAP', iconKey: 'cajanap' },
  { key: 'manga', label: 'Manga', iconKey: 'manga' },
  { key: 'ducto', label: 'Ducto', iconKey: 'ducto' },
  { key: 'splitter', label: 'Splitter', iconKey: 'splitter' },
  { key: 'switches', label: 'Switch', iconKey: 'switches' },
  { key: 'odf', label: 'ODF', iconKey: 'odf' },
  { key: 'fusion', label: 'Fusión', iconKey: 'fusion' },
  { key: 'luminaria', label: 'Luminaria', iconKey: 'luminaria' },
  { key: 'armario', label: 'Armario', iconKey: 'armario' },
  { key: 'olt', label: 'OLT', iconKey: 'olt' },
  { key: 'cables', label: 'Cable', iconKey: 'cables' },
  { key: 'cliente', label: 'Cliente', iconKey: 'cliente' },
])

export type LabelVisibilityState = Readonly<Record<EtiquetaTipoKey, boolean>>

export const ETIQUETA_MAP_ALIAS_GROUPS: Readonly<Record<EtiquetaTipoKey, readonly string[]>> = Object.freeze({
  poste: ['poste', 'postes', 'post', 'pole', 'poles'],
  cajanap: ['cajanap', 'caja', 'cajas', 'nap', 'caja_nap', 'caja-nap', 'cto'],
  manga: ['manga', 'mangas'],
  ducto: ['ducto', 'ductos'],
  splitter: ['splitter', 'splitters'],
  switches: ['switches', 'switch'],
  odf: ['odf', 'odfs'],
  fusion: ['fusion', 'fusiones', 'empalme', 'empalmes'],
  luminaria: ['luminaria', 'luminarias'],
  armario: ['armario', 'armarios', 'pop', 'gabinete', 'gabinetes'],
  olt: ['olt', 'olts'],
  cables: ['cables', 'cable', 'fibra', 'fibras'],
  cliente: ['cliente', 'clientes', 'ont', 'inmueble', 'abonado'],
})

const ALIAS_TO_KEY: Readonly<Record<string, EtiquetaTipoKey>> = (() => {
  const map: Record<string, EtiquetaTipoKey> = {}
  for (const [key, aliases] of Object.entries(ETIQUETA_MAP_ALIAS_GROUPS) as Array<
    [EtiquetaTipoKey, readonly string[]]
  >) {
    map[key] = key
    for (const alias of aliases) {
      map[alias] = key
    }
  }
  return Object.freeze(map)
})()

export function normalizeEtiquetaTipoKey(raw: string | null | undefined): EtiquetaTipoKey | null {
  const normalized = String(raw || '').toLowerCase().trim()
  if (!normalized) return null
  return ALIAS_TO_KEY[normalized] ?? null
}

export function createDefaultVisibilityState(initialVisible = true): LabelVisibilityState {
  const record = {} as Record<EtiquetaTipoKey, boolean>
  for (const item of ETIQUETA_TIPOS) {
    record[item.key] = initialVisible
  }
  return Object.freeze(record)
}

export function shouldShowLabelForType(
  rawTipo: string | null | undefined,
  state: LabelVisibilityState
): boolean {
  const key = normalizeEtiquetaTipoKey(rawTipo)
  if (!key) return true
  return state[key]
}

export function getHiddenCategoryAliases(state: LabelVisibilityState): string[] {
  const hidden: string[] = []
  for (const item of ETIQUETA_TIPOS) {
    if (!state[item.key]) {
      hidden.push(...ETIQUETA_MAP_ALIAS_GROUPS[item.key])
    }
  }
  return hidden
}

export interface LabelVisibilityStore {
  getSnapshot: () => LabelVisibilityState
  subscribe: (listener: () => void) => () => void
  isVisible: (rawTipo: string | null | undefined) => boolean
  setVisible: (key: EtiquetaTipoKey, visible: boolean) => void
  toggle: (key: EtiquetaTipoKey) => boolean
  setAll: (visible: boolean) => void
  resetSession: () => void
}

/**
 * Store en memoria (solo sesión actual, sin localStorage ni persistencia en BD)
 * para visibilidad de etiquetas/habladores por tipo de elemento FTTH.
 */
export function createLabelVisibilityStore(): LabelVisibilityStore {
  let state: LabelVisibilityState = createDefaultVisibilityState(true)
  const listeners = new Set<() => void>()

  const emit = () => {
    listeners.forEach((listener) => {
      try {
        listener()
      } catch (err) {
        console.error('[labelVisibility] error en listener', err)
      }
    })
  }

  return {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    isVisible: (rawTipo) => shouldShowLabelForType(rawTipo, state),
    setVisible: (key, visible) => {
      if (state[key] === visible) return
      state = Object.freeze({ ...state, [key]: visible })
      emit()
    },
    toggle: (key) => {
      const next = !state[key]
      state = Object.freeze({ ...state, [key]: next })
      emit()
      return next
    },
    setAll: (visible) => {
      const changed = ETIQUETA_TIPOS.some((item) => state[item.key] !== visible)
      if (!changed) return
      state = createDefaultVisibilityState(visible)
      emit()
    },
    resetSession: () => {
      const changed = ETIQUETA_TIPOS.some((item) => !state[item.key])
      if (!changed) return
      state = createDefaultVisibilityState(true)
      emit()
    },
  }
}

export const labelVisibility = createLabelVisibilityStore()
