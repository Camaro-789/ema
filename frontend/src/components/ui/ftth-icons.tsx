import type * as React from 'react'
import {
  FTTH_ICON_SPECS,
  ICON_SIZES,
  normalizeFtthElementIconId,
  normalizeHabladorIconId,
  type FtthIconId,
  type SvgPrimitive,
} from '@/lib/ui/ftthIconSpecs'

export interface FtthIconProps {
  size?: number
  className?: string
  strokeWidth?: number
  title?: string
  'aria-hidden'?: boolean | 'true' | 'false'
}

function renderPrimitive(prim: SvgPrimitive, index: number): React.ReactNode {
  switch (prim.tag) {
    case 'path':
      return (
        <path
          key={index}
          d={prim.d}
          fill={prim.fill}
          stroke={prim.stroke}
          strokeWidth={prim.strokeWidth}
          opacity={prim.opacity}
          strokeDasharray={prim.strokeDasharray}
        />
      )
    case 'rect':
      return (
        <rect
          key={index}
          x={prim.x}
          y={prim.y}
          width={prim.width}
          height={prim.height}
          rx={prim.rx}
          fill={prim.fill}
          stroke={prim.stroke}
          strokeWidth={prim.strokeWidth}
          opacity={prim.opacity}
        />
      )
    case 'circle':
      return (
        <circle
          key={index}
          cx={prim.cx}
          cy={prim.cy}
          r={prim.r}
          fill={prim.fill}
          stroke={prim.stroke}
          strokeWidth={prim.strokeWidth}
          opacity={prim.opacity}
        />
      )
    case 'line':
      return (
        <line
          key={index}
          x1={prim.x1}
          y1={prim.y1}
          x2={prim.x2}
          y2={prim.y2}
          stroke={prim.stroke}
          strokeWidth={prim.strokeWidth}
          opacity={prim.opacity}
          strokeDasharray={prim.strokeDasharray}
        />
      )
    case 'polyline':
      return (
        <polyline
          key={index}
          points={prim.points}
          fill={prim.fill}
          stroke={prim.stroke}
          strokeWidth={prim.strokeWidth}
          opacity={prim.opacity}
        />
      )
    case 'polygon':
      return (
        <polygon
          key={index}
          points={prim.points}
          fill={prim.fill}
          stroke={prim.stroke}
          strokeWidth={prim.strokeWidth}
          opacity={prim.opacity}
        />
      )
  }
}

export function FtthSvgIcon({
  id,
  size = ICON_SIZES.sm,
  className,
  strokeWidth,
  title,
  'aria-hidden': ariaHidden = true,
}: FtthIconProps & { id: FtthIconId }) {
  const spec = FTTH_ICON_SPECS[id]
  return (
    <svg
      width={size}
      height={size}
      viewBox={spec.viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth ?? spec.defaultStrokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : ariaHidden}
    >
      {title ? <title>{title}</title> : null}
      {spec.primitives.map((prim, index) => renderPrimitive(prim, index))}
    </svg>
  )
}

export const IconSplitter = (p: FtthIconProps) => <FtthSvgIcon id="splitter" {...p} />
export const IconOlt = (p: FtthIconProps) => <FtthSvgIcon id="olt" {...p} />
export const IconOdf = (p: FtthIconProps) => <FtthSvgIcon id="odf" {...p} />
export const IconOtdr = (p: FtthIconProps) => <FtthSvgIcon id="otdr" {...p} />
export const IconOtdrLeft = (p: FtthIconProps) => <FtthSvgIcon id="otdr-left" {...p} />
export const IconOtdrRight = (p: FtthIconProps) => <FtthSvgIcon id="otdr-right" {...p} />
export const IconEmpalme = (p: FtthIconProps) => <FtthSvgIcon id="empalme" {...p} />
export const IconSangrado = (p: FtthIconProps) => <FtthSvgIcon id="sangrado" {...p} />
export const IconCajaNap = (p: FtthIconProps) => <FtthSvgIcon id="cajanap" {...p} />
export const IconManga = (p: FtthIconProps) => <FtthSvgIcon id="manga" {...p} />
export const IconArmario = (p: FtthIconProps) => <FtthSvgIcon id="armario" {...p} />
export const IconPoste = (p: FtthIconProps) => <FtthSvgIcon id="poste" {...p} />
export const IconDucto = (p: FtthIconProps) => <FtthSvgIcon id="ducto" {...p} />
export const IconCableFtth = (p: FtthIconProps) => <FtthSvgIcon id="cables" {...p} />
export const IconSwitch = (p: FtthIconProps) => <FtthSvgIcon id="switches" {...p} />
export const IconReserva = (p: FtthIconProps) => <FtthSvgIcon id="reserva" {...p} />
export const IconLuminaria = (p: FtthIconProps) => <FtthSvgIcon id="luminaria" {...p} />
export const IconClienteFtth = (p: FtthIconProps) => <FtthSvgIcon id="cliente" {...p} />
export const IconLinterna = (p: FtthIconProps) => <FtthSvgIcon id="linterna" {...p} />
export const IconLinternaIzq = (p: FtthIconProps) => <FtthSvgIcon id="linterna-izq" {...p} />
export const IconLinternaDer = (p: FtthIconProps) => <FtthSvgIcon id="linterna-der" {...p} />
export const IconFiltro = (p: FtthIconProps) => <FtthSvgIcon id="filtro" {...p} />
export const IconEtiquetas = (p: FtthIconProps) => <FtthSvgIcon id="etiquetas" {...p} />
export const IconHabladorPoste = (p: FtthIconProps) => <FtthSvgIcon id="hablador-poste" {...p} />
export const IconHabladorCaja = (p: FtthIconProps) => <FtthSvgIcon id="hablador-cajanap" {...p} />
export const IconHabladorManga = (p: FtthIconProps) => <FtthSvgIcon id="hablador-manga" {...p} />
export const IconHabladorDucto = (p: FtthIconProps) => <FtthSvgIcon id="hablador-ducto" {...p} />
export const IconHabladorSplitter = (p: FtthIconProps) => <FtthSvgIcon id="hablador-splitter" {...p} />
export const IconHabladorSwitch = (p: FtthIconProps) => <FtthSvgIcon id="hablador-switches" {...p} />
export const IconHabladorOdf = (p: FtthIconProps) => <FtthSvgIcon id="hablador-odf" {...p} />
export const IconHabladorFusion = (p: FtthIconProps) => <FtthSvgIcon id="hablador-fusion" {...p} />
export const IconHabladorLuminaria = (p: FtthIconProps) => <FtthSvgIcon id="hablador-luminaria" {...p} />
export const IconHabladorArmario = (p: FtthIconProps) => <FtthSvgIcon id="hablador-armario" {...p} />
export const IconHabladorOlt = (p: FtthIconProps) => <FtthSvgIcon id="hablador-olt" {...p} />
export const IconHabladorCable = (p: FtthIconProps) => <FtthSvgIcon id="hablador-cables" {...p} />
export const IconHabladorCliente = (p: FtthIconProps) => <FtthSvgIcon id="hablador-cliente" {...p} />

export function FtthElementIcon({
  tipo,
  ...props
}: FtthIconProps & { tipo: string | null | undefined }) {
  return <FtthSvgIcon id={normalizeFtthElementIconId(tipo)} {...props} />
}

export function HabladorElementIcon({
  tipo,
  ...props
}: FtthIconProps & { tipo: string | null | undefined }) {
  return <FtthSvgIcon id={normalizeHabladorIconId(tipo)} {...props} />
}
