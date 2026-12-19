"""Modelos de clientes, contratos y ONT/ONU (Fase 2).

No se reutiliza la tabla legacy `clientes` (vacía y con otro contrato): se crea
un modelo nuevo con prefijo `ftth_`, igual que el resto del dominio.

`Ont.elemento_id` y `Ont.puerto_id` quedan preparados para la Fase 3, cuando se
asigne el puerto de CTO/splitter al cliente.
"""
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship

from app.database import Base


class Cliente(Base):
    __tablename__ = "ftth_clientes"
    __table_args__ = (
        UniqueConstraint("proyecto_id", "codigo", name="uq_ftth_clientes_proyecto_codigo"),
    )

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(
        Integer,
        ForeignKey("map_projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    codigo = Column(String(30), nullable=True, index=True)
    nombre = Column(String(160), nullable=False, index=True)
    documento = Column(String(60), nullable=True, index=True)
    telefono = Column(String(60), nullable=True)
    email = Column(String(255), nullable=True)
    direccion = Column(String(300), nullable=True)
    lat = Column(Float, nullable=True)
    lon = Column(Float, nullable=True)
    estado = Column(String(30), nullable=False, default="activo", index=True)
    # Estado de red OZMap (independiente del estado comercial `estado`):
    # implantado / certificado y status de conexión 0=OK, 1=ERROR.
    implantado = Column(Boolean, nullable=False, default=True, server_default="1")
    certificado = Column(Boolean, nullable=False, default=False, server_default="0")
    estado_conexion = Column(Integer, nullable=False, default=0, server_default="0")
    notas = Column(Text, nullable=True)
    creado_en = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    actualizado_en = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    contratos = relationship(
        "Contrato", back_populates="cliente", cascade="all, delete-orphan"
    )
    onts = relationship("Ont", back_populates="cliente", cascade="all, delete-orphan")
    puertos = relationship(
        "ClientePuerto", back_populates="cliente", cascade="all, delete-orphan"
    )


class Contrato(Base):
    __tablename__ = "ftth_contratos"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    cliente_id = Column(
        Integer,
        ForeignKey("ftth_clientes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    plan = Column(String(120), nullable=True)
    estado = Column(String(30), nullable=False, default="activo", index=True)
    fecha_alta = Column(Date, nullable=True)
    fecha_baja = Column(Date, nullable=True)
    precio = Column(Float, nullable=True)
    moneda = Column(String(10), nullable=False, default="USD")
    notas = Column(Text, nullable=True)
    creado_en = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    actualizado_en = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    cliente = relationship("Cliente", back_populates="contratos")


class Ont(Base):
    __tablename__ = "ftth_onts"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    cliente_id = Column(
        Integer,
        ForeignKey("ftth_clientes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    serie = Column(String(120), nullable=True, unique=True, index=True)
    modelo = Column(String(120), nullable=True)
    mac = Column(String(60), nullable=True, unique=True, index=True)
    estado = Column(String(30), nullable=False, default="instalada", index=True)
    potencia_dbm = Column(Float, nullable=True)
    elemento_id = Column(
        Integer,
        ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    puerto_id = Column(
        Integer,
        ForeignKey("ftth_puertos.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    notas = Column(Text, nullable=True)
    creado_en = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    actualizado_en = Column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    cliente = relationship("Cliente", back_populates="onts")


class ClientePuerto(Base):
    """Asignación/reserva de un puerto de CTO/splitter a un cliente.

    El puerto real vive en `ftth_puertos`. El índice único parcial de
    `ftth_cliente_puertos` impide dos asignaciones activas sobre el mismo
    puerto; al liberar se conserva la fila como historial.
    """
    __tablename__ = "ftth_cliente_puertos"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    cliente_id = Column(
        Integer,
        ForeignKey("ftth_clientes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    elemento_id = Column(
        Integer,
        ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    puerto_id = Column(
        Integer,
        ForeignKey("ftth_puertos.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    estado = Column(String(20), nullable=False, default="activa", index=True)
    fecha_asignacion = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    fecha_liberacion = Column(DateTime(timezone=True), nullable=True)
    notas = Column(Text, nullable=True)

    cliente = relationship("Cliente", back_populates="puertos")
    elemento = relationship("FtthElemento", foreign_keys=[elemento_id])
    puerto = relationship("FtthPuerto", foreign_keys=[puerto_id])
