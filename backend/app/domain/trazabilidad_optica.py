"""
trazabilidad_optica.py — Motor de cálculo y trazabilidad óptica de extremo a extremo.

Calcula la potencia óptica (dBm), el origen de la señal (OLT, SFP, switch) y el camino
físico que recorre la luz a través de la red (armarios, ODFs, cables, cajas NAP, mangas).
"""

from typing import Optional, Dict, Any, List, Set, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.models.ftth_models import FtthElemento, FtthTipo
from app.models.ftth_logica import (
    FtthEmpalme, FtthPuerto, FtthDispositivo,
    FtthCableFibra, FtthCableTubo, FtthConexionMeta
)

# Pérdidas ópticas estándar (dB) según normas ITU-T G.671 / TIA-598
PERDIDA_CONECTOR = 0.30
PERDIDA_EMPALME_FUSION = 0.10
PERDIDA_PASO_ODF = 0.10
PERDIDA_FIBRA_NOMINAL = 0.05  # Reserva de atenuación por tramo típico urbano

TX_POR_DEFECTO = {
    "OLT": 3.00,
    "PON": 3.00,
    "SFP": -2.00,
    "SWITCH": 0.00,
    "HILO": -2.00,
}

SPLITTER_LOSS = {
    "1x2": 3.70,
    "1x4": 7.30,
    "1x8": 10.70,
    "1x16": 14.00,
    "1x32": 17.50,
    "1x64": 21.00,
    "2x2": 4.00,
    "2x4": 7.60,
    "2x8": 11.00,
    "2x16": 14.50,
    "2x32": 18.00,
}


def _dict(obj: Any) -> dict:
    if isinstance(obj, dict):
        return obj
    if hasattr(obj, "__dict__"):
        return {k: v for k, v in obj.__dict__.items() if not k.startswith("_")}
    return {}


def perdida_splitter(division: Optional[str]) -> float:
    if not division:
        return 10.70
    div = str(division).lower().replace(" ", "").replace(":", "x")
    return SPLITTER_LOSS.get(div, 10.70)


