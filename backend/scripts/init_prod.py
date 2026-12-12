"""Inicialización única de producción: migraciones + admin inicial.

Se ejecuta en el entrypoint antes de los workers para evitar que cada worker
corra Alembic en paralelo.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402

from app.auth import advertencia_secreto, asegurar_admin  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402


def main() -> int:
    os.environ.setdefault("DATABASE_URL", engine.url.render_as_string(hide_password=False))
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    command.upgrade(configuracion, "head")
    print("[init] migraciones al día", flush=True)

    advertencia_secreto()
    db = SessionLocal()
    try:
        asegurar_admin(db)
    finally:
        db.close()
    print("[init] administrador verificado", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
