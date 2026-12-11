"""Multiempresa: tenant_id en operaciones (Fase E)

Columnas ADITIVAS `tenant_id` en `ftth_cuadrillas` y `ftth_ordenes_trabajo`.

Revision ID: 0012_tenant_operaciones
Revises: 0011_olt_onus_alarmas
"""
from alembic import op
import sqlalchemy as sa

revision = "0012_tenant_operaciones"
down_revision = "0011_olt_onus_alarmas"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla in ("ftth_cuadrillas", "ftth_ordenes_trabajo"):
        if not inspector.has_table(tabla):
            continue
        columnas = {c["name"] for c in inspector.get_columns(tabla)}
        if "tenant_id" not in columnas:
            op.add_column(
                tabla,
                sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            )
            op.create_index(f"ix_{tabla}_tenant_id", tabla, ["tenant_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla in ("ftth_cuadrillas", "ftth_ordenes_trabajo"):
        if not inspector.has_table(tabla):
            continue
        columnas = {c["name"] for c in inspector.get_columns(tabla)}
        if "tenant_id" in columnas:
            op.drop_column(tabla, "tenant_id")
