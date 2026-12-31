"""Contrato de arquitectura: sin puente global `window.FTTH*` / `window.ShadcnIslands`.

Los motores legacy se empaquetan y reciben un facade interno (`legacyWindow`);
el window real no expone los contratos de UI ni los servicios de la app.
"""
from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
UI = RAIZ / "frontend" / "src"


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
    assert not (RAIZ / "frontend/src/diagrama-entry.ts").exists()


def test_todos_los_js_legacy_estan_empaquetados_por_el_plugin():
    reales = (
        {
            p.relative_to(RAIZ).as_posix()
            for p in (RAIZ / "frontend" / "js").rglob("*.js")
        }
        if (RAIZ / "frontend" / "js").exists()
        else set()
    )
    assert not reales, f"No deben quedar motores JS legacy en frontend/js/: {sorted(reales)}"
    assert not (RAIZ / "frontend" / "vite-legacy-plugin.ts").exists()


def test_islas_y_servicios_no_usan_el_puente_global():
    for path in UI.rglob("*"):
        if path.suffix not in (".ts", ".tsx"):
            continue
        rel = path.relative_to(RAIZ).as_posix()
        if rel in ("frontend/src/lib/legacy/contracts.ts", "frontend/src/lib/legacy/windowFacade.ts",
                   "frontend/src/lib/legacy/adapters.ts"):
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
    entrada = _texto("frontend/src/islands-entry.tsx")
    shell = _texto("frontend/src/app/AppShell.tsx")
    assert "createRoot" in entrada and entrada.count("createRoot(") == 1
    assert "<AppShell />" in entrada
    assert "export const AppShell" in shell
    for texto in (entrada, shell):
        assert "window.FTTH" not in texto
        assert "ShadcnIslands" not in texto
        assert "window.currentProject" not in texto


def test_adaptador_publica_en_el_facade_interno_no_en_window_real():
    adapters = _texto("frontend/src/lib/legacy/adapters.ts")
    assert "win.ShadcnIslands = islands" in adapters
    assert "win.FTTHTipos =" in adapters
    assert "win.FTTHCarpetas =" in adapters
    assert "window.ShadcnIslands =" not in adapters
    assert "window.FTTHTipos =" not in adapters
    facade = _texto("frontend/src/lib/legacy/windowFacade.ts")
    assert "new Proxy" in facade and "legacyWindow" in facade
    assert "appEvents" in facade and "currentProject" in facade


def test_diagrama_y_pop_se_empaquetan_sin_scripts_clasicos():
    adapters = _texto("frontend/src/lib/legacy/adapters.ts")
    v25_nativo = _texto("frontend/src/lib/pop/v25Nativo.ts")
    assert not (RAIZ / "frontend/js/diagrama/ftth-diagrama.js").exists()
    assert "legacyContext.modules.FTTHDiagrama = FTTHDiagrama" in adapters
    assert not (RAIZ / "frontend/js/pop/v25-nativo.js").exists()
    assert not (RAIZ / "frontend/js/pop/entrada.js").exists()
    assert not (RAIZ / "frontend/js/pop/v25-nativo-engine.js").exists()
    assert "pop.initV25Engine = initV25Engine" in v25_nativo
    assert "instalarPopNativo()" in adapters
    assert "document.createElement('script')" not in v25_nativo
    assert "window.FTTHDiagrama" not in _texto("frontend/src/islands-entry.tsx")
