"""Modelos de identidad y auditoría (Fase 1).

- `Usuario`: cuentas con rol, estado y hash de contraseña.
- `Auditoria`: registro de cambios de negocio (quién, qué, cuándo y desde dónde).

`tenant_id` queda preparado para SaaS multiempresa, pero en esta fase todas las
filas usan `1`. La separación real de datos por tenant se hará cuando el
producto lo requiera.
"""
from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text, func

from app.database import Base


class Usuario(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    username = Column(String(80), nullable=False, unique=True, index=True)
    email = Column(String(255), nullable=True)
    nombre = Column(String(120), nullable=True)
    password_hash = Column(String(255), nullable=False)
    rol = Column(String(30), nullable=False, default="lectura", index=True)
    activo = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    ultimo_acceso = Column(DateTime(timezone=True), nullable=True)


class Auditoria(Base):
    __tablename__ = "auditoria"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    usuario_id = Column(Integer, nullable=True, index=True)
    usuario_nombre = Column(String(120), nullable=True)
    accion = Column(String(80), nullable=False, index=True)
    entidad = Column(String(60), nullable=True, index=True)
    entidad_id = Column(String(60), nullable=True, index=True)
    metodo = Column(String(10), nullable=True)
    ruta = Column(String(300), nullable=True)
    estado = Column(Integer, nullable=True)
    ip = Column(String(60), nullable=True)
    detalle = Column(Text, nullable=True)
    creado_en = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)
