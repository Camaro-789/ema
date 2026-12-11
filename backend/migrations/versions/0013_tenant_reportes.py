"""Multiempresa: tenant_id en reportes programados (Fase E)

Revision ID: 0013_tenant_reportes
Revises: 0012_tenant_operaciones
"""
from alembic import op
import sqlalchemy as sa

revision = "0013_tenant_reportes"
down_revision = "0012_tenant_operaciones"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tabla = "ftth_reportes_programados"
    if not inspector.has_table(tabla):
        return
    columnas = {c["name"] for c in inspector.get_columns(tabla)}
    if "tenant_id" not in columnas:
        op.add_column(tabla, sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"))
        op.create_index(f"ix_{tabla}_tenant_id", tabla, ["tenant_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tabla = "ftth_reportes_programados"
    if not inspector.has_table(tabla):
        return
    columnas = {c["name"] for c in inspector.get_columns(tabla)}
    if "tenant_id" in columnas:
        op.drop_column(tabla, "tenant_id")
