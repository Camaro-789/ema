"""Modelos de reportes programados (Fase B)."""
from sqlalchemy import Boolean, Column, DateTime, Integer, String, func

from app.database import Base


class ReporteProgramado(Base):
    """Configuración de un reporte que se regenera cada cierto tiempo."""

    __tablename__ = "ftth_reportes_programados"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(Integer, nullable=False, index=True)
    nombre = Column(String(120), nullable=False, default="Reporte de red")
    formato = Column(String(10), nullable=False, default="xlsx")
    frecuencia = Column(String(20), nullable=False, default="diaria")
    activo = Column(Boolean, nullable=False, default=True)
    proxima_ejecucion = Column(DateTime, nullable=True)
    ultima_ejecucion = Column(DateTime, nullable=True)
    ultimo_archivo = Column(String(500), nullable=True)
    creado_en = Column(DateTime, nullable=False, server_default=func.now())
