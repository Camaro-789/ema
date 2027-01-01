"""Contrato estático de la barra lateral izquierda unificada (rail por clic)."""
from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
INDEX = RAIZ / "frontend" / "index.html"
CONTROLLER = RAIZ / "frontend" / "src" / "lib" / "rail" / "railController.ts"
ACCIONES = RAIZ / "frontend" / "js" / "ui-acciones.js"
ENTRY = RAIZ / "frontend" / "src" / "islands-entry.tsx"
RAIL = RAIZ / "frontend" / "src" / "islands" / "LeftRailIsland.tsx"


def _texto(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _codigo_rail() -> str:
    return _texto(RAIZ / "frontend" / "src" / "islands" / "LeftRailIsland.tsx")


def test_rail_markup_react_y_montajes_en_index():
    html = _texto(INDEX)
    assert '<aside id="sidebar-navy"' in html
    assert '<nav class="oz-rail-items"' in html
    # La barra lateral es React y contiene solo los módulos generales;
    # Herramientas, Objetos y Etiquetas viven en #map-tools-dock-mount fuera del rail.
    assert 'id="left-rail-types-mount"' in html
    assert 'id="map-tools-dock-mount"' in html
    pos_nav_cierre = html.index("</nav>", html.index('<aside id="sidebar-navy"'))
    sidebar_html = html[html.index('<aside id="sidebar-navy"') : pos_nav_cierre]
    assert 'id="herramientas-red-mount"' not in sidebar_html
    assert 'id="object-dock-mount"' not in sidebar_html
    assert html.index('id="map-tools-dock-mount"') > pos_nav_cierre
    assert 'id="btn-menu-tipos"' not in html
    assert 'id="btn-menu-personalizacion"' not in html
    assert 'id="btn-menu-capas"' not in html
    assert 'data-action="dashboard"' not in html

    rail = _codigo_rail()
    for clave, accion in [
        ("dashboard", "dashboard"),
        ("clientes", "clientes"),
        ("reportes", "reportes"),
        ("operaciones", "operaciones"),
        ("olt", "olt"),
    ]:
        assert f'"{clave}"' in rail, f"Falta acceso directo {clave} en LeftRailIsland"
        assert f'action: "{accion}"' in rail
    for grupo, flyout in [
        ("tipos", "flyout-tipos"),
        ("personalizacion", "flyout-personalizacion"),
        ("capas", "flyout-capas"),
    ]:
        assert f'id="btn-menu-{grupo}"' in rail
        assert f'data-rail-flyout="{grupo}"' in rail
        assert f'id="{flyout}"' in rail
    assert "Tipos de Objetos" in rail and "openTipos" in rail
    assert "Personalización" in rail and "openPersonalizacion" in rail
    assert "Capas del Proyecto" in rail and "Carpetas y Capas" in rail
    assert "toggleCapas" in rail
    assert 'id="btn-catalogo-insumos"' in rail
    assert 'data-rail="insumos"' in rail
    assert "openInsumos" in rail
    assert "HerramientasRedIsland" not in html

    dock = _texto(RAIZ / "frontend" / "src" / "islands" / "MapToolsDockIsland.tsx")
    assert "PanelShell" in dock
    assert "Z_CLASS.mapControls" in dock
    assert "Z_CLASS.mapControlsPopover" in dock
    assert "z-[" not in dock
    for icono in ("IconWrench", "IconAdd", "IconEtiquetas"):
        assert icono in dock, f"Falta {icono} en MapToolsDockIsland"
    assert "data-map-tools-dock" in dock
    assert "map-tools-dock-slide-in" in dock


def test_css_no_abre_flyout_por_hover():
    # El hover lo gobierna el controlador (con retardos y respeto al clic);
    # el CSS no debe abrir el flyout por :hover.
    css = _texto(RAIZ / "frontend" / "public" / "css" / "shell.css")
    assert ".oz-rail-item:hover .oz-flyout-panel" not in css
    assert ".oz-rail-item.open > .oz-flyout-panel" in css
    assert "#sidebar-navy.rail-flyout-open::after" in css
    assert "#sidebar-navy:hover::after" not in css
    # El tooltip sí aparece en hover/foco, nunca el despliegue por CSS.
    assert ".oz-rail-item:hover .oz-simple-tooltip" in css
    assert "<style" not in _texto(INDEX)


def test_controlador_unico_sidebar_registrado():
    html = _texto(INDEX)
    assert "js/ui-sidebar.js" not in html
    entry = _texto(ENTRY)
    assert "installRailController" in entry
    js = _texto(CONTROLLER)
    for fragmento in [
        "OpenModules",
        "setOpenModules",
        "data-rail-flyout",
        "aria-expanded",
        "pointerdown",
        "pointerover",
        "pointerout",
        "Escape",
        "restoreFocus",
        "rail-flyout-open",
        "oz-rail-trigger",
        "RETARDO_APERTURA_HOVER",
        "RETARDO_CIERRE_HOVER",
        "programarAperturaHover",
        "programarCierreHover",
        "origenApertura",
        "railController",
    ]:
        assert fragmento in js, f"Falta {fragmento} en ui-sidebar.js"


def test_acciones_del_rail_centralizadas():
    rail = _texto(RAIZ / "frontend" / "src" / "islands" / "LeftRailIsland.tsx")
    for contrato in (
        "appController",
        "openDashboard",
        "openClientes",
        "openReportes",
        "openOperaciones",
        "openOlt",
        "openTipos",
        "openPersonalizacion",
        "toggleCapas",
    ):
        assert contrato in rail, f"LeftRailIsland no contiene {contrato}"
    assert "aria-label" in rail and "oz-rail-trigger" in rail
    assert "oz-simple-tooltip" in rail and "oz-flyout-panel" in rail

    entry = _texto(ENTRY)
    shell = _texto(RAIZ / "frontend" / "src" / "app" / "AppShell.tsx")
    # La barra lateral ya no registra listeners directos para módulos.
    assert 'getElementById("btn-operaciones")' not in entry
    assert 'getElementById("btn-olt")' not in entry
    # Estado activo del rail sincronizado con las ventanas abiertas.
    assert "setOpenModules" in shell
    assert "closeFlyouts" in rail
