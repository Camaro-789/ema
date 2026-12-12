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
    for accion in (
        "dashboard",
        "clientes",
        "reportes",
        "personalizacion-colores",
        "personalizacion-etiquetas",
        "carpetas",
        "toggle-panel-objetos",
        "toggle-ilimitado",
        "guardar-objetos",
        "tipos-refrescar",
        "tipos-crear",
        "tipos-maximizar",
        "tipos-ocultar-form",
        "tipos-cerrar",
        "tipos-guardar",
        "dashboard-cerrar",
    ):
        assert f'data-action="{accion}"' in texto, f"Falta data-action={accion}"
    assert 'data-cat="poste"' in texto
    assert 'id="objectGroup"' in texto


def test_acciones_conecta_contratos_globales():
    js = ACCIONES.read_text(encoding="utf-8")
    assert "js/ui-acciones.js" in INDEX.read_text(encoding="utf-8")
    assert '[data-action]' in js
    assert "#objectGroup [data-cat]" in js
    assert "[data-etiqueta-id]" in js
    for contrato in (
        "window.togglePanelObjetos",
        "window.toggleIlimitado",
        "window.elegirObjetoPanel",
        "window.eliminarEtiquetaModal",
        "window.FTTHTipos",
        "window.ShadcnIslands",
    ):
        assert contrato in js, f"ui-acciones.js no llama a {contrato}"
