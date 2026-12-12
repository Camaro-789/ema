"""Webhooks salientes por empresa (Fase E / integraciones)."""
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, JSON, String, Text, func

from app.database import Base


class Webhook(Base):
    __tablename__ = "webhooks"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, index=True, server_default="1")
    nombre = Column(String(120), nullable=False)
    url = Column(String(500), nullable=False)
    secreto = Column(String(100), nullable=True)
    eventos = Column(Text, nullable=False, default="[]")
    activo = Column(Boolean, nullable=False, default=True, server_default="1")
    creado_en = Column(DateTime, server_default=func.now())


class WebhookEvento(Base):
    __tablename__ = "webhook_eventos"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, index=True, server_default="1")
    webhook_id = Column(
        Integer, ForeignKey("webhooks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    evento = Column(String(80), nullable=False, index=True)
    payload = Column(JSON, nullable=False, default={})
    estado = Column(String(20), nullable=False, default="pendiente", server_default="pendiente", index=True)
    intentos = Column(Integer, nullable=False, default=0, server_default="0")
    ultimo_error = Column(String(300), nullable=True)
    creado_en = Column(DateTime, server_default=func.now())
    enviado_en = Column(DateTime, nullable=True)
