"""Estándar de iconos y cursores contextuales: registro único y trinquetes."""
from __future__ import annotations

import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
FRONTEND = RAIZ / "frontend"
SRC = FRONTEND / "src"
LIB_UI = SRC / "lib" / "ui"
COMPONENTS_UI = SRC / "components" / "ui"
PUBLIC_CURSORS = FRONTEND / "public" / "cursors"
PUBLIC_CSS = FRONTEND / "public" / "css"

# Trinquete de <svg> sueltos fuera del registro (`components/ui/ftth-icons.tsx`).
# Solo puede decrecer hacia 0.
MAX_SVG_SUELTO: dict[str, int] = {}

# Trinquete de `cursor: url(...)` o cursores SVG inline fuera de `lib/ui/cursors.ts`.
# Solo puede decrecer hacia 0.
MAX_CURSOR_URL_DIRECTO: dict[str, int] = {}

# Trinquete de iconos Font Awesome (`fa-*`) pendientes de migrar a `lib/ui/icons.ts`.
# Solo puede decrecer hacia 0.
MAX_FONT_AWESOME: dict[str, int] = {}

_SVG_TAG = re.compile(r"<\s*svg\b", re.IGNORECASE)
_CURSOR_URL = re.compile(
    r"cursor\s*[:=][^;\n]*\burl\s*\(",
    re.IGNORECASE,
)
_FA_ICON = re.compile(r"\bfa-[a-z0-9-]+")


def _leer(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="ignore")


def _sin_comentarios_lineas(texto: str) -> list[str]:
    return [
        linea
        for linea in texto.splitlines()
        if not linea.strip().startswith(("//", "*", "/*"))
    ]


def _verificar_trinquete(actual: dict[str, int], maximos: dict[str, int], etiqueta: str) -> None:
    for rel, n in sorted(actual.items()):
        assert rel in maximos, f"{rel} introduce {etiqueta} nuevo ({n}); usa el registro estándar"
        assert n <= maximos[rel], (
            f"{rel} aumentó {etiqueta} ({maximos[rel]} -> {n}); solo puede decrecer"
        )


def test_registro_iconos_existe_y_expone_contrato():
    icons_ts = _leer(LIB_UI / "icons.ts")
    specs_ts = _leer(LIB_UI / "ftthIconSpecs.ts")
    ftth_tsx = _leer(COMPONENTS_UI / "ftth-icons.tsx")

    for simbolo in (
        "IconSave",
        "IconDelete",
        "IconCable",
        "IconSplitter",
        "IconOlt",
        "IconOtdr",
        "IconEmpalme",
        "ICON_SIZES",
        "createUiIcon",
    ):
        assert simbolo in icons_ts, f"lib/ui/icons.ts debe exportar {simbolo}"

    assert "from 'lucide-react'" in icons_ts or 'from "lucide-react"' in icons_ts
    assert "from '@/components/ui/ftth-icons'" in icons_ts
    assert 'stroke="currentColor"' in ftth_tsx
    assert "FTTH_ICON_SPECS" in ftth_tsx and "FTTH_ICON_SPECS" in specs_ts
    assert "sm: 16" in specs_ts and "md: 20" in specs_ts and "lg: 24" in specs_ts


def test_registro_cursores_y_activos_svg_son_validos():
    cursors_ts = _leer(LIB_UI / "cursors.ts")
    for simbolo in (
        "CursorConectar",
        "CursorEmpalmar",
        "CursorDividir",
        "CursorMover",
        "CursorSangrar",
        "CursorSeleccionar",
        "CursorProhibido",
        "getCursor",
        "applyCursor",
    ):
        assert simbolo in cursors_ts, f"lib/ui/cursors.ts debe exportar {simbolo}"

    archivos_ref = re.findall(r"['\"]([a-z0-9-]+\.svg)['\"]", cursors_ts)
    assert len(archivos_ref) >= 7, "lib/ui/cursors.ts debe registrar al menos los 7 cursores estándar"
    for nombre in archivos_ref:
        svg_path = PUBLIC_CURSORS / nombre
        assert svg_path.exists(), f"Falta activo de cursor en public/cursors/: {nombre}"
        contenido = _leer(svg_path)
        assert 'width="24"' in contenido and 'height="24"' in contenido, (
            f"{nombre} debe declarar dimensiones explícitas 24x24"
        )
        assert 'viewBox="0 0 24 24"' in contenido, f"{nombre} debe declarar viewBox 0 0 24 24"