def trazar_hilo(db: Session, fibra_id: int, nodo_actual_id: int, visitados: Optional[Set[int]] = None) -> Optional[Dict[str, Any]]:
    """
    Rastrea hacia atrás de dónde proviene la luz de un hilo de fibra que llega a `nodo_actual_id`.
    Devuelve la potencia en dBm, origen y ruta, o None si el hilo está sin conectar / apagado.
    """
    if visitados is None:
        visitados = set()
    if fibra_id in visitados:
        return None
    visitados.add(fibra_id)

    # 1. Buscar empalmes en la red para esta fibra en nodos DISTINTOS al nodo actual
    empalmes = (
        db.query(FtthEmpalme)
        .filter(
            FtthEmpalme.nodo_id != nodo_actual_id,
            or_(
                FtthEmpalme.fibra_a_id == fibra_id,
                FtthEmpalme.fibra_b_id == fibra_id,
                FtthEmpalme.propiedades.like(f'%"fibra_id": {fibra_id}%')
            )
        )
        .all()
    )

    if not empalmes:
        return None

    for emp in empalmes:
        props = emp.propiedades if isinstance(emp.propiedades, dict) else {}
        pid = emp.puerto_id or props.get("puerto_id")

        # CASO A: La fibra está conectada a un PUERTO (ej. ODF, Splitter, etc.)
        if pid:
            puerto = db.get(FtthPuerto, pid)
            if not puerto:
                continue
            dev = db.get(FtthDispositivo, puerto.dispositivo_id)
            elem = db.get(FtthElemento, puerto.elemento_id)
            tipo_dev = (dev.tipo or "").upper() if dev else ""

            elem_props = elem.propiedades_instancia if isinstance(elem.propiedades_instancia, dict) else {}
            elem_nom = elem_props.get("nombre") or f"{elem.categoria.capitalize()} #{elem.id}" if elem else f"Nodo #{emp.nodo_id}"

            # Si es ODF en un armario/POP:
            if tipo_dev == "ODF":
                # Buscar jumper conectado al ODF
                jumpers = (
                    db.query(FtthEmpalme)
                    .filter(
                        FtthEmpalme.nodo_id == (elem.id if elem else emp.nodo_id),
                        or_(
                            FtthEmpalme.puerto_id == pid,
                            FtthEmpalme.propiedades.like(f'%"puerto_destino_id": {pid}%'),
                            FtthEmpalme.propiedades.like(f'%"puerto_origen_id": {pid}%'),
                            FtthEmpalme.fibra_a_id == -pid,
                            FtthEmpalme.fibra_b_id == -pid
                        )
                    )
                    .all()
                )
                for j in jumpers:
                    jprops = j.propiedades if isinstance(j.propiedades, dict) else {}
                    orig_pid = jprops.get("puerto_origen_id") or (-j.fibra_a_id if (j.fibra_a_id and j.fibra_a_id < 0) else None)
                    if orig_pid and orig_pid != pid:
                        puerto_olt = db.get(FtthPuerto, orig_pid)
                        if puerto_olt:
                            dev_olt = db.get(FtthDispositivo, puerto_olt.dispositivo_id)
                            elem_olt = db.get(FtthElemento, puerto_olt.elemento_id)
                            olt_props = elem_olt.propiedades_instancia if isinstance(elem_olt.propiedades_instancia, dict) else {}
                            olt_nom = olt_props.get("nombre") or f"{elem_olt.categoria.capitalize()} #{elem_olt.id}" if elem_olt else "Armario"

                            tx = TX_POR_DEFECTO.get((dev_olt.tipo or "").upper(), 3.00)
                            perdida = PERDIDA_CONECTOR + PERDIDA_PASO_ODF + PERDIDA_CONECTOR + PERDIDA_FIBRA_NOMINAL
                            potencia = round(tx - perdida, 2)

                            pon_no = puerto_olt.puerto_no
                            pon_label = puerto_olt.etiqueta or f"PON {pon_no}"
                            dev_label = dev_olt.serie or f"OLT #{dev_olt.id}"

                            return {
                                "potencia_dbm": potencia,
                                "tx_dbm": tx,
                                "perdida_db": round(perdida, 2),
                                "senal": "PON",
                                "estado_luz": "iluminado",
                                "origen_tipo": (dev_olt.tipo or "OLT").upper(),
                                "origen_nodo_id": elem_olt.id if elem_olt else None,
                                "origen_nodo_nombre": olt_nom,
                                "origen_dev_nombre": dev_label,
                                "origen_puerto_no": pon_no,
                                "origen_puerto_etiqueta": pon_label,
                                "origen_resumen": f"{olt_nom} · {dev_label} ({pon_label})",
                                "ruta": [
                                    f"{olt_nom} ➔ {dev_label} ({pon_label}) [TX: +{tx:.2f} dBm]",
                                    f"Jumper ➔ ODF {dev.serie or ''} (Puerto {puerto.puerto_no})",
                                    f"Cable ➔ Nodo #{nodo_actual_id} [+{potencia:.2f} dBm]"
                                ]
                            }

            # Si es directamente un puerto de OLT o transmisor:
            if tipo_dev in ("OLT", "SWITCH"):
                tx = TX_POR_DEFECTO.get(tipo_dev, 3.00)
                perdida = PERDIDA_CONECTOR + PERDIDA_FIBRA_NOMINAL
                potencia = round(tx - perdida, 2)
                return {
                    "potencia_dbm": potencia,
                    "tx_dbm": tx,
                    "perdida_db": round(perdida, 2),
                    "senal": "PON" if tipo_dev == "OLT" else "ACCESO",
                    "estado_luz": "iluminado",
                    "origen_tipo": tipo_dev,
                    "origen_nodo_id": elem.id if elem else None,
                    "origen_nodo_nombre": elem_nom,
                    "origen_dev_nombre": dev.serie or f"{tipo_dev} #{dev.id}",
                    "origen_puerto_no": puerto.puerto_no,
                    "origen_puerto_etiqueta": puerto.etiqueta or f"Puerto {puerto.puerto_no}",
                    "origen_resumen": f"{elem_nom} · {dev.serie or tipo_dev} ({puerto.etiqueta or puerto.puerto_no})",
                    "ruta": [
                        f"{elem_nom} ➔ {dev.serie or tipo_dev} [TX: +{tx:.2f} dBm]",
                        f"Cable ➔ Nodo #{nodo_actual_id} [+{potencia:.2f} dBm]"
                    ]
                }

        # CASO B: La fibra está fusionada a OTRA FIBRA en una manga o caja intermedia
        otra_fibra_id = emp.fibra_b_id if emp.fibra_a_id == fibra_id else emp.fibra_a_id
        if otra_fibra_id and otra_fibra_id > 0:
            traza_previa = trazar_hilo(db, otra_fibra_id, emp.nodo_id, visitados)
            if traza_previa:
                perdida = round(traza_previa["perdida_db"] + PERDIDA_EMPALME_FUSION + PERDIDA_FIBRA_NOMINAL, 2)
                potencia = round(traza_previa["tx_dbm"] - perdida, 2)
                traza_previa["perdida_db"] = perdida
                traza_previa["potencia_dbm"] = potencia
                traza_previa["ruta"].append(f"Fusión en Nodo #{emp.nodo_id} ➔ Nodo #{nodo_actual_id} [+{potencia:.2f} dBm]")
                return traza_previa

    return None


