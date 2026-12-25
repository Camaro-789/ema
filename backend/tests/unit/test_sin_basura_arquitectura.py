"""Guardia anti-basura: código nuevo sin atajos, globals ni residuos legacy."""
from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
UI = RAIZ / "ui" / "src"
FRONTEND_JS = RAIZ / "frontend" / "js"


def _archivos_ui() -> list[Path]:
    return [
        p
        for p in UI.rglob("*")
        if p.suffix in (".ts", ".tsx")
    ]


def test_ui_sin_dialogos_nativos_ni_supresiones_de_tipos():
    dialogo_nativo = re.compile(r"(?<![\w.])(?:window\.)?(?:prompt|confirm|alert)\s*\(")
    for path in _archivos_ui():
        texto = path.read_text(encoding="utf-8")
        rel = path.relative_to(RAIZ).as_posix()
        assert "@ts-nocheck" not in texto, f"{rel} no puede usar @ts-nocheck"
        assert "@ts-ignore" not in texto, f"{rel} no puede usar @ts-ignore"
        assert not dialogo_nativo.search(texto), (
            f"{rel} usa prompt/confirm/alert nativo; usa useDialogs() de components/ui/confirm-dialog.tsx"
        )


def test_ui_y_legacy_sin_innerhtml_ni_html_peligroso():
    for root, suffix in ((UI, (".ts", ".tsx")), (FRONTEND_JS, (".js",))):
        for path in root.rglob("*"):
            if path.suffix not in suffix:
                continue
            rel = path.relative_to(RAIZ).as_posix()
            texto = path.read_text(encoding="utf-8")
            for prohibido in ("innerHTML", "outerHTML", "insertAdjacentHTML", "dangerouslySetInnerHTML", "createContextualFragment", "DOMParser"):
                assert prohibido not in texto, f"{rel} no puede construir DOM con {prohibido}"


def test_eventos_internos_solo_por_app_events():
    prohibidos = [
        r"document\.dispatchEvent\s*\(\s*new\s+CustomEvent",
        r"""document\.addEventListener\s*\(\s*["'](?:ftth|project-changed)""",
        r"""document\.removeEventListener\s*\(\s*["'](?:ftth|project-changed)""",
        r"window\.__mapoltSyncGlobals",
    ]
    for root in (UI, FRONTEND_JS):
        for path in root.rglob("*"):
            if path.suffix not in (".ts", ".tsx", ".js"):
                continue
            texto = path.read_text(encoding="utf-8")
            rel = path.relative_to(RAIZ).as_posix()
            for patron in prohibidos:
                assert not re.search(patron, texto), (
                    f"{rel} usa un evento interno por document o un puente auxiliar; usa appEvents"
                )


def test_ui_sin_new_function():
    infractores = []
    for path in _archivos_ui():
        rel = path.relative_to(RAIZ).as_posix()
        texto = path.read_text(encoding="utf-8")
        if "new Function(" in texto:
            infractores.append(rel)
    assert not infractores, f"new Function prohibido en UI: {infractores}"


def test_legacy_sin_identificadores_libres_de_adaptadores():
    """Los motores legacy deben leer los contratos por el facade (window.*), no como
    identificadores libres que obliguen a un parche de sincronizaci?n."""
    patron = re.compile(r"(?<![\w.$])(?:FTTHTipos|FTTHCarpetas)\b")
    for path in FRONTEND_JS.rglob("*.js"):
        texto = path.read_text(encoding="utf-8")
        for i, linea in enumerate(texto.splitlines(), 1):
            if linea.strip().startswith(("*", "//")):
                continue
            assert not patron.search(linea), (
                f"{path.relative_to(RAIZ).as_posix()}:{i} usa un identificador libre; "
                "usa window.FTTHTipos / window.FTTHCarpetas dentro del facade"
            )


def test_sin_manejadores_inline_en_frontend():
    """Los motores legacy tampoco pueden conservar atributos on* en sus plantillas."""
    patron = re.compile(r"\bon(?:click|input|change|keydown|keyup|mouseover|mouseout|mouseup|mousedown|submit|scroll|focus|blur|load|error)\s*=\s*[\"']")
    for path in FRONTEND_JS.rglob("*.js"):
        rel = path.relative_to(RAIZ).as_posix()
        texto = path.read_text(encoding="utf-8")
        assert not patron.search(texto), f"{rel} conserva manejadores inline; usa delegaci?n/event listeners"

def test_crear_fragmento_legacy_solo_puede_decrecer():
    """El helper crearFragmentoLegacy fue retirado: no se permiten usos en frontend/js."""
    maximos = {}
    usos = {}
    for path in FRONTEND_JS.rglob("*.js"):
        rel = path.relative_to(RAIZ).as_posix()
        texto = path.read_text(encoding="utf-8")
        n = texto.count("crearFragmentoLegacy(")
        if n:
            usos[rel] = n
    for rel, n in usos.items():
        assert rel in maximos, f"{rel} introduce usos nuevos de crearFragmentoLegacy"
        assert n <= maximos[rel], f"{rel} aumento usos de crearFragmentoLegacy ({maximos[rel]} -> {n})"
    for rel, maximo in maximos.items():
        assert usos.get(rel, 0) <= maximo, f"{rel} supera el maximo permitido"


def test_frontend_js_sin_plantillas_html():
    """Prohíbe literales/plantillas HTML manuales en frontend/js y ui/src/lib."""
    patron = re.compile(
        r"<(?:div|span|button|table|tr|td|th|thead|tbody|select|option|input|textarea|label|form|section|aside|main|strong|small|em|br|a |img|svg|path|rect|circle|polygon)\b",
        re.IGNORECASE,
    )
    objetivos = [
        (FRONTEND_JS, (".js",)),
        (UI / "lib", (".ts",)),
    ]
    infractores = []
    for root, suffixes in objetivos:
        if not root.exists():
            continue
        for path in root.rglob("*"):
            if path.suffix not in suffixes:
                continue
            rel = path.relative_to(RAIZ).as_posix()
            for i, linea in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                s = linea.strip()
                if s.startswith(("//", "*")):
                    continue
                if patron.search(linea):
                    infractores.append(f"{rel}:{i}: {s[:100]}")
    assert not infractores, "Plantillas HTML manuales prohibidas:\n" + "\n".join(infractores)
