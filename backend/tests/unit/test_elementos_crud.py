"""Pruebas unitarias de integridad de borrado en `app.models.ftth_logica_mod.elementos_crud`."""
from __future__ import annotations

import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.spatial import MapProject
import app.models.ftth_models as ftth_models
import app.models.ftth_logica as logica
import app.models.crm as crm
import app.models.otdr_eventos as otdr_models
import app.models.olt as olt_models  # noqa: F401  # asegura creación de tablas ftth_olt_* en metadata


@pytest.fixture
def db_session():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def _crear_proyecto_y_tipos(db):
    proy = MapProject(name="Proyecto Test Borrado")
    db.add(proy)
    db.flush()
    t_nap = ftth_models.FtthTipo(proyecto_id=proy.id, categoria="cajanap", nombre_id="NAP-TEST", propiedades={})
    t_cab = ftth_models.FtthTipo(
        proyecto_id=proy.id,
        categoria="cables",
        nombre_id="DROP-2H",
        propiedades={"estructura": "drop", "fibras": 2, "looses": 1, "fibrasLoose": 2},
    )
    t_pos = ftth_models.FtthTipo(proyecto_id=proy.id, categoria="poste", nombre_id="POSTE-TEST", propiedades={})
    db.add_all([t_nap, t_cab, t_pos])
    db.flush()
    return proy, t_nap, t_cab, t_pos


def test_borrar_elemento_y_puerto_aplica_set_null_y_conserva_historial(db_session):
    proy, t_nap, t_cab, t_pos = _crear_proyecto_y_tipos(db_session)

    poste_a = logica.crear_elemento_en_db(
        db_session, proyecto_id=proy.id, tipo_id=t_pos.id, categoria="poste", lat=7.770, lon=-72.230, commit=False
    )
    poste_b = logica.crear_elemento_en_db(
        db_session, proyecto_id=proy.id, tipo_id=t_pos.id, categoria="poste", lat=7.771, lon=-72.230, commit=False
    )
    caja = logica.crear_elemento_en_db(
        db_session, proyecto_id=proy.id, tipo_id=t_nap.id, categoria="cajanap", lat=7.770, lon=-72.231, commit=False
    )
    caja_b = logica.crear_elemento_en_db(
        db_session, proyecto_id=proy.id, tipo_id=t_nap.id, categoria="cajanap", lat=7.772, lon=-72.231, commit=False
    )
    cable = logica.crear_elemento_en_db(
        db_session,
        proyecto_id=proy.id,
        tipo_id=t_cab.id,
        categoria="cables",
        coords_json=[[-72.230, 7.770], [-72.230, 7.771]],
        commit=False,
    )

    disp = logica.FtthDispositivo(proyecto_id=proy.id, elemento_id=caja.id, tipo="splitter", division="1x2")
    disp_b = logica.FtthDispositivo(proyecto_id=proy.id, elemento_id=caja_b.id, tipo="splitter", division="1x2")
    db_session.add_all([disp, disp_b])
    db_session.flush()

    puerto_1 = logica.FtthPuerto(
        proyecto_id=proy.id, elemento_id=caja.id, dispositivo_id=disp.id, puerto_no=1, direccion="OUT", estado="ocupado"
    )
    puerto_2 = logica.FtthPuerto(
        proyecto_id=proy.id, elemento_id=caja_b.id, dispositivo_id=disp_b.id, puerto_no=1, direccion="OUT", estado="reservado"
    )
    cliente = crm.Cliente(proyecto_id=proy.id, nombre="Cliente Historial", estado="activo")
    db_session.add_all([puerto_1, puerto_2, cliente])
    db_session.flush()

    asig_elem = crm.ClientePuerto(
        cliente_id=cliente.id, elemento_id=caja.id, puerto_id=puerto_1.id, estado="activa"
    )
    asig_puerto = crm.ClientePuerto(
        cliente_id=cliente.id, elemento_id=caja_b.id, puerto_id=puerto_2.id, estado="reservada"
    )
    ev_cable = otdr_models.EventoOtdr(
        proyecto_id=proy.id,
        codigo="EV-OTDR-CABLE",
        cable_id=cable.id,
        cable_nombre="Cable 1",
        distancia_m=42.0,
        lat=7.7705,
        lon=-72.230,
    )
    ev_postes = otdr_models.EventoOtdr(
        proyecto_id=proy.id,
        codigo="EV-OTDR-POSTES",
        cable_id=None,
        cable_nombre="Cable 1",
        distancia_m=55.0,
        lat=7.7706,
        lon=-72.230,
        poste_prev_id=poste_a.id,
        poste_next_id=poste_b.id,
    )
    db_session.add_all([asig_elem, asig_puerto, ev_cable, ev_postes])
    db_session.flush()

    asig_elem_id = asig_elem.id
    asig_puerto_id = asig_puerto.id
    ev_cable_id = ev_cable.id
    ev_postes_id = ev_postes.id

    # 1. Borrar elemento con puerto asignado -> SET NULL + liberada, sin DELETE
    logica.borrar_hijos_del_elemento(db_session, caja.id)
    db_session.delete(caja)
    db_session.flush()

    # 2. Liberar referencias al borrar un puerto suelto -> SET NULL + liberada, sin DELETE
    logica.liberar_referencias_del_puerto(db_session, puerto_2.id)
    db_session.delete(puerto_2)
    db_session.flush()

    # 3. Borrar cable y postes vinculados a eventos OTDR -> SET NULL en cable_id y poste_*_id
    for elem in (cable, poste_a, poste_b):
        logica.borrar_hijos_del_elemento(db_session, elem.id)
        db_session.delete(elem)
    db_session.flush()
    db_session.expire_all()

    fila_asig_elem = db_session.get(crm.ClientePuerto, asig_elem_id)
    assert fila_asig_elem is not None
    assert fila_asig_elem.elemento_id is None
    assert fila_asig_elem.puerto_id is None
    assert fila_asig_elem.estado == "liberada"
    assert fila_asig_elem.fecha_liberacion is not None

    fila_asig_puerto = db_session.get(crm.ClientePuerto, asig_puerto_id)
    assert fila_asig_puerto is not None
    assert fila_asig_puerto.elemento_id is None
    assert fila_asig_puerto.puerto_id is None
    assert fila_asig_puerto.estado == "liberada"
    assert fila_asig_puerto.fecha_liberacion is not None

    fila_ev_cable = db_session.get(otdr_models.EventoOtdr, ev_cable_id)
    assert fila_ev_cable is not None
    assert fila_ev_cable.cable_id is None

    fila_ev_postes = db_session.get(otdr_models.EventoOtdr, ev_postes_id)
    assert fila_ev_postes is not None
    assert fila_ev_postes.poste_prev_id is None
    assert fila_ev_postes.poste_next_id is None


