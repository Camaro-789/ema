import { appController } from "@/lib/app/appController"
import { layersBridge } from "@/lib/layers/layersBridge"
import { railController } from "@/lib/rail/railController"
import React from "react"
import {
  IconBarChart as BarChart3,
  IconCalculator,
  IconClipboard as ClipboardList,
  IconFolderTree as FolderTree,
  IconLayers as Layers,
  IconDashboard as LayoutDashboard,
  IconPalette as Palette,
  IconEdit as Pencil,
  IconServer as Server,
  IconTag as Tag,
  IconTags as Tags,
  IconUsers as Users,
} from "@/lib/ui/icons"

interface CategoryItem {
  id: string
  label: string
  icon: string
}

interface DirectAccess {
  key: string
  label: string
  action: string
  Icono: React.ComponentType<{ "aria-hidden"?: boolean | "true" | "false"; strokeWidth?: number; className?: string }>
}

const CATEGORIES: CategoryItem[] = [
  { id: "poste", label: "Poste", icon: "assets/icons/poste.svg" },
  { id: "cajanap", label: "Caja NAP", icon: "assets/icons/cajanap.svg" },
  { id: "manga", label: "Manga", icon: "assets/icons/manga.svg" },
  { id: "armario", label: "Armario", icon: "assets/icons/armario.svg" },
  { id: "cables", label: "Cable", icon: "assets/icons/cables.svg" },
  { id: "ducto", label: "Ducto", icon: "assets/icons/ducto.svg" },
  { id: "luminaria", label: "Luminaria", icon: "assets/icons/luminaria.svg" },
  { id: "odf", label: "ODF", icon: "assets/icons/odf.svg" },
  { id: "olt", label: "OLT", icon: "assets/icons/olt.svg" },
  { id: "switches", label: "Switch", icon: "assets/icons/switches.svg" },
  { id: "splitter", label: "Splitter", icon: "assets/icons/splitter.svg" },
  { id: "fusion", label: "Fusión", icon: "assets/icons/fusion.svg" },
]

const DIRECT_ACCESS: DirectAccess[] = [
  { key: "dashboard", label: "Dashboard", action: "dashboard", Icono: LayoutDashboard },
  { key: "clientes", label: "Clientes", action: "clientes", Icono: Users },
  { key: "reportes", label: "Reportes", action: "reportes", Icono: BarChart3 },
  { key: "operaciones", label: "Operaciones", action: "operaciones", Icono: ClipboardList },
  { key: "olt", label: "OLT / ONT", action: "olt", Icono: Server },
]

const closeRailFlyout = () => {
  railController.closeFlyouts()
}

