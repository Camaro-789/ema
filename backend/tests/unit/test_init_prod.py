"""init_prod.py debe funcionar sobre una base de datos totalmente vacía."""
from __future__ import annotations

import os
import sqlite3
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
BACKEND = RAIZ / "backend"


def test_init_prod_crea_esquema_y_migra_en_bd_vacia(tmp_path):
    db_path = tmp_path / "nueva.db"
    env = dict(os.environ)
    env.update({
        "DATABASE_URL": f"sqlite:///{db_path.as_posix()}",
        "AUTH_ENABLED": "1",
        "ADMIN_USERNAME": "admin",
        "ADMIN_PASSWORD": "12345678",
        "AUTH_SECRET": "test-init-prod-secret",
        "PYTHONUTF8": "1",
        "PYTHONIOENCODING": "utf-8",
    })
    res = subprocess.run(
        [sys.executable, str(BACKEND / "scripts" / "init_prod.py")],
        cwd=str(BACKEND),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    assert res.returncode == 0, (res.stdout[-1500:], res.stderr[-1500:])
    assert db_path.exists()

    con = sqlite3.connect(db_path)
    try:
        tablas = {fila[0] for fila in con.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        )}
        assert {"map_projects", "ftth_elementos", "ftth_tipos", "usuarios", "alembic_version"}.issubset(tablas)
        version = con.execute("SELECT version_num FROM alembic_version").fetchone()[0]
        assert version == "0024_orden_carpetas"
        usuarios = con.execute("SELECT username, rol FROM usuarios").fetchall()
        assert any(u[0] == "admin" for u in usuarios)
    finally:
        con.close()


def test_migrador_sqlite_postgres_soporta_huerfanos_y_eventos_otdr():
    script = (BACKEND / "scripts" / "migrar_sqlite_a_postgres.py").read_text(encoding="utf-8")
    assert "PRAGMA foreign_key_check" in script
    assert "--omitir-huerfanos" in script
    assert "app.models.otdr_eventos" in script
    assert "El origen se abre en solo lectura" in script


def test_dockerfile_copia_frontend_js_para_build_ui():
    dockerfile = (BACKEND / "Dockerfile").read_text(encoding="utf-8")
    pos_copy_js = dockerfile.find("COPY frontend/js/ /workspace/frontend/js/")
    pos_build = dockerfile.find("RUN npm run build")
    assert pos_copy_js != -1, "Dockerfile debe copiar frontend/js/ al stage ui-build"
    assert pos_build != -1 and pos_copy_js < pos_build, (
        "COPY frontend/js/ debe ir antes de RUN npm run build"
    )
    assert "COPY --from=ui-build /workspace/ui/dist /ui/dist" in dockerfile
