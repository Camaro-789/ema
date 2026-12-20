"""Tabla de empresas (tenants) y backfill de ids existentes (Fase E)

Revision ID: 0016_tenants
Revises: 0015_tenant_catalogos
"""
from alembic import op
import sqlalchemy as sa

revision = "0016_tenants"
down_revision = "0015_tenant_catalogos"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("tenants"):
        op.create_table(
            "tenants",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("nombre", sa.String(length=120), nullable=False),
            sa.Column("activo", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
        )
        op.create_index("ix_tenants_id", "tenants", ["id"])

    # Postgres exige booleano real en columnas BOOLEAN; SQLite acepta 1/0.
    es_postgres = bind.dialect.name in ("postgresql", "postgres")
    verdadero = "TRUE" if es_postgres else "1"
    id_texto = "CAST(tenant_id AS TEXT)" if es_postgres else "CAST(tenant_id AS TEXT)"

    # Empresa base.
    op.execute(
        "INSERT INTO tenants (id, nombre, activo) "
        f"SELECT 1, 'Empresa principal', {verdadero} "
        "WHERE NOT EXISTS (SELECT 1 FROM tenants WHERE id = 1)"
    )

    # Crear una empresa por cada tenant_id ya usado en proyectos o usuarios.
    for tabla in ("map_projects", "usuarios"):
        if inspector.has_table(tabla):
            columnas = {c["name"] for c in inspector.get_columns(tabla)}
            if "tenant_id" in columnas:
                op.execute(
                    f"INSERT INTO tenants (id, nombre, activo) "
                    f"SELECT DISTINCT tenant_id, 'Empresa ' || {id_texto}, {verdadero} FROM {tabla} "
                    f"WHERE tenant_id IS NOT NULL "
                    f"AND tenant_id NOT IN (SELECT id FROM tenants)"
                )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("tenants"):
        op.drop_table("tenants")
