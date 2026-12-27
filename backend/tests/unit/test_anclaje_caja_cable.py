"""
Regresión del anclaje bidireccional cable ↔ cajas/mangas.

Cubre:
1. Al mover un poste/vértice del cable, las cajas/mangas ancladas (por
   `poste_ref_id` o por ser extremo A/B) se recolocan SOBRE la línea nueva.
2. Al mover por clic derecho una caja/manga anclada, el cable se arrastra hacia
   su nueva posición (y sigue si después se mueve otro poste de la ruta).
3. Al editar directamente la geometría de un cable, las cajas/mangas ancladas no
   quedan fuera de la línea.

Usa una BD SQLite en memoria (nunca la BD real).
"""
import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.spatial import MapProject
import app.models.ftth_models as models
from app.api.ftth_elementos import actualizar_elemento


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


def _crear_escenario(db):
    proy = MapProject(name="Anclaje cable-caja")
    db.add(proy)
    db.flush()
    t_poste = models.FtthTipo(proyecto_id=proy.id, nombre_id="Poste", categoria="poste", propiedades={})
    t_caja = models.FtthTipo(proyecto_id=proy.id, nombre_id="NAP", categoria="cajanap", propiedades={})
    t_manga = models.FtthTipo(proyecto_id=proy.id, nombre_id="Manga", categoria="manga", propiedades={})
    t_cable = models.FtthTipo(proyecto_id=proy.id, nombre_id="Cable", categoria="cables", propiedades={})
    db.add_all([t_poste, t_caja, t_manga, t_cable])
    db.flush()

    def poste(n, lon, lat):
        el = models.FtthElemento(
            proyecto_id=proy.id, tipo_id=t_poste.id, categoria="poste",
            lat=lat, lon=lon, propiedades_instancia={"numero": n},
        )
        db.add(el)
        db.flush()
        return el

    p1 = poste(1, -72.23000, 7.77000)
    p2 = poste(2, -72.23100, 7.77100)
    p3 = poste(3, -72.23200, 7.77200)

    ruta = [{"poste": p1.id}, {"poste": p2.id}, {"poste": p3.id}]
    coords = [[p1.lon, p1.lat], [p2.lon, p2.lat], [p3.lon, p3.lat]]
    cable = models.FtthElemento(
        proyecto_id=proy.id, tipo_id=t_cable.id, categoria="cables",
        coords_json=coords,
        propiedades_instancia={
            "numero": 10,
            "postes_intermedios": [p1.id, p2.id, p3.id],
            "trazado_ruta": ruta,
        },
    )
    db.add(cable)
    db.flush()

    caja = models.FtthElemento(
        proyecto_id=proy.id, tipo_id=t_caja.id, categoria="cajanap",
        lat=p2.lat, lon=p2.lon, poste_ref_id=p2.id,
        propiedades_instancia={"numero": 11},
    )
    manga = models.FtthElemento(
        proyecto_id=proy.id, tipo_id=t_manga.id, categoria="manga",
        lat=p3.lat, lon=p3.lon, poste_ref_id=p3.id,
        propiedades_instancia={"numero": 12},
    )
    db.add_all([caja, manga])
    db.commit()
    return {
        "proy": proy, "p1": p1, "p2": p2, "p3": p3,
        "cable": cable, "caja": caja, "manga": manga,
    }


def _dist_a_linea_m(coords, lon, lat):
    from app.models.ftth_logica import _punto_mas_cercano_en_linea
    d, _ = _punto_mas_cercano_en_linea(coords, lon, lat)
    return d


def test_mover_poste_recoloca_caja_y_manga_sobre_el_cable(db_session):
    esc = _crear_escenario(db_session)
    p2, caja, cable = esc["p2"], esc["caja"], esc["cable"]
    # La caja puede estar ligeramente separada del poste (clic manual): igual ancla.
    caja.lon += 0.00001
    db_session.commit()

    res = actualizar_elemento(p2.id, {"lat": 7.77150, "lon": -72.23150}, db_session)
    assert res["status"] == "ok"
    db_session.refresh(p2)
    db_session.refresh(caja)
    db_session.refresh(cable)
    assert (caja.lat, caja.lon) == (p2.lat, p2.lon)
    assert _dist_a_linea_m(cable.coords_json, caja.lon, caja.lat) < 0.01
    ids_reubicados = {e["elemento_id"] for e in res["elementos_recalculados"]}
    assert caja.id in ids_reubicados

    # Mover el poste final también arrastra a la manga anclada a él.
    p3, manga = esc["p3"], esc["manga"]
    res2 = actualizar_elemento(p3.id, {"lat": 7.77260, "lon": -72.23260}, db_session)
    db_session.refresh(p3)
    db_session.refresh(manga)
    db_session.refresh(cable)
    assert (manga.lat, manga.lon) == (p3.lat, p3.lon)
    assert _dist_a_linea_m(cable.coords_json, manga.lon, manga.lat) < 0.01
    assert cable.coords_json[-1] == pytest.approx([p3.lon, p3.lat])
    assert any(c["cable_id"] == cable.id for c in res2["cables_recalculados"])


