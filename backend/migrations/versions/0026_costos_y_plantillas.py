"""Tablas multiempresa de Catálogo de Insumos, Costos, Plantillas y Cotizaciones.

Revision ID: 0026_costos_y_plantillas
Revises: 0025_indices_escalabilidad
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0026_costos_y_plantillas"
down_revision = "0025_indices_escalabilidad"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if not insp.has_table("empresa_perfil"):
        op.create_table(
            "empresa_perfil",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("razon_social", sa.String(length=200), nullable=False, server_default="Empresa FTTH"),
            sa.Column("documento_fiscal", sa.String(length=60), nullable=False, server_default=""),
            sa.Column("direccion", sa.Text(), nullable=False, server_default=""),
            sa.Column("telefono", sa.String(length=60), nullable=False, server_default=""),
            sa.Column("correo", sa.String(length=120), nullable=False, server_default=""),
            sa.Column("web", sa.String(length=200), nullable=False, server_default=""),
            sa.Column("logo_url", sa.Text(), nullable=False, server_default=""),
            sa.Column("color_corporativo", sa.String(length=20), nullable=False, server_default="#09192d"),
            sa.Column("pie_legal", sa.Text(), nullable=False, server_default=""),
            sa.Column("moneda_base", sa.String(length=10), nullable=False, server_default="USD"),
            sa.Column("actualizado_en", sa.DateTime(), server_default=sa.func.now()),
            sa.UniqueConstraint("tenant_id", name="uq_empresa_perfil_tenant"),
        )
        op.create_index("ix_empresa_perfil_tenant_id", "empresa_perfil", ["tenant_id"])

    if not insp.has_table("monedas_tasas"):
        op.create_table(
            "monedas_tasas",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("moneda_origen", sa.String(length=10), nullable=False),
            sa.Column("moneda_destino", sa.String(length=10), nullable=False),
            sa.Column("tasa", sa.Float(), nullable=False, server_default="1"),
            sa.Column("fuente", sa.String(length=80), nullable=False, server_default="manual"),
            sa.Column("vigente_desde", sa.DateTime(), server_default=sa.func.now()),
            sa.Column("vigente_hasta", sa.DateTime(), nullable=True),
            sa.Column("activa", sa.Boolean(), nullable=False, server_default="1"),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
        )
        op.create_index("ix_monedas_tasas_tenant_id", "monedas_tasas", ["tenant_id"])

    if not insp.has_table("insumo_categorias"):
        op.create_table(
            "insumo_categorias",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("codigo", sa.String(length=50), nullable=False),
            sa.Column("nombre", sa.String(length=120), nullable=False),
            sa.Column("orden", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("activa", sa.Boolean(), nullable=False, server_default="1"),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
            sa.UniqueConstraint("tenant_id", "codigo", name="uq_insumo_cat_tenant_codigo"),
        )
        op.create_index("ix_insumo_categorias_tenant_id", "insumo_categorias", ["tenant_id"])

    if not insp.has_table("insumos"):
        op.create_table(
            "insumos",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column(
                "categoria_id",
                sa.Integer(),
                sa.ForeignKey("insumo_categorias.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("sku", sa.String(length=80), nullable=False),
            sa.Column("nombre", sa.String(length=200), nullable=False),
            sa.Column("descripcion", sa.Text(), nullable=False, server_default=""),
            sa.Column("foto_url", sa.Text(), nullable=False, server_default=""),
            sa.Column("referencia_url", sa.Text(), nullable=False, server_default=""),
            sa.Column("proveedor", sa.String(length=160), nullable=False, server_default=""),
            sa.Column("unidad_base", sa.String(length=24), nullable=False, server_default="und"),
            sa.Column("unidad_compra", sa.String(length=24), nullable=False, server_default="und"),
            sa.Column("factor_conversion", sa.Float(), nullable=False, server_default="1"),
            sa.Column("activo", sa.Boolean(), nullable=False, server_default="1"),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
            sa.Column("actualizado_en", sa.DateTime(), server_default=sa.func.now()),
            sa.UniqueConstraint("tenant_id", "sku", name="uq_insumo_tenant_sku"),
        )
        op.create_index("ix_insumos_tenant_id", "insumos", ["tenant_id"])
        op.create_index("ix_insumos_categoria_id", "insumos", ["categoria_id"])

    if not insp.has_table("insumo_precios"):
        op.create_table(
            "insumo_precios",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column(
                "insumo_id",
                sa.Integer(),
                sa.ForeignKey("insumos.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("moneda", sa.String(length=10), nullable=False, server_default="USD"),
            sa.Column("precio_compra", sa.Float(), nullable=False, server_default="0"),
            sa.Column("precio_base", sa.Float(), nullable=False, server_default="0"),
            sa.Column("vigente_desde", sa.DateTime(), server_default=sa.func.now()),
            sa.Column("vigente_hasta", sa.DateTime(), nullable=True),
            sa.Column("observaciones", sa.Text(), nullable=False, server_default=""),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
        )
        op.create_index("ix_insumo_precios_tenant_id", "insumo_precios", ["tenant_id"])
        op.create_index("ix_insumo_precios_insumo_id", "insumo_precios", ["insumo_id"])

    if not insp.has_table("reglas_consumo"):
        op.create_table(
            "reglas_consumo",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("nombre", sa.String(length=200), nullable=False),
            sa.Column("objetivo_categoria", sa.String(length=60), nullable=False),
            sa.Column("objetivo_tipo_id", sa.Integer(), nullable=True),
            sa.Column(
                "insumo_id",
                sa.Integer(),
                sa.ForeignKey("insumos.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("base_calculo", sa.String(length=40), nullable=False, server_default="por_unidad"),
            sa.Column("cantidad_por_base", sa.Float(), nullable=False, server_default="1"),
            sa.Column("etiqueta_aplicacion", sa.String(length=200), nullable=False, server_default=""),
            sa.Column("merma_pct", sa.Float(), nullable=False, server_default="0"),
            sa.Column("aplica_estado", sa.String(length=30), nullable=False, server_default="todos"),
            sa.Column("activo", sa.Boolean(), nullable=False, server_default="1"),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
        )
        op.create_index("ix_reglas_consumo_tenant_id", "reglas_consumo", ["tenant_id"])
        op.create_index(
            "ix_regla_tenant_cat_tipo",
            "reglas_consumo",
            ["tenant_id", "objetivo_categoria", "objetivo_tipo_id"],
        )

    if not insp.has_table("documento_plantillas"):
        op.create_table(
            "documento_plantillas",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("tipo_documento", sa.String(length=40), nullable=False),
            sa.Column("nombre", sa.String(length=160), nullable=False),
            sa.Column("predeterminada", sa.Boolean(), nullable=False, server_default="0"),
            sa.Column("config_json", sa.JSON(), nullable=False),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
            sa.Column("actualizado_en", sa.DateTime(), server_default=sa.func.now()),
        )
        op.create_index("ix_documento_plantillas_tenant_id", "documento_plantillas", ["tenant_id"])
        op.create_index("ix_documento_plantillas_tipo", "documento_plantillas", ["tipo_documento"])

    if not insp.has_table("cotizaciones"):
        op.create_table(
            "cotizaciones",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column(
                "proyecto_id",
                sa.Integer(),
                sa.ForeignKey("map_projects.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("codigo", sa.String(length=50), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("titulo", sa.String(length=200), nullable=False, server_default="Cotización de zona"),
            sa.Column("estado", sa.String(length=30), nullable=False, server_default="borrador"),
            sa.Column("poligono_geojson", sa.JSON(), nullable=True),
            sa.Column("area_m2", sa.Float(), nullable=False, server_default="0"),
            sa.Column("perimetro_m", sa.Float(), nullable=False, server_default="0"),
            sa.Column("alcance_filtro", sa.String(length=30), nullable=False, server_default="todo"),
            sa.Column("merma_global_pct", sa.Float(), nullable=False, server_default="0"),
            sa.Column("moneda_visualizacion", sa.String(length=10), nullable=False, server_default="USD"),
            sa.Column("tasa_snapshot", sa.JSON(), nullable=False),
            sa.Column("subtotal", sa.Float(), nullable=False, server_default="0"),
            sa.Column("impuesto_pct", sa.Float(), nullable=False, server_default="0"),
            sa.Column("total", sa.Float(), nullable=False, server_default="0"),
            sa.Column("resumen_poligono_json", sa.JSON(), nullable=False),
            sa.Column(
                "plantilla_id",
                sa.Integer(),
                sa.ForeignKey("documento_plantillas.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("notas", sa.Text(), nullable=False, server_default=""),
            sa.Column("creado_por", sa.String(length=120), nullable=False, server_default=""),
            sa.Column("creado_en", sa.DateTime(), server_default=sa.func.now()),
        )
        op.create_index("ix_cotizaciones_tenant_id", "cotizaciones", ["tenant_id"])
        op.create_index("ix_cotizaciones_proyecto_id", "cotizaciones", ["proyecto_id"])

    if not insp.has_table("cotizacion_lineas"):
        op.create_table(
            "cotizacion_lineas",
            sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
            sa.Column("tenant_id", sa.Integer(), nullable=False, server_default="1"),
            sa.Column(
                "cotizacion_id",
                sa.Integer(),
                sa.ForeignKey("cotizaciones.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "insumo_id",
                sa.Integer(),
                sa.ForeignKey("insumos.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("categoria_snapshot", sa.String(length=120), nullable=False, server_default="General"),
            sa.Column("sku_snapshot", sa.String(length=80), nullable=False, server_default=""),
            sa.Column("nombre_snapshot", sa.String(length=200), nullable=False),
            sa.Column("unidad_snapshot", sa.String(length=24), nullable=False, server_default="und"),
            sa.Column("cantidad_base", sa.Float(), nullable=False, server_default="0"),
            sa.Column("merma_pct", sa.Float(), nullable=False, server_default="0"),
            sa.Column("cantidad_final", sa.Float(), nullable=False, server_default="0"),
            sa.Column("precio_unitario_snapshot", sa.Float(), nullable=False, server_default="0"),
            sa.Column("moneda_origen", sa.String(length=10), nullable=False, server_default="USD"),
            sa.Column("subtotal_visualizacion", sa.Float(), nullable=False, server_default="0"),
            sa.Column("origen_regla_json", sa.JSON(), nullable=False),
            sa.Column("es_manual", sa.Boolean(), nullable=False, server_default="0"),
            sa.Column("orden", sa.Integer(), nullable=False, server_default="0"),
        )
        op.create_index("ix_cotizacion_lineas_tenant_id", "cotizacion_lineas", ["tenant_id"])
        op.create_index("ix_cotizacion_lineas_cotizacion_id", "cotizacion_lineas", ["cotizacion_id"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    for tabla in (
        "cotizacion_lineas",
        "cotizaciones",
        "documento_plantillas",
        "reglas_consumo",
        "insumo_precios",
        "insumos",
        "insumo_categorias",
        "monedas_tasas",
        "empresa_perfil",
    ):
        if insp.has_table(tabla):
            op.drop_table(tabla)
