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
from app.database import Base, SessionLocal, engine  # noqa: E402

# Importar los modelos antes de create_all: en una BD vacía (PostgreSQL nuevo)
# las migraciones Alembic son aditivas y asumen que las tablas base ya existen.
import app.models.ftth_models  # noqa: F401,E402
import app.models.ftth_logica  # noqa: F401,E402
import app.models.auth  # noqa: F401,E402
import app.models.crm  # noqa: F401,E402
import app.models.reportes  # noqa: F401,E402
import app.models.operaciones  # noqa: F401,E402
import app.models.olt  # noqa: F401,E402
import app.models.tenant  # noqa: F401,E402
import app.models.webhooks  # noqa: F401,E402
import app.models.otdr_eventos  # noqa: F401,E402
import app.models.spatial  # noqa: F401,E402


def main() -> int:
    os.environ.setdefault("DATABASE_URL", engine.url.render_as_string(hide_password=False))
    # En instalaciones nuevas la BD puede estar vacía: crear primero el esquema
    # base actual (idempotente) y luego aplicar las migraciones aditivas.
    Base.metadata.create_all(bind=engine)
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
