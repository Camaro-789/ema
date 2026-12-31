"""Pruebas de idempotencia y reversibilidad de los índices de escalabilidad (0025)."""
from sqlalchemy import create_engine, inspect

from app import esquema
from app.database import Base
import app.models.ftth_models  # noqa: F401
import app.models.spatial  # noqa: F401


def _indices_por_tabla(engine) -> dict[str, set[str]]:
    insp = inspect(engine)
    return {
        tabla: {idx["name"].lower() for idx in insp.get_indexes(tabla)}
        for tabla in {t for t, _n, _d in esquema.INDICES_ESCALABILIDAD}
    }


def test_paso_indices_escalabilidad_crea_es_idempotente_y_revierte():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)

    # 1. Aplicar paso (coexiste con índices creados por SQLAlchemy metadata)
    esquema.paso_indices_escalabilidad(engine)
    tras_primera = _indices_por_tabla(engine)
    for tabla, nombre, _ddl in esquema.INDICES_ESCALABILIDAD:
        assert nombre.lower() in tras_primera[tabla], f"Falta índice {nombre} en {tabla}"

    # 2. Idempotencia en segunda ejecución
    esquema.paso_indices_escalabilidad(engine)
    tras_segunda = _indices_por_tabla(engine)
    assert tras_segunda == tras_primera

    # 3. Reversa limpia todos los índices agregados por el paso
    esquema.paso_indices_escalabilidad_reversa(engine)
    tras_reversa = _indices_por_tabla(engine)
    for tabla, nombre, _ddl in esquema.INDICES_ESCALABILIDAD:
        assert nombre.lower() not in tras_reversa[tabla], f"No se eliminó {nombre} de {tabla}"
