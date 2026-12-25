"""Orquestador reproducible de E2E smoke (local y CI).

Crea una base SQLite temporal a partir de la base sintética, arranca Uvicorn en
un puerto libre, ejecuta los scripts E2E en un orden seguro y limpia todo al
terminar. Nunca toca `backend/tachira_maps.db`.

Uso:
    python backend/scripts/run_e2e_smoke.py
    python backend/scripts/run_e2e_smoke.py --solo verificar_sidebar.py
"""
from __future__ import annotations

import argparse
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
BACKEND = RAIZ / "backend"
BASE_SINTETICA = BACKEND / "tests" / "tachira_maps_test.db"
E2E_DIR = BACKEND / "tests" / "e2e" / "herramientas"

# Orden importante: los primeros scripts esperan datos base sin modificar.
SUITE = [
    ("verificar_motor_estilo_completo.py", []),
    ("verificar_sidebar.py", []),
    ("verificar_mapa_tipos_trazado.py", []),
    ("verificar_otdr_diagrama.py", []),
    ("smoke_armario_funcional.py", ["--armario", "3"]),
    ("verificar_armario_props.py", ["--armario", "3"]),
    ("verificar_estados_ozmap.py", []),
    ("verificar_panel_capas.py", []),
    ("verificar_rail_izquierda.py", []),
    ("verificar_popups_herramientas.py", []),
    ("verificar_anclaje_caja_cable.py", []),
    ("verificar_topbar_busqueda_capas.py", []),
    ("verificar_olt_faseD.py", []),
    ("verificar_operaciones_faseC.py", []),
    ("smoke_armario_ui.py", []),
    ("verificar_odf_bandejas.py", ["--armario", "3"]),
    ("smoke_funcional_motores.py", []),
    ("smoke_motores.py", []),
    ("verificar_presets_olt_odf.py", []),
    ("check_caja_panel.py", []),
    ("check_modales_papel.py", []),
    ("smoke_armario_linterna.py", ["--armario", "3"]),
]


def _puerto_libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _esperar_ready(url: str, process: subprocess.Popen, timeout: float = 90.0) -> None:
    limite = time.time() + timeout
    while time.time() < limite:
        if process.poll() is not None:
            raise RuntimeError("Uvicorn terminó antes de estar listo.")
        try:
            with urllib.request.urlopen(f"{url}api/ready", timeout=2) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.5)
    raise RuntimeError("Timeout esperando /api/ready del servidor E2E.")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--solo", nargs="*", default=None,
                    help="Ejecuta solo estos nombres de script (sin ruta).")
    ap.add_argument("--mantener-db", action="store_true",
                    help="No borrar la base temporal al terminar (depuración).")
    args = ap.parse_args()

    if not BASE_SINTETICA.exists():
        print(f"Falta la base sintética: {BASE_SINTETICA}", file=sys.stderr)
        return 2
    suite = SUITE
    if args.solo:
        pedidos = set(args.solo)
        suite = [item for item in SUITE if item[0] in pedidos]
        if not suite:
            print(f"Ningún script coincide con: {args.solo}", file=sys.stderr)
            return 2

    tmpdir = Path(tempfile.mkdtemp(prefix="mapolt_e2e_"))
    db_path = tmpdir / "e2e_smoke.db"
    log_path = tmpdir / "server.log"
    out_dir = tmpdir / "capturas"
    out_dir.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(BASE_SINTETICA, db_path)

    puerto = _puerto_libre()
    url = f"http://127.0.0.1:{puerto}/"
    env = dict(os.environ)
    env.update({
        "DATABASE_URL": f"sqlite:///{db_path.resolve().as_posix()}",
        "AUTH_ENABLED": "1",
        "AUTH_SECRET": "e2e-smoke-secret",
        "ADMIN_USERNAME": "admin",
        "ADMIN_PASSWORD": "12345678",
        "AUDITORIA_ENABLED": "1",
        "PYTHONIOENCODING": "utf-8",
    })

    servidor = None
    log_file = open(log_path, "w", encoding="utf-8", errors="replace")
    try:
        print(f"[e2e] DB temporal: {db_path}")
        print(f"[e2e] Arrancando servidor en {url}")
        servidor = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "app.main:app",
             "--host", "127.0.0.1", "--port", str(puerto)],
            cwd=str(BACKEND), env=env, stdout=log_file, stderr=subprocess.STDOUT,
        )
        _esperar_ready(url, servidor)

        fallos = []
        for script_name, extra in suite:
            script = E2E_DIR / script_name
            if not script.exists():
                fallos.append((script_name, [f"No existe {script}"]))
                continue
            print(f"[e2e] ▶ {script_name}", flush=True)
            inicio = time.time()
            res = subprocess.run(
                [sys.executable, str(script), "--url", url,
                 "--out", str(out_dir / script.stem), *extra],
                cwd=str(RAIZ), env=env,
            )
            duracion = time.time() - inicio
            if res.returncode == 0:
                print(f"[e2e] ✔ {script_name} ({duracion:.1f}s)", flush=True)
            else:
                print(f"[e2e] ✘ {script_name} exit={res.returncode} ({duracion:.1f}s)",
                      flush=True)
                fallos.append((script_name, [f"exit={res.returncode}"]))

        if fallos:
            print("\n[e2e] FALLOS:")
            for nombre, detalle in fallos:
                print(f" - {nombre}: {', '.join(detalle)}")
            try:
                log_file.flush()
                tail = log_path.read_text(encoding="utf-8", errors="replace").splitlines()[-25:]
                print("\n[e2e] Últimas líneas del servidor:")
                print("\n".join(tail))
            except Exception:
                pass
            return 1
        print(f"\n[e2e] OK: {len(suite)} scripts E2E en verde.")
        return 0
    finally:
        if servidor is not None and servidor.poll() is None:
            servidor.terminate()
            try:
                servidor.wait(timeout=8)
            except Exception:
                servidor.kill()
        log_file.close()
        if not args.mantener_db:
            shutil.rmtree(tmpdir, ignore_errors=True)
        else:
            print(f"[e2e] Conservado para depuración: {tmpdir}")


if __name__ == "__main__":
    raise SystemExit(main())
