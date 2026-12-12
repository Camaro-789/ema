"""Webhooks salientes y outbox de entregas (Fase E).

Revision ID: 0019_webhooks
Revises: 0018_api_keys
"""
from alembic import op
import sqlalchemy as sa

revision = "0019_webhooks"
down_revision = "0018_api_keys"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("webhooks"):
        op.create_table(
            "webhooks",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("nombre", sa.String(length=120), nullable=False),
            sa.Column("url", sa.String(length=500), nullable=False),
            sa.Column("secreto", sa.String(length=100), nullable=True),
            sa.Column("eventos", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("activo", sa.Boolean(), nullable=False, server_default="1"),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
        )
        op.create_index("ix_webhooks_tenant_id", "webhooks", ["tenant_id"])

    if not inspector.has_table("webhook_eventos"):
        op.create_table(
            "webhook_eventos",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("webhook_id", sa.Integer(),
                      sa.ForeignKey("webhooks.id", ondelete="CASCADE"), nullable=False),
            sa.Column("evento", sa.String(length=80), nullable=False),
            sa.Column("payload", sa.JSON(), nullable=False),
            sa.Column("estado", sa.String(length=20), nullable=False, server_default="pendiente"),
            sa.Column("intentos", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("ultimo_error", sa.String(length=300), nullable=True),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
            sa.Column("enviado_en", sa.DateTime(), nullable=True),
        )
        op.create_index("ix_webhook_eventos_tenant_id", "webhook_eventos", ["tenant_id"])
        op.create_index("ix_webhook_eventos_webhook_id", "webhook_eventos", ["webhook_id"])
        op.create_index("ix_webhook_eventos_evento", "webhook_eventos", ["evento"])
        op.create_index("ix_webhook_eventos_estado", "webhook_eventos", ["estado"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla in ("webhook_eventos", "webhooks"):
        if inspector.has_table(tabla):
            op.drop_table(tabla)
