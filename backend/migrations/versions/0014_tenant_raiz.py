"""Multiempresa en la raíz: tenant_id en proyectos y elementos (Fase E)

Columnas ADITIVAS `tenant_id` con default 1 para no romper datos existentes.

Revision ID: 0014_tenant_raiz
Revises: 0013_tenant_reportes
"""
from alembic import op
import sqlalchemy as sa

revision = "0014_tenant_raiz"
down_revision = "0013_tenant_reportes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla in ("map_projects", "ftth_elementos"):
        if not inspector.has_table(tabla):
            continue
        columnas = {c["name"] for c in inspector.get_columns(tabla)}
        if "tenant_id" not in columnas:
            op.add_column(tabla, sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"))
            op.create_index(f"ix_{tabla}_tenant_id", tabla, ["tenant_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla in ("map_projects", "ftth_elementos"):
        if not inspector.has_table(tabla):
            continue
        columnas = {c["name"] for c in inspector.get_columns(tabla)}
        if "tenant_id" in columnas:
            op.drop_column(tabla, "tenant_id")
