"""Motores de estilo compartidos para emergentes (PanelShell/ModalShell/WindowShell)."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
UI = RAIZ / "ui" / "src"


def _leer(relativo: str) -> str:
    return (UI / relativo).read_text(encoding="utf-8")


def test_shells_compartidos_existen_y_se_usan():
    shell_header = _leer("components/ui/shell-header.tsx")
    panel_shell = _leer("components/ui/panel-shell.tsx")
    modal_shell = _leer("components/ui/modal-shell.tsx")
    window_shell = _leer("components/ui/window-shell.tsx")

    assert "export const ShellHeader" in shell_header
    assert "window-shell-header" in shell_header

    assert "export const PanelShell" in panel_shell
    assert "ShellHeader" in panel_shell
    assert 'data-shell="panel"' in panel_shell

    assert "export const ModalShell" in modal_shell
    assert "ShellHeader" in modal_shell
    assert "showCloseButton={false}" in modal_shell
    assert "DialogTitle" in modal_shell

    assert "ShellHeader" in window_shell
    assert "window-shell-header" in window_shell or "ShellHeader" in window_shell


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
