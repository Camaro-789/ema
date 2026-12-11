"""OLT/ONT: inventario de ONUs y alarmas (Fase D)."""
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, func

from app.database import Base


class OltOnu(Base):
    __tablename__ = "ftth_olt_onus"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(Integer, nullable=False, index=True)
    elemento_id = Column(
        Integer,
        ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    serial = Column(String(80), nullable=False, index=True)
    mac = Column(String(40), nullable=True)
    modelo = Column(String(80), nullable=True)
    estado = Column(String(20), nullable=False, default="activo", index=True)
    potencia_dbm = Column(Float, nullable=True)
    puerto_pon = Column(String(40), nullable=True)
    cliente_id = Column(Integer, nullable=True)
    actualizado_en = Column(DateTime, nullable=False, server_default=func.now(), onupdate=func.now())


class OltAlarma(Base):
    __tablename__ = "ftth_olt_alarmas"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(Integer, nullable=False, index=True)
    elemento_id = Column(
        Integer,
        ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    tipo = Column(String(60), nullable=False)
    severidad = Column(String(20), nullable=False, default="aviso", index=True)
    mensaje = Column(String(300), nullable=False)
    activa = Column(Boolean, nullable=False, default=True, index=True)
    creada_en = Column(DateTime, nullable=False, server_default=func.now())
    reconocida_en = Column(DateTime, nullable=True)
