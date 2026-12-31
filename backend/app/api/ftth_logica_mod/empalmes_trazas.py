"""Endpoints de empalmes, fusiones, trazas y paso de luz direccional."""
import math
from typing import Any, Dict, List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, or_, and_
from sqlalchemy.orm import Session

import app.models.ftth_models as fisicos
import app.models.ftth_logica as logica
import app.models.spatial as spatial
from app.database import get_db
from app.domain import estados
from app.domain.trazabilidad_optica import enriquecer_diagrama_con_trazabilidad
from app.domain.topologia_cables import (
    LADO_ENTRADA,
    LADO_SALIDA,
    LADO_AMBOS,
    lado_de_cable as _lado_de_cable,
    lado_guardado as _lado_guardado,
    decision_division_cable as _decision_division,
)
from app.api.ftth_logica_mod.comunes import (
    ATENUACION_ADAPTADOR_DB,
    ATENUACION_FUSION_DB,
    ATENUACION_SPLITTER,
    _nombre_elemento,
    _propiedades_tipo,
    _to_float,
    _to_int,
)
from app.api.ftth_logica_mod.dispositivos_nodo import (
    _nodo_para_conmutar,
    _nombre_cable,
)
from app.api.ftth_logica_mod.division_cables import (
    _bandeja_para_empalmes,
)

router = APIRouter(prefix="/api", tags=["ftth-logica"])

# ═════════════════════════════════════════════════════════════════════════════
# F4 — Endpoints CRUD de Empalmes y Fusiones Manuales (Hilos ↔ Hilos / Puertos)
# ═════════════════════════════════════════════════════════════════════════════

class EmpalmeCreate(BaseModel):
    fibra_a_id: Optional[int] = None
    extremo_a: Optional[str] = "entrada"
    fibra_b_id: Optional[int] = None
    extremo_b: Optional[str] = "salida"
    puerto_id: Optional[int] = None
    puerto_origen_id: Optional[int] = None
    bandeja_id: Optional[int] = None
    slot: Optional[int] = None
    tipo: Optional[str] = "paso"
    etiqueta: Optional[str] = None
    propiedades: Optional[Dict[str, Any]] = None


class EmpalmeUpdate(BaseModel):
    bandeja_id: Optional[int] = None
    slot: Optional[int] = None
    extremo_a: Optional[str] = None
    fibra_b_id: Optional[int] = None
    extremo_b: Optional[str] = None
    puerto_id: Optional[int] = None
    tipo: Optional[str] = None
    etiqueta: Optional[str] = None
    propiedades: Optional[Dict[str, Any]] = None


class FusionItem(BaseModel):
    strandId: int
    portId: Union[int, str]
    waypoints: Optional[List[Dict[str, float]]] = None


class FusionesSync(BaseModel):
    fusiones: List[FusionItem] = []


def _es_splitter_ac(dispositivo, db: Session) -> bool:
    """Devuelve True si el dispositivo es un splitter de clientes (AC)."""
    if not dispositivo or str(dispositivo.tipo or "").lower() != "splitter":
        return False
    props_inst = dict(getattr(dispositivo, "propiedades", None) or {})
    if "cliente" in props_inst and props_inst["cliente"] is not None:
        return bool(props_inst["cliente"])
    if "clase" in props_inst and props_inst["clase"]:
        return str(props_inst["clase"]).strip().upper() == "AC"
    if not dispositivo.tipo_id:
        return False
    plantilla = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == dispositivo.tipo_id).first()
    props = dict(getattr(plantilla, "propiedades", None) or {})
    return str(props.get("clase") or "").strip().upper() == "AC" or bool(props.get("cliente"))


def _puerto_esta_bloqueado(puerto) -> bool:
    """Devuelve True si el puerto tiene la marca bloqueado=True en sus propiedades."""
    if not puerto:
        return False
    props = dict(getattr(puerto, "propiedades", None) or {})
    return bool(props.get("bloqueado", False))


