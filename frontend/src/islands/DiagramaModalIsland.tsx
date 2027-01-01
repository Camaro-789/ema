import React from "react"
import {
  IconArrowLeft,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconCut,
  IconDelete,
  IconEmpalme,
  IconExpand,
  IconEye,
  IconInfo,
  IconLinternaDer,
  IconLinternaIzq,
  IconNetwork,
  IconOdf,
  IconOtdrLeft,
  IconOtdrRight,
  IconPortIn,
  IconPortOut,
  IconSave,
  IconSplitter,
  IconSwitch,
} from "@/lib/ui/icons"

/**
 * Estructura DOM que consume el motor legacy del diagrama lógico.
 *
 * El motor (`frontend/js/diagrama/ftth-diagrama.js`) sigue siendo el dueño de
 * los datos y del canvas: consulta estos IDs y actualiza sus hijos. React solo
 * monta el esqueleto una vez (memoizado) para que el shell HTML quede vacío.
 */
export const DiagramaModalIsland: React.FC = React.memo(() => {
  return (
    <div id="ftth-diagrama-modal" className="ftth-modal-overlay hidden">
      <div className="app-card">
        <div className="diagram-workspace" id="diagramWorkspace">
          <div className="diag-identity-bar" id="diag-identity-bar">
            <div className="diag-identity-left">
              <span className="diag-identity-name" id="diag-identity-name">
                —
              </span>
              <span className="diag-identity-sep">·</span>
              <span className="diag-identity-code" id="diag-identity-code">
                —
              </span>
            </div>
            <div className="diag-identity-actions">
              <span className="diag-identity-nota" id="diag-pendiente">
                Sin guardar
              </span>
              <button
                type="button"
                className="diag-identity-btn"
                id="diag-btn-save"
                data-tooltip="Guardar diagrama"
              >
                <IconSave size={16} />
              </button>
              <button
                type="button"
                className="diag-identity-btn"
                id="diag-btn-full"
                data-tooltip="Pantalla completa"
              >
                <IconExpand size={16} />
              </button>
              <button
                type="button"
                className="diag-identity-btn"
                id="diag-btn-back"
                data-tooltip="Volver al mapa"
              >
                <IconArrowLeft size={16} />
              </button>
            </div>
          </div>

          <div className="top-toolbar">
            <div className="diag-mode-wrap">
              <button type="button" className="toolbar-btn mode-btn" id="modeBtn">
                <IconEye size={16} />
                <span id="modeLabel">Dirección</span>
                <IconChevronDown size={16} className="chevron size-3" />
              </button>
              <div className="mode-dropdown" id="modeDropdown">
                <div className="mode-option selected" data-mode="Dirección">
                  <span>Dirección</span>
                  <IconCheck size={16} className="size-3" />
                </div>
                <div className="mode-option" data-mode="Potencias">
                  <span>Potencias</span>
                  <IconCheck size={16} className="size-3" />
                </div>
              </div>
            </div>
            <div className="toolbar-divider" />
            <button
              type="button"
              className="toolbar-btn illuminate"
              data-tooltip="Iluminar izquierda"
              id="illuminateLeft"
            >
              <IconLinternaIzq size={16} />
            </button>
            <button
              type="button"
              className="toolbar-btn illuminate"
              data-tooltip="Iluminar derecha"
              id="illuminateRight"
            >
              <IconLinternaDer size={16} />
            </button>
            <div className="toolbar-divider" />
            <button
              type="button"
              className="toolbar-btn otdr"
              data-tooltip="OTDR Izquierda"
              id="otdrLeft"
            >
              <IconOtdrLeft size={16} />
            </button>
            <button
              type="button"
              className="toolbar-btn otdr"
              data-tooltip="OTDR Derecha"
              id="otdrRight"
            >
              <IconOtdrRight size={16} />
            </button>
          </div>

          <div className="diag-body-container">
            <div id="diag-mark" />
            <h1 id="diag-title" />
            <div id="diag-badge" />
            <button type="button" id="diag-btn-reload" />
            <div id="diag-sub" />
            <div className="diag-viewport" id="diag-viewport">
              <div id="diag-body" />
              <div className="diag-modo" id="diag-modo">
                <IconDelete size={16} />
                <span id="diag-modo-texto">
                  Modo eliminar: haz clic en el objeto que quieras borrar
                </span>
                <button
                  className="diag-modo-salir"
                  type="button"
                  id="diag-modo-salir"
                  title="Salir del modo eliminar"
                >
                  <IconClose size={16} />
                </button>
              </div>
            </div>
            <div id="diag-pie" />
          </div>

          <div className="bottom-toolbar">
            <button type="button" className="toolbar-btn" data-tooltip="Agregar cable de salida">
              <IconPortOut size={16} />
            </button>
            <button type="button" className="toolbar-btn" data-tooltip="Agregar cable de entrada">
              <IconPortIn size={16} />
            </button>
            <div className="toolbar-divider" />
            <button type="button" className="toolbar-btn" data-tooltip="Agregar splitter">
              <IconSplitter size={16} />
            </button>
            <button type="button" className="toolbar-btn" data-tooltip="Agregar switch">
              <IconSwitch size={16} />
            </button>
            <button type="button" className="toolbar-btn" data-tooltip="Agregar ODF">
              <IconOdf size={16} />
            </button>
            <button
              type="button"
              className="toolbar-btn"
              data-tooltip="Cortar elemento/spliter/fusion"
            >
              <IconCut size={16} />
            </button>
            <button type="button" className="toolbar-btn" data-tooltip="Agregar fusión">
              <IconEmpalme size={16} />
            </button>
            <div className="toolbar-divider" />
            <button type="button" className="toolbar-btn danger" data-tooltip="Eliminar elemento">
              <IconDelete size={16} />
            </button>
          </div>
        </div>

        <div className="sidebar-drawer" id="sidebarDrawer">
          <div className="drawer-content" id="panel-diagrama" />
          <div className="drawer-content" id="panel-info">
            <div className="drawer-header">Información</div>
            <div className="drawer-body">
              <ul className="info-list" id="diagram-info-list" />
            </div>
          </div>
        </div>

        <div className="sidebar-dock">
          <button
            type="button"
            className="sidebar-btn"
            data-panel="panel-diagrama"
            data-tooltip="Diagrama"
          >
            <IconNetwork size={16} />
          </button>
          <button
            type="button"
            className="sidebar-btn"
            data-panel="panel-info"
            data-tooltip="Información"
          >
            <IconInfo size={16} />
          </button>
          <div className="sidebar-dock-spacer" />
          <button type="button" className="sidebar-btn" id="diag-btn-close" data-tooltip="Cerrar">
            <IconClose size={16} />
          </button>
        </div>
        <div
          className="diag-resize"
          id="diag-resize"
          title="Arrastra para cambiar el tamaño del panel"
        />
      </div>
    </div>
  )
})

DiagramaModalIsland.displayName = "DiagramaModalIsland"
