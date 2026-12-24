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


def test_islas_y_componentes_sin_innerhtml_ni_html_peligroso():
    for path in _archivos_ui():
        rel = path.relative_to(RAIZ).as_posix()
        if not (rel.startswith("ui/src/islands/") or rel.startswith("ui/src/components/")):
            continue
        texto = path.read_text(encoding="utf-8")
        assert "innerHTML" not in texto, f"{rel} no puede construir DOM con innerHTML"
        assert "dangerouslySetInnerHTML" not in texto, f"{rel} no puede usar dangerouslySetInnerHTML"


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


def test_adaptador_inline_es_el_unico_borde_legacy():
    infractores = []
    for path in _archivos_ui():
        rel = path.relative_to(RAIZ).as_posix()
        if rel == "ui/src/lib/legacy/inlineHandlers.ts":
            continue
        texto = path.read_text(encoding="utf-8")
        if "new Function(" in texto:
            infractores.append(rel)
    assert not infractores, f"new Function solo permitido en inlineHandlers.ts: {infractores}"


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


def test_manejadores_inline_solo_en_motor_congelado():
    """Solo el motor congelado v25 puede conservar atributos on* en sus plantillas."""
    permitido = "frontend/js/pop/v25-nativo-engine.js"
    patron = re.compile(r"\bon(?:click|input|change|keydown|keyup|mouseover|mouseout|mouseup|mousedown|submit|scroll)\s*=\s*[\"']")
    for path in FRONTEND_JS.rglob("*.js"):
        rel = path.relative_to(RAIZ).as_posix()
        if rel == permitido:
            continue
        texto = path.read_text(encoding="utf-8")
        assert not patron.search(texto), f"{rel} conserva manejadores inline; usa delegaci?n/event listeners"
