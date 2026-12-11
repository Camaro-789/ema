"""Firma digital de órdenes de trabajo (Fase C)

Añade la columna ADITIVA `firma` a `ftth_ordenes_trabajo`.

Revision ID: 0010_firma_orden
Revises: 0009_operaciones_campo
"""
from alembic import op
import sqlalchemy as sa

revision = "0010_firma_orden"
down_revision = "0009_operaciones_campo"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("ftth_ordenes_trabajo"):
        return
    columnas = {c["name"] for c in inspector.get_columns("ftth_ordenes_trabajo")}
    if "firma" not in columnas:
        op.add_column("ftth_ordenes_trabajo", sa.Column("firma", sa.Text(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("ftth_ordenes_trabajo"):
        return
    columnas = {c["name"] for c in inspector.get_columns("ftth_ordenes_trabajo")}
    if "firma" in columnas:
        op.drop_column("ftth_ordenes_trabajo", "firma")
