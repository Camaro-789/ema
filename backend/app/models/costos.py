"""Modelos ORM multiempresa para Catálogo de Insumos, Costos, Plantillas y Cotizaciones."""
from __future__ import annotations

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship

from app.database import Base


class EmpresaPerfil(Base):
    __tablename__ = "empresa_perfil"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, unique=True, default=1, server_default="1", index=True)
    razon_social = Column(String(200), nullable=False, default="Empresa FTTH")
    documento_fiscal = Column(String(60), nullable=False, default="")
    direccion = Column(Text, nullable=False, default="")
    telefono = Column(String(60), nullable=False, default="")
    correo = Column(String(120), nullable=False, default="")
    web = Column(String(200), nullable=False, default="")
    logo_url = Column(Text, nullable=False, default="")
    color_corporativo = Column(String(20), nullable=False, default="#09192d")
    pie_legal = Column(Text, nullable=False, default="")
    moneda_base = Column(String(10), nullable=False, default="USD")
    actualizado_en = Column(DateTime, server_default=func.now(), onupdate=func.now())


class MonedaTasa(Base):
    __tablename__ = "monedas_tasas"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    moneda_origen = Column(String(10), nullable=False, index=True)
    moneda_destino = Column(String(10), nullable=False, index=True)
    tasa = Column(Float, nullable=False, default=1.0)
    fuente = Column(String(80), nullable=False, default="manual")
    vigente_desde = Column(DateTime, server_default=func.now())
    vigente_hasta = Column(DateTime, nullable=True)
    activa = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime, server_default=func.now())


class InsumoCategoria(Base):
    __tablename__ = "insumo_categorias"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    codigo = Column(String(50), nullable=False)
    nombre = Column(String(120), nullable=False)
    orden = Column(Integer, nullable=False, default=0, server_default="0")
    activa = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime, server_default=func.now())

    __table_args__ = (
        UniqueConstraint("tenant_id", "codigo", name="uq_insumo_cat_tenant_codigo"),
    )


class Insumo(Base):
    __tablename__ = "insumos"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    categoria_id = Column(
        Integer, ForeignKey("insumo_categorias.id", ondelete="SET NULL"), nullable=True, index=True
    )
    sku = Column(String(80), nullable=False, index=True)
    nombre = Column(String(200), nullable=False)
    descripcion = Column(Text, nullable=False, default="")
    foto_url = Column(Text, nullable=False, default="")
    referencia_url = Column(Text, nullable=False, default="")
    proveedor = Column(String(160), nullable=False, default="")
    unidad_base = Column(String(24), nullable=False, default="und")
    unidad_compra = Column(String(24), nullable=False, default="und")
    factor_conversion = Column(Float, nullable=False, default=1.0, server_default="1")
    activo = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime, server_default=func.now())
    actualizado_en = Column(DateTime, server_default=func.now(), onupdate=func.now())

    categoria = relationship("InsumoCategoria")
    precios = relationship(
        "InsumoPrecio",
        back_populates="insumo",
        cascade="all, delete-orphan",
        order_by="desc(InsumoPrecio.id)",
    )

    __table_args__ = (
        UniqueConstraint("tenant_id", "sku", name="uq_insumo_tenant_sku"),
    )


