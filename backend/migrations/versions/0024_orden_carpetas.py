"""Orden persistente de elementos dentro de cada carpeta.

Añade la columna ADITIVA `ftth_carpeta_elementos.orden` para que el panel de
capas pueda reordenar elementos libremente y recordar el orden.

Revision ID: 0024_orden_carpetas
Revises: 0023_eventos_otdr
"""
from alembic import op

from app import esquema

revision = "0024_orden_carpetas"
down_revision = "0023_eventos_otdr"
branch_labels = None
depends_on = None


def upgrade() -> None:
    esquema.paso_orden_carpeta_elementos(op.get_bind().engine)


def downgrade() -> None:
    esquema.paso_orden_carpeta_elementos_reversa(op.get_bind().engine)
