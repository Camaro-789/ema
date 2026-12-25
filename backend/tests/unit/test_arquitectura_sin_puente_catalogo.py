"""Contrato de arquitectura: catálogo/colores/reglas/plantillas sin globals ni scripts legacy."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]


def _texto(rel: str) -> str:
    return (RAIZ / rel).read_text(encoding="utf-8")


def test_modulos_ts_de_catalogo_existen_y_no_hay_archivos_legacy():
    for rel in (
        "ui/src/lib/catalogo/colores.ts",
        "ui/src/lib/catalogo/reglasCable.ts",
        "ui/src/lib/catalogo/plantillas.ts",
        "ui/src/lib/catalogo/plantillas/fibra.ts",
        "ui/src/lib/catalogo/plantillas/splitter.ts",
        "ui/vite-legacy-plugin.ts",
    ):
        assert (RAIZ / rel).exists(), f"Falta módulo TS {rel}"
    for rel in (
        "frontend/js/ftth-colores.js",
        "frontend/js/ftth-cable-reglas.js",
        "frontend/js/ftth-plantillas.js",
        "frontend/js/catalogo/plantillas-visuales/fibra.js",
        "frontend/js/catalogo/plantillas-visuales/splitter.js",
    ):
        assert not (RAIZ / rel).exists(), f"El archivo legacy {rel} no debe volver"


def test_no_existen_globals_de_catalogo_y_el_diagrama_usa_el_bundle():
    assert not (RAIZ / "frontend/js/diagrama/ftth-diagrama.js").exists()
    for rel in (
        "frontend/index.html",
        "ui/src/lib/diagrama/diagrama.ts",
        "ui/src/islands-entry.tsx",
        "ui/src/lib/legacy/adapters.ts",
    ):
        texto = _texto(rel)
        for global_legacy in (
            "window.FTTHColores",
            "window.FTTHCableReglas",
            "window.FTTHPlantillas",
            "window.FTTHPlantillaFibra",
            "window.FTTHPlantillaSplitter",
        ):
            assert global_legacy not in texto, f"{rel} no debe exponer {global_legacy}"

    index = _texto("frontend/index.html")
    for script in (
        "js/ftth-colores.js",
        "js/ftth-cable-reglas.js",
        "js/ftth-plantillas.js",
        "js/catalogo/plantillas-visuales/fibra.js",
        "js/catalogo/plantillas-visuales/splitter.js",
        "js/diagrama/ftth-diagrama.js",
    ):
        assert script not in index
    assert "/ui-islands/islands.js" in index
    assert "/ui-islands/diagrama.js" not in index
    assert not (RAIZ / "ui/src/diagrama-entry.ts").exists()
    diagrama_ts = _texto("ui/src/lib/diagrama/diagrama.ts")
    assert "from '@/lib/catalogo/plantillas'" in diagrama_ts
    assert "FTTHPlantillas" in diagrama_ts
    plugin = _texto("ui/vite-legacy-plugin.ts")
    assert "ftth-diagrama.js" not in plugin
    assert "plantillasDiagrama" not in plugin


def test_reglas_y_paleta_tienen_fuente_unica_en_ts():
    dataset = _texto("ui/src/lib/informe/dataset.ts")
    assert 'from "@/lib/catalogo/colores"' in dataset
    assert "PALETA_TIA598 = FTTHColores.TIA598" in dataset
    assert "const PALETA_TIA598 = [" not in dataset
    # La paleta y las reglas de cable ya no se duplican en frontend/js.
    assert "1E90FF" in _texto("ui/src/lib/catalogo/colores.ts")
    assert "HILOS_DROP" in _texto("ui/src/lib/catalogo/reglasCable.ts")
    assert "HILOS_DROP" not in _texto("ui/src/lib/catalogo/colores.ts")
