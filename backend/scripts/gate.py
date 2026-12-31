"""Gate único de verificación MapOLT / FiberMap.

Ejecuta build de islas, lint (con trinquete de warnings), suite pytest,
suite E2E smoke (opcional con --sin-e2e) y verificación de que la BD real
`backend/tachira_maps.db` permanece intacta.

Uso:
    python backend/scripts/gate.py
    python backend/scripts/gate.py --sin-e2e
    python backend/scripts/gate.py --solo smoke_armario_funcional.py
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
NPM = "npm.cmd" if os.name == "nt" else "npm"
# Trinquete de warnings de oxlint: 0 warnings permitidos (Fase 1 completada).
MAX_LINT_WARNINGS = 0


def _correr_paso(nombre: str, cmd: list[str], *, capturar: bool = False) -> tuple[bool, float, str]:
    print(f"\n[gate] === {nombre} ===", flush=True)
    inicio = time.monotonic()
    if capturar:
        res = subprocess.run(
            cmd,
            cwd=RAIZ,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        salida = (res.stdout or "") + (res.stderr or "")
        if salida:
            print(salida, end="" if salida.endswith("\n") else "\n", flush=True)
    else:
        res = subprocess.run(cmd, cwd=RAIZ)
        salida = ""
    dur = time.monotonic() - inicio
    ok = res.returncode == 0
    estado = "OK" if ok else f"FALLO (exit {res.returncode})"
    print(f"[gate] {nombre}: {estado} ({dur:.1f}s)", flush=True)
    return ok, dur, salida


def _verificar_lint(salida: str) -> tuple[bool, str]:
    m = re.search(r"Found\s+(\d+)\s+warnings?\s+and\s+(\d+)\s+errors?", salida)
    if not m:
        # oxlint reciente no imprime resumen cuando no hay hallazgos; con
        # `--deny-warnings` un warning ya haría fallar el comando (exit != 0),
        # así que llegar aquí con exit 0 implica 0 warnings y 0 errores.
        return True, f"0 warnings (tope {MAX_LINT_WARNINGS}), 0 errors"
    warnings = int(m.group(1))
    errors = int(m.group(2))
    if errors > 0:
        return False, f"oxlint reportó {errors} errores."
    if warnings > MAX_LINT_WARNINGS:
        return (
            False,
            f"oxlint reportó {warnings} warnings (máximo permitido: {MAX_LINT_WARNINGS}).",
        )
    return True, f"{warnings} warnings (tope {MAX_LINT_WARNINGS}), 0 errors"


def _verificar_bd_real() -> tuple[bool, float, str]:
    nombre = "BD real intacta"
    print(f"\n[gate] === {nombre} ===", flush=True)
    inicio = time.monotonic()
    res = subprocess.run(
        ["git", "status", "--porcelain", "backend/tachira_maps.db"],
        cwd=RAIZ,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    dur = time.monotonic() - inicio
    salida = (res.stdout or "").strip()
    if res.returncode != 0:
        msg = (res.stderr or "").strip() or f"git status falló (exit {res.returncode})"
        print(f"[gate] {nombre}: FALLO ({msg})", flush=True)
        return False, dur, msg
    if salida:
        print(f"[gate] {nombre}: FALLO (BD real modificada: {salida})", flush=True)
        return False, dur, salida
    print(f"[gate] {nombre}: OK ({dur:.1f}s)", flush=True)
    return True, dur, ""


def main() -> int:
    ap = argparse.ArgumentParser(description="Gate único de verificación MapOLT / FiberMap.")
    ap.add_argument(
        "--sin-e2e",
        action="store_true",
        help="Omite la suite E2E smoke (solo para ciclos rápidos locales).",
    )
    ap.add_argument(
        "--solo",
        nargs="*",
        default=None,
        help="Ejecuta solo estos scripts E2E en run_e2e_smoke.py.",
    )
    args = ap.parse_args()

    resumen: list[tuple[str, bool, float, str]] = []
    paso_inicio = time.monotonic()

    def registrar(nombre: str, ok: bool, dur: float, detalle: str = "") -> None:
        resumen.append((nombre, ok, dur, detalle))

    def imprimir_resumen() -> None:
        total = time.monotonic() - paso_inicio
        print("\n[gate] === Resumen ===")
        for nombre, ok, dur, detalle in resumen:
            marca = "OK" if ok else "FALLO"
            extra = f" — {detalle}" if detalle else ""
            print(f"  - {nombre}: {marca} ({dur:.1f}s){extra}")
        print(f"[gate] Tiempo total: {total:.1f}s")

    # 1. Build frontend
    ok, dur, _ = _correr_paso("frontend build", [NPM, "--prefix", "frontend", "run", "build"])
    registrar("frontend build", ok, dur)
    if not ok:
        imprimir_resumen()
        return 1

    # 2. Lint frontend con trinquete de warnings
    ok, dur, salida = _correr_paso("frontend lint", [NPM, "--prefix", "frontend", "run", "lint"], capturar=True)
    detalle_lint = ""
    if ok:
        ok, detalle_lint = _verificar_lint(salida)
        if not ok:
            print(f"[gate] frontend lint: FALLO — {detalle_lint}", flush=True)
    registrar("frontend lint", ok, dur, detalle_lint)
    if not ok:
        imprimir_resumen()
        return 1

    # 2b. Tests unitarios TypeScript (Node 24 nativo)
    ok, dur, _ = _correr_paso("frontend test", [NPM, "--prefix", "frontend", "run", "test"])
    registrar("frontend test", ok, dur)
    if not ok:
        imprimir_resumen()
        return 1

    # 3. Suite pytest backend + guardias arquitectura
    ok, dur, _ = _correr_paso(
        "pytest",
        [sys.executable, "-m", "pytest", "backend/tests", "-q"],
    )
    registrar("pytest", ok, dur)
    if not ok:
        imprimir_resumen()
        return 1

    # 4. E2E smoke (salvo --sin-e2e)
    if args.sin_e2e:
        registrar("e2e smoke", True, 0.0, "omitido (--sin-e2e)")
    else:
        cmd_e2e = [sys.executable, "backend/scripts/run_e2e_smoke.py"]
        if args.solo:
            cmd_e2e.extend(["--solo", *args.solo])
        ok, dur, _ = _correr_paso("e2e smoke", cmd_e2e)
        registrar("e2e smoke", ok, dur)
        if not ok:
            imprimir_resumen()
            return 1

    # 5. Comprobar que la BD real no fue modificada
    ok, dur, detalle_bd = _verificar_bd_real()
    registrar("BD real intacta", ok, dur, detalle_bd)
    imprimir_resumen()
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
