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
        assert "@ts-expect-error" not in texto, f"{rel} no puede usar @ts-expect-error"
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

def _verificar_trinquete(actual: dict[str, int], maximos: dict[str, int], etiqueta: str) -> None:
    """Falla si aparece un archivo fuera del tope o si un archivo sube su contador."""
    for rel, n in sorted(actual.items()):
        assert rel in maximos, f"{rel} introduce usos nuevos de {etiqueta} ({n})"
        assert n <= maximos[rel], (
            f"{rel} aumento {etiqueta} ({maximos[rel]} -> {n}); solo puede decrecer"
        )


def test_crear_fragmento_legacy_solo_puede_decrecer():
    """El helper crearFragmentoLegacy fue retirado: no se permiten usos en frontend/js."""
    maximos: dict[str, int] = {}
    usos: dict[str, int] = {}
    for path in FRONTEND_JS.rglob("*.js"):
        rel = path.relative_to(RAIZ).as_posix()
        texto = path.read_text(encoding="utf-8")
        n = texto.count("crearFragmentoLegacy(")
        if n:
            usos[rel] = n
    _verificar_trinquete(usos, maximos, "crearFragmentoLegacy")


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


ARCHIVOS_LEGACY_PERMITIDOS = frozenset({
    "frontend/js/app.js",
    "frontend/js/diagrama/ftth-diagrama.js",
    "frontend/js/diagrama/ftth-fibra-geometria.js",
    "frontend/js/diagrama/ftth-fusiones.js",
    "frontend/js/ftth-flags.js",
    "frontend/js/ftth-iconos.js",
    "frontend/js/ftth-pop-papel.js",
    "frontend/js/mapa/ftth-capas.js",
    "frontend/js/mapa/ftth-categorias.js",
    "frontend/js/mapa/ftth-clusters.js",
    "frontend/js/mapa/ftth-colocacion.js",
    "frontend/js/mapa/ftth-mapa.js",
    "frontend/js/mapa/ftth-otdr.js",
    "frontend/js/mapa/ftth-pulsos.js",
    "frontend/js/mapa/ftth-seleccion-elemento.js",
    "frontend/js/mapa/ftth-tiles.js",
    "frontend/js/mapa/ftth-trazado.js",
    "frontend/js/pop/entrada.js",
    "frontend/js/pop/v25-nativo-engine.js",
    "frontend/js/pop/v25-nativo.js",
    "frontend/js/pwa.js",
    "frontend/js/trazabilidad/ftth-luz-global.js",
})


def test_lista_cerrada_archivos_legacy_en_frontend_js():
    """Prohíbe crear archivos .js nuevos en frontend/js/; todo código nuevo va en ui/src/."""
    reales = {p.relative_to(RAIZ).as_posix() for p in FRONTEND_JS.rglob("*.js")}
    nuevos = sorted(reales - ARCHIVOS_LEGACY_PERMITIDOS)
    assert not nuevos, (
        f"Archivos legacy nuevos prohibidos en frontend/js/: {nuevos}. "
        "Todo módulo nuevo va en ui/src/lib/ o ui/src/islands/."
    )


def test_dialogos_nativos_en_legacy_solo_puede_decrecer():
    """Trinquete: prompt/confirm/alert en frontend/js/ solo puede bajar hasta 0."""
    maximos = {
        "frontend/js/diagrama/ftth-diagrama.js": 4,
        "frontend/js/diagrama/ftth-fusiones.js": 1,
        "frontend/js/ftth-pop-papel.js": 5,
        "frontend/js/mapa/ftth-colocacion.js": 2,
        "frontend/js/mapa/ftth-mapa.js": 2,
    }
    patron = re.compile(r"(?<![\w.])(?:window\.)?(?:prompt|confirm|alert)\s*\(")
    actual: dict[str, int] = {}
    for path in FRONTEND_JS.rglob("*.js"):
        rel = path.relative_to(RAIZ).as_posix()
        n = sum(
            1
            for linea in path.read_text(encoding="utf-8").splitlines()
            if not linea.strip().startswith(("//", "*")) and patron.search(linea)
        )
        if n:
            actual[rel] = n
    _verificar_trinquete(actual, maximos, "dialogos nativos en frontend/js")


def test_eventos_document_en_legacy_solo_puede_decrecer():
    """Trinquete: listeners/dispatch en document dentro de frontend/js/ solo pueden bajar."""
    maximos = {
        "frontend/js/diagrama/ftth-diagrama.js": 11,
        "frontend/js/ftth-pop-papel.js": 6,
        "frontend/js/mapa/ftth-mapa.js": 1,
        "frontend/js/pop/entrada.js": 1,
        "frontend/js/pop/v25-nativo-engine.js": 14,
        "frontend/js/pop/v25-nativo.js": 4,
        "frontend/js/pwa.js": 1,
    }
    patron = re.compile(r"document\.(?:addEventListener|removeEventListener|dispatchEvent)\s*\(")
    actual: dict[str, int] = {}
    for path in FRONTEND_JS.rglob("*.js"):
        rel = path.relative_to(RAIZ).as_posix()
        n = sum(
            len(patron.findall(linea))
            for linea in path.read_text(encoding="utf-8").splitlines()
            if not linea.strip().startswith(("//", "*"))
        )
        if n:
            actual[rel] = n
    _verificar_trinquete(actual, maximos, "eventos en document dentro de frontend/js")


