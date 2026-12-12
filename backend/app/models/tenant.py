"""Empresas (tenants) de la plataforma multiempresa (Fase E)."""
from sqlalchemy import Boolean, Column, DateTime, Integer, String, func

from app.database import Base


class Tenant(Base):
    __tablename__ = "tenants"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(120), nullable=False)
    activo = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime, server_default=func.now())


class ApiKey(Base):
    """Clave de API por empresa. Se guarda el hash; el texto se muestra una vez."""
    __tablename__ = "api_keys"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, index=True, server_default="1")
    nombre = Column(String(120), nullable=False)
    prefijo = Column(String(16), nullable=False, unique=True, index=True)
    hash = Column(String(64), nullable=False, unique=True, index=True)
    rol = Column(String(30), nullable=False, default="lectura", server_default="lectura")
    activo = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime, server_default=func.now())
    ultimo_uso = Column(DateTime, nullable=True)
