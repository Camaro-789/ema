import React from "react"
import { Tag } from "lucide-react"

interface CategoryItem {
  id: string
  label: string
  icon: string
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

export const LeftRailIsland: React.FC = () => {
  const openCategory = (category: string) => {
    const w = window as any
    w.ShadcnIslands?.openTipos?.(category)
  }

  return (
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
      <span className="oz-simple-tooltip" aria-hidden="true">Tipos de Objetos</span>
      <div className="oz-flyout-panel" id="flyout-tipos" role="group" aria-label="Tipos de Objetos">
        <div className="oz-flyout-header">Tipos de Objetos</div>
        <div className="oz-flyout-list">
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              className="oz-flyout-link sub-tipo-btn"
              data-clave={category.id}
              onClick={() => openCategory(category.id)}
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
  )
}
