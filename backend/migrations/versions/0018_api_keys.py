"""Claves de API por empresa (API pública).

Revision ID: 0018_api_keys
Revises: 0017_tenant_hijas
"""
from alembic import op
import sqlalchemy as sa

revision = "0018_api_keys"
down_revision = "0017_tenant_hijas"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("api_keys"):
        op.create_table(
            "api_keys",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("nombre", sa.String(length=120), nullable=False),
            sa.Column("prefijo", sa.String(length=16), nullable=False),
            sa.Column("hash", sa.String(length=64), nullable=False),
            sa.Column("rol", sa.String(length=30), nullable=False, server_default="lectura"),
            sa.Column("activo", sa.Boolean(), nullable=False, server_default="1"),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
            sa.Column("ultimo_uso", sa.DateTime(), nullable=True),
        )
        op.create_index("ix_api_keys_tenant_id", "api_keys", ["tenant_id"])
        op.create_index("ix_api_keys_prefijo", "api_keys", ["prefijo"], unique=True)
        op.create_index("ix_api_keys_hash", "api_keys", ["hash"], unique=True)


def downgrade() -> None:
    bind = op.get_bind()
    if sa.inspect(bind).has_table("api_keys"):
        op.drop_table("api_keys")