STD_WINDOW_PROPS = frozenset({
    "addEventListener", "removeEventListener", "dispatchEvent", "location", "history", "navigator",
    "innerWidth", "innerHeight", "devicePixelRatio", "scrollX", "scrollY", "pageXOffset", "pageYOffset",
    "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "setTimeout", "clearTimeout",
    "setInterval", "clearInterval", "matchMedia", "open", "close", "print", "focus", "blur", "fetch",
    "localStorage", "sessionStorage", "document", "console", "performance", "URL", "Blob", "FileReader",
    "XMLSerializer", "Image", "Event", "CustomEvent", "ResizeObserver", "MutationObserver", "confirm",
    "alert", "prompt", "screen", "crypto", "atob", "btoa", "getSelection", "scrollTo", "postMessage",
    "onerror", "onunhandledrejection", "parent", "top", "self", "frameElement", "name", "closed",
    "maplibregl", "Node", "Element", "HTMLElement", "SVGElement", "KeyboardEvent", "MouseEvent",
})

GLOBALS_WINDOW_LEGACY_PERMITIDOS = frozenset({
    "EQUIP_COLOR", "FTTHArmarioPropsModal", "FTTHBasemap", "FTTHCapasMapa", "FTTHCarpetas",
    "FTTHCategoriasMapa", "FTTHClustersMapa", "FTTHColocacionMapa", "FTTHDiagrama",
    "FTTHFibraInspector", "FTTHFlags", "FTTHFusiones", "FTTHIconos", "FTTHLuzGlobal", "FTTHMapa",
    "FTTHOtdrMapa", "FTTHPopPapel", "FTTHPulsosMapa", "FTTHSeleccionMapa", "FTTHSplitterInspector",
    "FTTHTilesMapa", "FTTHTipos", "FTTHTrazadoMapa", "FTTH_FLAGS", "FTTH_OZMAP_ALL", "MapOltV25",
    "POPNativo", "ShadcnIslands", "__cargandoEtiquetasEngine", "__despachandoLuzNativa",
    "__luzDesdePadre", "__v25DespachadorNativo", "_catalogoEtiquetas", "_mapaColoresEtiquetas",
    "_rawMapOltData", "_removeModalTag", "_setEdTab", "abrirArmarioNativo", "abrirPopNativo",
    "abrirPropsArmario", "applyMapOltData", "applyZoom", "armarioDataCache", "cableById", "cables",
    "cargarDatosNodo", "catalogTypes", "centrarDynArmario", "cerrarArmarioNativo", "closeModal",
    "commOn", "currentArmarioId", "currentProjectId", "deleteCable", "deleteEquipment",
    "dynAutoLayout", "dynClosedBuffers", "dynRedo", "dynUndo", "dynZoom", "equipmentData",
    "fitToElements", "handleSaveEquipment", "handleSaveResult", "hideLineMenu", "hideOzDynNodeMenu",
    "hiloInfo", "irAElemento", "map", "matrixCableCard", "matrixClosedBuffers",
    "matrixExpandBuffers", "nodeCache", "onCatalogoTipoChange", "onload", "openAddSplitterQuick",
    "openCableModal", "openCablePropsModal", "openModal", "pushUndoState", "rackClosedBuffers",
    "redraw", "registrarColorEtiqueta", "removeConnection", "renderCables", "setTorch",
    "showOzDynNodeMenu", "showPropertiesModal", "showPropertiesModalById",
    "sincronizarLuzDesdePadre", "switchView", "syncAddModal", "toast", "toggleComm",
    "toggleDynBufferUI", "toggleDynCutMode", "toggleMatrixBufferUI", "toggleRackBufferUI",
    "torch", "torchClear", "torchLock", "torchSanitize", "torchSetLock", "triggerOtdrArmario",
    "tryConnect", "updateUI", "updateUndoRedoBtns", "v25SelectElement", "v25ToggleRightDock",
})


