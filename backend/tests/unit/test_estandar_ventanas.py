"""Estándar de ventanas: shells con tokens/pila de Escape y trinquete anti-DOM directo.

Documento de referencia: docs/arquitectura/VENTANAS_ESTANDAR.md
"""
from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
FRONTEND = RAIZ / "frontend"
SRC = FRONTEND / "src"
UI = SRC / "components" / "ui"
LIB = SRC / "lib"

# Marcadores de ventana/emergente fabricada con DOM directo y z-index literal
# (motores congelados). Solo pueden decrecer: no agregues archivos nuevos aquí.
MAX_VENTANAS_DOM_DIRECTO: dict[str, int] = {
    "lib/diagrama/fusiones.ts": 1,
    "lib/pop/engine/matrixView.ts": 1,
    "lib/pop/engine/pulseComm.ts": 1,
    "lib/pop/engine/traceSession.ts": 1,
    "lib/popPapel/domHelpers.ts": 3,
}

# Deuda existente de clases Tailwind z-[NNNNNN] escritas a mano en islas.
# Las pantallas nuevas usan los shells (sus defaults salen de lib/ui/zLayers.ts).
# Solo puede decrecer.
MAX_Z_TAILWIND_ALTO: dict[str, int] = {
    "islands/ArmarioPropsIsland.tsx": 5,
    "islands/AuthIsland.tsx": 1,
    "islands/AuthUserIsland.tsx": 1,
    "islands/CablePosteMenuIsland.tsx": 1,
    "islands/FiberInspectorIsland.tsx": 5,
    "islands/MapContextMenuIsland.tsx": 1,
    "islands/MapPropertiesPopupIsland.tsx": 1,
    "islands/OtdrModalIsland.tsx": 2,
    "islands/OtdrResultPopupIsland.tsx": 2,
    "islands/PopDialogsIsland.tsx": 5,
    "islands/ProjectManagerIsland.tsx": 1,
    "islands/SplitterInspectorIsland.tsx": 12,
    "islands/TraceInspectorIsland.tsx": 1,
}

_DOM_DIRECTO = re.compile(r"role\s*:\s*['\"]dialog['\"]|aria-modal|z-index:\s*\d{4,}")
_Z_TAILWIND_ALTO = re.compile(r"z-\[\d{6,}\]")
_Z_LITERAL_UI = re.compile(r"z-\[\d+\]|z-index:\s*\d+")