@router.post("/elementos/{elem_id}/empalmes", summary="Crear un empalme manual (hilo↔hilo o hilo↔puerto)")
def crear_empalme_manual(
    elem_id: int, payload: EmpalmeCreate, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)

    # Caso Jumper Puerto <-> Puerto
    if payload.puerto_origen_id and payload.puerto_id:
        p_origen = int(payload.puerto_origen_id)
        p_destino = int(payload.puerto_id)
        p1 = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == p_origen).first()
        p2 = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == p_destino).first()
        if _puerto_esta_bloqueado(p1) or _puerto_esta_bloqueado(p2):
            raise HTTPException(400, "No se puede conectar un puerto que está marcado como Bloqueado.")
        if p1 and p2:
            d1 = db.query(logica.FtthDispositivo).filter(logica.FtthDispositivo.id == p1.dispositivo_id).first()
            d2 = db.query(logica.FtthDispositivo).filter(logica.FtthDispositivo.id == p2.dispositivo_id).first()
            if d1 and d2 and str(d1.tipo or "").lower() == "splitter" and str(d2.tipo or "").lower() == "splitter":
                dir1 = str(p1.direccion or "").upper()
                dir2 = str(p2.direccion or "").upper()
                if dir1 == dir2:
                    raise HTTPException(400, "Entre splitters solo se puede conectar una salida (OUT) con una entrada (IN).")
                p_out = p1 if dir1 == "OUT" else p2
                d_out = d1 if dir1 == "OUT" else d2
                if _es_splitter_ac(d_out, db):
                    raise HTTPException(
                        400,
                        "No se puede conectar la salida (OUT) de un Splitter de Cliente (AC) hacia otro splitter. "
                        "De un Splitter AC solo se conectan acometidas de clientes; usa un Splitter AF para alimentar otro splitter."
                    )
        nuevo_jumper = logica.FtthEmpalme(
            proyecto_id=caja.proyecto_id,
            nodo_id=elem_id,
            fibra_a_id=-p_origen,
            puerto_id=p_destino,
            tipo="jumper",
            extremo_a="entrada",
            extremo_b="salida",
            etiqueta=payload.etiqueta or "Jumper",
            propiedades=payload.propiedades or {"puerto_origen_id": p_origen, "puerto_destino_id": p_destino, "tipo_enlace": "jumper"}
        )
        db.add(nuevo_jumper)
        db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id.in_([p_origen, p_destino])).update({"estado": "ocupado"}, synchronize_session=False)
        db.commit()
        db.refresh(nuevo_jumper)
        return {"status": "ok", "empalme_id": nuevo_jumper.id, "tipo": "jumper"}

    if payload.fibra_a_id is None:
        raise HTTPException(400, "Se requiere `fibra_a_id` o `puerto_origen_id` para crear la conexión.")

    fibra_a = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == payload.fibra_a_id).first()
    if not fibra_a:
        raise HTTPException(404, f"La fibra #{payload.fibra_a_id} no existe.")

    extremo_a = (payload.extremo_a or "entrada").strip().lower()
    extremo_b = (payload.extremo_b or "salida").strip().lower() if payload.fibra_b_id else None

    # Validar anti-autoconexión en el mismo extremo
    if payload.fibra_b_id and payload.fibra_b_id == payload.fibra_a_id:
        if extremo_a == extremo_b:
            raise HTTPException(400, "Un hilo no puede empalmarse consigo mismo en el mismo extremo.")

    fibra_b = None
    if payload.fibra_b_id:
        fibra_b = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == payload.fibra_b_id).first()
        if not fibra_b:
            raise HTTPException(404, f"La fibra B #{payload.fibra_b_id} no existe.")

    puerto = None
    if payload.puerto_id:
        puerto = db.query(logica.FtthPuerto).filter(
            logica.FtthPuerto.id == payload.puerto_id,
            logica.FtthPuerto.elemento_id == elem_id
        ).first()
        if not puerto:
            raise HTTPException(404, f"El puerto #{payload.puerto_id} no pertenece al nodo #{elem_id}.")
        if _puerto_esta_bloqueado(puerto):
            raise HTTPException(400, f"El puerto #{puerto.puerto_no} está marcado como Bloqueado y no admite conexiones.")
        disp_puerto = db.query(logica.FtthDispositivo).filter(logica.FtthDispositivo.id == puerto.dispositivo_id).first()
        if disp_puerto and _es_splitter_ac(disp_puerto, db) and str(puerto.direccion or "").upper() == "OUT":
            raise HTTPException(
                400,
                "Las salidas (OUT) de un Splitter de Cliente (AC) son exclusivas para conectar clientes. "
                "No se pueden fusionar con hilos de cables de red; utiliza un Splitter AF para fusionar con hilos o splitters."
            )

    # Unicidad estricta 1 a 1 por extremo en este nodo
    existente_a = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.nodo_id == elem_id,
        or_(
            and_(logica.FtthEmpalme.fibra_a_id == payload.fibra_a_id, logica.FtthEmpalme.extremo_a == extremo_a),
            and_(logica.FtthEmpalme.fibra_b_id == payload.fibra_a_id, logica.FtthEmpalme.extremo_b == extremo_a),
        )
    ).first()
    if existente_a:
        raise HTTPException(400, f"El hilo #{payload.fibra_a_id} ({extremo_a}) ya tiene un empalme activo en este nodo (id #{existente_a.id}).")

    if payload.fibra_b_id:
        existente_b = db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elem_id,
            or_(
                and_(logica.FtthEmpalme.fibra_a_id == payload.fibra_b_id, logica.FtthEmpalme.extremo_a == extremo_b),
                and_(logica.FtthEmpalme.fibra_b_id == payload.fibra_b_id, logica.FtthEmpalme.extremo_b == extremo_b),
            )
        ).first()
        if existente_b:
            raise HTTPException(400, f"El hilo B #{payload.fibra_b_id} ({extremo_b}) ya está ocupado en otro empalme (id #{existente_b.id}).")

    if payload.puerto_id:
        existente_p = db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elem_id,
            logica.FtthEmpalme.puerto_id == payload.puerto_id
        ).first()
        if existente_p:
            raise HTTPException(400, f"El puerto #{payload.puerto_id} ya está conectado al empalme #{existente_p.id}.")

    # Bandeja y slot
    bandeja_id = payload.bandeja_id
    slot = payload.slot
    if bandeja_id:
        bandeja = db.query(logica.FtthBandeja).filter(
            logica.FtthBandeja.id == bandeja_id,
            logica.FtthBandeja.elemento_id == elem_id
        ).first()
        if not bandeja:
            raise HTTPException(404, f"La bandeja #{bandeja_id} no pertenece al nodo #{elem_id}.")
        if slot is not None:
            if slot < 1 or slot > (bandeja.slots or 12):
                raise HTTPException(400, f"El slot {slot} está fuera del rango de la bandeja (1..{bandeja.slots}).")
            ocupado_slot = db.query(logica.FtthEmpalme).filter(
                logica.FtthEmpalme.bandeja_id == bandeja_id,
                logica.FtthEmpalme.slot == slot
            ).first()
            if ocupado_slot:
                raise HTTPException(400, f"El slot {slot} de la bandeja #{bandeja_id} ya está ocupado.")
    else:
        bandeja, slot = _bandeja_para_empalmes(db, caja, 1)
        bandeja_id = bandeja.id

    tipo = payload.tipo or ("paso" if payload.fibra_b_id else ("conector" if payload.puerto_id else "sangrado"))

    nuevo = logica.FtthEmpalme(
        proyecto_id=caja.proyecto_id,
        nodo_id=elem_id,
        bandeja_id=bandeja_id,
        slot=slot,
        fibra_a_id=payload.fibra_a_id,
        extremo_a=extremo_a,
        fibra_b_id=payload.fibra_b_id,
        extremo_b=extremo_b,
        puerto_id=payload.puerto_id,
        tipo=tipo,
        etiqueta=payload.etiqueta,
        propiedades=payload.propiedades or {},
    )
    db.add(nuevo)

    fibra_a.estado = "empalmado" if payload.fibra_b_id else ("conectado" if payload.puerto_id else "reservado")
    if fibra_b:
        fibra_b.estado = "empalmado"
    if puerto:
        puerto.estado = "ocupado"

    db.commit()
    db.refresh(nuevo)

    return {
        "id": nuevo.id,
        "nodo_id": nuevo.nodo_id,
        "bandeja_id": nuevo.bandeja_id,
        "slot": nuevo.slot,
        "fibra_a_id": nuevo.fibra_a_id,
        "extremo_a": nuevo.extremo_a,
        "fibra_b_id": nuevo.fibra_b_id,
        "extremo_b": nuevo.extremo_b,
        "puerto_id": nuevo.puerto_id,
        "tipo": nuevo.tipo,
        "etiqueta": nuevo.etiqueta,
        "propiedades": nuevo.propiedades or {},
    }


