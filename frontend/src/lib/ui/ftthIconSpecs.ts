/**
 * Especificaciones vectoriales puras (sin JSX ni strings HTML) para los iconos
 * propios de dominio FTTH y los iconos SVG usados en motores DOM.
 *
 * Tamaños oficiales: 16 (sm), 20 (md) y 24 (lg), usando `currentColor`.
 * Consumido por `components/ui/ftth-icons.tsx` (React) y `lib/ui/icons.ts` (DOM/React).
 */

export const ICON_SIZES = {
  sm: 16,
  md: 20,
  lg: 24,
} as const

export type IconSize = (typeof ICON_SIZES)[keyof typeof ICON_SIZES]

export type SvgPrimitive =
  | {
      readonly tag: 'path'
      readonly d: string
      readonly fill?: string
      readonly stroke?: string
      readonly strokeWidth?: number
      readonly opacity?: number
      readonly strokeDasharray?: string
    }
  | {
      readonly tag: 'rect'
      readonly x: number
      readonly y: number
      readonly width: number
      readonly height: number
      readonly rx?: number
      readonly fill?: string
      readonly stroke?: string
      readonly strokeWidth?: number
      readonly opacity?: number
    }
  | {
      readonly tag: 'circle'
      readonly cx: number
      readonly cy: number
      readonly r: number
      readonly fill?: string
      readonly stroke?: string
      readonly strokeWidth?: number
      readonly opacity?: number
    }
  | {
      readonly tag: 'line'
      readonly x1: number
      readonly y1: number
      readonly x2: number
      readonly y2: number
      readonly stroke?: string
      readonly strokeWidth?: number
      readonly opacity?: number
      readonly strokeDasharray?: string
    }
  | {
      readonly tag: 'polyline'
      readonly points: string
      readonly fill?: string
      readonly stroke?: string
      readonly strokeWidth?: number
      readonly opacity?: number
    }
  | {
      readonly tag: 'polygon'
      readonly points: string
      readonly fill?: string
      readonly stroke?: string
      readonly strokeWidth?: number
      readonly opacity?: number
    }

export interface FtthIconSpec {
  readonly viewBox: string
  readonly defaultStrokeWidth: number
  readonly primitives: readonly SvgPrimitive[]
}

export type FtthIconId =
  | 'splitter'
  | 'olt'
  | 'odf'
  | 'otdr'
  | 'otdr-left'
  | 'otdr-right'
  | 'empalme'
  | 'sangrado'
  | 'cajanap'
  | 'manga'
  | 'armario'
  | 'poste'
  | 'ducto'
  | 'cables'
  | 'switches'
  | 'reserva'
  | 'luminaria'
  | 'cliente'
  | 'linterna'
  | 'linterna-izq'
  | 'linterna-der'
  | 'filtro'
  | 'edit'
  | 'close'
  | 'cut'
  | 'delete'
  | 'select'
  | 'expand'
  | 'compress'
  | 'chevron-right'
  | 'chevron-down'
  | 'chevron-up'
  | 'camera'
  | 'save'
  | 'hourglass'
  | 'check'
  | 'warning'
  | 'undo'
  | 'target'
  | 'settings'
  | 'plug'
  | 'trash'
  | 'arrow-right'
  | 'info'
  | 'branch'
  | 'calculator'
  | 'wave'
  | 'palette'
  | 'eye-off'
  | 'lightbulb'
  | 'map-pin'
  | 'etiquetas'
  | 'hablador-poste'
  | 'hablador-cajanap'
  | 'hablador-manga'
  | 'hablador-ducto'
  | 'hablador-splitter'
  | 'hablador-switches'
  | 'hablador-odf'
  | 'hablador-fusion'
  | 'hablador-luminaria'
  | 'hablador-armario'
  | 'hablador-olt'
  | 'hablador-cables'
  | 'hablador-cliente'

