"""Guardia: ningun JS del frontend (ni el script del HTML v25) puede tener errores de sintaxis.

Un solo error de sintaxis en ftth-pop-papel.js hacia que el navegador no cargara el
visor v25 y la app cayera a la vista antigua. Este test lo detecta antes de entregar.
"""
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

import pytest

FRONTEND = Path(__file__).resolve().parents[3] / "frontend"
NODE = shutil.which("node")

pytestmark = pytest.mark.skipif(NODE is None, reason="node no disponible")


def _check(path: Path, modulo: bool = False):
    destino = path
    if modulo and path.suffix == ".js":
        destino = Path(tempfile.mkdtemp()) / (path.stem + ".mjs")
        destino.write_bytes(path.read_bytes())
    r = subprocess.run([NODE, "--check", str(destino)], capture_output=True, text=True)
    assert r.returncode == 0, f"{path.name}: {r.stderr[:400]}"


CLASICOS = sorted(p for p in (FRONTEND / "js").rglob("*.js") if "pop" not in p.parts)
MODULOS = sorted(p for p in (FRONTEND / "js" / "pop").glob("*.js"))


@pytest.mark.parametrize("ruta", CLASICOS, ids=lambda p: p.name)
def test_js_clasico_sin_errores_de_sintaxis(ruta):
    _check(ruta)


@pytest.mark.parametrize("ruta", MODULOS, ids=lambda p: p.name)
def test_js_modulo_sin_errores_de_sintaxis(ruta):
    _check(ruta, modulo=True)


def test_script_inline_de_pop_gestor_v25():
    plantilla = FRONTEND / "pop_gestor_v25.html"
    if not plantilla.exists():
        pytest.skip("pop_gestor_v25.html retirado en favor del motor nativo v25")
    html = plantilla.read_text(encoding="utf-8")
    codigo = re.search(r"<script>([\s\S]*?)</script>", html).group(1)
    tmp = Path(tempfile.mkdtemp()) / "v25_inline.js"
    tmp.write_text(codigo, encoding="utf-8")
    r = subprocess.run([NODE, "--check", str(tmp)], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[:400]
