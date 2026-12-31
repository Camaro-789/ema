"""Trazado interno de puertos, hilos y enriquecimiento del diagrama de nodo."""
from typing import Optional, Dict, Any, List, Set, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.models.ftth_models import FtthElemento, FtthTipo
from app.models.ftth_logica import (
    FtthEmpalme, FtthPuerto, FtthDispositivo,
    FtthCableFibra, FtthCableTubo, FtthConexionMeta
)

import math
from app.domain.trazabilidad_optica_mod.calculos import (
    PERDIDA_CONECTOR,
    PERDIDA_EMPALME_FUSION,
    PERDIDA_FIBRA_NOMINAL,
    PERDIDA_PASO_ODF,
    SPLITTER_DESBALANCEADO_LOSS,
    SPLITTER_LOSS,
    TOLERANCIA_MEDICION_DB,
    TX_POR_DEFECTO,
    _calcular_perdida_cable_real,
    _dict,
    _nombre_contenedor,
    _puertos_de_empalme,
    formato_splitter_label,
    perdida_splitter,
)


def _etiqueta_puerto_splitter(etiqueta: Optional[str], props: Any) -> Optional[str]:
    """Combina campos de rol y etiqueta del puerto para distinguir salidas THRU/TAP."""
    pp = props if isinstance(props, dict) else {}
    partes = [
        str(v)
        for v in (
            pp.get("rol"),
            pp.get("tipo_salida"),
            pp.get("tipo_puerto"),
            pp.get("etiqueta"),
            etiqueta,
        )
        if v
    ]
    return " ".join(partes) or None


