"""Multiempresa en catálogos: tenant_id en etiquetas y colores (Fase E)

Columnas ADITIVAS con default 1 y backfill desde el proyecto.

Revision ID: 0015_tenant_catalogos
Revises: 0014_tenant_raiz
"""
from alembic import op
import sqlalchemy as sa

revision = "0015_tenant_catalogos"
down_revision = "0014_tenant_raiz"
branch_labels = None
depends_on = None

TABLAS = ("ftth_etiquetas", "ftth_colores")


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla in TABLAS:
        if not inspector.has_table(tabla):
            continue
        columnas = {c["name"] for c in inspector.get_columns(tabla)}
        if "tenant_id" not in columnas:
            op.add_column(
                tabla,
                sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            )
            op.create_index(f"ix_{tabla}_tenant_id", tabla, ["tenant_id"])

    # Backfill: heredar el tenant del proyecto cuando exista.
    if inspector.has_table("map_projects"):
        for tabla in TABLAS:
            if inspector.has_table(tabla):
                op.execute(
                    f"UPDATE {tabla} SET tenant_id = COALESCE("
                    f"(SELECT tenant_id FROM map_projects WHERE map_projects.id = {tabla}.proyecto_id), 1)"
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
