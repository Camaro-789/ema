"""Guardia de la Fase F: el host legacy no usa onclick inline."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
INDEX = RAIZ / "frontend" / "index.html"
ACCIONES = RAIZ / "frontend" / "js" / "ui-acciones.js"


def test_index_sin_onclick_inline():
    texto = INDEX.read_text(encoding="utf-8")
    assert "onclick=" not in texto, "Quedó un onclick inline en index.html"


def test_index_sin_estilos_inline():
    texto = INDEX.read_text(encoding="utf-8")
    assert "<style" not in texto, "El shell debe enlazar CSS externo, no <style> inline"
    assert ' style="' not in texto, "Quedaron atributos style inline en index.html"
    assert "onerror=" not in texto, "Quedaron handlers onerror inline en index.html"
    assert "css/shell.css" in texto
    assert 'id="ftth-diagrama-modal"' not in texto, "El modal del diagrama debe montarlo React"
    assert 'id="diag-body"' not in texto
    modulo_diagrama = (RAIZ / "frontend" / "src" / "islands" / "DiagramaModalIsland.tsx").read_text(encoding="utf-8")
    assert 'id="ftth-diagrama-modal"' in modulo_diagrama
    assert 'id="diag-body"' in modulo_diagrama


def test_index_sin_script_inline():
    texto = INDEX.read_text(encoding="utf-8")
    assert "<script>\r\n" not in texto and "<script>\n" not in texto, (
        "Quedó un bloque <script> inline en index.html"
    )
    assert "js/host-legacy.js" not in texto
    assert not (RAIZ / "frontend" / "js" / "host-legacy.js").exists()


def test_index_declara_acciones_delegadas():
    texto = INDEX.read_text(encoding="utf-8")
    rail = (RAIZ / "frontend" / "src" / "islands" / "LeftRailIsland.tsx").read_text(encoding="utf-8")
    acciones_rail = (
        "dashboard",
        "clientes",
        "reportes",
        "operaciones",
        "olt",
        "personalizacion-colores",
        "personalizacion-etiquetas",
        "carpetas",
    )
    for accion in acciones_rail:
        assert f'data-action="{accion}"' in rail or f'action: "{accion}"' in rail, (
            f"Falta data-action={accion} en LeftRailIsland"
        )
        assert f'data-action="{accion}"' not in texto, (
            f"La barra lateral ya no debe ser HTML manual (data-action={accion})"
        )
    # Los accesos del rail viven en la isla React; el HTML ya no tiene data-action.
    assert "data-action=" not in texto
    assert "dashboard-modal" not in texto
    assert "ftth-personalizacion-modal" not in texto
    # Tipos migrado a React (TiposCatalogIsland) ya no usa data-action legacy.
    catalogo = RAIZ / "frontend" / "src" / "islands" / "TiposCatalogIsland.tsx"
    assert catalogo.exists(), "Falta TiposCatalogIsland.tsx tras retirar el modal legacy"
    codigo = catalogo.read_text(encoding="utf-8")
    for texto_boton in ("Refrescar lista", "Guardar Plantilla", "Crear Nuevo"):
        assert texto_boton in codigo, f"El catálogo React no conserva '{texto_boton}'"
    # El dock legacy de objetos se retiró: herramientas, objetos y etiquetas
    # viven en la isla MapToolsDock fuera de #sidebar-navy.
    assert 'id="techDock"' not in texto
    assert 'id="map-tools-dock-mount"' in texto


def test_acciones_conecta_contratos_globales():
    index = INDEX.read_text(encoding="utf-8")
    rail = (RAIZ / "frontend" / "src" / "islands" / "LeftRailIsland.tsx").read_text(encoding="utf-8")
    adapters = (RAIZ / "frontend" / "src" / "lib" / "legacy" / "adapters.ts").read_text(encoding="utf-8")
    # La delegación legacy de ui-acciones.js se retiró junto con sus últimos HTML.
    assert not (RAIZ / "frontend" / "js" / "ui-acciones.js").exists()
    assert "ui-acciones.js" not in index
    # La barra lateral React consume los servicios internos (controlador + puente de capas).
    for contrato in (
        "appController",
        "openTipos",
        "openPersonalizacion",
        "layersBridge",
        "railController",
    ):
        assert contrato in rail, f"LeftRailIsland no contiene {contrato}"
    assert "window.FTTH" not in rail
    assert "FTTHPersonalizacion" in adapters
    assert "FTTHCarpetas" in adapters
    objetos = (RAIZ / "frontend" / "src" / "islands" / "ObjectDockIsland.tsx").read_text(encoding="utf-8")
    objetos_hook = (RAIZ / "frontend" / "src" / "islands" / "useObjectDock.tsx").read_text(encoding="utf-8")
    assert "data-cat" in objetos
    assert "seleccionarObjeto" in objetos_hook
    assert "setModoSimple" in objetos_hook
