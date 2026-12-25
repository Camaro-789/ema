"""Contexto completo del contenedor, energía, posiciones y conexiones."""
import re
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models import ftth_logica as logica
from app.models import ftth_models as fisicos

from app.domain import reglas
from app.domain.errores import ErrorConflicto, ErrorNoEncontrado, ErrorRegla


from app.domain.servicios_mod.base import (
    CATEGORIAS_CONTENEDOR,
    DIVISION,
    TIPOS_EQUIPO,
    _division,
    _dto_equipo,
    _generar_puertos,
    _salidas,
    contenedor,
    exigir_revision,
    revision,
    subir_revision,
)

def contexto(db: Session, contenedor_id: int) -> Dict[str, Any]:
    """Contexto completo que necesita el validador (grafo, puertos ocupados, orígenes, dominios)."""
    empalmes = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.nodo_id == contenedor_id).all()
    ocupados: List[str] = []
    fibra_ids, puerto_ids = [], []
    for empalme in empalmes:
        if empalme.fibra_a_id and empalme.fibra_a_id < 0:
            puerto_ids.append(-empalme.fibra_a_id)
        elif empalme.fibra_a_id and empalme.fibra_a_id > 0:
            fibra_ids.append(empalme.fibra_a_id)
        if empalme.fibra_b_id and empalme.fibra_b_id > 0:
            fibra_ids.append(empalme.fibra_b_id)
        if empalme.puerto_id:
            puerto_ids.append(empalme.puerto_id)

    fibras_dict = {}
    if fibra_ids:
        for fibra in db.query(logica.FtthCableFibra).filter(
                logica.FtthCableFibra.id.in_(fibra_ids)).all():
            fibras_dict[fibra.id] = fibra
            ocupados.append(f"CABLE:{fibra.elemento_id}:HILO {fibra.hilo_global_no}:")

    puertos_dict = {}
    if puerto_ids:
        filas = (
            db.query(logica.FtthPuerto, logica.FtthDispositivo.tipo)
            .join(logica.FtthDispositivo,
                  logica.FtthDispositivo.id == logica.FtthPuerto.dispositivo_id)
            .filter(logica.FtthPuerto.id.in_(puerto_ids))
            .all()
        )
        for puerto, tipo in filas:
            puertos_dict[puerto.id] = puerto
            ocupados.append(f"{str(tipo).upper()}:{puerto.dispositivo_id}:{puerto.etiqueta}:")

    metas = db.query(logica.FtthConexionMeta).filter(
        logica.FtthConexionMeta.contenedor_id == contenedor_id).all()
    origenes = [f"meta:{meta.id}" for meta in metas if meta.origen_tipo]
    dominios = sorted({meta.senal for meta in metas if meta.senal})

    equipos = db.query(logica.FtthDispositivo).filter(
        logica.FtthDispositivo.elemento_id == contenedor_id).all()
    equipos_map = {e.id: e for e in equipos}
    tipo_ids = {equipo.tipo_id for equipo in equipos if equipo.tipo_id}
    propiedades = {}
    if tipo_ids:
        propiedades = {
            tipo.id: (tipo.propiedades or {})
            for tipo in db.query(fisicos.FtthTipo)
            .filter(fisicos.FtthTipo.id.in_(tipo_ids)).all()
        }
    clase_splitter = {}
    splitters_info = {}
    for equipo in equipos:
        if equipo.tipo == "splitter":
            props = propiedades.get(equipo.tipo_id) or {}
            clase_splitter[f"SPLITTER:{equipo.id}:IN:"] = str(props.get("clase") or "AF")
            splitters_info[equipo.id] = {
                "puertos_out": equipo.puertos_out or 8,
                "division": equipo.division or "1x8",
                "perdida_db": equipo.atenuacion_db,
            }

    conexiones_dto = []
    for emp in empalmes:
        ext_a, ext_b = None, None
        props = emp.propiedades or {}
        if emp.fibra_a_id and emp.fibra_a_id < 0 and emp.puerto_id:
            pa = puertos_dict.get(-emp.fibra_a_id)
            pb = puertos_dict.get(emp.puerto_id)
            if pa and pb:
                da = equipos_map.get(pa.dispositivo_id)
                db_dev = equipos_map.get(pb.dispositivo_id)
                ext_a = {"tipo": str(da.tipo).upper() if da else "DEV", "eq_id": pa.dispositivo_id, "puerto": pa.etiqueta, "cara": pa.direccion if da and da.tipo == "odf" else None}
                ext_b = {"tipo": str(db_dev.tipo).upper() if db_dev else "DEV", "eq_id": pb.dispositivo_id, "puerto": pb.etiqueta, "cara": pb.direccion if db_dev and db_dev.tipo == "odf" else None}
        elif emp.fibra_a_id and emp.fibra_a_id > 0 and emp.puerto_id:
            fa = fibras_dict.get(emp.fibra_a_id)
            pb = puertos_dict.get(emp.puerto_id)
            if fa and pb:
                db_dev = equipos_map.get(pb.dispositivo_id)
                ext_a = {"tipo": "CABLE", "eq_id": fa.elemento_id, "puerto": f"HILO {fa.hilo_global_no}", "cara": None}
                ext_b = {"tipo": str(db_dev.tipo).upper() if db_dev else "DEV", "eq_id": pb.dispositivo_id, "puerto": pb.etiqueta, "cara": pb.direccion if db_dev and db_dev.tipo == "odf" else None}
        elif emp.fibra_a_id and emp.fibra_b_id:
            fa = fibras_dict.get(emp.fibra_a_id)
            fb = fibras_dict.get(emp.fibra_b_id)
            if fa and fb:
                ext_a = {"tipo": "CABLE", "eq_id": fa.elemento_id, "puerto": f"HILO {fa.hilo_global_no}", "cara": None}
                ext_b = {"tipo": "CABLE", "eq_id": fb.elemento_id, "puerto": f"HILO {fb.hilo_global_no}", "cara": None}
        if ext_a and ext_b:
            is_orig = bool(props.get("isOrigin") or props.get("origen") == "origin")
            if ext_a.get("tipo") == "OLT" and str(ext_a.get("puerto", "")).startswith("PON"):
                is_orig = True
            conexiones_dto.append({
                "id": emp.id,
                "from": ext_a,
                "to": ext_b,
                "origin": is_orig,
                "signal": props.get("signal") or ("ACCESO" if is_orig else None),
                "tx_dbm": props.get("tx_dbm"),
            })

    return {
        "ocupados": ocupados,
        "origenes": origenes,
        "dominios": dominios,
        "clase_splitter": clase_splitter,
        "splitters_info": splitters_info,
        "conexiones": conexiones_dto,
        "cadena": [],
    }


