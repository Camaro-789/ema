"""tenant_id en tablas hijas del motor y catálogos (Fase E)

Columnas ADITIVAS, nullable, con backfill desde el proyecto. La asignación en
altas nuevas la hace `app.tenant_auto` (before_flush).

Revision ID: 0017_tenant_hijas
Revises: 0016_tenants
"""
from alembic import op
import sqlalchemy as sa

revision = "0017_tenant_hijas"
down_revision = "0016_tenants"
branch_labels = None
depends_on = None

TABLAS = (
    "ftth_tipos",
    "ftth_carpetas",
    "ftth_secuencias",
    "ftth_cable_tubos",
    "ftth_cable_fibras",
    "ftth_fibra_extremos",
    "ftth_bandejas",
    "ftth_dispositivos",
    "ftth_puertos",
    "ftth_empalmes",
    "ftth_diagrama_posiciones",
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla in TABLAS:
        if not inspector.has_table(tabla):
            continue
        columnas = {c["name"] for c in inspector.get_columns(tabla)}
        if "tenant_id" not in columnas:
            op.add_column(tabla, sa.Column("tenant_id", sa.Integer(), nullable=True, server_default="1"))
            op.create_index(f"ix_{tabla}_tenant_id", tabla, ["tenant_id"])

    if inspector.has_table("map_projects"):
        for tabla in TABLAS:
            if inspector.has_table(tabla):
                op.execute(
                    f"UPDATE {tabla} SET tenant_id = COALESCE("
                    f"(SELECT tenant_id FROM map_projects WHERE map_projects.id = {tabla}.proyecto_id), 1) "
                    f"WHERE tenant_id IS NULL"
                )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla in TABLAS:
        if not inspector.has_table(tabla):
            continue
        columnas = {c["name"] for c in inspector.get_columns(tabla)}
        if "tenant_id" in columnas:
            op.drop_column(tabla, "tenant_id")