@router.put("/elementos/{elem_id}/empalmes/{empalme_id}", summary="Modificar o reubicar slot de un empalme")
def actualizar_empalme(
    elem_id: int, empalme_id: int, payload: EmpalmeUpdate, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)

    empalme = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.id == empalme_id,
        logica.FtthEmpalme.nodo_id == elem_id
    ).first()
    if not empalme:
        raise HTTPException(404, f"El empalme #{empalme_id} no existe en el nodo #{elem_id}.")

    # Validación de reubicación de slot con la misma rigurosidad
    bandeja_id = payload.bandeja_id if payload.bandeja_id is not None else empalme.bandeja_id
    slot = payload.slot if payload.slot is not None else empalme.slot

    if payload.bandeja_id is not None or payload.slot is not None:
        if bandeja_id:
            bandeja = db.query(logica.FtthBandeja).filter(
                logica.FtthBandeja.id == bandeja_id,
                logica.FtthBandeja.elemento_id == elem_id
            ).first()
            if not bandeja:
                raise HTTPException(404, f"La bandeja #{bandeja_id} no pertenece al nodo #{elem_id}.")
            if slot is not None:
                if slot < 1 or slot > (bandeja.slots or 12):
                    raise HTTPException(400, f"El slot {slot} está fuera del rango de la bandeja (1..{bandeja.slots}).")
                # Verificar ocupación por OTRO empalme
                ocupado = db.query(logica.FtthEmpalme).filter(
                    logica.FtthEmpalme.bandeja_id == bandeja_id,
                    logica.FtthEmpalme.slot == slot,
                    logica.FtthEmpalme.id != empalme_id
                ).first()
                if ocupado:
                    raise HTTPException(400, f"El slot {slot} de la bandeja #{bandeja_id} ya está ocupado por el empalme #{ocupado.id}.")

        empalme.bandeja_id = bandeja_id
        empalme.slot = slot

    if payload.tipo:
        empalme.tipo = payload.tipo
    if payload.extremo_a is not None:
        empalme.extremo_a = payload.extremo_a
    if payload.extremo_b is not None:
        empalme.extremo_b = payload.extremo_b
    if payload.etiqueta is not None:
        empalme.etiqueta = payload.etiqueta
    if payload.propiedades is not None:
        from sqlalchemy.orm.attributes import flag_modified
        props = dict(empalme.propiedades or {})
        props.update(payload.propiedades)
        empalme.propiedades = props
        flag_modified(empalme, "propiedades")

    db.commit()
    db.refresh(empalme)

    return {
        "id": empalme.id,
        "bandeja_id": empalme.bandeja_id,
        "slot": empalme.slot,
        "fibra_a_id": empalme.fibra_a_id,
        "extremo_a": empalme.extremo_a,
        "fibra_b_id": empalme.fibra_b_id,
        "extremo_b": empalme.extremo_b,
        "puerto_id": empalme.puerto_id,
        "tipo": empalme.tipo,
        "propiedades": empalme.propiedades or {},
    }