def enriquecer_diagrama_con_trazabilidad(nodo_id: int, hilos: List[Dict[str, Any]], dispositivos: List[Dict[str, Any]], puertos: List[Dict[str, Any]], empalmes: List[Dict[str, Any]], db: Session):
    """
    Toma los hilos, puertos y dispositivos del diagrama y les inyecta la trazabilidad óptica:
    1. Calcula qué hilos entrantes traen luz desde la OLT/armario.
    2. Propagación topológica multi-paso: de fibras a splitters, y de splitters a splitters en cascada.
    3. Respeta mediciones y calibraciones manuales guardadas en campo.
    """
    hilos_con_luz: Dict[int, Dict[str, Any]] = {}

    for h in hilos:
        fid = h.get("fibra_id")
        if not fid:
            continue
        traza = trazar_hilo(db, fid, nodo_id)
        if traza:
            h["trazabilidad"] = traza
            h["potencia_dbm"] = traza["potencia_dbm"]
            h["origen"] = traza["origen_resumen"]
            h["senal"] = traza["senal"]
            h["estado_luz"] = "iluminado"
            hilos_con_luz[fid] = traza
        else:
            h["trazabilidad"] = None
            h["potencia_dbm"] = None
            h["origen"] = None
            h["senal"] = None
            h["estado_luz"] = "apagado"

    puertos_map = {p["id"]: p for p in puertos}
    dev_map = {d["id"]: d for d in dispositivos}

    # 1. Cargar calibraciones / medidas manuales de campo si existen
    try:
        from app.models.ftth_logica import FtthConexionMeta
        metas = db.query(FtthConexionMeta).filter_by(contenedor_id=nodo_id).all()
        for meta in metas:
            if meta.puerto_id and meta.puerto_id in puertos_map and meta.tx_dbm is not None:
                p = puertos_map[meta.puerto_id]
                p["potencia_dbm"] = meta.tx_dbm
                p["calibrado"] = True
                p["estado_luz"] = "iluminado"
                p["senal"] = meta.senal or "ACCESO"
                p["origen"] = f"Calibración de campo ({meta.tx_dbm:+.2f} dBm)"
                p["trazabilidad"] = {
                    "potencia_dbm": meta.tx_dbm,
                    "tx_dbm": meta.tx_dbm,
                    "perdida_db": 0.0,
                    "senal": p["senal"],
                    "estado_luz": "iluminado",
                    "origen_resumen": p["origen"],
                    "ruta": [f"Medida de campo en Nodo #{nodo_id}: {meta.tx_dbm:+.2f} dBm"]
                }
    except Exception:
        pass

    # 2. Bucle de propagación topológica multi-nivel (cascada splitter -> splitter)
    cambio = True
    pasadas = 0
    while cambio and pasadas < 8:
        cambio = False
        pasadas += 1

        # A. Splitters: propagar de IN a sus OUTs
        for dev in dispositivos:
            if str(dev.get("tipo", "")).lower() == "splitter":
                dev_id = dev["id"]
                div = dev.get("division") or "1x16"
                att_splitter = dev.get("atenuacion_db") if dev.get("atenuacion_db") is not None else perdida_splitter(div)

                p_in = next((p for p in puertos if p.get("dispositivo_id") == dev_id and str(p.get("direccion", "")).upper() == "IN"), None)
                if p_in and p_in.get("potencia_dbm") is not None:
                    pot_in = p_in["potencia_dbm"]
                    origen_in = p_in.get("origen") or f"Splitter #{dev_id}"
                    senal_in = p_in.get("senal") or "PON"
                    traza_in = p_in.get("trazabilidad")

                    for p_out in puertos:
                        if p_out.get("dispositivo_id") == dev_id and str(p_out.get("direccion", "")).upper() == "OUT":
                            pot_out = round(pot_in - att_splitter, 2)
                            if p_out.get("potencia_dbm") != pot_out:
                                p_out["potencia_dbm"] = pot_out
                                p_out["estado_luz"] = "iluminado"
                                p_out["senal"] = senal_in
                                p_out["origen"] = f"{origen_in} ➔ Splitter {div}"
                                if traza_in and "ruta" in traza_in:
                                    p_out["trazabilidad"] = {
                                        **traza_in,
                                        "potencia_dbm": pot_out,
                                        "ruta": list(traza_in["ruta"]) + [f"Splitter {div} (-{att_splitter:.1f} dB) ➔ {pot_out:+.2f} dBm"]
                                    }
                                cambio = True

        # B. Empalmes: Fibra -> Puerto, o Puerto -> Puerto (salida splitter -> entrada otro splitter)
        for emp in empalmes:
            fa = emp.get("fibra_a_id")
            fb = emp.get("fibra_b_id")
            pid_dest = emp.get("puerto_id")
            props = emp.get("propiedades") if isinstance(emp.get("propiedades"), dict) else {}
            pid_orig = props.get("puerto_origen_id") or (-fa if (fa and fa < 0) else None)

            tipo_emp = emp.get("tipo") or "fusion"
            p_perdida = PERDIDA_EMPALME_FUSION if tipo_emp == "fusion" else PERDIDA_CONECTOR

            pot_orig = None
            orig_desc = None
            senal_tipo = "PON"
            traza_obj = None

            # Origen Fibra
            if fa and fa > 0 and fa in hilos_con_luz:
                traza_obj = hilos_con_luz[fa]
                pot_orig = traza_obj["potencia_dbm"]
                orig_desc = traza_obj["origen_resumen"]
                senal_tipo = traza_obj.get("senal", "PON")
            elif fb and fb > 0 and fb in hilos_con_luz:
                traza_obj = hilos_con_luz[fb]
                pot_orig = traza_obj["potencia_dbm"]
                orig_desc = traza_obj["origen_resumen"]
                senal_tipo = traza_obj.get("senal", "PON")
            # Origen Puerto (ej. OUT 1 de Splitter anterior)
            elif pid_orig and pid_orig in puertos_map:
                p_o = puertos_map[pid_orig]
                if p_o.get("potencia_dbm") is not None:
                    pot_orig = p_o["potencia_dbm"]
                    orig_desc = p_o.get("origen")
                    senal_tipo = p_o.get("senal", "PON")
                    traza_obj = p_o.get("trazabilidad")

            if pot_orig is None:
                continue

            # Destino Puerto (ej. IN de Splitter 2)
            if pid_dest and pid_dest in puertos_map:
                p_d = puertos_map[pid_dest]
                pot_calc = round(pot_orig - p_perdida, 2)
                if not p_d.get("calibrado") and p_d.get("potencia_dbm") != pot_calc:
                    p_d["potencia_dbm"] = pot_calc
                    p_d["estado_luz"] = "iluminado"
                    p_d["senal"] = senal_tipo
                    p_d["origen"] = orig_desc
                    if traza_obj and "ruta" in traza_obj:
                        p_d["trazabilidad"] = {
                            **traza_obj,
                            "potencia_dbm": pot_calc,
                            "ruta": list(traza_obj["ruta"]) + [f"Fusión/Jumper (-{p_perdida:.2f} dB) ➔ Puerto #{pid_dest} [{pot_calc:+.2f} dBm]"]
                        }
                    cambio = True
