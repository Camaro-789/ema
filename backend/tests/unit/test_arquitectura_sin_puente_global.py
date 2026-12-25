"""Contrato de arquitectura: sin puente global `window.FTTH*` / `window.ShadcnIslands`.

Los motores legacy se empaquetan y reciben un facade interno (`legacyWindow`);
el window real no expone los contratos de UI ni los servicios de la app.
"""
from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
UI = RAIZ / "ui" / "src"


def _texto(rel: str) -> str:
    return (RAIZ / rel).read_text(encoding="utf-8")


def test_index_solo_carga_el_bundle_de_islas():
    index = _texto("frontend/index.html")
    assert index.count("<script") == 2, "Solo debe haber MapLibre (CDN) + bundle de islas"
    assert 'src="/ui-islands/islands.js"' in index
    assert "/ui-islands/diagrama.js" not in index
    assert re.search(r'<script\s+src="js/', index) is None
    assert "js/auth-client.js" not in index
    assert not (RAIZ / "frontend/js/auth-client.js").exists()
    assert not (RAIZ / "ui/src/diagrama-entry.ts").exists()


def test_todos_los_js_legacy_estan_empaquetados_por_el_plugin():
    plugin = _texto("ui/vite-legacy-plugin.ts")
    incluidos = set(re.findall(r'"(frontend/js/[^"]+\.js)"', plugin))
    reales = {
        p.relative_to(RAIZ).as_posix()
        for p in (RAIZ / "frontend" / "js").rglob("*.js")
    }
    assert reales, "No se encontraron motores legacy"
    assert reales <= incluidos, f"JS legacy fuera del bundle: {sorted(reales - incluidos)}"
    assert "v25-nativo-engine.js" in plugin


def test_islas_y_servicios_no_usan_el_puente_global():
    for path in UI.rglob("*"):
        if path.suffix not in (".ts", ".tsx"):
            continue
        rel = path.relative_to(RAIZ).as_posix()
        if rel in ("ui/src/lib/legacy/contracts.ts", "ui/src/lib/legacy/windowFacade.ts",
                   "ui/src/lib/legacy/adapters.ts"):
            continue
        texto = path.read_text(encoding="utf-8")
        for prohibido in (
            "window.FTTH",
            "window.ShadcnIslands",
            "window.currentProjectId",
            "window.currentProjectName",
            "window.abrirPopNativo",
            "window.POPNativo",
        ):
            assert prohibido not in texto, f"{rel} no debe usar {prohibido}"
        assert "(window as any).map" not in texto, f"{rel} debe usar getMap()"
        assert "(window as any).FTTH" not in texto, f"{rel} debe usar los adaptadores internos"


def test_entry_y_shell_no_registran_globals_de_aplicacion():
    entrada = _texto("ui/src/islands-entry.tsx")
    shell = _texto("ui/src/app/AppShell.tsx")
    assert "createRoot" in entrada and entrada.count("createRoot(") == 1
    assert "<AppShell />" in entrada
    assert "export const AppShell" in shell
    for texto in (entrada, shell):
        assert "window.FTTH" not in texto
        assert "ShadcnIslands" not in texto
        assert "window.currentProject" not in texto


def test_adaptador_publica_en_el_facade_interno_no_en_window_real():
    adapters = _texto("ui/src/lib/legacy/adapters.ts")
    assert "win.ShadcnIslands = islands" in adapters
    assert "win.FTTHTipos =" in adapters
    assert "win.FTTHCarpetas =" in adapters
    assert "window.ShadcnIslands =" not in adapters
    assert "window.FTTHTipos =" not in adapters
    facade = _texto("ui/src/lib/legacy/windowFacade.ts")
    assert "new Proxy" in facade and "legacyWindow" in facade
    assert "appEvents" in facade and "currentProject" in facade


def test_diagrama_y_pop_se_empaquetan_sin_scripts_clasicos():
    plugin = _texto("ui/vite-legacy-plugin.ts")
    adapters = _texto("ui/src/lib/legacy/adapters.ts")
    assert not (RAIZ / "frontend/js/diagrama/ftth-diagrama.js").exists()
    assert "ftth-diagrama.js" not in plugin
    assert "legacyContext.modules.FTTHDiagrama = FTTHDiagrama" in adapters
    for rel in (
        "frontend/js/pop/v25-nativo.js",
        "frontend/js/pop/v25-nativo-engine.js",
        "frontend/js/pop/entrada.js",
    ):
        assert rel in plugin
    assert 's.src = \'js/pop/v25-nativo-engine.js' not in _texto(
        "frontend/js/pop/v25-nativo.js"
    )
    assert "document.createElement('script')" not in _texto("frontend/js/pop/v25-nativo.js")
    assert "window.FTTHDiagrama" not in _texto("ui/src/islands-entry.tsx")
