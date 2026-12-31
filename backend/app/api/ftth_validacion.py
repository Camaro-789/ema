"""Router de validación de red: un reporte con los hallazgos de todo el proyecto."""
from collections import defaultdict
from typing import Any, Dict

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

import app.models.ftth_logica as logica
import app.models.ftth_models as fisicos
from app.api.ftth_logica import ATENUACION_SPLITTER
from app.auth import usuario_actual
from app.database import get_db
from app.domain.validacion_red import validar_red
from app.tenant import proyecto_del_tenant

router = APIRouter(prefix="/api", tags=["ftth-validacion"])


def _validar_proyecto_tenant(
    proyecto_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    proyecto_del_tenant(db, proyecto_id, usuario)


@router.get(
    "/proyectos/{proyecto_id}/validacion-red",
    summary="Reporte de validación de la red del proyecto",
    dependencies=[Depends(_validar_proyecto_tenant)],
)
def validacion_red(proyecto_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    cables = []
    for el in db.query(fisicos.FtthElemento).filter(
            fisicos.FtthElemento.proyecto_id == proyecto_id,
            fisicos.FtthElemento.categoria == "cables"):
        props = el.propiedades_instancia or {}
        cables.append({"id": el.id, "nombre": props.get("nombre") or props.get("name") or f"#{el.id}",
                       "estructura": props.get("estructura"),
                       "total_hilos": props.get("fibras")})

    extremos = defaultdict(set)
    for e in db.query(logica.FtthFibraExtremo).filter(logica.FtthFibraExtremo.proyecto_id == proyecto_id):
        if e.nodo_id is not None:
            extremos[e.fibra_id].add(e.extremo)
    fibras = [{"id": f.id, "elemento_id": f.elemento_id, "hilo_global_no": f.hilo_global_no,
               "extremos": extremos.get(f.id, set())}
              for f in db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.proyecto_id == proyecto_id)]

    dispositivos = [{"id": d.id, "tipo": d.tipo, "division": d.division, "serie": d.serie}
                    for d in db.query(logica.FtthDispositivo).filter(logica.FtthDispositivo.proyecto_id == proyecto_id)]
    puertos = [{"dispositivo_id": p.dispositivo_id, "direccion": p.direccion, "puerto_no": p.puerto_no}
               for p in db.query(logica.FtthPuerto).filter(logica.FtthPuerto.proyecto_id == proyecto_id)
               if p.dispositivo_id is not None]

    hallazgos = validar_red(cables, fibras, dispositivos, puertos,
                            logica.HILOS_DROP, ATENUACION_SPLITTER.keys())
    return {
        "proyecto_id": proyecto_id,
        "total": len(hallazgos),
        "errores": sum(1 for h in hallazgos if h["severidad"] == "error"),
        "avisos": sum(1 for h in hallazgos if h["severidad"] == "aviso"),
        "hallazgos": hallazgos,
    }
