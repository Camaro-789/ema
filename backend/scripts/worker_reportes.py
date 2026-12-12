"""Worker dedicado del programador de reportes.

La API arranca con `REPORTES_SCHEDULER_ENABLED=0`; este proceso es el único que
ejecuta `bucle_reportes` para no duplicar envíos con varios workers.
"""
from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.api.reportes import bucle_reportes  # noqa: E402


def main() -> int:
    intervalo = int((os.getenv("REPORTES_INTERVALO") or "60").strip() or 60)
    print(f"[reportes] worker iniciado (intervalo={intervalo}s)", flush=True)
    try:
        asyncio.run(bucle_reportes(intervalo))
    except KeyboardInterrupt:
        print("[reportes] worker detenido", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
