"""Respaldos y restauración SQLite verificables (Fase E)."""
import sqlite3

import pytest

from scripts.backup_db import backup_sqlite
from scripts.restore_db import restaurar_sqlite


def _crear_bd(ruta, valor="uno"):
    with sqlite3.connect(ruta) as con:
        con.execute("CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, v TEXT)")
        con.execute("INSERT INTO t(v) VALUES (?)", (valor,))
        con.commit()


def _contar(ruta):
    with sqlite3.connect(ruta) as con:
        return con.execute("SELECT COUNT(*) FROM t").fetchone()[0]


def test_backup_y_restauracion_sqlite(tmp_path):
    origen = tmp_path / "origen.db"
    _crear_bd(origen)
    salida = tmp_path / "backups"

    copia = backup_sqlite(origen, salida)
    assert copia.exists()
    assert _contar(copia) == 1

    destino = tmp_path / "destino.db"
    restaurar_sqlite(copia, destino)
    assert _contar(destino) == 1

    # Restaurar sobre un destino existente deja una copia previa.
    with sqlite3.connect(destino) as con:
        con.execute("DELETE FROM t")
        con.commit()
    seguridad = restaurar_sqlite(copia, destino)
    assert seguridad is not None and seguridad.exists()
    assert _contar(destino) == 1


def test_retencion_de_respaldos(tmp_path):
    origen = tmp_path / "origen.db"
    _crear_bd(origen)
    salida = tmp_path / "backups"

    backup_sqlite(origen, salida, keep=3)
    backup_sqlite(origen, salida, keep=3)
    backup_sqlite(origen, salida, keep=1)

    respaldos = list(salida.glob("origen_backup_*.db"))
    assert len(respaldos) == 1


def test_no_restaura_la_base_real_sin_forzar(tmp_path):
    origen = tmp_path / "origen.db"
    _crear_bd(origen)
    copia = backup_sqlite(origen, tmp_path / "backups")

    destino = tmp_path / "tachira_maps.db"
    with pytest.raises(PermissionError):
        restaurar_sqlite(copia, destino)

    # Con --forzar explícito sí restaura.
    restaurar_sqlite(copia, destino, forzar=True)
    assert _contar(destino) == 1


def test_rechaza_respaldo_corrupto(tmp_path):
    corrupto = tmp_path / "roto.db"
    corrupto.write_bytes(b"esto no es sqlite")
    with pytest.raises((ValueError, sqlite3.DatabaseError)):
        restaurar_sqlite(corrupto, tmp_path / "destino.db")
