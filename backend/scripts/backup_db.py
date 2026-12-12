"""Respaldo consistente de la base de datos (Fase E).

Uso:
    python scripts/backup_db.py [--db RUTA] [--out DIR] [--keep N]

- SQLite: usa la API de backup de sqlite3 (seguro con la BD abierta) y verifica
  la integridad del archivo resultante.
- PostgreSQL: usa `pg_dump` en formato custom.

Nunca escribe sobre la base de datos de origen.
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
    """DATABASE_URL efectiva (sin depender de que el proceso tenga cwd=backend)."""
    from app.database import engine  # importa la configuración ya resuelta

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
    return dt.datetime.now().strftime("%Y%m%d_%H%M%S_%f")[:-3]


def _ruta_sqlite(valor: str) -> Optional[Path]:
    """Interpreta una ruta/URL y devuelve la ruta SQLite, o None si es PostgreSQL."""
    if valor.startswith("sqlite:"):
        return _sqlite_de_url(valor)
    if "://" not in valor:
        return Path(valor).expanduser().resolve()
    return None


def backup_sqlite(origen: Path, salida: Path, keep: int = 0) -> Path:
    """Copia consistente de un archivo SQLite y devuelve la ruta del respaldo."""
    origen = Path(origen)
    if not origen.exists() or origen.stat().st_size == 0:
        raise ValueError(f"No existe o está vacío: {origen}")
    salida = Path(salida)
    salida.mkdir(parents=True, exist_ok=True)
    destino = salida / f"{origen.stem}_backup_{_marca_tiempo()}.db"
    contador = 1
    while destino.exists():
        destino = salida / f"{origen.stem}_backup_{_marca_tiempo()}_{contador}.db"
        contador += 1

    with contextlib.closing(sqlite3.connect(origen)) as src, \
            contextlib.closing(sqlite3.connect(destino)) as dst:
        src.backup(dst)
        dst.execute("PRAGMA integrity_check").fetchone()

    if not destino.exists() or destino.stat().st_size == 0:
        raise RuntimeError(f"El respaldo quedó vacío: {destino}")

    if keep and keep > 0:
        respaldos = sorted(
            salida.glob(f"{origen.stem}_backup_*.db"),
            key=lambda p: p.stat().st_mtime,
        )
        for viejo in respaldos[:-keep]:
            viejo.unlink(missing_ok=True)

    return destino


def backup_postgres(url: str, salida: Path) -> Path:
    if shutil.which("pg_dump") is None:
        raise RuntimeError(
            "pg_dump no está instalado. Instala el cliente de PostgreSQL o usa "
            "una copia de SQLite."
        )
    salida = Path(salida)
    salida.mkdir(parents=True, exist_ok=True)
    destino = salida / f"postgres_backup_{_marca_tiempo()}.dump"
    proceso = subprocess.run(
        ["pg_dump", "--format=custom", f"--file={destino}", url],
        capture_output=True,
        text=True,
    )
    if proceso.returncode != 0:
        raise RuntimeError(f"pg_dump falló: {proceso.stderr.strip()}")
    return destino


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="Respaldo consistente de la BD.")
    ap.add_argument("--db", help="Ruta SQLite o URL de PostgreSQL. Por defecto DATABASE_URL.")
    ap.add_argument("--out", default=str(RAIZ / "data" / "backups"),
                    help="Carpeta de respaldos (por defecto data/backups).")
    ap.add_argument("--keep", type=int, default=0,
                    help="Conservar solo los N respaldos más recientes (0 = todos).")
    args = ap.parse_args(argv)

    url = args.db or _url_base_datos()
    salida = Path(args.out).expanduser().resolve()

    try:
        sqlite = _ruta_sqlite(url)
        if sqlite is not None:
            destino = backup_sqlite(sqlite, salida, keep=args.keep)
        else:
            destino = backup_postgres(url, salida)
    except Exception as error:  # pragma: no cover - salida de CLI
        print(f"ERROR: {error}", file=sys.stderr)
        return 1

    tam = destino.stat().st_size / 1024
    print(f"OK respaldo: {destino} ({tam:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