const HABLADOR_BADGE_PRIMITIVES: readonly SvgPrimitive[] = [
  {
    tag: 'path',
    d: 'M2 3.5A1.5 1.5 0 0 1 3.5 2h7A1.5 1.5 0 0 1 12 3.5v4A1.5 1.5 0 0 1 10.5 9H6l-2.5 2V9H3.5A1.5 1.5 0 0 1 2 7.5Z',
    strokeWidth: 1.5,
  },
  { tag: 'line', x1: 4.5, y1: 5.5, x2: 9.5, y2: 5.5, strokeWidth: 1.4 },
]

export const FTTH_ICON_SPECS: Readonly<Record<FtthIconId, FtthIconSpec>> = Object.freeze({
  splitter: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'line', x1: 2, y1: 12, x2: 7, y2: 12 },
      { tag: 'rect', x: 7, y: 8.5, width: 5, height: 7, rx: 1 },
      { tag: 'path', d: 'M12 10.5C15.5 10.5 16 5 21 5' },
      { tag: 'line', x1: 12, y1: 12, x2: 21, y2: 12 },
      { tag: 'path', d: 'M12 13.5C15.5 13.5 16 19 21 19' },
      { tag: 'circle', cx: 21, cy: 5, r: 1.2, fill: 'currentColor' },
      { tag: 'circle', cx: 21, cy: 12, r: 1.2, fill: 'currentColor' },
      { tag: 'circle', cx: 21, cy: 19, r: 1.2, fill: 'currentColor' },
    ],
  },
  olt: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 3, y: 5, width: 18, height: 14, rx: 2 },
      { tag: 'line', x1: 6, y1: 14, x2: 18, y2: 14, opacity: 0.55 },
      { tag: 'circle', cx: 7, cy: 9.5, r: 1.2, fill: 'currentColor' },
      { tag: 'circle', cx: 11, cy: 9.5, r: 1.2, fill: 'currentColor' },
      { tag: 'circle', cx: 15, cy: 9.5, r: 1.2, fill: 'currentColor' },
    ],
  },
  odf: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 3, y: 7, width: 18, height: 10, rx: 1.5 },
      { tag: 'line', x1: 7, y1: 11, x2: 7, y2: 15 },
      { tag: 'line', x1: 10.3, y1: 11, x2: 10.3, y2: 15 },
      { tag: 'line', x1: 13.7, y1: 11, x2: 13.7, y2: 15 },
      { tag: 'line', x1: 17, y1: 11, x2: 17, y2: 15 },
    ],
  },
  otdr: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 2.5, y: 3.5, width: 19, height: 17, rx: 1.5 },
      { tag: 'polyline', points: '5.5,7 5.5,17 18.5,17', opacity: 0.55, strokeWidth: 1.3 },
      { tag: 'polyline', points: '6.5,13 10,13 11.5,8.5 13.5,15 17.5,15' },
    ],
  },
  'otdr-left': {
    viewBox: '0 0 28 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 1.5, y: 2, width: 25, height: 20, strokeWidth: 1.8 },
      { tag: 'polyline', points: '5,5 5,18 23,18', strokeWidth: 1.1, opacity: 0.5 },
      { tag: 'path', d: 'M13 6H7M7 6L9.5 4M7 6L9.5 8', strokeWidth: 1.6 },
    ],
  },
  'otdr-right': {
    viewBox: '0 0 28 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 1.5, y: 2, width: 25, height: 20, strokeWidth: 1.8 },
      { tag: 'polyline', points: '5,5 5,18 23,18', strokeWidth: 1.1, opacity: 0.5 },
      { tag: 'path', d: 'M7 6h6M13 6l-2.5-2M13 6l-2.5 2', strokeWidth: 1.6 },
    ],
  },
  empalme: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 8.5, y: 8.5, width: 7, height: 7, rx: 1.2 },
      { tag: 'line', x1: 2, y1: 12, x2: 8.5, y2: 12 },
      { tag: 'line', x1: 15.5, y1: 12, x2: 22, y2: 12 },
      { tag: 'circle', cx: 12, cy: 12, r: 1.2, fill: 'currentColor' },
    ],
  },
  sangrado: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'line', x1: 2, y1: 9, x2: 22, y2: 9 },
      { tag: 'path', d: 'M8.5 9c0 3.5 1.5 6 3.5 6h7' },
      { tag: 'circle', cx: 19, cy: 15, r: 1.5, fill: 'currentColor' },
      { tag: 'path', d: 'M12 4v3' },
    ],
  },
  cajanap: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 5, y: 3.5, width: 14, height: 17, rx: 2 },
      { tag: 'line', x1: 9, y1: 8, x2: 15, y2: 8 },
      { tag: 'circle', cx: 9, cy: 13.5, r: 1.1, fill: 'currentColor' },
      { tag: 'circle', cx: 12, cy: 13.5, r: 1.1, fill: 'currentColor' },
      { tag: 'circle', cx: 15, cy: 13.5, r: 1.1, fill: 'currentColor' },
      { tag: 'line', x1: 12, y1: 20.5, x2: 12, y2: 22.5 },
    ],
  },
  manga: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 4, y: 7, width: 16, height: 10, rx: 5 },
      { tag: 'line', x1: 1.5, y1: 12, x2: 4, y2: 12 },
      { tag: 'line', x1: 20, y1: 12, x2: 22.5, y2: 12 },
      { tag: 'line', x1: 9.5, y1: 7.5, x2: 9.5, y2: 16.5, opacity: 0.55 },
      { tag: 'line', x1: 14.5, y1: 7.5, x2: 14.5, y2: 16.5, opacity: 0.55 },
    ],
  },
  armario: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 5, y: 2.5, width: 14, height: 19, rx: 1.5 },
      { tag: 'line', x1: 5, y1: 8.5, x2: 19, y2: 8.5 },
      { tag: 'line', x1: 5, y1: 14.5, x2: 19, y2: 14.5 },
      { tag: 'circle', cx: 16, cy: 5.5, r: 1, fill: 'currentColor' },
      { tag: 'circle', cx: 16, cy: 11.5, r: 1, fill: 'currentColor' },
    ],
  },
  poste: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'line', x1: 12, y1: 3, x2: 12, y2: 21 },
      { tag: 'line', x1: 6, y1: 7, x2: 18, y2: 7 },
      { tag: 'line', x1: 7.5, y1: 5.5, x2: 7.5, y2: 7 },
      { tag: 'line', x1: 16.5, y1: 5.5, x2: 16.5, y2: 7 },
      { tag: 'line', x1: 9, y1: 21, x2: 15, y2: 21 },
    ],
  },
  ducto: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'circle', cx: 12, cy: 12, r: 8.5 },
      { tag: 'circle', cx: 9.5, cy: 10, r: 1.6 },
      { tag: 'circle', cx: 14.5, cy: 10, r: 1.6 },
      { tag: 'circle', cx: 12, cy: 14.8, r: 1.6 },
    ],
  },
  cables: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M3 17c4 0 5-10 9-10s5 10 9 10' },
      { tag: 'circle', cx: 3.5, cy: 17, r: 1.5, fill: 'currentColor' },
      { tag: 'circle', cx: 20.5, cy: 17, r: 1.5, fill: 'currentColor' },
      { tag: 'path', d: 'M3 12h4M17 12h4', opacity: 0.5 },
    ],
  },
  switches: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 3, y: 7, width: 18, height: 10, rx: 1.5 },
      { tag: 'path', d: 'M7 11h3M7 13h3M14 11h3M14 13h3' },
      { tag: 'circle', cx: 12, cy: 12, r: 0.9, fill: 'currentColor' },
    ],
  },
  reserva: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'circle', cx: 12, cy: 11, r: 6 },
      { tag: 'circle', cx: 12, cy: 11, r: 3, opacity: 0.55 },
      { tag: 'line', x1: 4, y1: 17, x2: 20, y2: 17 },
    ],
  },
  luminaria: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M8 21V6a3 3 0 0 1 3-3h4' },
      { tag: 'path', d: 'M15 3h3a1 1 0 0 1 1 1v2h-4V3z' },
      { tag: 'line', x1: 15, y1: 9, x2: 14, y2: 11 },
      { tag: 'line', x1: 17, y1: 9, x2: 17, y2: 11.5 },
      { tag: 'line', x1: 19, y1: 9, x2: 20, y2: 11 },
    ],
  },
  cliente: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M3 10.5 12 3l9 7.5' },
      { tag: 'path', d: 'M5.5 9.5V20h13V9.5' },
      { tag: 'rect', x: 10, y: 14, width: 4, height: 6 },
    ],
  },
  linterna: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z' },
      { tag: 'line', x1: 6, y1: 6, x2: 18, y2: 6 },
      { tag: 'line', x1: 12, y1: 11, x2: 12, y2: 13 },
    ],
  },
  'linterna-izq': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 13, y: 9, width: 8, height: 6, rx: 1 },
      { tag: 'path', d: 'M13 8l-4-2v12l4-2z' },
      { tag: 'path', d: 'M6 8L2.5 6M5.5 12H2M6 16l-3.5 2' },
    ],
  },
  'linterna-der': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 3, y: 9, width: 8, height: 6, rx: 1 },
      { tag: 'path', d: 'M11 8l4-2v12l-4-2z' },
      { tag: 'path', d: 'M18 8l3.5-2M18.5 12H22M18 16l3.5 2' },
    ],
  },
  filtro: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 2,
    primitives: [{ tag: 'path', d: 'M3 5h18l-7 8v5l-4 2v-7L3 5z' }],
  },
  edit: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M12 20h9' },
      { tag: 'path', d: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z' },
    ],
  },
  close: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 2,
    primitives: [{ tag: 'path', d: 'M18 6 6 18M6 6l12 12' }],
  },
  cut: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'circle', cx: 6, cy: 6, r: 3 },
      { tag: 'circle', cx: 6, cy: 18, r: 3 },
      { tag: 'path', d: 'M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12' },
    ],
  },
  delete: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M20 5H9l-7 7 7 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Z' },
      { tag: 'path', d: 'm18 9-6 6M12 9l6 6' },
    ],
  },
  select: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'm4 4 7.07 17 2.51-7.39L21 11.07Z' },
      { tag: 'path', d: 'm13.5 13.5 6 6' },
    ],
  },
  expand: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7' },
    ],
  },
  compress: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7' },
    ],
  },
  'chevron-right': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 2,
    primitives: [{ tag: 'path', d: 'm9 18 6-6-6-6' }],
  },
  'chevron-down': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 2,
    primitives: [{ tag: 'path', d: 'm6 9 6 6 6-6' }],
  },
  'chevron-up': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 2,
    primitives: [{ tag: 'path', d: 'm18 15-6-6-6 6' }],
  },
  camera: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z' },
      { tag: 'circle', cx: 12, cy: 13, r: 3 },
    ],
  },
  save: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z' },
      { tag: 'polyline', points: '17 21 17 13 7 13 7 21' },
      { tag: 'polyline', points: '7 3 7 8 15 8' },
    ],
  },
  hourglass: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M5 22h14M5 2h14' },
      { tag: 'path', d: 'M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22' },
      { tag: 'path', d: 'M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2' },
    ],
  },
  check: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 2,
    primitives: [{ tag: 'path', d: 'M20 6 9 17l-5-5' }],
  },
  warning: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' },
      { tag: 'path', d: 'M12 9v4M12 17h.01' },
    ],
  },
  undo: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M3 7v6h6' },
      { tag: 'path', d: 'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13' },
    ],
  },
  target: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'circle', cx: 12, cy: 12, r: 9 },
      { tag: 'circle', cx: 12, cy: 12, r: 5 },
      { tag: 'circle', cx: 12, cy: 12, r: 1.5, fill: 'currentColor' },
    ],
  },
  settings: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'circle', cx: 12, cy: 12, r: 3 },
      { tag: 'path', d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z' },
    ],
  },
  plug: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M12 22v-5' },
      { tag: 'path', d: 'M9 8V2M15 8V2' },
      { tag: 'path', d: 'M18 8v5a6 6 0 0 1-12 0V8Z' },
    ],
  },
  trash: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M3 6h18' },
      { tag: 'path', d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6' },
      { tag: 'path', d: 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' },
    ],
  },
  'arrow-right': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 2,
    primitives: [
      { tag: 'path', d: 'M5 12h14' },
      { tag: 'path', d: 'm12 5 7 7-7 7' },
    ],
  },
  info: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'circle', cx: 12, cy: 12, r: 9 },
      { tag: 'path', d: 'M12 16v-4M12 8h.01' },
    ],
  },
  branch: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'circle', cx: 6, cy: 6, r: 2.5 },
      { tag: 'circle', cx: 18, cy: 6, r: 2.5 },
      { tag: 'circle', cx: 6, cy: 18, r: 2.5 },
      { tag: 'path', d: 'M6 8.5v7M18 8.5c0 4.5-6 4.5-12 7' },
    ],
  },
  calculator: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'rect', x: 4, y: 2, width: 16, height: 20, rx: 2 },
      { tag: 'line', x1: 8, y1: 6, x2: 16, y2: 6 },
      { tag: 'circle', cx: 8, cy: 11, r: 0.8, fill: 'currentColor' },
      { tag: 'circle', cx: 12, cy: 11, r: 0.8, fill: 'currentColor' },
      { tag: 'circle', cx: 16, cy: 11, r: 0.8, fill: 'currentColor' },
      { tag: 'circle', cx: 8, cy: 15, r: 0.8, fill: 'currentColor' },
      { tag: 'circle', cx: 12, cy: 15, r: 0.8, fill: 'currentColor' },
      { tag: 'circle', cx: 16, cy: 15, r: 0.8, fill: 'currentColor' },
    ],
  },
  wave: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [{ tag: 'path', d: 'M2 12h3l2-6 4 12 3-9 2 3h6' }],
  },
  palette: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z' },
      { tag: 'circle', cx: 8.5, cy: 10.5, r: 1, fill: 'currentColor' },
      { tag: 'circle', cx: 12.5, cy: 7.5, r: 1, fill: 'currentColor' },
      { tag: 'circle', cx: 16.5, cy: 10.5, r: 1, fill: 'currentColor' },
    ],
  },
  'eye-off': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M9.88 9.88a3 3 0 1 0 4.24 4.24' },
      { tag: 'path', d: 'M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68' },
      { tag: 'path', d: 'M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61' },
      { tag: 'line', x1: 2, y1: 2, x2: 22, y2: 22 },
    ],
  },
  lightbulb: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5' },
      { tag: 'path', d: 'M9 18h6M10 22h4' },
    ],
  },
  'map-pin': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      { tag: 'path', d: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z' },
      { tag: 'circle', cx: 12, cy: 10, r: 3 },
    ],
  },
  etiquetas: {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.8,
    primitives: [
      {
        tag: 'path',
        d: 'M3.5 5.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4.5 3.5V15.5a2 2 0 0 1-1-1.7Z',
      },
      { tag: 'line', x1: 7.5, y1: 8, x2: 16.5, y2: 8 },
      { tag: 'line', x1: 7.5, y1: 11.5, x2: 13.5, y2: 11.5 },
    ],
  },
  'hablador-poste': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'line', x1: 17, y1: 10, x2: 17, y2: 22 },
      { tag: 'line', x1: 12.5, y1: 13, x2: 21.5, y2: 13 },
      { tag: 'line', x1: 13.5, y1: 11.8, x2: 13.5, y2: 13 },
      { tag: 'line', x1: 20.5, y1: 11.8, x2: 20.5, y2: 13 },
      { tag: 'line', x1: 14.5, y1: 22, x2: 19.5, y2: 22 },
    ],
  },
  'hablador-cajanap': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'rect', x: 12, y: 10.5, width: 9.5, height: 11, rx: 1.5 },
      { tag: 'line', x1: 14.5, y1: 13.5, x2: 19, y2: 13.5 },
      { tag: 'circle', cx: 15, cy: 17.2, r: 0.9, fill: 'currentColor' },
      { tag: 'circle', cx: 18.5, cy: 17.2, r: 0.9, fill: 'currentColor' },
    ],
  },
  'hablador-manga': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'rect', x: 10.5, y: 12, width: 11, height: 7.5, rx: 3.75 },
      { tag: 'line', x1: 8.5, y1: 15.75, x2: 10.5, y2: 15.75 },
      { tag: 'line', x1: 21.5, y1: 15.75, x2: 23, y2: 15.75 },
      { tag: 'line', x1: 14.5, y1: 12.4, x2: 14.5, y2: 19.1, opacity: 0.55 },
    ],
  },
  'hablador-ducto': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'circle', cx: 16.5, cy: 16, r: 5.5 },
      { tag: 'circle', cx: 14.9, cy: 14.6, r: 1.1 },
      { tag: 'circle', cx: 18.2, cy: 14.6, r: 1.1 },
      { tag: 'circle', cx: 16.5, cy: 17.8, r: 1.1 },
    ],
  },
  'hablador-splitter': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'line', x1: 9.5, y1: 16, x2: 13, y2: 16 },
      { tag: 'rect', x: 13, y: 13.5, width: 3.5, height: 5, rx: 0.7 },
      { tag: 'path', d: 'M16.5 14.5C18.5 14.5 19 11.5 22 11.5' },
      { tag: 'line', x1: 16.5, y1: 16, x2: 22, y2: 16 },
      { tag: 'path', d: 'M16.5 17.5C18.5 17.5 19 20.5 22 20.5' },
    ],
  },
  'hablador-switches': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'rect', x: 10, y: 12.5, width: 12, height: 7, rx: 1.2 },
      { tag: 'path', d: 'M12.5 15h2M12.5 17h2M17.5 15h2M17.5 17h2' },
      { tag: 'circle', cx: 16, cy: 16, r: 0.8, fill: 'currentColor' },
    ],
  },
  'hablador-odf': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'rect', x: 10, y: 12.5, width: 12, height: 7, rx: 1.2 },
      { tag: 'line', x1: 13, y1: 15, x2: 13, y2: 18 },
      { tag: 'line', x1: 15, y1: 15, x2: 15, y2: 18 },
      { tag: 'line', x1: 17, y1: 15, x2: 17, y2: 18 },
      { tag: 'line', x1: 19, y1: 15, x2: 19, y2: 18 },
    ],
  },
  'hablador-fusion': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'line', x1: 9.5, y1: 16, x2: 13.5, y2: 16 },
      { tag: 'line', x1: 18.5, y1: 16, x2: 22.5, y2: 16 },
      { tag: 'rect', x: 13.5, y: 13.5, width: 5, height: 5, rx: 1 },
      { tag: 'circle', cx: 16, cy: 16, r: 0.9, fill: 'currentColor' },
    ],
  },
  'hablador-luminaria': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'path', d: 'M13.5 22v-8.5a2.5 2.5 0 0 1 2.5-2.5h2' },
      { tag: 'path', d: 'M18 11h3.5a0.8 0.8 0 0 1 0.8 0.8v1.7H18V11z' },
      { tag: 'line', x1: 18.5, y1: 16, x2: 17.8, y2: 18 },
      { tag: 'line', x1: 20.8, y1: 16, x2: 21.5, y2: 18 },
    ],
  },
  'hablador-armario': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'rect', x: 12, y: 10, width: 9.5, height: 12, rx: 1.2 },
      { tag: 'line', x1: 12, y1: 14, x2: 21.5, y2: 14 },
      { tag: 'line', x1: 12, y1: 18, x2: 21.5, y2: 18 },
      { tag: 'circle', cx: 19.5, cy: 12, r: 0.8, fill: 'currentColor' },
      { tag: 'circle', cx: 19.5, cy: 16, r: 0.8, fill: 'currentColor' },
    ],
  },
  'hablador-olt': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'rect', x: 10, y: 11.5, width: 12, height: 9.5, rx: 1.4 },
      { tag: 'line', x1: 12, y1: 17.5, x2: 20, y2: 17.5, opacity: 0.55 },
      { tag: 'circle', cx: 13, cy: 14.5, r: 0.85, fill: 'currentColor' },
      { tag: 'circle', cx: 16, cy: 14.5, r: 0.85, fill: 'currentColor' },
      { tag: 'circle', cx: 19, cy: 14.5, r: 0.85, fill: 'currentColor' },
    ],
  },
  'hablador-cables': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'path', d: 'M10.5 19.5c2.5 0 3.2-6.5 5.8-6.5s3.2 6.5 5.7 6.5' },
      { tag: 'circle', cx: 10.8, cy: 19.5, r: 1.1, fill: 'currentColor' },
      { tag: 'circle', cx: 21.7, cy: 19.5, r: 1.1, fill: 'currentColor' },
    ],
  },
  'hablador-cliente': {
    viewBox: '0 0 24 24',
    defaultStrokeWidth: 1.65,
    primitives: [
      ...HABLADOR_BADGE_PRIMITIVES,
      { tag: 'path', d: 'M11 15l5.5-4.5 5.5 4.5' },
      { tag: 'path', d: 'M12.5 14.3V21.5h8v-7.2' },
      { tag: 'rect', x: 15.3, y: 17.5, width: 2.4, height: 4 },
    ],
  },
})

