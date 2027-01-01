/**
 * Registro único de iconos para MapOLT / FiberMap.
 *
 * Regla: todo icono nuevo de UI se importa desde aquí (nunca etiquetas SVG sueltas,
 * emojis como iconos ni clases `fa-*` directas). Reexporta iconos permitidos de
 * `lucide-react` con nombres semánticos y los iconos propios FTTH definidos en
 * `components/ui/ftth-icons.tsx` + `lib/ui/ftthIconSpecs.ts`.
 *
 * Tamaños consistentes: `ICON_SIZES.sm` (16), `ICON_SIZES.md` (20), `ICON_SIZES.lg` (24),
 * siempre usando `currentColor`.
 */

export {
  Activity as IconActivity,
  AlertTriangle as IconWarning,
  Anchor as IconAnchor,
  ArrowDown as IconDown,
  ArrowLeft as IconArrowLeft,
  ArrowLeftRight as IconArrowLeftRight,
  ArrowLeftToLine as IconPortIn,
  ArrowRight as IconArrowRight,
  ArrowRightFromLine as IconPortOut,
  ArrowRightToLine as IconEnter,
  ArrowUp as IconUp,
  BarChart3 as IconBarChart,
  Box as IconBox,
  Building2 as IconBuilding,
  Cable as IconCable,
  Calculator as IconCalculator,
  CalendarClock as IconCalendarClock,
  Camera as IconCamera,
  Check as IconCheck,
  CheckCircle2 as IconCheckCircle,
  ChevronDown as IconChevronDown,
  ChevronLeft as IconChevronLeft,
  ChevronRight as IconChevronRight,
  ChevronsLeft as IconChevronsLeft,
  ChevronsRight as IconChevronsRight,
  ChevronUp as IconChevronUp,
  CircleDot as IconCircleDot,
  ClipboardList as IconClipboard,
  Clock as IconClock,
  Copy as IconCopy,
  Crosshair as IconTarget,
  Delete as IconBackspace,
  Disc as IconDisc,
  Download as IconDownload,
  ExternalLink as IconExternalLink,
  Eye as IconEye,
  EyeOff as IconEyeOff,
  FileCode as IconFileCode,
  FileSpreadsheet as IconFileSpreadsheet,
  FileText as IconFileText,
  FileUp as IconFileUp,
  Filter as IconFilter,
  Flashlight as IconFlashlight,
  Folder as IconFolder,
  FolderGit2 as IconFolderGit,
  FolderPlus as IconFolderPlus,
  FolderTree as IconFolderTree,
  Gauge as IconGauge,
  GitBranch as IconBranch,
  GitFork as IconFork,
  Globe as IconGlobe,
  GripHorizontal as IconGrip,
  HelpCircle as IconHelp,
  History as IconHistory,
  Infinity as IconInfinity,
  Info as IconInfo,
  KeyRound as IconKey,
  Layers as IconLayers,
  Layers3 as IconLayers3,
  LayoutDashboard as IconDashboard,
  LayoutGrid as IconGrid,
  Lightbulb as IconLightbulb,
  Link2 as IconLink,
  ListChecks as IconListChecks,
  Loader2 as IconLoader,
  Lock as IconLock,
  LockOpen as IconUnlock,
  LogIn as IconLogIn,
  LogOut as IconLogOut,
  Map as IconMap,
  MapPin as IconMapPin,
  Maximize2 as IconExpand,
  MessageCircle as IconMessage,
  Minimize2 as IconMinimize,
  Minus as IconMinus,
  Mountain as IconMountain,
  MousePointer as IconSelectCursor,
  Move as IconMove,
  Network as IconNetwork,
  Package as IconPackage,
  Palette as IconPalette,
  Pencil as IconEdit,
  Play as IconPlay,
  Plug as IconPlug,
  Plus as IconAdd,
  Printer as IconPrint,
  QrCode as IconQrCode,
  Radio as IconRadio,
  Receipt as IconReceipt,
  Redo2 as IconRedo,
  RefreshCw as IconRefresh,
  Route as IconRoute,
  Ruler as IconRuler,
  Satellite as IconSatellite,
  Save as IconSave,
  Scissors as IconCut,
  Search as IconSearch,
  Server as IconServer,
  Settings as IconSettings,
  Shapes as IconShapes,
  Shield as IconShield,
  ShieldCheck as IconShieldCheck,
  Sliders as IconSliders,
  SlidersHorizontal as IconSlidersHorizontal,
  Square as IconSquare,
  Tag as IconTag,
  Tags as IconTags,
  Trash2 as IconDelete,
  Undo2 as IconUndo,
  Unlink as IconUnlink,
  Upload as IconUpload,
  UserCog as IconUserCog,
  UserPlus as IconUserPlus,
  Users as IconUsers,
  Wifi as IconWifi,
  WifiOff as IconWifiOff,
  Wrench as IconWrench,
  X as IconClose,
  Zap as IconZap,
  type LucideIcon,
} from 'lucide-react'

