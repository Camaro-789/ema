"""Reportes programados (Fase B)

Tabla ADITIVA `ftth_reportes_programados`.

Revision ID: 0008_reportes_programados
Revises: 0007_cliente_puertos
"""
from alembic import op
import sqlalchemy as sa

revision = "0008_reportes_programados"
down_revision = "0007_cliente_puertos"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("ftth_reportes_programados"):
        return
    op.create_table(
        "ftth_reportes_programados",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("proyecto_id", sa.Integer(), nullable=False),
        sa.Column("nombre", sa.String(length=120), nullable=False, server_default="Reporte de red"),
        sa.Column("formato", sa.String(length=10), nullable=False, server_default="xlsx"),
        sa.Column("frecuencia", sa.String(length=20), nullable=False, server_default="diaria"),
        sa.Column("activo", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("proxima_ejecucion", sa.DateTime(), nullable=True),
        sa.Column("ultima_ejecucion", sa.DateTime(), nullable=True),
        sa.Column("ultimo_archivo", sa.String(length=500), nullable=True),
        sa.Column("creado_en", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_index(
        "ix_ftth_reportes_programados_proyecto_id",
        "ftth_reportes_programados",
        ["proyecto_id"],
    )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("ftth_reportes_programados"):
        return
    op.drop_index("ix_ftth_reportes_programados_proyecto_id", table_name="ftth_reportes_programados")
    op.drop_table("ftth_reportes_programados")