class InsumoPrecio(Base):
    __tablename__ = "insumo_precios"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    insumo_id = Column(
        Integer, ForeignKey("insumos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    moneda = Column(String(10), nullable=False, default="USD")
    precio_compra = Column(Float, nullable=False, default=0.0)
    precio_base = Column(Float, nullable=False, default=0.0)
    vigente_desde = Column(DateTime, server_default=func.now())
    vigente_hasta = Column(DateTime, nullable=True)
    observaciones = Column(Text, nullable=False, default="")
    creado_en = Column(DateTime, server_default=func.now())

    insumo = relationship("Insumo", back_populates="precios")


class ReglaConsumo(Base):
    __tablename__ = "reglas_consumo"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    nombre = Column(String(200), nullable=False)
    objetivo_categoria = Column(String(60), nullable=False, index=True)
    objetivo_tipo_id = Column(Integer, nullable=True, index=True)
    insumo_id = Column(
        Integer, ForeignKey("insumos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    base_calculo = Column(String(40), nullable=False, default="por_unidad")
    cantidad_por_base = Column(Float, nullable=False, default=1.0)
    etiqueta_aplicacion = Column(String(200), nullable=False, default="")
    merma_pct = Column(Float, nullable=False, default=0.0, server_default="0")
    aplica_estado = Column(String(30), nullable=False, default="todos")
    activo = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime, server_default=func.now())

    insumo = relationship("Insumo")

    __table_args__ = (
        Index("ix_regla_tenant_cat_tipo", "tenant_id", "objetivo_categoria", "objetivo_tipo_id"),
    )


class DocumentoPlantilla(Base):
    __tablename__ = "documento_plantillas"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    tipo_documento = Column(String(40), nullable=False, index=True)
    nombre = Column(String(160), nullable=False)
    predeterminada = Column(Boolean, nullable=False, default=False, server_default="0")
    config_json = Column(JSON, nullable=False, default=dict)
    creado_en = Column(DateTime, server_default=func.now())
    actualizado_en = Column(DateTime, server_default=func.now(), onupdate=func.now())


class Cotizacion(Base):
    __tablename__ = "cotizaciones"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    codigo = Column(String(50), nullable=False, index=True)
    version = Column(Integer, nullable=False, default=1, server_default="1")
    titulo = Column(String(200), nullable=False, default="Cotización de zona")
    estado = Column(String(30), nullable=False, default="borrador")
    poligono_geojson = Column(JSON, nullable=True)
    area_m2 = Column(Float, nullable=False, default=0.0)
    perimetro_m = Column(Float, nullable=False, default=0.0)
    alcance_filtro = Column(String(30), nullable=False, default="todo")
    merma_global_pct = Column(Float, nullable=False, default=0.0)
    moneda_visualizacion = Column(String(10), nullable=False, default="USD")
    tasa_snapshot = Column(JSON, nullable=False, default=dict)
    subtotal = Column(Float, nullable=False, default=0.0)
    impuesto_pct = Column(Float, nullable=False, default=0.0)
    total = Column(Float, nullable=False, default=0.0)
    resumen_poligono_json = Column(JSON, nullable=False, default=dict)
    plantilla_id = Column(
        Integer, ForeignKey("documento_plantillas.id", ondelete="SET NULL"), nullable=True
    )
    notas = Column(Text, nullable=False, default="")
    creado_por = Column(String(120), nullable=False, default="")
    creado_en = Column(DateTime, server_default=func.now())

    lineas = relationship(
        "CotizacionLinea",
        back_populates="cotizacion",
        cascade="all, delete-orphan",
        order_by="CotizacionLinea.orden.asc(), CotizacionLinea.id.asc()",
    )


class CotizacionLinea(Base):
    __tablename__ = "cotizacion_lineas"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    cotizacion_id = Column(
        Integer, ForeignKey("cotizaciones.id", ondelete="CASCADE"), nullable=False, index=True
    )
    insumo_id = Column(
        Integer, ForeignKey("insumos.id", ondelete="SET NULL"), nullable=True
    )
    categoria_snapshot = Column(String(120), nullable=False, default="General")
    sku_snapshot = Column(String(80), nullable=False, default="")
    nombre_snapshot = Column(String(200), nullable=False)
    unidad_snapshot = Column(String(24), nullable=False, default="und")
    cantidad_base = Column(Float, nullable=False, default=0.0)
    merma_pct = Column(Float, nullable=False, default=0.0)
    cantidad_final = Column(Float, nullable=False, default=0.0)
    precio_unitario_snapshot = Column(Float, nullable=False, default=0.0)
    moneda_origen = Column(String(10), nullable=False, default="USD")
    subtotal_visualizacion = Column(Float, nullable=False, default=0.0)
    origen_regla_json = Column(JSON, nullable=False, default=dict)
    es_manual = Column(Boolean, nullable=False, default=False, server_default="0")
    orden = Column(Integer, nullable=False, default=0, server_default="0")

    cotizacion = relationship("Cotizacion", back_populates="lineas")
