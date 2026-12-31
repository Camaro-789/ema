"""Pruebas de reportes y exportación real (Fase 5)."""
import asyncio

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_resumen_del_proyecto():
    res = peticion("GET", "/api/reportes/resumen?proyecto_id=1")
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["proyecto_id"] == 1
    assert data["elementos"]["total"] > 0
    assert "por_categoria" in data["elementos"]
    assert "puertos" in data
    assert data["puertos"]["total"] >= data["puertos"]["libres"]
    assert "salud" in data
    assert data["salud"]["total"] >= 0


def test_ocupacion_capacidad_cobertura_y_salud():
    res = peticion("GET", "/api/reportes/ocupacion?proyecto_id=1")
    assert res.status_code == 200
    ocupacion = res.json()
    assert isinstance(ocupacion, list)
    assert all("saturacion_pct" in x and "libres" in x for x in ocupacion)

    res = peticion("GET", "/api/reportes/capacidad?proyecto_id=1")
    assert res.status_code == 200
    capacidad = res.json()
    assert isinstance(capacidad, list)

    res = peticion("GET", "/api/reportes/cobertura?proyecto_id=1")
    assert res.status_code == 200
    cobertura = res.json()
    assert "cobertura_pct" in cobertura
    assert cobertura["total"] >= cobertura["con_puerto"]

    res = peticion("GET", "/api/reportes/salud?proyecto_id=1")
    assert res.status_code == 200
    salud = res.json()
    assert "hallazgos" in salud
    assert salud["total"] == len(salud["hallazgos"])


def test_exportacion_red_y_clientes():
    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=geojson")
    assert res.status_code == 200
    assert "json" in res.headers.get("content-type", "")
    data = res.json()
    assert data["type"] == "FeatureCollection"

    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=csv")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")
    assert "categoria" in res.text

    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=kml")
    assert res.status_code == 200
    assert "<kml" in res.text

    res = peticion("GET", "/api/reportes/export/clientes?proyecto_id=1&formato=csv")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")

    res = peticion("GET", "/api/reportes/export/ocupacion?proyecto_id=1")
    assert res.status_code == 200
    assert "text/csv" in res.headers.get("content-type", "")


def test_exportacion_formato_invalido():
    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=pdf")
    assert res.status_code == 400

def test_reporte_programado_ejecucion_manual():
    import os

    res = peticion("POST", "/api/reportes/programados", json={
        "proyecto_id": 1,
        "nombre": "Reporte programado prueba",
        "formato": "xlsx",
        "frecuencia": "diaria",
    })
    assert res.status_code == 200, res.text
    prog = res.json()
    assert prog["activo"] is True
    assert prog["proxima_ejecucion"]

    res = peticion("POST", f"/api/reportes/programados/{prog['id']}/ejecutar")
    assert res.status_code == 200, res.text
    ejecutado = res.json()
    assert ejecutado["ultimo_archivo"]
    assert os.path.exists(ejecutado["ultimo_archivo"])
    assert ejecutado["ultimo_archivo"].lower().endswith(".xlsx")

    res = peticion("GET", "/api/reportes/programados?proyecto_id=1")
    assert any(p["id"] == prog["id"] for p in res.json())

    res = peticion("DELETE", f"/api/reportes/programados/{prog['id']}")
    assert res.status_code == 200
    if os.path.exists(ejecutado["ultimo_archivo"]):
        os.remove(ejecutado["ultimo_archivo"])


def test_reporte_programado_frecuencia_invalida():
    res = peticion("POST", "/api/reportes/programados", json={
        "proyecto_id": 1, "nombre": "Malo", "formato": "csv", "frecuencia": "cada_rato",
    })
    assert res.status_code == 400

def test_exportacion_excel_xlsx():
    res = peticion("GET", "/api/reportes/export/red?proyecto_id=1&formato=xlsx")
    assert res.status_code == 200, res.text
    assert "spreadsheetml" in res.headers.get("content-type", "")
    assert res.content[:2] == b"PK"  # archivo ZIP/XLSX

    res = peticion("GET", "/api/reportes/export/ocupacion?proyecto_id=1&formato=xlsx")
    assert res.status_code == 200, res.text
    assert res.content[:2] == b"PK"


def test_metricas_longitud_cable_incluye_reservas_como_calculos():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.database import Base
    from app.models.spatial import MapProject
    import app.models.ftth_models as models
    import app.models.ftth_logica as logica
    from app.api.reportes_mod.metricas import _longitud_cable_m, resumen
    from app.domain.trazabilidad_optica_mod.calculos import _calcular_perdida_cable_real

    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = Session()
    try:
        proy = MapProject(name="Test Metricas Reservas")
        db.add(proy)
        db.flush()

        tipo_cab = models.FtthTipo(
            proyecto_id=proy.id,
            nombre_id="ADSS-RES",
            categoria="cables",
            propiedades={"estructura": "con_buffer", "fibras": 2, "looses": 1, "fibrasLoose": 2, "atenuacion": 1.0},
        )
        db.add(tipo_cab)
        db.flush()

        coords = [[-72.23500, 7.77200], [-72.23500, 7.78200]]  # ~1111.95 m
        cable = logica.crear_elemento_en_db(
            db,
            proyecto_id=proy.id,
            tipo_id=tipo_cab.id,
            categoria="cables",
            coords_json=coords,
            propiedades_instancia={"nombre": "CABLE RESERVAS"},
            commit=False,
        )
        cable.reserva_A_m = 200.0
        cable.reserva_B_m = 150.0
        db.flush()

        hilo = (
            db.query(logica.FtthCableFibra)
            .filter(logica.FtthCableFibra.elemento_id == cable.id, logica.FtthCableFibra.hilo_global_no == 1)
            .first()
        )
        assert hilo is not None

        metros_sin_reserva = _longitud_cable_m(coords)
        metros_con_reserva = _longitud_cable_m(coords, reserva_a_m=200.0, reserva_b_m=150.0)
        assert round(metros_con_reserva - metros_sin_reserva, 2) == 350.0

        rep = resumen(proyecto_id=proy.id, db=db, _proyecto=proy)
        assert rep["cables"]["metros"] == round(metros_con_reserva, 1)

        # Con atenuacion=1.0 dB/km, perdida_db en calculos.py coincide con longitud total de metricas.py
        perdida_calculos = _calcular_perdida_cable_real(hilo.id, db)
        assert perdida_calculos == round(max(0.01, (metros_con_reserva / 1000.0) * 1.0), 2)
    finally:
        db.close()

