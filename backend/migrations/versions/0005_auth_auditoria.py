"""Usuarios, roles y auditoría (Fase 1)

Tablas ADITIVAS:
- `usuarios`: cuentas con rol, estado y hash scrypt.
- `auditoria`: eventos de negocio (quién, qué, cuándo).

Revision ID: 0005_auth_auditoria
Revises: 0004_conexion_meta
"""
from alembic import op

from app import esquema

revision = "0005_auth_auditoria"
down_revision = "0004_conexion_meta"
branch_labels = None
depends_on = None


def upgrade() -> None:
    esquema.paso_auth_auditoria(op.get_bind().engine)


def downgrade() -> None:
    esquema.paso_auth_auditoria_reversa(op.get_bind().engine)
