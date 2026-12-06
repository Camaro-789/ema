import os
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.domain.trazabilidad_optica import trazar_hilo, trazar_continuidad_externa
from app.models.ftth_logica import FtthCableFibra


def _exigir_escenario_real(db):
    """Estos tests usan datos históricos de la BD real.

    Si el usuario limpió el proyecto (por ejemplo, borró todos los elementos de
    `sasa`), las fibras 439/144 ya no existen. En ese caso el test se omite:
    no tiene sentido fallar por datos que el operador borró a propósito.
    """
    presentes = {
        fila[0]
        for fila in db.query(FtthCableFibra.id).filter(
            FtthCableFibra.id.in_((439, 144))
        ).all()
    }
    if presentes != {439, 144}:
        pytest.skip("La BD real ya no contiene el escenario histórico (fibras 439/144)")


def test_trazar_hilo_multisalto():
    # Probar sobre la base del proyecto real si existe
    db_path = os.path.abspath("backend/tachira_maps.db")
    if not os.path.exists(db_path):
        pytest.skip("Base real no disponible")
    engine = create_engine(f"sqlite:///{db_path}")
    Session = sessionmaker(bind=engine)
    db = Session()
    try:
        _exigir_escenario_real(db)
        # Hilo 439 (Cable 143 ADSS 12H) en Caja 144
        # Debe llegar hasta Armario 130 a través de la fusión en Caja 137 con Cable 136
        traza = trazar_hilo(db, 439, 144)
        assert traza is not None, "La traza óptica debe encontrar el camino"
        assert traza["origen_tipo"] == "OLT"
        assert traza["origen_nodo_id"] == 130
        assert 136 in traza["cable_ids"], "Debe contener el cable 136 (DROP 2 HILOS al armario)"
        assert 143 in traza["cable_ids"], "Debe contener el cable 143 (ADSS 12H)"
        assert 137 in traza["nodos_ids"], "Debe cruzar por Caja 137"
        assert 130 in traza["nodos_ids"], "Debe llegar al Armario 130"
    finally:
        db.close()


def test_trazar_continuidad_externa():
    db_path = os.path.abspath("backend/tachira_maps.db")
    if not os.path.exists(db_path):
        pytest.skip("Base real no disponible")
    engine = create_engine(f"sqlite:///{db_path}")
    Session = sessionmaker(bind=engine)
    db = Session()
    try:
        _exigir_escenario_real(db)
        cont = trazar_continuidad_externa(db, 439, 144)
        assert cont is not None
        assert 136 in cont["cable_ids"]
        assert 143 in cont["cable_ids"]
        assert 130 in cont["nodos_ids"]
        assert 137 in cont["nodos_ids"]
        assert 144 in cont["nodos_ids"]
    finally:
        db.close()