def calcular_energia_contenedor(db: Session, contenedor_id: int) -> Dict[str, Any]:
    ctx = contexto(db, contenedor_id)
    return reglas.calcular_energia(
        ctx.get("conexiones") or [],
        splitters_info=ctx.get("splitters_info") or {},
    )


def _fibra_de(extremo: Dict[str, Any]) -> Optional[int]:
    if extremo.get("tipo") != "CABLE":
        return None
    return extremo.get("fibra_id") or extremo.get("id")


def guardar_posiciones(db: Session, contenedor_id: int,
                       posiciones: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Guarda el orden del lienzo (x/y de cada equipo). Es presentación, no topología."""
    elemento = contenedor(db, contenedor_id)
    ids = {
        fila.id for fila in db.query(logica.FtthDispositivo.id)
        .filter(logica.FtthDispositivo.elemento_id == elemento.id).all()
    }
    existentes = {
        fila.dispositivo_id: fila
        for fila in db.query(logica.FtthDiagramaPosicion)
        .filter(logica.FtthDiagramaPosicion.elemento_id == elemento.id).all()
    }
    guardadas = []
    for item in posiciones:
        dispositivo_id = int(item["dispositivo_id"])
        if dispositivo_id not in ids:
            raise ErrorNoEncontrado(
                f"El dispositivo #{dispositivo_id} no está en el contenedor #{contenedor_id}.")
        x, y = float(item["x"]), float(item["y"])
        fila = existentes.get(dispositivo_id)
        if fila is None:
            fila = logica.FtthDiagramaPosicion(
                proyecto_id=elemento.proyecto_id, elemento_id=elemento.id,
                dispositivo_id=dispositivo_id, x=x, y=y,
            )
            db.add(fila)
            existentes[dispositivo_id] = fila
        else:
            fila.x, fila.y = x, y
        guardadas.append({"dispositivo_id": dispositivo_id, "x": x, "y": y})
    db.flush()
    return {"guardadas": guardadas, "revision": revision(elemento)}


def conectar(db: Session, contenedor_id: int, datos: Dict[str, Any]) -> Dict[str, Any]:
    """Crea una conexión (empalme) validada por el dominio."""
    elemento = contenedor(db, contenedor_id)
    a = dict(datos.get("origen") or {})
    b = dict(datos.get("destino") or {})
    if not a or not b:
        raise ErrorRegla("Faltan los dos extremos de la conexión.", codigo="extremos_incompletos")

    ctx = contexto(db, contenedor_id)
    ctx["es_origen"] = bool(datos.get("es_origen", True))
    ctx["vista_subida"] = bool(datos.get("vista_subida", False))
    resultado = reglas.validar_conexion(a, b, ctx)

    fibra_a = _fibra_de(a)
    fibra_b = _fibra_de(b)
    puerto = None
    if fibra_a is None and fibra_b is None:
        p_a = a.get("puerto_id") or (db.query(logica.FtthPuerto.id).filter(
            logica.FtthPuerto.dispositivo_id == a.get("eq_id"),
            logica.FtthPuerto.etiqueta == a.get("puerto")).scalar() if a.get("eq_id") and a.get("puerto") else None)
        p_b = b.get("puerto_id") or (db.query(logica.FtthPuerto.id).filter(
            logica.FtthPuerto.dispositivo_id == b.get("eq_id"),
            logica.FtthPuerto.etiqueta == b.get("puerto")).scalar() if b.get("eq_id") and b.get("puerto") else None)
        if not p_a or not p_b:
            raise ErrorRegla("Falta puerto_id en uno de los extremos del jumper.", codigo="puerto_requerido")
        empalme = logica.FtthEmpalme(
            proyecto_id=elemento.proyecto_id, nodo_id=elemento.id,
            bandeja_id=datos.get("bandeja_id"), slot=datos.get("slot"),
            fibra_a_id=-int(p_a), puerto_id=int(p_b),
            tipo=datos.get("tipo") or "jumper",
            extremo_a=datos.get("extremo_a") or "entrada",
            extremo_b=datos.get("extremo_b") or "salida",
            etiqueta=datos.get("etiqueta") or "Jumper",
            propiedades={"origen": "modulo_nativo", "extension": resultado.get("extension", False),
                         "isOrigin": ctx.get("es_origen", False), "signal": resultado.get("dominio")},
        )
        db.add(empalme)
        db.flush()
        db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id.in_([int(p_a), int(p_b)])).update(
            {"estado": "ocupado"}, synchronize_session=False)
        return {
            "conexion": {
                "id": empalme.id, "tipo": empalme.tipo, "fibra_a_id": empalme.fibra_a_id,
                "fibra_b_id": empalme.fibra_b_id, "puerto_id": empalme.puerto_id,
                "dominio": resultado.get("dominio"), "extension": resultado.get("extension", False),
            },
            "revision": revision(elemento),
        }
    if fibra_a is None:
        a, b = b, a
        fibra_a, fibra_b = fibra_b, None
    if fibra_b is None:
        puerto = b.get("puerto_id")
        if not puerto:
            raise ErrorRegla("El destino debe traer `puerto_id`.", codigo="puerto_requerido")

    existente = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.nodo_id == elemento.id,
        logica.FtthEmpalme.fibra_a_id == fibra_a,
    ).first()
    if existente:
        mensaje = next(r["mensaje_es"] for r in reglas.reglas()["reglas"]
                       if r["id"] == "sin_duplicados")
        raise ErrorConflicto(mensaje, {"empalme_id": existente.id})

    empalme = logica.FtthEmpalme(
        proyecto_id=elemento.proyecto_id, nodo_id=elemento.id,
        bandeja_id=datos.get("bandeja_id"), slot=datos.get("slot"),
        fibra_a_id=fibra_a, fibra_b_id=fibra_b, puerto_id=puerto,
        tipo=datos.get("tipo") or ("paso" if fibra_b else "conector"),
        extremo_a=datos.get("extremo_a") or "entrada",
        extremo_b=datos.get("extremo_b") or "salida",
        etiqueta=datos.get("etiqueta"),
        propiedades={"origen": "modulo_nativo", "extension": resultado.get("extension", False)},
    )
    db.add(empalme)
    db.flush()
    if puerto:
        db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == puerto).update(
            {"estado": "ocupado"}, synchronize_session=False)
    return {
        "conexion": {
            "id": empalme.id, "tipo": empalme.tipo, "fibra_a_id": empalme.fibra_a_id,
            "fibra_b_id": empalme.fibra_b_id, "puerto_id": empalme.puerto_id,
            "dominio": resultado.get("dominio"), "extension": resultado.get("extension", False),
        },
        "revision": revision(elemento),
    }


def desconectar(db: Session, contenedor_id: int, conexion_id: int) -> Dict[str, Any]:
    elemento = contenedor(db, contenedor_id)
    empalme = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.id == conexion_id,
        logica.FtthEmpalme.nodo_id == elemento.id,
    ).first()
    if not empalme:
        raise ErrorNoEncontrado(
            f"La conexión #{conexion_id} no está en el contenedor #{contenedor_id}.")
    db.query(logica.FtthConexionMeta).filter(
        logica.FtthConexionMeta.empalme_id == empalme.id
    ).delete(synchronize_session=False)
    # Liberar todos los puertos asociados al empalme (origen y destino del jumper/conector)
    pids = set()
    if empalme.puerto_id:
        pids.add(empalme.puerto_id)
    if empalme.fibra_a_id and empalme.fibra_a_id < 0:
        pids.add(-empalme.fibra_a_id)
    if empalme.fibra_b_id and empalme.fibra_b_id < 0:
        pids.add(-empalme.fibra_b_id)
    props = empalme.propiedades if isinstance(empalme.propiedades, dict) else {}
    if props.get("puerto_origen_id"):
        pids.add(int(props["puerto_origen_id"]))
    if props.get("puerto_destino_id"):
        pids.add(int(props["puerto_destino_id"]))

    for pid in pids:
        db.query(logica.FtthPuerto).filter(
            logica.FtthPuerto.id == pid
        ).update({"estado": "libre"}, synchronize_session=False)
    db.delete(empalme)
    db.flush()
    return {"conexion_id": conexion_id, "revision": revision(elemento)}


def marcar_origen(db: Session, contenedor_id: int, datos: Dict[str, Any]) -> Dict[str, Any]:
    """Marca el origen de señal (y la potencia TX) de una conexión o de un puerto."""
    elemento = contenedor(db, contenedor_id)
    origen_tipo = str(datos.get("origen_tipo") or "").upper()
    # `origen_tipo` es el tipo de PUERTO (PON/SFP/RJ45/HILO); PORT_TABLE clasifica
    # por tipo de EQUIPO. Se resuelve aquí: HILO → CABLE; si viene el dispositivo,
    # se usa su tipo real; si no, OLT (dueño natural de PON/SFP).
    tipo_equipo = str(datos.get("tipo_equipo") or "").upper()
    if not tipo_equipo:
        if origen_tipo == "HILO":
            tipo_equipo = "CABLE"
        elif datos.get("dispositivo_id"):
            equipo = db.query(logica.FtthDispositivo).filter(
                logica.FtthDispositivo.id == datos["dispositivo_id"],
                logica.FtthDispositivo.elemento_id == elemento.id,
            ).first()
            if equipo:
                tipo_equipo = str(equipo.tipo or "").upper()
        tipo_equipo = tipo_equipo or "OLT"

    extremo = {
        "tipo": tipo_equipo,
        "eq_id": datos.get("dispositivo_id"),
        "puerto": datos.get("puerto"),
        "cara": datos.get("cara"),
    }
    if tipo_equipo == "CABLE":
        extremo["eq_id"] = datos.get("cable_id")
    ctx = contexto(db, contenedor_id)
    ctx["origenes"] = []  # esta misma marca es la que se está creando
    senal = reglas.validar_origen(extremo, datos.get("senal"), ctx)

    filtro = [
        logica.FtthConexionMeta.contenedor_id == elemento.id,
        logica.FtthConexionMeta.empalme_id == datos.get("empalme_id"),
        logica.FtthConexionMeta.puerto_id == datos.get("puerto_id"),
        logica.FtthConexionMeta.fibra_extremo_id == datos.get("fibra_extremo_id"),
    ]
    meta = db.query(logica.FtthConexionMeta).filter(*filtro).first()
    if not meta:
        meta = logica.FtthConexionMeta(
            contenedor_id=elemento.id,
            empalme_id=datos.get("empalme_id"),
            puerto_id=datos.get("puerto_id"),
            fibra_extremo_id=datos.get("fibra_extremo_id"),
        )
        db.add(meta)
    meta.origen_tipo = origen_tipo or tipo_equipo
    meta.senal = senal
    meta.tx_dbm = datos.get("tx_dbm")
    meta.nota = datos.get("nota")
    db.flush()
    tx = float(meta.tx_dbm) if meta.tx_dbm is not None else \
        float(reglas.reglas()["tx_por_defecto_dbm"].get(meta.origen_tipo or "", 0.0))
    return {
        "origen": {
            "id": meta.id, "origen_tipo": meta.origen_tipo, "senal": meta.senal,
            "tx_dbm": meta.tx_dbm, "tx_efectivo_dbm": tx,
            "estado_potencia": reglas.estado_potencia(meta.senal, tx,
                                                      meta.origen_tipo == "RJ45"),
        },
        "revision": revision(elemento),
    }





