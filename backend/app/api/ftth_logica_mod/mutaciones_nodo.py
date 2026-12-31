"""Endpoints de mutación de posiciones, dispositivos, puertos, bandejas y cables del nodo."""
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
    CATEGORIAS_CON_HILOS,
    CATEGORIAS_NODO,
    CATEGORIAS_SIN_CONMUTAR,
    ETIQUETA_SIN_BUFFER,
    FALLBACK_FIBRAS_POR_TUBO,
    FALLBACK_TUBOS,
    MAX_FIBRAS_POR_TUBO,
    MAX_HILOS_TOTAL,
    MAX_TUBOS,
    TIPOS_BANDEJA,
    TIPOS_DISPOSITIVO,
    TIPOS_SIN_PUERTOS,
    _nombre_elemento,
    _parametros_materializacion,
    _propiedades_tipo,
    _to_float,
    _to_int,
    _validar_parametros,
    exigir_elemento_tenant,
    exigir_elemento_y_cable_tenant,
)
from app.api.ftth_logica_mod.cables_hilos import (
    _conteos_logicos,
    _materializar,
    _serializar_extremos,
    sincronizar_extremos_cable,
)


from app.api.ftth_logica_mod.bandejas_dispositivos import (
    DispositivoNota,
    PuertoUpdate,
    _nodo_para_conmutar,
    _parsear_division,
)
from app.api.ftth_logica_mod.nodo_dto import _nombre_cable, obtener_nodo

router = APIRouter(prefix="/api", tags=["ftth-logica"])

class PosicionDiagrama(BaseModel):
    dispositivo_id: int
    x: float
    y: float


class PosicionesDiagrama(BaseModel):
    posiciones: List[PosicionDiagrama] = []


# Tope de cordura de una coordenada del lienzo (px). El diagrama es un lienzo
# libre (los aparatos se pueden mover a cualquier lado, incluso con x/y
# negativas), pero un arrastre desbocado no debe guardar un número absurdo:
# 100.000 px es ~300 veces el ancho de una tarjeta.
COORDENADA_MAX = 100000.0


def _coordenada(valor: float, campo: str, dispositivo_id: int) -> float:
    """Valida una coordenada del lienzo (finita y dentro del tope)."""
    if not math.isfinite(valor):
        raise HTTPException(
            400, f"La coordenada {campo} del aparato #{dispositivo_id} no es un numero valido."
        )
    if abs(valor) > COORDENADA_MAX:
        raise HTTPException(
            400,
            f"La coordenada {campo} del aparato #{dispositivo_id} se sale del lienzo "
            f"(maximo {int(COORDENADA_MAX)} px).",
        )
    return round(float(valor), 2)