export const LeftRailIsland: React.FC = () => {
  const abrirModulo = (key: string) => {
    if (key === "dashboard") appController.openDashboard()
    else if (key === "clientes") appController.openClientes()
    else if (key === "reportes") appController.openReportes()
    else if (key === "operaciones") appController.openOperaciones()
    else if (key === "olt") appController.openOlt()
  }

  const openCategory = (category: string) => {
    closeRailFlyout()
    appController.openTipos(category)
  }

  const openPersonalizacion = (tab: "colores" | "etiquetas") => {
    closeRailFlyout()
    appController.openPersonalizacion(tab)
  }

  const toggleCapas = () => {
    layersBridge.togglePanel()
    closeRailFlyout()
  }

  return (
    <nav className="oz-rail-items" aria-label="Navegación principal">
      {DIRECT_ACCESS.map(({ key, label, action, Icono }) => (
        <button
          key={key}
          type="button"
          className="oz-rail-item no-flyout"
          id={key === "operaciones" ? "btn-operaciones" : key === "olt" ? "btn-olt" : undefined}
          data-action={action}
          data-rail={key}
          title={label}
          aria-label={label}
          onClick={(event) => {
            event.stopPropagation()
            abrirModulo(key)
          }}
        >
          <Icono aria-hidden="true" strokeWidth={2} />
          <span className="oz-simple-tooltip" aria-hidden="true">
            {label}
          </span>
        </button>
      ))}

      <div
        className="oz-rail-item oz-has-flyout"
        id="btn-menu-tipos"
        data-rail="tipos"
        data-rail-flyout="tipos"
        title="Tipos de Objetos"
      >
        <button
          type="button"
          className="oz-rail-trigger"
          aria-label="Tipos de Objetos"
          aria-haspopup="true"
          aria-expanded="false"
          aria-controls="flyout-tipos"
        >
          <Tag aria-hidden="true" strokeWidth={2} />
        </button>
        <span className="oz-simple-tooltip" aria-hidden="true">
          Tipos de Objetos
        </span>
        <div className="oz-flyout-panel" id="flyout-tipos" role="group" aria-label="Tipos de Objetos">
          <div className="oz-flyout-header">Tipos de Objetos</div>
          <div className="oz-flyout-list">
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                className="oz-flyout-link sub-tipo-btn"
                data-clave={category.id}
                onClick={(event) => {
                  event.stopPropagation()
                  openCategory(category.id)
                }}
              >
                <span className="oz-icon">
                  <img src={category.icon} alt="" />
                </span>
                <span className="oz-label">{category.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        className="oz-rail-item oz-has-flyout"
        id="btn-menu-personalizacion"
        data-rail="personalizacion"
        data-rail-flyout="personalizacion"
        title="Personalización"
      >
        <button
          type="button"
          className="oz-rail-trigger"
          aria-label="Personalización"
          aria-haspopup="true"
          aria-expanded="false"
          aria-controls="flyout-personalizacion"
        >
          <Pencil aria-hidden="true" strokeWidth={2} />
        </button>
        <span className="oz-simple-tooltip" aria-hidden="true">
          Personalización
        </span>
        <div
          className="oz-flyout-panel"
          id="flyout-personalizacion"
          role="group"
          aria-label="Personalización"
        >
          <div className="oz-flyout-header">Personalización</div>
          <div className="oz-flyout-list">
            <button
              type="button"
              className="oz-flyout-link"
              data-action="personalizacion-colores"
              onClick={(event) => {
                event.stopPropagation()
                openPersonalizacion("colores")
              }}
            >
              <span className="oz-icon">
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="oz-label">Colores de Cables</span>
            </button>
            <button
              type="button"
              className="oz-flyout-link"
              data-action="personalizacion-etiquetas"
              onClick={(event) => {
                event.stopPropagation()
                openPersonalizacion("etiquetas")
              }}
            >
              <span className="oz-icon">
                <Tags className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="oz-label">Etiquetas</span>
            </button>
          </div>
        </div>
      </div>

      <div className="oz-rail-divider" />

      <div
        className="oz-rail-item oz-has-flyout"
        id="btn-menu-capas"
        data-rail="capas"
        data-rail-flyout="capas"
        title="Capas del Proyecto"
      >
        <button
          type="button"
          className="oz-rail-trigger"
          aria-label="Capas del Proyecto"
          aria-haspopup="true"
          aria-expanded="false"
          aria-controls="flyout-capas"
        >
          <Layers aria-hidden="true" strokeWidth={2} />
        </button>
        <span className="oz-simple-tooltip" aria-hidden="true">
          Capas del Proyecto
        </span>
        <div className="oz-flyout-panel" id="flyout-capas" role="group" aria-label="Capas del Proyecto">
          <div className="oz-flyout-header">Capas &amp; Red</div>
          <div className="oz-flyout-list">
            <button
              type="button"
              className="oz-flyout-link"
              data-action="carpetas"
              onClick={(event) => {
                event.stopPropagation()
                toggleCapas()
              }}
            >
              <span className="oz-icon">
                <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="oz-label">Carpetas y Capas</span>
            </button>
          </div>
        </div>
      </div>

      <div className="oz-rail-divider" />

      <button
        type="button"
        className="oz-rail-item no-flyout"
        id="btn-catalogo-insumos"
        data-action="insumos"
        data-rail="insumos"
        title="Catálogo de Insumos y Costos"
        aria-label="Catálogo de Insumos y Costos"
        onClick={(event) => {
          event.stopPropagation()
          appController.openInsumos()
        }}
      >
        <IconCalculator aria-hidden="true" strokeWidth={2} />
        <span className="oz-simple-tooltip" aria-hidden="true">
          Catálogo de Insumos y Costos
        </span>
      </button>
    </nav>
  )
}
