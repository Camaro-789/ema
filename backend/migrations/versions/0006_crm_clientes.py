"""Clientes, contratos y ONT/ONU (Fase 2)

Tablas ADITIVAS:
- `ftth_clientes`
- `ftth_contratos`
- `ftth_onts`

No se toca la tabla legacy `clientes`, que está vacía y tiene otro contrato.

Revision ID: 0006_crm_clientes
Revises: 0005_auth_auditoria
"""
from alembic import op

from app import esquema

revision = "0006_crm_clientes"
down_revision = "0005_auth_auditoria"
branch_labels = None
depends_on = None


def upgrade() -> None:
    esquema.paso_crm_clientes(op.get_bind().engine)


def downgrade() -> None:
    esquema.paso_crm_clientes_reversa(op.get_bind().engine)
