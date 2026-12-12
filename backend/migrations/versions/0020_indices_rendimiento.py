"""Índices compuestos para consultas por tenant/proyecto/estado (Fase E)

Revision ID: 0020_indices_rendimiento
Revises: 0019_webhooks
"""
from alembic import op
import sqlalchemy as sa

revision = "0020_indices_rendimiento"
down_revision = "0019_webhooks"
branch_labels = None
depends_on = None

INDICES = (
    ("ftth_elementos", "ix_ftth_elementos_tenant_proyecto", ["tenant_id", "proyecto_id"]),
    ("ftth_elementos", "ix_ftth_elementos_proyecto_categoria", ["proyecto_id", "categoria"]),
    ("ftth_elementos", "ix_ftth_elementos_tipo", ["tipo_id"]),
    ("ftth_tipos", "ix_ftth_tipos_tenant_proyecto", ["tenant_id", "proyecto_id"]),
    ("ftth_etiquetas", "ix_ftth_etiquetas_tenant_proyecto", ["tenant_id", "proyecto_id"]),
    ("ftth_colores", "ix_ftth_colores_tenant_proyecto", ["tenant_id", "proyecto_id"]),
    ("ftth_clientes", "ix_ftth_clientes_tenant_proyecto", ["tenant_id", "proyecto_id"]),
    ("ftth_cuadrillas", "ix_ftth_cuadrillas_tenant_proyecto", ["tenant_id", "proyecto_id"]),
    ("ftth_ordenes_trabajo", "ix_ftth_ordenes_tenant_proyecto_estado",
     ["tenant_id", "proyecto_id", "estado"]),
    ("ftth_olt_onus", "ix_ftth_olt_onus_tenant_elemento", ["tenant_id", "elemento_id"]),
    ("auditoria", "ix_auditoria_tenant_fecha", ["tenant_id", "creado_en"]),
    ("auditoria", "ix_auditoria_entidad", ["entidad", "entidad_id"]),
    ("webhook_eventos", "ix_webhook_eventos_estado_id", ["estado", "id"]),
    ("webhook_eventos", "ix_webhook_eventos_tenant_estado", ["tenant_id", "estado"]),
    ("api_keys", "ix_api_keys_tenant_activo", ["tenant_id", "activo"]),
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla, nombre, columnas in INDICES:
        if not inspector.has_table(tabla):
            continue
        existentes = {c["name"] for c in inspector.get_columns(tabla)}
        if any(c not in existentes for c in columnas):
            continue
        if nombre in {i["name"] for i in inspector.get_indexes(tabla)}:
            continue
        op.create_index(nombre, tabla, columnas)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for tabla, nombre, _columnas in INDICES:
        if inspector.has_table(tabla):
            nombres = {i["name"] for i in inspector.get_indexes(tabla)}
            if nombre in nombres:
                op.drop_index(nombre, table_name=tabla)
