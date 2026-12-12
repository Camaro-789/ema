"""Índices de rendimiento presentes tras migrar (Fase E)."""
from sqlalchemy import inspect

from app.database import engine

INDICES = (
    ("ftth_elementos", "ix_ftth_elementos_tenant_proyecto"),
    ("ftth_elementos", "ix_ftth_elementos_proyecto_categoria"),
    ("ftth_tipos", "ix_ftth_tipos_tenant_proyecto"),
    ("ftth_clientes", "ix_ftth_clientes_tenant_proyecto"),
    ("ftth_ordenes_trabajo", "ix_ftth_ordenes_tenant_proyecto_estado"),
    ("ftth_olt_onus", "ix_ftth_olt_onus_tenant_elemento"),
    ("auditoria", "ix_auditoria_tenant_fecha"),
    ("webhook_eventos", "ix_webhook_eventos_estado_id"),
    ("api_keys", "ix_api_keys_tenant_activo"),
)


def test_indices_compuestos_existen():
    insp = inspect(engine)
    for tabla, indice in INDICES:
        nombres = {i["name"] for i in insp.get_indexes(tabla)}
        assert indice in nombres, f"Falta {indice} en {tabla}"
