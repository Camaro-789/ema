"""Contrato estático de la barra lateral izquierda unificada (rail por clic)."""
from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
INDEX = RAIZ / "frontend" / "index.html"
CONTROLLER = RAIZ / "frontend" / "js" / "ui-sidebar.js"
ACCIONES = RAIZ / "frontend" / "js" / "ui-acciones.js"
ENTRY = RAIZ / "ui" / "src" / "islands-entry.tsx"


def _texto(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def test_rail_estructura_semantica_y_accesos():
    html = _texto(INDEX)
    assert '<aside id="sidebar-navy"' in html
    assert '<nav class="oz-rail-items"' in html

    # Accesos directos: botones reales con data-action y data-rail.
    for clave, accion in [
        ("dashboard", "dashboard"),
        ("clientes", "clientes"),
        ("reportes", "reportes"),
        ("operaciones", "operaciones"),
        ("olt", "olt"),
    ]:
        patron = (
            r'<button[^>]*class="oz-rail-item no-flyout"[^>]*'
            rf'data-action="{accion}"[^>]*data-rail="{clave}"'
        )
        assert re.search(patron, html), f"Falta botón directo {clave}"

    # Grupos: trigger <button> con ARIA y panel identificado.
    # "Tipos de Objetos" puede vivir en el HTML legacy (flyout-tipos) o en la
    # isla React LeftRailIsland montada en #left-rail-types-mount.
    if 'data-rail-flyout="tipos"' in html:
        assert 'id="flyout-tipos"' in html
        assert 'aria-controls="flyout-tipos"' in html
        assert html.count('aria-expanded="false"') >= 3
    else:
        assert 'id="left-rail-types-mount"' in html, "Falta el mount de LeftRailIsland o el flyout legacy de Tipos"
        left_rail = _texto(RAIZ / "ui" / "src" / "islands" / "LeftRailIsland.tsx")
        assert "Tipos de Objetos" in left_rail and "openTipos" in left_rail
    for grupo in ["personalizacion", "capas"]:
        assert f'data-rail-flyout="{grupo}"' in html
        assert f'id="flyout-{grupo}"' in html
    for control in ["flyout-personalizacion", "flyout-capas"]:
        assert f'aria-controls="{control}"' in html
    assert html.count('aria-expanded="false"') >= 2


def test_css_no_abre_flyout_por_hover():
    # El hover lo gobierna el controlador (con retardos y respeto al clic);
    # el CSS no debe abrir el flyout por :hover.
    html = _texto(INDEX)
    assert ".oz-rail-item:hover .oz-flyout-panel" not in html
    assert ".oz-rail-item.open > .oz-flyout-panel" in html
    assert "#sidebar-navy.rail-flyout-open::after" in html
    assert "#sidebar-navy:hover::after" not in html
    # El tooltip sí aparece en hover/foco, nunca el despliegue por CSS.
    assert ".oz-rail-item:hover .oz-simple-tooltip" in html


def test_controlador_unico_sidebar_registrado():
    html = _texto(INDEX)
    assert 'src="js/ui-sidebar.js' in html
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
        "window.FTTHSidebar",
    ]:
        assert fragmento in js, f"Falta {fragmento} en ui-sidebar.js"


def test_acciones_del_rail_centralizadas():
    acciones = _texto(ACCIONES)
    assert re.search(r"\boperaciones:\s*\(\)\s*=>\s*window\.ShadcnIslands\?\.openOperaciones", acciones)
    assert re.search(r"\bolt:\s*\(\)\s*=>\s*window\.ShadcnIslands\?\.openOlt", acciones)
    assert "FTTHSidebar?.refresh" in acciones

    entry = _texto(ENTRY)
    # Ya no hay listeners directos duplicados para Operaciones/OLT.
    assert 'getElementById("btn-operaciones")' not in entry
    assert 'getElementById("btn-olt")' not in entry
    # Estado activo del rail sincronizado con las ventanas abiertas.
    assert "setOpenModules" in entry
    assert "closeFlyouts" in entry
