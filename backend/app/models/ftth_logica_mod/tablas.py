"""Modelos ORM SQLAlchemy de la capa lógica FTTH."""
from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    ForeignKey,
    UniqueConstraint,
    Index,
    JSON,
    Text,
    DateTime,
    cast,
)
from sqlalchemy import func
from sqlalchemy import update
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
import math
import re

from app.database import Base



class FtthCableTubo(Base):
    """Tubo holgado (loose tube) dentro de un cable."""

    __tablename__ = "ftth_cable_tubos"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    elemento_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    tubo_no = Column(Integer, nullable=False)              # 1..n
    color = Column(String(20), nullable=True)              # nombre TIA-598
    color_hex = Column(String(9), nullable=True)           # hex para la UI
    capacidad_fibras = Column(Integer, nullable=True, default=12)
    etiqueta = Column(String(100), nullable=True)

    __table_args__ = (
        UniqueConstraint("elemento_id", "tubo_no", name="uq_ftth_cable_tubo_no"),
    )


class FtthCableFibra(Base):
    """Hilo (fibra individual) dentro de un tubo de un cable."""

    __tablename__ = "ftth_cable_fibras"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    elemento_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    tubo_id = Column(
        Integer, ForeignKey("ftth_cable_tubos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hilo_no_en_tubo = Column(Integer, nullable=False)      # 1..fibras por loose
    hilo_global_no = Column(Integer, nullable=False)       # 1..total de hilos del cable
    color = Column(String(20), nullable=True)              # nombre TIA-598
    color_hex = Column(String(9), nullable=True)
    estado = Column(String(20), nullable=False, default="libre", index=True)
    perfil = Column(String(30), nullable=True)             # G.652D, G.657A2...

    __table_args__ = (
        UniqueConstraint("tubo_id", "hilo_no_en_tubo", name="uq_ftth_fibra_en_tubo"),
        UniqueConstraint("elemento_id", "hilo_global_no", name="uq_ftth_fibra_global"),
        Index("ix_ftth_fibra_proyecto_estado", "proyecto_id", "estado"),
    )


class FtthFibraExtremo(Base):
    """
    Extremo (A / B) de un hilo: dónde termina físicamente.

    Los extremos son los puntos donde vive la conectividad (empalmes y conexiones
    de fases posteriores). Es el ancla que permite recorrer el camino lógico
    sin depender de la geometría.

    Nota: `tramo_id` y `bandeja_id` se incorporarán (ALTER TABLE ADD COLUMN, aditivo)
    cuando existan las tablas `ftth_cable_tramos` (F2.5) y `ftth_bandejas` (F3).
    """

    __tablename__ = "ftth_fibra_extremos"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    fibra_id = Column(
        Integer, ForeignKey("ftth_cable_fibras.id", ondelete="CASCADE"), nullable=False, index=True
    )
    extremo = Column(String(1), nullable=False)            # 'A' o 'B'
    nodo_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="SET NULL"), nullable=True, index=True
    )
    holgura_m = Column(Float, nullable=True)

    __table_args__ = (
        UniqueConstraint("fibra_id", "extremo", name="uq_ftth_fibra_extremo"),
    )


# ─────────────────────────────────────────────────────────────────────────────
# F3 — Interior del nodo: bandejas, dispositivos y puertos
# ─────────────────────────────────────────────────────────────────────────────

class FtthBandeja(Base):
    """Bandeja de empalme dentro de un nodo (caja, manga, ODF, armario)."""

    __tablename__ = "ftth_bandejas"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    elemento_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    bandeja_no = Column(Integer, nullable=False)
    tipo = Column(String(20), nullable=False, default="empalme")   # empalme|paso|splitter|mixta
    slots = Column(Integer, nullable=True, default=12)
    etiqueta = Column(String(100), nullable=True)

    __table_args__ = (
        UniqueConstraint("elemento_id", "bandeja_no", name="uq_ftth_bandeja_no"),
    )


