"""Operaciones de campo: cuadrillas y órdenes de trabajo (Fase C)."""
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)

from app.database import Base


class Cuadrilla(Base):
    __tablename__ = "ftth_cuadrillas"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(Integer, nullable=False, index=True)
    nombre = Column(String(120), nullable=False)
    lider = Column(String(120), nullable=True)
    integrantes = Column(Text, nullable=False, default="[]")  # JSON list[str]
    telefono = Column(String(40), nullable=True)
    activo = Column(Boolean, nullable=False, default=True)
    creado_en = Column(DateTime, nullable=False, server_default=func.now())


class OrdenTrabajo(Base):
    __tablename__ = "ftth_ordenes_trabajo"
    __table_args__ = (
        UniqueConstraint("proyecto_id", "codigo", name="uq_orden_proyecto_codigo"),
    )

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(Integer, nullable=False, index=True)
    codigo = Column(String(40), nullable=False, index=True)
    tipo = Column(String(30), nullable=False, default="instalacion")
    titulo = Column(String(200), nullable=False)
    descripcion = Column(Text, nullable=True)
    prioridad = Column(String(20), nullable=False, default="media", index=True)
    estado = Column(String(20), nullable=False, default="pendiente", index=True)
    cliente_id = Column(Integer, ForeignKey("ftth_clientes.id", ondelete="SET NULL"), nullable=True)
    elemento_id = Column(Integer, ForeignKey("ftth_elementos.id", ondelete="SET NULL"), nullable=True)
    cuadrilla_id = Column(Integer, ForeignKey("ftth_cuadrillas.id", ondelete="SET NULL"), nullable=True)
    fecha_programada = Column(DateTime, nullable=True)
    sla_horas = Column(Integer, nullable=False, default=24)
    fecha_creacion = Column(DateTime, nullable=False, server_default=func.now())
    fecha_inicio = Column(DateTime, nullable=True)
    fecha_cierre = Column(DateTime, nullable=True)
    checklist = Column(Text, nullable=False, default="[]")  # JSON list[{id,texto,hecho}]
    evidencias = Column(Text, nullable=False, default="[]")  # JSON list[{nombre,ruta,subido_en}]
    firma = Column(Text, nullable=True)  # data URL de la firma del cliente
    notas = Column(Text, nullable=True)
    creado_por = Column(String(120), nullable=True)