def test_mover_caja_arrastra_cable_y_persiste_tras_mover_otro_poste(db_session):
    esc = _crear_escenario(db_session)
    cable, caja, p1 = esc["cable"], esc["caja"], esc["p1"]
    # La caja nace como extremo A del cable, montada en el poste 1.
    caja.lat, caja.lon, caja.poste_ref_id = p1.lat, p1.lon, p1.id
    cable.extremo_A_id = caja.id
    cable.propiedades_instancia = {
        **cable.propiedades_instancia,
        "trazado_ruta": [{"elemento": caja.id}, {"poste": esc["p2"].id}, {"poste": esc["p3"].id}],
        "postes_intermedios": [esc["p2"].id, esc["p3"].id],
    }
    cable.coords_json = [
        [caja.lon, caja.lat],
        [esc["p2"].lon, esc["p2"].lat],
        [esc["p3"].lon, esc["p3"].lat],
    ]
    db_session.commit()

    nueva_lon, nueva_lat = -72.23001, 7.77001
    res = actualizar_elemento(caja.id, {"lat": nueva_lat, "lon": nueva_lon}, db_session)
    db_session.refresh(cable)
    db_session.refresh(caja)
    assert cable.coords_json[0] == pytest.approx([nueva_lon, nueva_lat])
    assert res["cables_recalculados"], "El cable anclado debe venir en la respuesta"
    tocado = next(c for c in res["cables_recalculados"] if c["cable_id"] == cable.id)
    assert tocado["coords"][0] == pytest.approx([nueva_lon, nueva_lat])
    assert any(p.get("elemento") == caja.id for p in cable.propiedades_instancia["trazado_ruta"])

    # Un movimiento posterior de otro poste NO revierte la nueva posición de la caja.
    actualizar_elemento(esc["p2"].id, {"lat": 7.77180, "lon": -72.23180}, db_session)
    db_session.refresh(cable)
    db_session.refresh(caja)
    assert cable.coords_json[0] == pytest.approx([nueva_lon, nueva_lat])
    assert _dist_a_linea_m(cable.coords_json, caja.lon, caja.lat) < 0.01


def test_mover_manga_intermedia_arrastra_el_vertice_del_cable(db_session):
    esc = _crear_escenario(db_session)
    cable, manga = esc["cable"], esc["manga"]
    nueva_lon, nueva_lat = -72.23201, 7.77201
    res = actualizar_elemento(manga.id, {"lat": nueva_lat, "lon": nueva_lon}, db_session)
    db_session.refresh(cable)
    assert cable.coords_json[-1] == pytest.approx([nueva_lon, nueva_lat])
    tocado = next(c for c in res["cables_recalculados"] if c["cable_id"] == cable.id)
    assert tocado["coords"][-1] == pytest.approx([nueva_lon, nueva_lat])
    # La ruta guardada apunta al elemento vivo: recalcular sigue su posición.
    from app.models.ftth_logica import geometria_desde_trazado
    recalc = geometria_desde_trazado(db_session, cable.propiedades_instancia, cable.coords_json)
    assert recalc[-1] == pytest.approx([nueva_lon, nueva_lat])


def test_editar_vertice_de_cable_mantiene_caja_sobre_la_linea(db_session):
    esc = _crear_escenario(db_session)
    cable, caja, p2 = esc["cable"], esc["caja"], esc["p2"]
    nueva_lon, nueva_lat = -72.23160, 7.77160
    res = actualizar_elemento(
        cable.id,
        {
            "lat": nueva_lat, "lon": nueva_lon,
            "origen_lat": p2.lat, "origen_lon": p2.lon,
        },
        db_session,
    )
    db_session.refresh(cable)
    db_session.refresh(caja)
    assert cable.coords_json[1] == pytest.approx([nueva_lon, nueva_lat])
    assert (caja.lat, caja.lon) == pytest.approx((nueva_lat, nueva_lon))
    assert _dist_a_linea_m(cable.coords_json, caja.lon, caja.lat) < 0.01
    ids_reubicados = {e["elemento_id"] for e in res["elementos_recalculados"]}
    assert caja.id in ids_reubicados


