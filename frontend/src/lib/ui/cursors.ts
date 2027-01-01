/**
 * Registro único de cursores contextuales para MapOLT / FiberMap.
 *
 * Toda herramienta interactiva (diagrama, papel dinámico, armario POP, conexiones)
 * debe consumir `getCursor(...)`, `applyCursor(...)` o las constantes `Cursor*` desde
 * este módulo. Prohibido escribir `cursor: url(...)` fuera de aquí.
 */

export type CursorFallback = 'crosshair' | 'pointer' | 'move' | 'not-allowed'

export type CursorHerramienta =
  | 'conectar'
  | 'empalmar'
  | 'dividir'
  | 'mover'
  | 'sangrar'
  | 'seleccionar'
  | 'prohibido'
  | 'eliminar'
  | 'linternaIzq'
  | 'linternaDer'

export interface CursorSpec {
  readonly id: CursorHerramienta
  readonly label: string
  readonly file: string
  readonly url: string
  readonly hotspot: readonly [number, number]
  readonly fallback: CursorFallback
  readonly cssValue: string
}

function buildCursorSpec(
  id: CursorHerramienta,
  label: string,
  file: string,
  hotspot: readonly [number, number],
  fallback: CursorFallback
): CursorSpec {
  const url = `/cursors/${file}`
  const [hx, hy] = hotspot
  return Object.freeze({
    id,
    label,
    file,
    url,
    hotspot,
    fallback,
    cssValue: `url("${url}") ${hx} ${hy}, ${fallback}`,
  })
}

export const CursorConectar: CursorSpec = buildCursorSpec(
  'conectar',
  'Conectar fibra / puerto',
  'conectar.svg',
  [4, 4],
  'crosshair'
)

export const CursorEmpalmar: CursorSpec = buildCursorSpec(
  'empalmar',
  'Empalmar / fusionar fibras',
  'empalmar.svg',
  [12, 12],
  'crosshair'
)

export const CursorDividir: CursorSpec = buildCursorSpec(
  'dividir',
  'Cortar / dividir conexión',
  'dividir.svg',
  [6, 6],
  'crosshair'
)

export const CursorMover: CursorSpec = buildCursorSpec(
  'mover',
  'Mover equipo o nodo',
  'mover.svg',
  [12, 12],
  'move'
)

export const CursorSangrar: CursorSpec = buildCursorSpec(
  'sangrar',
  'Sangrar cable en paso',
  'sangrar.svg',
  [6, 6],
  'crosshair'
)

export const CursorSeleccionar: CursorSpec = buildCursorSpec(
  'seleccionar',
  'Seleccionar elemento',
  'seleccionar.svg',
  [4, 3],
  'pointer'
)

export const CursorProhibido: CursorSpec = buildCursorSpec(
  'prohibido',
  'Acción no permitida',
  'prohibido.svg',
  [12, 12],
  'not-allowed'
)

export const CursorEliminar: CursorSpec = buildCursorSpec(
  'eliminar',
  'Eliminar elemento o conexión',
  'eliminar.svg',
  [12, 12],
  'not-allowed'
)

export const CursorLinternaIzq: CursorSpec = buildCursorSpec(
  'linternaIzq',
  'Linterna hacia la izquierda (origen)',
  'linterna-izq.svg',
  [3, 12],
  'crosshair'
)

export const CursorLinternaDer: CursorSpec = buildCursorSpec(
  'linternaDer',
  'Linterna hacia la derecha (clientes)',
  'linterna-der.svg',
  [21, 12],
  'crosshair'
)

export const CURSORS: Readonly<Record<CursorHerramienta, CursorSpec>> = Object.freeze({
  conectar: CursorConectar,
  empalmar: CursorEmpalmar,
  dividir: CursorDividir,
  mover: CursorMover,
  sangrar: CursorSangrar,
  seleccionar: CursorSeleccionar,
  prohibido: CursorProhibido,
  eliminar: CursorEliminar,
  linternaIzq: CursorLinternaIzq,
  linternaDer: CursorLinternaDer,
})

/** Devuelve el valor CSS listo para asignar a `style.cursor`. */
export function getCursor(herramienta: CursorHerramienta): string {
  return CURSORS[herramienta].cssValue
}

export interface CursorStyleTarget {
  style: {
    cursor: string
    setProperty?: (name: string, value: string | null) => void
  }
}

/** Aplica el cursor contextual de la herramienta o restaura el cursor por defecto si es null. */
export function applyCursor(
  target: CursorStyleTarget | null | undefined,
  herramienta: CursorHerramienta | null | undefined
): void {
  if (!target) return
  target.style.cursor = herramienta ? getCursor(herramienta) : ''
}

export const CURSOR_CSS_VARS: Readonly<Record<CursorHerramienta, string>> = Object.freeze({
  conectar: '--ftth-cursor-conectar',
  empalmar: '--ftth-cursor-empalmar',
  dividir: '--ftth-cursor-dividir',
  mover: '--ftth-cursor-mover',
  sangrar: '--ftth-cursor-sangrar',
  seleccionar: '--ftth-cursor-seleccionar',
  prohibido: '--ftth-cursor-prohibido',
  eliminar: '--ftth-cursor-eliminar',
  linternaIzq: '--ftth-cursor-torch-left',
  linternaDer: '--ftth-cursor-torch-right',
})

/** Sincroniza las variables CSS de cursor para reglas CSS con descendientes. */
export function syncCursorCssVars(target: CursorStyleTarget | null | undefined): void {
  const setProp = target?.style.setProperty?.bind(target.style)
  if (!setProp) return
  for (const [herramienta, cssVar] of Object.entries(CURSOR_CSS_VARS)) {
    setProp(cssVar, getCursor(herramienta as CursorHerramienta))
  }
}

const TOOL_TO_CURSOR: Readonly<Record<string, CursorHerramienta>> = Object.freeze({
  conectar: 'conectar',
  link: 'conectar',
  empalmar: 'empalmar',
  fusion: 'empalmar',
  cortar: 'dividir',
  dividir: 'dividir',
  sangrar: 'sangrar',
  mover: 'mover',
  select: 'seleccionar',
  seleccionar: 'seleccionar',
  delete: 'eliminar',
  eliminar: 'eliminar',
  prohibido: 'prohibido',
  'torch-left': 'linternaIzq',
  linternaIzq: 'linternaIzq',
  'torch-right': 'linternaDer',
  linternaDer: 'linternaDer',
})

/** Traduce un identificador de herramienta de diagrama/caja al cursor contextual correspondiente. */
export function resolveDiagramToolCursor(tool: string | null | undefined): CursorHerramienta | null {
  if (!tool) return null
  return TOOL_TO_CURSOR[tool] ?? null
}
