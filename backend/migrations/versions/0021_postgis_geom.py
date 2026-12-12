"""PostGIS: columna geométrica, trigger e índice GiST (solo PostgreSQL).

En SQLite no hace nada (el resto de la app sigue igual). Si PostgreSQL no tiene
la extensión PostGIS instalada, también se omite para no bloquear el arranque.

Revision ID: 0021_postgis_geom
Revises: 0020_indices_rendimiento
"""
from alembic import op
import sqlalchemy as sa

revision = "0021_postgis_geom"
down_revision = "0020_indices_rendimiento"
branch_labels = None
depends_on = None


def _es_postgis(bind) -> bool:
    if bind.dialect.name != "postgresql":
        return False
    return bool(bind.execute(sa.text(
        "SELECT 1 FROM pg_extension WHERE extname = 'postgis'"
    )).first())


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    try:
        bind.execute(sa.text("CREATE EXTENSION IF NOT EXISTS postgis"))
    except Exception:
        # Sin permisos o sin PostGIS instalado: la app sigue en modo SQLite-like.
        return
    if not _es_postgis(bind):
        return

    bind.execute(sa.text(
        "ALTER TABLE ftth_elementos ADD COLUMN IF NOT EXISTS geom geometry(Geometry, 4326)"
    ))
    bind.execute(sa.text(
        "CREATE INDEX IF NOT EXISTS ix_ftth_elementos_geom ON ftth_elementos USING GIST (geom)"
    ))

    bind.execute(sa.text("""
        CREATE OR REPLACE FUNCTION ftth_elementos_set_geom() RETURNS trigger AS $$
        DECLARE
            g geometry;
        BEGIN
            IF NEW.categoria IN ('cables', 'ducto') AND NEW.coords_json IS NOT NULL THEN
                BEGIN
                    g := ST_SetSRID(
                        ST_GeomFromGeoJSON(
                            json_build_object('type','LineString','coordinates',NEW.coords_json)::text
                        ), 4326
                    );
                EXCEPTION WHEN others THEN
                    g := NULL;
                END;
            ELSIF NEW.lat IS NOT NULL AND NEW.lon IS NOT NULL THEN
                g := ST_SetSRID(ST_MakePoint(NEW.lon, NEW.lat), 4326);
            ELSE
                g := NULL;
            END IF;
            NEW.geom := g;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
    """))
    bind.execute(sa.text("DROP TRIGGER IF EXISTS trg_ftth_elementos_geom ON ftth_elementos"))
    bind.execute(sa.text(
        "CREATE TRIGGER trg_ftth_elementos_geom BEFORE INSERT OR UPDATE ON ftth_elementos "
        "FOR EACH ROW EXECUTE FUNCTION ftth_elementos_set_geom()"
    ))

    # Backfill de lo ya existente.
    bind.execute(sa.text("""
        UPDATE ftth_elementos
        SET geom = CASE
            WHEN categoria IN ('cables','ducto') AND coords_json IS NOT NULL THEN
                ST_SetSRID(ST_GeomFromGeoJSON(
                    json_build_object('type','LineString','coordinates',coords_json)::text
                ), 4326)
            WHEN lat IS NOT NULL AND lon IS NOT NULL THEN
                ST_SetSRID(ST_MakePoint(lon, lat), 4326)
            ELSE NULL
        END
        WHERE geom IS NULL
    """))


def downgrade() -> None:
    bind = op.get_bind()
    if not _es_postgis(bind):
        return
    bind.execute(sa.text("DROP TRIGGER IF EXISTS trg_ftth_elementos_geom ON ftth_elementos"))
    bind.execute(sa.text("DROP FUNCTION IF EXISTS ftth_elementos_set_geom"))
    bind.execute(sa.text("DROP INDEX IF EXISTS ix_ftth_elementos_geom"))
    bind.execute(sa.text("ALTER TABLE ftth_elementos DROP COLUMN IF EXISTS geom"))