def _trazar_puerto_interno(
    db: Session,
    pid: int,
    nodo_id: int,
    visitados_puertos: Set[int],
    visitados_empalmes: Set[int],
    visitados_fibras: Set[int],
) -> Optional[Dict[str, Any]]:
    """
    Recorre hacia atrás (bidireccionalmente) el grafo interno de un Armario/POP o Nodo
    a partir de un puerto `pid`, soportando cascadas de cualquier longitud:
      - OLT (PON/SFP) <-> ODF <-> Cable
      - OLT (PON/SFP) <-> ODF 2 <-> ODF 1 <-> Cable
      - OLT (PON/SFP) <-> ODF 2 <-> Splitter <-> ODF 1 <-> Cable
      - Cable entrante <-> ODF 1 <-> ODF 2 <-> Cable saliente
    sin importar en qué orden o dirección fueron creados los jumpers.
    """
    if not pid or pid in visitados_puertos:
        return None
    visitados_puertos.add(pid)

    puerto = db.get(FtthPuerto, pid)
    if not puerto:
        return None
    dev = db.get(FtthDispositivo, puerto.dispositivo_id) if puerto.dispositivo_id else None
    elem = db.get(FtthElemento, puerto.elemento_id) if puerto.elemento_id else db.get(FtthElemento, nodo_id)
    tipo_dev = (dev.tipo or "").upper() if dev else ""

    elem_props = elem.propiedades_instancia if (elem and isinstance(elem.propiedades_instancia, dict)) else {}
    elem_nom = elem_props.get("nombre") or (f"{elem.categoria.capitalize()} #{elem.id}" if elem else f"Nodo #{nodo_id}")

    # 1. Caso base: transmisor activo (OLT / SWITCH)
    if tipo_dev in ("OLT", "SWITCH"):
        tx = TX_POR_DEFECTO.get(tipo_dev, 3.00)
        pon_no = puerto.puerto_no
        pon_label = puerto.etiqueta or (f"PON {pon_no}" if tipo_dev == "OLT" else f"Puerto {pon_no}")
        dev_label = (dev.serie if dev and dev.serie else f"{tipo_dev} #{dev.id if dev else ''}").strip()
        return {
            "tx_dbm": tx,
            "perdida_interna_db": 0.0,
            "senal": "PON" if tipo_dev == "OLT" else "ACCESO",
            "origen_tipo": tipo_dev,
            "origen_nodo_id": elem.id if elem else nodo_id,
            "origen_nodo_nombre": elem_nom,
            "origen_dev_nombre": dev_label,
            "origen_puerto_no": pon_no,
            "origen_puerto_etiqueta": pon_label,
            "origen_resumen": f"{elem_nom} · {dev_label} ({pon_label})",
            "cable_ids": [],
            "nodos_ids": [elem.id if elem else nodo_id],
            "fibras_ids": [],
            "empalmes_ids": [],
            "ruta": [f"{elem_nom} ➔ {dev_label} ({pon_label}) [TX: +{tx:.2f} dBm]"],
        }

    # 2. Si estamos en una salida OUT de un Splitter, cruzar internamente hacia su entrada IN
    if "SPLITTER" in tipo_dev and dev:
        dir_p = str(puerto.direccion or "").upper()
        if dir_p == "OUT" or str(puerto.etiqueta or "").upper().startswith("OUT"):
            puerto_in = (
                db.query(FtthPuerto)
                .filter(FtthPuerto.dispositivo_id == dev.id, FtthPuerto.direccion == "IN")
                .first()
            )
            if puerto_in and puerto_in.id not in visitados_puertos:
                p_lbl = _etiqueta_puerto_splitter(
                    getattr(puerto, "etiqueta", None),
                    getattr(puerto, "propiedades", None),
                )
                att_spl = (
                    float(dev.atenuacion_db)
                    if getattr(dev, "atenuacion_db", None) is not None
                    else perdida_splitter(dev.division, puerto_no=puerto.puerto_no, puerto_etiqueta=p_lbl)
                )
                base = _trazar_puerto_interno(
                    db, puerto_in.id, elem.id if elem else nodo_id,
                    visitados_puertos, visitados_empalmes, visitados_fibras
                )
                if base:
                    base["perdida_interna_db"] = round(base["perdida_interna_db"] + att_spl, 2)
                    div_lbl = dev.division or "1x8"
                    base["ruta"].append(f"Splitter {dev.serie or ''} ({div_lbl}, -{att_spl:.2f} dB)".strip())
                    return base
            return None

    # 3. Buscar jumpers o conectores vinculados a este puerto (ODF o Splitter IN) en el nodo
    target_nodo_id = elem.id if elem else nodo_id
    empalmes_nodo = (
        db.query(FtthEmpalme)
        .filter(FtthEmpalme.nodo_id == target_nodo_id)
        .all()
    )

    perdida_paso_propio = PERDIDA_PASO_ODF if tipo_dev == "ODF" else 0.0

    for j in empalmes_nodo:
        if j.id in visitados_empalmes:
            continue
        puertos_j = _puertos_de_empalme(j)
        if pid not in puertos_j:
            continue

        visitados_empalmes.add(j.id)

        # 3a. Jumper Puerto <-> Puerto (ODF <-> OLT, ODF 1 <-> ODF 2, Splitter IN <-> ODF, etc.)
        otros_puertos = [p for p in puertos_j if p != pid]
        for otro_pid in otros_puertos:
            if otro_pid in visitados_puertos:
                continue
            base = _trazar_puerto_interno(
                db, otro_pid, target_nodo_id,
                visitados_puertos, visitados_empalmes, visitados_fibras
            )
            if base:
                base["perdida_interna_db"] = round(
                    base["perdida_interna_db"] + PERDIDA_CONECTOR + perdida_paso_propio, 2
                )
                if j.id not in base["empalmes_ids"]:
                    base["empalmes_ids"].append(j.id)
                if tipo_dev == "ODF":
                    base["ruta"].append(f"Jumper ➔ ODF {dev.serie or ''} (Puerto {puerto.puerto_no})".strip())
                return base

        # 3b. Conector desde otra fibra entrante al mismo puerto (ej. ODF alimentado por cable troncal externo)
        jprops = j.propiedades if isinstance(j.propiedades, dict) else {}
        for cand_fid in (j.fibra_a_id, j.fibra_b_id, jprops.get("fibra_id")):
            try:
                fid_in = int(cand_fid) if cand_fid is not None else 0
            except (TypeError, ValueError):
                fid_in = 0
            if fid_in > 0 and fid_in not in visitados_fibras:
                traza_ext = trazar_hilo(db, fid_in, target_nodo_id, visitados_fibras)
                if traza_ext:
                    perdida_extra = round(PERDIDA_CONECTOR + perdida_paso_propio, 2)
                    ruta_ext = list(traza_ext.get("ruta") or [])
                    if tipo_dev == "ODF":
                        ruta_ext.append(f"Conector ➔ ODF {dev.serie or ''} (Puerto {puerto.puerto_no})".strip())
                    return {
                        "tx_dbm": traza_ext["tx_dbm"],
                        "perdida_interna_db": round(traza_ext["perdida_db"] + perdida_extra, 2),
                        "senal": traza_ext.get("senal", "PON"),
                        "origen_tipo": traza_ext.get("origen_tipo", "OLT"),
                        "origen_nodo_id": traza_ext.get("origen_nodo_id"),
                        "origen_nodo_nombre": traza_ext.get("origen_nodo_nombre"),
                        "origen_dev_nombre": traza_ext.get("origen_dev_nombre"),
                        "origen_puerto_no": traza_ext.get("origen_puerto_no"),
                        "origen_puerto_etiqueta": traza_ext.get("origen_puerto_etiqueta"),
                        "origen_resumen": traza_ext.get("origen_resumen"),
                        "cable_ids": list(traza_ext.get("cable_ids") or []),
                        "nodos_ids": list(traza_ext.get("nodos_ids") or []),
                        "fibras_ids": list(traza_ext.get("fibras_ids") or []),
                        "empalmes_ids": list(traza_ext.get("empalmes_ids") or []) + [j.id],
                        "ruta": ruta_ext,
                    }

    return None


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

        # CASO A: La fibra está conectada a un PUERTO (ej. ODF, ODF1->ODF2->OLT, Splitter, OLT directo, etc.)
        if pid:
            base = _trazar_puerto_interno(
                db,
                int(pid),
                emp.nodo_id,
                visitados_puertos=set(),
                visitados_empalmes={emp.id},
                visitados_fibras=visitados,
            )
            if base:
                tx = base["tx_dbm"]
                p_cable = _calcular_perdida_cable_real(fibra_id, db)
                perdida = round(base["perdida_interna_db"] + PERDIDA_CONECTOR + p_cable, 2)
                potencia = round(tx - perdida, 2)

                fib_obj = db.get(FtthCableFibra, fibra_id)
                c_id = fib_obj.elemento_id if fib_obj else None
                cables = list(base.get("cable_ids") or [])
                if c_id and c_id not in cables:
                    cables.append(c_id)

                nodos = list(base.get("nodos_ids") or [])
                for nid in (emp.nodo_id, nodo_actual_id):
                    if nid and nid not in nodos:
                        nodos.append(nid)

                fibras = list(base.get("fibras_ids") or [])
                if fibra_id not in fibras:
                    fibras.append(fibra_id)

                emps = list(base.get("empalmes_ids") or [])
                if emp.id not in emps:
                    emps.append(emp.id)

                ruta = list(base.get("ruta") or [])
                ruta.append(f"Cable ➔ Nodo #{nodo_actual_id} [+{potencia:.2f} dBm]")

                return {
                    "potencia_dbm": potencia,
                    "tx_dbm": tx,
                    "perdida_db": perdida,
                    "senal": base.get("senal", "PON"),
                    "estado_luz": "iluminado",
                    "origen_tipo": base.get("origen_tipo", "OLT"),
                    "origen_nodo_id": base.get("origen_nodo_id"),
                    "origen_nodo_nombre": base.get("origen_nodo_nombre"),
                    "origen_dev_nombre": base.get("origen_dev_nombre"),
                    "origen_puerto_no": base.get("origen_puerto_no"),
                    "origen_puerto_etiqueta": base.get("origen_puerto_etiqueta"),
                    "origen_resumen": base.get("origen_resumen"),
                    "cable_ids": cables,
                    "nodos_ids": nodos,
                    "fibras_ids": fibras,
                    "empalmes_ids": emps,
                    "ruta": ruta,
                }

        # CASO B: La fibra está fusionada a OTRA FIBRA en una manga o caja intermedia
        otra_fibra_id = emp.fibra_b_id if emp.fibra_a_id == fibra_id else emp.fibra_a_id
        if otra_fibra_id and otra_fibra_id > 0:
            traza_previa = trazar_hilo(db, otra_fibra_id, emp.nodo_id, visitados)
            if traza_previa:
                p_cable = _calcular_perdida_cable_real(fibra_id, db)
                perdida = round(traza_previa["perdida_db"] + PERDIDA_EMPALME_FUSION + p_cable, 2)
                potencia = round(traza_previa["tx_dbm"] - perdida, 2)
                traza_previa["perdida_db"] = perdida
                traza_previa["potencia_dbm"] = potencia
                traza_previa["ruta"].append(f"Fusión en Nodo #{emp.nodo_id} ➔ Nodo #{nodo_actual_id} [+{potencia:.2f} dBm]")

                fib_obj = db.get(FtthCableFibra, fibra_id)
                c_id = fib_obj.elemento_id if fib_obj else None
                c_ids = list(traza_previa.get("cable_ids") or [])
                if c_id and c_id not in c_ids:
                    c_ids.append(c_id)
                traza_previa["cable_ids"] = c_ids

                n_ids = list(traza_previa.get("nodos_ids") or [])
                for nid in (emp.nodo_id, nodo_actual_id):
                    if nid and nid not in n_ids:
                        n_ids.append(nid)
                traza_previa["nodos_ids"] = n_ids

                f_ids = list(traza_previa.get("fibras_ids") or [])
                if fibra_id not in f_ids:
                    f_ids.append(fibra_id)
                traza_previa["fibras_ids"] = f_ids

                e_ids = list(traza_previa.get("empalmes_ids") or [])
                if emp.id not in e_ids:
                    e_ids.append(emp.id)
                traza_previa["empalmes_ids"] = e_ids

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
    hilos_map = {h.get("fibra_id") or h.get("id"): h for h in hilos if (h.get("fibra_id") or h.get("id"))}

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

    # 1.1 Inicializar emisores activos de POP (OLT) con su potencia óptica nominal (+3.00 dBm Clase C+)
    for dev in dispositivos:
        if str(dev.get("tipo", "")).lower() == "olt":
            dev_id = dev["id"]
            tx_olt = TX_POR_DEFECTO.get("OLT", 3.00)
            dev_nom = dev.get("serie") or f"OLT #{dev_id}"
            for p in puertos:
                if p.get("dispositivo_id") == dev_id and p.get("potencia_dbm") is None and not p.get("calibrado"):
                    dir_u = str(p.get("direccion", "")).upper()
                    etiq = str(p.get("etiqueta", "")).upper()
                    # Puertos PON de la OLT
                    if dir_u in ("PON", "OUT", "") or "PON" in etiq:
                        p["potencia_dbm"] = tx_olt
                        p["estado_luz"] = "iluminado"
                        p["senal"] = "PON"
                        lbl = p.get("etiqueta") or f"PON {p.get('puerto_no')}"
                        p["origen"] = f"{dev_nom} ({lbl})"
                        p["trazabilidad"] = {
                            "origen_tipo": "OLT",
                            "origen_id": p.get("id"),
                            "origen_resumen": p["origen"],
                            "tx_dbm": tx_olt,
                            "potencia_dbm": tx_olt,
                            "perdida_db": 0.0,
                            "senal": "PON",
                            "estado_luz": "iluminado",
                            "ruta": [f"Puerto OLT PON [{tx_olt:+.2f} dBm]"]
                        }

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

                # Si el splitter tiene potencia_manual_dbm de entrada fijada por el usuario
                dev_pot_manual = dev.get("potencia_manual_dbm")
                if dev_pot_manual is not None and dev_pot_manual > -900:
                    if p_in and (p_in.get("potencia_dbm") != dev_pot_manual or not p_in.get("calibrado")):
                        p_in["potencia_dbm"] = dev_pot_manual
                        p_in["calibrado"] = True
                        p_in["estado_luz"] = "iluminado"
                        p_in["senal"] = "PON"
                        p_in["origen"] = f"Calibración IN Splitter #{dev_id}"
                        p_in["trazabilidad"] = {
                            "origen_tipo": "splitter_in_manual",
                            "origen_id": p_in.get("id"),
                            "origen_resumen": f"Splitter {dev.get('serie') or dev_id} IN",
                            "tx_dbm": dev_pot_manual,
                            "potencia_dbm": dev_pot_manual,
                            "ruta": [f"Calibración Splitter IN [{dev_pot_manual:+.2f} dBm]"]
                        }
                        cambio = True

                if p_in and p_in.get("potencia_dbm") is not None:
                    pot_in = p_in["potencia_dbm"]
                    origen_in = p_in.get("origen") or f"Splitter #{dev_id}"
                    senal_in = p_in.get("senal") or "PON"
                    traza_in = p_in.get("trazabilidad")

                    for p_out in puertos:
                        if p_out.get("dispositivo_id") == dev_id and str(p_out.get("direccion", "")).upper() == "OUT":
                            pp = p_out.get("propiedades") if isinstance(p_out.get("propiedades"), dict) else {}
                            pot_override = p_out.get("potencia_actual")
                            if pot_override is None:
                                pot_override = pp.get("potencia_actual")

                            att_port = p_out.get("atenuacion_db")
                            if att_port is None:
                                att_port = pp.get("atenuacion_db")
                            if att_port is None:
                                p_num = p_out.get("puerto_no") or pp.get("puerto_no")
                                try:
                                    p_num = int(p_num) if p_num is not None else None
                                except (ValueError, TypeError):
                                    p_num = None
                                att_port = perdida_splitter(
                                    div,
                                    puerto_no=p_num,
                                    puerto_etiqueta=_etiqueta_puerto_splitter(p_out.get("etiqueta"), pp),
                                )

                            pot_teorica = round(pot_in - att_port, 2)
                            p_out["potencia_teorica"] = pot_teorica
                            # Un splitter es pasivo: una medición no puede superar al teórico
                            # más la tolerancia. Si lo supera (dato inválido), se ignora.
                            if pot_override is not None and float(pot_override) > pot_teorica + TOLERANCIA_MEDICION_DB:
                                p_out["medicion_invalida"] = True
                                pot_override = None

                            if pot_override is not None:
                                pot_out = round(float(pot_override), 2)
                                p_desc = f"Splitter {div} (Puerto #{p_out.get('puerto_no')} calibrado a {pot_out:+.2f} dBm)"
                            else:
                                pot_out = round(pot_in - att_port, 2)
                                p_desc = f"Splitter {div} (-{att_port:.1f} dB) ➔ {pot_out:+.2f} dBm"

                            if p_out.get("potencia_dbm") != pot_out:
                                p_out["potencia_dbm"] = pot_out
                                p_out["estado_luz"] = "iluminado"
                                p_out["senal"] = senal_in
                                p_out["origen"] = f"{origen_in} ➔ Splitter {div}"
                                if traza_in and "ruta" in traza_in:
                                    p_out["trazabilidad"] = {
                                        **traza_in,
                                        "potencia_dbm": pot_out,
                                        "ruta": list(traza_in["ruta"]) + [p_desc]
                                    }
                                cambio = True
                else:
                    # Si el IN no tiene luz, pero p_out tiene potencia_actual calibrada
                    for p_out in puertos:
                        if p_out.get("dispositivo_id") == dev_id and str(p_out.get("direccion", "")).upper() == "OUT":
                            pp = p_out.get("propiedades") if isinstance(p_out.get("propiedades"), dict) else {}
                            pot_override = p_out.get("potencia_actual")
                            if pot_override is None:
                                pot_override = pp.get("potencia_actual")
                            if pot_override is not None:
                                pot_out = round(float(pot_override), 2)
                                if p_out.get("potencia_dbm") != pot_out:
                                    p_out["potencia_dbm"] = pot_out
                                    p_out["estado_luz"] = "iluminado"
                                    p_out["senal"] = "PON"
                                    p_out["origen"] = f"Splitter #{dev_id} · Puerto {p_out.get('puerto_no')}"
                                    p_out["trazabilidad"] = {
                                        "origen_tipo": "splitter_puerto_manual",
                                        "origen_id": p_out.get("id"),
                                        "origen_resumen": f"Splitter {dev.get('serie') or dev_id} · OUT {p_out.get('puerto_no')}",
                                        "tx_dbm": pot_out,
                                        "potencia_dbm": pot_out,
                                        "ruta": [f"Puerto OUT #{p_out.get('puerto_no')} calibrado a {pot_out:+.2f} dBm"]
                                    }
                                    cambio = True

        # B. Empalmes: Fibra -> Puerto, Puerto <-> Puerto (bidireccional), o Puerto -> Fibra
        for emp in empalmes:
            fa = emp.get("fibra_a_id")
            fb = emp.get("fibra_b_id")
            props = emp.get("propiedades") if isinstance(emp.get("propiedades"), dict) else {}
            pid_dest = emp.get("puerto_id") or props.get("puerto_destino_id") or props.get("puerto_id")
            pid_orig = props.get("puerto_origen_id") or (-fa if (fa and fa < 0) else None)

            tipo_emp = emp.get("tipo") or "fusion"
            p_perdida = PERDIDA_EMPALME_FUSION if tipo_emp == "fusion" else PERDIDA_CONECTOR

            pot_orig = None
            orig_desc = None
            senal_tipo = "PON"
            traza_obj = None
            pid_efectivo_dest = pid_dest

            emp_id_key = emp.get("id") or id(emp)

            # Origen Fibra (solo si la fibra NO fue iluminada por este mismo empalme/conector)
            if fa and fa > 0 and fa in hilos_con_luz and (hilos_map.get(fa) or {}).get("_alimentado_por") != emp_id_key:
                traza_obj = hilos_con_luz[fa]
                pot_orig = traza_obj["potencia_dbm"]
                orig_desc = traza_obj["origen_resumen"]
                senal_tipo = traza_obj.get("senal", "PON")
            elif fb and fb > 0 and fb in hilos_con_luz and (hilos_map.get(fb) or {}).get("_alimentado_por") != emp_id_key:
                traza_obj = hilos_con_luz[fb]
                pot_orig = traza_obj["potencia_dbm"]
                orig_desc = traza_obj["origen_resumen"]
                senal_tipo = traza_obj.get("senal", "PON")
            # Origen Puerto <-> Puerto (bidireccional: soporta jumpers trazados de ODF a PON o ODF1 a ODF2)
            elif pid_orig and pid_orig in puertos_map:
                p_o = puertos_map[pid_orig]
                p_d = puertos_map.get(pid_dest) if pid_dest else None
                if p_o.get("potencia_dbm") is not None and (
                    p_d is None or p_d.get("potencia_dbm") is None or p_d.get("_alimentado_por") == (emp_id_key, pid_orig)
                ):
                    pot_orig = p_o["potencia_dbm"]
                    orig_desc = p_o.get("origen")
                    senal_tipo = p_o.get("senal", "PON")
                    traza_obj = p_o.get("trazabilidad")
                    pid_efectivo_dest = pid_dest if (pid_dest and pid_dest != pid_orig) else None
                elif p_d and p_d.get("potencia_dbm") is not None and (
                    p_o.get("potencia_dbm") is None or p_o.get("_alimentado_por") == (emp_id_key, pid_dest)
                ):
                    pot_orig = p_d["potencia_dbm"]
                    orig_desc = p_d.get("origen")
                    senal_tipo = p_d.get("senal", "PON")
                    traza_obj = p_d.get("trazabilidad")
                    pid_efectivo_dest = pid_orig
            # Origen Puerto -> Fibra (conector donde el puerto está en puerto_id y la fibra en fibra_a_id/fibra_b_id)
            elif pid_dest and pid_dest in puertos_map and ((fa and fa > 0) or (fb and fb > 0)):
                p_o = puertos_map[pid_dest]
                if p_o.get("potencia_dbm") is not None:
                    pot_orig = p_o["potencia_dbm"]
                    orig_desc = p_o.get("origen")
                    senal_tipo = p_o.get("senal", "PON")
                    traza_obj = p_o.get("trazabilidad")
                    pid_efectivo_dest = None

            if pot_orig is None:
                continue

            # Destino Puerto (ej. IN de Splitter 2 o cascada ODF 1 -> ODF 2)
            if pid_efectivo_dest and pid_efectivo_dest in puertos_map:
                p_d = puertos_map[pid_efectivo_dest]
                dev_d = dev_map.get(p_d.get("dispositivo_id")) or {}
                es_odf_d = str(dev_d.get("tipo") or "").upper() == "ODF"
                perdida_tramo = p_perdida + (PERDIDA_PASO_ODF if (es_odf_d and pid_orig and pid_dest) else 0.0)
                pot_calc = round(pot_orig - perdida_tramo, 2)
                if not p_d.get("calibrado") and p_d.get("potencia_dbm") != pot_calc:
                    p_d["potencia_dbm"] = pot_calc
                    p_d["estado_luz"] = "iluminado"
                    p_d["senal"] = senal_tipo
                    p_d["origen"] = orig_desc
                    p_d["_alimentado_por"] = (emp_id_key, pid_orig if pid_efectivo_dest == pid_dest else pid_dest)
                    if traza_obj and "ruta" in traza_obj:
                        p_d["trazabilidad"] = {
                            **traza_obj,
                            "potencia_dbm": pot_calc,
                            "ruta": list(traza_obj["ruta"]) + [f"Fusión/Jumper (-{perdida_tramo:.2f} dB) ➔ Puerto #{pid_efectivo_dest} [{pot_calc:+.2f} dBm]"]
                        }
                    cambio = True

            # Destino Fibra (ej. salida de Splitter u ODF conectada hacia hilo de fibra)
            fid_dest = None
            if pid_efectivo_dest is None:
                if fa and fa > 0 and (pid_orig or pid_dest):
                    fid_dest = fa
                elif fb and fb > 0 and (pid_orig or pid_dest):
                    fid_dest = fb

            if fid_dest and fid_dest in hilos_map:
                pot_calc = round(pot_orig - p_perdida, 2)
                hf = hilos_map[fid_dest]
                if hf.get("potencia_dbm") != pot_calc and (
                    fid_dest not in hilos_con_luz or hf.get("_alimentado_por") == emp_id_key
                ):
                    hf["potencia_dbm"] = pot_calc
                    hf["estado_luz"] = "iluminado"
                    hf["senal"] = senal_tipo
                    hf["origen"] = orig_desc
                    hf["_alimentado_por"] = emp_id_key
                    if traza_obj and "ruta" in traza_obj:
                        hf["trazabilidad"] = {
                            **traza_obj,
                            "potencia_dbm": pot_calc,
                            "ruta": list(traza_obj["ruta"]) + [f"Fusión a Fibra (-{p_perdida:.2f} dB) ➔ {pot_calc:+.2f} dBm"]
                        }
                    hilos_con_luz[fid_dest] = hf["trazabilidad"]
                    cambio = True


