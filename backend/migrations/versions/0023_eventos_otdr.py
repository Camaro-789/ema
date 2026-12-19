"""Eventos/fallas OTDR persistentes y exportables.

Crea `ftth_eventos_otdr` con la ubicación de la falla, distancia, atenuación,
referencias del mapa (cable, postes, ruta) y estado operativo para seguimiento
y futura app móvil.

Revision ID: 0023_eventos_otdr
Revises: 0022_estados_ozmap
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0023_eventos_otdr"
down_revision = "0022_estados_ozmap"
branch_labels = None
depends_on = None

TABLA = "ftth_eventos_otdr"


def _indices(bind) -> set[str]:
    insp = sa.inspect(bind)
    try:
        return {i["name"] for i in insp.get_indexes(TABLA)}
    except Exception:
        return set()


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if not insp.has_table(TABLA):
        op.create_table(
            TABLA,
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column(
                "proyecto_id",
                sa.Integer(),
                sa.ForeignKey("map_projects.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("codigo", sa.String(length=40), nullable=False),
            sa.Column(
                "cable_id",
                sa.Integer(),
                sa.ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("cable_nombre", sa.String(length=200), nullable=False),
            sa.Column("tipo", sa.String(length=40), nullable=False, server_default="posible_falla_corte"),
            sa.Column("severidad", sa.String(length=20), nullable=False, server_default="alta"),
            sa.Column("estado", sa.String(length=24), nullable=False, server_default="abierto"),
            sa.Column("distancia_m", sa.Float(), nullable=False),
            sa.Column("longitud_cable_m", sa.Float(), nullable=True),
            sa.Column("lat", sa.Float(), nullable=False),
            sa.Column("lon", sa.Float(), nullable=False),
            sa.Column("atenuacion_estimada_db", sa.Float(), nullable=False, server_default="0"),
            sa.Column("ubicacion_descripcion", sa.Text(), nullable=True),
            sa.Column(
                "poste_prev_id",
                sa.Integer(),
                sa.ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column(
                "poste_next_id",
                sa.Integer(),
                sa.ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("referencia_json", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("ruta_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("origen", sa.String(length=30), nullable=False, server_default="otdr"),
            sa.Column("notas", sa.Text(), nullable=True),
            sa.Column("responsable", sa.String(length=120), nullable=True),
            sa.Column("creado_por", sa.String(length=120), nullable=True),
            sa.Column("creado_en", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column("actualizado_en", sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("proyecto_id", "codigo", name="uq_evento_otdr_proyecto_codigo"),
        )

    existentes = _indices(bind)
    indices = [
        ("ix_ftth_eventos_otdr_tenant_id", ["tenant_id"]),
        ("ix_ftth_eventos_otdr_proyecto_id", ["proyecto_id"]),
        ("ix_ftth_eventos_otdr_codigo", ["codigo"]),
        ("ix_ftth_eventos_otdr_estado", ["estado"]),
        ("ix_ftth_eventos_otdr_id", ["id"]),
    ]
    for nombre, columnas in indices:
        if nombre not in existentes:
            op.create_index(nombre, TABLA, columnas, unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if insp.has_table(TABLA):
        op.drop_table(TABLA)
