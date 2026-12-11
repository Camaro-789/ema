"""Operaciones de campo: cuadrillas y órdenes (Fase C)

Tablas ADITIVAS `ftth_cuadrillas` y `ftth_ordenes_trabajo`.

Revision ID: 0009_operaciones_campo
Revises: 0008_reportes_programados
"""
from alembic import op
import sqlalchemy as sa

revision = "0009_operaciones_campo"
down_revision = "0008_reportes_programados"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table("ftth_cuadrillas"):
        op.create_table(
            "ftth_cuadrillas",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("proyecto_id", sa.Integer(), nullable=False),
            sa.Column("nombre", sa.String(length=120), nullable=False),
            sa.Column("lider", sa.String(length=120), nullable=True),
            sa.Column("integrantes", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("telefono", sa.String(length=40), nullable=True),
            sa.Column("activo", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("creado_en", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        )
        op.create_index("ix_ftth_cuadrillas_proyecto_id", "ftth_cuadrillas", ["proyecto_id"])

    if not inspector.has_table("ftth_ordenes_trabajo"):
        op.create_table(
            "ftth_ordenes_trabajo",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("proyecto_id", sa.Integer(), nullable=False),
            sa.Column("codigo", sa.String(length=40), nullable=False),
            sa.Column("tipo", sa.String(length=30), nullable=False, server_default="instalacion"),
            sa.Column("titulo", sa.String(length=200), nullable=False),
            sa.Column("descripcion", sa.Text(), nullable=True),
            sa.Column("prioridad", sa.String(length=20), nullable=False, server_default="media"),
            sa.Column("estado", sa.String(length=20), nullable=False, server_default="pendiente"),
            sa.Column("cliente_id", sa.Integer(), nullable=True),
            sa.Column("elemento_id", sa.Integer(), nullable=True),
            sa.Column("cuadrilla_id", sa.Integer(), nullable=True),
            sa.Column("fecha_programada", sa.DateTime(), nullable=True),
            sa.Column("sla_horas", sa.Integer(), nullable=False, server_default="24"),
            sa.Column("fecha_creacion", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column("fecha_inicio", sa.DateTime(), nullable=True),
            sa.Column("fecha_cierre", sa.DateTime(), nullable=True),
            sa.Column("checklist", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("evidencias", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("notas", sa.Text(), nullable=True),
            sa.Column("creado_por", sa.String(length=120), nullable=True),
            sa.ForeignKeyConstraint(["cliente_id"], ["ftth_clientes.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["elemento_id"], ["ftth_elementos.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["cuadrilla_id"], ["ftth_cuadrillas.id"], ondelete="SET NULL"),
            sa.UniqueConstraint("proyecto_id", "codigo", name="uq_orden_proyecto_codigo"),
        )
        op.create_index("ix_ftth_ordenes_trabajo_proyecto_id", "ftth_ordenes_trabajo", ["proyecto_id"])
        op.create_index("ix_ftth_ordenes_trabajo_estado", "ftth_ordenes_trabajo", ["estado"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("ftth_ordenes_trabajo"):
        op.drop_table("ftth_ordenes_trabajo")
    if inspector.has_table("ftth_cuadrillas"):
        op.drop_table("ftth_cuadrillas")