def _leer(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _verificar_trinquete(actual: dict[str, int], maximos: dict[str, int], etiqueta: str) -> None:
    for rel, n in sorted(actual.items()):
        assert rel in maximos, f"{rel} introduce {etiqueta} nuevo ({n}); usa los shells de components/ui"
        assert n <= maximos[rel], (
            f"{rel} aumentó {etiqueta} ({maximos[rel]} -> {n}); solo puede decrecer"
        )


def _contar(patron: re.Pattern[str], archivos) -> dict[str, int]:
    usos: dict[str, int] = {}
    for path in archivos:
        n = len(patron.findall(_leer(path)))
        if n:
            usos[path.relative_to(SRC).as_posix()] = n
    return usos


def test_shells_usan_tokens_de_z_y_pila_de_escape():
    window_shell = _leer(UI / "window-shell.tsx")
    panel_shell = _leer(UI / "panel-shell.tsx")
    popup_shell = _leer(UI / "popup-shell.tsx")
    modal_shell = _leer(UI / "modal-shell.tsx")

    for nombre, texto in (
        ("window-shell.tsx", window_shell),
        ("panel-shell.tsx", panel_shell),
        ("popup-shell.tsx", popup_shell),
        ("modal-shell.tsx", modal_shell),
    ):
        assert 'from "@/lib/ui/zLayers"' in texto, f"{nombre} debe consumir los tokens de zLayers"
        assert "Z_CLASS." in texto, f"{nombre} debe usar Z_CLASS"

    for nombre, texto in (
        ("window-shell.tsx", window_shell),
        ("panel-shell.tsx", panel_shell),
        ("popup-shell.tsx", popup_shell),
    ):
        assert 'from "@/lib/ui/shellStack"' in texto, f"{nombre} debe usar la pila de Escape"
        assert "useShellLayer(" in texto, f"{nombre} debe registrar su capa en shellStack"


def test_window_shell_es_dialogo_accesible_con_foco_atrapado():
    window_shell = _leer(UI / "window-shell.tsx")
    assert 'role="dialog"' in window_shell
    assert 'aria-modal="true"' in window_shell
    assert 'data-shell="window"' in window_shell
    assert "getFocusable" in window_shell and 'e.key !== "Tab"' in window_shell
    assert "prevFocusRef" in window_shell  # devuelve el foco al cerrar

    popup_shell = _leer(UI / "popup-shell.tsx")
    assert 'role="dialog"' in popup_shell

    panel_shell = _leer(UI / "panel-shell.tsx")
    assert 'role="dialog"' in panel_shell
    assert 'aria-modal="false"' in panel_shell


def test_ui_base_sin_z_index_numericos_escritos_a_mano():
    archivos = [
        *UI.glob("*.tsx"),
        *(
            p
            for p in LIB.joinpath("ui").rglob("*.ts")
            if not p.name.endswith(".test.ts") and p.name != "zLayers.ts"
        ),
    ]
    infractores = _contar(_Z_LITERAL_UI, archivos)
    assert not infractores, (
        f"components/ui y lib/ui no deben escribir z-index numéricos; usa Z_CLASS: {infractores}"
    )


def test_ventanas_dom_directo_solo_pueden_decrecer():
    archivos = [
        p for p in LIB.rglob("*.ts") if not p.name.endswith(".test.ts")
    ]
    actual = _contar(_DOM_DIRECTO, archivos)
    _verificar_trinquete(actual, MAX_VENTANAS_DOM_DIRECTO, "ventanas DOM directo / z-index literal")


def test_pop_confirmaciones_y_selects_usan_dialogos_react():
    engine_modals = _leer(LIB / "pop" / "engineModals.ts")
    assert 'from "@/lib/ui/dialogs"' in engine_modals or "from '@/lib/ui/dialogs'" in engine_modals
    assert ".confirm({" in engine_modals
    assert ".select({" in engine_modals
    for marca_vieja in ("dmNo", "dmOk", "dmSel", "dmNote"):
        assert marca_vieja not in engine_modals, (
            f"engineModals.ts conserva el modal DOM del POP ({marca_vieja}); usa dialogs.confirm/select"
        )

    dialogs_ts = _leer(LIB / "ui" / "dialogs.ts")
    assert "function openSelect(" in dialogs_ts
    assert "select: openSelect" in dialogs_ts

    confirm = _leer(UI / "confirm-dialog.tsx")
    assert "const SelectDialog" in confirm
    assert 'state?.kind === "select"' in confirm
    assert "<Select" in confirm and "<SelectContent" in confirm


def test_pop_otdr_armario_usa_isla_react():
    engine_otdr = _leer(LIB / "pop" / "engineOtdr.ts")
    assert "openPopOtdr" in engine_otdr
    assert "oz-pop-otdr-dialog" not in engine_otdr
    assert "createElement" not in engine_otdr and "domEl(" not in engine_otdr

    island = _leer(SRC / "islands" / "PopOtdrModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<Select" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openPopOtdr: appController.openPopOtdr" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<PopOtdrModalIsland" in app_shell

    # El ModalShell usa Z_LAYER.modal (550000) > modal nativo v25 (500000).
    zlayers = _leer(LIB / "ui" / "zLayers.ts")
    assert re.search(r"modal:\s*550000", zlayers)
    for rel in ("public/css/pop-diagrama.css", "public/css/pop-papel-dinamico.css"):
        css = _leer(FRONTEND / rel)
        assert "#oz-pop-otdr-dialog" not in css, f"{rel} conserva el override del diálogo OTDR del POP"

    interacciones = _leer(LIB / "pop" / "engine" / "engineInteractions.ts")
    assert '#shadcn-portal-root [role="dialog"]' in interacciones


def test_diagrama_otdr_usa_isla_react():
    diagrama = _leer(LIB / "diagrama" / "diagrama.ts")
    assert "openDiagramaOtdr" in diagrama
    assert "oz-diag-otdr-dialog" not in diagrama
    assert '#shadcn-portal-root [role="dialog"]' in diagrama

    island = _leer(SRC / "islands" / "DiagramaOtdrModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<Select" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openDiagramaOtdr: appController.openDiagramaOtdr" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<DiagramaOtdrModalIsland" in app_shell


def test_diagrama_splitter_picker_usa_modal_shell_react():
    modals = _leer(LIB / "diagrama" / "diagramaCablesModals.ts")
    assert "openDiagramaSplitterPicker" in modals
    for viejo in (
        "diag-splitter-picker",
        "diag-select-categoria",
        "diag-select-splitter",
        "btn-diag-confirm-splitter",
        "data-diag-picker-close",
    ):
        assert viejo not in modals, f"diagramaCablesModals.ts conserva DOM del picker splitter ({viejo})"

    island = _leer(SRC / "islands" / "DiagramaSplitterPickerIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<Select" in island
    assert 'data-diag-picker-close="1"' in island
    assert 'id="btn-diag-confirm-splitter"' in island
    assert 'id="diag-select-categoria"' in island
    assert 'id="diag-select-splitter"' in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openDiagramaSplitterPicker: appController.openDiagramaSplitterPicker" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<DiagramaSplitterPickerIsland" in app_shell


def test_diagrama_cable_picker_usa_modal_shell_react():
    modals = _leer(LIB / "diagrama" / "diagramaCablesModals.ts")
    assert "openDiagramaCablePicker" in modals
    for viejo in (
        "diag-cable-picker",
        "diag-cable-cancel",
        "diag-cable-cand-",
        "btn-cable-cand",
        "btn-cable-sangrar-continuo",
        "btn-cable-aplicar",
        "diag-cable-corte",
        "data-cable-id",
        "data-fibra-id",
    ):
        assert viejo not in modals, f"diagramaCablesModals.ts conserva DOM del picker cable ({viejo})"

    island = _leer(SRC / "islands" / "DiagramaCablePickerIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<Button" in island
    for selector in (
        "diag-cable-picker",
        "diag-cable-cancel",
        "data-cable-id",
        "data-accion",
        "data-extremo",
        "data-fibra-id",
        "btn-cable-cand",
        "btn-cable-sangrar-continuo",
        "btn-cable-aplicar",
        "diag-cable-corte",
    ):
        assert selector in island, f"la isla del picker cable no conserva {selector}"
    assert "modo-${cand.cableId}" in island
    assert "chk-${f.id}" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openDiagramaCablePicker: appController.openDiagramaCablePicker" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<DiagramaCablePickerIsland" in app_shell


def test_dyn_modal_contenedor_usa_modal_shell_react():
    engine_modals = _leer(LIB / "pop" / "engineModals.ts")
    assert "openDynModal" in engine_modals and "closeDynModal" in engine_modals
    assert "m.id = 'dynModal'" not in engine_modals
    assert "z-index:510000" not in engine_modals
    assert "makeModalsDraggable" not in engine_modals
    assert "flushSync" in engine_modals

    island = _leer(SRC / "islands" / "DynModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert 'id="dynModal"' in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openDynModal: appController.openDynModal" in adapters
    assert "closeDynModal: appController.closeDynModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<DynModalIsland" in app_shell

    # Los 4 formularios siguen congelados y usan el contrato openDynModal/closeDynModal.
    for rel in (
        "pop/engine/equipModals.ts",
        "pop/engine/mapOltAdapter.ts",
        "pop/engine/dynView.ts",
        "pop/engine/cabCableModals.ts",
    ):
        src = _leer(LIB / rel)
        assert "openDynModal" in src and "closeDynModal" in src


def test_equip_edit_modal_usa_isla_react():
    src = _leer(LIB / "pop" / "engine" / "equipModals.ts")
    assert "openEquipoEditModal" in src
    assert "openDynModal(" not in src
    assert "domEl(" not in src
    assert "#dynModal input[data-k]" in src

    island = _leer(SRC / "islands" / "EquipoEditModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    for ident in (
        "edNombre",
        "edTagToggleNew",
        "edTagBadges",
        "edTagSelect",
        "edTagAddBtn",
        "edTagNewBox",
        "edTagNewName",
        "edTagNewColor",
        "edTagCreateBtn",
        "edEstado",
        "edOltTipo",
        "edClase",
        "edRatio",
        "edLossHint",
        "edLoss",
        "edLossReset",
        "edNota",
        "edPaneGen",
        "edPanePorts",
        "edTabGenBtn",
        "edTabPortsBtn",
        "edNo",
        "edOk",
    ):
        assert ident in island, f"la isla de edición de equipos no conserva #{ident}"
    assert "data-k={ep.key}" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openEquipoEditModal: appController.openEquipoEditModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<EquipoEditModalIsland" in app_shell


def test_map_olt_cable_modal_usa_isla_react():
    src = _leer(LIB / "pop" / "engine" / "mapOltAdapter.ts")
    assert "openMapOltCableModal" in src
    assert "openDynModal(" not in src
    assert "id: 'mapoltCableSelect'" not in src
    assert "domEl('select'" not in src
    assert "Cable real de Map OLT" not in src
    assert "kNo" in src and "kOk" in src

    island = _leer(SRC / "islands" / "MapOltCableModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    for ident in ("mapoltCableSelect", "kNo", "kOk"):
        assert f'id="{ident}"' in island, f"la isla del formulario OLT no conserva #{ident}"
    assert "(Todos los cables ya están en el diagrama)" in island
    assert "CANCELAR" in island and "USAR CABLE" in island
    assert "disabled={!hasCables}" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openMapOltCableModal: appController.openMapOltCableModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<MapOltCableModalIsland" in app_shell


def test_dyn_view_cable_props_modal_usa_isla_react():
    src = _leer(LIB / "pop" / "engine" / "dynView.ts")
    assert "openDynViewCablePropsModal" in src
    assert "openDynModal(" not in src
    assert "domEl" not in src
    assert "id: 'edCabNombre'" not in src
    assert "Propiedades ·" not in src
    assert "edCabOk" in src

    island = _leer(SRC / "islands" / "DynViewCablePropsModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    for ident in ("edCabNombre", "edCabTags", "edCabOk"):
        assert f'id="{ident}"' in island, f"la isla de propiedades del cable no conserva #{ident}"
    assert "Ej. TRONCAL, NORTE" in island
    assert "CANCELAR" in island and "GUARDAR" in island
    assert 'data-v25e-click="close-dyn-modal"' in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openDynViewCablePropsModal: appController.openDynViewCablePropsModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<DynViewCablePropsModalIsland" in app_shell


def test_gabinete_modal_usa_isla_react():
    src = _leer(LIB / "pop" / "engine" / "cabCableModals.ts")
    assert "openGabineteModal" in src
    assert "id: 'cbNombre'" not in src
    assert "id: 'cbOk'" not in src
    assert "domEl('select', { id: 'cbTipo' }" not in src

    island = _leer(SRC / "islands" / "GabineteModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    for ident in ("cbNombre", "cbTipo", "cbTipoC", "cbU", "cbUC", "cbNo", "cbOk"):
        assert f'id="{ident}"' in island, f"la isla del modal de gabinete no conserva #{ident}"
    assert 'data-v25e-click="close-dyn-modal"' in island
    assert "Personalizado…" in island
    assert "CANCELAR" in island and "GUARDAR" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openGabineteModal: appController.openGabineteModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<GabineteModalIsland" in app_shell


def test_cable_entrada_modal_usa_isla_react():
    src = _leer(LIB / "pop" / "engine" / "cabCableModals.ts")
    assert "openCableEntradaModal" in src
    assert "id: 'kNombre'" not in src
    assert "id: 'kOk'" not in src
    assert "domEl('select', { id: 'kHilos' }" not in src
    assert "Nuevo cable de entrada" not in src
    assert "kOk" in src

    island = _leer(SRC / "islands" / "CableEntradaModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    for ident in ("kNombre", "kHilos", "kCab", "kNo", "kOk"):
        assert f'id="{ident}"' in island, f"la isla del modal de cable de entrada no conserva #{ident}"
    assert 'data-v25e-click="close-dyn-modal"' in island
    assert "CANCELAR" in island and "CREAR CABLE" in island
    assert "CABLE_SIZES" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openCableEntradaModal: appController.openCableEntradaModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<CableEntradaModalIsland" in app_shell


def test_move_equipment_modal_usa_isla_react():
    src = _leer(LIB / "pop" / "engine" / "cabCableModals.ts")
    assert "openMoveEquipmentModal" in src
    assert "openDynModal(" not in src
    assert "id: 'dmSel'" not in src
    assert "id: 'dmOk'" not in src
    assert "id: 'btnSubirRack'" not in src
    for selector in ("dmNo", "dmSel", "btnSubirRack", "btnBajarRack", "btnCrearGabMover"):
        assert selector in src, f"el motor de moveEquipment no conserva {selector}"

    island = _leer(SRC / "islands" / "MoveEquipmentModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    for ident in (
        "dmSel",
        "dmNote",
        "dmOk",
        "dmNo",
        "btnSubirRack",
        "btnBajarRack",
        "btnCrearGabMover",
    ):
        assert f'id="{ident}"' in island, f"la isla de mover equipo no conserva #{ident}"
    assert "▲ Subir Posición" in island and "▼ Bajar Posición" in island
    assert "+ Crear Gabinete y Mover" in island
    assert "CERRAR" in island and "MOVER DE GABINETE" in island
    assert "disabled={!payload.puedeSubir}" in island
    assert "disabled={!payload.puedeBajar}" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openMoveEquipmentModal: appController.openMoveEquipmentModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<MoveEquipmentModalIsland" in app_shell


def test_vecinos_modal_usa_isla_react():
    src = _leer(LIB / "popPapel" / "panelDerecho.ts")
    assert "openVecinosModal" in src
    assert "onAbrirVecino" in src
    assert "contenidoNav" not in src
    assert "data-open-neighbor" not in src
    assert "data-neighbor-cat" not in src

    island = _leer(SRC / "islands" / "VecinosModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    for attr in (
        "data-open-neighbor={String(v.nodoId)}",
        "data-neighbor-cat={v.categoria}",
        "data-neighbor-name={v.nombre}",
    ):
        assert attr in island, f"la isla de vecinos no conserva {attr}"
    assert "onAbrirVecino" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openVecinosModal: appController.openVecinosModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<VecinosModalIsland" in app_shell


def test_inicio_fin_fibra_modal_usa_isla_react():
    src = _leer(LIB / "popPapel" / "panelDerecho.ts")
    assert "openInicioFinFibraModal" in src
    assert "mostrarModalInformacionV7('Inicio y Fin de Fibra'" not in src
    assert "mostrarInicioFinFibraV7" in src
    assert "Cable" in src

    island = _leer(SRC / "islands" / "InicioFinFibraModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<table" in island and "<tbody>" in island
    assert 'title="Inicio y Fin de Fibra"' in island
    assert 'eyebrow="CONTINUIDAD DE CABLES Y FIBRAS"' in island
    assert "Cerrar" in island
    for texto in ("Cable", "Lado", "Capacidad", "Inicio de Fibra (Extremo A)", "Fin de Fibra (Extremo B)"):
        assert texto in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openInicioFinFibraModal: appController.openInicioFinFibraModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<InicioFinFibraModalIsland" in app_shell


def test_resumen_potencia_modal_usa_isla_react():
    src = _leer(LIB / "popPapel" / "panelDerecho.ts")
    assert "openResumenPotenciaModal" in src
    assert "mostrarResumenPotenciaV7" in src
    assert "Cálculo de Potencia Óptica PON" not in src
    assert "contenidoPotencia" not in src
    assert "const statCard = (" not in src

    island = _leer(SRC / "islands" / "ResumenPotenciaModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<table" in island and "<tbody>" in island
    assert 'title="Cálculo de Potencia Óptica PON"' in island
    assert 'eyebrow="PRESUPUESTO DE POTENCIA (dBm)"' in island
    assert "Cerrar" in island
    for texto in (
        "Equipo / Splitter",
        "Puerto",
        "Potencia Calculada",
        "Origen PON",
        "No hay puertos de splitter o equipo en esta caja.",
    ):
        assert texto in island
    assert "stats.map" in island and "filas.map" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openResumenPotenciaModal: appController.openResumenPotenciaModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<ResumenPotenciaModalIsland" in app_shell


def test_otdr_modal_usa_isla_react():
    src = _leer(LIB / "popPapel" / "panelDerecho.ts")
    assert "openOtdrCajaModal" in src
    assert "onPreview" in src and "onLocalizar" in src
    assert "FTTHMapa.calcularEventoOTDR" in src
    assert "FTTHMapa.localizarEventoOTDR" in src
    assert "v7-otdr-cable-sel" not in src
    assert "v7-otdr-distancia" not in src
    assert "v7-otdr-btn-localizar" not in src
    assert "v7-otdr-preview-box" not in src

    island = _leer(SRC / "islands" / "OtdrCajaModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<table" in island and "<tbody>" in island
    for ident in (
        "v7-otdr-cable-sel",
        "v7-otdr-distancia",
        "v7-otdr-btn-localizar",
        "v7-otdr-preview-box",
    ):
        assert f'id="{ident}"' in island, f"la isla de OTDR no conserva #{ident}"
    assert "Cerrar" in island
    for texto in (
        "Cable / Hilo",
        "Color",
        "Atenuación",
        "Nivel Rx",
        "Trazabilidad / Destino",
        "1. Selecciona el Cable de Fibra:",
        "2. Distancia OTDR (metros):",
        "🎯 Localizar en Mapa",
    ):
        assert texto in island
    assert "onPreview" in island and "onLocalizar" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openOtdrCajaModal: appController.openOtdrCajaModal" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<OtdrCajaModalIsland" in app_shell


def test_luz_global_torch_usa_isla_react():
    luz = _leer(LIB / "trazabilidad" / "luzGlobal.ts")
    assert "torchWin" not in luz
    assert "createElement" not in luz
    assert "openTrace" in luz and "closeTrace" in luz

    island = _leer(SRC / "islands" / "TraceInspectorIsland.tsx")
    assert "TraceInspectorIsland" in island
    assert "Z_CLASS.trace" in island or "Z_LAYER.trace" in island or "z-[560000]" in island

    css = _leer(FRONTEND / "public" / "css" / "pop-papel-dinamico.css")
    assert ".torch-win-floating" not in css


def test_pwa_banner_usa_isla_react():
    pwa = _leer(LIB / "app" / "pwa.ts")
    assert "createElement" not in pwa
    assert "pwa-offline-banner" not in pwa
    assert "z-index" not in pwa
    assert "appEvents" in pwa

    island = _leer(SRC / "islands" / "PwaOfflineBannerIsland.tsx")
    assert "Z_CLASS.offlineBanner" in island
    assert 'id="pwa-offline-banner"' in island
    assert 'window.addEventListener("online"' in island

    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<PwaOfflineBannerIsland" in app_shell

    zlayers = _leer(LIB / "ui" / "zLayers.ts")
    assert re.search(r"offlineBanner:\s*270000", zlayers)


def test_informe_usa_window_shell():
    informe = _leer(SRC / "components" / "informe" / "InformeWindow.tsx")
    assert 'from "@/components/ui/window-shell"' in informe
    assert "<WindowShell" in informe
    assert 'role="dialog"' not in informe
    assert "Z_WINDOW" not in informe and "z-[250001]" not in informe
    assert "onPointerDown={onHeaderPointerDown}" not in informe
    # La API pública se conserva para InformeModal y ModificarAtributoModal.
    assert "export const InformeWindow" in informe
    assert "compactControls?: boolean" in informe


def test_caja_manga_info_usa_modal_shell_react():
    panel = _leer(LIB / "popPapel" / "panelDerecho.ts")
    assert "dialogs.content(" not in panel
    assert "mostrarModalInformacionV7" not in panel
    assert "oz-v7-info-dialog" not in panel
    assert "dialogs.close()" in panel

    pop_papel = _leer(LIB / "popPapel" / "popPapel.ts")
    assert pop_papel.count('#shadcn-portal-root [role="dialog"]') >= 2

    dialogs_ts = _leer(LIB / "ui" / "dialogs.ts")
    assert "function openContentModal(" in dialogs_ts
    assert "content: openContentModal" in dialogs_ts
    assert "close: closeCurrent" in dialogs_ts

    confirm = _leer(UI / "confirm-dialog.tsx")
    assert "const ContentDialog" in confirm
    assert 'state?.kind === "content"' in confirm
    assert "<ModalShell" in confirm

    for rel in ("public/css/pop-diagrama.css", "public/css/pop-papel-dinamico.css"):
        css = _leer(FRONTEND / rel)
        for viejo in ("#oz-pop-otdr-dialog", "#oz-diag-otdr-dialog", "#oz-v7-info-dialog"):
            assert viejo not in css, f"{rel} conserva el override obsoleto {viejo}"


def test_switch_picker_usa_modal_shell_react():
    panel = _leer(LIB / "popPapel" / "panelDerecho.ts")
    assert "openSwitchPicker" in panel
    for viejo in (
        "data-switch-type",
        "data-switch-add",
        "data-switch-cancel",
        "pop-paper-switch-picker",
        "pop-paper-splitter-picker",
    ):
        assert viejo not in panel, f"panelDerecho.ts conserva el picker switch DOM ({viejo})"

    island = _leer(SRC / "islands" / "SwitchPickerModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<Select" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openSwitchPicker: appController.openSwitchPicker" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<SwitchPickerModalIsland" in app_shell

    css = _leer(FRONTEND / "public" / "css" / "pop-papel-dinamico.css")
    assert ".pop-paper-splitter-picker" not in css
    assert ".pop-paper-picker-actions" not in css


def test_equipo_picker_usa_modal_shell_react():
    pop_papel = _leer(LIB / "popPapel" / "popPapel.ts")
    assert "openEquipoPicker" in pop_papel
    for viejo in (
        "data-equipment-type",
        "data-equipment-add",
        "data-equipment-cancel",
        "pop-paper-equipment-picker",
    ):
        assert viejo not in pop_papel, f"popPapel.ts conserva el picker equipo DOM ({viejo})"

    island = _leer(SRC / "islands" / "EquipoPickerModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<Select" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openEquipoPicker: appController.openEquipoPicker" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<EquipoPickerModalIsland" in app_shell


def test_cable_picker_usa_modal_shell_react():
    pop_papel = _leer(LIB / "popPapel" / "popPapel.ts")
    assert "openCablePicker" in pop_papel
    for viejo in ("data-cable-id", "data-cable-add", "data-cable-cancel", "pop-paper-cable-picker"):
        assert viejo not in pop_papel, f"popPapel.ts conserva el picker cable DOM ({viejo})"

    island = _leer(SRC / "islands" / "CablePickerModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<Select" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openCablePicker: appController.openCablePicker" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<CablePickerModalIsland" in app_shell

    css = _leer(FRONTEND / "public" / "css" / "pop-papel-dinamico.css")
    assert ".pop-paper-cable-picker" not in css


def test_splitter_picker_usa_modal_shell_react():
    pop_papel = _leer(LIB / "popPapel" / "popPapel.ts")
    assert "openSplitterPicker" in pop_papel
    for viejo in ("data-splitter-type", "data-splitter-cancel", "data-splitter-add"):
        assert viejo not in pop_papel, f"popPapel.ts conserva el picker splitter DOM ({viejo})"

    island = _leer(SRC / "islands" / "SplitterPickerModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "<Select" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openSplitterPicker: appController.openSplitterPicker" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<SplitterPickerModalIsland" in app_shell


def test_conexiones_fusion_usa_modal_shell_react():
    conexiones = _leer(LIB / "popPapel" / "conexiones.ts")
    assert "openConexionFusion" in conexiones
    assert "pop-fusion-modal" not in conexiones
    assert "pop-fusion-dialog" not in conexiones
    assert "createElement(" not in conexiones or "data-cut-fusion" not in conexiones

    island = _leer(SRC / "islands" / "ConexionFusionModalIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in island
    assert "<ModalShell" in island
    assert "onCut" in island

    adapters = _leer(LIB / "legacy" / "adapters.ts")
    assert "openConexionFusion: appController.openConexionFusion" in adapters
    app_shell = _leer(SRC / "app" / "AppShell.tsx")
    assert "<ConexionFusionModalIsland" in app_shell

    css = _leer(FRONTEND / "public" / "css" / "pop-papel-dinamico.css")
    assert ".pop-fusion-dialog" not in css


def test_z_tailwind_alto_en_islas_solo_puede_decrecer():
    archivos = [
        p
        for p in SRC.rglob("*.tsx")
        if not p.relative_to(SRC).as_posix().startswith("components/ui/")
    ] + [
        p
        for p in SRC.rglob("*.ts")
        if not p.name.endswith(".test.ts")
        and p.name != "zLayers.ts"
        and not p.relative_to(SRC).as_posix().startswith("lib/ui/")
    ]
    actual = _contar(_Z_TAILWIND_ALTO, archivos)
    _verificar_trinquete(actual, MAX_Z_TAILWIND_ALTO, "clases z-[NNNNNN] a mano")