const FTTH_ELEMENT_ALIASES: Readonly<Record<string, FtthIconId>> = Object.freeze({
  poste: 'poste',
  post: 'poste',
  postes: 'poste',
  cajanap: 'cajanap',
  caja: 'cajanap',
  cajas: 'cajanap',
  nap: 'cajanap',
  'caja-nap': 'cajanap',
  caja_nap: 'cajanap',
  manga: 'manga',
  mangas: 'manga',
  armario: 'armario',
  armarios: 'armario',
  pop: 'armario',
  cables: 'cables',
  cable: 'cables',
  fibra: 'cables',
  fibras: 'cables',
  ducto: 'ducto',
  ductos: 'ducto',
  luminaria: 'luminaria',
  luminarias: 'luminaria',
  odf: 'odf',
  odfs: 'odf',
  olt: 'olt',
  olts: 'olt',
  switches: 'switches',
  switch: 'switches',
  splitter: 'splitter',
  splitters: 'splitter',
  fusion: 'empalme',
  empalme: 'empalme',
  fusiones: 'empalme',
  reserva: 'reserva',
  reservas: 'reserva',
  cliente: 'cliente',
  clientes: 'cliente',
  inmueble: 'cliente',
  abonado: 'cliente',
  otdr: 'otdr',
  sangrado: 'sangrado',
  linterna: 'linterna',
})

export function normalizeFtthElementIconId(tipo: string | null | undefined): FtthIconId {
  const key = String(tipo || '').toLowerCase().trim()
  return FTTH_ELEMENT_ALIASES[key] ?? 'poste'
}

const HABLADOR_BY_ELEMENT_ICON: Readonly<Partial<Record<FtthIconId, FtthIconId>>> = Object.freeze({
  poste: 'hablador-poste',
  cajanap: 'hablador-cajanap',
  manga: 'hablador-manga',
  ducto: 'hablador-ducto',
  splitter: 'hablador-splitter',
  switches: 'hablador-switches',
  odf: 'hablador-odf',
  empalme: 'hablador-fusion',
  luminaria: 'hablador-luminaria',
  armario: 'hablador-armario',
  olt: 'hablador-olt',
  cables: 'hablador-cables',
  cliente: 'hablador-cliente',
})

export function normalizeHabladorIconId(tipo: string | null | undefined): FtthIconId {
  const elem = normalizeFtthElementIconId(tipo)
  return HABLADOR_BY_ELEMENT_ICON[elem] ?? 'hablador-poste'
}
