"""Guardias de consolidación CSS: archivos legacy retirados y style.css limpio."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]


def _leer(rel: str) -> str:
    return (RAIZ / rel).read_text(encoding="utf-8")


def test_css_legacy_retirado():
    index = _leer("frontend/index.html")
    for archivo in ("armario-props.css", "personalizacion-pro.css", "tipos-pro.css"):
        assert archivo not in index, f"{archivo} ya no debe estar enlazado"
        assert not (RAIZ / "frontend" / "public" / "css" / archivo).exists(), f"{archivo} debe estar eliminado"


def test_toast_global_sigue_estilizado():
    style = _leer("frontend/public/css/style.css")
    assert "#toast.toast" in style
    assert "#toast.toast.show" in style
    assert "#toast.toast.toast-error" in style


def test_style_css_sin_mezcla_utf16():
    crudo = (RAIZ / "frontend" / "public" / "css" / "style.css").read_bytes()
    assert b"\x00" not in crudo, "style.css no debe contener bytes NUL (mezcla UTF-16)"


def test_modal_legacy_tipos_oculto():
    style = _leer("frontend/public/css/style.css")
    assert "#ftth-tipos-modal" in style
    assert "#tipos-form-section" in style
    assert "display: none !important" in style
