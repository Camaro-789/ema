"""Secuencias de numeración por proyecto y tipo (FtthSecuencia)."""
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


from app.models.ftth_logica_mod.normalizacion import _to_int

class FtthSecuencia(Base):
    """
    Contador ATÓMICO del correlativo visible de los objetos, por proyecto y clave.

    El número que ve el usuario («#41») NO es el id: es un correlativo POR TIPO de
    objeto que se separa entre sí (40 cajas → la próxima caja es la 41; 60 mangas →
    la próxima manga la 61). El id interno sigue siendo único y global.

    Por qué un contador en tabla y no `MAX(numero) + 1` al guardar: si dos personas
    crean el mismo tipo de objeto a la vez, ambas leerían el mismo MAX antes de que
    la otra guarde y saldrían dos objetos con el mismo número. Aquí el incremento es
    un `UPDATE ... ultimo = ultimo + 1` que bloquea la fila hasta el commit, así que
    el reparto es seguro incluso con creaciones simultáneas (vale igual para SQLite
    y para PostgreSQL; no hay que crear secuencias nativas por tipo).
    """

    __tablename__ = "ftth_secuencias"
    tenant_id = Column(Integer, nullable=True, index=True, server_default="1")

    id = Column(Integer, primary_key=True, index=True)
    proyecto_id = Column(
        Integer, ForeignKey("map_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Clave del contador: la CATEGORÍA del objeto (poste, cajanap, manga, cables…)
    clave = Column(String(60), nullable=False)
    ultimo = Column(Integer, nullable=False, default=0)

    __table_args__ = (
        UniqueConstraint("proyecto_id", "clave", name="uq_ftth_secuencia"),
    )


def numerar_objetos_sin_numero(db, proyecto_id: int, clave: str) -> int:
    """
    Da número a los objetos YA creados de esa clave que todavía no lo tengan (por
    id ascendente, saltando los números ya usados) y devuelve el último asignado.

    Es lo que hace que un proyecto que ya venía funcionando siga la cuenta: si ya
    hay 40 cajas sin número, quedan 1..40 y la próxima caja será la 41.
    """
    import app.models.ftth_models as fisicos  # local: evita dependencias cruzadas

    filas = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == proyecto_id,
            fisicos.FtthElemento.categoria == clave,
        )
        .order_by(fisicos.FtthElemento.id)
        .all()
    )
    numeros = [
        _to_int((el.propiedades_instancia or {}).get("numero")) for el in filas
    ]
    usados = {n for n in numeros if n}
    ultimo = max(usados) if usados else 0

    for el, numero in zip(filas, numeros):
        if numero:
            continue
        ultimo += 1
        while ultimo in usados:      # nunca se reparte un número ya usado
            ultimo += 1
        usados.add(ultimo)
        props = dict(el.propiedades_instancia or {})
        props["numero"] = ultimo
        el.propiedades_instancia = props
    return ultimo


def numerar_objetos_sin_numero_por_tipo(db, proyecto_id: int, tipo_id: int) -> int:
    """Da número visible a los elementos existentes de una PLANTILLA que aún
    no lo tengan (por id ascendente, sin repetir números de ese tipo).

    La secuencia visible es por plantilla/tipo: «Poste 8 m #1, #2…» y
    «Poste 12 m #1, #2…» son contadores independientes dentro de la rama.
    """
    import app.models.ftth_models as fisicos  # local: evita dependencias cruzadas

    filas = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == proyecto_id,
            fisicos.FtthElemento.tipo_id == int(tipo_id),
        )
        .order_by(fisicos.FtthElemento.id)
        .all()
    )
    numeros = [
        _to_int((el.propiedades_instancia or {}).get("numero")) for el in filas
    ]
    usados = {n for n in numeros if n}
    ultimo = max(usados) if usados else 0

    for el, numero in zip(filas, numeros):
        if numero:
            continue
        ultimo += 1
        while ultimo in usados:
            ultimo += 1
        usados.add(ultimo)
        props = dict(el.propiedades_instancia or {})
        props["numero"] = ultimo
        el.propiedades_instancia = props
    return ultimo


def clave_secuencia_tipo(tipo_id: int) -> str:
    """Clave del contador visible de una plantilla/tipo."""
    return f"tipo:{int(tipo_id)}"


def _clave_secuencia_tipo(tipo_id: int) -> str:
    return clave_secuencia_tipo(tipo_id)


def _crear_fila_secuencia(db, proyecto_id: int, clave: str, inicial: int):
    import app.models.ftth_models as fisicos  # noqa: F401  (asegura el mapeo)

    filtro = (
        db.query(FtthSecuencia)
        .filter(FtthSecuencia.proyecto_id == proyecto_id, FtthSecuencia.clave == clave)
    )
    fila = filtro.first()
    if fila is not None:
        return fila
    try:
        # SAVEPOINT: si otra petición creó la fila en paralelo, solo se pierde esto
        with db.begin_nested():
            fila = FtthSecuencia(proyecto_id=proyecto_id, clave=clave, ultimo=inicial)
            db.add(fila)
            db.flush()
    except IntegrityError:
        fila = filtro.first()
        if fila is None:
            raise
    return fila


def _fila_secuencia(db, proyecto_id: int, clave: str):
    """Fila del contador de (proyecto, clave), creándola con el valor inicial si falta."""
    inicial = numerar_objetos_sin_numero(db, proyecto_id, clave)
    return _crear_fila_secuencia(db, proyecto_id, clave, inicial)


def _fila_secuencia_tipo(db, proyecto_id: int, tipo_id: int):
    """Contador atómico por (proyecto, plantilla/tipo)."""
    clave = _clave_secuencia_tipo(tipo_id)
    import app.models.ftth_models as fisicos  # noqa: F401

    filtro = (
        db.query(FtthSecuencia)
        .filter(FtthSecuencia.proyecto_id == proyecto_id, FtthSecuencia.clave == clave)
    )
    fila = filtro.first()
    if fila is not None:
        return fila
    inicial = numerar_objetos_sin_numero_por_tipo(db, proyecto_id, tipo_id)
    return _crear_fila_secuencia(db, proyecto_id, clave, inicial)


def _siguiente_numero_con_fila(db, fila) -> int:
    db.execute(
        update(FtthSecuencia)
        .where(FtthSecuencia.id == fila.id)
        .values(ultimo=FtthSecuencia.ultimo + 1)
    )
    db.flush()
    db.refresh(fila)
    return int(fila.ultimo or 1)


def siguiente_numero(db, proyecto_id: int, clave: str) -> int:
    """
    Siguiente correlativo visible de (proyecto, clave), repartido de forma ATÓMICA.

    Es un `UPDATE ... ultimo = ultimo + 1` sobre una fila con UNIQUE(proyecto_id,
    clave): la fila queda bloqueada hasta el commit, así que dos creaciones a la vez
    NUNCA obtienen el mismo número (no hay ventana entre leer y escribir).
    """
    return _siguiente_numero_con_fila(db, _fila_secuencia(db, proyecto_id, clave))


def siguiente_numero_tipo(db, proyecto_id: int, tipo_id: int) -> int:
    """Siguiente correlativo visible para una PLANTILLA/TIPO concreto (atómico).

    Cada tipo tiene su propia secuencia («Poste 8 m» independiente de «Poste 12 m»).
    Al cambiar un elemento de tipo, se llama aquí para incorporarlo al contador de
    la nueva plantilla sin repetir números.
    """
    return _siguiente_numero_con_fila(db, _fila_secuencia_tipo(db, proyecto_id, tipo_id))


