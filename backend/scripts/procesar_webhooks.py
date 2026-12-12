"""Procesa la cola de webhooks (cron/CLI).

Uso:
    python scripts/procesar_webhooks.py [--limite 50] [--reintentar]
"""
from __future__ import annotations

import argparse
import sys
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
    args = ap.parse_args()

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