@router.put(
    "/elementos/{elem_id}/diagrama/posiciones",
    summary="Guardar el orden de los aparatos en el diagrama del nodo",
    dependencies=[Depends(exigir_elemento_tenant)],
)
def guardar_posiciones_diagrama(
    elem_id: int, payload: PosicionesDiagrama, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    elemento = _nodo_para_conmutar(elem_id, db)

    dispositivos = {
        d.id: d
        for d in db.query(logica.FtthDispositivo)
        .filter(logica.FtthDispositivo.elemento_id == elem_id)
        .all()
    }
    existentes = {
        p.dispositivo_id: p
        for p in db.query(logica.FtthDiagramaPosicion)
        .filter(logica.FtthDiagramaPosicion.elemento_id == elem_id)
        .all()
    }

    guardadas: List[Dict[str, Any]] = []
    for item in payload.posiciones:
        if item.dispositivo_id not in dispositivos:
            raise HTTPException(
                404,
                f"El dispositivo #{item.dispositivo_id} no esta en el elemento #{elem_id}.",
            )
        x = _coordenada(item.x, "x", item.dispositivo_id)
        y = _coordenada(item.y, "y", item.dispositivo_id)

        fila = existentes.get(item.dispositivo_id)
        if fila is None:
            fila = logica.FtthDiagramaPosicion(
                proyecto_id=elemento.proyecto_id,
                elemento_id=elemento.id,
                dispositivo_id=item.dispositivo_id,
                x=x,
                y=y,
            )
            db.add(fila)
            existentes[item.dispositivo_id] = fila
        else:
            fila.x = x
            fila.y = y

        guardadas.append({"dispositivo_id": item.dispositivo_id, "x": x, "y": y})

    db.commit()
    return {
        "status": "ok",
        "elemento_id": elemento.id,
        "guardadas": len(guardadas),
        "posiciones": guardadas,
    }


@router.delete(
    "/elementos/{elem_id}/diagrama/posiciones",
    summary="Restablecer el orden del diagrama (borra las posiciones guardadas)",
    dependencies=[Depends(exigir_elemento_tenant)],
)
def restablecer_posiciones_diagrama(elem_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    elemento = _nodo_para_conmutar(elem_id, db)
    borradas = (
        db.query(logica.FtthDiagramaPosicion)
        .filter(logica.FtthDiagramaPosicion.elemento_id == elem_id)
        .delete(synchronize_session=False)
    )
    db.commit()
    return {
        "status": "ok",
        "elemento_id": elemento.id,
        "posiciones_borradas": int(borradas or 0),
    }


# ── Edición de etiqueta/anotación del dispositivo ────────────────────────────


@router.patch(
    "/elementos/{elem_id}/dispositivos/{dispositivo_id}",
    summary="Actualizar propiedades, plantilla, etiqueta o anotación de un dispositivo",
    dependencies=[Depends(exigir_elemento_tenant)],
)
def actualizar_dispositivo(
    elem_id: int,
    dispositivo_id: int,
    payload: DispositivoNota,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from sqlalchemy.orm.attributes import flag_modified

    elemento = _nodo_para_conmutar(elem_id, db)
    dispositivo = (
        db.query(logica.FtthDispositivo)
        .filter(
            logica.FtthDispositivo.id == dispositivo_id,
            logica.FtthDispositivo.elemento_id == elemento.id,
        )
        .first()
    )
    if not dispositivo:
        raise HTTPException(404, f"El dispositivo #{dispositivo_id} no esta en el elemento #{elem_id}.")

    props_inst = dict(getattr(dispositivo, "propiedades", None) or {})

    # Si cambia la plantilla (tipo_id) del dispositivo (splitter, olt, odf, etc.)
    if payload.tipo_id is not None and payload.tipo_id != dispositivo.tipo_id:
        nueva_plantilla = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == payload.tipo_id).first()
        if not nueva_plantilla:
            raise HTTPException(404, f"La plantilla de tipo #{payload.tipo_id} no existe.")
        p_new = dict(getattr(nueva_plantilla, "propiedades", None) or {})

        if dispositivo.tipo == "splitter":
            div_raw = p_new.get("division") or dispositivo.division
            parsed = _parsear_division(div_raw)
            new_in, new_out = parsed if parsed else (dispositivo.puertos_in or 1, dispositivo.puertos_out or 8)
            new_div = f"{new_in}x{new_out}"

            # Si cambia la cantidad de puertos, verificar que no tenga empalmes activos
            if (new_in != dispositivo.puertos_in) or (new_out != dispositivo.puertos_out):
                puertos_actuales = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.dispositivo_id == dispositivo.id).all()
                ids_puertos = [p.id for p in puertos_actuales]
                if ids_puertos:
                    emp_activos = db.query(logica.FtthEmpalme).filter(
                        logica.FtthEmpalme.nodo_id == elem_id,
                        or_(
                            logica.FtthEmpalme.puerto_id.in_(ids_puertos),
                            logica.FtthEmpalme.fibra_a_id.in_([-pid for pid in ids_puertos]),
                        )
                    ).count()
                    if emp_activos > 0:
                        raise HTTPException(
                            400,
                            f"No se puede cambiar a un tipo con diferente número de puertos ({new_div}) "
                            f"porque este splitter tiene {emp_activos} conexión(es) activa(s). Desconéctalas primero."
                        )
                    for p in puertos_actuales:
                        db.delete(p)
                    db.flush()

                conector = p_new.get("tipo_conector")
                for i in range(1, (new_in or 0) + 1):
                    db.add(logica.FtthPuerto(
                        proyecto_id=elemento.proyecto_id,
                        dispositivo_id=dispositivo.id,
                        elemento_id=elem_id,
                        direccion="IN",
                        puerto_no=i,
                        tipo_conector=conector,
                        estado="libre",
                        etiqueta=f"IN {i}",
                    ))
                for i in range(1, (new_out or 0) + 1):
                    db.add(logica.FtthPuerto(
                        proyecto_id=elemento.proyecto_id,
                        dispositivo_id=dispositivo.id,
                        elemento_id=elem_id,
                        direccion="OUT",
                        puerto_no=i,
                        tipo_conector=conector,
                        estado="libre",
                        etiqueta=f"OUT {i}",
                    ))
                dispositivo.puertos_in = new_in
                dispositivo.puertos_out = new_out
                dispositivo.division = new_div

            aten_tpl = _to_float(p_new.get("atenuacion"), None) or ATENUACION_SPLITTER.get(new_div)
            if payload.atenuacion_db is None and aten_tpl is not None:
                dispositivo.atenuacion_db = aten_tpl

            es_ac_tpl = str(p_new.get("clase") or "").strip().upper() == "AC" or bool(p_new.get("cliente"))
            if payload.cliente is None and payload.clase is None:
                props_inst["cliente"] = bool(es_ac_tpl)
                props_inst["clase"] = "AC" if es_ac_tpl else "AF"

        dispositivo.tipo_id = nueva_plantilla.id

    if payload.serie is not None:
        dispositivo.serie = (payload.serie or "").strip() or None
    if payload.atenuacion_db is not None:
        dispositivo.atenuacion_db = payload.atenuacion_db
    if payload.observaciones is not None:
        dispositivo.observaciones = payload.observaciones
    if payload.implantado is not None:
        props_inst["implantado"] = bool(payload.implantado)
    if payload.cliente is not None:
        props_inst["cliente"] = bool(payload.cliente)
        props_inst["clase"] = "AC" if payload.cliente else "AF"
    elif payload.clase is not None:
        es_ac_req = str(payload.clase).strip().upper() == "AC"
        props_inst["clase"] = "AC" if es_ac_req else "AF"
        props_inst["cliente"] = bool(es_ac_req)

    if payload.propiedades is not None:
        props_inst.update(payload.propiedades)
    if payload.etiquetas is not None:
        tags_list = payload.etiquetas if isinstance(payload.etiquetas, list) else [t.strip() for t in str(payload.etiquetas).split(',') if t.strip()]
        props_inst["etiquetas"] = tags_list
        props_inst["etiqueta"] = ", ".join(tags_list)
    elif payload.etiqueta is not None:
        props_inst["etiqueta"] = payload.etiqueta
        if "etiquetas" not in props_inst or not props_inst["etiquetas"]:
            props_inst["etiquetas"] = [payload.etiqueta] if payload.etiqueta else []

    tags_finales = props_inst.get("etiquetas") or []
    if tags_finales:
        colores_map = dict(props_inst.get("etiquetas_colores") or {})
        if payload.etiquetas_colores:
            colores_map.update(payload.etiquetas_colores)
        faltantes = [t for t in tags_finales if t not in colores_map]
        if faltantes:
            pid = elemento.proyecto_id or dispositivo.proyecto_id or 1
            etiquetas_db = db.query(fisicos.FtthEtiqueta).filter(
                (fisicos.FtthEtiqueta.proyecto_id == pid) | (fisicos.FtthEtiqueta.proyecto_id == 1) | (fisicos.FtthEtiqueta.proyecto_id.is_(None))
            ).all()
            tag_color_lookup = {e.nombre.strip().lower(): (e.color or "#0ea5e9") for e in etiquetas_db}
            for t in faltantes:
                colores_map[t] = tag_color_lookup.get(t.strip().lower(), "#0ea5e9")
        props_inst["etiquetas_colores"] = colores_map

    dispositivo.propiedades = props_inst
    flag_modified(dispositivo, "propiedades")
    dispositivo.actualizado_en = func.now()

    if payload.potencia_manual_dbm is not None:
        p_in = db.query(logica.FtthPuerto).filter_by(dispositivo_id=dispositivo.id, direccion="IN").first()
        if p_in:
            meta = db.query(logica.FtthConexionMeta).filter_by(puerto_id=p_in.id).first()
            if payload.potencia_manual_dbm <= -900:  # Borrar calibración
                if meta:
                    db.delete(meta)
            else:
                val_neg = -abs(float(payload.potencia_manual_dbm)) if float(payload.potencia_manual_dbm) != 0 else 0.0
                if not meta:
                    meta = logica.FtthConexionMeta(
                        contenedor_id=elemento.id,
                        puerto_id=p_in.id,
                        tx_dbm=val_neg,
                        senal="ACCESO",
                        origen_tipo="CALIBRACION"
                    )
                    db.add(meta)
                else:
                    meta.tx_dbm = val_neg

    db.commit()
    db.refresh(dispositivo)
    return {
        "id": dispositivo.id,
        "serie": dispositivo.serie,
        "tipo_id": dispositivo.tipo_id,
        "division": dispositivo.division,
        "atenuacion_db": dispositivo.atenuacion_db,
        "observaciones": dispositivo.observaciones,
        "propiedades": dispositivo.propiedades,
    }


def _validar_potencia_actual_puerto(elem_id: int, puerto, valor: float, db: Session) -> None:
    """Valida una medición de campo contra el motor de potencias (trazabilidad).

    Un splitter es pasivo: la potencia medida en un OUT no puede superar a la
    teórica (potencia que llega al IN - atenuación del puerto) más la tolerancia.
    Si el IN no tiene luz no hay referencia y se acepta el valor.
    """
    from app.domain.trazabilidad_optica import TOLERANCIA_MEDICION_DB

    if str(puerto.direccion or "").upper() != "OUT":
        return
    # Calcular la traza SIN la medición anterior de este puerto.
    props_prev = dict(puerto.propiedades or {})
    sin_override = dict(props_prev)
    sin_override.pop("potencia_actual", None)
    puerto.propiedades = sin_override
    db.flush()
    try:
        dto = obtener_nodo(elem_id, db)
    finally:
        puerto.propiedades = props_prev
        db.flush()
    p_dto = next((x for x in dto.get("puertos", []) if x.get("id") == puerto.id), None)
    teorica = p_dto.get("potencia_teorica") if p_dto else None
    if teorica is None:
        return
    maximo = round(teorica + TOLERANCIA_MEDICION_DB, 2)
    if valor > maximo:
        raise HTTPException(
            422,
            f"Potencia imposible: un splitter es pasivo y no amplifica. "
            f"Valor teórico en OUT {puerto.puerto_no}: {teorica:.2f} dBm "
            f"(máximo aceptado {maximo:.2f} dBm con tolerancia de "
            f"{TOLERANCIA_MEDICION_DB:.1f} dB). Ingresaste {valor:.2f} dBm.",
        )


@router.patch(
    "/elementos/{elem_id}/puertos/{puerto_id}",
    summary="Actualizar configuración individual de un puerto de splitter o dispositivo",
    dependencies=[Depends(exigir_elemento_tenant)],
)
def actualizar_puerto_dispositivo(
    elem_id: int,
    puerto_id: int,
    payload: PuertoUpdate,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from sqlalchemy.orm.attributes import flag_modified

    elemento = _nodo_para_conmutar(elem_id, db)
    puerto = (
        db.query(logica.FtthPuerto)
        .filter(
            logica.FtthPuerto.id == puerto_id,
            logica.FtthPuerto.elemento_id == elemento.id,
        )
        .first()
    )
    if not puerto:
        raise HTTPException(404, f"El puerto #{puerto_id} no existe en el elemento #{elem_id}.")

    p_props = dict(getattr(puerto, "propiedades", None) or {})

    if payload.limpiar_potencia_instalacion:
        p_props.pop("potencia_instalacion", None)
    elif payload.potencia_instalacion is not None:
        p_props["potencia_instalacion"] = float(payload.potencia_instalacion)

    if payload.limpiar_potencia_actual:
        p_props.pop("potencia_actual", None)
    elif payload.potencia_actual is not None:
        val_act = float(payload.potencia_actual)
        val_act = -abs(val_act) if val_act != 0 else 0.0
        _validar_potencia_actual_puerto(elem_id, puerto, val_act, db)
        p_props["potencia_actual"] = val_act

    if payload.bloqueado is not None:
        p_props["bloqueado"] = bool(payload.bloqueado)

    if payload.etiquetas is not None:
        p_props["etiquetas"] = payload.etiquetas.strip()

    if payload.observacion is not None:
        p_props["observacion"] = payload.observacion.strip()

    if payload.atenuacion_db is not None:
        p_props["atenuacion_db"] = float(payload.atenuacion_db)

    puerto.propiedades = p_props
    flag_modified(puerto, "propiedades")

    dispositivo = db.query(logica.FtthDispositivo).filter(logica.FtthDispositivo.id == puerto.dispositivo_id).first()
    if dispositivo:
        dispositivo.actualizado_en = func.now()

    db.commit()
    db.refresh(puerto)
    return {
        "id": puerto.id,
        "dispositivo_id": puerto.dispositivo_id,
        "puerto_no": puerto.puerto_no,
        "direccion": puerto.direccion,
        "propiedades": puerto.propiedades or {},
        "potencia_instalacion": p_props.get("potencia_instalacion"),
        "potencia_actual": p_props.get("potencia_actual"),
        "bloqueado": bool(p_props.get("bloqueado", False)),
        "etiquetas": p_props.get("etiquetas") or "",
        "observacion": p_props.get("observacion") or "",
    }


# ── Bajas del diagrama (F3) ─────────────────────────────────────────────────
# Quitar objetos de un nodo. Se limpia a mano lo que en PostgreSQL haria el
# ON DELETE, porque en SQLite las claves foraneas no se aplican solas: asi no
# quedan puertos ni referencias huerfanas.
# Las reglas finas (que se puede borrar en cada fase) se decidiran aparte; estas
# rutas solo garantizan que la baja es consistente.


@router.delete(
    "/elementos/{elem_id}/dispositivos/{dispositivo_id}",
    summary="Quitar un dispositivo del nodo (y sus puertos)",
    dependencies=[Depends(exigir_elemento_tenant)],
)
def eliminar_dispositivo(
    elem_id: int, dispositivo_id: int, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    elemento = _nodo_para_conmutar(elem_id, db)

    dispositivo = (
        db.query(logica.FtthDispositivo)
        .filter(
            logica.FtthDispositivo.id == dispositivo_id,
            logica.FtthDispositivo.elemento_id == elemento.id,
        )
        .first()
    )
    if not dispositivo:
        raise HTTPException(
            404, f"El dispositivo #{dispositivo_id} no esta en el elemento #{elem_id}."
        )

    puerto_ids = [p.id for p in db.query(logica.FtthPuerto).filter_by(dispositivo_id=dispositivo.id).all()]
    if puerto_ids:
        # Regla: No se puede eliminar si dependen otros splitters o clientes de sus salidas (OUT)
        puertos_out = db.query(logica.FtthPuerto).filter(
            logica.FtthPuerto.dispositivo_id == dispositivo.id,
            logica.FtthPuerto.direccion == "OUT"
        ).all()
        p_out_ids = [p.id for p in puertos_out]
        if p_out_ids:
            empalmes_out = db.query(logica.FtthEmpalme).filter(
                logica.FtthEmpalme.nodo_id == elemento.id,
                or_(
                    logica.FtthEmpalme.puerto_id.in_(p_out_ids),
                    logica.FtthEmpalme.fibra_a_id.in_([-pid for pid in p_out_ids]),
                    logica.FtthEmpalme.fibra_b_id.in_([-pid for pid in p_out_ids]),
                )
            ).all()
            if empalmes_out:
                nombres_dependientes = []
                for emp in empalmes_out:
                    otro_pid = None
                    props_emp = dict(emp.propiedades or {})
                    if props_emp.get("puerto_b_id"):
                        otro_pid = props_emp.get("puerto_b_id")
                    elif emp.fibra_a_id in [-pid for pid in p_out_ids] and emp.fibra_b_id and emp.fibra_b_id < 0:
                        otro_pid = -emp.fibra_b_id
                    elif emp.fibra_b_id in [-pid for pid in p_out_ids] and emp.fibra_a_id and emp.fibra_a_id < 0:
                        otro_pid = -emp.fibra_a_id

                    if otro_pid:
                        otro_disp = db.query(logica.FtthDispositivo).join(
                            logica.FtthPuerto, logica.FtthPuerto.dispositivo_id == logica.FtthDispositivo.id
                        ).filter(logica.FtthPuerto.id == otro_pid).first()
                        if otro_disp and otro_disp.id != dispositivo.id:
                            nom = otro_disp.serie or f"Splitter #{otro_disp.id}"
                            if nom not in nombres_dependientes:
                                nombres_dependientes.append(nom)

                if nombres_dependientes:
                    raise HTTPException(
                        400,
                        f"No se puede eliminar este splitter: el splitter '{', '.join(nombres_dependientes)}' depende de sus salidas (OUT). "
                        f"Debes eliminar primero los splitters dependientes."
                    )
                else:
                    raise HTTPException(
                        400,
                        f"No se puede eliminar este splitter: tiene {len(empalmes_out)} conexión(es) en sus puertos de salida (OUT) hacia clientes o cables de salida. "
                        f"Debes desconectar o eliminar primero los elementos dependientes."
                    )

        # Si no tiene dependencias aguas abajo, se liberan limpiamente las conexiones de entrada (IN)
        db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elemento.id,
            or_(
                logica.FtthEmpalme.puerto_id.in_(puerto_ids),
                logica.FtthEmpalme.fibra_a_id.in_([-pid for pid in puerto_ids]),
                logica.FtthEmpalme.fibra_b_id.in_([-pid for pid in puerto_ids]),
            )
        ).delete(synchronize_session=False)

    puertos = (
        db.query(logica.FtthPuerto)
        .filter(logica.FtthPuerto.dispositivo_id == dispositivo.id)
        .delete(synchronize_session=False)
    )

    # Su sitio en el lienzo se va con el: sin aparato no hay nada que ordenar.
    db.query(logica.FtthDiagramaPosicion).filter(
        logica.FtthDiagramaPosicion.dispositivo_id == dispositivo.id
    ).delete(synchronize_session=False)

    resumen = {
        "status": "ok",
        "elemento_id": elemento.id,
        "dispositivo_id": dispositivo.id,
        "tipo": dispositivo.tipo,
        "division": dispositivo.division,
        "puertos_eliminados": int(puertos or 0),
    }
    db.delete(dispositivo)
    db.commit()
    return resumen


@router.delete(
    "/elementos/{elem_id}/cables/{cable_id}",
    summary="Quitar una fibra (cable) del nodo: desancla aquí sus hilos",
    dependencies=[Depends(exigir_elemento_y_cable_tenant)],
)
def quitar_cable_del_nodo(
    elem_id: int, cable_id: int, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """
    Baja de una FIBRA desde el diagrama del nodo.

    Una fibra no es un aparato del nodo: lo que se quita es su anclaje aquí (los
    extremos de sus hilos que apuntan a este nodo), no el cable del mapa. Antes el
    diagrama mandaba el id del cable al endpoint de dispositivos y la API respondía,
    con razón, «El dispositivo #N no esta en el elemento #M».
    """
    elemento = _nodo_para_conmutar(elem_id, db)

    cable = (
        db.query(fisicos.FtthElemento)
        .filter(fisicos.FtthElemento.id == cable_id)
        .first()
    )
    if not cable:
        raise HTTPException(404, f"El elemento #{cable_id} no existe.")
    if (cable.categoria or "").lower() not in CATEGORIAS_CON_HILOS:
        raise HTTPException(
            400,
            f"El elemento #{cable_id} es de categoría '{cable.categoria}'. "
            "Solo los cables de fibra se anclan a un nodo.",
        )

    ids_fibras = [
        f.id
        for f in db.query(logica.FtthCableFibra)
        .filter(logica.FtthCableFibra.elemento_id == cable.id)
        .all()
    ]

    # Regla: No se puede eliminar el cable si tiene conexiones activas en este nodo
    if ids_fibras:
        conns_activas = db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elemento.id,
            or_(
                logica.FtthEmpalme.fibra_a_id.in_(ids_fibras),
                logica.FtthEmpalme.fibra_b_id.in_(ids_fibras),
            ),
        ).count()
        if conns_activas > 0:
            raise HTTPException(
                400,
                f"No se puede eliminar el cable del diagrama: tiene {conns_activas} conexión(es) activa(s) en este nodo. "
                f"Debes desconectar sus hilos primero."
            )

    poste_ref_id = logica._to_int(elemento.poste_ref_id)
    nodos_validos = [elemento.id] + ([poste_ref_id] if poste_ref_id else [])
    consulta = db.query(logica.FtthFibraExtremo).filter(
        logica.FtthFibraExtremo.nodo_id.in_(nodos_validos)
    )
    if ids_fibras:
        consulta = consulta.filter(logica.FtthFibraExtremo.fibra_id.in_(ids_fibras))
    anclados = consulta.all()
    esta_anclado_extremo = (cable.extremo_A_id in nodos_validos) or (cable.extremo_B_id in nodos_validos)
    if not anclados and not esta_anclado_extremo:
        raise HTTPException(
            404,
            f"El cable #{cable_id} no está anclado al nodo #{elem_id}.",
        )

    resumen = {
        "status": "ok",
        "elemento_id": elemento.id,
        "cable_id": cable.id,
        "nombre": _nombre_cable(cable, None),
        "extremos_soltados": len(anclados),
    }
    for fila in anclados:
        db.delete(fila)

    # Desanclar el extremo físico del cable en el contenedor
    props = dict(cable.propiedades_instancia or {})
    if cable.extremo_A_id in nodos_validos:
        cable.extremo_A_id = None
        props["lado_A"] = None
        props["extremo_A_id"] = None
    if cable.extremo_B_id in nodos_validos:
        cable.extremo_B_id = None
        props["lado_B"] = None
        props["extremo_B_id"] = None
    cable.propiedades_instancia = props

    db.commit()
    return resumen


@router.delete(
    "/elementos/{elem_id}/bandejas/{bandeja_id}",
    summary="Quitar una bandeja del nodo (sus aparatos quedan sin bandeja)",
    dependencies=[Depends(exigir_elemento_tenant)],
)
def eliminar_bandeja(
    elem_id: int, bandeja_id: int, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    elemento = _nodo_para_conmutar(elem_id, db)

    bandeja = (
        db.query(logica.FtthBandeja)
        .filter(
            logica.FtthBandeja.id == bandeja_id,
            logica.FtthBandeja.elemento_id == elemento.id,
        )
        .first()
    )
    if not bandeja:
        raise HTTPException(
            404, f"La bandeja #{bandeja_id} no esta en el elemento #{elem_id}."
        )

    # Los aparatos montados en la bandeja no se borran: se desmontan.
    desmontados = (
        db.query(logica.FtthDispositivo)
        .filter(logica.FtthDispositivo.bandeja_id == bandeja.id)
        .update({"bandeja_id": None}, synchronize_session=False)
    )

    resumen = {
        "status": "ok",
        "elemento_id": elemento.id,
        "bandeja_id": bandeja.id,
        "bandeja_no": bandeja.bandeja_no,
        "dispositivos_desmontados": int(desmontados or 0),
    }
    db.delete(bandeja)
    db.commit()
    return resumen


def auto_materializar_cable(elemento: fisicos.FtthElemento, db: Session,
                            commit: bool = True) -> Dict[str, Any]:
    """
    Genera automáticamente los tubos e hilos de un cable y asigna sus extremos A y B.

    Con `commit=False` NO confirma la transacción: lo usa la DIVISIÓN de un cable,
    que crea dos cables seguidos y confirma UNA sola vez al final (así un fallo a
    mitad no deja el cable partido por la mitad).
    """
    if (elemento.categoria or "").lower() not in CATEGORIAS_CON_HILOS:
        return {}
    tipo = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == elemento.tipo_id).first()
    params = _parametros_materializacion(tipo)
    resumen = _materializar(
        elemento,
        params["tubos"] or 0,
        params["fibras_por_loose"] or 0,
        params["perfil"],
        db,
        etiqueta_tubo=params.get("etiqueta_tubo"),
    )
    sincronizar_extremos_cable_a_hilos(db, elemento)
    if commit:
        db.commit()
    return resumen


def sincronizar_extremos_cable_a_hilos(db: Session, elemento: fisicos.FtthElemento):
    """Propaga los extremos A y B del cable a todas sus fibras hijas."""
    fibras = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.elemento_id == elemento.id).all()
    if not fibras:
        return
    fibra_ids = [f.id for f in fibras]
    extremos = db.query(logica.FtthFibraExtremo).filter(logica.FtthFibraExtremo.fibra_id.in_(fibra_ids)).all()
    for ext in extremos:
        if ext.extremo == "A":
            ext.nodo_id = elemento.extremo_A_id
        elif ext.extremo == "B":
            ext.nodo_id = elemento.extremo_B_id
    db.flush()


def sincronizar_cambio_tipo_cable(db: Session, elemento: fisicos.FtthElemento, tipo_obj: fisicos.FtthTipo):
    """
    Sincroniza la estructura de tubos e hilos de un cable con su nueva plantilla (tipo_id)
    o con la plantilla actualizada.
    Elimina tubos e hilos sobrantes que no tengan empalmes activos.
    Si alguno tiene empalme activo, rechaza el cambio con 400.
    """
    if (elemento.categoria or "").lower() not in CATEGORIAS_CON_HILOS:
        return {}

    params = _parametros_materializacion(tipo_obj)
    tubos_nuevos = params["tubos"] or 0
    por_tubo_nuevo = params["fibras_por_loose"] or 0

    # 1. Buscar tubos e hilos actuales
    tubos_db = db.query(logica.FtthCableTubo).filter(logica.FtthCableTubo.elemento_id == elemento.id).all()
    fibras_db = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.elemento_id == elemento.id).all()

    # Detectar tubos sobrantes (tubo_no > tubos_nuevos)
    tubos_sobrantes = [t for t in tubos_db if t.tubo_no > tubos_nuevos]
    ids_tubos_sobrantes = set(t.id for t in tubos_sobrantes)

    # Detectar fibras sobrantes (en tubos sobrantes O con hilo_no_en_tubo > por_tubo_nuevo)
    fibras_sobrantes = [
        f for f in fibras_db
        if f.tubo_id in ids_tubos_sobrantes or f.hilo_no_en_tubo > por_tubo_nuevo
    ]

    if fibras_sobrantes:
        ids_fibras_sobrantes = [f.id for f in fibras_sobrantes]
        emp_activos = db.query(logica.FtthEmpalme).filter(
            or_(
                logica.FtthEmpalme.fibra_a_id.in_(ids_fibras_sobrantes),
                logica.FtthEmpalme.fibra_b_id.in_(ids_fibras_sobrantes),
            )
        ).count()
        if emp_activos > 0:
            raise HTTPException(
                400,
                f"No se puede cambiar el tipo de cable a {tubos_nuevos} tubo(s) x {por_tubo_nuevo} hilos "
                f"porque hay {emp_activos} empalme(s) activo(s) en hilos que quedarían fuera. "
                "Desconéctelos primero."
            )
        # Eliminar extremos de fibras sobrantes
        db.query(logica.FtthFibraExtremo).filter(
            logica.FtthFibraExtremo.fibra_id.in_(ids_fibras_sobrantes)
        ).delete(synchronize_session=False)
        # Eliminar fibras sobrantes
        db.query(logica.FtthCableFibra).filter(
            logica.FtthCableFibra.id.in_(ids_fibras_sobrantes)
        ).delete(synchronize_session=False)
        # Eliminar tubos sobrantes
        if ids_tubos_sobrantes:
            db.query(logica.FtthCableTubo).filter(
                logica.FtthCableTubo.id.in_(list(ids_tubos_sobrantes))
            ).delete(synchronize_session=False)
        db.flush()

    # 2. Materializar lo faltante o actualizar
    resumen = _materializar(
        elemento,
        tubos_nuevos,
        por_tubo_nuevo,
        params["perfil"],
        db,
        etiqueta_tubo=params.get("etiqueta_tubo"),
    )
    sincronizar_extremos_cable_a_hilos(db, elemento)

    # 3. Sincronizar propiedades de instancia
    props_inst = dict(elemento.propiedades_instancia or {})
    props_inst["looses"] = tubos_nuevos
    props_inst["fibrasLoose"] = por_tubo_nuevo
    props_inst["fibras"] = tubos_nuevos * por_tubo_nuevo
    props_inst["estructura"] = params.get("estructura")
    elemento.propiedades_instancia = props_inst
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(elemento, "propiedades_instancia")
    db.flush()
    return resumen