def test_borrado_usa_ftth_carpeta_elementos_sin_operational_error(db_session):
    proy, _, _, t_pos = _crear_proyecto_y_tipos(db_session)
    poste_1 = logica.crear_elemento_en_db(
        db_session, proyecto_id=proy.id, tipo_id=t_pos.id, categoria="poste", lat=7.770, lon=-72.230, commit=False
    )
    poste_2 = logica.crear_elemento_en_db(
        db_session, proyecto_id=proy.id, tipo_id=t_pos.id, categoria="poste", lat=7.771, lon=-72.230, commit=False
    )
    carpeta = ftth_models.Carpeta(proyecto_id=proy.id, nombre="Carpeta Test")
    db_session.add(carpeta)
    db_session.flush()

    link_1 = ftth_models.CarpetaElemento(carpeta_id=carpeta.id, elemento_id=poste_1.id, orden=0)
    link_2 = ftth_models.CarpetaElemento(carpeta_id=carpeta.id, elemento_id=poste_2.id, orden=1)
    db_session.add_all([link_1, link_2])
    db_session.flush()

    errores_sql = []

    def _capturar_error(exception_context):
        errores_sql.append(repr(exception_context.original_exception))

    event.listen(db_session.bind, "handle_error", _capturar_error)
    try:
        logica.borrar_hijos_del_elemento(db_session, poste_1.id)
        db_session.delete(poste_1)
        db_session.flush()

        logica.borrar_datos_del_proyecto(db_session, proy.id)
        db_session.flush()
    finally:
        event.remove(db_session.bind, "handle_error", _capturar_error)

    assert errores_sql == []
    assert all(tabla != "carpeta_elementos" for tabla, _ in logica._HIJOS_POR_ELEMENTO)
    assert "carpeta_elementos" not in logica._ENLACES_POR_ELEMENTO
    assert "ftth_carpeta_elementos" in logica._ENLACES_POR_ELEMENTO
    assert db_session.query(ftth_models.CarpetaElemento).filter(
        ftth_models.CarpetaElemento.elemento_id.in_([poste_1.id, poste_2.id])
    ).count() == 0