def test_editar_coords_json_recoloca_caja_anclada(db_session):
    esc = _crear_escenario(db_session)
    cable, caja = esc["cable"], esc["caja"]
    # Se reemplaza la ruta por una línea nueva que ya no pasa por el poste 2.
    nuevas = [
        [esc["p1"].lon, esc["p1"].lat],
        [-72.22900, 7.76900],
        [esc["p3"].lon, esc["p3"].lat],
    ]
    res = actualizar_elemento(cable.id, {"coords_json": nuevas}, db_session)
    db_session.refresh(cable)
    db_session.refresh(caja)
    assert cable.coords_json == nuevas
    assert (caja.lon, caja.lat) != pytest.approx([-72.23100, 7.77100])
    assert _dist_a_linea_m(cable.coords_json, caja.lon, caja.lat) < 0.01
    ids_reubicados = {e["elemento_id"] for e in res["elementos_recalculados"]}
    assert caja.id in ids_reubicados


def test_mover_poste_con_ruta_en_punto_libre_no_devuelve_la_caja(db_session):
    """Regresión: ruta que empieza en `{"punto": [pos vieja de la caja]}`.

    Al mover el poste, la caja debe acompañarlo y la ruta debe pasar a apuntar
    al elemento vivo; el recálculo de cables del poste no puede recolocarla en
    la posición vieja.
    """
    esc = _crear_escenario(db_session)
    cable, caja, p1, p2, p3 = esc["cable"], esc["caja"], esc["p1"], esc["p2"], esc["p3"]
    caja.lat, caja.lon, caja.poste_ref_id = p1.lat, p1.lon, p1.id
    cable.extremo_A_id = caja.id
    cable.propiedades_instancia = {
        **cable.propiedades_instancia,
        "trazado_ruta": [
            {"punto": [p1.lon, p1.lat]},
            {"poste": p2.id},
            {"poste": p3.id},
        ],
        "postes_intermedios": [p2.id, p3.id],
    }
    cable.coords_json = [
        [p1.lon, p1.lat],
        [p2.lon, p2.lat],
        [p3.lon, p3.lat],
    ]
    db_session.commit()

    nueva_lon, nueva_lat = -72.22950, 7.76950
    res = actualizar_elemento(p1.id, {"lat": nueva_lat, "lon": nueva_lon}, db_session)
    db_session.refresh(p1)
    db_session.refresh(caja)
    db_session.refresh(cable)

    assert (caja.lat, caja.lon) == pytest.approx((nueva_lat, nueva_lon))
    assert cable.coords_json[0] == pytest.approx([nueva_lon, nueva_lat])
    assert _dist_a_linea_m(cable.coords_json, caja.lon, caja.lat) < 0.01
    ruta = cable.propiedades_instancia["trazado_ruta"]
    assert ruta[0] == {"elemento": caja.id}
    assert all("punto" not in paso for paso in ruta)
    assert any(c["cable_id"] == cable.id for c in res["cables_recalculados"])
    ids_reubicados = {e["elemento_id"] for e in res["elementos_recalculados"]}
    assert caja.id in ids_reubicados

    # Un movimiento posterior de otro poste de la ruta no revierte la caja.
    actualizar_elemento(p2.id, {"lat": 7.77180, "lon": -72.23180}, db_session)
    db_session.refresh(caja)
    db_session.refresh(cable)
    assert (caja.lat, caja.lon) == pytest.approx((nueva_lat, nueva_lon))
    assert cable.coords_json[0] == pytest.approx([nueva_lon, nueva_lat])
    assert _dist_a_linea_m(cable.coords_json, caja.lon, caja.lat) < 0.01


def test_mover_poste_arrastra_reserva_montada(db_session):
    esc = _crear_escenario(db_session)
    p2, cable = esc["p2"], esc["cable"]
    t_reserva = models.FtthTipo(
        proyecto_id=esc["proy"].id, nombre_id="Reserva", categoria="reserva", propiedades={}
    )
    db_session.add(t_reserva)
    db_session.flush()
    reserva = models.FtthElemento(
        proyecto_id=esc["proy"].id, tipo_id=t_reserva.id, categoria="reserva",
        lat=p2.lat, lon=p2.lon, poste_ref_id=p2.id,
        propiedades_instancia={"numero": 13, "reserva_m": 10},
    )
    db_session.add(reserva)
    db_session.commit()

    nueva_lon, nueva_lat = -72.23150, 7.77150
    res = actualizar_elemento(p2.id, {"lat": nueva_lat, "lon": nueva_lon}, db_session)
    db_session.refresh(p2)
    db_session.refresh(reserva)
    db_session.refresh(cable)

    assert (reserva.lat, reserva.lon) == pytest.approx((nueva_lat, nueva_lon))
    ids_reubicados = {e["elemento_id"] for e in res["elementos_recalculados"]}
    assert reserva.id in ids_reubicados
    # La reserva no altera la ruta del cable (no es un ancla lógica del cable).
    ruta = cable.propiedades_instancia["trazado_ruta"]
    assert all(paso.get("elemento") != reserva.id for paso in ruta)

