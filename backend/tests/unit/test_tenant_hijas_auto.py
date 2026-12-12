"""Asignación automática de tenant_id en tablas hijas (Fase E)."""
import uuid

from sqlalchemy import text

import app.main  # noqa: F401 — registra el listener before_flush
from app.database import SessionLocal
from app.models.ftth_logica import FtthBandeja, FtthDispositivo, FtthPuerto
from app.models.ftth_models import FtthElemento, FtthTipo
from app.models.spatial import MapProject

TABLAS_HIJAS = (
    "ftth_tipos", "ftth_carpetas", "ftth_secuencias", "ftth_cable_tubos",
    "ftth_cable_fibras", "ftth_fibra_extremos", "ftth_bandejas",
    "ftth_dispositivos", "ftth_puertos", "ftth_empalmes",
    "ftth_diagrama_posiciones",
)


def test_las_altas_heredan_el_tenant_del_proyecto():
    sufijo = uuid.uuid4().hex[:8]
    with SessionLocal() as db:
        proyecto = MapProject(
            tenant_id=2,
            name=f"Proyecto hijas {sufijo}",
            center_lat=7.0,
            center_lon=-72.0,
            zoom=12,
        )
        db.add(proyecto)
        db.commit()
        db.refresh(proyecto)
        pid = int(proyecto.id)

        tipo = FtthTipo(
            proyecto_id=pid,
            nombre_id=f"TIPO-{sufijo}",
            categoria="poste",
            propiedades={},
        )
        db.add(tipo)
        db.commit()
        db.refresh(tipo)
        assert int(tipo.tenant_id) == 2

        elemento = FtthElemento(
            proyecto_id=pid,
            tipo_id=tipo.id,
            categoria="poste",
            lat=7.0,
            lon=-72.0,
            propiedades_instancia={},
        )
        db.add(elemento)
        db.commit()
        db.refresh(elemento)
        assert int(elemento.tenant_id) == 2

        bandeja = FtthBandeja(
            proyecto_id=pid,
            elemento_id=elemento.id,
            bandeja_no=1,
            tipo="empalme",
        )
        db.add(bandeja)
        db.commit()
        db.refresh(bandeja)
        assert int(bandeja.tenant_id) == 2

        dispositivo = FtthDispositivo(
            proyecto_id=pid,
            elemento_id=elemento.id,
            bandeja_id=bandeja.id,
            tipo="splitter",
        )
        db.add(dispositivo)
        db.commit()
        db.refresh(dispositivo)
        assert int(dispositivo.tenant_id) == 2

        puerto = FtthPuerto(
            proyecto_id=pid,
            dispositivo_id=dispositivo.id,
            elemento_id=elemento.id,
            direccion="OUT",
            puerto_no=1,
        )
        db.add(puerto)
        db.commit()
        db.refresh(puerto)
        assert int(puerto.tenant_id) == 2

        # Limpieza en orden inverso.
        db.query(FtthPuerto).filter(FtthPuerto.id == puerto.id).delete()
        db.query(FtthDispositivo).filter(FtthDispositivo.id == dispositivo.id).delete()
        db.query(FtthBandeja).filter(FtthBandeja.id == bandeja.id).delete()
        db.query(FtthElemento).filter(FtthElemento.id == elemento.id).delete()
        db.query(FtthTipo).filter(FtthTipo.id == tipo.id).delete()
        db.query(MapProject).filter(MapProject.id == pid).delete()
        db.commit()


def test_no_quedan_filas_hijas_sin_tenant():
    with SessionLocal() as db:
        for tabla in TABLAS_HIJAS:
            faltan = db.execute(
                text(
                    f"SELECT COUNT(*) FROM {tabla} "
                    "WHERE proyecto_id IS NOT NULL AND tenant_id IS NULL"
                )
            ).scalar()
            assert not faltan, f"{tabla}: {faltan} fila(s) sin tenant_id"