@router.delete("/elementos/{elem_id}/empalmes/{empalme_id}", summary="Eliminar un empalme y liberar sus hilos/puerto")
def eliminar_empalme(
    elem_id: int, empalme_id: int, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)

    empalme = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.id == empalme_id,
        logica.FtthEmpalme.nodo_id == elem_id
    ).first()
    if not empalme:
        raise HTTPException(404, f"El empalme #{empalme_id} no existe en el nodo #{elem_id}.")

    # Liberar fibra A
    fibra_a = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == empalme.fibra_a_id).first()
    if fibra_a:
        fibra_a.estado = "libre"

    # Liberar fibra B si existía
    if empalme.fibra_b_id:
        fibra_b = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == empalme.fibra_b_id).first()
        if fibra_b:
            fibra_b.estado = "libre"

    # Liberar puerto si existía
    if empalme.puerto_id:
        puerto = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == empalme.puerto_id).first()
        if puerto:
            puerto.estado = "libre"

    db.delete(empalme)
    db.commit()

    return {
        "status": "ok",
        "empalme_id": empalme_id,
        "nodo_id": elem_id,
        "mensaje": "Empalme eliminado y extremos liberados."
    }


@router.put("/elementos/{elem_id}/empalmes/fusiones", summary="Sincronizar masivamente las fusiones del diagrama (con waypoints)")
def sincronizar_fusiones_diagrama(
    elem_id: int, payload: FusionesSync, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)

    # Actualizar o insertar las fusiones recibidas
    procesadas = 0
    ids_activos = set()
    for item in payload.fusiones:
        strand_id = item.strandId
        port_val = str(item.portId).strip()
        port_num = int(port_val) if port_val.isdigit() else None

        # Si el puerto viene como 'IN-1' o id
        puerto_id = port_num
        if puerto_id is None and port_val.upper() in ("IN", "IN-1"):
            p_in = db.query(logica.FtthPuerto).filter(
                logica.FtthPuerto.elemento_id == elem_id,
                logica.FtthPuerto.direccion == "IN"
            ).first()
            if p_in:
                puerto_id = p_in.id

        emp = db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elem_id,
            logica.FtthEmpalme.fibra_a_id == strand_id
        ).first()

        props = {"waypoints": item.waypoints or []}

        if emp:
            emp.puerto_id = puerto_id
            emp.propiedades = props
            emp.tipo = "conector" if puerto_id else emp.tipo
        else:
            bandeja, slot = _bandeja_para_empalmes(db, caja, 1)
            emp = logica.FtthEmpalme(
                proyecto_id=caja.proyecto_id,
                nodo_id=elem_id,
                bandeja_id=bandeja.id,
                slot=slot,
                fibra_a_id=strand_id,
                extremo_a="entrada",
                puerto_id=puerto_id,
                tipo="conector" if puerto_id else "sangrado",
                propiedades=props,
            )
            db.add(emp)
            db.flush()

        ids_activos.add(emp.id)

        fibra = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == strand_id).first()
        if fibra:
            fibra.estado = "conectado" if puerto_id else "reservado"

        if puerto_id:
            puerto = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == puerto_id).first()
            if puerto:
                puerto.estado = "ocupado"

        procesadas += 1

    # Eliminar fusiones del nodo que ya no vienen en el payload
    existentes = db.query(logica.FtthEmpalme).filter(logica.FtthEmpalme.nodo_id == elem_id).all()
    for emp_old in existentes:
        if emp_old.id not in ids_activos:
            if emp_old.fibra_a_id:
                f_a = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == emp_old.fibra_a_id).first()
                if f_a:
                    f_a.estado = "libre"
            if emp_old.fibra_b_id:
                f_b = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == emp_old.fibra_b_id).first()
                if f_b:
                    f_b.estado = "libre"
            if emp_old.puerto_id:
                p_old = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == emp_old.puerto_id).first()
                if p_old:
                    p_old.estado = "libre"
            db.delete(emp_old)

    db.commit()
    return {
        "status": "ok",
        "nodo_id": elem_id,
        "fusiones_sincronizadas": procesadas
    }


