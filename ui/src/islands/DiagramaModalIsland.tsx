import React from "react"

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
                <i className="fa-solid fa-floppy-disk" />
              </button>
              <button
                type="button"
                className="diag-identity-btn"
                id="diag-btn-full"
                data-tooltip="Pantalla completa"
              >
                <i className="fa-solid fa-expand" />
              </button>
              <button
                type="button"
                className="diag-identity-btn"
                id="diag-btn-back"
                data-tooltip="Volver al mapa"
              >
                <i className="fa-solid fa-arrow-left" />
              </button>
            </div>
          </div>

          <div className="top-toolbar">
            <div className="diag-mode-wrap">
              <button type="button" className="toolbar-btn mode-btn" id="modeBtn">
                <i className="fa-solid fa-eye" />
                <span id="modeLabel">Dirección</span>
                <i className="fa-solid fa-chevron-down chevron" />
              </button>
              <div className="mode-dropdown" id="modeDropdown">
                <div className="mode-option selected" data-mode="Dirección">
                  <span>Dirección</span>
                  <i className="fa-solid fa-check" />
                </div>
                <div className="mode-option" data-mode="Potencias">
                  <span>Potencias</span>
                  <i className="fa-solid fa-check" />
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
              <i className="fa-solid fa-flashlight fa-flip-horizontal" />
            </button>
            <button
              type="button"
              className="toolbar-btn illuminate"
              data-tooltip="Iluminar derecha"
              id="illuminateRight"
            >
              <i className="fa-solid fa-flashlight" />
            </button>
            <div className="toolbar-divider" />
            <button
              type="button"
              className="toolbar-btn otdr"
              data-tooltip="OTDR Izquierda"
              id="otdrLeft"
            >
              <svg
                width="18"
                height="15"
                viewBox="0 0 28 24"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="1.5" y="2" width="25" height="20" strokeWidth="1.8" />
                <polyline points="5,5 5,18 23,18" strokeWidth="1.1" opacity="0.5" />
                <path d="M13 6H7M7 6L9.5 4M7 6L9.5 8" strokeWidth="1.6" />
              </svg>
            </button>
            <button
              type="button"
              className="toolbar-btn otdr"
              data-tooltip="OTDR Derecha"
              id="otdrRight"
            >
              <svg
                width="18"
                height="15"
                viewBox="0 0 28 24"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="1.5" y="2" width="25" height="20" strokeWidth="1.8" />
                <polyline points="5,5 5,18 23,18" strokeWidth="1.1" opacity="0.5" />
                <path d="M7 6h6M13 6l-2.5-2M13 6l-2.5 2" strokeWidth="1.6" />
              </svg>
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
                <i className="fa-solid fa-trash" />
                <span id="diag-modo-texto">
                  Modo eliminar: haz clic en el objeto que quieras borrar
                </span>
                <button
                  className="diag-modo-salir"
                  type="button"
                  id="diag-modo-salir"
                  title="Salir del modo eliminar"
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>
            </div>
            <div id="diag-pie" />
          </div>

          <div className="bottom-toolbar">
            <button type="button" className="toolbar-btn" data-tooltip="Agregar cable de salida">
              <i className="fa-solid fa-right-to-bracket" />
            </button>
            <button type="button" className="toolbar-btn" data-tooltip="Agregar cable de entrada">
              <i className="fa-solid fa-right-from-bracket" />
            </button>
            <div className="toolbar-divider" />
            <button type="button" className="toolbar-btn" data-tooltip="Agregar splitter">
              <img src="assets/icons/splitter.svg" width="16" height="16" alt="" />
            </button>
            <button type="button" className="toolbar-btn" data-tooltip="Agregar switch">
              <img src="assets/icons/switches.svg" width="16" height="16" alt="" />
            </button>
            <button type="button" className="toolbar-btn" data-tooltip="Agregar ODF">
              <img src="assets/icons/odf.svg" width="16" height="16" alt="" />
            </button>
            <button
              type="button"
              className="toolbar-btn"
              data-tooltip="Cortar elemento/spliter/fusion"
            >
              <i className="fa-solid fa-scissors" />
            </button>
            <button type="button" className="toolbar-btn" data-tooltip="Agregar fusión">
              <img src="assets/icons/fusion.svg" width="16" height="16" alt="" />
            </button>
            <div className="toolbar-divider" />
            <button type="button" className="toolbar-btn danger" data-tooltip="Eliminar elemento">
              <i className="fa-solid fa-trash" />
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
            <i className="fa-solid fa-diagram-project" />
          </button>
          <button
            type="button"
            className="sidebar-btn"
            data-panel="panel-info"
            data-tooltip="Información"
          >
            <i className="fa-solid fa-circle-info" />
          </button>
          <div className="sidebar-dock-spacer" />
          <button type="button" className="sidebar-btn" id="diag-btn-close" data-tooltip="Cerrar">
            <i className="fa-solid fa-times" />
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
