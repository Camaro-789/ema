"""OLT/ONT: inventario de ONUs y alarmas (Fase D)

Tablas ADITIVAS `ftth_olt_onus` y `ftth_olt_alarmas`.

Revision ID: 0011_olt_onus_alarmas
Revises: 0010_firma_orden
"""
from alembic import op
import sqlalchemy as sa

revision = "0011_olt_onus_alarmas"
down_revision = "0010_firma_orden"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table("ftth_olt_onus"):
        op.create_table(
            "ftth_olt_onus",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("proyecto_id", sa.Integer(), nullable=False),
            sa.Column("elemento_id", sa.Integer(), nullable=True),
            sa.Column("serial", sa.String(length=80), nullable=False),
            sa.Column("mac", sa.String(length=40), nullable=True),
            sa.Column("modelo", sa.String(length=80), nullable=True),
            sa.Column("estado", sa.String(length=20), nullable=False, server_default="activo"),
            sa.Column("potencia_dbm", sa.Float(), nullable=True),
            sa.Column("puerto_pon", sa.String(length=40), nullable=True),
            sa.Column("cliente_id", sa.Integer(), nullable=True),
            sa.Column("actualizado_en", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["elemento_id"], ["ftth_elementos.id"], ondelete="SET NULL"),
        )
        op.create_index("ix_ftth_olt_onus_proyecto_id", "ftth_olt_onus", ["proyecto_id"])
        op.create_index("ix_ftth_olt_onus_elemento_id", "ftth_olt_onus", ["elemento_id"])
        op.create_index("ix_ftth_olt_onus_serial", "ftth_olt_onus", ["serial"])
        op.create_index("ix_ftth_olt_onus_tenant_id", "ftth_olt_onus", ["tenant_id"])

    if not inspector.has_table("ftth_olt_alarmas"):
        op.create_table(
            "ftth_olt_alarmas",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("proyecto_id", sa.Integer(), nullable=False),
            sa.Column("elemento_id", sa.Integer(), nullable=True),
            sa.Column("tipo", sa.String(length=60), nullable=False),
            sa.Column("severidad", sa.String(length=20), nullable=False, server_default="aviso"),
            sa.Column("mensaje", sa.String(length=300), nullable=False),
            sa.Column("activa", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("creada_en", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column("reconocida_en", sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(["elemento_id"], ["ftth_elementos.id"], ondelete="SET NULL"),
        )
        op.create_index("ix_ftth_olt_alarmas_proyecto_id", "ftth_olt_alarmas", ["proyecto_id"])
        op.create_index("ix_ftth_olt_alarmas_elemento_id", "ftth_olt_alarmas", ["elemento_id"])
        op.create_index("ix_ftth_olt_alarmas_tenant_id", "ftth_olt_alarmas", ["tenant_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("ftth_olt_alarmas"):
        op.drop_table("ftth_olt_alarmas")
    if inspector.has_table("ftth_olt_onus"):
        op.drop_table("ftth_olt_onus")
