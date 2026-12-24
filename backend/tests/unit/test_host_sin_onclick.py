"""Guardia de la Fase F: el host legacy no usa onclick inline."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
INDEX = RAIZ / "frontend" / "index.html"
ACCIONES = RAIZ / "frontend" / "js" / "ui-acciones.js"


def test_index_sin_onclick_inline():
    texto = INDEX.read_text(encoding="utf-8")
    assert "onclick=" not in texto, "Quedó un onclick inline en index.html"


def test_index_sin_script_inline():
    texto = INDEX.read_text(encoding="utf-8")
    assert "<script>\r\n" not in texto and "<script>\n" not in texto, (
        "Quedó un bloque <script> inline en index.html"
    )
    assert "js/host-legacy.js" in texto, "El host legacy debe cargarse como archivo"
    assert (RAIZ / "frontend" / "js" / "host-legacy.js").exists()


def test_index_declara_acciones_delegadas():
    texto = INDEX.read_text(encoding="utf-8")
    rail = (RAIZ / "ui" / "src" / "islands" / "LeftRailIsland.tsx").read_text(encoding="utf-8")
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
    # El modal legacy de dashboard aún conserva su cierre delegado.
    assert 'data-action="dashboard-cerrar"' in texto
    # Tipos migrado a React (TiposCatalogIsland) ya no usa data-action legacy.
    catalogo = RAIZ / "ui" / "src" / "islands" / "TiposCatalogIsland.tsx"
    assert catalogo.exists(), "Falta TiposCatalogIsland.tsx tras retirar el modal legacy"
    codigo = catalogo.read_text(encoding="utf-8")
    for texto_boton in ("Refrescar lista", "Guardar Plantilla", "Crear Nuevo"):
        assert texto_boton in codigo, f"El catálogo React no conserva '{texto_boton}'"
    # El dock legacy de objetos se retiró: "+" y herramientas viven en islas React
    # dentro del rail izquierdo.
    assert 'id="techDock"' not in texto
    assert 'id="object-dock-mount"' in texto
    assert 'id="herramientas-red-mount"' in texto


def test_acciones_conecta_contratos_globales():
    js = ACCIONES.read_text(encoding="utf-8")
    index = INDEX.read_text(encoding="utf-8")
    rail = (RAIZ / "ui" / "src" / "islands" / "LeftRailIsland.tsx").read_text(encoding="utf-8")
    entry = (RAIZ / "ui" / "src" / "islands-entry.tsx").read_text(encoding="utf-8")
    assert "js/ui-acciones.js" in index
    assert '[data-action]' in js
    assert "[data-etiqueta-id]" in js
    # El host legacy conserva su delegado mínimo.
    for contrato in ("window.FTTHTipos", "window.eliminarEtiquetaModal"):
        assert contrato in js, f"ui-acciones.js no llama a {contrato}"
    # La barra lateral React consume los contratos globales del host y las islas.
    for contrato in (
        "window",
        "ShadcnIslands",
        "openTipos",
        "openPersonalizacion",
        "FTTHCarpetas",
        "FTTHSidebar",
    ):
        assert contrato in rail, f"LeftRailIsland no contiene {contrato}"
    assert "FTTHPersonalizacion" in entry or "FTTHPersonalizacion" in (RAIZ / "frontend" / "js" / "host-legacy.js").read_text(encoding="utf-8")
    objetos = (RAIZ / "ui" / "src" / "islands" / "ObjectDockIsland.tsx").read_text(encoding="utf-8")
    assert "data-cat" in objetos
    assert "elegirObjetoPanel" in objetos
    assert "setModoSimple" in objetos
