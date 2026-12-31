from sqlalchemy import Column, Integer, String, Float, ForeignKey, JSON, Text, Boolean, DateTime, func
from sqlalchemy.orm import relationship, backref
from app.database import Base

class FtthTipo(Base):
    """
    Catálogo unificado de Tipos de Elementos FTTH.
    Almacena las plantillas (Poste, Manga, Ducto, etc.) con sus campos dinámicos.
    """
    __tablename__ = "ftth_tipos"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    categoria = Column(String(50), nullable=False, index=True) # poste, manga, ducto, luminaria, odf, olt, cajanap, splitter
    
    # Campos base solicitados
    nombre_id = Column(String(100), nullable=False)
    color_mapa = Column(String(20), nullable=True, default="#3388ff")
    foto = Column(Text, nullable=True) # url o b64
    observaciones = Column(Text, nullable=True)
    
    # Campos dinámicos específicos (material, tipo_poste, puertos, etc.)
    propiedades = Column(JSON, nullable=False, default={})

class FtthElemento(Base):
    """
    Instancias unificadas de Elementos FTTH ubicados en el mapa.
    """
    __tablename__ = "ftth_elementos"

    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    tipo_id = Column(Integer, ForeignKey("ftth_tipos.id", ondelete="CASCADE"), nullable=False, index=True)
    categoria = Column(String(50), nullable=False, index=True)

    # Concurrencia optimista por contenedor (Fase 2.4, columna aditiva).
    # Sube en cada escritura; el cliente manda `base_revision` y recibe 409 si no
    # coincide con la vigente.
    revision = Column(Integer, nullable=False, default=0, server_default="0")
    
    # Datos espaciales
    lat = Column(Float, nullable=True)
    lon = Column(Float, nullable=True)
    coords_json = Column(JSON, nullable=True) # Para ductos/lineas
    
    # Poste de referencia (para cajas, mangas, etc. que cuelgan de un poste)
    poste_ref_id = Column(Integer, ForeignKey("ftth_elementos.id", ondelete="SET NULL"), nullable=True, index=True)

    # Cable: extremos lógicos (A y B) - referencias a otros elementos (ODF, Caja NAP, Splitter, etc.)
    extremo_A_id = Column(Integer, ForeignKey("ftth_elementos.id", ondelete="SET NULL"), nullable=True, index=True)
    extremo_B_id = Column(Integer, ForeignKey("ftth_elementos.id", ondelete="SET NULL"), nullable=True, index=True)

    # Cable: reservas en metros por extremo
    reserva_A_m = Column(Float, nullable=True, default=0)
    reserva_B_m = Column(Float, nullable=True, default=0)

    # El estado particular de esta instancia (ej. puertos ocupados, estado actual)
    propiedades_instancia = Column(JSON, nullable=False, default={})

    # Relaciones
    tipo = relationship("FtthTipo")


class Carpeta(Base):
    __tablename__ = "ftth_carpetas"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")
    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=True, index=True)
    nombre = Column(String, index=True)
    carpeta_padre_id = Column(Integer, ForeignKey("ftth_carpetas.id", ondelete="CASCADE"), nullable=True)
    orden = Column(Integer, default=0)
    visible = Column(Boolean, default=True)

    subcarpetas = relationship("Carpeta", backref=backref("padre", remote_side="Carpeta.id"), cascade="all, delete-orphan")
    elementos = relationship("CarpetaElemento", back_populates="carpeta", cascade="all, delete-orphan")

class CarpetaElemento(Base):
    """
    Relación N:M entre Carpetas y Elementos FTTH unificados.
    """
    __tablename__ = "ftth_carpeta_elementos"
    id = Column(Integer, primary_key=True, index=True)
    carpeta_id = Column(Integer, ForeignKey("ftth_carpetas.id", ondelete="CASCADE"), index=True)
    elemento_id = Column(Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), index=True)
    orden = Column(Integer, nullable=False, default=0, server_default="0")
    
    carpeta = relationship("Carpeta", back_populates="elementos")
    elemento = relationship("FtthElemento")


class FtthEtiqueta(Base):
    __tablename__ = "ftth_etiquetas"
    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, default=1)
    grupo = Column(String(50), nullable=False, default="general", index=True)
    nombre = Column(String(100), nullable=False, index=True)
    color = Column(String(20), nullable=True, default="#0284c7")
    creado_en = Column(DateTime, server_default=func.now())


class FtthColor(Base):
    __tablename__ = "ftth_colores"
    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, nullable=False, default=1, server_default="1", index=True)
    proyecto_id = Column(Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, default=1)
    nombre = Column(String(100), nullable=False, index=True)
    hex = Column(String(20), nullable=False, default="#000000")
    creado_en = Column(DateTime, server_default=func.now())
