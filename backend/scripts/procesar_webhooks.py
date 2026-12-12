"""Procesa la cola de webhooks (cron/CLI).

Uso:
    python scripts/procesar_webhooks.py [--limite 50] [--reintentar]
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))

from app.database import SessionLocal  # noqa: E402
from app.domain.webhooks import procesar_pendientes, reintentar_errores  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser(description="Envía webhooks pendientes.")
    ap.add_argument("--limite", type=int, default=50)
    ap.add_argument("--reintentar", action="store_true",
                    help="Vuelve a 'pendiente' las entregas con error antes de enviar.")
    ap.add_argument("--loop", action="store_true", help="Ejecuta continuamente.")
    ap.add_argument("--intervalo", type=int, default=60, help="Segundos entre ciclos en --loop.")
    args = ap.parse_args()

    if args.loop:
        print(f"[webhooks] worker iniciado (intervalo={args.intervalo}s)", flush=True)
        try:
            while True:
                db = SessionLocal()
                try:
                    if args.reintentar:
                        reintentar_errores(db)
                    resumen = procesar_pendientes(db, limite=args.limite)
                    if resumen["procesados"]:
                        print(f"[webhooks] {resumen}", flush=True)
                except Exception as error:  # pragma: no cover - worker
                    print(f"[webhooks] error: {error}", flush=True)
                finally:
                    db.close()
                time.sleep(max(5, args.intervalo))
        except KeyboardInterrupt:
            print("[webhooks] worker detenido", flush=True)
        return 0

    db = SessionLocal()
    try:
        if args.reintentar:
            n = reintentar_errores(db)
            print(f"Reintentos reencolados: {n}")
        resumen = procesar_pendientes(db, limite=args.limite)
        print(
            "OK webhooks: procesados={procesados} enviados={enviados} "
            "errores={errores} cancelados={cancelados}".format(**resumen)
        )
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
