"""Asignación/reserva de puertos CTO/splitter (Fase 3)

Tabla ADITIVA `ftth_cliente_puertos`, con índice único parcial para impedir
dos asignaciones activas sobre el mismo puerto.

Revision ID: 0007_cliente_puertos
Revises: 0006_crm_clientes
"""
from alembic import op

from app import esquema

revision = "0007_cliente_puertos"
down_revision = "0006_crm_clientes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    esquema.paso_cliente_puertos(op.get_bind().engine)


def downgrade() -> None:
    esquema.paso_cliente_puertos_reversa(op.get_bind().engine)
