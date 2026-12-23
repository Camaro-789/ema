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
    acciones_legacy = (
        "dashboard",
        "clientes",
        "reportes",
        "personalizacion-colores",
        "personalizacion-etiquetas",
        "carpetas",
        "dashboard-cerrar",
    )
    acciones_tipos = (
        "tipos-refrescar",
        "tipos-crear",
        "tipos-maximizar",
        "tipos-ocultar-form",
        "tipos-cerrar",
        "tipos-guardar",
    )
    for accion in acciones_legacy:
        assert f'data-action="{accion}"' in texto, f"Falta data-action={accion}"
    if 'id="ftth-tipos-modal"' in texto:
        for accion in acciones_tipos:
            assert f'data-action="{accion}"' in texto, f"Falta data-action={accion}"
    else:
        # El catálogo de Tipos migrado a React (TiposCatalogIsland) ya no usa
        # data-action del host legacy para sus botones internos.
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
    assert "js/ui-acciones.js" in INDEX.read_text(encoding="utf-8")
    assert '[data-action]' in js
    assert "[data-etiqueta-id]" in js
    for contrato in (
        "window.FTTHPersonalizacion",
        "window.FTTHCarpetas",
        "window.eliminarEtiquetaModal",
        "window.FTTHTipos",
        "window.ShadcnIslands",
    ):
        assert contrato in js, f"ui-acciones.js no llama a {contrato}"
    objetos = (RAIZ / "ui" / "src" / "islands" / "ObjectDockIsland.tsx").read_text(encoding="utf-8")
    assert "data-cat" in objetos
    assert "elegirObjetoPanel" in objetos
    assert "setModoSimple" in objetos
