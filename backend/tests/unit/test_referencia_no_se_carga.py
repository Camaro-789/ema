"""
test_referencia_no_se_carga.py
Verifica que ningún archivo de frontend/referencia/ sea referenciado
ni cargado por index.html ni por los módulos/scripts JS de producción.
"""
from pathlib import Path

def test_referencia_no_es_cargada():
    frontend_dir = Path(__file__).resolve().parents[3] / "frontend"
    index_html = (frontend_dir / "index.html").read_text(encoding="utf-8", errors="ignore")
    assert "referencia/" not in index_html, "index.html no debe referenciar la carpeta referencia/"

    # Check JS files
    for js_file in (frontend_dir / "js").rglob("*.js"):
        content = js_file.read_text(encoding="utf-8", errors="ignore")
        assert "referencia/" not in content, f"{js_file.name} no debe referenciar referencia/"