class FtthDispositivo(Base):
    """
    Aparato instalado dentro de un nodo: splitter, adaptador, WDM, pigtail, switch.

    `tipo_id` reutiliza el catálogo de plantillas existente (ftth_tipos) para no
    duplicar la definición del splitter (relacion_division, entradas, salidas).
    """

    __tablename__ = "ftth_dispositivos"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    elemento_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    bandeja_id = Column(
        Integer, ForeignKey("ftth_bandejas.id", ondelete="SET NULL"), nullable=True
    )
    tipo_id = Column(
        Integer, ForeignKey("ftth_tipos.id", ondelete="SET NULL"), nullable=True
    )
    tipo = Column(String(30), nullable=False, default="splitter")
    serie = Column(String(100), nullable=True)
    division = Column(String(20), nullable=True)        # 1x8, 1x16, 2x16...
    puertos_in = Column(Integer, nullable=True, default=1)
    puertos_out = Column(Integer, nullable=True, default=1)
    atenuacion_db = Column(Float, nullable=True)
    estado = Column(String(20), nullable=False, default="operativo")
    observaciones = Column(Text, nullable=True)
    propiedades = Column(JSON, nullable=True)
    creado_en = Column(DateTime, server_default=func.now())
    actualizado_en = Column(DateTime, server_default=func.now(), onupdate=func.now())


