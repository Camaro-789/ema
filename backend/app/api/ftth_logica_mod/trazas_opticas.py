"""Endpoints de trazabilidad óptica, continuidad de hilo y paso de luz."""
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

import app.models.ftth_logica as logica
import app.models.ftth_models as fisicos
from app.api.ftth_logica_mod.comunes import _nombre_elemento, exigir_fibra_tenant
from app.auth import usuario_actual
from app.database import get_db
from app.tenant import elemento_del_tenant, proyecto_del_tenant

router = APIRouter(prefix="/api", tags=["ftth-logica"])


def _exigir_continuidad_tenant(
    cable_id: int,
    nodo_origen_id: Optional[int] = None,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    elemento_del_tenant(db, cable_id, usuario)
    if nodo_origen_id:
        elemento_del_tenant(db, nodo_origen_id, usuario)


def _exigir_traza_luz_tenant(
    fibra_id: Optional[int] = None,
    puerto_id: Optional[int] = None,
    empalme_id: Optional[int] = None,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    for obj_id, modelo, etiqueta in (
        (fibra_id, logica.FtthCableFibra, "Fibra"),
        (puerto_id, logica.FtthPuerto, "Puerto"),
        (empalme_id, logica.FtthEmpalme, "Empalme"),
    ):
        if obj_id is None:
            continue
        fila = db.query(modelo).filter(modelo.id == obj_id).first()
        if not fila:
            raise HTTPException(404, f"{etiqueta} #{obj_id} no encontrado.")
        proyecto_del_tenant(db, fila.proyecto_id, usuario)


@router.get(
    "/fibras/{fibra_id}/traza",
    summary="Obtener la traza óptica de una fibra y ramificaciones",
    dependencies=[Depends(exigir_fibra_tenant)],
)
def traza_fibra(fibra_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    fibra = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fibra_id).first()
    if not fibra:
        raise HTTPException(404, f"La fibra #{fibra_id} no existe.")

    cable = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == fibra.elemento_id).first()
    tipo_cable = (
        db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == cable.tipo_id).first()
        if cable and cable.tipo_id
        else None
    )

    empalmes = db.query(logica.FtthEmpalme).filter(
        or_(
            logica.FtthEmpalme.fibra_a_id == fibra_id,
            logica.FtthEmpalme.fibra_b_id == fibra_id,
        )
    ).all()

    ramifica_a = []
    pasos = []

    for emp in empalmes:
        paso_info = {
            "empalme_id": emp.id,
            "nodo_id": emp.nodo_id,
            "tipo": emp.tipo,
            "slot": emp.slot,
            "extremo_a": getattr(emp, "extremo_a", None),
            "extremo_b": getattr(emp, "extremo_b", None),
        }

        if emp.puerto_id:
            puerto = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == emp.puerto_id).first()
            if puerto:
                paso_info["puerto"] = {
                    "id": puerto.id,
                    "etiqueta": puerto.etiqueta,
                    "direccion": puerto.direccion,
                    "dispositivo_id": puerto.dispositivo_id,
                }
                if (puerto.direccion or "").upper() == "IN":
                    puertos_out = db.query(logica.FtthPuerto).filter(
                        logica.FtthPuerto.dispositivo_id == puerto.dispositivo_id,
                        logica.FtthPuerto.direccion == "OUT",
                    ).order_by(logica.FtthPuerto.puerto_no).all()

                    for p_out in puertos_out:
                        emp_out = db.query(logica.FtthEmpalme).filter(
                            logica.FtthEmpalme.puerto_id == p_out.id
                        ).first()
                        target_fid = None
                        if emp_out:
                            target_fid = emp_out.fibra_a_id if emp_out.fibra_a_id != fibra_id else emp_out.fibra_b_id
                        ramifica_a.append({
                            "puerto_id": p_out.id,
                            "puerto_no": p_out.puerto_no,
                            "etiqueta": p_out.etiqueta,
                            "fibra_id": target_fid,
                        })
        else:
            otro_hilo_id = emp.fibra_b_id if emp.fibra_a_id == fibra_id else emp.fibra_a_id
            paso_info["conectado_a_fibra_id"] = otro_hilo_id

        pasos.append(paso_info)

    return {
        "fibra_id": fibra.id,
        "cable_id": cable.id if cable else None,
        "cable_nombre": _nombre_elemento(cable, tipo_cable) if cable else None,
        "hilo_global_no": fibra.hilo_global_no,
        "hilo_no_en_tubo": fibra.hilo_no_en_tubo,
        "color": fibra.color,
        "color_hex": fibra.color_hex,
        "estado": fibra.estado,
        "pasos": pasos,
        "ramifica_a": ramifica_a if ramifica_a else None,
    }


@router.get(
    "/continuidad-hilo",
    summary="Obtener la cadena completa de cables e hilos fusionados de un hilo",
    dependencies=[Depends(_exigir_continuidad_tenant)],
)
def obtener_continuidad_hilo(
    cable_id: int,
    hilo_num: int,
    nodo_origen_id: Optional[int] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from app.domain.trazabilidad_optica import trazar_continuidad_externa
    fib = (
        db.query(logica.FtthCableFibra)
        .filter(
            logica.FtthCableFibra.elemento_id == cable_id,
            logica.FtthCableFibra.hilo_global_no == hilo_num,
        )
        .first()
    )
    if not fib:
        return {"cable_ids": [cable_id], "hilos": [], "pasos": []}
    return trazar_continuidad_externa(db, fib.id, nodo_origen_id or 0)


@router.get(
    "/traza-luz",
    summary="Paso de luz direccional (left=hacia la OLT, right=hacia clientes)",
    dependencies=[Depends(_exigir_traza_luz_tenant)],
)
def traza_luz(
    direccion: str = "right",
    fibra_id: Optional[int] = None,
    puerto_id: Optional[int] = None,
    empalme_id: Optional[int] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from app.domain.trazabilidad_optica import trazar_luz_direccional
    return trazar_luz_direccional(db, fibra_id, puerto_id, empalme_id, direccion)
