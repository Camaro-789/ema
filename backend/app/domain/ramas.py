"""Familias (ramas) canónicas de categorías FTTH.

Una rama agrupa alias que representan el mismo tipo de activo y, por tanto,
pueden compartir plantillas al cambiar el tipo de un elemento. El backend es la
autoridad: el frontend consulta las plantillas de la rama y el PUT valida aquí.
"""
from __future__ import annotations

from typing import FrozenSet

RAMAS: dict[str, frozenset[str]] = {
    "postes": frozenset({"poste", "postes", "post", "pole", "poles"}),
    "cajas": frozenset({"cajanap", "caja", "cajas", "nap", "caja-nap", "caja_nap", "cto"}),
    "mangas": frozenset({"manga", "mangas"}),
    "armarios": frozenset({"armario", "armarios", "pop"}),
    "cables": frozenset({"cables", "cable", "fibra", "fibras"}),
    "ductos": frozenset({"ducto", "ductos"}),
}

_ALIAS_A_RAMA: dict[str, str] = {
    alias: rama for rama, alias_set in RAMAS.items() for alias in alias_set
}


def normalizar_categoria(categoria: object) -> str:
    return str(categoria or "").strip().lower()


def rama_categoria(categoria: object) -> str:
    """Devuelve la rama canónica de una categoría (o la propia categoría si es nueva)."""
    norm = normalizar_categoria(categoria)
    return _ALIAS_A_RAMA.get(norm, norm)


def misma_rama(categoria_a: object, categoria_b: object) -> bool:
    a = normalizar_categoria(categoria_a)
    b = normalizar_categoria(categoria_b)
    if not a or not b:
        return False
    return rama_categoria(a) == rama_categoria(b)


def categorias_de_rama(categoria: object) -> FrozenSet[str]:
    """Todas las categorías/alias que comparten la rama de ``categoria``."""
    rama = rama_categoria(categoria)
    if rama in RAMAS:
        return RAMAS[rama]
    norm = normalizar_categoria(categoria)
    return frozenset({norm}) if norm else frozenset()