# ═════════════════════════════════════════════════════════════════════════════
# Trazabilidad Óptica (Iluminar)
# ═════════════════════════════════════════════════════════════════════════════

@router.get("/fibras/{fibra_id}/traza", summary="Obtener la traza óptica de una fibra y ramificaciones")
def traza_fibra(fibra_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    fibra = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fibra_id).first()
    if not fibra:
        raise HTTPException(404, f"La fibra #{fibra_id} no existe.")

    cable = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == fibra.elemento_id).first()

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
                        logica.FtthPuerto.direccion == "OUT"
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
                            "fibra_id": target_fid
                        })
        else:
            otro_hilo_id = emp.fibra_b_id if emp.fibra_a_id == fibra_id else emp.fibra_a_id
            paso_info["conectado_a_fibra_id"] = otro_hilo_id

        pasos.append(paso_info)

    return {
        "fibra_id": fibra.id,
        "cable_id": cable.id if cable else None,
        "cable_nombre": cable.nombre if cable else None,
        "hilo_global_no": fibra.hilo_global_no,
        "hilo_no_en_tubo": fibra.hilo_no_en_tubo,
        "color": fibra.color,
        "color_hex": fibra.color_hex,
        "estado": fibra.estado,
        "pasos": pasos,
        "ramifica_a": ramifica_a if ramifica_a else None,
    }