def test_svg_sueltos_fuera_del_registro_solo_pueden_decrecer():
    actual: dict[str, int] = {}
    for path in sorted([*SRC.rglob("*.ts"), *SRC.rglob("*.tsx")]):
        rel = path.relative_to(SRC).as_posix()
        if rel == "components/ui/ftth-icons.tsx" or rel.endswith(".test.ts"):
            continue
        texto = "\n".join(_sin_comentarios_lineas(_leer(path)))
        n = len(_SVG_TAG.findall(texto))
        if n:
            actual[rel] = n
    _verificar_trinquete(actual, MAX_SVG_SUELTO, "<svg> suelto fuera de lib/ui/icons.ts")


def test_cursor_url_directo_fuera_de_cursors_solo_puede_decrecer():
    objetivos = [
        *SRC.rglob("*.ts"),
        *SRC.rglob("*.tsx"),
        *SRC.rglob("*.css"),
        *PUBLIC_CSS.glob("*.css"),
        FRONTEND / "index.html",
    ]
    actual: dict[str, int] = {}
    for path in sorted(objetivos):
        rel = path.relative_to(FRONTEND).as_posix()
        if rel == "src/lib/ui/cursors.ts" or rel.endswith(".test.ts"):
            continue
        n = sum(
            1
            for linea in _sin_comentarios_lineas(_leer(path))
            if _CURSOR_URL.search(linea)
        )
        if n:
            actual[rel] = n
    _verificar_trinquete(actual, MAX_CURSOR_URL_DIRECTO, "cursor:url directo fuera de cursors.ts")


def test_font_awesome_solo_puede_decrecer():
    objetivos = [*SRC.rglob("*.ts"), *SRC.rglob("*.tsx"), FRONTEND / "index.html"]
    actual: dict[str, int] = {}
    for path in sorted(objetivos):
        rel = path.relative_to(FRONTEND).as_posix()
        if rel.endswith(".test.ts"):
            continue
        n = sum(len(_FA_ICON.findall(linea)) for linea in _sin_comentarios_lineas(_leer(path)))
        if n:
            actual[rel] = n
    _verificar_trinquete(actual, MAX_FONT_AWESOME, "icono Font Awesome (fa-*)")


def test_lucide_react_solo_se_importa_en_el_registro():
    infractores: list[str] = []
    for path in sorted([*SRC.rglob("*.ts"), *SRC.rglob("*.tsx")]):
        rel = path.relative_to(SRC).as_posix()
        if rel == "lib/ui/icons.ts" or rel.endswith(".test.ts"):
            continue
        if "lucide-react" in _leer(path):
            infractores.append(rel)
    assert not infractores, (
        f"Importa iconos desde @/lib/ui/icons en lugar de lucide-react directo: {infractores}"
    )


def test_diagramas_usan_cursores_contextuales_del_registro():
    for rel in (
        "lib/diagrama/diagrama.ts",
        "lib/diagrama/fusiones.ts",
        "lib/popPapel/popPapel.ts",
        "lib/popPapel/popPapelEvents.ts",
        "lib/popPapel/conexiones.ts",
        "lib/pop/engine/initEngine.ts",
        "lib/pop/engine/engineInteractions.ts",
        "lib/pop/engine/dynView.ts",
        "lib/pop/engine/torchTrace.ts",
    ):
        texto = _leer(SRC / rel)
        assert "@/lib/ui/cursors" in texto, f"{rel} debe consumir cursores desde @/lib/ui/cursors"
