"""Empresas (tenants) de la plataforma multiempresa (Fase E)."""
from sqlalchemy import Boolean, Column, DateTime, Integer, String, func

from app.database import Base


class Tenant(Base):
    __tablename__ = "tenants"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(120), nullable=False)
    activo = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime, server_default=func.now())
