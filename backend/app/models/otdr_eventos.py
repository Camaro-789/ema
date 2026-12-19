"""Eventos / incidencias localizadas con OTDR (fallas, cortes, degradaciones).

Cada evento guarda la geometría exacta de la falla, la distancia medida, la
atenuación estimada, las referencias del mapa (extremos del cable, postes
cercanos y ruta recorrida) y un estado operativo para despacho y seguimiento.
La futura app móvil consume esta tabla a través de `/api/otdr/eventos`.
"""
from sqlalchemy import (
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)

from app.database import Base


class EventoOtdr(Base):
    __tablename__ = "ftth_eventos_otdr"
    __table_args__ = (
        UniqueConstraint("proyecto_id", "codigo", name="uq_evento_otdr_proyecto_codigo"),
    )

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(
        Integer,
        ForeignKey("map_projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    codigo = Column(String(40), nullable=False, index=True)

    # Evento medido
    cable_id = Column(
        Integer,
        ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
        nullable=True,
    )
    cable_nombre = Column(String(200), nullable=False)
    tipo = Column(String(40), nullable=False, default="posible_falla_corte", server_default="posible_falla_corte")
    severidad = Column(String(20), nullable=False, default="alta", server_default="alta")
    estado = Column(String(24), nullable=False, default="abierto", server_default="abierto", index=True)
    distancia_m = Column(Float, nullable=False)
    longitud_cable_m = Column(Float, nullable=True)
    lat = Column(Float, nullable=False)
    lon = Column(Float, nullable=False)
    atenuacion_estimada_db = Column(Float, nullable=False, default=0.0, server_default="0")
    ubicacion_descripcion = Column(Text, nullable=True)

    # Referencias del mapa y trazado de la medición (JSON serializado)
    poste_prev_id = Column(
        Integer,
        ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
        nullable=True,
    )
    poste_next_id = Column(
        Integer,
        ForeignKey("ftth_elementos.id", ondelete="SET NULL"),
        nullable=True,
    )
    referencia_json = Column(Text, nullable=False, default="{}", server_default="{}")
    ruta_json = Column(Text, nullable=False, default="[]", server_default="[]")

    origen = Column(String(30), nullable=False, default="otdr", server_default="otdr")
    notas = Column(Text, nullable=True)
    responsable = Column(String(120), nullable=True)
    creado_por = Column(String(120), nullable=True)
    creado_en = Column(DateTime, nullable=False, server_default=func.now())
    actualizado_en = Column(DateTime, nullable=False, server_default=func.now(), onupdate=func.now())
