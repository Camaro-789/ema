"""Copia una base SQLite a PostgreSQL preservando ids y relaciones.

Uso recomendado:
  1) Crear la BD PostgreSQL con PostGIS y ejecutar `python scripts/init_prod.py`
     (crea el esquema y aplica migraciones).
  2) Ejecutar este script con la URL destino.

    python scripts/migrar_sqlite_a_postgres.py \
      --origen ../backend/tachira_maps.db \
      --destino postgresql+psycopg2://fibermap:clave@localhost:5433/fibermap

El origen se abre en solo lectura. No borra nada del origen.

Si el SQLite de origen tiene filas huérfanas por FK (SQLite no las fuerza),
el script se detiene por defecto para no romper FKs en PostgreSQL; con
`--omitir-huerfanos` las excluye avisando el conteo por tabla.
"""
from __future__ import annotations

import argparse
import datetime as dt
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from sqlalchemy import create_engine, literal_column, select, text  # noqa: E402

import app.models.auth  # noqa: F401,E402
import app.models.crm  # noqa: F401,E402
import app.models.ftth_logica  # noqa: F401,E402
import app.models.ftth_models  # noqa: F401,E402
import app.models.olt  # noqa: F401,E402
import app.models.operaciones  # noqa: F401,E402
import app.models.otdr_eventos  # noqa: F401,E402
import app.models.reportes  # noqa: F401,E402
import app.models.spatial  # noqa: F401,E402
import app.models.tenant  # noqa: F401,E402
import app.models.webhooks  # noqa: F401,E402
from app.database import Base  # noqa: E402

LOTE = 500


def _normalizar(valor):
    if isinstance(valor, str):
        # SQLite puede devolver fechas como texto.
        for formato in ("%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M:%S"):
            try:
                return dt.datetime.strptime(valor, formato)
            except ValueError:
                pass
    return valor


def _huerfanos_fk(s) -> dict[str, set[int]]:
    """Filas SQLite cuya FK apunta a un padre inexistente (SQLite no las fuerza)."""
    salida: dict[str, set[int]] = {}
    try:
        filas = s.execute(text("PRAGMA foreign_key_check")).fetchall()
    except Exception:
        return salida
    for fila in filas:
        tabla = str(fila[0])
        try:
            rowid = int(fila[1])
        except (TypeError, ValueError):
            continue
        salida.setdefault(tabla, set()).add(rowid)
    return salida


def migrar(origen: str, destino: str, vaciar: bool, dry_run: bool,
           omitir_huerfanos: bool = False) -> int:
    if not origen.startswith("sqlite:"):
        origen = f"sqlite:///{Path(origen).resolve().as_posix()}"
    src = create_engine(origen)
    dst = create_engine(destino)

    tablas = [t for t in Base.metadata.sorted_tables if t.name != "alembic_version"]
    total = 0

    with src.connect() as s, dst.begin() as d:
        existentes = set(d.execute(text(
            "SELECT table_name FROM information_schema.tables WHERE table_schema='public'"
        )).scalars())
        faltan = [t.name for t in tablas if t.name not in existentes]
        if faltan:
            raise SystemExit(
                "Faltan tablas en destino; ejecuta primero scripts/init_prod.py. "
                f"Faltan: {', '.join(faltan[:8])}"
            )

        huerfanos = _huerfanos_fk(s) if not dry_run else {}
        if huerfanos:
            resumen = ", ".join(f"{t}: {len(ids)}" for t, ids in sorted(huerfanos.items()))
            print(f"[aviso] filas huérfanas por FK en origen: {sum(len(v) for v in huerfanos.values())} ({resumen})")
            if not omitir_huerfanos:
                raise SystemExit(
                    "La migración se detuvo para no romper FKs en PostgreSQL. "
                    "Revisa esas filas o repite con --omitir-huerfanos para excluirlas."
                )

        if vaciar and not dry_run:
            for tabla in reversed(tablas):
                d.execute(tabla.delete())

        for tabla in tablas:
            omitir_ids = huerfanos.get(tabla.name, set())
            if omitir_ids:
                stmt = select(tabla, literal_column("rowid").label("_rowid_fuente"))
                filas = s.execute(stmt).mappings().all()
                filas = [f for f in filas if int(f["_rowid_fuente"]) not in omitir_ids]
            else:
                filas = s.execute(select(tabla)).mappings().all()
            if not filas:
                print(f"  {tabla.name:32} 0")
                continue
            columnas_destino = set(d.execute(text(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_schema='public' AND table_name=:t"
            ), {"t": tabla.name}).scalars())
            datos = [
                {k: _normalizar(v) for k, v in fila.items()
                 if k in columnas_destino and k != "_rowid_fuente"}
                for fila in filas
            ]
            print(f"  {tabla.name:32} {len(datos)}")
            total += len(datos)
            if dry_run:
                continue
            for inicio in range(0, len(datos), LOTE):
                d.execute(tabla.insert(), datos[inicio:inicio + LOTE])

        if not dry_run:
            for tabla in tablas:
                if "id" not in tabla.c:
                    continue
                d.execute(text(
                    f"SELECT setval(pg_get_serial_sequence('{tabla.name}','id'), "
                    f"COALESCE((SELECT MAX(id) FROM {tabla.name}), 1), true)"
                ))

    print(f"\n{'Simulación' if dry_run else 'OK'}: {total} filas copiadas.")
    if huerfanos:
        print(f"Filas huérfanas omitidas: {sum(len(v) for v in huerfanos.values())}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Migra SQLite → PostgreSQL.")
    ap.add_argument("--origen", required=True, help="Ruta del .db SQLite.")
    ap.add_argument("--destino", required=True, help="URL PostgreSQL destino.")
    ap.add_argument("--vaciar", action="store_true", help="Vacía las tablas destino antes de copiar.")
    ap.add_argument("--dry-run", action="store_true", help="Solo cuenta filas.")
    ap.add_argument("--omitir-huerfanos", action="store_true",
                    help="Omite filas huérfanas por FK en SQLite en lugar de detenerse.")
    args = ap.parse_args()
    return migrar(args.origen, args.destino, args.vaciar, args.dry_run,
                  omitir_huerfanos=args.omitir_huerfanos)


if __name__ == "__main__":
    raise SystemExit(main())