class FtthPuerto(Base):
    """Puerto direccionable de un dispositivo (IN / OUT / BIDI)."""

    __tablename__ = "ftth_puertos"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    dispositivo_id = Column(
        Integer, ForeignKey("ftth_dispositivos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Denormalizado: permite listar los puertos de una caja sin joins
    elemento_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    direccion = Column(String(4), nullable=False)       # IN | OUT | BIDI
    puerto_no = Column(Integer, nullable=False)
    tipo_conector = Column(String(20), nullable=True)   # SC/APC, SC/UPC, LC/APC...
    estado = Column(String(20), nullable=False, default="libre")
    etiqueta = Column(String(100), nullable=True)
    propiedades = Column(JSON, nullable=True)

    __table_args__ = (
        UniqueConstraint("dispositivo_id", "direccion", "puerto_no", name="uq_ftth_puerto"),
        Index("ix_ftth_puerto_elemento_estado", "elemento_id", "estado"),
    )


class FtthEmpalme(Base):
    """
    Fusión (empalme) entre dos hilos dentro de un nodo — fase F4.

    El diagrama dibuja la continuidad de la fibra: los hilos que se empalman en
    una caja se unen aquí (hilo A ↔ hilo B) y ocupan una posición de una bandeja
    (`slot`). `tipo` distingue el modo de la operación que lo creó:

      · 'paso'     → el cable CONTINÚA: el hilo que llega se fusiona con el que
                     sigue (corte de paso, todas las fibras).
      · 'sangrado' → la fibra se PICÓ para derivarla: queda ABIERTA (sin hilo B)
                     y marcada, disponible para derivar aguas abajo.

    `fibra_a_id` es la mitad que LLEGA (entrada) y `fibra_b_id` la que SALE
    (salida); cuál es cuál lo decide el usuario al marcar el lado.
    """

    __tablename__ = "ftth_empalmes"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    nodo_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    bandeja_id = Column(
        Integer, ForeignKey("ftth_bandejas.id", ondelete="SET NULL"), nullable=True, index=True
    )
    slot = Column(Integer, nullable=True)
    fibra_a_id = Column(
        Integer, ForeignKey("ftth_cable_fibras.id", ondelete="CASCADE"), nullable=False, index=True
    )
    fibra_b_id = Column(
        Integer, ForeignKey("ftth_cable_fibras.id", ondelete="CASCADE"), nullable=True, index=True
    )
    puerto_id = Column(
        Integer, ForeignKey("ftth_puertos.id", ondelete="SET NULL"), nullable=True, index=True
    )
    tipo = Column(String(20), nullable=False, default="paso")   # paso | sangrado | conector
    extremo_a = Column(String(10), nullable=False, default="entrada")  # entrada | salida
    extremo_b = Column(String(10), nullable=False, default="salida")   # entrada | salida
    etiqueta = Column(String(100), nullable=True)
    propiedades = Column(JSON, nullable=True, default={})

    __table_args__ = (
        UniqueConstraint("nodo_id", "fibra_a_id", name="uq_ftth_empalme_hilo_a"),
    )


class FtthDiagramaPosicion(Base):
    """
    Posición de un aparato DENTRO del lienzo del diagrama de su nodo.

    Es solo orden visual: el usuario arrastra los splitters para acomodarlos y,
    al pulsar el disquete, el diagrama se guarda y vuelve a abrirse igual.

    `x` e `y` son píxeles del lienzo (no latitud/longitud): se guardan en el
    sistema de coordenadas de las columnas del diagrama, tal como lo pinta
    `frontend/js/ftth-diagrama.js`. Por eso esta tabla no es geometría del mapa
    y la capa física sigue intacta (docs/DISENO_CAPA_LOGICA.md §12).

    Una fila por aparato (`unique(dispositivo_id)`): sin fila, el diagrama usa
    su rejilla automática y no se escribe nada.
    """

    __tablename__ = "ftth_diagrama_posiciones"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    elemento_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    dispositivo_id = Column(
        Integer,
        ForeignKey("ftth_dispositivos.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    x = Column(Float, nullable=False, default=0.0)
    y = Column(Float, nullable=False, default=0.0)


# ─────────────────────────────────────────────────────────────────────────────
# Fase 2 — Operaciones idempotentes y metadatos de conexión
# ─────────────────────────────────────────────────────────────────────────────

class FtthOperacion(Base):
    """Operación de escritura idempotente (Fase 2.3, tabla aditiva).

    Toda escritura del módulo nativo llega con un `operation_id` (UUID). Si el
    mismo id vuelve a llegar (reintento del navegador, doble clic, red inestable),
    se devuelve el `resultado` ya guardado y NO se vuelve a escribir nada.

    `resultado` es el JSON de la respuesta original, para poder replicarla tal cual.
    """

    __tablename__ = "ftth_operaciones"

    id = Column(Integer, primary_key=True, index=True)
    operation_id = Column(String(36), nullable=False, unique=True, index=True)
    contenedor_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=True, index=True
    )
    tipo = Column(String(40), nullable=False)
    resultado = Column(Text, nullable=True)
    creado_en = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class FtthConexionMeta(Base):
    """Origen de señal y potencia TX de una conexión (Fase 2.5, tabla aditiva).

    Antes no existía: el HTML v25 calculaba la potencia en memoria y la perdía al
    recargar. `senal` solo admite ACCESO o ENLACE (lo valida la capa de dominio).

    Una fila puede colgar de un empalme (hilo↔hilo / hilo↔puerto) o directamente de
    un puerto o de un extremo de hilo cuando el origen es el propio elemento.
    """

    __tablename__ = "ftth_conexion_meta"

    id = Column(Integer, primary_key=True, index=True)
    contenedor_id = Column(
        Integer, ForeignKey("ftth_elementos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    empalme_id = Column(
        Integer, ForeignKey("ftth_empalmes.id", ondelete="CASCADE"), nullable=True, index=True
    )
    puerto_id = Column(
        Integer, ForeignKey("ftth_puertos.id", ondelete="SET NULL"), nullable=True, index=True
    )
    fibra_extremo_id = Column(
        Integer, ForeignKey("ftth_fibra_extremos.id", ondelete="CASCADE"),
        nullable=True, index=True,
    )
    origen_tipo = Column(String(40), nullable=True)   # PON | SFP | RJ45 | HILO
    senal = Column(String(10), nullable=True)         # ACCESO | ENLACE
    tx_dbm = Column(Float, nullable=True)
    nota = Column(String(300), nullable=True)
    creado_en = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

