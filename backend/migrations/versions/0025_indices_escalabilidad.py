"""Índices en claves foráneas críticas de elementos, tipos y carpetas.

Añade índices aditivos sobre `ftth_elementos`, `ftth_tipos`, `ftth_carpetas` y
`ftth_carpeta_elementos` para acelerar consultas por proyecto, categoría y FK.

Revision ID: 0025_indices_escalabilidad
Revises: 0024_orden_carpetas
"""
from alembic import op

from app import esquema

revision = "0025_indices_escalabilidad"
down_revision = "0024_orden_carpetas"
branch_labels = None
depends_on = None


def upgrade() -> None:
    esquema.paso_indices_escalabilidad(op.get_bind().engine)


def downgrade() -> None:
    esquema.paso_indices_escalabilidad_reversa(op.get_bind().engine)