def test_globals_window_en_legacy_solo_puede_decrecer():
    """Trinquete: accesos a window.* no estándar en frontend/js/ solo pueden bajar y sin nombres nuevos."""
    maximos = {
        "frontend/js/app.js": 5,
        "frontend/js/diagrama/ftth-diagrama.js": 37,
        "frontend/js/diagrama/ftth-fusiones.js": 31,
        "frontend/js/ftth-flags.js": 7,
        "frontend/js/ftth-iconos.js": 1,
        "frontend/js/ftth-pop-papel.js": 78,
        "frontend/js/mapa/ftth-colocacion.js": 40,
        "frontend/js/mapa/ftth-mapa.js": 82,
        "frontend/js/mapa/ftth-otdr.js": 7,
        "frontend/js/mapa/ftth-seleccion-elemento.js": 25,
        "frontend/js/mapa/ftth-trazado.js": 2,
        "frontend/js/pop/entrada.js": 11,
        "frontend/js/pop/v25-nativo-engine.js": 216,
        "frontend/js/pop/v25-nativo.js": 111,
        "frontend/js/trazabilidad/ftth-luz-global.js": 9,
    }
    patron = re.compile(r"\bwindow\.([A-Za-z_][A-Za-z0-9_]*)")
    actual: dict[str, int] = {}
    encontrados: set[str] = set()
    for path in FRONTEND_JS.rglob("*.js"):
        rel = path.relative_to(RAIZ).as_posix()
        cnt = 0
        for linea in path.read_text(encoding="utf-8").splitlines():
            if linea.strip().startswith(("//", "*")):
                continue
            for m in patron.finditer(linea):
                nombre = m.group(1)
                if nombre not in STD_WINDOW_PROPS:
                    cnt += 1
                    encontrados.add(nombre)
        if cnt:
            actual[rel] = cnt
    _verificar_trinquete(actual, maximos, "accesos window.* en frontend/js")
    nuevos_globals = sorted(encontrados - GLOBALS_WINDOW_LEGACY_PERMITIDOS)
    assert not nuevos_globals, (
        f"Globals window.* nuevos prohibidos en frontend/js/: {nuevos_globals}. "
        "Usa servicios TS o el contrato interno del facade."
    )


def test_ui_any_y_casts_inseguros_solo_pueden_decrecer():
    """Trinquete: ': any', 'as any', '<any>' y 'as unknown as' en ui/src/ solo pueden bajar."""
    maximos = {
        "ui/src/app/appApi.ts": 1,
        "ui/src/components/informe/InformeModal.tsx": 2,
        "ui/src/islands/ArmarioPropsIsland.tsx": 2,
        "ui/src/islands/AuthUserIsland.tsx": 1,
        "ui/src/islands/CableExtremosModalIsland.tsx": 1,
        "ui/src/islands/ClientesIsland.tsx": 2,
        "ui/src/islands/ElementPropertiesIsland.tsx": 2,
        "ui/src/islands/FiberInspectorIsland.tsx": 11,
        "ui/src/islands/ImportarRedIsland.tsx": 2,
        "ui/src/islands/LayersIsland.tsx": 16,
        "ui/src/islands/MapContextMenuIsland.tsx": 5,
        "ui/src/islands/OltIsland.tsx": 1,
        "ui/src/islands/OperacionesIsland.tsx": 2,
        "ui/src/islands/OtdrModalIsland.tsx": 1,
        "ui/src/islands/OtdrResultPopupIsland.tsx": 4,
        "ui/src/islands/ProjectManagerIsland.tsx": 1,
        "ui/src/islands/ReportesIsland.tsx": 2,
        "ui/src/islands/SplitterInspectorIsland.tsx": 18,
        "ui/src/islands/TiposCatalogIsland.tsx": 16,
        "ui/src/islands/UserAdminIsland.tsx": 3,
        "ui/src/lib/api.ts": 13,
        "ui/src/lib/app/appController.ts": 7,
        "ui/src/lib/catalogo/plantillas/fibra.ts": 30,
        "ui/src/lib/catalogo/plantillas/splitter.ts": 11,
        "ui/src/lib/catalogo/plantillas.ts": 37,
        "ui/src/lib/catalogo/reglasCable.ts": 7,
        "ui/src/lib/informe/dataset.ts": 15,
        "ui/src/lib/informe/geo.ts": 1,
        "ui/src/lib/informe/map-draw.ts": 16,
        "ui/src/lib/informe/mock.ts": 1,
        "ui/src/lib/informe/resumen.ts": 3,
        "ui/src/lib/layers/layersBridge.ts": 2,
        "ui/src/lib/legacy/adapters.ts": 1,
        "ui/src/lib/legacy/contracts.ts": 29,
        "ui/src/lib/legacy/windowFacade.ts": 3,
        "ui/src/lib/map/mapService.ts": 2,
        "ui/src/vite-env.d.ts": 1,
    }
    patron = re.compile(r"(?::\s*any\b|\bas\s+any\b|<any>|as\s+unknown\s+as\b)")
    actual: dict[str, int] = {}
    for path in _archivos_ui():
        if path.name == "openapi-types.d.ts":
            continue
        rel = path.relative_to(RAIZ).as_posix()
        n = sum(
            len(patron.findall(linea))
            for linea in path.read_text(encoding="utf-8").splitlines()
            if not linea.strip().startswith(("//", "*"))
        )
        if n:
            actual[rel] = n
    _verificar_trinquete(actual, maximos, "any/as unknown as en ui/src")
