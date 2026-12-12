# Respaldos y restauración

> **Fecha:** 2026-12-11
> **Objetivo:** respaldo consistente y restauración verificada, sin tocar la BD
> real por accidente.

## Respaldar

```powershell
cd backend
python scripts/backup_db.py                     # usa DATABASE_URL y data/backups
python scripts/backup_db.py --db ../data/x.db --out ../data/backups --keep 7
```

- **SQLite:** usa la API `sqlite3.backup`, segura con la BD abierta, y verifica
  `PRAGMA integrity_check` del archivo resultante.
- **PostgreSQL:** usa `pg_dump --format=custom`; requiere el cliente instalado.
- Nombre: `<base>_backup_AAAAmmdd_HHMMSS_mmm.db` (nunca sobrescribe).
- `--keep N` conserva solo los N respaldos más recientes.
- Nunca escribe sobre la base de origen.

## Restaurar

```powershell
cd backend
python scripts/restore_db.py --backup ../data/backups/mi_backup.db
python scripts/restore_db.py --backup ... --db ../data/copia.db
```

- Verifica la integridad del respaldo **antes** de copiar.
- Si el destino existe, crea `<destino>.pre-restore_AAAAmmdd_HHMMSS.db`.
- Se niega a restaurar sobre `tachira_maps.db` salvo `--forzar` explícito.
- **Detén el servidor** antes de restaurar (Windows bloquea archivos abiertos).
- PostgreSQL: `pg_restore --clean --if-exists` (requiere cliente instalado).

## Verificación automatizada

`backend/tests/unit/test_backups.py`:

- respaldo y restauración conservan los datos;
- la restauración sobre un destino existente deja copia previa;
- retención `--keep` funciona;
- se rechaza un archivo corrupto;
- `tachira_maps.db` exige `--forzar`.

## Pendiente

- Programar respaldos automáticos (cron/tarea) en el despliegue.
- Probar el ciclo completo contra PostgreSQL real cuando exista la instancia.