export {
  FtthElementIcon,
  FtthSvgIcon,
  HabladorElementIcon,
  IconArmario,
  IconCableFtth,
  IconCajaNap,
  IconClienteFtth,
  IconDucto,
  IconEmpalme,
  IconEtiquetas,
  IconFiltro,
  IconHabladorArmario,
  IconHabladorCable,
  IconHabladorCaja,
  IconHabladorCliente,
  IconHabladorDucto,
  IconHabladorFusion,
  IconHabladorLuminaria,
  IconHabladorManga,
  IconHabladorOdf,
  IconHabladorOlt,
  IconHabladorPoste,
  IconHabladorSplitter,
  IconHabladorSwitch,
  IconLinterna,
  IconLinternaDer,
  IconLinternaIzq,
  IconLuminaria,
  IconManga,
  IconOdf,
  IconOlt,
  IconOtdr,
  IconOtdrLeft,
  IconOtdrRight,
  IconPoste,
  IconReserva,
  IconSangrado,
  IconSplitter,
  IconSwitch,
  type FtthIconProps,
} from '@/components/ui/ftth-icons'

export {
  FTTH_ICON_SPECS,
  ICON_SIZES,
  normalizeFtthElementIconId,
  normalizeHabladorIconId,
  type FtthIconId,
  type FtthIconSpec,
  type IconSize,
} from './ftthIconSpecs'

import { FTTH_ICON_SPECS, ICON_SIZES, type FtthIconId } from './ftthIconSpecs'

const SVG_NS = 'http://www.w3.org/2000/svg'

export interface CreateUiIconOptions {
  size?: number
  className?: string
  strokeWidth?: number
  title?: string
}

/**
 * Construye un nodo SVG DOM usando `document.createElementNS` para motores
 * imperativos (`lib/pop`, `lib/popPapel`, `lib/diagrama`, `lib/catalogo`), sin
 * cadenas HTML ni emojis.
 */
export function createUiIcon(
  id: FtthIconId,
  options: CreateUiIconOptions = {}
): SVGSVGElement {
  const spec = FTTH_ICON_SPECS[id]
  const size = options.size ?? ICON_SIZES.sm
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('viewBox', spec.viewBox)
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', String(options.strokeWidth ?? spec.defaultStrokeWidth))
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  if (options.className) svg.setAttribute('class', options.className)
  if (options.title) {
    const t = document.createElementNS(SVG_NS, 'title')
    t.textContent = options.title
    svg.appendChild(t)
  }
  for (const prim of spec.primitives) {
    const node = document.createElementNS(SVG_NS, prim.tag)
    for (const [k, v] of Object.entries(prim)) {
      if (k === 'tag' || v === undefined) continue
      const attr =
        k === 'strokeWidth'
          ? 'stroke-width'
          : k === 'strokeDasharray'
            ? 'stroke-dasharray'
            : k
      node.setAttribute(attr, String(v))
    }
    svg.appendChild(node)
  }
  return svg
}
