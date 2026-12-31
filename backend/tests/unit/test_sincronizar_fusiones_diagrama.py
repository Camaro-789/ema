"""Regresión: sincronizar_fusiones_diagrama elimina fusiones ausentes y libera fibra/puerto."""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
import app.models.ftth_logica as logica
import app.models.ftth_models as fisicos
from app.api.ftth_logica_mod.empalmes_trazas import FusionesSync, sincronizar_fusiones_diagrama


def test_sincronizar_fusiones_diagrama_elimina_ausentes_y_libera_estados():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()
    try:
        caja = fisicos.FtthElemento(
            proyecto_id=1,
            tipo_id=1,
            categoria="cajanap",
        )
        db.add(caja)
        db.flush()

        bandeja = logica.FtthBandeja(
            proyecto_id=1,
            elemento_id=caja.id,
            bandeja_no=1,
        )
        db.add(bandeja)
        db.flush()

        fibra = logica.FtthCableFibra(
            proyecto_id=1,
            elemento_id=1,
            tubo_id=1,
            hilo_no_en_tubo=1,
            hilo_global_no=1,
            estado="conectado",
        )
        puerto = logica.FtthPuerto(
            proyecto_id=1,
            dispositivo_id=1,
            elemento_id=caja.id,
            puerto_no=1,
            direccion="OUT",
            estado="ocupado",
        )
        db.add_all([fibra, puerto])
        db.flush()

        emp = logica.FtthEmpalme(
            proyecto_id=1,
            nodo_id=caja.id,
            bandeja_id=bandeja.id,
            slot=1,
            fibra_a_id=fibra.id,
            extremo_a="entrada",
            puerto_id=puerto.id,
            tipo="conector",
        )
        db.add(emp)
        db.commit()

        res = sincronizar_fusiones_diagrama(caja.id, FusionesSync(fusiones=[]), db=db)
        assert res["fusiones_sincronizadas"] == 0
        assert db.query(logica.FtthEmpalme).filter(logica.FtthEmpalme.nodo_id == caja.id).count() == 0
        db.refresh(fibra)
        db.refresh(puerto)
        assert fibra.estado == "libre"
        assert puerto.estado == "libre"
    finally:
        db.close()
        engine.dispose()