def test_caja_anclada_no_puede_mover_mas_alla_del_limite(db_session):
    esc = _crear_escenario(db_session)
    caja, p2 = esc["caja"], esc["p2"]
    lon_antes, lat_antes = caja.lon, caja.lat
    with pytest.raises(HTTPException) as exc:
        actualizar_elemento(caja.id, {"lat": 7.79000, "lon": -72.25000}, db_session)
    assert exc.value.status_code == 409
    assert "poste" in str(exc.value.detail).lower()
    db_session.rollback()
    db_session.refresh(caja)
    assert (caja.lon, caja.lat) == pytest.approx((lon_antes, lat_antes))
    assert caja.poste_ref_id == p2.id
    # Dentro del l?mite s? se mueve y conserva el anclaje.
    cerca_lon, cerca_lat = p2.lon - 0.00001, p2.lat + 0.00001
    res = actualizar_elemento(caja.id, {"lat": cerca_lat, "lon": cerca_lon}, db_session)
    db_session.refresh(caja)
    assert (caja.lon, caja.lat) == pytest.approx((cerca_lon, cerca_lat))
    assert caja.poste_ref_id == p2.id
    assert res["feature"]["properties"]["poste_ref_id"] == p2.id


def test_mover_caja_sin_anclaje_junto_a_poste_la_ancla(db_session):
    esc = _crear_escenario(db_session)
    caja, p3 = esc["caja"], esc["p3"]
    caja.poste_ref_id = None
    db_session.commit()
    res = actualizar_elemento(caja.id, {"lat": p3.lat, "lon": p3.lon}, db_session)
    db_session.refresh(caja)
    assert caja.poste_ref_id == p3.id
    assert res["feature"]["properties"]["poste_ref_id"] == p3.id
    # Ya anclada al p3, movimientos posteriores de p3 la arrastran.
    nueva_lon, nueva_lat = -72.23300, 7.77300
    actualizar_elemento(p3.id, {"lat": nueva_lat, "lon": nueva_lon}, db_session)
    db_session.refresh(caja)
    assert (caja.lat, caja.lon) == pytest.approx((nueva_lat, nueva_lon))


def test_mover_caja_con_desanclaje_explicito_permite_alejarse(db_session):
    esc = _crear_escenario(db_session)
    caja, p2 = esc["caja"], esc["p2"]
    res = actualizar_elemento(
        caja.id, {"lat": 7.79000, "lon": -72.25000, "poste_ref_id": None}, db_session
    )
    db_session.refresh(caja)
    assert caja.poste_ref_id is None
    assert (caja.lat, caja.lon) == pytest.approx((7.79000, -72.25000))
    assert res["feature"]["properties"]["poste_ref_id"] is None
    actualizar_elemento(p2.id, {"lat": 7.77150, "lon": -72.23150}, db_session)
    db_session.refresh(caja)
    assert (caja.lat, caja.lon) == pytest.approx((7.79000, -72.25000))


def test_mover_poste_arrastra_armario_montado_y_su_cable(db_session):
    esc = _crear_escenario(db_session)
    p1, p2, p3, cable = esc["p1"], esc["p2"], esc["p3"], esc["cable"]
    t_arm = models.FtthTipo(
        proyecto_id=esc["proy"].id, nombre_id="Armario", categoria="armario", propiedades={}
    )
    db_session.add(t_arm)
    db_session.flush()
    armario = models.FtthElemento(
        proyecto_id=esc["proy"].id, tipo_id=t_arm.id, categoria="armario",
        lat=p3.lat, lon=p3.lon, poste_ref_id=p3.id,
        propiedades_instancia={"numero": 20},
    )
    db_session.add(armario)
    db_session.flush()
    cable.extremo_A_id = p1.id
    cable.extremo_B_id = armario.id
    cable.propiedades_instancia = {
        **cable.propiedades_instancia,
        "trazado_ruta": [{"poste": p1.id}, {"poste": p2.id}, {"poste": armario.id}],
        "postes_intermedios": [p1.id, p2.id],
    }
    db_session.commit()

    nueva_lon, nueva_lat = -72.23260, 7.77260
    actualizar_elemento(p3.id, {"lat": nueva_lat, "lon": nueva_lon}, db_session)
    db_session.refresh(armario)
    db_session.refresh(cable)
    assert (armario.lat, armario.lon) == pytest.approx((nueva_lat, nueva_lon))
    assert cable.coords_json[-1] == pytest.approx([nueva_lon, nueva_lat])
    assert any(p.get("elemento") == armario.id for p in cable.propiedades_instancia["trazado_ruta"])

