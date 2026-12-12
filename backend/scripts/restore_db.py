"""Restauración verificada de un respaldo (Fase E).

Uso:
    python scripts/restore_db.py --backup RUTA [--db DESTINO] [--forzar]

- SQLite: verifica la integridad del respaldo, guarda una copia de seguridad del
  destino actual y restaura.
- PostgreSQL: usa `pg_restore --clean --if-exists`.
- Nunca restaura sobre `tachira_maps.db` sin `--forzar`.
"""
from __future__ import annotations

import argparse
import contextlib
import datetime as dt
import shutil
import sqlite3
import subprocess
import sys
from pathlib import Path
from typing import Optional

RAIZ = Path(__file__).resolve().parents[2]


def _url_base_datos() -> str:
    from app.database import engine

    return engine.url.render_as_string(hide_password=False)


def _sqlite_de_url(url: str) -> Optional[Path]:
    if not url.startswith("sqlite:"):
        return None
    ruta = url.split("sqlite:///", 1)[-1] if "sqlite:///" in url else url.split("sqlite://", 1)[-1]
    p = Path(ruta)
    if not p.is_absolute():
        p = (Path.cwd() / p).resolve()
    return p


def _marca_tiempo() -> str:
    return dt.datetime.now().strftime("%Y%m%d_%H%M%S")


def _ruta_sqlite(valor: str) -> Optional[Path]:
    """Interpreta una ruta/URL y devuelve la ruta SQLite, o None si es PostgreSQL."""
    if valor.startswith("sqlite:"):
        return _sqlite_de_url(valor)
    if "://" not in valor:
        return Path(valor).expanduser().resolve()
    return None


def verificar_sqlite(ruta: Path) -> None:
    with contextlib.closing(sqlite3.connect(ruta)) as con:
        resultado = con.execute("PRAGMA integrity_check").fetchone()
    if not resultado or str(resultado[0]).lower() != "ok":
        raise ValueError(f"Integridad SQLite inválida en {ruta}: {resultado}")


def restaurar_sqlite(backup: Path, destino: Path, forzar: bool = False) -> Optional[Path]:
    """Restaura un respaldo SQLite. Devuelve la copia de seguridad del destino."""
    backup = Path(backup)
    destino = Path(destino)
    if not backup.exists() or backup.stat().st_size == 0:
        raise ValueError(f"Respaldo inexistente o vacío: {backup}")
    verificar_sqlite(backup)

    if destino.name == "tachira_maps.db" and not forzar:
        raise PermissionError(
            "Negativo: `tachira_maps.db` es la base real. Usa --forzar solo con "
            "orden explícita y un respaldo reciente."
        )

    seguridad: Optional[Path] = None
    if destino.exists() and destino.stat().st_size > 0:
        marca = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
        seguridad = destino.with_name(f"{destino.stem}.pre-restore_{marca}{destino.suffix}")
        with contextlib.closing(sqlite3.connect(destino)) as src, \
                contextlib.closing(sqlite3.connect(seguridad)) as dst:
            src.backup(dst)

    destino.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(backup, destino)
    verificar_sqlite(destino)
    return seguridad


def restaurar_postgres(backup: Path, url: str) -> None:
    if shutil.which("pg_restore") is None:
        raise RuntimeError("pg_restore no está instalado.")
    proceso = subprocess.run(
        ["pg_restore", "--clean", "--if-exists", f"--dbname={url}", str(backup)],
        capture_output=True,
        text=True,
    )
    if proceso.returncode != 0:
        raise RuntimeError(f"pg_restore falló: {proceso.stderr.strip()}")


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Restaura un respaldo verificado.")
    ap.add_argument("--backup", required=True, help="Archivo de respaldo.")
    ap.add_argument("--db", help="Destino SQLite o URL PostgreSQL. Por defecto DATABASE_URL.")
    ap.add_argument("--forzar", action="store_true",
                    help="Permite restaurar sobre tachira_maps.db (base real).")
    args = ap.parse_args(argv)

    backup = Path(args.backup).expanduser().resolve()
    url = args.db or _url_base_datos()

    try:
        sqlite = _ruta_sqlite(url)
        if sqlite is not None:
            seguridad = restaurar_sqlite(backup, sqlite, forzar=args.forzar)
            print(f"OK restauración SQLite: {sqlite}")
            if seguridad:
                print(f"Copia previa del destino: {seguridad}")
        else:
            restaurar_postgres(backup, url)
            print(f"OK restauración PostgreSQL: {url.split('@')[-1]}")
    except Exception as error:  # pragma: no cover - salida de CLI
        print(f"ERROR: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
