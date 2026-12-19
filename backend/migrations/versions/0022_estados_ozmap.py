"""Estados OZMap: backfill canónico en elementos y estado de red del cliente.

- Normaliza `ftth_elementos.propiedades_instancia` a las banderas canónicas
  (`implantado`, `en_proyecto`, `certificado`, `usable`, licenciamiento...)
  conservando los alias que usan las pantallas y motores existentes.
- Añade a `ftth_clientes` el estado de red OZMap (`implantado`, `certificado`,
  `estado_conexion`) separado del estado comercial `estado`.

Revision ID: 0022_estados_ozmap
Revises: 0021_postgis_geom
"""
from __future__ import annotations

import json

from alembic import op
import sqlalchemy as sa

from app.domain import estados

revision = "0022_estados_ozmap"
down_revision = "0021_postgis_geom"
branch_labels = None
depends_on = None


def _columnas(bind, tabla: str) -> set[str]:
    insp = sa.inspect(bind)
    if not insp.has_table(tabla):
        return set()
    return {c["name"] for c in insp.get_columns(tabla)}


def _agregar_columnas_cliente(bind) -> None:
    existentes = _columnas(bind, "ftth_clientes")
    if not existentes:
        return
    if "implantado" not in existentes:
        op.add_column(
            "ftth_clientes",
            sa.Column("implantado", sa.Boolean(), nullable=False, server_default=sa.true()),
        )
    if "certificado" not in existentes:
        op.add_column(
            "ftth_clientes",
            sa.Column("certificado", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
    if "estado_conexion" not in existentes:
        op.add_column(
            "ftth_clientes",
            sa.Column("estado_conexion", sa.Integer(), nullable=False, server_default=sa.text("0")),
        )


def _normalizar_elementos(bind) -> None:
    existentes = _columnas(bind, "ftth_elementos")
    if not {"id", "categoria", "propiedades_instancia"}.issubset(existentes):
        return
    meta = sa.MetaData()
    tabla = sa.Table("ftth_elementos", meta, autoload_with=bind)
    filas = bind.execute(
        sa.select(tabla.c.id, tabla.c.categoria, tabla.c.propiedades_instancia)
    ).fetchall()
    for elem_id, categoria, raw in filas:
        props = raw
        if isinstance(props, str):
            try:
                props = json.loads(props or "{}")
            except Exception:
                props = {}
        if not isinstance(props, dict):
            props = {}
        normalizadas = estados.normalizar_propiedades(categoria, props)
        if normalizadas != props:
            bind.execute(
                tabla.update()
                .where(tabla.c.id == elem_id)
                .values(propiedades_instancia=normalizadas)
            )


def upgrade() -> None:
    bind = op.get_bind()
    _agregar_columnas_cliente(bind)
    _normalizar_elementos(bind)


def downgrade() -> None:
    bind = op.get_bind()
    existentes = _columnas(bind, "ftth_clientes")
    if not existentes:
        return
    for columna in ("estado_conexion", "certificado", "implantado"):
        if columna in existentes:
            with op.batch_alter_table("ftth_clientes") as batch:
                batch.drop_column(columna)
