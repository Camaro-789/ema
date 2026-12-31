"""Motores de estilo compartidos para emergentes (PanelShell/ModalShell/WindowShell)."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
UI = RAIZ / "frontend" / "src"


def _leer(relativo: str) -> str:
    return (UI / relativo).read_text(encoding="utf-8")


def test_shells_compartidos_existen_y_se_usan():
    shell_header = _leer("components/ui/shell-header.tsx")
    panel_shell = _leer("components/ui/panel-shell.tsx")
    modal_shell = _leer("components/ui/modal-shell.tsx")
    window_shell = _leer("components/ui/window-shell.tsx")

    assert "export const ShellHeader" in shell_header
    assert "window-shell-header" in shell_header
    assert "compact?: boolean" in shell_header

    assert "export const PanelShell" in panel_shell
    assert "ShellHeader" in panel_shell
    assert 'data-shell="panel"' in panel_shell
    assert "useShellLayer(" in panel_shell
    shell_stack = _leer("lib/ui/shellStack.ts")
    assert "data-radix-popper-content-wrapper" in shell_stack

    popup_shell = _leer("components/ui/popup-shell.tsx")
    assert "export const PopupShell" in popup_shell
    assert 'data-shell="popup"' in popup_shell
    assert "bottom-center" in popup_shell

    assert "export const ModalShell" in modal_shell
    assert "ShellHeader" in modal_shell
    assert "showCloseButton={false}" in modal_shell
    assert "DialogTitle" in modal_shell

    assert "ShellHeader" in window_shell
    assert "iconVariant" in window_shell
    assert "zIndexClassName" in window_shell


def test_propiedades_fibra_usa_panel_shell_y_controles_shadcn():
    fibra = _leer("islands/FiberInspectorIsland.tsx")
    assert 'from "@/components/ui/panel-shell"' in fibra
    assert "<PanelShell" in fibra
    assert "<Select" in fibra
    assert "<Checkbox" in fibra
    assert "<Textarea" in fibra
    assert "fixed top-0 right-0 bottom-0" not in fibra
    assert "<select" not in fibra


def test_type_picker_usa_modal_shell():
    picker = _leer("islands/TypePickerIsland.tsx")
    assert 'from "@/components/ui/modal-shell"' in picker
    assert "<ModalShell" in picker
    assert "fixed inset-0 bg-slate-950/60" not in picker


def test_dialog_content_permite_cierre_externo():
    dialog = _leer("components/ui/dialog.tsx")
    assert "showCloseButton?: boolean" in dialog
    assert "showCloseButton = true" in dialog


def test_emergentes_usan_shells_compartidos():
    armario = _leer("islands/ArmarioPropsIsland.tsx")
    assert 'from "@/components/ui/window-shell"' in armario
    assert "<WindowShell" in armario
    assert "<select" not in armario
    assert "resize: \"both\"" not in armario

    splitter = _leer("islands/SplitterInspectorIsland.tsx")
    assert 'from "@/components/ui/window-shell"' in splitter
    assert 'from "@/components/ui/modal-shell"' in splitter
    assert "<WindowShell" in splitter
    assert "<ModalShell" in splitter
    assert "<select" not in splitter
    assert "handlePointerDown" not in splitter

    extremos = _leer("islands/CableExtremosModalIsland.tsx")
    assert "<ModalShell" in extremos
    assert "fixed inset-0 bg-slate-950/60" not in extremos

    trace = _leer("islands/TraceInspectorIsland.tsx")
    assert "ShellHeader" in trace
    assert "<CardHeader" not in trace

    menu = _leer("islands/MapContextMenuIsland.tsx")
    assert "<PopupShell" in menu

    dialogs = _leer("islands/PopDialogsIsland.tsx")
    assert "<ModalShell" in dialogs
    assert "<PopupShell" in dialogs
    assert "<DialogContent" not in dialogs

    proyecto = _leer("islands/ProjectManagerIsland.tsx")
    assert "<ModalShell" in proyecto
    assert "<select" not in proyecto

    auth = _leer("islands/AuthUserIsland.tsx")
    assert "<ModalShell" in auth
    assert "<DialogContent" not in auth

    popup = _leer("islands/MapPropertiesPopupIsland.tsx")
    assert "<PopupShell" in popup
    assert "showPropertiesModalById" in popup
    assert "abrirDiagramaGlobal" in popup

    cable_poste = _leer("islands/CablePosteMenuIsland.tsx")
    assert "<PopupShell" in cable_poste
    assert "onAnclar" in cable_poste and "onPaso" in cable_poste

    otdr = _leer("islands/OtdrModalIsland.tsx")
    assert "<ModalShell" in otdr
    assert "calcularEventoOTDR" in otdr and "localizarEventoOTDR" in otdr
    otdr_result = _leer("islands/OtdrResultPopupIsland.tsx")
    assert 'data-shell="otdr-window"' in otdr_result
    assert "z-[560000]" in otdr_result
    assert "limpiarEventoOTDR" in otdr_result
    assert "Desactivar OTDR" in otdr_result
    assert "Exportar KML" in otdr_result
    assert "Registrar falla" in otdr_result
    assert "/api/otdr/eventos" in otdr_result
    assert "Exportar GeoJSON" in otdr_result

    mapa_src = (RAIZ / "frontend" / "src" / "lib" / "map" / "mapa.ts").read_text(encoding="utf-8")
    assert not (RAIZ / "frontend" / "js" / "mapa" / "ftth-mapa.js").exists()
    otdr_src = (RAIZ / "frontend" / "src" / "lib" / "map" / "otdr.ts").read_text(encoding="utf-8")
    assert "FTTHOtdrMapa.crear({" in mapa_src
    assert "ftth-otdr-pulse-layer" in otdr_src
    assert "_iniciarPulsoOtdr" in otdr_src and "_detenerPulsoOtdr" in otdr_src
    assert "requestAnimationFrame" in otdr_src
    assert "triggerRepaint" in otdr_src
    assert "circle-stroke-opacity" in otdr_src
    assert "latido" in otdr_src
    assert "referencia: res.referencia" in otdr_src
    assert "proyectoId:" in otdr_src


def test_ftth_mapa_delega_emergentes_al_motor_react():
    mapa = (RAIZ / "frontend" / "src" / "lib" / "map" / "mapa.ts").read_text(encoding="utf-8")
    otdr = (RAIZ / "frontend" / "src" / "lib" / "map" / "otdr.ts").read_text(encoding="utf-8")
    seleccion = (RAIZ / "frontend" / "src" / "lib" / "map" / "seleccion.ts").read_text(encoding="utf-8")
    assert "openMapPropertiesPopup" in seleccion
    assert "openMapContextMenu" in seleccion
    assert "openCablePosteMenu" in mapa
    assert "openElementProperties" in mapa
    assert not (RAIZ / "frontend" / "js" / "mapa" / "ftth-propiedades.js").exists()
    assert not (RAIZ / "frontend" / "js" / "diagrama" / "ftth-hilos.js").exists()
    assert "openOtdrModal" in mapa or "openOtdrModal" in otdr
    assert "openOtdrResult" in mapa or "openOtdrResult" in otdr
    assert "ejecutarAccionContextMenu" in mapa and "ejecutarAccionContextMenu" in seleccion

    # Los emergentes migrados ya no construyen DOM con innerHTML en el mapa.
    assert "ftth-cable-poste-menu" not in mapa
    assert "ftth-ctx-menu" not in mapa
    assert "posteMenu.innerHTML" not in mapa
    assert "_ctxMenu.innerHTML" not in mapa
    assert "div.innerHTML = `" not in mapa
    assert "setHTML(`" not in mapa
    assert "showPropertiesModalById,\n    ejecutarAccionContextMenu," in mapa