@router.post("/elementos/{elem_id}/conexiones-sincronizar", summary="Sincronizar en bloque todas las conexiones de un contenedor/armario")
def sincronizar_conexiones_nodo(elem_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    from app.config import POP_V25_ENABLED
    if not POP_V25_ENABLED:
        raise HTTPException(
            status_code=410,
            detail="El endpoint de sincronización masiva del puente v25 está desactivado (POP_V25_ENABLED=False). Usa la API nativa de conexiones."
        )
    caja = _nodo_para_conmutar(elem_id, db)
    base_revision = payload.get("base_revision")
    if base_revision is not None and int(base_revision) != int(getattr(caja, "revision", 0) or 0):
        raise HTTPException(
            status_code=409,
            detail=f"Conflicto de revisión: el contenedor está en revisión {getattr(caja, 'revision', 0)} y se envió {base_revision}."
        )
    lista = payload.get("conexiones") or []

    # Resolución de extremos (el frontend manda IDs reales y, si no, la
    # etiqueta que pinta el HTML v25: «PON 1», «SFP+ 1», «OUT 2», «Hilo 7»…).
    def _digits(valor: Any) -> int:
        digitos = "".join([c for c in str(valor or "") if c.isdigit()])
        return int(digitos) if digitos else 0

    def _resolver_puerto(equipo_id: int, texto: Any):
        """Puerto real del equipo a partir de la etiqueta que pinta el v25."""
        consulta = db.query(logica.FtthPuerto).filter(
            logica.FtthPuerto.dispositivo_id == int(equipo_id)
        )
        etiqueta = str(texto or "").strip()
        if etiqueta:
            fila = consulta.filter(logica.FtthPuerto.etiqueta == etiqueta).first()
            if fila:
                return fila
            partes = etiqueta.upper().replace("-", " ").replace("_", " ").split()
            if len(partes) == 2 and partes[1].isdigit():
                fila = consulta.filter(
                    logica.FtthPuerto.direccion == partes[0],
                    logica.FtthPuerto.puerto_no == int(partes[1]),
                ).first()
                if fila:
                    return fila
        numero = _digits(texto)
        if numero and not any(caracter.isalpha() for caracter in etiqueta):
            return consulta.filter(logica.FtthPuerto.puerto_no == numero).first()
        return None

    def _resolver_fibra(cable_id: int, texto: Any):
        """Hilo real del cable a partir de «Hilo N» (por número global o posición)."""
        numero = _digits(texto)
        if not numero:
            return None
        filas = (
            db.query(logica.FtthCableFibra)
            .filter(logica.FtthCableFibra.elemento_id == int(cable_id))
            .order_by(logica.FtthCableFibra.hilo_global_no, logica.FtthCableFibra.id)
            .all()
        )
        if not filas:
            return None
        for fila in filas:
            if fila.hilo_global_no == numero:
                return fila
        if 1 <= numero <= len(filas):
            return filas[numero - 1]
        return next((f for f in filas if f.hilo_no_en_tubo == numero), None)

    # 0. Resolver TODAS las conexiones antes de tocar nada: si alguna no existe
    #    en Map OLT se rechaza el guardado SIN borrar las conexiones anteriores.
    #    (Antes se borraban primero y las que no se resolvían se perdían en
    #    silencio: el frontend mostraba «guardado» con guardadas = 0.)
    resueltas: List[Dict[str, Any]] = []
    omitidas: List[str] = []

    for indice, item in enumerate(lista, start=1):
        f = item.get("from") or {}
        t = item.get("to") or {}
        from_type = str(item.get("fromType") or f.get("type") or "").upper()
        to_type = str(item.get("toType") or t.get("type") or "").upper()
        from_eq = item.get("fromEqId") or f.get("eqId")
        to_eq = item.get("toEqId") or t.get("eqId")
        from_port = item.get("fromPort") if item.get("fromPort") is not None else f.get("port")
        to_port = item.get("toPort") if item.get("toPort") is not None else t.get("port")

        port_a = f.get("mapoltPortId") or item.get("fromPortId")
        port_b = t.get("mapoltPortId") or item.get("toPortId")
        fibra_a = f.get("mapoltFibraId") or item.get("fromFibraId")
        fibra_b = t.get("mapoltFibraId") or item.get("toFibraId")

        # Fallbacks por etiqueta cuando el cliente no mandó el ID directo.
        if not port_a and from_eq and from_type != "CABLE":
            fila = _resolver_puerto(int(from_eq), from_port)
            port_a = fila.id if fila else None
        if not port_b and to_eq and to_type != "CABLE":
            fila = _resolver_puerto(int(to_eq), to_port)
            port_b = fila.id if fila else None
        if not fibra_a and from_eq and from_type == "CABLE":
            fila = _resolver_fibra(int(from_eq), from_port)
            fibra_a = fila.id if fila else None
        if not fibra_b and to_eq and to_type == "CABLE":
            fila = _resolver_fibra(int(to_eq), to_port)
            fibra_b = fila.id if fila else None

        # Los IDs recibidos tienen que existir de verdad en la base.
        puerto_a = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == int(port_a)).first() if port_a else None
        puerto_b = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == int(port_b)).first() if port_b else None
        fibra_a_fila = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == int(fibra_a)).first() if fibra_a else None
        fibra_b_fila = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == int(fibra_b)).first() if fibra_b else None

        if port_a and not puerto_a:
            omitidas.append(f"#{indice}: el puerto {from_port or port_a} no existe en Map OLT.")
            continue
        if port_b and not puerto_b:
            omitidas.append(f"#{indice}: el puerto {to_port or port_b} no existe en Map OLT.")
            continue
        if fibra_a and not fibra_a_fila:
            omitidas.append(f"#{indice}: el hilo {from_port or fibra_a} no existe en Map OLT.")
            continue
        if fibra_b and not fibra_b_fila:
            omitidas.append(f"#{indice}: el hilo {to_port or fibra_b} no existe en Map OLT.")
            continue

        origen = bool(item.get("origin"))
        senal = item.get("signal") or None
        cara_a = item.get("fromFace") or f.get("face")
        cara_b = item.get("toFace") or t.get("face")

        if puerto_a and puerto_b:
            resueltas.append({
                "tipo": "jumper",
                "puerto_a": int(puerto_a.id),
                "puerto_b": int(puerto_b.id),
                "cara_a": cara_a,
                "cara_b": cara_b,
                "from_type": from_type,
                "to_type": to_type,
                "origen": origen,
                "senal": senal,
            })
        elif (fibra_a_fila and puerto_b) or (fibra_b_fila and puerto_a):
            desde_fibra = fibra_a_fila is not None
            fibra_fila = fibra_a_fila or fibra_b_fila
            puerto_fila = puerto_b or puerto_a
            resueltas.append({
                "tipo": "conector",
                "fibra": int(fibra_fila.id),
                "puerto": int(puerto_fila.id),
                "extremo": ((f.get("mapoltExtremo") if desde_fibra else t.get("mapoltExtremo"))
                            or "B"),
                "desde_fibra": desde_fibra,
                "cara_a": cara_a,
                "cara_b": cara_b,
                "from_type": from_type,
                "to_type": to_type,
                "origen": origen,
                "senal": senal,
            })
        elif fibra_a_fila and fibra_b_fila:
            resueltas.append({
                "tipo": "fusion",
                "fibra_a": int(fibra_a_fila.id),
                "fibra_b": int(fibra_b_fila.id),
                "extremo_a": f.get("mapoltExtremo") or "entrada",
                "extremo_b": t.get("mapoltExtremo") or "salida",
                "origen": origen,
                "senal": senal,
            })
        else:
            omitidas.append(
                f"#{indice}: no se pudo identificar el extremo "
                f"({from_type or '?'} {from_port or '?'} → {to_type or '?'} {to_port or '?'})."
            )

    if omitidas:
        detalle = " | ".join(omitidas[:8])
        if len(omitidas) > 8:
            detalle += f" | (+{len(omitidas) - 8} más)"
        raise HTTPException(
            400,
            f"No se guardó nada: {len(omitidas)} conexión(es) no existen en Map OLT. {detalle}",
        )

    # 1. Liberar las conexiones y las fibras previas del nodo (ya está todo
    #    resuelto: aquí no se puede perder ninguna conexión).
    empalmes_previos = db.query(logica.FtthEmpalme).filter(logica.FtthEmpalme.nodo_id == elem_id).all()
    fibras_previas = set()
    for emp in empalmes_previos:
        if emp.fibra_a_id and emp.fibra_a_id > 0:
            fibras_previas.add(emp.fibra_a_id)
        if emp.fibra_b_id and emp.fibra_b_id > 0:
            fibras_previas.add(emp.fibra_b_id)
        db.delete(emp)
    db.flush()

    for fid in fibras_previas:
        f_rec = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fid).first()
        if f_rec and f_rec.estado == "ocupado":
            f_rec.estado = "libre"

    # 2. Crear las conexiones resueltas
    guardados = []
    puertos_ocupados = set()
    fibras_ocupadas = set()

    for resuelta in resueltas:
        if resuelta["tipo"] == "jumper":
            p_origen = resuelta["puerto_a"]
            p_destino = resuelta["puerto_b"]
            emp = logica.FtthEmpalme(
                proyecto_id=caja.proyecto_id,
                nodo_id=elem_id,
                fibra_a_id=-p_origen,
                puerto_id=p_destino,
                tipo="jumper",
                extremo_a="entrada",
                extremo_b="salida",
                etiqueta="Jumper OLT-ODF" if resuelta["origen"] else "Jumper",
                propiedades={
                    "origen": "pop_gestor_v25",
                    "tipo_enlace": "jumper",
                    "puerto_origen_id": p_origen,
                    "puerto_destino_id": p_destino,
                    "fromFace": resuelta["cara_a"],
                    "toFace": resuelta["cara_b"],
                    "fromType": resuelta["from_type"],
                    "toType": resuelta["to_type"],
                    "isOrigin": resuelta["origen"],
                    "signal": resuelta["senal"],
                }
            )
            db.add(emp)
            puertos_ocupados.update({p_origen, p_destino})
            guardados.append(emp)

        elif resuelta["tipo"] == "conector":
            fid = resuelta["fibra"]
            pid = resuelta["puerto"]
            emp = logica.FtthEmpalme(
                proyecto_id=caja.proyecto_id,
                nodo_id=elem_id,
                fibra_a_id=fid,
                puerto_id=pid,
                tipo="conector",
                extremo_a=resuelta["extremo"],
                extremo_b="salida",
                etiqueta="Conector ODF-Fibra",
                propiedades={
                    "origen": "pop_gestor_v25",
                    "tipo_enlace": "conector",
                    "puerto_id": pid,
                    "fibra_id": fid,
                    # Orientación real del tramo: sin ella la trazabilidad
                    # reaparecía invertida al recargar el armario.
                    "desde_fibra": resuelta["desde_fibra"],
                    "fromFace": resuelta["cara_a"],
                    "toFace": resuelta["cara_b"],
                    "fromType": resuelta["from_type"],
                    "toType": resuelta["to_type"],
                    "isOrigin": resuelta["origen"],
                    "signal": resuelta["senal"],
                }
            )
            db.add(emp)
            puertos_ocupados.add(pid)
            fibras_ocupadas.add(fid)
            guardados.append(emp)

            f_rec = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fid).first()
            if f_rec:
                f_rec.estado = "ocupado"

        elif resuelta["tipo"] == "fusion":
            fa = resuelta["fibra_a"]
            fb = resuelta["fibra_b"]
            emp = logica.FtthEmpalme(
                proyecto_id=caja.proyecto_id,
                nodo_id=elem_id,
                fibra_a_id=fa,
                fibra_b_id=fb,
                tipo="paso",
                extremo_a=resuelta["extremo_a"],
                extremo_b=resuelta["extremo_b"],
                etiqueta="Fusión Fibra-Fibra",
                propiedades={
                    "origen": "pop_gestor_v25",
                    "tipo_enlace": "fusion",
                    "isOrigin": resuelta["origen"],
                    "signal": resuelta["senal"],
                }
            )
            db.add(emp)
            fibras_ocupadas.update({fa, fb})
            guardados.append(emp)

            for fid in (fa, fb):
                f_rec = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fid).first()
                if f_rec:
                    f_rec.estado = "ocupado"

    db.flush()

    # 3. Actualizar estados de puertos del nodo
    todos_puertos = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.elemento_id == elem_id).all()
    for p in todos_puertos:
        nuevo_estado = "ocupado" if p.id in puertos_ocupados else "libre"
        if p.estado != nuevo_estado:
            p.estado = nuevo_estado

    # 4. Actualizar estados de fibras
    if fibras_ocupadas:
        db.query(logica.FtthCableFibra).filter(
            logica.FtthCableFibra.id.in_(list(fibras_ocupadas))
        ).update({"estado": "ocupado"}, synchronize_session=False)

    db.commit()
    return {"status": "ok", "guardadas": len(guardados), "total": len(lista)}


@router.get("/continuidad-hilo", summary="Obtener la cadena completa de cables e hilos fusionados de un hilo")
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


@router.get("/traza-luz", summary="Paso de luz direccional (left=hacia la OLT, right=hacia clientes)")
def traza_luz(
    direccion: str = "right",
    fibra_id: Optional[int] = None,
    puerto_id: Optional[int] = None,
    empalme_id: Optional[int] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from app.domain.trazabilidad_optica import trazar_luz_direccional
    return trazar_luz_direccional(db, fibra_id, puerto_id, empalme_id, direccion)
